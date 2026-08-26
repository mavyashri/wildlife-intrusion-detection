plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "com.example.animalalert"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.example.animalalert"

        minSdk = 23
        targetSdk = 37

        versionCode = 1
        versionName = "1.0"
    }
}
dependencies {

    // CameraX
    implementation("androidx.camera:camera-camera2:1.6.1")
    implementation("androidx.camera:camera-lifecycle:1.6.1")
    implementation("androidx.camera:camera-view:1.6.1")

    // ML Kit - bundled/offline image recognition
    implementation("com.google.mlkit:image-labeling:17.0.9")

    // GPS / Location
    implementation("com.google.android.gms:play-services-location:21.4.0")

    // Material Components for Android
    implementation(libs.material)
}