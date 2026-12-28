package hu.zsoltmonika.healthhubbridge

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// Render in the host's aspect ratio, bounded for RemoteViews transactions.
// The output radius maps back to the same dp on both axes with fitXY.
internal data class PremiumWidgetGeometry(val width:Int,val height:Int,val radius:Float,val stroke:Float) {
    companion object {
        fun fromDp(widthDp:Int,heightDp:Int):PremiumWidgetGeometry {
            val w=widthDp.takeIf{it>0}?.coerceIn(48,2000)?:360
            val h=heightDp.takeIf{it>0}?.coerceIn(48,2000)?:480
            val scale=min(1f,480f/max(w,h))
            val width=(w*scale).roundToInt().coerceAtLeast(1)
            val height=(h*scale).roundToInt().coerceAtLeast(1)
            val radius=min(18f*scale,min(width,height)*.25f)
            return PremiumWidgetGeometry(width,height,radius,max(1f,1.4f*scale))
        }
    }
}
