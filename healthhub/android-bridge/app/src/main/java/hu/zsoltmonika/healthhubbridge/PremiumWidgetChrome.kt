package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.graphics.*
import android.widget.RemoteViews

// Common native quiet-luxury palette and rounded metallic panel.
// Render only local shapes: no remote images or permission additions.
internal object PremiumWidgetChrome {
    fun accent(rose:Boolean):Int=Color.parseColor(if(rose)"#D9A8B8" else "#D5DEE8")
    // Canonical shared widget gradients: exact approved Rosegold and Platinum stops.
    private fun palette(rose:Boolean)=if(rose)intArrayOf(
        Color.parseColor("#171C25"),Color.parseColor("#252B36"),Color.parseColor("#363541")
    ) else intArrayOf(
        Color.parseColor("#151C25"),Color.parseColor("#26313D"),Color.parseColor("#39485A")
    )
    @JvmStatic fun miniBackground(c:Context,opacity:Int,fallbackRose:Boolean):android.graphics.drawable.GradientDrawable {
        val rose=ConnectOneNativeRefresh.owner(c)?.let{it=="m"}?:fallbackRose
        val alpha=opacity.coerceIn(0,100)*255/100
        return android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
            palette(rose).map{(it and 0xFFFFFF) or (alpha shl 24)}.toIntArray()).apply{
            setStroke((1.2f*c.resources.displayMetrics.density).toInt().coerceAtLeast(1),(accent(rose) and 0xFFFFFF) or (alpha shl 24))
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
        cv.drawRoundRect(rect,7f,7f,p);p.shader=null;p.style=Paint.Style.STROKE;p.strokeWidth=if(active)3f else 1.5f;p.color=if(active)softColor(color) else (softColor(color) and 0xFFFFFF) or 0x88000000.toInt();cv.drawRoundRect(rect,7f,7f,p);return b
    }
    fun apply(c:Context,v:RemoteViews,rose:Boolean,opacity:Int,frame:Boolean) {
        // Fixed bitmap geometry: density must not multiply the corner radius.
        // Bounded bitmap: Android RemoteViews supports ImageView bitmap backgrounds.
        val width=360
        val height=480
        val bitmap=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
        val canvas=Canvas(bitmap)
        val rect=RectF(1f,1f,width-1f,height-1f)
        val radius=5f
        val colors=if(rose)intArrayOf(0xFF17191F.toInt(),0xFF25232C.toInt(),0xFF302A34.toInt()) else intArrayOf(0xFF151C25.toInt(),0xFF222A34.toInt(),0xFF303A46.toInt())
        val alpha=opacity.coerceIn(0,100)*255/100
        val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader=LinearGradient(0f,0f,width.toFloat(),height.toFloat(),colors,floatArrayOf(0f,.5f,1f),Shader.TileMode.CLAMP)
            this.alpha=alpha
        }
        canvas.drawRoundRect(rect,radius,radius,paint)
        if(frame){
            val path=Path().apply{addRoundRect(rect,radius,radius,Path.Direction.CW)}
            canvas.save();canvas.clipPath(path)
            val shine=if(rose)0xFFF0C9D7.toInt() else 0xFFE6EDF5.toInt()
            paint.shader=RadialGradient(width*.85f,height*.99f,width*.8f,intArrayOf((shine and 0xFFFFFF) or 0x88000000.toInt(),Color.TRANSPARENT),null,Shader.TileMode.CLAMP)
            paint.alpha=(alpha*.44f).toInt();canvas.drawRect(rect,paint)
            // Subtle metallic sweep, localized to the top edge; never behind the inbox rows.
            paint.shader=LinearGradient(0f,0f,width.toFloat(),height*.24f,intArrayOf(Color.TRANSPARENT,(shine and 0xFFFFFF) or 0x28000000,Color.TRANSPARENT),floatArrayOf(0f,.65f,1f),Shader.TileMode.CLAMP)
            val sweep=Path().apply{moveTo(width*.32f,0f);lineTo(width.toFloat(),0f);lineTo(width.toFloat(),height*.055f);quadTo(width*.78f,height*.045f,width*.32f,height*.16f);close()}
            canvas.drawPath(sweep,paint);canvas.restore()
            paint.style=Paint.Style.STROKE;paint.strokeWidth=1.6f;paint.alpha=255
            paint.shader=LinearGradient(0f,0f,width.toFloat(),height.toFloat(),intArrayOf(shine,accent(rose),shine),floatArrayOf(0f,.5f,1f),Shader.TileMode.CLAMP)
            canvas.drawRoundRect(rect,radius,radius,paint)
        }
        v.setImageViewBitmap(R.id.co_widget_chrome,bitmap)
        v.setInt(R.id.co_widget_count,"setBackgroundResource",if(rose)R.drawable.co_premium_pill_rose else R.drawable.co_premium_pill)
        v.setInt(R.id.co_widget_list,"setBackgroundResource",if(rose)R.drawable.co_premium_list_rose else R.drawable.co_premium_list)
        val tint=accent(rose)
        for(id in listOf(R.id.co_widget_heading,R.id.co_widget_refresh,R.id.co_widget_settings))v.setTextColor(id,tint)
        for(id in listOf(R.id.co_frame_top,R.id.co_frame_bottom,R.id.co_frame_left,R.id.co_frame_right))v.setViewVisibility(id,android.view.View.GONE)
    }
}
