package hu.zsoltmonika.healthhubbridge

import java.util.Locale

/** Pure opaque event contract. The device never accepts provider/message IDs from push. */
internal data class BudyMailEvent(val eventId:String,val expiresAt:Long,val silent:Boolean,val vibration:Boolean) {
    companion object {
        private val uuid=Regex("^[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$")
        fun validId(id:String?):Boolean = id!=null && uuid.matches(id)
        fun parse(payload:Map<String,Any?>,now:Long):BudyMailEvent? {
            if(payload.keys!=setOf("kind","eventId","expiresAt","silent","vibration") ||
                payload["kind"]!="sho-connect-one-mail-v1")return null
            val id=payload["eventId"] as? String ?:return null
            val expires=payload["expiresAt"] as? Long ?:return null
            val silent=payload["silent"] as? Boolean ?:return null
            val vibration=payload["vibration"] as? Boolean ?:return null
            if(!validId(id)||now<0||now>Long.MAX_VALUE-60000L||expires<=now||expires>now+60000L||silent&&vibration)return null
            return BudyMailEvent(id.lowercase(Locale.ROOT),expires,silent,vibration)
        }
        // FCM data fields are strings. Parse strictly before handing to the
        // existing validator; this does NOT authenticate a device registration.
        fun parseFcmData(data:Map<String,String>,now:Long):BudyMailEvent? {
            if(data.keys!=setOf("kind","eventId","expiresAt","silent","vibration"))return null
            val expires=data["expiresAt"]?.takeIf{it.matches(Regex("^[0-9]{1,19}$"))}?.toLongOrNull()?:return null
            val silent=when(data["silent"]){"true"->true;"false"->false;else->return null}
            val vibration=when(data["vibration"]){"true"->true;"false"->false;else->return null}
            return parse(mapOf("kind" to data["kind"],"eventId" to data["eventId"],"expiresAt" to expires,"silent" to silent,"vibration" to vibration),now)
        }
        fun replayKey(profile:String,id:String,test:Boolean):String? {
            if(profile !in setOf("z","m")||!validId(id))return null
            return (if(test)"budy-test:" else "budy:")+profile+":"+id.lowercase(Locale.ROOT)
        }
        fun browserUrl(id:String?):String? {
            if(!validId(id))return null
            return "https://zsoltandmonika-cloud.github.io/berlet-app/sh9/connect-one/live.html#sho-budy-event-"+id!!.lowercase(Locale.ROOT)
        }
        fun accepts(event:BudyMailEvent,now:Long,profile:String,owner:String?,authorized:Boolean,enabled:Boolean):Boolean =
            authorized&&enabled&&profile in setOf("z","m")&&profile==owner&&validId(event.eventId)&&now>=0&&now<=Long.MAX_VALUE-60000L&&event.expiresAt>now&&event.expiresAt<=now+60000L&&!(event.silent&&event.vibration)
    }
}
