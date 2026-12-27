package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.graphics.*
import android.widget.RemoteViews

// Common native quiet-luxury palette and rounded metallic panel.
// Render only local shapes: no remote images or permission additions.
internal object PremiumWidgetChrome {
    fun accent(rose:Boolean):Int=Color.parseColor(if(rose)"#E0B2A1" else "#C4CDD8")
    private fun palette(rose:Boolean)=if(rose)intArrayOf(0xFF53383F.toInt(),0xFF261F29.toInt(),0xFF3B2931.toInt())
        else intArrayOf(0xFF384553.toInt(),0xFF151D29.toInt(),0xFF293543.toInt())
    @JvmStatic fun miniBackground(c:Context,opacity:Int,fallbackRose:Boolean):android.graphics.drawable.GradientDrawable {
        val rose=ConnectOneNativeRefresh.owner(c)?.let{it=="m"}?:fallbackRose
        val alpha=opacity.coerceIn(0,100)*255/100
        return android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
            palette(rose).map{(it and 0xFFFFFF) or (alpha shl 24)}.toIntArray()).apply{
            setStroke((c.resources.displayMetrics.density).toInt().coerceAtLeast(1),(accent(rose) and 0xFFFFFF) or (alpha shl 24))
        }
    }
    @JvmStatic fun ownerAccent(c:Context):Int=accent(ConnectOneNativeRefresh.owner(c)=="m")
    fun apply(c:Context,v:RemoteViews,rose:Boolean,opacity:Int,frame:Boolean) {
        val density=c.resources.displayMetrics.density
        // Bounded bitmap: Android RemoteViews supports ImageView bitmap backgrounds.
        val width=360
        val height=480
        val bitmap=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
        val canvas=Canvas(bitmap)
        val rect=RectF(1f,1f,width-1f,height-1f)
        val radius=(18f*density.coerceIn(1f,2f)).coerceAtMost(34f)
        val colors=palette(rose)
        val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader=LinearGradient(0f,0f,width.toFloat(),height.toFloat(),colors,floatArrayOf(0f,.5f,1f),Shader.TileMode.CLAMP)
            alpha=opacity.coerceIn(0,100)*255/100
        }
        canvas.drawRoundRect(rect,radius,radius,paint)
        if(frame){
            paint.shader=null;paint.alpha=255;paint.style=Paint.Style.STROKE;paint.strokeWidth=1.6f
            paint.color=accent(rose)
            canvas.drawRoundRect(rect,radius,radius,paint)
        }
        v.setImageViewBitmap(R.id.co_widget_chrome,bitmap)
        val tint=accent(rose)
        for(id in listOf(R.id.co_widget_heading,R.id.co_widget_refresh,R.id.co_widget_settings))v.setTextColor(id,tint)
        for(id in listOf(R.id.co_frame_top,R.id.co_frame_bottom,R.id.co_frame_left,R.id.co_frame_right))v.setViewVisibility(id,android.view.View.GONE)
    }
}
