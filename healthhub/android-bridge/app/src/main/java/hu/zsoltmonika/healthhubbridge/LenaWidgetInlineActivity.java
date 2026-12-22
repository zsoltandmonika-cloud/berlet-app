package hu.zsoltmonika.healthhubbridge;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import java.util.LinkedHashMap;
import java.util.Map;

/** Owner-opted-in transient activity; the real provider widget receives its own touches.
 *  Settings alter the window/container only, never provider views or their clicks. */
public final class LenaWidgetInlineActivity extends Activity {
    private static final String PREF="lena_inline_voice_v1";
    private static final int SIZE=46, MIN_SIZE=32, MAX_SIZE=96, DEFAULT_X=92, DEFAULT_Y=18;
    private SharedPreferences prefs;
    private LenaWidgetSurface surface;
    private FrameLayout slot;
    private boolean returning;
    private int width,height;
    private static SharedPreferences settings(Activity a){return a.getSharedPreferences(PREF,MODE_PRIVATE);}
    private static int dp(Activity a,int n){return Math.round(n*a.getResources().getDisplayMetrics().density);}
    private int dp(int n){return dp(this,n);}
    private static int clamp(int n,int min,int max){return Math.max(min,Math.min(max,n));}
    private static int value(SharedPreferences p,String key,int def,int min,int max){return clamp(p.getInt(key,def),min,max);}
    public static boolean enabled(Activity a){return settings(a).getBoolean("enabled",false);}
    public static void setEnabled(Activity a,boolean v){settings(a).edit().putBoolean("enabled",v).apply();}
    private static AppWidgetProviderInfo provider(Activity a){
        try{
            SharedPreferences p=a.getSharedPreferences("lena_native_widget_v1",MODE_PRIVATE);
            if(!p.getBoolean("enabled",false))return null;
            AppWidgetProviderInfo i=AppWidgetManager.getInstance(a).getAppWidgetInfo(p.getInt("widget",AppWidgetManager.INVALID_APPWIDGET_ID));
            return i!=null&&i.provider!=null&&"com.openai.chatgpt".equals(i.provider.getPackageName())?i:null;
        }catch(RuntimeException ex){return null;}
    }
    private static boolean fits(Activity a,int width,int height){
        AppWidgetProviderInfo i=provider(a);
        return i!=null
            &&dp(a,width)<=a.getResources().getDisplayMetrics().widthPixels
            &&dp(a,height)<=a.getResources().getDisplayMetrics().heightPixels/3
            &&dp(a,i.minWidth)<=a.getResources().getDisplayMetrics().widthPixels
            &&dp(a,i.minHeight)<=a.getResources().getDisplayMetrics().heightPixels/3;
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        prefs=settings(this);
        width=value(prefs,"width",SIZE,MIN_SIZE,MAX_SIZE);
        height=value(prefs,"height",SIZE,MIN_SIZE,MAX_SIZE);
        if(!enabled(this)||!fits(this,width,height)){fallback();return;}
        Window w=getWindow();
        w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        w.getDecorView().setPadding(0,0,0,0);
        setFinishOnTouchOutside(true);
        slot=new FrameLayout(this);
        applyContainer();
        setContentView(slot);
        surface=new LenaWidgetSurface(this,slot,width,height,
            value(prefs,"cropX",0,-120,120),value(prefs,"cropY",0,-120,120));
        surface.setPage(true);
        position();
    }
    private void applyContainer(){
        int opacity=value(prefs,"opacity",0,0,100);
        int theme=value(prefs,"theme",0,0,1);
        int radius=value(prefs,"radius",0,0,48);
        if(opacity==0){slot.setBackgroundColor(Color.TRANSPARENT);return;}
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(theme==0?Color.argb(Math.round(opacity*2.55f),49,53,64):
            Color.argb(Math.round(opacity*2.55f),105,68,83));
        bg.setCornerRadius(dp(radius));slot.setBackground(bg);
    }
    private static int maxX(Activity a,int width){return Math.max(0,Math.round(a.getResources().getDisplayMetrics().widthPixels/a.getResources().getDisplayMetrics().density)-width-8);}
    private static int maxY(Activity a,int height){return Math.max(0,Math.round(a.getResources().getDisplayMetrics().heightPixels/a.getResources().getDisplayMetrics().density)-height-48);}
    private void position(){
        Window w=getWindow();
        WindowManager.LayoutParams a=w.getAttributes();
        a.gravity=Gravity.BOTTOM|Gravity.RIGHT;
        a.width=dp(width);a.height=dp(height);
        a.x=dp(value(prefs,"x",DEFAULT_X,0,maxX(this,width)));a.y=dp(value(prefs,"y",DEFAULT_Y,0,maxY(this,height)));
        a.dimAmount=0;w.setAttributes(a);
    }
    @Override public void onBackPressed(){showCalibration(this,this::recreate,this::fallback);}
    /** Local, device-specific settings. Changes committed only on Apply; no web/remote code. */
    public static void showCalibration(Activity a,Runnable applied,Runnable original){
        SharedPreferences p=settings(a);
        Map<String,Integer> draft=new LinkedHashMap<>();
        ScrollView scroll=new ScrollView(a);
        LinearLayout controls=new LinearLayout(a);controls.setOrientation(LinearLayout.VERTICAL);
        controls.setPadding(dp(a,20),dp(a,8),dp(a,20),dp(a,8));scroll.addView(controls);
        TextView note=new TextView(a);
        note.setText("Helyi beállítások (dp). A widget belső megjelenését a ChatGPT határozza meg. 0% = teljesen átlátszó konténer.");
        controls.addView(note);
        addAxis(a,controls,p,draft,"X · jobb széltől","x",DEFAULT_X,0,maxX(a,MIN_SIZE));
        addAxis(a,controls,p,draft,"Y · alsó széltől","y",DEFAULT_Y,0,maxY(a,MIN_SIZE));
        addAxis(a,controls,p,draft,"Widget vágási X korrekció (dp)","cropX",0,-120,120);
        addAxis(a,controls,p,draft,"Widget vágási Y korrekció (dp)","cropY",0,-120,120);
        addAxis(a,controls,p,draft,"Szélesség (dp)","width",SIZE,MIN_SIZE,MAX_SIZE);
        addAxis(a,controls,p,draft,"Magasság (dp)","height",SIZE,MIN_SIZE,MAX_SIZE);
        addAxis(a,controls,p,draft,"Háttér fedettsége (%)","opacity",0,0,100);
        addAxis(a,controls,p,draft,"Lekerekítés (dp)","radius",0,0,48);
        addAxis(a,controls,p,draft,"Téma: 0 Silver / 1 Rosegold","theme",0,0,1);
        AlertDialog dialog=new AlertDialog.Builder(a).setTitle("Léna Live · Pixel Tossing")
            .setView(scroll).setPositiveButton("Alkalmaz",null)
            .setNeutralButton("Alaphelyzet",(d,b)->{
                SharedPreferences.Editor e=p.edit();for(String key:draft.keySet())e.remove(key);e.apply();applied.run();
            })
            .setNegativeButton("Eredeti panel",(d,b)->{setEnabled(a,false);original.run();}).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(b->{
            int w=draft.get("width"),h=draft.get("height");
            if(!fits(a,w,h)){Toast.makeText(a,"A widget vagy a kivágás nem fér el a képernyőn. Állíts kisebb méretet vagy használd az eredeti panelt.",Toast.LENGTH_LONG).show();return;}
            SharedPreferences.Editor e=p.edit();
            for(Map.Entry<String,Integer> entry:draft.entrySet())e.putInt(entry.getKey(),entry.getValue());
            e.putInt("x",clamp(draft.get("x"),0,maxX(a,w)));
            e.putInt("y",clamp(draft.get("y"),0,maxY(a,h)));
            e.apply();dialog.dismiss();applied.run();
        }));
        dialog.show();
    }
    private static void addAxis(Activity a,LinearLayout root,SharedPreferences p,Map<String,Integer> draft,String label,String key,int def,int min,int max){
        max=Math.max(min,max);int initial=value(p,key,def,min,max);draft.put(key,initial);
        TextView t=new TextView(a);t.setText(label+": "+initial);root.addView(t);
        SeekBar s=new SeekBar(a);s.setMax(max-min);s.setProgress(initial-min);root.addView(s);
        s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            @Override public void onProgressChanged(SeekBar bar,int n,boolean user){if(user){int v=n+min;draft.put(key,v);t.setText(label+": "+v);}}
            @Override public void onStartTrackingTouch(SeekBar bar){}
            @Override public void onStopTrackingTouch(SeekBar bar){}
        });
    }
    private void fallback(){
        if(returning)return;returning=true;
        setEnabled(this,false);
        Toast.makeText(this,"Léna Live · eredeti panel",Toast.LENGTH_SHORT).show();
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
