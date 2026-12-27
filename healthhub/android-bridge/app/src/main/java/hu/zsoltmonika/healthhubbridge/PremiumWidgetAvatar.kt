package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.graphics.*
import android.util.Base64
import android.view.View
import android.widget.RemoteViews
import java.net.HttpURLConnection
import java.net.URL

// The canonical existing SHO profile selector photo source, not a new public copy.
// Only the local device owner's photo is retained in process memory.
internal object PremiumWidgetAvatar {
    private const val SOURCE="https://zsoltandmonika-cloud.github.io/berlet-app/healthhub/golden-standard-avatars-v529.js"
    @Volatile private var cached:Pair<String,Bitmap>?=null
    @Volatile private var checkedAt=0L
    fun refresh(c:Context,profile:String){
        if(profile !in setOf("m","z")||ConnectOneNativeRefresh.owner(c)!=profile)return
        if(cached?.first==profile&&System.currentTimeMillis()-checkedAt<24*3600_000L)return
        cached=null
        runCatching {
            val connection=(URL(SOURCE).openConnection() as HttpURLConnection).apply{instanceFollowRedirects=false;connectTimeout=5000;readTimeout=5000}
            try{
                require(connection.responseCode==200)
                val raw=connection.inputStream.use{input->
                    val out=java.io.ByteArrayOutputStream();val buffer=ByteArray(4096)
                    while(true){val size=input.read(buffer);if(size<0)break;require(out.size()+size<=512_000);out.write(buffer,0,size)}
                    out.toString("UTF-8")
                }
                val encoded=Regex("\\b"+profile+":\"data:image/webp;base64,([A-Za-z0-9+/=]+)\"").find(raw)?.groupValues?.get(1)?:error("photo_unavailable")
                require(encoded.length<=256_000)
                val bytes=Base64.decode(encoded,Base64.DEFAULT)
                val bounds=BitmapFactory.Options().apply{inJustDecodeBounds=true}
                BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds)
                require(bounds.outWidth in 1..2048&&bounds.outHeight in 1..2048)
                val photo=BitmapFactory.decodeByteArray(bytes,0,bytes.size)?:error("photo_unavailable")
                val bitmap=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888)
                val canvas=Canvas(bitmap)
                val paint=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                val size=minOf(photo.width,photo.height)
                val left=(photo.width-size)/2;val top=(photo.height-size)/2
                val path=Path().apply{addCircle(48f,48f,44f,Path.Direction.CW)}
                canvas.drawCircle(48f,48f,47f,Paint(Paint.ANTI_ALIAS_FLAG).apply{color=PremiumWidgetChrome.accent(profile=="m")})
                canvas.save();canvas.clipPath(path)
                canvas.drawBitmap(photo,Rect(left,top,left+size,top+size),RectF(4f,4f,92f,92f),paint);canvas.restore();photo.recycle()
                if(ConnectOneNativeRefresh.owner(c)==profile){cached=profile to bitmap;checkedAt=System.currentTimeMillis()}
            }finally{connection.disconnect()}
        }
    }
    @JvmStatic fun ownerPhoto(c:Context):Bitmap?=cached?.takeIf{it.first==ConnectOneNativeRefresh.owner(c)}?.second
    fun render(c:Context,v:RemoteViews,profile:String?){
        val photo=cached?.takeIf{it.first==profile&&profile==ConnectOneNativeRefresh.owner(c)}?.second
        if(photo==null){v.setViewVisibility(R.id.co_widget_avatar,View.GONE);return}
        v.setImageViewBitmap(R.id.co_widget_avatar,photo);v.setViewVisibility(R.id.co_widget_avatar,View.VISIBLE)
    }
}
