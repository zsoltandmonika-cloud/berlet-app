package hu.zsoltmonika.healthhubbridge

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import kotlin.concurrent.thread

/** Internal HH One: explicit enrollment, existing owner profile, no credential printed or logged. */
class BudyFirebasePairingActivity:Activity(){
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(24,24,24,24)}
        val status=TextView(this).apply{text="Budy · Android értesítések"}
        val code=EditText(this).apply{hint="Egyszer használatos párosítási kód";isSingleLine=true;inputType=129;importantForAutofill=android.view.View.IMPORTANT_FOR_AUTOFILL_NO}
        val pair=Button(this).apply{text="Párosítás"}
        root.addView(status);root.addView(code);root.addView(pair)
        root.addView(Button(this).apply{text="Értesítési engedély";setOnClickListener{
            if(Build.VERSION.SDK_INT>=33)requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),1473)
        }})
        root.addView(Button(this).apply{text="Vissza";setOnClickListener{finish()}})
        setContentView(root)
        pair.setOnClickListener{
            val generation=BudyNativeLease.generation()
            val ticket=code.text.toString().trim();code.text.clear()
            if(!Regex("^[A-Za-z0-9_-]{43}$").matches(ticket)||ConnectOneNativeRefresh.owner(this)==null){status.text="Érvényes kód és telefonprofil szükséges.";return@setOnClickListener}
            if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){status.text="Előbb engedélyezd az értesítéseket.";return@setOnClickListener}
            val app=runCatching{FirebaseApp.initializeApp(this)}.getOrNull()
            if(app==null){status.text="A privát Firebase-konfiguráció hiányzik.";return@setOnClickListener}
            pair.isEnabled=false;status.text="Párosítás…"
            FirebaseMessaging.getInstance().token.addOnCompleteListener{task->
                if(!task.isSuccessful){pair.isEnabled=true;status.text="A Firebase-regisztráció nem sikerült.";return@addOnCompleteListener}
                val token=task.result
                thread{
                    val paired=runCatching{BudyNativeLease.pair(applicationContext,ticket,token,generation)}.getOrDefault(false)
                    runOnUiThread{
                        if(!isFinishing&&!isDestroyed){pair.isEnabled=true;status.text=if(paired)"Párosítva. Kérd a tesztértesítést a Connect One-ban." else "A párosítás nem sikerült."}
                    }
                }
            }
        }
    }
}
