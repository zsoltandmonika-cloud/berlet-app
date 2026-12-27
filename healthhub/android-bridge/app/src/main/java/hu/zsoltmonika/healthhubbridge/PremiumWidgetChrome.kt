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
    fun softColor(color:Int):Int=Color.rgb((Color.red(color)*.58+78).toInt().coerceAtMost(255),(Color.green(color)*.58+70).toInt().coerceAtMost(255),(Color.blue(color)*.58+84).toInt().coerceAtMost(255))
    fun monogram(color:Int,letters:String):Bitmap {
        val b=Bitmap.createBitmap(80,80,Bitmap.Config.ARGB_8888);val cv=Canvas(b)
        val p=Paint(Paint.ANTI_ALIAS_FLAG).apply{this.color=softColor(color)}
        cv.drawCircle(40f,40f,38f,p);p.color=Color.WHITE;p.textSize=29f;p.typeface=Typeface.create("sans-serif-medium",Typeface.NORMAL);p.textAlign=Paint.Align.CENTER
        cv.drawText(letters,40f,40f-(p.ascent()+p.descent())/2,p);return b
    }
    fun chip(color:Int,active:Boolean):Bitmap {
        val b=Bitmap.createBitmap(180,82,Bitmap.Config.ARGB_8888);val cv=Canvas(b);val rect=RectF(2f,2f,178f,80f)
        val p=Paint(Paint.ANTI_ALIAS_FLAG).apply{shader=LinearGradient(0f,0f,0f,82f,intArrayOf(if(active)softColor(color) else 0xFF394553.toInt(),if(active)0xFF222A37.toInt() else 0xFF18212E.toInt()),null,Shader.TileMode.CLAMP)}
        cv.drawRoundRect(rect,13f,13f,p);p.shader=null;p.style=Paint.Style.STROKE;p.strokeWidth=if(active)3f else 1.5f;p.color=if(active)softColor(color) else 0x887E91A7.toInt();cv.drawRoundRect(rect,13f,13f,p);return b
    }
    fun apply(c:Context,v:RemoteViews,rose:Boolean,opacity:Int,frame:Boolean) {
        val density=c.resources.displayMetrics.density
        // Bounded bitmap: Android RemoteViews supports ImageView bitmap backgrounds.
        val width=360
        val height=480
        val bitmap=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
        val canvas=Canvas(bitmap)
        val rect=RectF(1f,1f,width-1f,height-1f)
        val radius=(18f*density.coerceIn(1f,2f)).coerceAtMost(34f)
        val colors=if(rose)intArrayOf(0xFF70464D.toInt(),0xFF32232C.toInt(),0xFF241D26.toInt(),0xFF57343C.toInt())
            else intArrayOf(0xFF435160.toInt(),0xFF1E2938.toInt(),0xFF131C29.toInt(),0xFF394958.toInt())
        val alpha=opacity.coerceIn(0,100)*255/100
        val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader=LinearGradient(0f,0f,width.toFloat(),height.toFloat(),colors,floatArrayOf(0f,.26f,.76f,1f),Shader.TileMode.CLAMP)
            this.alpha=alpha
        }
        canvas.drawRoundRect(rect,radius,radius,paint)
        if(frame){
            val path=Path().apply{addRoundRect(rect,radius,radius,Path.Direction.CW)}
            canvas.save();canvas.clipPath(path)
            val shine=if(rose)0xFFFFD1BC.toInt() else 0xFFDCEBFF.toInt()
            paint.shader=RadialGradient(width*.85f,height*.99f,width*.8f,intArrayOf((shine and 0xFFFFFF) or 0x88000000.toInt(),Color.TRANSPARENT),null,Shader.TileMode.CLAMP)
            paint.alpha=alpha;canvas.drawRect(rect,paint);canvas.restore()
            paint.style=Paint.Style.STROKE;paint.strokeWidth=2.2f;paint.alpha=255
            paint.shader=LinearGradient(0f,0f,width.toFloat(),height.toFloat(),intArrayOf(shine,accent(rose),0x445C6878,shine),floatArrayOf(0f,.22f,.72f,1f),Shader.TileMode.CLAMP)
            canvas.drawRoundRect(rect,radius,radius,paint)
        }
        v.setImageViewBitmap(R.id.co_widget_chrome,bitmap)
        val tint=accent(rose)
        for(id in listOf(R.id.co_widget_heading,R.id.co_widget_refresh,R.id.co_widget_settings))v.setTextColor(id,tint)
        for(id in listOf(R.id.co_frame_top,R.id.co_frame_bottom,R.id.co_frame_left,R.id.co_frame_right))v.setViewVisibility(id,android.view.View.GONE)
    }
}
