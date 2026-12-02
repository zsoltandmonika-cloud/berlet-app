package hu.zsoltmonika.shosmarthome;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** Dedicated launcher, not a WebView. Never forward a caller-controlled URL or extras. */
public final class LaunchActivity extends Activity {
    private static final String HOME = "https://home.google.com/";
    private static final String FIREFOX = "org.mozilla.firefox";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            Intent incoming = getIntent();
            if (incoming == null) return;
            String action = incoming.getAction();
            Uri uri = incoming.getData();
            boolean manual = Intent.ACTION_MAIN.equals(action) && uri == null;
            boolean link = Intent.ACTION_VIEW.equals(action) && uri != null
                && "sho-smarthome://open".equals(uri.toString());
            if (!manual && !link) return;
            Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(HOME));
            open.addCategory(Intent.CATEGORY_BROWSABLE);
            open.setPackage(FIREFOX);
            startActivity(open);
        } catch (ActivityNotFoundException | SecurityException ex) {
            Toast.makeText(this, "A Firefox nem érhető el. Ellenőrizd a telepítését.", Toast.LENGTH_LONG).show();
        } finally {
            finish();
        }
    }
}
