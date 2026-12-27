package hu.zsoltmonika.healthhubbridge;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Display-only bridge from PWA to the already bound official ChatGPT widget.
 *  Never starts a microphone, simulates a click or sends any PWA context. */
public final class LenaWidgetQuickActivity extends Activity {
    private LenaWidgetSurface surface;
    private FrameLayout slot;
    private TextView hint;
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18),dp(14),dp(18),dp(14));
        android.graphics.drawable.GradientDrawable bg=PremiumWidgetChrome.miniBackground(this,100,false);
        bg.setCornerRadius(dp(18));root.setBackground(bg);
        TextView title=new TextView(this);
        title.setText("Léna Live · ChatGPT");
        title.setTextSize(20);
        title.setTextColor(PremiumWidgetChrome.ownerAccent(this));
        LinearLayout header=new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);header.setGravity(android.view.Gravity.CENTER_VERTICAL);
        android.graphics.Bitmap avatar=PremiumWidgetAvatar.ownerPhoto(this);
        if(avatar!=null){
            android.widget.ImageView picture=new android.widget.ImageView(this);
            picture.setImageBitmap(avatar);picture.setContentDescription("SHO");
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(dp(36),dp(36));lp.rightMargin=dp(8);header.addView(picture,lp);
        }
        header.addView(title);root.addView(header);
        hint=new TextView(this);
        hint.setTextColor(Color.WHITE);
        hint.setPadding(0,dp(8),0,dp(8));
        root.addView(hint);
        slot=new FrameLayout(this);
        root.addView(slot,new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT));
        Button setup=new Button(this);
        setup.setText("Widget beállítása");
        setup.setOnClickListener(v->startActivity(new Intent(this,LenaWidgetSettingsActivity.class)));
        root.addView(setup);
        Button mini=new Button(this);
        mini.setText("Mini Voice · pixel pilot");
        mini.setOnClickListener(v->{LenaWidgetInlineActivity.setEnabled(this,true);startActivity(new Intent(this,LenaWidgetInlineActivity.class));finish();});
        root.addView(mini);
        Button config=new Button(this);config.setText("Pixel Tossing · megjelenés");
        config.setOnClickListener(v->LenaWidgetInlineActivity.showCalibration(this,()->{},()->{}));
        root.addView(config);
        Button close=new Button(this);
        close.setText("Vissza");
        close.setOnClickListener(v->finish());
        root.addView(close);
        setContentView(root);
        getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT);
        surface=new LenaWidgetSurface(this,slot);
        surface.setPage(true);
    }
    @Override protected void onResume(){
        super.onResume();
        if(surface==null)return;
        surface.resume();
        hint.setText(slot.getVisibility()==View.VISIBLE?
            "Érintsd meg a ChatGPT saját hangikonját.":
            "A widget nincs bekötve, ki van kapcsolva vagy nem fér el. Nyisd meg a widget beállítását.");
    }
    @Override protected void onPause(){
        if(surface!=null)surface.pause();
        super.onPause();
    }
}
