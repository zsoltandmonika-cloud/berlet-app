package hu.zsoltmonika.sho.lenasiwcpoc;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import androidx.browser.customtabs.CustomTabsIntent;
import org.json.*;
import java.io.*;
import java.math.BigInteger;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.RSAPublicKeySpec;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;

/**
 * Isolated one-device PoC. No SHO storage, WebView, external service, paid API key,
 * silent retries, token export or production integration. Credentials live in RAM.
 * A subsequent production client must have reviewed session refresh/storage.
 */
public final class MainActivity extends Activity {
    private static final String ISSUER = "https://auth.openai.com";
    private static final String AUTHORIZE = ISSUER + "/api/accounts/authorize";
    private static final String TOKEN = ISSUER + "/api/accounts/oauth/token";
    private static final String JWKS = ISSUER + "/.well-known/jwks.json";
    private static final String RESOURCE = "https://api.openai.com/v1";
    private static final String DIRECT = "chatgpt.tokens.use.direct";
    private static final String SCOPE = "openid profile email offline_access resource.invoke " + DIRECT;
    private static final String NAME = "SHO Lena Android Native PoC";
    private static final String CALLBACK_PATH = "/auth/callback";
    private static final String PROBE = "Válaszolj pontosan ezzel a két szóval: Léna működik.";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final SecureRandom rng = new SecureRandom();
    private SharedPreferences prefs;
    private TextView status, output;
    private Button connect, run, disconnect;
    private Spinner models;
    private CheckBox noCredits;
    private volatile ServerSocket listener;
    private volatile HttpsURLConnection active;
    private volatile boolean closed;
    private boolean busy, used;
    private String bearer;
    private long expires;
    private final ArrayList<String> slugs = new ArrayList<>();

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("siwc_poc_registration", MODE_PRIVATE);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(20),dp(32),dp(20),dp(28));
        panel.setBackgroundColor(Color.rgb(250,243,243));
        panel.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(dp(20),dp(24)+insets.getSystemWindowInsetTop(),dp(20),dp(24)+insets.getSystemWindowInsetBottom());
            return insets;
        });
        ScrollView scroll = new ScrollView(this); scroll.addView(panel);
        TextView title = label("LÉNA · Android Native PoC", 25);
        title.setTextColor(Color.rgb(115,59,71)); panel.addView(title);
        panel.addView(label("v0.1.0 · elkülönített, helyi SIWC teszt",14));
        status = label("Nincs bejelentkezve. A SHO éles felületét nem érinti.",16); panel.addView(status);
        connect = button("Continue with ChatGPT"); panel.addView(connect);
        panel.addView(label("Az engedélyezés a rendszerböngészőben történik. Sikeres visszatérés után zárd be a böngészőfület, ha szükséges.",14));
        models = new Spinner(this); panel.addView(models);
        noCredits = new CheckBox(this);
        noCredits.setText("Ellenőriztem, hogy az appok fizetős kreditfelhasználása ki van kapcsolva.");
        panel.addView(noCredits);
        Button usage = button("ChatGPT használati beállítások");
        usage.setOnClickListener(v->{
            try { new CustomTabsIntent.Builder().build().launchUrl(this,Uri.parse("https://chatgpt.com/settings/usage")); }
            catch(Exception e){ status.setText("A használati beállítások a ChatGPT alkalmazásban nyithatók meg."); }
        });
        panel.addView(usage);
        run = button("Egyetlen élő streaming próba"); panel.addView(run);
        disconnect = button("Helyi munkamenet lezárása"); panel.addView(disconnect);
        output = label("A próba eredménye itt jelenik meg.",17); output.setTextIsSelectable(true); panel.addView(output);
        panel.addView(label("Nincs API-kulcs, fizetős tartalék motor, SHO Vault hozzáférés vagy automatikus újrapróbálkozás. A PoC csak előfizetéses OAuth engedéllyel indít egy rövid, rögzített tesztkérdést.",13));
        connect.setOnClickListener(v->startAuth());
        noCredits.setOnCheckedChangeListener((v,checked)->refreshUi());
        run.setOnClickListener(v->probe());
        disconnect.setOnClickListener(v->{ bearer=null; expires=0; used=false; noCredits.setChecked(false); slugs.clear(); models.setAdapter(null); output.setText(""); status.setText("Helyi munkamenet lezárva. A fiókengedélyeket a ChatGPT beállításokban lehet kezelni."); refreshUi(); });
        setContentView(scroll); refreshUi();
    }
    private int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
    private TextView label(String t,int size){TextView v=new TextView(this);v.setText(t);v.setTextSize(size);v.setTextColor(Color.rgb(48,35,39));v.setPadding(0,dp(9),0,dp(9));return v;}
    private Button button(String t){Button b=new Button(this);b.setText(t);b.setAllCaps(false);return b;}
    private void refreshUi(){
        boolean valid=bearer!=null && SystemClock.elapsedRealtime()<expires;
        connect.setEnabled(!busy && !valid);
        disconnect.setEnabled(!busy && bearer!=null);
        run.setEnabled(!busy && valid && !used && !slugs.isEmpty() && noCredits.isChecked());
        models.setEnabled(!busy && valid);
        noCredits.setEnabled(!busy && valid && !used);
    }
    private void ui(Runnable r){runOnUiThread(()->{if(!closed)r.run();});}
    private String random(){byte[] x=new byte[32];rng.nextBytes(x);return b64(x);}
    private static String b64(byte[] x){return Base64.getUrlEncoder().withoutPadding().encodeToString(x);}
    private static byte[] unb64(String x){return Base64.getUrlDecoder().decode(x);}
    private static String hash(String x)throws Exception{return b64(MessageDigest.getInstance("SHA-256").digest(x.getBytes(StandardCharsets.UTF_8)));}
    private static boolean equal(String a,String b){return a!=null&&b!=null&&MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8),b.getBytes(StandardCharsets.UTF_8));}
    private static String safeCode(String x){return x!=null && x.matches("[A-Za-z0-9_.:-]{1,120}")?x:"unknown";}
    private static final class Stop extends Exception { Stop(String s){super(s);} }
    private void startAuth(){
        if(busy)return;
        busy=true; bearer=null; used=false; slugs.clear(); models.setAdapter(null);
        noCredits.setChecked(false); output.setText(""); status.setText("Helyi OAuth callback előkészítése…"); refreshUi();
        executor.submit(()->{
            try{
                String host=prefs.getString("host",null);
                if(host==null){host="urn:uuid:"+UUID.randomUUID(); if(!prefs.edit().putString("host",host).commit())throw new Stop("A host ID nem menthető.");}
                String saved=prefs.getString("client",null), subject=prefs.getString("subject_hash",null);
                if((saved==null)!=(subject==null))throw new Stop("Hiányos helyi regisztráció.");
                String client=saved==null?"dynamic_agent_client":saved;
                String state=random(), nonce=random(), verifier=random();
                String callback;
                Uri result;
                try(ServerSocket server=new ServerSocket()){
                    listener=server;
                    server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"),0));
                    callback="http://127.0.0.1:"+server.getLocalPort()+CALLBACK_PATH;
                    Uri.Builder u=Uri.parse(AUTHORIZE).buildUpon()
                        .appendQueryParameter("client_id",client).appendQueryParameter("ext_agent_host_id",host)
                        .appendQueryParameter("response_type","code").appendQueryParameter("redirect_uri",callback)
                        .appendQueryParameter("scope",SCOPE).appendQueryParameter("resource",RESOURCE)
                        .appendQueryParameter("state",state).appendQueryParameter("nonce",nonce)
                        .appendQueryParameter("code_challenge_method","S256").appendQueryParameter("code_challenge",hash(verifier));
                    if(saved==null)u.appendQueryParameter("agent_name_hint",NAME);
                    Uri auth=u.build();
                    ui(()->{
                        status.setText("Jelentkezz be a hivatalos OpenAI oldalon, és engedélyezd a ChatGPT csomag használatát.");
                        try{new CustomTabsIntent.Builder().build().launchUrl(this,auth);}
                        catch(Exception e){try{server.close();}catch(IOException ignored){} status.setText("A rendszerböngésző nem nyitható meg.");}
                    });
                    result=awaitCallback(server,state);
                } finally { listener=null; }
                if(result.getQueryParameter("error")!=null)throw new Stop("Az OAuth engedélyezés nem fejeződött be.");
                String code=single(result,"code"), issued=single(result,"client_id");
                if(saved==null){
                    if(issued==null || !issued.matches("[A-Za-z0-9_.-]{1,200}") || issued.equals("dynamic_agent_client"))throw new Stop("Hiányzik a kiadott kliensazonosító.");
                } else {
                    if(issued!=null&&!equal(issued,saved))throw new Stop("A kliensazonosító eltér a regisztrációtól.");
                    issued=saved;
                }
                if(code==null||code.isEmpty())throw new Stop("Hiányzik az egyszer használható kód.");
                String body=form("grant_type","authorization_code","client_id",issued,"code",code,
                    "code_verifier",verifier,"redirect_uri",callback,"resource",RESOURCE);
                JSONObject tokens=requestJson(TOKEN,"POST",null,body,"application/x-www-form-urlencoded");
                String id=tokens.optString("id_token","");
                JSONObject identity=verifyIdentity(id,issued,nonce);
                String subhash=hash(identity.getString("sub"));
                if(subject!=null&&!equal(subject,subhash))throw new Stop("Nem a regisztrált fiók tért vissza.");
                Set<String> granted=new HashSet<>(Arrays.asList(tokens.optString("scope","").trim().split("\\s+")));
                if(!prefs.edit().putString("client",issued).putString("subject_hash",subhash).commit())throw new Stop("A regisztráció nem menthető.");
                if(!granted.contains(DIRECT)||!granted.contains("resource.invoke"))throw new Stop("Bejelentkezés igazolt, de a Plan Sharing engedély hiányzik.");
                String access=tokens.optString("access_token","");
                long ttl=tokens.optLong("expires_in",0);
                if(access.isEmpty()||!tokens.optString("token_type","").equalsIgnoreCase("Bearer")||ttl<=30||ttl>86400)throw new Stop("Érvénytelen vagy rövid élettartamú hozzáférés.");
                JSONObject catalog=requestJson(RESOURCE+"/models","GET",access,null,null);
                JSONArray arr=catalog.getJSONArray("models");
                ArrayList<String> ids=new ArrayList<>(), names=new ArrayList<>();
                for(int i=0;i<arr.length();i++){
                    JSONObject model=arr.getJSONObject(i);
                    if(!"list".equals(model.optString("visibility")))continue;
                    String slug=model.optString("slug"), name=model.optString("display_name",slug);
                    if(!slug.isEmpty()&&!ids.contains(slug)){ids.add(slug);names.add(name);}
                }
                if(ids.isEmpty())throw new Stop("Nincs listázható modell ehhez a fiókhoz.");
                ui(()->{
                    bearer=access; expires=SystemClock.elapsedRealtime()+ttl*1000-15000;
                    slugs.addAll(ids); models.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,names));
                    busy=false; status.setText("IDENTITY VERIFIED · PLAN USAGE ENABLED · "+ids.size()+" modell. Élő AI még nem futott.");
                    refreshUi();
                });
            }catch(Stop e){authFailed(e.getMessage());}
            catch(Exception e){authFailed("Az OAuth vagy hálózati próba nem fejeződött be ("+e.getClass().getSimpleName()+").");}
        });
    }
    private void authFailed(String message){ui(()->{bearer=null;busy=false;status.setText(message);refreshUi();});}
    private static String single(Uri u,String key)throws Exception{
        List<String> all=u.getQueryParameters(key);
        if(all.size()>1)throw new Stop("Ismétlődő OAuth paraméter.");
        return all.isEmpty()?null:all.get(0);
    }
    private Uri awaitCallback(ServerSocket server,String state)throws Exception{
        long deadline=SystemClock.elapsedRealtime()+180000;
        while(!closed && SystemClock.elapsedRealtime()<deadline){
            server.setSoTimeout((int)Math.min(1000,Math.max(1,deadline-SystemClock.elapsedRealtime())));
            try(Socket socket=server.accept()){
                socket.setSoTimeout(2000);
                BufferedReader in=new BufferedReader(new InputStreamReader(socket.getInputStream(),StandardCharsets.US_ASCII));
                String line=boundedLine(in,8192);
                String[] parts=line==null?new String[0]:line.split(" ");
                String expected="127.0.0.1:"+server.getLocalPort();
                String host=null; boolean ended=false;
                for(int i=0;i<64;i++){
                    String header=boundedLine(in,8192); if(header==null)break;
                    if(header.isEmpty()){ended=true;break;}
                    if(header.regionMatches(true,0,"Host:",0,5)){if(host!=null){host="invalid";}else host=header.substring(5).trim();}
                }
                Uri uri=parts.length==3 && "GET".equals(parts[0]) && parts[1].startsWith(CALLBACK_PATH+"?")?Uri.parse("http://"+expected+parts[1]):null;
                boolean valid=ended&&expected.equals(host)&&uri!=null&&CALLBACK_PATH.equals(uri.getPath())&&equal(state,single(uri,"state"));
                byte[] html=(valid?"<!doctype html><meta name='referrer' content='no-referrer'><meta name='viewport' content='width=device-width'><h2>Léna Native PoC</h2><p>Visszatérhetsz a tesztalkalmazásba. A jogosultság ellenőrzése ott történik.</p>":"Invalid callback.").getBytes(StandardCharsets.UTF_8);
                OutputStream out=socket.getOutputStream();
                out.write(("HTTP/1.1 "+(valid?"200 OK":"400 Bad Request")+"\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'\r\nConnection: close\r\nContent-Length: "+html.length+"\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                out.write(html);out.flush();if(valid)return uri;
            }catch(SocketTimeoutException ignored){}catch(Stop ignored){}
        }
        throw new Stop("A mobilos OAuth callback nem érkezett meg.");
    }
    private static String boundedLine(Reader r,int limit)throws IOException{
        StringBuilder s=new StringBuilder();int ch;
        while((ch=r.read())!=-1){if(ch=='\n')break;if(ch!='\r')s.append((char)ch);if(s.length()>limit)throw new IOException("line limit");}
        return ch==-1&&s.length()==0?null:s.toString();
    }
    private static String form(String... pairs)throws Exception{
        StringBuilder b=new StringBuilder();for(int i=0;i<pairs.length;i+=2){if(i>0)b.append('&');b.append(URLEncoder.encode(pairs[i],"UTF-8")).append('=').append(URLEncoder.encode(pairs[i+1],"UTF-8"));}return b.toString();
    }
    private HttpsURLConnection request(String url,String method,String auth,String body,String contentType)throws Exception{
        if(closed)throw new Stop("Munkamenet lezárva.");
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection(); active=c;
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(60000);c.setRequestMethod(method);
        c.setRequestProperty("Accept",url.endsWith("/responses")?"text/event-stream":"application/json");
        if(auth!=null)c.setRequestProperty("Authorization","Bearer "+auth);
        if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type",contentType);byte[] bytes=body.getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(bytes.length);try(OutputStream out=c.getOutputStream()){out.write(bytes);}}
        return c;
    }
    private static String readLimited(InputStream in,int max)throws IOException{
        if(in==null)return "";try(InputStream src=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];int n;while((n=src.read(buf))!=-1){if(out.size()+n>max)throw new IOException("response limit");out.write(buf,0,n);}return out.toString("UTF-8");
        }
    }
    private static void requireOk(HttpsURLConnection c)throws Exception{
        int code=c.getResponseCode();if(code>=200&&code<300)return;
        String error="unknown";try{JSONObject j=new JSONObject(readLimited(c.getErrorStream(),65536));Object e=j.opt("error");error=e instanceof JSONObject?((JSONObject)e).optString("code"):e instanceof String?(String)e:"unknown";}catch(Exception ignored){}
        throw new Stop("HTTP "+code+" · "+safeCode(error)+" · kérés: "+safeCode(c.getHeaderField("x-request-id")));
    }
    private JSONObject requestJson(String url,String method,String auth,String body,String type)throws Exception{
        HttpsURLConnection c=null;try{c=request(url,method,auth,body,type);requireOk(c);return new JSONObject(readLimited(c.getInputStream(),1048576));}
        finally{if(c!=null)c.disconnect();active=null;}
    }
    private JSONObject verifyIdentity(String raw,String audience,String nonce)throws Exception{
        if(raw.length()>65536)throw new Stop("Túl nagy ID token.");
        String[] parts=raw.split("\\.",-1);if(parts.length!=3)throw new Stop("Hibás ID token.");
        JSONObject header=new JSONObject(new String(unb64(parts[0]),StandardCharsets.UTF_8));
        String kid=header.optString("kid","");
        if(!"RS256".equals(header.optString("alg"))||kid.isEmpty())throw new Stop("Nem támogatott ID token aláírás.");
        JSONArray keys=requestJson(JWKS,"GET",null,null,null).getJSONArray("keys");
        JSONObject key=null;
        for(int i=0;i<keys.length();i++){JSONObject k=keys.getJSONObject(i);if(kid.equals(k.optString("kid"))){if(key!=null)throw new Stop("Nem egyedi kulcs.");key=k;}}
        if(key==null||!"RSA".equals(key.optString("kty"))||(!key.optString("alg","RS256").equals("RS256")))throw new Stop("Nincs megfelelő JWKS kulcs.");
        BigInteger n=new BigInteger(1,unb64(key.getString("n"))), e=new BigInteger(1,unb64(key.getString("e")));
        if(n.bitLength()<2048)throw new Stop("Gyenge RSA kulcs.");
        PublicKey pk=KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(n,e));
        Signature sig=Signature.getInstance("SHA256withRSA");sig.initVerify(pk);sig.update((parts[0]+"."+parts[1]).getBytes(StandardCharsets.US_ASCII));
        if(!sig.verify(unb64(parts[2])))throw new Stop("Érvénytelen ID token aláírás.");
        JSONObject claims=new JSONObject(new String(unb64(parts[1]),StandardCharsets.UTF_8));
        Object aud=claims.opt("aud"); boolean audOk=aud instanceof String&&audience.equals(aud);
        if(aud instanceof JSONArray){JSONArray ar=(JSONArray)aud;for(int i=0;i<ar.length();i++)if(audience.equals(ar.optString(i)))audOk=true;if(ar.length()>1&&!audience.equals(claims.optString("azp")))audOk=false;}
        if(claims.has("azp")&&!audience.equals(claims.optString("azp")))audOk=false;
        long now=System.currentTimeMillis()/1000, exp=claims.optLong("exp",0), iat=claims.optLong("iat",0);
        if(!ISSUER.equals(claims.optString("iss"))||!audOk||exp<now-5||iat<=0||iat>now+5||exp<=iat||!equal(nonce,claims.optString("nonce"))||claims.optString("sub").trim().isEmpty()||(claims.has("nbf")&&claims.optLong("nbf",Long.MAX_VALUE)>now+5))throw new Stop("ID token claim ellenőrzés sikertelen.");
        return claims;
    }
    private void probe(){
        if(busy||used||bearer==null||!noCredits.isChecked()||SystemClock.elapsedRealtime()>=expires)return;
        int idx=models.getSelectedItemPosition();if(idx<0||idx>=slugs.size())return;
        String model=slugs.get(idx), token=bearer; used=true;busy=true;refreshUi();output.setText("");status.setText("Élő OAuth Responses streaming…");
        executor.submit(()->{
            HttpsURLConnection c=null;long start=SystemClock.elapsedRealtime();
            try{
                JSONObject payload=new JSONObject().put("model",model).put("store",false).put("stream",true)
                    .put("input",new JSONArray().put(new JSONObject().put("role","user").put("content",PROBE)));
                c=request(RESOURCE+"/responses","POST",token,payload.toString(),"application/json");requireOk(c);
                if(!String.valueOf(c.getContentType()).toLowerCase(Locale.ROOT).startsWith("text/event-stream"))throw new Stop("Nem SSE válasz.");
                boolean completed=false;StringBuilder event=new StringBuilder(), answer=new StringBuilder();long first=-1;
                try(BufferedReader reader=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))){
                    String line;
                    while(!closed&&(line=boundedLine(reader,262144))!=null){
                        if(SystemClock.elapsedRealtime()-start>120000)throw new Stop("Próba időkorlát.");
                        if(line.startsWith("data:")){if(event.length()>524288)throw new Stop("SSE esemény túl nagy.");event.append(line.substring(5).trim()).append('\n');continue;}
                        if(!line.isEmpty()||event.length()==0)continue;
                        String data=event.toString().trim();event.setLength(0);
                        if(data.equals("[DONE]"))continue;
                        JSONObject j=new JSONObject(data);String type=j.optString("type");
                        if(type.equals("response.output_text.delta")){
                            String delta=j.optString("delta");
                            if(first<0&&!delta.isEmpty())first=SystemClock.elapsedRealtime()-start;
                            if(answer.length()+delta.length()>16384)throw new Stop("A próba válaszmérete túl nagy.");
                            answer.append(delta);ui(()->output.append(delta));
                        }else if(type.equals("response.completed")){
                            JSONObject response=j.optJSONObject("response");
                            if(response!=null&&response.has("status")&&!"completed".equals(response.optString("status")))throw new Stop("Nem teljes válasz.");
                            completed=true;break;
                        }else if(type.equals("response.failed")||type.equals("response.incomplete")||type.equals("error")){
                            JSONObject response=j.optJSONObject("response"), error=response==null?j.optJSONObject("error"):response.optJSONObject("error");
                            throw new Stop(type+" · "+safeCode(error==null?j.optString("code"):error.optString("code")));
                        }
                    }
                }
                if(!completed||answer.length()==0)throw new Stop("A stream nem adott teljes szöveges választ.");
                long total=SystemClock.elapsedRealtime()-start, firstMs=first;
                ui(()->{busy=false;status.setText("LIVE STREAM PASS · első szöveg: "+firstMs+" ms · teljes: "+total+" ms. A díjmentességet a ChatGPT usage felületen ellenőrizd.");refreshUi();});
            }catch(Stop e){ui(()->{busy=false;status.setText("LIVE STREAM HOLD · "+e.getMessage());refreshUi();});}
            catch(Exception e){ui(()->{busy=false;status.setText("LIVE STREAM HOLD · "+e.getClass().getSimpleName());refreshUi();});}
            finally{if(c!=null)c.disconnect();active=null;}
        });
    }
    @Override protected void onDestroy(){closed=true;bearer=null;try{if(listener!=null)listener.close();}catch(IOException ignored){}if(active!=null)active.disconnect();executor.shutdownNow();super.onDestroy();}
}
