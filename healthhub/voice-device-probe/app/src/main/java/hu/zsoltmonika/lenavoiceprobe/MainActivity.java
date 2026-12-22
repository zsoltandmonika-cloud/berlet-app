package hu.zsoltmonika.lenavoiceprobe;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.PackageInfo;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.Button;
import android.widget.TextView;
import android.graphics.Color;

public final class MainActivity extends Activity {
 private static final String PKG="com.openai.chatgpt";
 private static final ComponentName VOICE=new ComponentName(PKG,"com.openai.voice.assistant.AssistantActivity");
 private TextView result;
 private Button launch;
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  LinearLayout layout=new LinearLayout(this);
  layout.setOrientation(LinearLayout.VERTICAL);
  layout.setPadding(dp(24),dp(48),dp(24),dp(24));
  layout.setBackgroundColor(Color.rgb(38,25,34));
  TextView title=new TextView(this);
  title.setText("Léna Live · Android Probe");
  title.setTextSize(25);title.setTextColor(Color.rgb(245,191,206));
  layout.addView(title);
  TextView note=new TextView(this);
  note.setText("Elkülönített teszt. Nem használ API-kulcsot, nem módosítja a HH One-t, és nem küld át projektadatokat.");
  note.setTextColor(Color.WHITE);note.setTextSize(15);note.setPadding(0,dp(16),0,dp(16));layout.addView(note);
  result=new TextView(this);result.setTextColor(Color.WHITE);result.setTextSize(15);layout.addView(result);
  Button check=new Button(this);check.setText("Kompatibilitás ellenőrzése");check.setOnClickListener(v->inspect());layout.addView(check);
  launch=new Button(this);launch.setText("🎙 ChatGPT Voice indítása");launch.setEnabled(false);launch.setOnClickListener(v->openVoice());layout.addView(launch);
  setContentView(layout);inspect();
 }
 private boolean inspect(){
  launch.setEnabled(false);
  try{
   PackageInfo pkg=getPackageManager().getPackageInfo(PKG,0);
   ActivityInfo info=getPackageManager().getActivityInfo(VOICE,0);
   boolean allowed=info.exported&&info.enabled&&info.applicationInfo.enabled&&(info.permission==null||info.permission.isEmpty()||checkSelfPermission(info.permission)==PackageManager.PERMISSION_GRANTED);
   result.setText("ChatGPT "+pkg.versionName+"\nVoice Activity: "+(allowed?"ELÉRHETŐ":"NEM ENGEDÉLYEZETT")+"\nA tényleges hangindítást a gombbal kell ellenőrizni.");
   launch.setEnabled(allowed);return allowed;
  }catch(PackageManager.NameNotFoundException e){result.setText("A ChatGPT vagy a vizsgált Voice Activity nem található ezen a verzión.");}
  catch(SecurityException e){result.setText("Az Android nem engedélyezi a vizsgálatot.");}
  return false;
 }
 private void openVoice(){
  if(!inspect())return;
  try{
   startActivity(new Intent(Intent.ACTION_VIEW).setComponent(VOICE));
   result.setText("Indítási kérés átadva a ChatGPT alkalmazásnak. A Sol hang és a projektkontextus külön ellenőrzendő.");
  }catch(android.content.ActivityNotFoundException|SecurityException e){result.setText("A közvetlen Voice indítás sikertelen. A hivatalos widget továbbra is használható.");}
 }
}
