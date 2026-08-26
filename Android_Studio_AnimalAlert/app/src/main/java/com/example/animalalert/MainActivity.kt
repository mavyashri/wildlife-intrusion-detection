package com.example.animalalert

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.telephony.SmsManager
import android.widget.TextView
import android.widget.Toast

import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity

import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview

import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView

import androidx.core.content.ContextCompat

import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource

import com.google.mlkit.vision.common.InputImage

import com.google.mlkit.vision.label.ImageLabeler
import com.google.mlkit.vision.label.ImageLabeling

import com.google.mlkit.vision.label.defaults.ImageLabelerOptions

import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean


class MainActivity : AppCompatActivity() {

    private lateinit var previewView: PreviewView

    private lateinit var statusText: TextView

    private lateinit var locationText: TextView

    private lateinit var smsStatus: TextView

    // Ranger's mobile number managed in "backend" (hardcoded for now)
    private val RANGER_PHONE_NUMBER = "+1234567890"

    private val cameraExecutor =
        Executors.newSingleThreadExecutor()


    private lateinit var imageLabeler: ImageLabeler


    private val isProcessing =
        AtomicBoolean(false)


    private val alertPending =
        AtomicBoolean(false)


    /*
       Prevent sending hundreds of SMS
       while the dog remains in front
       of the camera.
     */

    private var lastSmsTime = 0L

    private val smsCooldown = 60_000L


    private val fusedLocationClient by lazy {
        LocationServices
            .getFusedLocationProviderClient(this)
    }


    /*
       Runtime permissions
     */

