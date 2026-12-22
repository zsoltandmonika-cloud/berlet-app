package hu.zsoltmonika.healthhubbridge;

import android.app.Activity;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

/** Original provider RemoteViews only. Compact mode clips the real host view at its centre.
 *  No simulated clicks, hidden intents or microphone access. */
public final class LenaWidgetSurface {
    private static final String PKG = "com.openai.chatgpt";
    private final Activity activity;
    private final FrameLayout slot;
    private final AppWidgetHost host;
    private final AppWidgetManager manager;
    private final SharedPreferences prefs;
    private final int compactWidthDp, compactHeightDp, cropOffsetXDp, cropOffsetYDp;
    private boolean listening;
    private boolean foreground;
    private boolean page;
    public LenaWidgetSurface(Activity activity, FrameLayout slot) {
        this(activity,slot,0,0,0,0);
    }
    public LenaWidgetSurface(Activity activity, FrameLayout slot, int compactWidthDp, int compactHeightDp) {
        this(activity,slot,compactWidthDp,compactHeightDp,0,0);
    }
    public LenaWidgetSurface(Activity activity, FrameLayout slot, int compactWidthDp, int compactHeightDp, int cropOffsetXDp, int cropOffsetYDp) {
        this.compactWidthDp=compactWidthDp;
        this.compactHeightDp=compactHeightDp;
        this.cropOffsetXDp=cropOffsetXDp;
        this.cropOffsetYDp=cropOffsetYDp;
        this.activity = activity;
        this.slot = slot;
        manager = AppWidgetManager.getInstance(activity);
        host = new AppWidgetHost(activity, 2202);
        prefs = activity.getSharedPreferences("lena_native_widget_v1", Activity.MODE_PRIVATE);
        slot.setClipChildren(true);
        slot.setClipToPadding(true);
        hide();
    }
    public void setPage(boolean eligible) {
        page = eligible;
        refresh();
    }
    public void resume() {
        foreground = true;
        refresh();
    }
    public void pause() {
        foreground = false;
        hide();
        stop();
    }
    private void stop() {
        if (listening) try { host.stopListening(); } catch (RuntimeException ignored) {}
        listening = false;
    }
    private void hide() {
        slot.removeAllViews();
        slot.setVisibility(View.GONE);
    }
    private void refresh() {
        hide();
        if (!page || !foreground || !prefs.getBoolean("enabled", false)) { stop(); return; }
        if (!listening) try { host.startListening(); listening = true; }
        catch (RuntimeException ignored) { return; }
        try {
            int id = prefs.getInt("widget", AppWidgetManager.INVALID_APPWIDGET_ID);
            AppWidgetProviderInfo info = manager.getAppWidgetInfo(id);
            if (info == null || info.provider == null || !PKG.equals(info.provider.getPackageName())) return;
            float density = activity.getResources().getDisplayMetrics().density;
            int availableWidth = Math.round(activity.getResources().getDisplayMetrics().widthPixels / density);
            int availableHeight = Math.round(activity.getResources().getDisplayMetrics().heightPixels / density);
            int hostWidthDp, hostHeightDp;
            FrameLayout.LayoutParams params;
            boolean compact = compactWidthDp > 0 && compactHeightDp > 0;
            if (compact) {
                // Keep the provider at its real minimum size, then crop the centre
                // through the transparent 46dp parent. Original widget touch handling remains.
                hostWidthDp = Math.max(compactWidthDp, info.minWidth);
                hostHeightDp = Math.max(compactHeightDp, info.minHeight);
                if (compactWidthDp > availableWidth || compactHeightDp > availableHeight / 3 ||
                    hostWidthDp > availableWidth || hostHeightDp > availableHeight / 3) return;
                params = new FrameLayout.LayoutParams(
                    Math.round(hostWidthDp * density), Math.round(hostHeightDp * density), Gravity.CENTER);
            } else {
                hostWidthDp = availableWidth;
                hostHeightDp = Math.max(68, info.minHeight + 24);
                if (hostWidthDp < info.minWidth || hostHeightDp > availableHeight / 3) return;
                params = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, Math.round(hostHeightDp * density));
            }
            AppWidgetHostView widget = host.createView(activity, id, info);
            slot.addView(widget, params);
            if (compact) {
                widget.setTranslationX(cropOffsetXDp * density);
                widget.setTranslationY(cropOffsetYDp * density);
            }
            slot.setVisibility(View.VISIBLE);
            widget.post(() -> {
                if (widget.getParent() != slot) return;
                try { widget.updateAppWidgetSize(new Bundle(), hostWidthDp, hostHeightDp, hostWidthDp, hostHeightDp); }
                catch (RuntimeException ignored) {}
            });
        } catch (RuntimeException ignored) { hide(); }
    }
}
