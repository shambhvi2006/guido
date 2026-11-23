package com.waylo.family

import android.content.Context
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.firestore
import com.waylo.BuildConfig
import com.waylo.ai.AiSource
import com.waylo.i18n.AppLanguage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/**
 * Caregiver link. The phone signs in anonymously; its uid is the familyId.
 *
 * Firestore layout (see firestore.rules):
 *   pairCodes/{code}                 {familyId, expiresAt}       — 15 minutes
 *   families/{familyId}/members/{uid} {code?}                    — who may read
 *   families/{familyId}/events/{id}  {type, task, app, language, ai, at}
 *
 * Until Firestore and Anonymous Auth are enabled in the console every call
 * here fails; failures are only logged (GUIDO_FAMILY), never shown or spoken.
 */
object FamilyLink {

    const val TAG = "GUIDO_FAMILY"
    private const val PREFS = "guido_family"
    private const val KEY_FAMILY = "family_id"
    private const val CODE_TTL_MS = 15 * 60 * 1000L

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** True once a pairing code has been created on this phone. */
    fun isLinked(context: Context): Boolean = prefs(context).contains(KEY_FAMILY)

    fun unlink(context: Context) {
        prefs(context).edit().clear().apply()
        Log.i(TAG, "unlinked on this phone (family members keep read access until removed in the console)")
    }

    private suspend fun ensureSignedIn(): String {
        val auth = Firebase.auth
        auth.currentUser?.let { return it.uid }
        return auth.signInAnonymously().await().user?.uid ?: error("anonymous sign-in returned no user")
    }

    /** Create a 6-digit code the family member types on the dashboard. Null on failure. */
    suspend fun createPairCode(context: Context): String? {
        if (!BuildConfig.FIREBASE_CONFIGURED) { Log.w(TAG, "no google-services.json"); return null }
        return try {
            val uid = ensureSignedIn()
            val db = Firebase.firestore
            db.collection("families").document(uid).collection("members").document(uid)
                .set(mapOf("role" to "phone", "joinedAt" to FieldValue.serverTimestamp())).await()
            val code = FamilyEvents.newPairCode()
            db.collection("pairCodes").document(code).set(mapOf(
                "familyId" to uid,
                "expiresAt" to Timestamp(java.util.Date(System.currentTimeMillis() + CODE_TTL_MS))
            )).await()
            prefs(context).edit().putString(KEY_FAMILY, uid).apply()
            Log.i(TAG, "pair code created (family=$uid)")
            code
        } catch (e: Exception) {
            Log.w(TAG, "createPairCode failed: ${e.javaClass.simpleName}: ${e.message}")
            null
        }
    }

    /** Fire-and-forget event. Does nothing if this phone isn't linked. */
    fun log(context: Context, type: String, task: String?, app: String?, source: AiSource? = null) {
        if (!BuildConfig.FIREBASE_CONFIGURED || !isLinked(context)) return
        val familyId = prefs(context).getString(KEY_FAMILY, null) ?: return
        val language = AppLanguage.current(context).tag
        val ai = when (source) {
            AiSource.ON_DEVICE -> "on_device"
            AiSource.CLOUD -> "cloud"
            AiSource.CACHE -> "remembered"
            else -> "none"
        }
        val body = FamilyEvents.body(type, task, app, language, ai) + ("at" to FieldValue.serverTimestamp())
        scope.launch {
            try {
                ensureSignedIn()
                Firebase.firestore.collection("families").document(familyId).collection("events").add(body).await()
                Log.i(TAG, "event $type sent")
            } catch (e: Exception) {
                Log.w(TAG, "event $type not sent: ${e.javaClass.simpleName}: ${e.message}")
            }
        }
    }
}
