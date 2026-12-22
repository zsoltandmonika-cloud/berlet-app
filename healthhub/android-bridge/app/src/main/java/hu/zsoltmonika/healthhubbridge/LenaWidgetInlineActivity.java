package hu.zsoltmonika.healthhubbridge;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;

/** Owner-opted-in, transient activity window only, not a system-wide overlay.
 *  Keeps the real provider widget intact; no remote-view clipping or click forwarding. */
public final class LenaWidgetInlineActivity extends Activity {
    private static final String PREF="lena_inline_voice_v1";
    private static final int SIZE=68, HANDLE=24, DEFAULT_X=80, DEFAULT_Y=12;
    private SharedPreferences prefs;
    private LenaWidgetSurface surface;
    private FrameLayout slot;
    private boolean returning;
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    public static boolean enabled(Activity a){return a.getSharedPreferences(PREF,MODE_PRIVATE).getBoolean("enabled",false);}
    public static void setEnabled(Activity a,boolean value){a.getSharedPreferences(PREF,MODE_PRIVATE).edit().putBoolean("enabled",value).apply();}
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        prefs=getSharedPreferences(PREF,MODE_PRIVATE);
        if(!enabled(this)||!fits()){fallback();return;}
        Window w=getWindow();
        w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        setFinishOnTouchOutside(true);
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.TRANSPARENT);
        Button adjust=new Button(this);
        adjust.setText("⋯");adjust.setContentDescription("Léna Live · pozíció és visszaállítás");
        adjust.setTextColor(Color.WHITE);adjust.setTextSize(15);
        adjust.setAllCaps(false);adjust.setPadding(0,0,0,0);
        adjust.setMinHeight(0);adjust.setMinimumHeight(0);
        adjust.setBackgroundColor(Color.rgb(52,42,51));
        adjust.setOnClickListener(v->calibrate());
        root.addView(adjust,new LinearLayout.LayoutParams(dp(SIZE),dp(HANDLE)));
        slot=new FrameLayout(this);
        root.addView(slot,new LinearLayout.LayoutParams(dp(SIZE),dp(SIZE)));
        setContentView(root);
        surface=new LenaWidgetSurface(this,slot);
        surface.setPage(true);
        position();
    }
    private boolean fits(){
        try{
            SharedPreferences p=getSharedPreferences("lena_native_widget_v1",MODE_PRIVATE);
            if(!p.getBoolean("enabled",false))return false;
            AppWidgetProviderInfo i=AppWidgetManager.getInstance(this).getAppWidgetInfo(p.getInt("widget",AppWidgetManager.INVALID_APPWIDGET_ID));
            return i!=null&&i.provider!=null&&"com.openai.chatgpt".equals(i.provider.getPackageName())
                &&i.minWidth<=SIZE&&Math.max(68,i.minHeight+24)<=SIZE;
        }catch(RuntimeException ex){return false;}
    }
    private int bounded(String key,int def,int max){return Math.max(0,Math.min(max,prefs.getInt(key,def)));}
    private int maxX(){return Math.max(0,Math.round(getResources().getDisplayMetrics().widthPixels/getResources().getDisplayMetrics().density)-SIZE-8);}
    private int maxY(){return Math.max(0,Math.round(getResources().getDisplayMetrics().heightPixels/getResources().getDisplayMetrics().density)-SIZE-HANDLE-48);}
    private void position(){
        Window w=getWindow();
        WindowManager.LayoutParams a=w.getAttributes();
        a.gravity=Gravity.BOTTOM|Gravity.RIGHT;
        a.width=dp(SIZE);a.height=dp(SIZE+HANDLE);
        a.x=dp(bounded("x",DEFAULT_X,maxX()));a.y=dp(bounded("y",DEFAULT_Y,maxY()));
        a.dimAmount=0;w.setAttributes(a);
    }
    private void calibrate(){
        LinearLayout controls=new LinearLayout(this);controls.setOrientation(LinearLayout.VERTICAL);
        controls.setPadding(dp(20),dp(8),dp(20),dp(8));
        addAxis(controls,"X · távolság a jobb széltől (dp)","x",DEFAULT_X,maxX());
        addAxis(controls,"Y · távolság az alsó széltől (dp)","y",DEFAULT_Y,maxY());
        new AlertDialog.Builder(this).setTitle("Léna Live · pixel positioning")
            .setView(controls).setPositiveButton("Alkalmaz",(d,b)->position())
            .setNeutralButton("Alaphelyzet",(d,b)->{prefs.edit().remove("x").remove("y").apply();position();})
            .setNegativeButton("Eredeti panel",(d,b)->fallback()).show();
    }
    private void addAxis(LinearLayout root,String label,String key,int def,int max){
        TextView t=new TextView(this);int v=bounded(key,def,max);t.setText(label+": "+v);root.addView(t);
        SeekBar s=new SeekBar(this);s.setMax(max);s.setProgress(v);root.addView(s);
        s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            @Override public void onProgressChanged(SeekBar bar,int n,boolean user){if(user){prefs.edit().putInt(key,n).apply();t.setText(label+": "+n);position();}}
            @Override public void onStartTrackingTouch(SeekBar bar){}
            @Override public void onStopTrackingTouch(SeekBar bar){}
        });
    }
    private void fallback(){
        if(returning)return;returning=true;
        setEnabled(this,false);
        startActivity(new Intent(this,LenaWidgetQuickActivity.class));finish();
    }
    @Override protected void onResume(){
        super.onResume();
        if(surface==null)return;
        surface.resume();
        if(slot.getVisibility()!=View.VISIBLE)fallback();
    }
    @Override protected void onPause(){if(surface!=null)surface.pause();super.onPause();}
}
