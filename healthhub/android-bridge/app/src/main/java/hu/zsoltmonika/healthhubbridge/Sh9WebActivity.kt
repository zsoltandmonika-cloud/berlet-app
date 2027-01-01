package hu.zsoltmonika.healthhubbridge

import android.Manifest
import android.app.Activity
import android.content.ClipData
import android.content.pm.PackageManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.MediaStore
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.widget.Toast
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import androidx.activity.ComponentActivity

/**
 * The same HH One signed APK now offers the SH9 launcher as a live web surface.
 *
 * Navigation stays within the GitHub Pages project. Other sites (including
 * Microsoft sign-in and Outlook) open in the user's regular browser, which
 * owns its own authorization session. No JS-native privilege bridge is exposed.
 *
 * Native Health Connect + OTA + opt-in GPS controls remain in MainActivity,
 * reached using Android Back. SH9's visual design is served unchanged.
 */
class Sh9WebActivity : ComponentActivity() {
    companion object {
        private const val HOME =
            "https://zsoltandmonika-cloud.github.io/berlet-app/sh9/?sh9native=1"
        private const val HOST = "zsoltandmonika-cloud.github.io"
        private const val BASE = "/berlet-app/"
        const val EXTRA_CO_WIDGET_PAIR = "co_widget_pair_ticket_v1"
        const val ACTION_CO_WIDGET_ITEM = "hu.zsoltmonika.healthhubbridge.CO_ITEM"
        private const val CO_WIDGET_PAIR_URL = "https://$HOST/berlet-app/sh9/connect-one/live.html?widgetPair=1"
        const val EXTRA_GOOGLE_AUTH_CODE_V1063 = "hh_google_pkce_code_v1063"
        const val EXTRA_DROPBOX_AUTH_CODE_V1063 = "hh_dropbox_pkce_code_v1063"
        const val EXTRA_DROPBOX_AUTH_STATE_V1063 = "hh_dropbox_pkce_state_v1063"
        private const val DROPBOX_REDIRECT =
            "https://zsoltandmonika-cloud.github.io/berlet-app/healthhub/"
        private const val AUTH_PREFS = "hh_one_native_pkce_v1063"
        private const val AUTH_PENDING_AT = "pending_at"
        private const val SUPABASE_HOST = "vhsrupphzcjkdrusonzh.supabase.co"
        private const val AUTH_REDIRECT =
            "https://zsoltandmonika-cloud.github.io/berlet-app/healthhub/guardian/"
    }

    // Only allow the native Floating Buddy "open task" intent to reach a
    // first-party task URL; never arbitrary external pages or JS bridges.
    private fun floatingTaskUrl(uri: Uri?): String? {
        if (uri?.scheme != "https" || uri.host != HOST ||
            uri.path != "/berlet-app/sh9/family-hub/") return null
        val id = uri.getQueryParameter("task")
        val valid = id != null && Regex(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
        ).matches(id)
        return "https://$HOST/berlet-app/sh9/family-hub/" +
            (if (valid) "?task=$id" else "")
    }

    private fun coWidgetHome(uri:Uri?):String? {
        if(uri?.scheme!="https" || uri.host!=HOST || uri.port!=-1 || uri.path!="/berlet-app/sh9/connect-one/live.html")return null
        val screen=uri.getQueryParameter("widgetHome")
        if(screen !in listOf("mail","calendar"))return null
        return "https://$HOST/berlet-app/sh9/connect-one/live.html?widgetHome=$screen"
    }

