package io.github.kumo.remote;

import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.Settings;
import android.widget.Toast;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class Updates {
    private static final String REPO = "Kyoma0oin/Kumo-MC";
    private final Activity screen;
    private boolean busy;
    private Uri pending;

    Updates(Activity activity) {screen = activity;}

    private void notice(String text) {
        screen.runOnUiThread(() -> Toast.makeText(screen, text, Toast.LENGTH_LONG).show());
    }

    private boolean newer(String tag) throws Exception {
        if (!tag.matches("v\\d{1,5}\\.\\d{1,5}\\.\\d{1,5}")) throw new IOException();
        String[] now = screen.getPackageManager().getPackageInfo(screen.getPackageName(),0).versionName.split("\\.");
        String[] next = tag.substring(1).split("\\.");
        for(int i=0;i<3;i++) {
            int diff=Integer.parseInt(next[i])-Integer.parseInt(now[i]);
            if(diff!=0) return diff>0;
        }
        return false;
    }

    void check() {
        if (busy) {notice("Controllo o download in corso.");return;}
        busy=true;
        notice("Controllo la versione stabile su GitHub…");
        new Thread(() -> {
            try {
                URL url=new URL("https://api.github.com/repos/"+REPO+"/releases/latest");
                HttpsURLConnection con=(HttpsURLConnection)url.openConnection();
                con.setInstanceFollowRedirects(false);
                con.setConnectTimeout(12000);
                con.setReadTimeout(20000);
                con.setRequestProperty("User-Agent","Kumo-Remote");
                StringBuilder data=new StringBuilder();
                try(BufferedReader reader=new BufferedReader(new InputStreamReader(con.getInputStream(),"UTF-8"))){
                    String line;
                    while((line=reader.readLine())!=null) {
                        data.append(line);
                        if(data.length()>1048576)throw new IOException();
                    }
                }finally{con.disconnect();}
                JSONObject release=new JSONObject(data.toString());
                String tag=release.getString("tag_name");
                if (!newer(tag)||release.getBoolean("draft")||release.getBoolean("prerelease")) {
                    notice("Kumo Remote è aggiornato.");return;
                }
                JSONArray assets=release.getJSONArray("assets");
                String direct="https://github.com/"+REPO+"/releases/download/"+tag+"/Kumo-Remote.apk";
                for(int i=0;i<assets.length();i++){
                    JSONObject file=assets.getJSONObject(i);
                    if(!direct.equals(file.getString("browser_download_url")))continue;
                    String hash=file.getString("digest");
                    long size=file.getLong("size");
                    if(!hash.matches("sha256:[0-9a-f]{64}")||size<1||size>32*1024*1024)throw new IOException();
                    screen.runOnUiThread(()->{
                        if(screen.isDestroyed()||screen.isFinishing())return;
                        new AlertDialog.Builder(screen).setTitle("Kumo Remote "+tag)
                            .setMessage("Scaricare l’APK ufficiale da GitHub? Android ti chiederà di confermare l’installazione.")
                            .setPositiveButton("Scarica e aggiorna",(d,n)->download(direct,hash.substring(7),size))
                            .setNegativeButton("Annulla",null).show();
                    });
                    return;
                }
                throw new IOException();
            } catch(Exception e) {notice("Versione non disponibile. Riprova più tardi.");}
            finally {screen.runOnUiThread(()->busy=false);}
        }).start();
    }

    private void download(String direct,String expected,long size){
        if(busy)return;
        busy=true;
        DownloadManager dm=(DownloadManager)screen.getSystemService(Context.DOWNLOAD_SERVICE);
        new Thread(()->{
            long id=-1;
            try {
                DownloadManager.Request req=new DownloadManager.Request(Uri.parse(direct))
                    .setTitle("Kumo Remote").setMimeType("application/vnd.android.package-archive")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
                id=dm.enqueue(req);
                DownloadManager.Query query=new DownloadManager.Query().setFilterById(id);
                for(int i=0;i<600;i++){
                    try(Cursor cursor=dm.query(query)){
                        if(cursor==null||!cursor.moveToFirst())throw new IOException();
                        int status=cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                        if(status==DownloadManager.STATUS_FAILED)throw new IOException();
                        if(status==DownloadManager.STATUS_SUCCESSFUL)break;
                    }
                    Thread.sleep(1000);
                }
                Uri file=dm.getUriForDownloadedFile(id);
                MessageDigest digest=MessageDigest.getInstance("SHA-256");
                long bytes=0;
                try(InputStream in=screen.getContentResolver().openInputStream(file)){
                    byte[] buf=new byte[32768];int n;
                    while((n=in.read(buf))!=-1) {
                        bytes+=n;if(bytes>size)throw new IOException();digest.update(buf,0,n);
                    }
                }
                StringBuilder value=new StringBuilder();
                for(byte b:digest.digest())value.append(String.format(Locale.ROOT,"%02x",b&255));
                if(bytes!=size||!value.toString().equals(expected))throw new IOException();
                screen.runOnUiThread(()->{
                    if(screen.isFinishing()||screen.isDestroyed())return;
                    pending=file;
                    if(!screen.getPackageManager().canRequestPackageInstalls()){
                        new AlertDialog.Builder(screen).setTitle("Autorizza l’aggiornamento")
                        .setMessage("Consenti a Kumo Remote di richiedere l’installazione. Torna qui per confermare l’aggiornamento.")
                        .setPositiveButton("Apri impostazioni",(d,n)->{
                            try{screen.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+screen.getPackageName())));}
                            catch(Exception e){notice("Apri le impostazioni di Android per autorizzare Kumo Remote.");}
                        }).setNegativeButton("Annulla",(d,n)->pending=null).show();
                    } else resume();
                });
            }catch(Exception e){
                if(id>=0)dm.remove(id);
                notice("Download o verifica non riusciti. L’app attuale resta installata.");
            }finally{screen.runOnUiThread(()->busy=false);}
        }).start();
    }

    void resume(){
        if(pending==null||!screen.getPackageManager().canRequestPackageInstalls())return;
        Uri file=pending;pending=null;
        try{
            screen.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(file,"application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }catch(Exception e){notice("Impossibile aprire l’installazione di Android.");}
    }
}