    private val permissionLauncher =
        registerForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) { permissions ->

            val cameraGranted =
                permissions[Manifest.permission.CAMERA] == true

            val locationGranted =
                permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                        permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true

            val smsGranted =
                permissions[Manifest.permission.SEND_SMS] == true


            if (
                cameraGranted &&
                locationGranted &&
                smsGranted
            ) {

                startCamera()

            } else {

                Toast.makeText(
                    this,
                    "Camera, Location and SMS permissions are required",
                    Toast.LENGTH_LONG
                ).show()
            }
        }


    override fun onCreate(savedInstanceState: Bundle?) {

        super.onCreate(savedInstanceState)

        setContentView(R.layout.activity_main)


        previewView =
            findViewById(R.id.previewView)

        statusText =
            findViewById(R.id.statusText)

        locationText =
            findViewById(R.id.locationText)

        smsStatus =
            findViewById(R.id.smsStatus)

        /*
           ML KIT IMAGE LABELER

           Only detections with confidence
           >= 65% are returned.
         */

        val options =
            ImageLabelerOptions.Builder()
                .setConfidenceThreshold(0.65f)
                .build()


        imageLabeler =
            ImageLabeling.getClient(options)


        checkPermissions()
    }


    private fun checkPermissions() {

        val permissions =
            arrayOf(

                Manifest.permission.CAMERA,

                Manifest.permission.ACCESS_FINE_LOCATION,

                Manifest.permission.ACCESS_COARSE_LOCATION,

                Manifest.permission.SEND_SMS
            )


        val allGranted =
            permissions.all {

                ContextCompat.checkSelfPermission(
                    this,
                    it
                ) == PackageManager.PERMISSION_GRANTED

            }


        if (allGranted) {

            startCamera()

        } else {

            permissionLauncher.launch(permissions)
        }
    }


    /*
       START PHONE CAMERA
     */

    private fun startCamera() {

        val cameraProviderFuture =
            ProcessCameraProvider.getInstance(this)


        cameraProviderFuture.addListener({

            val cameraProvider =
                cameraProviderFuture.get()


            /*
               Camera preview
             */

            val preview =
                Preview.Builder()
                    .build()


            preview.setSurfaceProvider(
                previewView.surfaceProvider
            )


            /*
               Analyze camera frames
             */

            val imageAnalysis =

                ImageAnalysis.Builder()

                    .setBackpressureStrategy(
                        ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST
                    )

                    .build()


            imageAnalysis.setAnalyzer(
                cameraExecutor
            ) { imageProxy ->

                analyzeImage(imageProxy)

            }


            val cameraSelector =
                CameraSelector.DEFAULT_BACK_CAMERA


            try {

                cameraProvider.unbindAll()


                cameraProvider.bindToLifecycle(

                    this,

                    cameraSelector,

                    preview,

                    imageAnalysis
                )


            } catch (e: Exception) {

                e.printStackTrace()

            }

        }, ContextCompat.getMainExecutor(this))
    }


    /*
       AI DETECTION
     */

    private fun analyzeImage(
        imageProxy: ImageProxy
    ) {

        /*
           Ignore frame if ML model
           is already processing.
         */

        if (!isProcessing.compareAndSet(
                false,
                true
            )
        ) {

            imageProxy.close()

            return
        }


        val mediaImage =
            imageProxy.image


        if (mediaImage == null) {

            imageProxy.close()

            isProcessing.set(false)

            return
        }


        val image =

            InputImage.fromMediaImage(

                mediaImage,

                imageProxy.imageInfo.rotationDegrees
            )


        imageLabeler
            .process(image)

            .addOnSuccessListener { labels ->


                /*
                   Find DOG result
                 */

                val dogLabel =

                    labels.firstOrNull {

                        it.text.equals(
                            "Dog",
                            ignoreCase = true
                        ) &&

                                it.confidence >= 0.70f
                    }


                runOnUiThread {

                    if (dogLabel != null) {

                        val confidence =
                            dogLabel.confidence


                        val percentage =
                            (confidence * 100).toInt()


                        statusText.text =
                            "🐕 DOG DETECTED - $percentage%"


                        /*
                           Automatically create alert
                         */

                        sendAnimalAlert(
                            confidence
                        )


                    } else {

                        statusText.text =
                            "Scanning for animals..."
                    }
                }
            }


            .addOnFailureListener {

                runOnUiThread {

                    statusText.text =
                        "Detection error"

                }

            }


            .addOnCompleteListener {

                isProcessing.set(false)

                imageProxy.close()
            }
    }


    /*
       DOG DETECTED
       ↓
       GET GPS
       ↓
       SEND SMS
     */

    private fun sendAnimalAlert(
        confidence: Float
    ) {

        val currentTime =
            System.currentTimeMillis()


        /*
           SMS cooldown
         */

        if (
            currentTime - lastSmsTime
            < smsCooldown
        ) {

            return
        }


        /*
           Prevent multiple simultaneous
           GPS requests
         */

        if (!alertPending.compareAndSet(
                false,
                true
            )
        ) {

            return
        }


        if (
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_FINE_LOCATION
            )
            != PackageManager.PERMISSION_GRANTED
            &&
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_COARSE_LOCATION
            )
            != PackageManager.PERMISSION_GRANTED
        ) {

            alertPending.set(false)

            return
        }


        /*
           Get current GPS location
         */

        val cancellationToken =
            CancellationTokenSource()


        fusedLocationClient
            .getCurrentLocation(

                Priority.PRIORITY_HIGH_ACCURACY,

                cancellationToken.token
            )

            .addOnSuccessListener { location ->


                if (location != null) {

                    val latitude =
                        location.latitude


                    val longitude =
                        location.longitude


                    locationText.text =

                        "Latitude: $latitude\n" +

                                "Longitude: $longitude"


                    sendSms(
                        confidence,
                        latitude,
                        longitude
                    )


                } else {

                    smsStatus.text =
                        "GPS location unavailable"

                    alertPending.set(false)
                }
            }


            .addOnFailureListener {

                smsStatus.text =
                    "Unable to get GPS"

                alertPending.set(false)
            }
    }


    /*
       SEND NORMAL SMS
     */

    private fun sendSms(

        confidence: Float,

        latitude: Double,

        longitude: Double
    ) {

        if (
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.SEND_SMS
            )
            != PackageManager.PERMISSION_GRANTED
        ) {

            alertPending.set(false)

            return
        }


        val percentage =
            (confidence * 100).toInt()


        val message = """

⚠ ANIMAL ALERT

Dog detected!

Confidence: $percentage%

Latitude: $latitude
Longitude: $longitude

Location:
https://maps.google.com/?q=$latitude,$longitude

Please check this location immediately.

""".trimIndent()


        try {

            val smsManager =
                SmsManager.getDefault()


            /*
               Split into multiple SMS
               automatically if needed.
             */

            val parts =
                smsManager.divideMessage(message)


            if (parts.size > 1) {

                smsManager.sendMultipartTextMessage(

                    RANGER_PHONE_NUMBER,

                    null,

                    parts,

                    null,

                    null
                )

            } else {

                smsManager.sendTextMessage(

                    RANGER_PHONE_NUMBER,

                    null,

                    message,

                    null,

                    null
                )
            }


            lastSmsTime =
                System.currentTimeMillis()


            smsStatus.text =
                "✅ Alert sent to Ranger"


        } catch (e: Exception) {

            smsStatus.text =
                "❌ SMS failed: ${e.message}"

        } finally {

            alertPending.set(false)
        }
    }


    override fun onDestroy() {

        imageLabeler.close()

        cameraExecutor.shutdown()

        super.onDestroy()
    }
}