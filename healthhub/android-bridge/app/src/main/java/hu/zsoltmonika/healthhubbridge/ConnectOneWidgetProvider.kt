package hu.zsoltmonika.healthhubbridge

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.*
import java.time.LocalDate
import java.util.Locale

// Native home-screen widget. Configuration is appWidgetId-scoped; live data
// is refreshed only through a paired, server-authorized device lease.
private fun modes(c:Context) = listOf(WidgetLocale.text(c,"Levelezés","Mail"),WidgetLocale.text(c,"Naptár – Havi","Calendar – Month"),WidgetLocale.text(c,"Naptár – Agenda","Calendar – Agenda"),WidgetLocale.text(c,"Kombinált (korábbi)","Combined (legacy)"))
private val legacyDefaultColors = listOf("#C49A89", "#83B9E8", "#90C6A4", "#BDA5DF", "#E8C77F")
private val defaultColors = listOf("#EA4335", "#0078D4", "#7B61A8", "#34A853", "#64748B")
private val accounts = listOf("Gmail 1", "Outlook", "Microsoft 365", "Gmail 2", "Gmail 3")
private fun validColor(value: String) = Regex("^#[0-9A-Fa-f]{6}$").matches(value)
private fun Context.tr(h:String,e:String)=WidgetLocale.text(this,h,e)
private fun prefs(c: Context) = c.getSharedPreferences("connect_one_widget_pilot_v1", Context.MODE_PRIVATE)

internal data class ConnectOnePilotConfig(
    val type: Int = 0, val rose: Boolean = false, val opacity: Int = 92,
    val font: Int = 100, val rows: Int = 5, val days: Int = 7,
    val mask: Int = 31, val titles: Boolean = false, val monday: Boolean = true,
    val unreadOnly: Boolean = false, val frame: Boolean = true,
    val accountColors: List<String> = defaultColors
) {
    fun clean() = copy(type = type.coerceIn(0, 3), opacity = opacity.coerceIn(0, 100),
        font = font.coerceIn(85, 130), rows = rows.coerceIn(2, 12), days = days.coerceIn(1, 31), mask = mask and 31,
        accountColors = defaultColors.mapIndexed { i, fallback -> accountColors.getOrNull(i)?.takeIf { validColor(it) }?.uppercase(Locale.ROOT) ?: fallback })
    fun selected(i: Int) = mask and (1 shl i) != 0
    fun encode(): String {
        val c = clean()
        return (listOf(c.type, if (c.rose) 1 else 0, c.opacity, c.font, c.rows, c.days, c.mask,
            if (c.titles) 1 else 0, if (c.monday) 1 else 0, if (c.unreadOnly) 1 else 0, if (c.frame) 1 else 0)
            .map { it.toString() } + c.accountColors).joinToString(",")
    }
    fun portableCode(): String = "SHOCO1:" + encode()
    companion object {
        fun fromPortableCode(raw: String?): ConnectOnePilotConfig? {
            if (raw == null || raw.length > 512 || !raw.startsWith("SHOCO1:")) return null
            val body = raw.removePrefix("SHOCO1:")
            if (body.split(",").size != 16) return null
            val decoded = decode(body) ?: return null
            // Portable codes must be canonical, not silently clamped or repaired.
            if (decoded.encode() != body.uppercase(Locale.ROOT)) return null
            return decoded
        }
        fun decode(raw: String?): ConnectOnePilotConfig? {
            if (raw == null || raw.length > 512) return null
            val parts = raw.split(",")
            if (parts.size != 10 && parts.size != 16) return null
            val count = if (parts.size == 10) 10 else 11
            val a = parts.take(count).map { it.toIntOrNull() ?: return null }
            if (listOf(1, 7, 8, 9).any { a[it] !in 0..1 }) return null
            if (count == 11 && (a[10] !in 0..1 || parts.drop(11).any { !validColor(it) })) return null
            return ConnectOnePilotConfig(a[0], a[1] == 1, a[2], a[3], a[4], a[5], a[6],
                a[7] == 1, a[8] == 1, a[9] == 1, count == 10 || a[10] == 1,
                if (count == 10) defaultColors else parts.drop(11)).clean()
        }
    }
}

