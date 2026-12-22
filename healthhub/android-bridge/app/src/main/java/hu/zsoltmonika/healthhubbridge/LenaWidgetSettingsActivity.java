package hu.zsoltmonika.healthhubbridge;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Build;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.view.ViewGroup;
import java.util.ArrayList;
import java.util.List;

/** Native widget host: use the provider's RemoteViews and original click handling.
 *  No microphone, network, accessibility, private Activity or PendingIntent extraction. */
public final class LenaWidgetSettingsActivity extends Activity {
 private static final String PKG="com.openai.chatgpt";
 private static final int HOST=2202, BIND=41, CONFIGURE=42, NONE=AppWidgetManager.INVALID_APPWIDGET_ID;
 private AppWidgetManager manager;
 private AppWidgetHost host;
 private SharedPreferences prefs;
 private TextView status;
 private FrameLayout slot;
 private Button add, remove, toggle;
 private int pending=NONE;
 private ComponentName expected;
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);
  manager=AppWidgetManager.getInstance(this);
  host=new AppWidgetHost(this,HOST);
  prefs=getSharedPreferences("lena_native_widget_v1",MODE_PRIVATE);
  if(saved!=null){
   pending=saved.getInt("pending",NONE);
   String name=saved.getString("expected");
   expected=name==null?null:ComponentName.unflattenFromString(name);
  }
  if(pending==NONE){safeDelete(prefs.getInt("pending",NONE));prefs.edit().remove("pending").apply();}
  ScrollView scroll=new ScrollView(this);
  LinearLayout layout=new LinearLayout(this);
  layout.setOrientation(LinearLayout.VERTICAL);
  layout.setPadding(dp(20),dp(44),dp(20),dp(36));
  layout.setBackgroundColor(Color.rgb(38,25,34));
  scroll.addView(layout);
  TextView title=text("Léna Live · natív hangwidget",24);
  title.setTextColor(Color.rgb(245,191,206));layout.addView(title);
  layout.addView(text("1. Add hozzá a ChatGPT widgetjét.\n2. Engedélyezd az Android felugró ablakában.\n3. Érintsd meg a widget saját hangikonját.",16));
  status=text("Widget keresése…",15);layout.addView(status);
  add=new Button(this);add.setText("ChatGPT widget hozzáadása");add.setOnClickListener(v->choose());layout.addView(add);
  slot=new FrameLayout(this);slot.setMinimumHeight(dp(64));
  layout.addView(slot,new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT));
  remove=new Button(this);remove.setText("Widget eltávolítása");remove.setOnClickListener(v->removeWidget());layout.addView(remove);
  toggle=new Button(this);toggle.setOnClickListener(v->{prefs.edit().putBoolean("enabled",!prefs.getBoolean("enabled",false)).apply();showWidget();});layout.addView(toggle);
  Button layoutConfig=new Button(this);layoutConfig.setText("Pixel Tossing · megjelenés");
  layoutConfig.setOnClickListener(v->LenaWidgetInlineActivity.showCalibration(this,()->{},()->{}));layout.addView(layoutConfig);
  Button sync=new Button(this);sync.setText("Voice Layout · Central Sync");
  sync.setOnClickListener(v->VoiceLayoutSync.show(this));layout.addView(sync);
  Button back=new Button(this);back.setText("Vissza az Admin Centerbe");back.setOnClickListener(v->finish());layout.addView(back);
  layout.addView(text("A hivatalos widget saját felületét használjuk. A Voice indítása a ChatGPT feladata. Nincs külön API-hívás vagy automatikus projektátadás. A kikapcsolás a többi HH One funkciót nem érinti.",13));
  setContentView(scroll);
  showWidget();
 }
 private TextView text(String value,int sp){
  TextView t=new TextView(this);t.setText(value);t.setTextSize(sp);t.setTextColor(Color.WHITE);t.setPadding(0,dp(9),0,dp(9));return t;
 }
 @Override protected void onResume(){super.onResume();try{host.startListening();}catch(RuntimeException e){status.setText("Widget szolgáltatás nem elérhető: "+e.getClass().getSimpleName());}}
 @Override protected void onPause(){try{host.stopListening();}catch(RuntimeException ignored){}finally{super.onPause();}}
 @Override protected void onSaveInstanceState(Bundle out){
  out.putInt("pending",pending);
  if(expected!=null)out.putString("expected",expected.flattenToString());
  super.onSaveInstanceState(out);
 }
 @Override protected void onDestroy(){
  if(isFinishing()&&pending!=NONE)discardPending();
  super.onDestroy();
 }
 private List<AppWidgetProviderInfo> providers(){
  List<AppWidgetProviderInfo> list=new ArrayList<>();
  for(AppWidgetProviderInfo i:manager.getInstalledProviders()){
   if(i.provider!=null&&PKG.equals(i.provider.getPackageName()))list.add(i);
  }
  return list;
 }
 private void choose(){
  if(pending!=NONE)return;
  try{
   List<AppWidgetProviderInfo> list=providers();
   if(list.isEmpty()){status.setText("A ChatGPT widget nem található a jelenlegi Android-profilban.");return;}
   String[] names=new String[list.size()];
   for(int n=0;n<list.size();n++){
    AppWidgetProviderInfo info=list.get(n);
    names[n]=info.loadLabel(getPackageManager())+" · "+info.minWidth+" × "+info.minHeight+" dp";
   }
   new AlertDialog.Builder(this).setTitle("Válaszd a ChatGPT hangwidgetet")
    .setItems(names,(dialog,n)->beginBind(list.get(n))).setNegativeButton("Mégse",null).show();
  }catch(RuntimeException e){status.setText("Widgetlista nem elérhető: "+e.getClass().getSimpleName());}
 }
 private void beginBind(AppWidgetProviderInfo info){
  if(pending!=NONE||info.provider==null||!PKG.equals(info.provider.getPackageName()))return;
  try{
   pending=host.allocateAppWidgetId();expected=info.provider;
   if(!prefs.edit().putInt("pending",pending).commit()){fail("A widget állapota nem menthető.");return;}
   add.setEnabled(false);remove.setEnabled(false);
   if(manager.bindAppWidgetIdIfAllowed(pending,expected)){afterBind();return;}
   Intent bind=new Intent(AppWidgetManager.ACTION_APPWIDGET_BIND)
    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,pending)
    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER,expected);
   startActivityForResult(bind,BIND);
  }catch(RuntimeException e){fail("Az Android widgetengedélyezés nem indult el: "+e.getClass().getSimpleName());}
 }
 private AppWidgetProviderInfo bound(){
  if(pending==NONE||expected==null)return null;
  AppWidgetProviderInfo info=manager.getAppWidgetInfo(pending);
  return info!=null&&expected.equals(info.provider)&&PKG.equals(info.provider.getPackageName())?info:null;
 }
 private void afterBind(){
  AppWidgetProviderInfo info=bound();
  if(info==null){fail("Az Android nem kötötte be a kiválasztott ChatGPT widgetet.");return;}
  boolean optional=Build.VERSION.SDK_INT>=31&&(info.widgetFeatures&AppWidgetProviderInfo.WIDGET_FEATURE_CONFIGURATION_OPTIONAL)!=0;
  if(info.configure!=null&&!optional){
   try{host.startAppWidgetConfigureActivityForResult(this,pending,0,CONFIGURE,null);}
   catch(RuntimeException e){fail("Widget konfiguráció nem nyitható meg: "+e.getClass().getSimpleName());}
  }else commitWidget();
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request!=BIND&&request!=CONFIGURE)return;
  if(pending==NONE)return;
  if(result!=RESULT_OK){fail("Widget hozzáadása megszakítva. Újra próbálható.");return;}
  try{
   if(request==BIND)afterBind();else commitWidget();
  }catch(RuntimeException e){fail("Widget bekötési hiba: "+e.getClass().getSimpleName());}
 }
 private void commitWidget(){
  if(bound()==null){fail("A kiválasztott widget nem igazolható.");return;}
  int previous=prefs.getInt("widget",NONE);
  int current=pending;
  if(!prefs.edit().putInt("widget",current).putBoolean("enabled",true).remove("pending").commit()){fail("A widget állapota nem menthető.");return;}
  pending=NONE;expected=null;
  if(previous!=NONE&&previous!=current)safeDelete(previous);
  showWidget();
 }
 private void safeDelete(int id){if(id!=NONE)try{host.deleteAppWidgetId(id);}catch(RuntimeException ignored){}}
 private void discardPending(){safeDelete(pending);pending=NONE;expected=null;prefs.edit().remove("pending").apply();}
 private void fail(String message){discardPending();showWidget();status.setText(message);}
 private void removeWidget(){
  if(pending!=NONE)return;
  int id=prefs.getInt("widget",NONE);
  prefs.edit().remove("widget").putBoolean("enabled",false).apply();safeDelete(id);showWidget();
 }
 private void showWidget(){
  slot.removeAllViews();
  int id=prefs.getInt("widget",NONE);
  toggle.setText(prefs.getBoolean("enabled",false)?"Léna Live kikapcsolása":"Léna Live bekapcsolása");
  toggle.setEnabled(id!=NONE&&pending==NONE);
  add.setEnabled(pending==NONE);
  remove.setEnabled(id!=NONE&&pending==NONE);
  try{
   AppWidgetProviderInfo info=id==NONE?null:manager.getAppWidgetInfo(id);
   if(info==null||info.provider==null||!PKG.equals(info.provider.getPackageName())){
    if(id!=NONE){prefs.edit().remove("widget").putBoolean("enabled",false).apply();safeDelete(id);remove.setEnabled(false);toggle.setEnabled(false);}
    status.setText("Talált ChatGPT widgetek: "+providers().size()+" · Válaszd a hozzáadást.");
    return;
   }
   AppWidgetHostView widget=host.createView(this,id,info);
   int height=Math.max(68,info.minHeight+24);
   slot.addView(widget,new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,dp(height)));
   widget.post(()->{
    if(widget.getParent()!=slot)return;
    float density=getResources().getDisplayMetrics().density;
    int width=Math.max(1,Math.round(widget.getWidth()/density));
    int actualHeight=Math.max(1,Math.round(widget.getHeight()/density));
    try{widget.updateAppWidgetSize(new Bundle(),width,actualHeight,width,actualHeight);}
    catch(RuntimeException ignored){}
   });
   status.setText("Widget bekötve: "+info.loadLabel(getPackageManager())+"\nÉrintsd meg a widget eredeti hanggombját. A tényleges Voice indulást még tesztelni kell.");
  }catch(RuntimeException e){status.setText("Widget megjelenítési hiba: "+e.getClass().getSimpleName());}
 }
}
