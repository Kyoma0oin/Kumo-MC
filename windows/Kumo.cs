using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Reflection;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.IO.Compression;
using System.Web.Script.Serialization;
using System.Collections.Generic;

class Kumo {
 static NotifyIcon tray;
 static Process host;
 static string home;
 static EventWaitHandle reopen;
 static Control ui;
 static bool closing=false;
 static void Open(string url){
   if(!url.StartsWith("http://127.0.0.1:17435/#"))return;
   var edge=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),@"Microsoft\Edge\Application\msedge.exe");
   if(!File.Exists(edge))edge=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"Google\Chrome\Application\chrome.exe");
   if(File.Exists(edge))Process.Start(edge,"--app="+url+" --window-size=1360,900 --no-first-run --no-default-browser-check --user-data-dir=\""+Path.Combine(home,"Interfaccia")+"\"");
   else Process.Start(new ProcessStartInfo(url){UseShellExecute=true});
 }
 static void Signal(string cmd){
  try{if(host!=null&&!host.HasExited){host.StandardInput.WriteLine(cmd);host.StandardInput.Flush();}}catch{}
 }
 static void Message(string line){
   if(line==null)return;
   try{
    var o=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(line);
    string ev=(string)o["event"];
    if(ev=="open")Open((string)o["url"]);
    if(ev=="ready"){
      tray.ShowBalloonTip(5000,"Server online",o["name"]+" è pronto. Puoi entrare in Minecraft.",ToolTipIcon.Info);
      if((bool)o["sound"])System.Media.SystemSounds.Asterisk.Play();
    }
    if(ev=="busy")MessageBox.Show("Ferma i server e attendi la fine delle operazioni prima di uscire.","Kumo");
   } catch(Exception e){MessageBox.Show(e.Message,"Kumo");}
 }
 static string Extract(){
  var a=Assembly.GetExecutingAssembly();
  var folder=Path.Combine(home,"App",a.ManifestModule.ModuleVersionId.ToString("N"));
  if(!File.Exists(Path.Combine(folder,"ok"))){
    Directory.CreateDirectory(folder);
    using(var stream=a.GetManifestResourceStream("bundle"))
    using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
      foreach(var entry in zip.Entries){
       string to=Path.GetFullPath(Path.Combine(folder,entry.FullName));
       if(!to.StartsWith(folder+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("Percorso non valido");
       if(entry.Name.Length==0)continue;
       Directory.CreateDirectory(Path.GetDirectoryName(to));entry.ExtractToFile(to,true);
      }
    }
    File.WriteAllText(Path.Combine(folder,"ok"),"Kumo 1.2.1");
  }
  return folder;
 }
 [STAThread] static void Main(string[] args){
  try{
   home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Kumo");
   if(args.Length==2&&args[0]=="--check"){
     home=Path.GetFullPath(args[1]);string check=Extract();File.WriteAllText(Path.Combine(home,"check.txt"),check);return;
   }
   bool first;reopen=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\KumoMC1",out first);
   if(!first){reopen.Set();return;}
   Application.EnableVisualStyles();ui=new Control();var h=ui.Handle;
   string folder=Extract();
   var proc=new ProcessStartInfo(Path.Combine(folder,"node.exe"),"index.js");
   proc.WorkingDirectory=folder;proc.CreateNoWindow=true;proc.UseShellExecute=false;
   proc.RedirectStandardOutput=true;proc.RedirectStandardError=true;proc.RedirectStandardInput=true;proc.StandardOutputEncoding=Encoding.UTF8;
   proc.EnvironmentVariables["KUMO_TRAY"]="1";proc.EnvironmentVariables["KUMO_PORT"]="17435";
   proc.EnvironmentVariables["KUMO_HOME"]=Path.Combine(home,"Dati");
   proc.EnvironmentVariables["KUMO_EXE"]=Application.ExecutablePath;
   proc.EnvironmentVariables["KUMO_PARENT"]=Process.GetCurrentProcess().Id.ToString();
   var menu=new ContextMenuStrip();
   menu.Items.Add("Apri Kumo",null,(s,e)=>Signal("open"));
   menu.Items.Add("Cartella dati",null,(s,e)=>Process.Start("explorer.exe","\""+Path.Combine(home,"Dati")+"\""));
   menu.Items.Add("Esci",null,(s,e)=>Signal("exit"));
   tray=new NotifyIcon{Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath),Text="Kumo · Server Minecraft",Visible=true,ContextMenuStrip=menu};
   tray.DoubleClick+=(s,e)=>Signal("open");tray.BalloonTipClicked+=(s,e)=>Signal("open");
   host=new Process{StartInfo=proc,EnableRaisingEvents=true};
   StringBuilder errors=new StringBuilder();
   host.ErrorDataReceived+=(s,e)=>{if(errors.Length<4000)errors.AppendLine(e.Data);};
   host.OutputDataReceived+=(s,e)=>{if(!closing&&e.Data!=null)ui.BeginInvoke(new Action(()=>Message(e.Data)));};
   host.Exited+=(s,e)=>ui.BeginInvoke(new Action(()=>{
    closing=true;if(host.ExitCode!=0)MessageBox.Show("Avvio non riuscito. Verifica che la porta 17435 sia libera.\n"+errors,"Kumo");
    Application.ExitThread();
   }));
   host.Start();host.BeginErrorReadLine();host.BeginOutputReadLine();
   ThreadPool.RegisterWaitForSingleObject(reopen,(o,t)=>Signal("open"),null,-1,false);
   Application.Run();
  }catch(Exception e){if(args.Length>0){Environment.ExitCode=1;return;}MessageBox.Show(e.Message,"Kumo");}
  finally{if(tray!=null){tray.Visible=false;tray.Dispose();}}
 }
}
