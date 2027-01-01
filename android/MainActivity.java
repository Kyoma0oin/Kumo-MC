package io.github.kumo.remote;
import android.app.*;
import android.content.*;
import android.content.ClipboardManager;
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
 private Updates updates;
 private Bitmap cachedImage;
 private String cachedKey="";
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
 private boolean validTheme(String k){return k.matches("miku|natsuki|neru|soul|classic|teto");}
 private void syncBanner(JSONObject res){
  try{
   String k=res.optString("theme"),hash=res.optString("bannerHash");
   if(!validTheme(k)||!hash.matches("[a-f0-9]{64}"))return;
   File file=new File(getFilesDir(),k+".banner");
   if(file.isFile()&&hash.equals(prefs.getString("hash-"+k,"")))return;
   JSONObject picture=request("banner","");
   if(!hash.equals(picture.optString("hash")))return;
   String image=picture.getString("image");
   if(image.length()>3000000)return;
   byte[] bytes=android.util.Base64.decode(image.substring(image.indexOf(',')+1),android.util.Base64.DEFAULT);
   File tmp=new File(getFilesDir(),k+".tmp");
   try(FileOutputStream stream=new FileOutputStream(tmp)){stream.write(bytes);}
   if(tmp.renameTo(file))prefs.edit().putString("hash-"+k,hash).apply();
  }catch(Exception ignored){}
 }
 private void banner(){
  if(!validTheme(theme))return;
  String key=theme+prefs.getString("hash-"+theme,"");
  if(!cachedKey.equals(key)){
   cachedKey=key;cachedImage=null;
   File file=new File(getFilesDir(),theme+".banner");
   boolean local=file.isFile()&&prefs.contains("hash-"+theme);
   BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
   try{
    for(int pass=0;pass<2;pass++){
      try(InputStream in=local?new FileInputStream(file):getAssets().open(theme+".jpg")){
       cachedImage=BitmapFactory.decodeStream(in,null,opts);
      }
      if(pass==0){
       if(opts.outWidth<=0||opts.outHeight<=0||Math.max(opts.outWidth,opts.outHeight)>32000)return;
       opts.inSampleSize=1;opts.inJustDecodeBounds=false;
       while(opts.outWidth/opts.inSampleSize>1440||opts.outHeight/opts.inSampleSize>1000)opts.inSampleSize*=2;
      }
    }
   }catch(IOException ignored){}
  }
  if(cachedImage==null)return;
  ImageView img=new ImageView(this);img.setImageBitmap(cachedImage);img.setScaleType(ImageView.ScaleType.CENTER_CROP);img.setBackground(shape(card,radius));img.setClipToOutline(true);add(img,18);img.getLayoutParams().height=dp(126);
 }
 private boolean privateIP(String value){
  if(!value.matches("\\d{1,3}(\\.\\d{1,3}){3}"))return false;
  String[] parts=value.split("\\.");
  for(String p:parts)if(Integer.parseInt(p)>255||(p.length()>1&&p.startsWith("0")))return false;
  int a=Integer.parseInt(parts[0]),b=Integer.parseInt(parts[1]);
  return a==10||(a==172&&b>=16&&b<=31)||(a==192&&b==168)||(a==100&&b>=64&&b<=127&&!value.equals("100.100.100.100"));
 }
 private void vpn(){
   try{startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse("https://tailscale.com/download/android")));}
   catch(Exception ex){message.setText("Apri tailscale.com/download/android nel browser.");}
 }
 private void pastePair(){
   ClipboardManager cm=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
   ClipData data=cm.getPrimaryClip();
   if(data!=null&&data.getItemCount()>0){
    String[] fields=String.valueOf(data.getItemAt(0).getText()).trim().split("\\|");
    if(fields.length==4&&fields[0].equals("KUMO1")&&privateIP(fields[1])&&fields[2].matches("[A-Fa-f0-9]{16}")&&fields[3].matches("\\d{6}")){
      addr.setText(fields[1]);finger.setText(fields[2]);code.setText(fields[3]);message.setText("Controlla i dati del PC e premi Collega.");return;
    }
   }
   message.setText("Copia i dati privati dalla pagina App Android del tuo PC.");
 }
 private void login(String reason){
  showing=false;signature="";header();message.setText(reason);banner();text("Collega il PC",29,Color.WHITE,18);
  text("Per il 4G/5G o un altro Wi-Fi usa Tailscale sul PC e sul telefono con lo stesso account. In Kumo sul PC apri App Android → Fuori casa e attiva l’abbinamento.",15,0xffbcc8d8,10);
  text("A casa puoi scegliere Solo rete locale. Usa solo dati generati dal tuo PC.",14,0xffbcc8d8,8);
  addr=input("IP Tailscale o LAN del PC",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);addr.setText(ip);
  finger=input("Impronta del PC · 16 caratteri",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
  code=input("Codice monouso · 6 cifre",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD);
  button("Collega  →",true,v->{
   ip=addr.getText().toString().trim();pin=finger.getText().toString().toUpperCase(Locale.ROOT).replaceAll("[ :\\-]","");
   if(!privateIP(ip)||!pin.matches("[A-F0-9]{16}")||!code.getText().toString().matches("\\d{6}")){message.setText("Verifica indirizzo, impronta e codice.");return;}
   call("pair",code.getText().toString());
  });
  button("Incolla dati privati",false,v->pastePair());
  button("Scarica Tailscale",false,v->vpn());
  updateButton();
 }
 private void privateLink(JSONObject res,JSONObject current,String state)throws Exception{
  if(!state.equals("on"))return;
  String address=current.optString("privateAddress","");
  boolean allowed=res.optBoolean("canPrivate");
  text("Multiplayer · Tailscale",18,Color.WHITE,20);
  if(!address.isEmpty()){
   text(address,17,accent,7).setTextIsSelectable(true);
   String invite=current.getString("name")+" · Tailscale · Minecraft Java "+current.getString("version")+" · "+current.getString("loader")+"\n"+address;
   button("Copia indirizzo privato",false,v->{
    ((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Minecraft Java · Tailscale",address));
    Toast.makeText(this,"Indirizzo copiato",Toast.LENGTH_SHORT).show();
   });
   button("Invita su Tailscale",true,v->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,invite),"Invita amici autorizzati")));
   if(current.optBoolean("lan"))text("LAN e Tailscale attivi. Per chiudere entrambi arresta il server.",14,0xffbcc8d8,7);
   else if(allowed)button("Chiudi partita privata",false,v->new AlertDialog.Builder(this).setMessage("Disconnettere i giocatori entrati tramite Tailscale?").setPositiveButton("Chiudi",(d,i)->call("privateOff","")).setNegativeButton("Annulla",null).show());
  }else if(!allowed)text("Autorizza il multiplayer Tailscale in App Android sul PC.",14,0xffbcc8d8,7);
  else if(!res.optBoolean("tailnetReady"))text("Connetti il PC a Tailscale.",14,0xffbcc8d8,7);
  else if(!current.optBoolean("online")||current.optBoolean("lan"))text("Sul PC attiva la verifica account e disattiva Apri in rete.",14,0xffbcc8d8,7);
  else button("Avvia partita privata",false,v->new AlertDialog.Builder(this).setMessage("Consentire l’ingresso ai dispositivi autorizzati su Tailscale? La condivisione Playit resta indipendente.").setPositiveButton("Avvia",(d,i)->call("privateOn","")).setNegativeButton("Annulla",null).show());
 }
 private void publicLink(JSONObject res,JSONObject current,String state)throws Exception{
  String address=current.optString("publicAddress","");
  boolean sharing=current.optBoolean("sharing",false),allowed=res.optBoolean("canShare",false);
  if(!state.equals("on")&&!sharing)return;
  text("Internet · Playit",18,Color.WHITE,20);
  if(!address.isEmpty()){
   text(address,17,accent,7).setTextIsSelectable(true);
   String invite=current.getString("name")+" · Minecraft Java "+current.getString("version")+" · "+current.getString("loader")+"\n"+address;
   button("Copia indirizzo",false,v->{
    ((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Minecraft Java",address));
    Toast.makeText(this,"Indirizzo copiato",Toast.LENGTH_SHORT).show();
   });
   button("Condividi invito",true,v->{
    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,invite);
    startActivity(Intent.createChooser(send,"Invita a giocare"));
   });
  }else if(sharing)text("Collegamento a Playit in corso…",14,0xffbcc8d8,7);
  else if(current.optBoolean("otherShared")){text("Un altro mondo sta usando il tunnel.",14,0xffbcc8d8,7);return;}
  else if(!current.optString("shareError").isEmpty())text(current.optString("shareError"),14,0xffffac91,8);
  if(!allowed){
   if(!sharing)text("Associa Playit e abilita la gestione dal telefono nella pagina App Android sul PC.",14,0xffbcc8d8,6);
   return;
  }
  if(sharing)button("Chiudi condivisione",false,v->new AlertDialog.Builder(this).setMessage("Disconnettere i giocatori entrati tramite Playit?").setPositiveButton("Chiudi",(d,i)->call("unshare","")).setNegativeButton("Annulla",null).show());
  else if(!current.optBoolean("online"))text("Per pubblicare dal telefono attiva la verifica account sul PC.",14,0xffbcc8d8,7);
  else button("Rendi accessibile online",false,v->new AlertDialog.Builder(this).setMessage("Chi conosce l’indirizzo Playit può raggiungere il mondo. Usa la lista consentiti per limitare gli ingressi. Continuare?").setPositiveButton("Condividi",(d,i)->call("share","")).setNegativeButton("Annulla",null).show());
 }
 private void removal(JSONObject current,String state){
  JSONObject choices=current.optJSONObject("remove");
  if(choices==null)return;
  text("Gestione file",18,Color.WHITE,22);
  if(!state.equals("off")&&!state.equals("error")){text("Arresta il server prima di eliminare un mondo o un server.",14,0xffbcc8d8,7);return;}
  final String id=current.optString("id"),name=current.optString("name");
  for(String kind:new String[]{"world","server"}){
   final boolean server=kind.equals("server");
   final String stamp=choices.optString(kind);
   if(stamp.isEmpty())continue;
   final String title=server?"Elimina server":"Elimina mondo";
   String detail=server?"Sposti nel cestino il profilo, le mod, le impostazioni e il mondo. I backup ZIP restano sul PC.":"Sposti nel cestino mappa, progressi e datapack. Il server conserva mod e impostazioni. Al prossimo avvio verrà generato un nuovo mondo.";
   Button remove=button(title,false,v->new AlertDialog.Builder(this).setTitle(title+"?")
    .setMessage(name+" · Porta "+current.optInt("port")+"\n\n"+detail+"\n\nPuoi ripristinare dal cestino sul PC.")
    .setNegativeButton("Annulla",null).setPositiveButton("Sposta nel cestino",(d,i)->{
     if(!id.equals(selected)||busy){Toast.makeText(this,"Attendi e riprova dal server scelto.",Toast.LENGTH_LONG).show();return;}
     call(server?"removeServer":"removeWorld",stamp);
    }).show());
   if(server)remove.setTextColor(0xffff9a9f);
  }
 }
 private String status(String s){switch(s){case "on":return "Online";case "off":return "Spento";case "starting":return "Avvio in corso";case "stopping":return "Arresto";case "error":return "Errore";default:return "Occupato";}}
 private void draw(JSONObject res)throws Exception{
  String connection="Connesso   •   "+("tailscale".equals(res.optString("via"))?"Tailscale":"LAN")+"   •   "+ip;
  String key=res.toString();if(key.equals(signature)){message.setText(connection);return;}
  if(showing&&chat!=null&&chat.hasFocus()&&!chat.getText().toString().isEmpty())return;
  signature=key;int y=showing?scroll.getScrollY():0;showing=true;colors(res.optString("theme","miku"));header();message.setText(connection);
  JSONArray worlds=res.getJSONArray("worlds");JSONObject current=null;
  for(int i=0;i<worlds.length();i++){JSONObject w=worlds.getJSONObject(i);if(w.getString("id").equals(selected))current=w;}
  if(current==null&&worlds.length()>0){current=worlds.getJSONObject(0);selected=current.getString("id");}
  if(current!=null){
    banner();String state=current.getString("status");
    text(current.getString("name"),28,Color.WHITE,16);
    text(status(state)+"   ·   "+current.getString("loader")+"  "+current.getString("version"),15,accent,3);
    JSONArray people=current.getJSONArray("players");
    text("Giocatori  "+people.length()+" / "+current.getInt("max")+"      Porta locale "+current.getInt("port"),14,0xffbfcbdb,9);
    if(people.length()>0)text(people.join(", ").replace("\"",""),14,Color.WHITE,4);
    if(state.equals("off")||state.equals("error"))button("▶   Avvia server",true,v->call("start",""));
    if(state.equals("on")||state.equals("starting"))button("■   Arresta server",true,v->new AlertDialog.Builder(this).setMessage("Arrestare il server e salvare il mondo?").setPositiveButton("Arresta",(d,i)->call("stop","")).setNegativeButton("Annulla",null).show());
    privateLink(res,current,state);
    publicLink(res,current,state);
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
    removal(current,state);
  }else text("Crea un mondo o ripristina un server dal cestino sul PC.",19,Color.WHITE,28);
  disconnect();updateButton();scroll.post(()->scroll.scrollTo(0,y));
 }
 private void updateButton(){button("Controlla aggiornamenti · 1.3.0",false,v->updates.check());}
 private void logout(String notice){token="";pin="";prefs.edit().clear().apply();cachedImage=null;cachedKey="";for(String k:new String[]{"miku","natsuki","neru","soul","classic","teto"})new File(getFilesDir(),k+".banner").delete();login(notice);}
 private void disconnect(){button("Scollega questo telefono",false,v->new AlertDialog.Builder(this).setMessage("Rimuovere l’abbinamento? Per collegarti di nuovo servirà un nuovo codice sul PC.").setPositiveButton("Scollega",(d,i)->{if(!busy)call("disconnect","");else Toast.makeText(this,"Attendi la risposta e riprova.",Toast.LENGTH_SHORT).show();}).setNegativeButton("Annulla",null).show());}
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
    if(response.has("worlds")){syncBanner(response);prefs.edit().putString("tema",response.optString("theme","miku")).apply();}
    runOnUiThread(()->{
     busy=false;if(isFinishing()||isDestroyed())return;
     try{
      if(action.equals("disconnect")){logout("Per ricollegarti genera un nuovo codice sul PC.");return;}
      if(response.has("error")){String error=response.getString("error");if(error.startsWith("Ricollega")){logout(error);}else{message.setText(error);Toast.makeText(this,error,Toast.LENGTH_LONG).show();}return;}
      if(action.equals("pair")){
       pin=response.getString("_pin");token=response.getString("token");prefs.edit().putString("ip",ip).putString("pin",pin).putString("token",token).apply();call("status","");return;
      }
      if(action.equals("removeWorld")||action.equals("removeServer")){
       showing=false;
       Toast.makeText(this,"Spostato nel cestino sul PC.",Toast.LENGTH_LONG).show();
      }
      draw(response);
     }catch(Exception e){message.setText("Risposta del PC non valida.");}
    });
   }catch(Exception e){runOnUiThread(()->{busy=false;if(action.equals("disconnect")){logout("Dati locali rimossi. Revoca l’accesso anche sul PC.");return;}message.setText(ip.startsWith("100.")?"PC non raggiungibile. Verifica Tailscale su entrambi i dispositivi, impronta e Kumo sul PC.":"PC non raggiungibile. Per il 4G/5G usa l’IP Tailscale. Verifica rete, impronta e porta 17436.");});}
  }).start();
 }
 public void onCreate(Bundle b){
  super.onCreate(b);prefs=getSharedPreferences("kumo",MODE_PRIVATE);ip=prefs.getString("ip","");pin=prefs.getString("pin","");token=prefs.getString("token","");
  updates=new Updates(this);colors(prefs.getString("tema","miku"));
  scroll=new ScrollView(this);page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setPadding(dp(22),dp(24),dp(22),dp(32));scroll.addView(page);scroll.setFillViewport(true);
  scroll.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;});setContentView(scroll);
  if(token.isEmpty())login("Minecraft Java   •   LAN e Tailscale");else{header();message.setText("Connessione a "+ip);banner();disconnect();updateButton();}
 }
 protected void onResume(){super.onResume();active=true;timer.post(tick);updates.resume();}
 protected void onPause(){super.onPause();active=false;timer.removeCallbacks(tick);}
}