// Migrate known pre-Golden-Standard defaults only; explicit custom colors remain untouched.
private fun readConfig(c:Context,id:Int):ConnectOnePilotConfig? {
    val store=prefs(c)
    val config=ConnectOnePilotConfig.decode(store.getString("widget:$id",null))?:return null
    val marker="widgetGoldenStandardV3:$id"
    if(store.getBoolean(marker,false))return config
    val untouchedLegacyDefaults=config.opacity==75 && config.font==100 && config.rows==5 &&
        config.days==7 && config.mask==31 && !config.titles && config.monday &&
        !config.unreadOnly && config.frame && config.accountColors==legacyDefaultColors
    val migrated=config.copy(
        opacity=if(untouchedLegacyDefaults)92 else config.opacity,
        accountColors=if(config.accountColors==legacyDefaultColors)defaultColors else config.accountColors
    ).clean()
    val edit=store.edit().putBoolean(marker,true)
    if(migrated!=config)edit.putString("widget:$id",migrated.encode())
    if(!edit.commit())return config
    return migrated
}

class ConnectOneWidgetProvider : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        val requested = when(intent.action) {
            ACTION_AGENDA -> 2
            ACTION_MONTH -> 1
            ACTION_REFRESH -> -1
            ACTION_PREVIOUS -> -2
            ACTION_NEXT -> -3
            ACTION_DAY -> -4
            ACTION_ACCOUNT -> -5
            else -> null
        }
        if(requested == null) { super.onReceive(context,intent);return }
        val id=intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,AppWidgetManager.INVALID_APPWIDGET_ID)
        val manager=AppWidgetManager.getInstance(context)
        if(manager.getAppWidgetInfo(id)?.provider != ComponentName(context,ConnectOneWidgetProvider::class.java))return
        val cfg=readConfig(context,id)?:return
        val profile=ConnectOneNativeRefresh.owner(context)
        if(requested<=-2){
            if(profile==null)return
            val old=PremiumWidgetOptions.read(context,id,profile)
            val today=PremiumWidgetOptions.today()
            val month=old.month?:today.withDayOfMonth(1)
            val next=when(requested){
                -2,-3 -> {
                    if(cfg.type!=1)return
                    val target=month.plusMonths(if(requested==-2)-1 else 1)
                    if(kotlin.math.abs(target.toEpochDay()-today.toEpochDay())>365)return
                    old.copy(month=target,selected=if(target==today.withDayOfMonth(1))today else target)
                }
                -4 -> {
                    if(cfg.type!=1)return
                    val day=runCatching{LocalDate.parse(intent.getStringExtra("co_day"))}.getOrNull()?:return
                    if(day.withDayOfMonth(1)!=month)return
                    old.copy(month=month,selected=day)
                }
                else -> {
                    if(cfg.type!=0)return
                    val value=intent.getStringExtra("co_account")
                    if(value!=null&&value!=""&&!runCatching{java.util.UUID.fromString(value).toString().equals(value,true)}.getOrDefault(false))return
                    old.copy(account=value?.takeIf{it.isNotEmpty()})
                }
            }
            if(!PremiumWidgetOptions.save(context,id,profile,next))return
        }
        if(requested>=0) {
            if(cfg.type !in 1..2 || cfg.type==requested)return
            if(!prefs(context).edit().putString("widget:$id",cfg.copy(type=requested).encode()).commit())return
        }
        render(context,manager,id)
        ConnectOneNativeRefresh.schedule(context,afterPairing=true)
    }
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(context, manager, it) }
        ConnectOneNativeRefresh.schedule(context)
    }
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        render(context, manager, id)
        ConnectOneNativeRefresh.schedule(context)
    }
    override fun onDeleted(context: Context, ids: IntArray) {
        val edit = prefs(context).edit()
        ids.forEach { edit.remove("widget:$it");edit.remove("widgetVisualDefaultsV2:$it");PremiumWidgetOptions.remove(context,it) }
        edit.apply()
        ConnectOneNativeRefresh.stopIfEmpty(context)
    }
    override fun onDisabled(context: Context) { ConnectOneNativeRefresh.clear(context) }
    companion object {
        private const val ACTION_AGENDA="hu.zsoltmonika.healthhubbridge.CO_AGENDA"
        private const val ACTION_MONTH="hu.zsoltmonika.healthhubbridge.CO_MONTH"
        private const val ACTION_REFRESH="hu.zsoltmonika.healthhubbridge.CO_REFRESH"
        private const val ACTION_PREVIOUS="hu.zsoltmonika.healthhubbridge.CO_PREV"
        private const val ACTION_NEXT="hu.zsoltmonika.healthhubbridge.CO_NEXT"
        private const val ACTION_DAY="hu.zsoltmonika.healthhubbridge.CO_DAY"
        private const val ACTION_ACCOUNT="hu.zsoltmonika.healthhubbridge.CO_ACCOUNT"
        private fun collectionCommand(c:Context,id:Int,action:String):PendingIntent=PendingIntent.getBroadcast(c,id,Intent(c,ConnectOneWidgetProvider::class.java).setAction(action).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
        internal fun accountCommand(c:Context,id:Int,account:String):PendingIntent=PendingIntent.getBroadcast(c,id,Intent(c,ConnectOneWidgetProvider::class.java).setAction(ACTION_ACCOUNT).setData(Uri.parse("sho-widget://account/$id/"+(account.ifEmpty{"all"}))).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id).putExtra("co_account",account),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        private fun command(c:Context,id:Int,action:String):PendingIntent=PendingIntent.getBroadcast(c,id,Intent(c,ConnectOneWidgetProvider::class.java).setAction(action).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id),PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        internal fun render(c: Context, m: AppWidgetManager, id: Int, profile: String? = null, snapshot: ConnectOneLiveSnapshot? = null, diagnostic:String?=null) {
            val cfg = readConfig(c,id)
            val v = RemoteViews(c.packageName, R.layout.connect_one_widget)
            val intent = Intent(c, ConnectOneWidgetSettingsActivity::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_CONFIGURE
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            }
            val settings=PendingIntent.getActivity(c,id,intent,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            v.setOnClickPendingIntent(R.id.co_widget_settings,settings)
            v.setContentDescription(R.id.co_widget_settings,c.tr("Beállítások","Settings"))
            v.setContentDescription(R.id.co_widget_refresh,c.tr("Frissítés","Refresh"))
            v.setOnClickPendingIntent(R.id.co_widget_refresh,command(c,id,ACTION_REFRESH))
            val screen=if(cfg?.type in listOf(1,2)) "calendar" else "mail"
            // The header, like a row tap, opens the installed SHO application.
            val home=Intent(c,Sh9WebActivity::class.java).apply {
                data=Uri.parse("https://zsoltandmonika-cloud.github.io/berlet-app/sh9/connect-one/live.html?widgetHome=$screen")
                flags=Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            v.setOnClickPendingIntent(R.id.co_widget_heading,if(cfg==null)settings else PendingIntent.getActivity(c,id,home,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            v.setViewVisibility(R.id.co_widget_switch,if(cfg?.type in listOf(1,2))View.VISIBLE else View.GONE)
            v.setOnClickPendingIntent(R.id.co_widget_agenda,command(c,id,ACTION_AGENDA))
            v.setOnClickPendingIntent(R.id.co_widget_month,command(c,id,ACTION_MONTH))
            v.setTextViewText(R.id.co_widget_agenda,c.tr("Agenda","Agenda"))
            v.setTextViewText(R.id.co_widget_month,c.tr("Havi","Month"))
            v.setViewVisibility(R.id.co_widget_month_nav,if(cfg?.type==1)View.VISIBLE else View.GONE)
            v.setViewVisibility(R.id.co_widget_accounts,View.GONE)
            v.setOnClickPendingIntent(R.id.co_month_previous,command(c,id,ACTION_PREVIOUS))
            v.setOnClickPendingIntent(R.id.co_month_next,command(c,id,ACTION_NEXT))
            v.setPendingIntentTemplate(R.id.co_widget_grid,collectionCommand(c,id,ACTION_DAY))
            v.removeAllViews(R.id.co_widget_accounts)
            val rowIntent=Intent(c,Sh9WebActivity::class.java).apply {
                action=Sh9WebActivity.ACTION_CO_WIDGET_ITEM
                flags=Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            v.setPendingIntentTemplate(R.id.co_widget_list,PendingIntent.getActivity(c,id,rowIntent,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE))
            val owner=ConnectOneNativeRefresh.owner(c)
            PremiumWidgetChrome.apply(c,v,owner=="m"||owner==null&&cfg?.rose==true,cfg?.opacity?:85,cfg?.frame?:true)
            PremiumWidgetAvatar.render(c,v,owner)
            v.setTextViewText(R.id.co_widget_profile,when(owner){"m"->"Mónika";"z"->"Zsolt";else->"SHO"})
            v.setTextViewText(R.id.co_widget_count,"–")
            if (cfg == null) {
                v.setTextViewText(R.id.co_widget_heading, "Connect One")
                v.setTextViewText(R.id.co_widget_subtitle, c.tr("Beállítás szükséges", "Setup required"))
                v.setViewVisibility(R.id.co_widget_list, View.GONE)
                v.setViewVisibility(R.id.co_widget_grid, View.GONE)
                m.updateAppWidget(id, v)
                return
            }
            val roseTheme = ConnectOneNativeRefresh.owner(c)?.let { it=="m" } ?: cfg.rose
            val accent=PremiumWidgetChrome.accent(roseTheme)
            v.setInt(R.id.co_widget_switch,"setBackgroundResource",R.drawable.co_segment_container)
            val activeSegment=if(roseTheme)R.drawable.co_segment_rose_active else R.drawable.co_segment_platinum_active
            for((view,active) in listOf(R.id.co_widget_agenda to (cfg.type==2),R.id.co_widget_month to (cfg.type==1))) {
                v.setTextColor(view,if(active) Color.WHITE else accent)
                v.setInt(view,"setBackgroundResource",if(active)activeSegment else R.drawable.co_segment_inactive)
            }
            v.setTextViewTextSize(R.id.co_widget_heading, TypedValue.COMPLEX_UNIT_SP, 14f * cfg.font / 100)
            v.setTextViewText(R.id.co_widget_heading, "SHO Connect One")
            v.setTextViewText(R.id.co_widget_kind,if(cfg.type in 1..2)c.tr("Naptár","Calendar") else if(cfg.type==3)c.tr("Mail / Naptár","Mail / Calendar") else "E-mail")
            v.setViewVisibility(R.id.co_widget_count,if(cfg.type in listOf(0,3))View.VISIBLE else View.GONE)
            v.setViewVisibility(R.id.co_widget_mail_icon,if(cfg.type in listOf(0,3))View.VISIBLE else View.GONE)
            val options=owner?.let{PremiumWidgetOptions.read(c,id,it)}?:PremiumWidgetOptions()
            v.setTextViewText(R.id.co_month_label,(options.month?:PremiumWidgetOptions.today()).format(java.time.format.DateTimeFormatter.ofPattern("yyyy. MMMM",WidgetLocale.locale(c))))
            ConnectOneLiveWidgetRenderer.render(c,v,cfg,profile,snapshot,System.currentTimeMillis(),options,id)
            // Fixed, nonsecret status only. Never display response bodies or tokens.
            if(snapshot==null&&diagnostic in setOf("CO-WIDGET-AUTH","CO-WIDGET-LIMIT","CO-WIDGET-SERVER","CO-WIDGET-REQUEST","CO-WIDGET-DATA","CO-WIDGET-LEASE","CO-WIDGET-NETWORK"))
                v.setTextViewText(R.id.co_widget_subtitle,diagnostic)
            m.updateAppWidget(id, v)
        }
    }
}

class ConnectOneWidgetSettingsActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val manager = AppWidgetManager.getInstance(this)
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID ||
            manager.getAppWidgetInfo(id)?.provider != ComponentName(this, ConnectOneWidgetProvider::class.java)) {
            finish(); return
        }
        val original = readConfig(this,id) ?: ConnectOnePilotConfig()
        val panel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(24, 24, 24, 24) }
        fun label(value: String) { panel.addView(TextView(this).apply { text = value; textSize = 15f; setPadding(0, 12, 0, 4) }) }
        fun check(value: String, checked: Boolean) = CheckBox(this).apply { text = value; isChecked = checked; panel.addView(this) }
        fun slider(value: String, min: Int, max: Int, current: Int): SeekBar {
            val caption = TextView(this).apply { text = "$value: $current" }; panel.addView(caption)
            return SeekBar(this).apply {
                this.max = max - min; progress = current - min
                setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(bar: SeekBar?, progress: Int, fromUser: Boolean) { caption.text = "$value: "+(progress + min) }
                    override fun onStartTrackingTouch(bar: SeekBar?) {}
                    override fun onStopTrackingTouch(bar: SeekBar?) {}
                }); panel.addView(this)
            }
        }
        label("Connect One · " + tr("ÉLŐ WIDGET", "LIVE WIDGET"))
        label(tr("A Mail és Calendar widget közös SHO-párosítást használ. A jóváhagyás a Connect One-ban történik.", "Mail and Calendar share one SHO pairing. Approve in Connect One."))
        val autoPair=Button(this).apply { text=tr("Csatlakoztatás a Connect One-hoz","Connect to Connect One") }
        panel.addView(autoPair)
        panel.addView(Button(this).apply {
            text=tr("Kézi párosítás (tartalék)","Manual pairing (fallback)")
            setOnClickListener {
                val code=ConnectOneNativeRefresh.newPairingCode(this@ConnectOneWidgetSettingsActivity)
                if(code==null){Toast.makeText(this@ConnectOneWidgetSettingsActivity,tr("A készülékprofil nincs beállítva","Device profile not configured"),Toast.LENGTH_LONG).show();return@setOnClickListener}
                val clipboard=getSystemService(android.content.ClipboardManager::class.java)
                clipboard?.setPrimaryClip(android.content.ClipData.newPlainText("Connect One pairing challenge",code))
                Toast.makeText(this@ConnectOneWidgetSettingsActivity,tr("Illeszd be a Connect One Android widget menüjében","Paste in Connect One Android widget menu"),Toast.LENGTH_LONG).show()
            }
        })
        panel.addView(Button(this).apply {
            text=tr("Helyi párosítás törlése","Remove local pairing")
            setOnClickListener { ConnectOneNativeRefresh.clear(this@ConnectOneWidgetSettingsActivity) }
        })
        label(tr("Widget típus", "Widget type"))
        val type = Spinner(this).apply {
            adapter = ArrayAdapter(this@ConnectOneWidgetSettingsActivity, android.R.layout.simple_spinner_dropdown_item, modes(this@ConnectOneWidgetSettingsActivity))
            setSelection(original.type); panel.addView(this)
        }
        val rose = check(tr("Rosegold (Mónika) / Silver", "Rosegold (Mónika) / Silver"), ConnectOneNativeRefresh.owner(this)?.let { it=="m" } ?: original.rose).apply { isEnabled=ConnectOneNativeRefresh.owner(this@ConnectOneWidgetSettingsActivity)==null }
        val opacity = slider(tr("Háttér átlátszatlanság %", "Background opacity %"),0,100,original.opacity)
        val font = slider(tr("Betűméret %", "Font size %"),85,130,original.font)
        val rows = slider(tr("Sorok", "Rows"),2,12,original.rows)
        val days = slider(tr("Agenda napjai", "Agenda days"),1,31,original.days)
        val frame = check(tr("Widget kerete", "Widget frame"), original.frame)
        val titles = check(tr("Levéltárgyak és naptáresemények nevei (külön engedély)", "Mail subjects and calendar event titles (separate consent)"),original.titles)
        val owner=ConnectOneNativeRefresh.owner(this)
        val originalOptions=owner?.let{PremiumWidgetOptions.read(this,id,it)}?:PremiumWidgetOptions()
        val details=check(tr("Feladó, fontosság és eseményhelyszín (opcionális)","Sender, importance and event location (optional)"),originalOptions.details)
        val preview=check(tr("Rövid levélelőnézet (opcionális)","Short mail preview (optional)"),originalOptions.preview)
        label(tr("Az eseménynevek és levéltárgyak csak az első engedély bekapcsolásával jelennek meg. A helyszínhez és feladóhoz a második engedély is szükséges.","Event titles and mail subjects appear only when the first option is enabled. Locations and sender details also require the second option."))
        fun saveOptions():Boolean {
            val profile=owner?:return true
            val current=PremiumWidgetOptions.read(this,id,profile)
            val next=current.copy(details=titles.isChecked&&details.isChecked,preview=titles.isChecked&&details.isChecked&&preview.isChecked)
            return PremiumWidgetOptions.saveVerified(this,id,profile,next)
        }
        val monday = check(tr("Hétfői hétkezdet", "Monday week start"),original.monday)
        val unread = check(tr("Csak olvasatlan levelek", "Unread mail only"),original.unreadOnly)
        label(tr("A készülék profiljához tartozó aktív fiókok és szerveroldali fiókszínek.", "Active accounts and server account colors for this device profile."))
        fun readForm(): ConnectOnePilotConfig? {
            return ConnectOnePilotConfig(type.selectedItemPosition,rose.isChecked,opacity.progress,
                font.progress+85,rows.progress+2,days.progress+1,original.mask,titles.isChecked,monday.isChecked,
                unread.isChecked,frame.isChecked,original.accountColors).clean()
        }
        // Persist locally, read back, then replace any stale queued refresh.
        // Saving appearance must never require a new pairing or lease rotation.
        fun saveForm():Boolean {
            val cfg=readForm()?:return false
            val store=prefs(this)
            val oldConfig=store.getString("widget:$id",null)
            val configSaved=store.edit().putString("widget:$id",cfg.encode()).commit()
            val configVerified=ConnectOnePilotConfig.decode(store.getString("widget:$id",null))==cfg
            val optionsSaved=saveOptions()
            if(!configSaved||!configVerified||!optionsSaved) {
                store.edit().putString("widget:$id",oldConfig).commit()
                if(owner!=null)PremiumWidgetOptions.save(this,id,owner,originalOptions)
                Toast.makeText(this,tr("A beállítások mentése nem sikerült. A korábbi értékek megmaradtak.","Settings could not be saved. Previous values were restored."),Toast.LENGTH_LONG).show()
                return false
            }
            ConnectOneWidgetProvider.render(this,manager,id)
            ConnectOneNativeRefresh.scheduleAfterSettings(this)
            setResult(RESULT_OK,Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id))
            Toast.makeText(this,tr("Beállítások mentve és frissítés elindítva.","Settings saved and refresh started."),Toast.LENGTH_SHORT).show()
            return true
        }
        autoPair.setOnClickListener {
            val cfg=readForm()?:return@setOnClickListener
            val offer=ConnectOneNativeRefresh.preparePairing(this)?:run {
                Toast.makeText(this,tr("A készülékprofil nincs beállítva","Device profile not configured"),Toast.LENGTH_LONG).show()
                return@setOnClickListener
            }
            if(!saveOptions()||!prefs(this).edit().putString("widget:$id",cfg.encode()).commit()){
                Toast.makeText(this,tr("A beállítások mentése nem sikerült.","Settings could not be saved."),Toast.LENGTH_LONG).show()
                return@setOnClickListener
            }
            ConnectOneWidgetProvider.render(this,manager,id)
            setResult(RESULT_OK,Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id))
            startActivity(Intent(this,Sh9WebActivity::class.java).putExtra(Sh9WebActivity.EXTRA_CO_WIDGET_PAIR,offer.ticket))
            finish()
        }
        label(tr("Webes megjelenítési beállítások átvitele", "Transfer web appearance settings"))
        panel.addView(Button(this).apply {
            text = tr("Beállításkód másolása", "Copy settings code")
            setOnClickListener {
                val cfg = readForm() ?: return@setOnClickListener
                val clipboard = getSystemService(android.content.ClipboardManager::class.java) ?: return@setOnClickListener
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Connect One sample settings", cfg.portableCode()))
                if (Build.VERSION.SDK_INT <= 32) Toast.makeText(this@ConnectOneWidgetSettingsActivity,tr("Másolva", "Copied"),Toast.LENGTH_SHORT).show()
            }
        })
        panel.addView(Button(this).apply {
            text = tr("Beállításkód beillesztése", "Import settings code")
            setOnClickListener {
                val field = EditText(this@ConnectOneWidgetSettingsActivity).apply {
                    hint = "SHOCO1:..."
                    filters = arrayOf(android.text.InputFilter.LengthFilter(512))
                    inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
                }
                val dialog = android.app.AlertDialog.Builder(this@ConnectOneWidgetSettingsActivity)
                    .setTitle(tr("Minta widget importálása", "Import sample widget"))
                    .setView(field).setNegativeButton(android.R.string.cancel,null)
                    .setPositiveButton(tr("Betöltés", "Load"),null).create()
                dialog.setOnShowListener {
                    dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                        val cfg = ConnectOnePilotConfig.fromPortableCode(field.text.toString().trim())
                        if (cfg == null) {
                            field.error = tr("Érvénytelen beállításkód", "Invalid settings code")
                            return@setOnClickListener
                        }
                        type.setSelection(cfg.type);rose.isChecked=cfg.rose;opacity.progress=cfg.opacity
                        font.progress=cfg.font-85;rows.progress=cfg.rows-2;days.progress=cfg.days-1
                        titles.isChecked=cfg.titles;monday.isChecked=cfg.monday;unread.isChecked=cfg.unreadOnly;frame.isChecked=cfg.frame
                        dialog.dismiss()
                    }
                }
                dialog.show()
            }
        })
        panel.addView(Button(this).apply {
            text = tr("Mentés és frissítés", "Save and refresh")
            setOnClickListener {
                if(saveForm())finish()
            }
        })
        setContentView(ScrollView(this).apply { addView(panel) })
    }
}
