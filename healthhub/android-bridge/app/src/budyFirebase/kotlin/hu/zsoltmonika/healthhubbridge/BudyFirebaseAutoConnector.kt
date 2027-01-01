package hu.zsoltmonika.healthhubbridge

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.util.function.Consumer

/** Flavor-local Firebase acquisition for the explicitly armed AutoConnect. */
internal object BudyFirebaseAutoConnector {
    @JvmStatic fun requestToken(context:Context,callback:Consumer<String?>){
        val app=runCatching{FirebaseApp.initializeApp(context)}.getOrNull()
        if(app==null){callback.accept(null);return}
        runCatching{
            FirebaseMessaging.getInstance().token.addOnCompleteListener{task->
                callback.accept(if(task.isSuccessful)task.result else null)
            }
        }.onFailure{callback.accept(null)}
    }
}
