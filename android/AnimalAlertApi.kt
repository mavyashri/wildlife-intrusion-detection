package com.example.animalalert.network

import retrofit2.http.*

data class CreateReportRequest(val animalType: String, val description: String, val latitude: Double,
    val longitude: Double, val accuracyMeters: Double?, val severity: String = "medium")
data class ReportDto(val id: String, val animal_type: String, val description: String,
    val severity: String, val status: String, val latitude: Double, val longitude: Double)
data class ReportList(val items: List<ReportDto>)
data class AlertPreferencesRequest(val latitude: Double, val longitude: Double, val radiusKm: Double = 10.0,
    val animalTypes: List<String> = emptyList(), val enabled: Boolean = true,
    val smsEnabled: Boolean = false, val phoneE164: String? = null)
data class SignedUploadDto(val path: String, val token: String, val signedUrl: String)
data class MediaRequest(val storagePath: String, val mediaType: String = "image")

interface AnimalAlertApi {
    @POST("api/v1/reports") suspend fun createReport(@Body request: CreateReportRequest): ReportDto
    @GET("api/v1/reports") suspend fun nearby(@Query("lat") lat: Double, @Query("lng") lng: Double,
        @Query("radius") radiusKm: Double = 10.0): ReportList
    @POST("api/v1/devices/token") suspend fun registerDevice(@Body body: Map<String,String>)
    @PUT("api/v1/alert-preferences") suspend fun preferences(@Body body: AlertPreferencesRequest)
    @POST("api/v1/media/upload-url") suspend fun createUpload(@Body body: Map<String,String>): SignedUploadDto
    @POST("api/v1/reports/{id}/media") suspend fun attachMedia(@Path("id") reportId: String, @Body body: MediaRequest)
}