    private var pendingWidgetItem:JSONObject?=null
    private fun captureWidgetItem(i:Intent?):String? {
        if(i?.action!=ACTION_CO_WIDGET_ITEM)return null
        pendingWidgetItem=null
        val profile=i.getStringExtra("co_profile")
        val provider=i.getStringExtra("co_provider")
        val connection=i.getStringExtra("co_connection")
        val item=i.getStringExtra("co_item")
        val kind=i.getStringExtra("co_kind")
        val at=i.getStringExtra("co_at")
        if(profile==null||profile!=ConnectOneNativeRefresh.owner(this)||provider !in listOf("gmail","outlook","m365")||
            connection==null||!runCatching{java.util.UUID.fromString(connection).toString().equals(connection,true)}.getOrDefault(false)||
            item.isNullOrBlank()||item.length>512||item.any{it.isISOControl()}||kind !in listOf("mail","calendar")||
            at==null||!runCatching{java.time.Instant.parse(at);true}.getOrDefault(false))return "https://$HOST/berlet-app/sh9/connect-one/live.html?widgetHome=mail"
        pendingWidgetItem=JSONObject().put("profile",profile).put("provider",provider).put("connectionId",connection).put("itemId",item).put("kind",kind).put("at",at)
        return "https://$HOST/berlet-app/sh9/connect-one/live.html?widgetHome=$kind"
    }
    // Keep widget navigation inside the installed SHO WebView. Use its own
    // authenticated session; never import Chrome storage or elevate the widget lease.
    // Item metadata stays in the fragment, never in the HTTP request.
    private fun widgetDestination(baseUrl:String,item:JSONObject?=null):String? {
        val base=Uri.parse(baseUrl)
        if(base.scheme!="https"||base.host!=HOST||base.port!=-1||base.path!="/berlet-app/sh9/connect-one/live.html")return null
        // A fresh non-sensitive launch value forces a full document load even when
        // the current page is already the same Connect One view.
        val target=base.buildUpon().appendQueryParameter("widgetLaunch",java.util.UUID.randomUUID().toString())
        if(item!=null){
            val encoded=Base64.encodeToString(item.toString().toByteArray(Charsets.UTF_8),
                Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
            target.fragment("sho-co-item-$encoded")
        }
        pendingWidgetItem=null
        return target.build().toString()
    }

    private fun syncWidgetLocale(view:WebView){
        val url=view.url?:return
        val uri=Uri.parse(url)
        val owner=ConnectOneNativeRefresh.owner(this)?:return
        if(uri.scheme!="https"||uri.host!=HOST||uri.port!=-1||uri.path?.startsWith("/berlet-app/sh9/")!=true)return
        view.evaluateJavascript("""(()=>{if(location.origin!=='https://$HOST'||!location.pathname.startsWith('/berlet-app/sh9/'))return null;const p=localStorage.getItem('hh-profile'),l=window.SH9_I18N_V1?.getLanguage?.()||localStorage.getItem('sh9-language-v1')||'hu';return p==='$owner'&&['hu','en'].includes(l)?l:null})()"""){value->
            if(view.url==url&&ConnectOneNativeRefresh.owner(this)==owner){
                val lang=when(value){"\"hu\""->"hu";"\"en\""->"en";else->null}
                if(lang!=null)WidgetLocale.sync(this,owner,lang)
            }
        }
    }
    private var web: WebView? = null
    private var widgetPairTicket:String?=null
    private fun coPairPage(uri:Uri?):Boolean = uri?.scheme=="https" && uri.host==HOST && uri.port==-1 && uri.path=="/berlet-app/sh9/connect-one/live.html" && uri.getQueryParameter("widgetPair")=="1"
    private fun dispatchWidgetPair(view:WebView,url:String){
        if(view.url!=url||!coPairPage(Uri.parse(url)))return
        val offer=ConnectOneNativeRefresh.pairingOffer(this,widgetPairTicket)?:return
        val data=JSONObject().put("ticket",offer.ticket).put("profile",offer.profile).put("keyHash",offer.keyHash)
        // Only the non-bearer challenge is transferred; the lease secret stays native.
        view.evaluateJavascript("""(()=>{if(location.origin!=='https://$HOST'||location.pathname!=='/berlet-app/sh9/connect-one/live.html'||new URLSearchParams(location.search).get('widgetPair')!=='1')return;window.__shoNativeWidgetPairOffer=$data;window.dispatchEvent(new Event('sho-native-widget-pair-ready'));})()""",null)
    }
    private var lenaWidget: LenaWidgetSurface? = null
    private fun lenaVoicePage(u: Uri): Boolean =
        trustedPage(u) && u.path in setOf("/berlet-app/sh9/ask-lena/", "/berlet-app/sh9/ask-lena/index.html") &&
            u.getQueryParameter("admin") != "1"
    private fun lenaVoiceSettingsPage(u: Uri): Boolean =
        trustedPage(u) && u.path in setOf("/berlet-app/sh9/ask-lena/voice-bridge/", "/berlet-app/sh9/ask-lena/voice-bridge/index.html")
    private fun lenaVoiceSettingsLink(view: WebView) {
        view.evaluateJavascript("""
          (() => {
            if (location.origin !== 'https://zsoltandmonika-cloud.github.io' ||
              !['/berlet-app/sh9/ask-lena/voice-bridge/','/berlet-app/sh9/ask-lena/voice-bridge/index.html'].includes(location.pathname) ||
              document.getElementById('hhLenaNativeWidgetSetup')) return;
            const section=document.querySelector('main .panel');
            if (!section) return;
            const a=document.createElement('a');
            a.id='hhLenaNativeWidgetSetup';
            a.className='action';
            a.href='healthhubconnect://lena-widget-settings';
            a.textContent='Léna Live · natív widget beállítása';
            section.appendChild(a);
          })();
        """.trimIndent(), null)
    }
    override fun onResume() {
        super.onResume()
        lenaWidget?.resume()
    }
    override fun onPause() {
        web?.let{syncWidgetLocale(it)}
        lenaWidget?.pause()
        super.onPause()
    }
    private var pendingGoogleCode: String? = null
    private var pendingDropboxCode: String? = null
    private var pendingDropboxState: String? = null
    private var googleAuthDispatchRetries = 0
    private var dropboxAuthDispatchRetries = 0
    private var mainPageRecoveryShown = false

    private fun launchDropboxOAuth(url: Uri) {
        val state = url.getQueryParameter("state") ?: ""
        val challenge = url.getQueryParameter("code_challenge") ?: ""
        if (url.scheme != "https" || url.host != "www.dropbox.com" ||
            url.path != "/oauth2/authorize" ||
            url.getQueryParameter("client_id") != "t68rmhh5f1l8d85" ||
            url.getQueryParameter("response_type") != "code" ||
            url.getQueryParameter("redirect_uri") != DROPBOX_REDIRECT ||
            url.getQueryParameter("code_challenge_method") != "S256" ||
            url.getQueryParameter("token_access_type") != "offline" ||
            !Regex("hhweb_[A-Za-z0-9_-]{24,128}").matches(state) ||
            !Regex("[A-Za-z0-9_-]{43,128}").matches(challenge)) return
        getSharedPreferences(AUTH_PREFS, MODE_PRIVATE).edit()
            .putString("dropbox_state", state)
            .putLong("dropbox_pending_at", System.currentTimeMillis()).apply()
        try {
            startActivity(Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: Exception) {
            getSharedPreferences(AUTH_PREFS, MODE_PRIVATE).edit()
                .remove("dropbox_state").remove("dropbox_pending_at").apply()
        }
    }

    private fun healthhubAuthUrl(): String {
        val owner = getSharedPreferences(SyncScheduler.PREFS, MODE_PRIVATE)
            .getString("device_owner_profile", null)
            ?.takeIf { it == "zsolt" || it == "monika" } ?: ""
        return Uri.parse(DROPBOX_REDIRECT).buildUpon()
            .appendQueryParameter("sh9native", "1")
            .appendQueryParameter("hhBuildCode", BuildConfig.VERSION_CODE.toString())
            .appendQueryParameter("hhOwner", owner).build().toString()
    }

    private fun dispatchDropboxCode(view: WebView) {
        val code = pendingDropboxCode ?: return
        val state = pendingDropboxState ?: return
        if (++dropboxAuthDispatchRetries > 24) {
            pendingDropboxCode = null
            pendingDropboxState = null
            return
        }
        val page = runCatching { Uri.parse(view.url ?: "") }.getOrNull()
        if (page?.scheme != "https" || page.host != HOST ||
            page.path != "/berlet-app/healthhub/") return
        val js = "(function(){var a=window.HH_DROPBOX_VAULT;" +
            "if(!a||!a.completeNativeOAuth)return false;" +
            "a.completeNativeOAuth(" + JSONObject.quote(code) + "," +
            JSONObject.quote(state) + ");return true})()"
        view.evaluateJavascript(js) { result ->
            if (result == "true") {
                pendingDropboxCode = null
                pendingDropboxState = null
            } else if (pendingDropboxCode == code) {
                view.postDelayed({ dispatchDropboxCode(view) }, 550L)
            }
        }
    }

    private fun launchOAuth(url: Uri) {
        // Strict allowlist of Supabase Google PKCE requests initiated from a
        // real first-party main-frame tap. Never treat a URL as permission.
        val authorize = runCatching { Uri.parse(url.getQueryParameter("url") ?: "") }.getOrNull()
        val challenge = authorize?.getQueryParameter("code_challenge") ?: ""
        val good = authorize != null && authorize.scheme == "https" &&
            authorize.host == SUPABASE_HOST &&
            authorize.path == "/auth/v1/authorize" &&
            authorize.getQueryParameter("provider") == "google" &&
            authorize.getQueryParameter("redirect_to") == AUTH_REDIRECT &&
            authorize.getQueryParameter("code_challenge_method") == "s256" &&
            Regex("[A-Za-z0-9_-]{43,128}").matches(challenge)
        if (!good) return
        getSharedPreferences(AUTH_PREFS, MODE_PRIVATE).edit()
            .putLong(AUTH_PENDING_AT, System.currentTimeMillis()).apply()
        try {
            startActivity(Intent(Intent.ACTION_VIEW, authorize).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: Exception) {
            getSharedPreferences(AUTH_PREFS, MODE_PRIVATE).edit().remove(AUTH_PENDING_AT).apply()
        }
    }

    private fun guardianAuthUrl(): String {
        val owner = getSharedPreferences(SyncScheduler.PREFS, MODE_PRIVATE)
            .getString("device_owner_profile", null)
            ?.takeIf { it == "zsolt" || it == "monika" } ?: ""
        return Uri.parse(AUTH_REDIRECT).buildUpon()
            .appendQueryParameter("sh9native", "1")
            .appendQueryParameter("hhBuildCode", BuildConfig.VERSION_CODE.toString())
            .appendQueryParameter("hhOwner", owner).build().toString()
    }

    private fun dispatchGoogleCode(view: WebView) {
        val code = pendingGoogleCode ?: return
        if (++googleAuthDispatchRetries > 24) {
            pendingGoogleCode = null
            return
        }
        val page = runCatching { Uri.parse(view.url ?: "") }.getOrNull()
        if (page?.scheme != "https" || page.host != HOST ||
            page.path != "/berlet-app/healthhub/guardian/") return
        val script = "(function(){var a=window.HH_ONE_NATIVE_AUTH_V1063;" +
            "if(!a||!a.active())return false;" +
            "a.complete(" + JSONObject.quote(code) + ");return true})()"
        view.evaluateJavascript(script) { result ->
            if (result == "true") pendingGoogleCode = null
            else if (pendingGoogleCode == code) view.postDelayed({ dispatchGoogleCode(view) }, 550L)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if(intent.hasExtra(BudyAutoConnectBridge.EXTRA_REQUEST)){
            if(budyAuto.arm(intent.getStringExtra(BudyAutoConnectBridge.EXTRA_REQUEST)))web?.loadUrl(BudyAutoConnectBridge.PAGE)
            return
        }
        if(intent.getBooleanExtra(PrivateOtaBridge.EXTRA_OPEN,false)){web?.loadUrl(PrivateOtaBridge.PAGE);return}
        BudyMailNotification.captureClick(this,intent)?.let { target ->
            pendingWidgetItem=null;widgetPairTicket=null
            widgetDestination(target)?.let{web?.loadUrl(it)};return
        }
        val offer=ConnectOneNativeRefresh.pairingOffer(this,intent.getStringExtra(EXTRA_CO_WIDGET_PAIR))
        if(offer!=null){widgetPairTicket=offer.ticket;web?.loadUrl(CO_WIDGET_PAIR_URL);return}
        captureWidgetItem(intent)?.let { target -> widgetPairTicket=null;widgetDestination(target,pendingWidgetItem)?.let{web?.loadUrl(it)};return }
        coWidgetHome(intent.data)?.let { target -> pendingWidgetItem=null;widgetPairTicket=null;widgetDestination(target)?.let{web?.loadUrl(it)};return }
        val dbCode = intent.getStringExtra(EXTRA_DROPBOX_AUTH_CODE_V1063)
        val dbState = intent.getStringExtra(EXTRA_DROPBOX_AUTH_STATE_V1063)
        if (dbCode != null && dbState != null &&
            Regex("[A-Za-z0-9._~-]{8,1024}").matches(dbCode) &&
            Regex("hhweb_[A-Za-z0-9_-]{24,128}").matches(dbState)) {
            pendingDropboxCode = dbCode
            pendingDropboxState = dbState
            dropboxAuthDispatchRetries = 0
            web?.loadUrl(healthhubAuthUrl())
            return
        }
        val code = intent.getStringExtra(EXTRA_GOOGLE_AUTH_CODE_V1063)
        if (code != null && Regex("[A-Za-z0-9._~-]{8,1024}").matches(code)) {
            pendingGoogleCode = code
            googleAuthDispatchRetries = 0
            web?.loadUrl(guardianAuthUrl())
        }
    }
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var pendingVideoRequest: PermissionRequest? = null
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingFileParams: WebChromeClient.FileChooserParams? = null
    private var pendingCaptureUri: Uri? = null
    private var pendingCaptureFile: File? = null

    private fun trustedPage(url: Uri?): Boolean =
        url?.scheme == "https" && url.host == HOST && url.path?.startsWith(BASE) == true

    // No JavaScript privilege bridge. A user-tapped, exact first-party SC link
    // opens the native dialog; only its selected record is returned.
    private fun scPage(uri: Uri?): Boolean =
        uri?.scheme == "https" && uri.host == HOST && uri.port == -1 &&
            (uri.path == "/berlet-app/staging/smart-connect/" ||
                uri.path == "/berlet-app/staging/smart-connect/index.html")

    private val privateOta by lazy { PrivateOtaBridge(this) }
    private val budyAuto:BudyAutoConnectBridge by lazy { BudyAutoConnectBridge(this){budyAutoPermission.launch(Manifest.permission.POST_NOTIFICATIONS)} }
    private val budyAutoPermission:androidx.activity.result.ActivityResultLauncher<String> = registerForActivityResult(ActivityResultContracts.RequestPermission()){granted->
        web?.let{budyAuto.permissionResult(it,granted)}
    }
    private val scContacts by lazy { ScNativeContacts(this) }
    private var scPending: String? = null
    private var scDocument = 0
    private var scPendingDocument = 0
    private var scPermissionInFlight = false

    private fun scResult(status: String, selection: ScNativeContacts.Selection? = null) {
        val token = scPending ?: return
        scPending = null
        val view = web ?: return
        if (scPendingDocument != scDocument || !scPage(Uri.parse(view.url ?: ""))) return
        val payload = JSONObject().put("request", token).put("status", status)
        if (selection != null) {
            payload.put("name", selection.name).put("tel", selection.tel)
                .put("photo", selection.photo)
        }
        val literal = JSONObject.quote(payload.toString())
        view.evaluateJavascript(
            "if(location.origin==='https://$HOST'&&" +
                "(location.pathname==='/berlet-app/staging/smart-connect/'||" +
                "location.pathname==='/berlet-app/staging/smart-connect/index.html')){" +
                "window.dispatchEvent(new CustomEvent('sho-native-contact-result',{detail:JSON.parse($literal)}));}",
            null
        )
    }

    private val scPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        scPermissionInFlight = false
        if (scPending != null && scPendingDocument == scDocument &&
            scPage(Uri.parse(web?.url ?: ""))) {
            if (granted) scContacts.show { status, selection -> scResult(status, selection) }
            else scResult("denied")
        } else scPending = null
    }

    private fun startScContacts(token: String) {
        if (scPending != null || scPermissionInFlight) return
        scPending = token
        scPendingDocument = scDocument
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS)
            == PackageManager.PERMISSION_GRANTED) {
            scContacts.show { status, selection -> scResult(status, selection) }
        } else {
            scPermissionInFlight = true
            scPermission.launch(Manifest.permission.READ_CONTACTS)
        }
    }

    // The HTML Food Scanner uses getUserMedia, NOT an Android native camera
    // button. Grant ONLY the requested video resource to the approved origin.
    private val cameraPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val request = pendingVideoRequest
        pendingVideoRequest = null
        if (request != null) {
            if (granted && trustedPage(Uri.parse(web?.url ?: "")) &&
                request.origin.scheme == "https" && request.origin.host == HOST &&
                request.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))) {
                request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
            } else request.deny()
        }
    }

    private val capturePermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (pendingFileCallback == null) return@registerForActivityResult
        if (granted) launchPhotoCapture() else finishFileRequest(null)
    }

    private val fileResult = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val captured = pendingCaptureUri
        val captureFile = pendingCaptureFile
        val uris = if (result.resultCode != Activity.RESULT_OK) null
          else if (captured != null) {
            if (captureFile?.isFile == true && captureFile.length() > 0L) arrayOf(captured) else null
          } else {
            val selected = mutableListOf<Uri>()
            result.data?.data?.let { selected.add(it) }
            val clips = result.data?.clipData
            if (clips != null) for (i in 0 until minOf(clips.itemCount, 16))
                clips.getItemAt(i).uri?.let { selected.add(it) }
            // Never pass file:// or the app's own OTA FileProvider to an
            // uploaded web document. Only explicitly user-selected content Uris.
            selected.distinct().filter { it.scheme == "content" &&
                it.authority != packageName + ".ota" }.take(16).toTypedArray()
                .takeIf { it.isNotEmpty() }
          }
        finishFileRequest(uris)
    }

    private fun finishFileRequest(uris: Array<Uri>?) {
        val callback = pendingFileCallback
        val file = pendingCaptureFile
        pendingFileCallback = null
        pendingFileParams = null
        pendingCaptureUri = null
        pendingCaptureFile = null
        if (uris == null) file?.delete()
        callback?.onReceiveValue(uris)
    }

    private fun launchPicker(params: WebChromeClient.FileChooserParams) {
        try {
            pendingCaptureUri = null
            pendingCaptureFile = null
            fileResult.launch(params.createIntent().apply {
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            })
        } catch (_: ActivityNotFoundException) {
            finishFileRequest(null)
        } catch (_: SecurityException) {
            finishFileRequest(null)
        }
    }

    private fun launchPhotoCapture() {
        if (pendingFileCallback == null) return
        val params = pendingFileParams ?: return finishFileRequest(null)
        try {
            val dir = File(cacheDir, "web-camera").also { it.mkdirs() }
            val photoFile = File.createTempFile("hh-photo-", ".jpg", dir)
            val uri = FileProvider.getUriForFile(this, packageName + ".ota", photoFile)
            pendingCaptureUri = uri
            pendingCaptureFile = photoFile
            val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                clipData = ClipData.newRawUri("HH One camera", uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            }
            fileResult.launch(intent)
        } catch (_: ActivityNotFoundException) {
            pendingCaptureFile?.delete()
            launchPicker(params) // Gallery/document picker remains usable.
        } catch (_: SecurityException) {
            finishFileRequest(null)
        } catch (_: IllegalArgumentException) {
            finishFileRequest(null)
        }
    }

    private fun showFileChooser(
        view: WebView?, callback: ValueCallback<Array<Uri>>?,
        params: WebChromeClient.FileChooserParams?
    ): Boolean {
        if (callback == null) return false
        if (!trustedPage(Uri.parse(view?.url ?: "")) || params == null) {
            callback.onReceiveValue(null)
            return true
        }
        // A second picker cancels the first, rather than leaking callbacks.
        finishFileRequest(null)
        pendingFileCallback = callback
        pendingFileParams = params
        val photoCapture = params.isCaptureEnabled &&
            params.acceptTypes.any { it.startsWith("image/") }
        if (photoCapture) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED) launchPhotoCapture()
            else capturePermission.launch(Manifest.permission.CAMERA)
        } else launchPicker(params)
        return true
    }

    private fun onVideoPermissionRequested(request: PermissionRequest) {
        if (!trustedPage(Uri.parse(web?.url ?: "")) ||
            request.origin.scheme != "https" || request.origin.host != HOST ||
            !request.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) ||
            pendingVideoRequest != null) {
            request.deny()
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED) {
            request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
        } else {
            pendingVideoRequest = request
            cameraPermission.launch(Manifest.permission.CAMERA)
        }
    }

    private val geoPermissions = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        val origin = pendingGeoOrigin
        val callback = pendingGeoCallback
        pendingGeoOrigin = null
        pendingGeoCallback = null
        if (origin != null && callback != null) {
            // Android 12+ may grant approximate (coarse) rather than precise location.
            // Respect that explicit choice instead of reporting a false permission denial.
            val allowed = permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true
            callback.invoke(origin, allowed, false)
        }
    }

    private fun onGeoPermissionRequested(origin: String?, callback: GeolocationPermissions.Callback?) {
        if (origin == null || callback == null) return
        // Only the trusted SH9 first-party origin may ask the native shell for position.
        if (origin != "https://" + HOST) {
            callback.invoke(origin, false, false)
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED) {
            callback.invoke(origin, true, false)
            return
        }
        // Reject concurrent permission prompts instead of swapping callbacks.
        if (pendingGeoCallback != null) {
            callback.invoke(origin, false, false)
            return
        }
        pendingGeoOrigin = origin
        pendingGeoCallback = callback
        geoPermissions.launch(arrayOf(
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.ACCESS_FINE_LOCATION
        ))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val budyEntry=savedInstanceState==null&&intent?.hasExtra(BudyAutoConnectBridge.EXTRA_REQUEST)==true&&budyAuto.arm(intent.getStringExtra(BudyAutoConnectBridge.EXTRA_REQUEST))
        widgetPairTicket=ConnectOneNativeRefresh.pairingOffer(this,intent?.getStringExtra(EXTRA_CO_WIDGET_PAIR))?.ticket
        pendingGoogleCode = intent?.getStringExtra(EXTRA_GOOGLE_AUTH_CODE_V1063)
            ?.takeIf { Regex("[A-Za-z0-9._~-]{8,1024}").matches(it) }
        pendingDropboxCode = intent?.getStringExtra(EXTRA_DROPBOX_AUTH_CODE_V1063)
            ?.takeIf { Regex("[A-Za-z0-9._~-]{8,1024}").matches(it) }
        pendingDropboxState = intent?.getStringExtra(EXTRA_DROPBOX_AUTH_STATE_V1063)
            ?.takeIf { Regex("hhweb_[A-Za-z0-9_-]{24,128}").matches(it) }
        // Pairing and OAuth-return routes retain priority. Ordinary widget navigation
        // uses the same native SHO WebView and its existing authorization checks.
        val widgetTarget=if(widgetPairTicket==null&&pendingGoogleCode==null&&pendingDropboxCode==null){
            BudyMailNotification.captureClick(this,intent)?.let{widgetDestination(it)}
                ?: (captureWidgetItem(intent)?:coWidgetHome(intent?.data))?.let{widgetDestination(it,pendingWidgetItem)}
        }else null
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= 28) {
            val p = window.attributes
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = p
        }
        hideBars()
        val view = WebView(this)
        view.setBackgroundColor(Color.rgb(11, 20, 37))
        view.isVerticalScrollBarEnabled = false
        view.isHorizontalScrollBarEnabled = false
        view.overScrollMode = View.OVER_SCROLL_NEVER
        view.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
            textZoom = 100
            // Load the published SH9/HealthHub pages, not a frozen v23 APK
            // snapshot. Avoid stale JS/CSS after central web deployments.
            cacheMode = WebSettings.LOAD_NO_CACHE
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?, callback: GeolocationPermissions.Callback?
            ) {
                onGeoPermissionRequested(origin, callback)
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                onVideoPermissionRequested(request)
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                if (pendingVideoRequest === request) pendingVideoRequest = null
            }

            override fun onShowFileChooser(
                webView: WebView?, filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean = showFileChooser(webView, filePathCallback, fileChooserParams)
        }
        view.webViewClient = object : WebViewClient() {
            override fun onReceivedError(
                view: WebView?, request: WebResourceRequest?, error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                // A first-party top-level network failure is not an authentication error.
                // Offer a single, user-controlled retry or external-browser escape.
                // Never silently navigate away, reset app storage or bypass TLS.
                val code = error?.errorCode
                val networkFailure = code == ERROR_HOST_LOOKUP ||
                    code == ERROR_CONNECT || code == ERROR_TIMEOUT ||
                    code == ERROR_FAILED_SSL_HANDSHAKE
                if (request?.isForMainFrame == true && networkFailure &&
                    trustedPage(request.url) && !mainPageRecoveryShown) {
                    mainPageRecoveryShown = true
                    android.app.AlertDialog.Builder(this@Sh9WebActivity)
                        .setTitle("SHO · Beépített böngésző")
                        .setMessage("A SHO oldal betöltése megszakadt. Újrapróbálás vagy megnyitás a rendszerböngészőben. A HH ONE adatai változatlanok.")
                        .setPositiveButton("↻ Újrapróbálás") { _, _ -> view?.reload() }
                        .setNeutralButton("🌐 Külső böngésző") { _, _ ->
                            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(HOME))) }
                            catch (_: ActivityNotFoundException) {}
                        }
                        .setNegativeButton("Mégse", null)
                        .show()
                }
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                privateOta.pageStarted()
                budyAuto.pageStarted(url)
                lenaWidget?.setPage(false)
                scDocument++
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                if (view.url == url) {
                    lenaWidget?.setPage(lenaVoicePage(Uri.parse(url)))
                    if (lenaVoiceSettingsPage(Uri.parse(url))) lenaVoiceSettingsLink(view)
                }
                syncWidgetLocale(view)
                budyAuto.pageFinished(view,url)
                dispatchWidgetPair(view,url)
                if (scPage(Uri.parse(url))) view.evaluateJavascript("window.dispatchEvent(new Event('sho-native-contacts-ready'));", null)
                if (pendingGoogleCode != null) dispatchGoogleCode(view)
                if (pendingDropboxCode != null) dispatchDropboxCode(view)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if(budyAuto.intercept(view,u,request.isForMainFrame,request.hasGesture()))return true
                if(privateOta.intercept(view,u,request.isForMainFrame,request.hasGesture()))return true
                if (request.isForMainFrame && u.scheme == "healthhubconnect" &&
                    u.host == "auth-start" && trustedPage(Uri.parse(view.url ?: ""))) {
                    launchOAuth(u)
                    return true
                }
                // Dropbox authorization is explicitly launched externally, but
                // its verifier and resulting browser session stay in this WebView.
                if (request.isForMainFrame && u.scheme == "https" &&
                    u.host == "www.dropbox.com" && u.path == "/oauth2/authorize" &&
                    trustedPage(Uri.parse(view.url ?: ""))) {
                    launchDropboxOAuth(u)
                    return true
                }
                // Only a main-frame navigation from our first-party pages can request
                // the native settings screen. The SH9 WebView itself NEVER reopens.
                // REORDER_TO_FRONT resumes the existing HH One settings activity,
                // avoiding a stack of duplicate apps or an SH9 startup loop.
                val source = Uri.parse(view.url ?: "")
                if (u.scheme == "healthhubconnect" && u.host == "lena-widget-settings") {
                    if (request.isForMainFrame && request.hasGesture() && lenaVoiceSettingsPage(source)) {
                        startActivity(Intent(this@Sh9WebActivity, LenaWidgetSettingsActivity::class.java))
                    }
                    return true
                }
                if(u.scheme=="healthhubconnect" && u.host=="co-widget-pair-done") {
                    val ticket=u.getQueryParameter("request")
                    if(request.isForMainFrame && coPairPage(source) && ticket!=null && ticket==widgetPairTicket && ConnectOneNativeRefresh.pairingOffer(this@Sh9WebActivity,ticket)!=null){
                        val accepted=ConnectOneNativeRefresh.finishPairing(this@Sh9WebActivity,ticket)
                        if(accepted)widgetPairTicket=null
                        val result=JSONObject().put("ticket",ticket).put("accepted",accepted)
                        view.evaluateJavascript("""(()=>{if(location.origin==='https://$HOST'&&location.pathname==='/berlet-app/sh9/connect-one/live.html'){if($accepted)delete window.__shoNativeWidgetPairOffer;window.dispatchEvent(new CustomEvent('sho-native-widget-pair-result',{detail:$result}));}})()""",null)
                    }
                    return true
                }
                if (u.scheme == "healthhubconnect" && u.host == "sc-contacts") {
                    val token = u.getQueryParameter("request")
                    if (request.isForMainFrame && request.hasGesture() && scPage(source) &&
                        token != null && Regex("[a-zA-Z0-9_-]{16,80}").matches(token)) {
                        startScContacts(token)
                    }
                    return true
                }
                if (request.isForMainFrame && u.scheme == "healthhubconnect" &&
                    u.host == "settings" &&
                    source.scheme == "https" && source.host == HOST &&
                    source.path?.startsWith(BASE) == true) {
                    if (u.getQueryParameter("ota") == "install") {
                        // One SH9 tap: no HH Connect settings navigation.
                        // Installer rechecks owner eligibility, URL, APK hash and Android consent.
                        startActivity(Intent(this@Sh9WebActivity, OneTapOtaActivity::class.java)
                            .putExtra(OneTapOtaActivity.EXTRA_FROM_SH9_TAP, true))
                    } else {
                        val settings = Intent(this@Sh9WebActivity, MainActivity::class.java)
                            .putExtra("openNativeSettings", true)
                            .apply {
                                if (u.getQueryParameter("ota") == "check") data = u
                            }
                            .addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                        startActivity(settings)
                        finish()
                    }
                    // Keep the SH9 start page under the direct installer.
                    // If installation is cancelled, Android Back returns to SH9,
                    // never to a hidden developer/settings menu.
                    return true
                }
                if (u.scheme == "https" && u.host == HOST && u.path?.startsWith(BASE) == true) {
                    // Calendar requires a browser-owned Microsoft OAuth session.
                    // Open the SAME SH9 Agenda in the system browser, not a disconnected WebView.
                    if (request.isForMainFrame &&
                        u.path == "/berlet-app/sh9/" &&
                        u.getQueryParameter("sh9external") == "calendar") {
                        val browserAgenda = u.buildUpon().clearQuery()
                            .appendQueryParameter("sh9calendar", "1").build()
                        try { startActivity(Intent(Intent.ACTION_VIEW, browserAgenda)) }
                        catch (_: ActivityNotFoundException) { }
                        return true
                    }
                    return false
                }
                if (request.isForMainFrame && u.scheme == "https") {
                    try { startActivity(Intent(Intent.ACTION_VIEW, u)) }
                    catch (_: ActivityNotFoundException) { }
                }
                // Reject unknown schemes, external http and local file URLs in our WebView.
                return true
            }
        }
        web = view
        val root = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(11, 20, 37))
        }
        root.addView(view, android.widget.LinearLayout.LayoutParams(
            android.view.ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        val voiceSlot = android.widget.FrameLayout(this).apply { visibility = View.GONE }
        root.addView(voiceSlot, android.widget.LinearLayout.LayoutParams(
            android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT))
        // Fail closed; the existing WebView stays usable even if Android widget services fail.
        lenaWidget = try { LenaWidgetSurface(this, voiceSlot) } catch (_: RuntimeException) { null }
        setContentView(root)
        // Timestamp affects only the public SH9 entry document. Relative
        // module routes remain the same first-party GitHub Pages paths.
        if(widgetTarget!=null){
            view.loadUrl(widgetTarget)
        }else if (savedInstanceState == null) {
            // Only display metadata, never an authorization token or admin capability.
            // The SH9 status light compares this installed version to the signed OTA
            // manifest; Android still independently verifies every installation.
            val profile = getSharedPreferences(SyncScheduler.PREFS, MODE_PRIVATE)
                .getString("device_owner_profile", null)
                ?.takeIf { it == "zsolt" || it == "monika" }
            val prefs = getSharedPreferences(SyncScheduler.PREFS, MODE_PRIVATE)
            val current = System.currentTimeMillis()
            val expectingGps = FamilyGuardContinuity.enabled(this) &&
                FamilyGuardNativeRelay.enabled(this)
            // This is a momentary, read-only assessment of THIS installed app.
            // Do not expose coordinates, tokens or health records to the web page.
            val gpsPrefs = getSharedPreferences(Sh9GpsService.PREFS, MODE_PRIVATE)
            val lastFix = gpsPrefs.getLong(Sh9GpsService.KEY_LAST_FIX_AT, 0L)
            val lastUpload = prefs.getLong(FamilyGuardNativeRelay.KEY_LAST_UPLOAD, 0L)
            val uploadError = prefs.getString(FamilyGuardNativeRelay.KEY_RESULT, "") ?: ""
            val networkValidated = OneRemoteAdmin.network(this).opt("internetValidated")
            fun stale(stamp: Long): Boolean = stamp > 0 &&
                (stamp > current + 5_000L || current - stamp > 6 * 60_000L)
            val nativeHealth = when {
                profile == null -> "unknown"
                networkValidated == false -> "warning"
                !expectingGps -> "ok"
                !FamilyGuardContinuity.hasBackgroundLocation(this) -> "warning"
                !Sh9GpsService.active -> "warning"
                uploadError.startsWith("network-error:") -> "warning"
                stale(lastFix) || stale(lastUpload) -> "warning"
                lastFix == 0L || lastUpload == 0L -> "unknown"
                else -> "ok"
            }
            val launcher = Uri.parse(HOME).buildUpon()
                .appendQueryParameter("hhBuildCode", BuildConfig.VERSION_CODE.toString())
                .appendQueryParameter("hhOwner", profile ?: "")
                .appendQueryParameter("hhServiceHealth", nativeHealth)
                .appendQueryParameter("hhServiceSeenAt", current.toString())
                .appendQueryParameter("hhfresh", current.toString())
                .build().toString()
            view.loadUrl(if(budyEntry) BudyAutoConnectBridge.PAGE else if (pendingGoogleCode != null) guardianAuthUrl() else if (pendingDropboxCode != null) healthhubAuthUrl() else if(widgetPairTicket!=null) CO_WIDGET_PAIR_URL else if(intent?.getBooleanExtra(PrivateOtaBridge.EXTRA_OPEN,false)==true) PrivateOtaBridge.PAGE else floatingTaskUrl(intent?.data) ?: launcher)
        } else view.restoreState(savedInstanceState)
    }

    private fun hideBars() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE)
        if (Build.VERSION.SDK_INT >= 30) {
            window.insetsController?.apply {
                hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideBars()
    }

    @Deprecated("Use Android back callback once fully migrated")
    override fun onBackPressed() {
        val page = web
        if (page?.canGoBack() == true) page.goBack()
        else super.onBackPressed()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        web?.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        privateOta.close()
        budyAuto.close()
        lenaWidget?.pause()
        lenaWidget = null
        scPending = null
        scContacts.close()
        web?.let {
            it.stopLoading()
            it.destroy()
        }
        pendingGeoOrigin?.let { pendingGeoCallback?.invoke(it, false, false) }
        pendingGeoOrigin = null
        pendingGeoCallback = null
        pendingVideoRequest?.deny()
        pendingVideoRequest = null
        finishFileRequest(null)
        web = null
        super.onDestroy()
    }
}
