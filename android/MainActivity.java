package io.github.kumo.remote;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.io.*;
import java.net.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.security.cert.CertificateException;
import javax.net.ssl.*;
import org.json.*;

public class MainActivity extends Activity {
 private final Handler timer=new Handler(Looper.getMainLooper());
 private SharedPreferences prefs;
 private String ip="",pin="",token="",selected="",theme="miku",signature="";
 private boolean active,busy,showing=false;
 private int accent=0xff50e5d1,bg=0xff0b1018,card=0xff15212d,radius=14;
 private String motif="♫";
 private LinearLayout page;
 private ScrollView scroll;
 private TextView message;
 private EditText addr,finger,code,chat;
 private final Runnable tick=new Runnable(){public void run(){if(active){if(!busy&&!token.isEmpty())call("status","");timer.postDelayed(this,3500);}}};
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 private GradientDrawable shape(int color,int r){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(r));return g;}
 private void add(View v,int top){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(top);page.addView(v,lp);}
 private TextView text(String s,int size,int color,int space){
  TextView t=new TextView(this);t.setText(s);t.setTextColor(color);t.setTextSize(size);t.setLineSpacing(dp(2),1);
  if(size>=18)t.setTypeface(Typeface.DEFAULT_BOLD);add(t,space);return t;
 }
 private Button button(String label,boolean primary,View.OnClickListener onClick){
  Button t=new Button(this);t.setText(label);t.setAllCaps(false);t.setTextSize(15);t.setTypeface(Typeface.DEFAULT_BOLD);t.setTextColor(primary?0xff101823:accent);t.setBackground(shape(primary?accent:card,radius));t.setMinHeight(dp(50));t.setPadding(dp(12),dp(10),dp(12),dp(10));t.setOnClickListener(onClick);add(t,12);return t;
 }
 private EditText input(String hint,int type){
  EditText e=new EditText(this);e.setSingleLine(true);e.setHint(hint);e.setHintTextColor(0xffa6b0bd);e.setTextColor(Color.WHITE);e.setInputType(type);e.setTextSize(16);e.setBackground(shape(card,radius));e.setPadding(dp(15),dp(15),dp(15),dp(15));add(e,12);return e;
 }
 private void colors(String name){
   theme=name;radius=14;accent=0xff50e5d1;bg=0xff0b1018;card=0xff15212d;motif="♫";
   switch(name){
    case "teto":radius=4;accent=0xffff6677;bg=0xff180f16;card=0xff301923;motif="♬";break;
    case "natsuki":radius=25;accent=0xffff9ac6;bg=0xff1b111e;card=0xff331c31;motif="♡";break;
    case "neru":radius=8;accent=0xffffd451;bg=0xff15140f;card=0xff332d1b;motif="ϟ";break;
    case "soul":radius=20;accent=0xffed98d9;bg=0xff170f19;card=0xff301d36;motif="✦";break;
    case "classic":radius=2;accent=0xffa1e985;bg=0xff101711;card=0xff1a3020;motif="◆";break;
   }
 }
 private void header(){
  scroll.setBackgroundColor(bg);page.removeAllViews();
  text(motif+"   KUMO    /    REMOTE",13,accent,2).setLetterSpacing(.11f);
  message=text("",13,0xffacbfcd,6);
 }
 private void banner(){
   try(InputStream f=getAssets().open(theme+".jpg")){
    BitmapFactory.Options options=new BitmapFactory.Options();
    options.inSampleSize="miku".equals(theme)?4:1;
    ImageView img=new ImageView(this);img.setImageBitmap(BitmapFactory.decodeStream(f,null,options));img.setScaleType(ImageView.ScaleType.CENTER_CROP);img.setBackground(shape(card,radius));img.setClipToOutline(true);add(img,18);img.getLayoutParams().height=dp(126);
   }catch(IOException ignored){}
 }
 private void login(String reason){
  showing=false;signature="";header();message.setText(reason);banner();text("Collega il PC",29,Color.WHITE,18);
  text("Apri App Android in Kumo sul PC e attiva il collegamento. Usa la stessa rete Wi-Fi e riporta i tre dati qui sotto.",15,0xffbcc8d8,10);
  addr=input("Indirizzo IPv4 del PC",InputType.TYPE_CLASS_PHONE);addr.setText(ip);
  finger=input("Impronta del PC · 16 caratteri",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
  code=input("Codice monouso · 6 cifre",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD);
  button("Collega  →",true,v->{
   ip=addr.getText().toString().trim();pin=finger.getText().toString().toUpperCase(Locale.ROOT).replaceAll("[ :\\-]","");
   if(!ip.matches("(10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.).*")||!ip.matches("\\d{1,3}(\\.\\d{1,3}){3}")||!pin.matches("[A-F0-9]{16}")||!code.getText().toString().matches("\\d{6}")){message.setText("Verifica indirizzo, impronta e codice.");return;}
   call("pair",code.getText().toString());
  });
 }
 private String status(String s){switch(s){case "on":return "Online";case "off":return "Spento";case "starting":return "Avvio in corso";case "stopping":return "Arresto";case "error":return "Errore";default:return "Occupato";}}
 private void draw(JSONObject res)throws Exception{
  String key=res.toString();if(key.equals(signature)){message.setText("Connesso   •   "+ip);return;}
  if(showing&&chat!=null&&chat.hasFocus()&&!chat.getText().toString().isEmpty())return;
  signature=key;int y=showing?scroll.getScrollY():0;showing=true;colors(res.optString("theme","miku"));header();message.setText("Connesso   •   "+ip);
  JSONArray worlds=res.getJSONArray("worlds");JSONObject current=null;
  for(int i=0;i<worlds.length();i++){JSONObject w=worlds.getJSONObject(i);if(w.getString("id").equals(selected))current=w;}
  if(current==null&&worlds.length()>0){current=worlds.getJSONObject(0);selected=current.getString("id");}
  if(current!=null){
    banner();String state=current.getString("status");
    text(current.getString("name"),28,Color.WHITE,16);
    text(status(state)+"   ·   "+current.getString("loader")+"  "+current.getString("version"),15,accent,3);
    JSONArray people=current.getJSONArray("players");
    text("Giocatori  "+people.length()+" / "+current.getInt("max")+"      "+(current.getBoolean("lan")?ip+":"+current.getInt("port"):"Solo PC"),14,0xffbfcbdb,9);
    if(people.length()>0)text(people.join(", ").replace("\"",""),14,Color.WHITE,4);
    if(state.equals("off")||state.equals("error"))button("▶   Avvia server",true,v->call("start",""));
    if(state.equals("on")||state.equals("starting"))button("■   Arresta server",true,v->new AlertDialog.Builder(this).setMessage("Arrestare il server e salvare il mondo?").setPositiveButton("Arresta",(d,i)->call("stop","")).setNegativeButton("Annulla",null).show());
    chat=null;if(state.equals("on")){
     chat=input("Messaggio ai giocatori",InputType.TYPE_CLASS_TEXT);
     button("Invia in chat",false,v->{String t=chat.getText().toString().trim();if(!t.isEmpty()&&!busy){chat.setText("");call("say",t);}});
    }
    text("Cambia mondo",18,Color.WHITE,20);
    for(int i=0;i<worlds.length();i++){
     JSONObject other=worlds.getJSONObject(i);String id=other.getString("id");
     button((selected.equals(id)?motif+"  ":"")+other.getString("name")+"   ·   "+status(other.getString("status")),false,v->{if(!busy){selected=id;signature="";showing=false;call("status","");}});
    }
    text("Console",18,Color.WHITE,22);
    JSONArray logs=current.getJSONArray("logs");StringBuilder out=new StringBuilder();for(int i=Math.max(0,logs.length()-10);i<logs.length();i++)out.append(logs.getString(i)).append("\n");
    TextView log=text(out.length()==0?"Nessun evento":out.toString().trim(),12,0xffc7d9de,9);log.setTypeface(Typeface.MONOSPACE);log.setBackground(shape(card,radius));log.setPadding(dp(12),dp(12),dp(12),dp(12));
  }else text("Crea il primo mondo sul PC.",19,Color.WHITE,28);
  disconnect();scroll.post(()->scroll.scrollTo(0,y));
 }
 private void disconnect(){button("Scollega questo telefono",false,v->{if(!busy){token="";prefs.edit().clear().apply();login("Per ricollegarti genera un altro codice.");}});}
 static String fingerprint(X509Certificate certificate)throws Exception{
  byte[] bytes=MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded());StringBuilder s=new StringBuilder();for(byte b:bytes)s.append(String.format(Locale.ROOT,"%02X",b&255));return s.toString();
 }
 private JSONObject request(String action,String value)throws Exception{
  final String trusted=pin;final String[] seen={""};
  X509TrustManager trust=new X509TrustManager(){
   public void checkClientTrusted(X509Certificate[] c,String a)throws CertificateException{throw new CertificateException();}
   public void checkServerTrusted(X509Certificate[] c,String a)throws CertificateException{
    try{c[0].checkValidity();String fp=fingerprint(c[0]);if(trusted.length()<16||!fp.startsWith(trusted))throw new CertificateException("Impronta diversa");seen[0]=fp;}catch(Exception e){throw new CertificateException(e);}
   }
   public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
  };
  SSLContext context=SSLContext.getInstance("TLS");context.init(null,new TrustManager[]{trust},new SecureRandom());
  HttpsURLConnection con=(HttpsURLConnection)new URL("https://"+ip+":17436/mobile").openConnection(Proxy.NO_PROXY);
  con.setSSLSocketFactory(context.getSocketFactory());con.setHostnameVerifier((host,session)->{try{return host.equals(ip)&&fingerprint((X509Certificate)session.getPeerCertificates()[0]).startsWith(trusted);}catch(Exception e){return false;}});
  con.setConnectTimeout(6000);con.setReadTimeout(8000);con.setDoOutput(true);con.setInstanceFollowRedirects(false);con.setRequestMethod("POST");con.setRequestProperty("Content-Type","application/json");
  if(!token.isEmpty())con.setRequestProperty("Authorization","Bearer "+token);
  try{
   JSONObject body=new JSONObject().put("action",action).put("id",selected).put("pair".equals(action)?"code":"text",value);
   try(OutputStream out=con.getOutputStream()){out.write(body.toString().getBytes("UTF-8"));}
   int result=con.getResponseCode();InputStream stream=result>=400?con.getErrorStream():con.getInputStream();
   StringBuilder buf=new StringBuilder();try(BufferedReader br=new BufferedReader(new InputStreamReader(stream,"UTF-8"))){String line;while((line=br.readLine())!=null)buf.append(line);}
   JSONObject response=new JSONObject(buf.toString());if(!seen[0].isEmpty())response.put("_pin",seen[0]);return response;
  }finally{con.disconnect();}
 }
 private void call(String action,String value){
  if(busy)return;busy=true;if(!action.equals("status"))message.setText("Attendi…");
  new Thread(()->{
   try{
    JSONObject response=request(action,value);
    runOnUiThread(()->{
     busy=false;if(isFinishing()||isDestroyed())return;
     try{
      if(response.has("error")){String error=response.getString("error");if(error.startsWith("Ricollega")){token="";prefs.edit().clear().apply();login(error);}else{message.setText(error);Toast.makeText(this,error,Toast.LENGTH_LONG).show();}return;}
      if(action.equals("pair")){
       pin=response.getString("_pin");token=response.getString("token");prefs.edit().putString("ip",ip).putString("pin",pin).putString("token",token).apply();call("status","");return;
      }
      draw(response);
     }catch(Exception e){message.setText("Risposta del PC non valida.");}
    });
   }catch(Exception e){runOnUiThread(()->{busy=false;message.setText("PC non raggiungibile. Verifica Wi-Fi, impronta e porta 17436.");});}
  }).start();
 }
 public void onCreate(Bundle b){
  super.onCreate(b);prefs=getSharedPreferences("kumo",MODE_PRIVATE);ip=prefs.getString("ip","");pin=prefs.getString("pin","");token=prefs.getString("token","");
  scroll=new ScrollView(this);page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setPadding(dp(22),dp(24),dp(22),dp(32));scroll.addView(page);scroll.setFillViewport(true);
  scroll.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;});setContentView(scroll);
  if(token.isEmpty())login("Controllo locale per Minecraft Java");else{header();message.setText("Connessione a "+ip);disconnect();}
 }
 protected void onResume(){super.onResume();active=true;timer.post(tick);}
 protected void onPause(){super.onPause();active=false;timer.removeCallbacks(tick);}
}
