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
        val bitmap=panel(rose,opacity,frame)
        v.setImageViewBitmap(R.id.co_widget_chrome,bitmap)
        v.setInt(R.id.co_widget_count,"setBackgroundResource",if(rose)R.drawable.co_premium_pill_rose else R.drawable.co_premium_pill)
        // One outer frame only. List rows sit directly on the graphite surface.
        v.setInt(R.id.co_widget_list,"setBackgroundColor",Color.TRANSPARENT)
        v.setImageViewBitmap(R.id.co_widget_mark,mark(rose))
        v.setImageViewBitmap(R.id.co_widget_separator,separator(rose,true))
        v.setTextColor(R.id.co_widget_kind,accent(rose))
        for(id in listOf(R.id.co_widget_heading,R.id.co_widget_refresh,R.id.co_widget_settings))v.setTextColor(id,if(id==R.id.co_widget_heading)0xFFF5F1EE.toInt() else accent(rose))
        for(id in listOf(R.id.co_frame_top,R.id.co_frame_bottom,R.id.co_frame_left,R.id.co_frame_right))v.setViewVisibility(id,android.view.View.GONE)
    }
    fun panel(rose:Boolean,opacity:Int,frame:Boolean):Bitmap {
        val width=360
        val height=480
        val bitmap=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
        val canvas=Canvas(bitmap)
        val rect=RectF(1f,1f,359f,479f)
        val radius=5f
        val alpha=opacity.coerceIn(0,100)*255/100
        val shine=if(rose)0xFFF8DDE5.toInt() else 0xFFE6EDF5.toInt()
        val metal=accent(rose)
        val dark=if(rose)0xFF69505F.toInt() else 0xFF566779.toInt()
        val p=Paint(Paint.ANTI_ALIAS_FLAG)
        val clip=Path().apply{addRoundRect(rect,radius,radius,Path.Direction.CW)}
        canvas.save();canvas.clipPath(clip)
        p.shader=LinearGradient(0f,0f,360f,480f,intArrayOf(0xFF141417.toInt(),0xFF252327.toInt(),0xFF19191D.toInt()),floatArrayOf(0f,.52f,1f),Shader.TileMode.CLAMP)
        p.alpha=alpha;canvas.drawRect(rect,p)
        if(frame){
            // The approved reference has a narrow, bright curved metallic upper-right sweep.
            val sweep=Path().apply{moveTo(154f,105f);cubicTo(238f,100f,295f,31f,359f,3f)}
            val ribbon=Path(sweep).apply{lineTo(359f,15f);cubicTo(290f,45f,232f,109f,154f,105f);close()}
            p.shader=RadialGradient(304f,29f,140f,intArrayOf((metal and 0xFFFFFF) or 0x85000000.toInt(),Color.TRANSPARENT),null,Shader.TileMode.CLAMP)
            p.alpha=alpha;canvas.drawRect(RectF(80f,0f,360f,145f),p)
            p.shader=LinearGradient(155f,105f,359f,3f,intArrayOf(Color.TRANSPARENT,dark,metal),floatArrayOf(0f,.60f,1f),Shader.TileMode.CLAMP)
            canvas.drawPath(ribbon,p)
            p.style=Paint.Style.STROKE;p.strokeWidth=1.25f
            p.shader=LinearGradient(154f,105f,359f,3f,intArrayOf(Color.TRANSPARENT,metal,shine),floatArrayOf(0f,.55f,1f),Shader.TileMode.CLAMP)
            canvas.drawPath(sweep,p)
            p.style=Paint.Style.FILL
            p.shader=RadialGradient(180f,479f,78f,intArrayOf((shine and 0xFFFFFF) or 0x88000000.toInt(),Color.TRANSPARENT),null,Shader.TileMode.CLAMP)
            canvas.drawRect(RectF(70f,444f,290f,480f),p)
        }
        canvas.restore()
        if(frame){
            p.style=Paint.Style.STROKE;p.strokeWidth=1.55f;p.alpha=255
            p.shader=LinearGradient(0f,0f,360f,480f,intArrayOf(shine,metal,dark,metal,shine),floatArrayOf(0f,.25f,.53f,.76f,1f),Shader.TileMode.CLAMP)
            canvas.drawRoundRect(rect,radius,radius,p)
        }
        return bitmap
    }
    fun separator(rose:Boolean,strong:Boolean=false):Bitmap {
        val b=Bitmap.createBitmap(320,2,Bitmap.Config.ARGB_8888)
        val p=Paint().apply{shader=LinearGradient(0f,0f,320f,0f,intArrayOf(0x337F7780,if(strong)accent(rose) else (accent(rose) and 0xFFFFFF) or 0x88000000.toInt(),0x337F7780),floatArrayOf(0f,.48f,1f),Shader.TileMode.CLAMP)}
        Canvas(b).drawRect(0f,0f,320f,2f,p);return b
    }
    fun mark(rose:Boolean):Bitmap {
        val b=Bitmap.createBitmap(64,64,Bitmap.Config.ARGB_8888);val cv=Canvas(b)
        val p=Paint(Paint.ANTI_ALIAS_FLAG).apply{style=Paint.Style.STROKE;strokeWidth=5f;strokeJoin=Paint.Join.MITER;shader=LinearGradient(0f,0f,64f,64f,if(rose)intArrayOf(0xFFF8DDE5.toInt(),0xFF9A657D.toInt(),0xFFF0C9D7.toInt()) else intArrayOf(0xFFE6EDF5.toInt(),0xFF8496AD.toInt(),0xFFD5DEE8.toInt()),null,Shader.TileMode.CLAMP)}
        val s=Path().apply{moveTo(54f,21f);lineTo(32f,8f);lineTo(10f,21f);lineTo(10f,30f);lineTo(45f,49f);lineTo(32f,56f);lineTo(10f,43f);lineTo(10f,37f)}
        cv.drawPath(s,p);return b
    }
    fun premiumMonogram(color:Int,letters:String,rose:Boolean):Bitmap {
        val b=Bitmap.createBitmap(80,80,Bitmap.Config.ARGB_8888);val cv=Canvas(b)
        val p=Paint(Paint.ANTI_ALIAS_FLAG)
        // Theme rim, with the original provider color retained in the subtle inner tint.
        val rim=accent(rose)
        p.shader=LinearGradient(0f,0f,80f,80f,intArrayOf(rim,if(rose)0xFF84596D.toInt() else 0xFF677D94.toInt(),rim),null,Shader.TileMode.CLAMP)
        cv.drawCircle(40f,40f,39f,p)
        p.shader=LinearGradient(0f,0f,80f,80f,intArrayOf(if(rose)0xFF906A7B.toInt() else 0xFF667C92.toInt(),if(rose)0xFF503B49.toInt() else 0xFF303A47.toInt()),null,Shader.TileMode.CLAMP)
        cv.drawCircle(40f,40f,36.5f,p)
        p.shader=null;p.color=(color and 0xFFFFFF) or 0x30000000;cv.drawCircle(40f,40f,36.5f,p)
        p.color=0xFFF8F4F2.toInt();p.textSize=30f;p.typeface=Typeface.create("sans-serif-medium",Typeface.NORMAL);p.textAlign=Paint.Align.CENTER
        cv.drawText(letters,40f,40f-(p.ascent()+p.descent())/2,p);return b
    }
}
