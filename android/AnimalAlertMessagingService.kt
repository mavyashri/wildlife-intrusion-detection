package com.example.animalalert.notifications

import com.example.animalalert.network.AnimalAlertApi
import com.google.firebase.messaging.FirebaseMessagingService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** Inject/set this API from your Application dependency container. */
object ApiHolder { var api: AnimalAlertApi? = null }

class AnimalAlertMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        CoroutineScope(Dispatchers.IO).launch {
            runCatching { ApiHolder.api?.registerDevice(mapOf("token" to token)) }
        }
    }
}

