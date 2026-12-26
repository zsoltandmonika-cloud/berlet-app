package hu.zsoltmonika.healthhubbridge

import android.app.Activity
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.*
import java.time.LocalDate
import java.util.Locale

// Synthetic home-screen pilot only. Never fetch, store or render real account data.
// Configuration keys are appWidgetId-scoped; profile selection is a visual theme,
// not authentication. Live account authorization is a separate release gate.
private val modes = listOf("Mail", "Calendar", "Agenda", "Combined")
private val defaultColors = listOf("#C49A89", "#83B9E8", "#90C6A4", "#BDA5DF", "#E8C77F")
private val accounts = listOf("Gmail 1", "Outlook", "Microsoft 365", "Gmail 2", "Gmail 3")
private fun validColor(value: String) = Regex("^#[0-9A-Fa-f]{6}$").matches(value)
private fun hu() = Locale.getDefault().language == "hu"
private fun tr(h: String, e: String) = if (hu()) h else e
private fun prefs(c: Context) = c.getSharedPreferences("connect_one_widget_pilot_v1", Context.MODE_PRIVATE)

internal data class ConnectOnePilotConfig(
    val type: Int = 0, val rose: Boolean = false, val opacity: Int = 75,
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

class ConnectOneWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(context, manager, it) }
    }
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        render(context, manager, id)
    }
    override fun onDeleted(context: Context, ids: IntArray) {
        val edit = prefs(context).edit()
        ids.forEach { edit.remove("widget:$it") }
        edit.apply()
    }
    companion object {
        fun render(c: Context, m: AppWidgetManager, id: Int) {
            val cfg = ConnectOnePilotConfig.decode(prefs(c).getString("widget:$id", null))
            val v = RemoteViews(c.packageName, R.layout.connect_one_widget)
            val intent = Intent(c, ConnectOneWidgetSettingsActivity::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_CONFIGURE
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            }
            v.setOnClickPendingIntent(R.id.co_widget_heading, PendingIntent.getActivity(c, id, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            if (cfg == null) {
                v.setTextViewText(R.id.co_widget_heading, "Connect One")
                v.setTextViewText(R.id.co_widget_subtitle, tr("Beállítás szükséges · MINTA", "Setup required · SAMPLE"))
                v.setViewVisibility(R.id.co_widget_list, View.GONE)
                v.setViewVisibility(R.id.co_widget_grid, View.GONE)
                m.updateAppWidget(id, v)
                return
            }
            val rgb = if (cfg.rose) 0x20171B else 0x11161E
            v.setInt(R.id.co_widget_root, "setBackgroundColor", ((cfg.opacity * 255 / 100) shl 24) or rgb)
            val accent = Color.parseColor(if (cfg.rose) "#E0B2A1" else "#C4CDD8")
            v.setTextColor(R.id.co_widget_heading, accent)
            listOf(R.id.co_frame_top, R.id.co_frame_bottom, R.id.co_frame_left, R.id.co_frame_right).forEach { edge ->
                v.setInt(edge, "setBackgroundColor", accent)
                v.setViewVisibility(edge, if (cfg.frame) View.VISIBLE else View.GONE)
            }
            v.setTextViewTextSize(R.id.co_widget_heading, TypedValue.COMPLEX_UNIT_SP, 15f * cfg.font / 100)
            v.setTextViewText(R.id.co_widget_heading, "Connect One · " + modes[cfg.type])
            v.setTextViewText(R.id.co_widget_subtitle, tr("MINTAADATOK · nincs fiók", "SAMPLE DATA · no account"))
            v.setViewVisibility(R.id.co_widget_list, View.GONE)
            v.setViewVisibility(R.id.co_widget_grid, View.GONE)
            if (Build.VERSION.SDK_INT >= 31) {
                if (cfg.type == 1) {
                    v.setTextViewText(R.id.co_widget_subtitle, tr("2026. december · MINTA", "December 2026 · SAMPLE"))
                    val collection = RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
                    val first = LocalDate.of(2026, 12, 1)
                    val offset = if (cfg.monday) first.dayOfWeek.value - 1 else first.dayOfWeek.value % 7
                    val headers = if (cfg.monday) listOf("H","K","Sze","Cs","P","Szo","V") else listOf("V","H","K","Sze","Cs","P","Szo")
                    val days = if (hu()) headers else if (cfg.monday) listOf("M","T","W","T","F","S","S") else listOf("S","M","T","W","T","F","S")
                    days.forEachIndexed { i, label ->
                        val cell = RemoteViews(c.packageName, R.layout.connect_one_widget_cell)
                        cell.setTextViewText(R.id.co_cell_text, label)
                        cell.setTextViewTextSize(R.id.co_cell_text, TypedValue.COMPLEX_UNIT_SP, 12f * cfg.font / 100)
                        collection.addItem(i.toLong(), cell)
                    }
                    repeat(42) { i ->
                        val date = first.minusDays(offset.toLong()).plusDays(i.toLong())
                        val cell = RemoteViews(c.packageName, R.layout.connect_one_widget_cell)
                        val account = listOf(26,27,29,31).indexOf(date.dayOfMonth)
                        val marked = date.monthValue == 12 && account >= 0 && cfg.selected(account)
                        cell.setTextViewText(R.id.co_cell_text, date.dayOfMonth.toString() + if (marked) "•" else "")
                        cell.setTextColor(R.id.co_cell_text, if (marked) Color.parseColor(cfg.accountColors[account]) else if (date.monthValue == 12) Color.WHITE else 0xFF999999.toInt())
                        cell.setTextViewTextSize(R.id.co_cell_text, TypedValue.COMPLEX_UNIT_SP, 12f * cfg.font / 100)
                        collection.addItem((i + 7).toLong(), cell)
                    }
                    v.setRemoteAdapter(R.id.co_widget_grid, collection.build())
                    v.setViewVisibility(R.id.co_widget_grid, View.VISIBLE)
                } else {
                    val collection = RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
                    val rows = mutableListOf<Triple<Int, String, String>>()
                    if (cfg.type == 0 || cfg.type == 3) {
                        accounts.indices.filter { cfg.selected(it) && (!cfg.unreadOnly || it % 2 == 0) }.forEach { i ->
                            rows.add(Triple(i, if (cfg.titles) tr("Mintalevél", "Sample message") + " " + (i + 1) else tr("Levél", "Message"), accounts[i]))
                        }
                    }
                    if (cfg.type == 2 || cfg.type == 3) {
                        accounts.indices.filter { cfg.selected(it) && it < cfg.days }.forEach { i ->
                            rows.add(Triple(i, if (cfg.titles) tr("Mintaesemény", "Sample event") + " " + (i + 1) else tr("Esemény", "Event"), accounts[i] + " · " + (26 + i) + ". 09:00"))
                        }
                    }
                    rows.take(cfg.rows).forEachIndexed { index, row ->
                        val item = RemoteViews(c.packageName, R.layout.connect_one_widget_row)
                        item.setInt(R.id.co_row_color, "setBackgroundColor", Color.parseColor(cfg.accountColors[row.first]))
                        item.setTextViewText(R.id.co_row_title, row.second)
                        item.setTextViewText(R.id.co_row_caption, row.third)
                        item.setTextViewTextSize(R.id.co_row_title, TypedValue.COMPLEX_UNIT_SP, 13f * cfg.font / 100)
                        item.setTextViewTextSize(R.id.co_row_caption, TypedValue.COMPLEX_UNIT_SP, 10f * cfg.font / 100)
                        collection.addItem(index.toLong(), item)
                    }
                    v.setRemoteAdapter(R.id.co_widget_list, collection.build())
                    v.setViewVisibility(R.id.co_widget_list, View.VISIBLE)
                    if (rows.isEmpty()) {
                        v.setTextViewText(R.id.co_widget_fallback, tr("Nincs kiválasztott mintatétel", "No selected sample items"))
                        v.setViewVisibility(R.id.co_widget_fallback, View.VISIBLE)
                    }
                }
            } else {
                v.setTextViewText(R.id.co_widget_fallback, tr("A görgethető előnézet Android 12+ készüléket igényel.", "Scrollable preview requires Android 12+."))
                v.setViewVisibility(R.id.co_widget_fallback, View.VISIBLE)
            }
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
        val original = ConnectOnePilotConfig.decode(prefs(this).getString("widget:$id", null)) ?: ConnectOnePilotConfig()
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
        label("Connect One · " + tr("MINTA WIDGET", "SAMPLE WIDGET"))
        label(tr("Nincs éles fiók vagy személyes adat.", "No live account or personal data."))
        label(tr("Widget típus", "Widget type"))
        val type = Spinner(this).apply {
            adapter = ArrayAdapter(this@ConnectOneWidgetSettingsActivity, android.R.layout.simple_spinner_dropdown_item, modes)
            setSelection(original.type); panel.addView(this)
        }
        val rose = check(tr("Rosegold (Mónika) / Silver", "Rosegold (Mónika) / Silver"), original.rose)
        val opacity = slider(tr("Háttér átlátszatlanság %", "Background opacity %"),0,100,original.opacity)
        val font = slider(tr("Betűméret %", "Font size %"),85,130,original.font)
        val rows = slider(tr("Sorok", "Rows"),2,12,original.rows)
        val days = slider(tr("Agenda napjai", "Agenda days"),1,31,original.days)
        val frame = check(tr("Widget kerete", "Widget frame"), original.frame)
        val titles = check(tr("Minta tárgyak és eseménynevek", "Sample subjects and event names"),original.titles)
        val monday = check(tr("Hétfői hétkezdet", "Monday week start"),original.monday)
        val unread = check(tr("Csak olvasatlan mintalevelek", "Unread sample mail only"),original.unreadOnly)
        label(tr("Mintafiókok", "Sample accounts"))
        val selected = accounts.mapIndexed { i, account -> check(account,original.selected(i)) }
        label(tr("Egyéni fiókszínek (#RRGGBB)", "Custom account colors (#RRGGBB)"))
        val colorFields = accounts.mapIndexed { i, account ->
            label(account)
            EditText(this).apply {
                setSingleLine(true); setText(original.accountColors[i])
                inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
                filters = arrayOf(android.text.InputFilter.LengthFilter(7))
                panel.addView(this)
            }
        }
        fun readForm(): ConnectOnePilotConfig? {
            var mask = 0
            selected.forEachIndexed { i, box -> if (box.isChecked) mask = mask or (1 shl i) }
            val chosenColors = colorFields.map { it.text.toString().trim() }
            val invalid = chosenColors.indexOfFirst { !validColor(it) }
            if (invalid >= 0) {
                colorFields[invalid].error = tr("Érvénytelen szín (#RRGGBB)", "Invalid color (#RRGGBB)")
                colorFields[invalid].requestFocus()
                return null
            }
            return ConnectOnePilotConfig(type.selectedItemPosition,rose.isChecked,opacity.progress,
                font.progress+85,rows.progress+2,days.progress+1,mask,titles.isChecked,monday.isChecked,
                unread.isChecked,frame.isChecked,chosenColors).clean()
        }
        label(tr("Webes beállításátvitel · csak mintabeállítások", "Web settings transfer · sample preferences only"))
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
                        selected.forEachIndexed { i, box -> box.isChecked=cfg.selected(i) }
                        colorFields.forEachIndexed { i, box -> box.setText(cfg.accountColors[i]) }
                        dialog.dismiss()
                    }
                }
                dialog.show()
            }
        })
        panel.addView(Button(this).apply {
            text = tr("Mentés", "Save")
            setOnClickListener {
                val cfg = readForm() ?: return@setOnClickListener
                if (!prefs(this@ConnectOneWidgetSettingsActivity).edit().putString("widget:$id",cfg.encode()).commit()) return@setOnClickListener
                ConnectOneWidgetProvider.render(this@ConnectOneWidgetSettingsActivity,manager,id)
                setResult(RESULT_OK,Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id));finish()
            }
        })
        setContentView(ScrollView(this).apply { addView(panel) })
    }
}
