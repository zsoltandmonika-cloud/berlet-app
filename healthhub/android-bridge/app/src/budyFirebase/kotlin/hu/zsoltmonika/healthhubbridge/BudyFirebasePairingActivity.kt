package hu.zsoltmonika.healthhubbridge

import android.app.Activity
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Retain the private component for compatibility; no manual code entry. */
class BudyFirebasePairingActivity:Activity(){
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        val root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(24,24,24,24)}
        root.addView(TextView(this).apply{text="BUDY · A párosítás a Connect One AutoConnect gombjával automatikusan történik."})
        root.addView(Button(this).apply{text="Vissza";setOnClickListener{finish()}})
        setContentView(root)
    }
}
