package hu.zsoltmonika.healthhubbridge

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.Gravity
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import kotlin.math.roundToInt

/**
 * Optional 5-second native overlay. No service, permission grant, or receiver.
 * A trusted delivery adapter must explicitly opt in and confirm a safe screen;
 * if it cannot establish that, the normal notification remains the fallback.
 * No interaction with the underlying window or collection of app/ screen data.
 */
internal object BudyMailOverlay {
    private val main=Handler(Looper.getMainLooper())
    private var active:FrameLayout?=null
    private var manager:WindowManager?=null
    private var generation=0L
    private fun remove(){
        generation++
        active?.let{ view -> runCatching{manager?.removeViewImmediate(view)} }
        active=null;manager=null
    }
    fun dismiss(){main.post{remove()}}
    fun show(context:Context,event:BudyMailEvent,profile:String,authorized:Boolean,
             explicitlyEnabled:Boolean,nativeRouteExclusive:Boolean,
             safeScreen:()->Boolean={false}) {
        val ctx=context.applicationContext
        main.post{
            fun permitted():Boolean=runCatching{
                nativeRouteExclusive&&BudyMailEvent.accepts(event,System.currentTimeMillis(),profile,
                    ConnectOneNativeRefresh.owner(ctx),authorized,explicitlyEnabled)&&
                    Settings.canDrawOverlays(ctx)&&
                    ctx.getSystemService(PowerManager::class.java)?.isInteractive==true&&
                    ctx.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked==false&&safeScreen()
            }.getOrDefault(false)
            if(!permitted())return@post
            val asset=ctx.resources.getIdentifier("budy_postman","drawable",ctx.packageName)
            if(asset==0)return@post
            val wm=ctx.getSystemService(WindowManager::class.java)?:return@post
            val density=ctx.resources.displayMetrics.density
            fun dp(v:Int)=(v*density).roundToInt()
            remove()
            val root=FrameLayout(ctx)
            val image=ImageView(ctx).apply {
                setImageResource(asset);scaleType=ImageView.ScaleType.FIT_CENTER
                contentDescription="Budy · Új levél megnyitása"
                isClickable=true
                setOnClickListener {
                    val allowed=permitted()
                    remove()
                    if(allowed){
                        val uri=BudyMailEvent.browserUrl(event.eventId)
                        if(uri!=null)runCatching{
                            ctx.startActivity(Intent(ctx,Sh9WebActivity::class.java).apply{
                                action=BudyMailNotification.ACTION_OPEN;data=Uri.parse(uri)
                                putExtra(BudyMailNotification.EXTRA_EVENT,event.eventId)
                                putExtra("budy_profile",profile)
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                            })
                        }
                    }
                }
            }
            root.addView(image,FrameLayout.LayoutParams(dp(132),dp(162)))
            val close=TextView(ctx).apply{
                text="×";textSize=22f;gravity=Gravity.CENTER
                setTextColor(Color.rgb(28,32,40))
                background=android.graphics.drawable.GradientDrawable().apply{
                    shape=android.graphics.drawable.GradientDrawable.OVAL
                    setColor(if(profile=="m")Color.rgb(237,189,204) else Color.rgb(220,228,239))
                }
                contentDescription="Budy bezárása";setOnClickListener{remove()}
            }
            root.addView(close,FrameLayout.LayoutParams(dp(40),dp(40),Gravity.TOP or Gravity.END))
            val params=WindowManager.LayoutParams(dp(132),dp(162),WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT).apply{
                gravity=Gravity.BOTTOM or Gravity.END;x=dp(12);y=dp(88)
                title="Budy Mail Indicator"
            }
            try{wm.addView(root,params);manager=wm;active=root}catch(_:Exception){return@post}
            val ticket=generation
            val deadline=android.os.SystemClock.elapsedRealtime()+5000L
            val check=object:Runnable{
                override fun run(){
                    if(ticket!=generation)return
                    if(android.os.SystemClock.elapsedRealtime()>=deadline||!permitted())remove()
                    else main.postDelayed(this,250L)
                }
            }
            main.postDelayed(check,250L)
        }
    }
}
