package hu.zsoltmonika.healthhubbridge;

import android.app.Activity;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

/** Original provider RemoteViews only. No simulated clicks, hidden intents or microphone access. */
public final class LenaWidgetSurface {
    private static final String PKG = "com.openai.chatgpt";
    private final Activity activity;
    private final FrameLayout slot;
    private final AppWidgetHost host;
    private final AppWidgetManager manager;
    private final SharedPreferences prefs;
    private final int compactWidthDp, compactHeightDp;
    private boolean listening;
    private boolean foreground;
    private boolean page;
    public LenaWidgetSurface(Activity activity, FrameLayout slot) {
        this(activity,slot,0,0);
    }
    public LenaWidgetSurface(Activity activity, FrameLayout slot, int compactWidthDp, int compactHeightDp) {
        this.compactWidthDp=compactWidthDp;
        this.compactHeightDp=compactHeightDp;
        this.activity = activity;
        this.slot = slot;
        manager = AppWidgetManager.getInstance(activity);
        host = new AppWidgetHost(activity, 2202);
        prefs = activity.getSharedPreferences("lena_native_widget_v1", Activity.MODE_PRIVATE);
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
            int width = Math.round(activity.getResources().getDisplayMetrics().widthPixels / density);
            int height = Math.max(68, info.minHeight + 24);
            int availableHeight = Math.round(activity.getResources().getDisplayMetrics().heightPixels / density);
            // Compact window uses actual provider sizing, never a cropped larger widget.
            // Legacy widget dimensions and behaviour remain unchanged.
            if(compactWidthDp>0&&compactHeightDp>0){
                if(info.minWidth>compactWidthDp||info.minHeight>compactHeightDp)return;
                width=compactWidthDp;height=compactHeightDp;
            }
            // Never crop or obscure provider controls, or take over the search layout.
            if (width < info.minWidth || height > availableHeight / 3) return;
            AppWidgetHostView widget = host.createView(activity, id, info);
            slot.addView(widget, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.round(height * density)));
            slot.setVisibility(View.VISIBLE);
            widget.post(() -> {
                if (widget.getParent() != slot) return;
                int w = Math.max(1, Math.round(widget.getWidth() / density));
                int h = Math.max(1, Math.round(widget.getHeight() / density));
                try { widget.updateAppWidgetSize(new Bundle(), w, h, w, h); }
                catch (RuntimeException ignored) {}
            });
        } catch (RuntimeException ignored) { hide(); }
    }
}
