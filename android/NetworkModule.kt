package com.example.animalalert.network

import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory

object NetworkModule {
    fun api(baseUrl: String, accessToken: () -> String?): AnimalAlertApi {
        val client = OkHttpClient.Builder().addInterceptor(AuthInterceptor(accessToken)).build()
        return Retrofit.Builder()
            .baseUrl(if (baseUrl.endsWith('/')) baseUrl else "$baseUrl/")
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(AnimalAlertApi::class.java)
    }
}

