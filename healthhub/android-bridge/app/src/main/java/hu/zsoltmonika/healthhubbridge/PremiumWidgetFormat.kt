package hu.zsoltmonika.healthhubbridge

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

internal object PremiumWidgetFormat {
    val zone=ZoneId.of("Europe/Budapest")
    fun sender(raw:String):String=raw.substringBefore('<').trim().trim('"').ifBlank{raw.substringAfter('<').substringBefore('>').trim()}.ifBlank{raw}
    fun initials(raw:String):String=sender(raw).split(Regex("[^\\p{L}\\p{N}]+")).filter{it.isNotBlank()}.take(2).map{it.first().uppercaseChar()}.joinToString("").ifBlank{"•"}
    fun number(n:Int,locale:Locale):String=java.text.NumberFormat.getIntegerInstance(locale).format(n)
    fun time(at:Instant):String=DateTimeFormatter.ofPattern("HH:mm").withZone(zone).format(at)
    fun date(at:Instant,locale:Locale):String=DateTimeFormatter.ofPattern("MMM d., EEEE",locale).withZone(zone).format(at)
    fun sameDay(a:Instant,b:Instant):Boolean=a.atZone(zone).toLocalDate()==b.atZone(zone).toLocalDate()
}
