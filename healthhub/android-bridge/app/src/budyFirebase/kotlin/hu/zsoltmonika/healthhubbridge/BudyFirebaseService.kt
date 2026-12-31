package hu.zsoltmonika.healthhubbridge

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Internal opt-in HH One Firebase receiver. The message carries no mailbox data. */
class BudyFirebaseService: FirebaseMessagingService(){
    override fun onMessageReceived(message:RemoteMessage){
        val data=message.data
        if(message.notification!=null||!BudyNativeLease.paired(this))return
        val now=System.currentTimeMillis()
        if(data["kind"]=="sho-budy-pair-test-v1"){
            if(data.keys!=setOf("kind","testId","expiresAt"))return
            val id=data["testId"]?:return
            val expiry=data["expiresAt"]?.toLongOrNull()?:return
            if(!BudyMailEvent.validId(id)||expiry<=now||expiry>now+60000L)return
            val profile=ConnectOneNativeRefresh.owner(this)?:return
            if(BudyMailNotification.testChime(this,profile,id,expiry))BudyNativeLease.acknowledgeTest(this,id)
            return
        }
        if(!BuildConfig.SHO_BUDY_LIVE_ENABLED)return
        val event=BudyMailEvent.parseFcmData(data,now)?:return
        // Never display on receipt alone: the current server-side account,
        // device, session and selection must still authorize this exact event.
        val grant=BudyNativeLease.authorize(this,event)?:return
        val safe=event.copy(silent=event.silent||!grant.sound,vibration=event.vibration&&grant.sound&&!event.silent)
        BudyMailNotification.deliver(this,safe,grant.profile,true,true,
            ConnectOneAlertPreference(enabled=true,silent=safe.silent,vibration=safe.vibration),true)
        // Cross-app overlay is intentionally not invoked until screen eligibility
        // and explicit per-device overlay opt-in have been validated.
    }
    override fun onNewToken(token:String){
        // A rotated registration token is never silently enrolled.
        // Existing server route must be revoked/repaired before a new pairing.
        BudyNativeLease.tokenChanged(this,token)
    }
}
