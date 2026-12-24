using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class Game : Form {
    const string home="http://127.0.0.1:5173/";
    readonly string root=AppDomain.CurrentDomain.BaseDirectory;
    readonly string profile;
    readonly WebView2 view=new WebView2 { Dock=DockStyle.Fill,DefaultBackgroundColor=Color.FromArgb(5,9,20) };
    readonly Label status=new Label { AutoSize=false,TextAlign=ContentAlignment.MiddleCenter,Dock=DockStyle.Fill };
    readonly Panel splash=new Panel { Dock=DockStyle.Fill };
    readonly ProgressBar bar=new ProgressBar { Dock=DockStyle.Bottom,Maximum=5,Height=6 };
    readonly Button retry=new Button { Text="Retry",Dock=DockStyle.Bottom,Height=46,BackColor=Color.FromArgb(37,99,235),FlatStyle=FlatStyle.Flat };
    readonly Timer timeout=new Timer { Interval=60000 };
    Process backend;
    bool failed,full;
    Rectangle previous;
    FormWindowState state;
    string detail="";
    [STAThread] static void Main(){
        bool first;
        using(var gate=new System.Threading.Mutex(true,@"Local\SIXARO.Desktop",out first)){
            if(!first){MessageBox.Show("SIXARO is already running.");return;}
            Application.EnableVisualStyles();
            Application.Run(new Game());
        }
    }
    Game(){
        profile=File.Exists(Path.Combine(root,"SIXARO-QA-TEST"))
            ?Path.Combine(root,"qa-profile")
            :Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SIXARO","Profile");
        Text="SIXARO"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen; MinimumSize=new Size(960,600);
        ClientSize=new Size(1200,720); AutoScaleMode=AutoScaleMode.Dpi;
        BackColor=Color.FromArgb(5,9,20); ForeColor=Color.White; Font=new Font("Segoe UI",13);
        var title=new Label { Text="SIXARO",Font=new Font("Segoe UI",42,FontStyle.Bold|FontStyle.Italic),ForeColor=Color.Cyan,Dock=DockStyle.Top,Height=155,TextAlign=ContentAlignment.BottomCenter };
        var logo=new PictureBox { Image=Icon.ToBitmap(),SizeMode=PictureBoxSizeMode.CenterImage,Dock=DockStyle.Top,Height=50 };
        var line=new Label { Text="Cricket beyond the keyboard.     /     "+Release.Version,ForeColor=Color.Gold,Dock=DockStyle.Top,Height=42,TextAlign=ContentAlignment.MiddleCenter };
        splash.Controls.AddRange(new Control[]{status,bar,retry,line,title,logo});
        Controls.AddRange(new Control[]{view,splash});
        view.Hide(); retry.Hide();
        retry.Click+=(s,e)=>StartGame();
        timeout.Tick+=(s,e)=>Fail("Startup timed out. Check the camera and WebView2 runtime.");
        Shown+=(s,e)=>StartGame();
        FormClosing+=(s,e)=>{timeout.Stop();Stop();};
    }
    void Stop(){
        var p=backend; backend=null;
        if(p==null)return;
        try{p.StandardInput.Close();if(!p.WaitForExit(9500))p.Kill();}
        catch(InvalidOperationException){} finally{p.Dispose();}
    }
    void Fail(string msg){
        if(failed||IsDisposed)return;
        failed=true;timeout.Stop();view.Hide();splash.Show();Stop();
        retry.Show();status.ForeColor=Color.FromArgb(239,68,68);
        status.Text="Could not start SIXARO\r\n"+msg;
    }
    void Dispatch(Process p,Action action){
        if(!IsHandleCreated)return;
        try{BeginInvoke(new Action(()=>{if(backend==p)action();}));}catch(InvalidOperationException){}
    }
    void StartGame(){
        Text="SIXARO";failed=false;detail="";retry.Hide();bar.Value=0;timeout.Start();
        status.ForeColor=Color.White;status.Text="Starting local services...";
        try{
            var p=backend=new Process();
            p.StartInfo=new ProcessStartInfo(Path.Combine(root,@"runtime\python.exe"),"-B -u server.py"){
                WorkingDirectory=root,CreateNoWindow=true,UseShellExecute=false,
                RedirectStandardOutput=true,RedirectStandardInput=true,RedirectStandardError=true };
            p.StartInfo.EnvironmentVariables.Remove("NODE_OPTIONS");
            p.StartInfo.EnvironmentVariables.Remove("NODE_PATH");
            p.OutputDataReceived+=(s,e)=>Dispatch(p,()=>{
                string v=e.Data??"";
                if(v.StartsWith("!"))Fail(v.Substring(1));
                if(!v.StartsWith("@"))return;
                if(v=="@Keyboard ready"||v=="@Webcam offline"){
                    Text="SIXARO - Webcam unavailable. Keyboard mode (restart to retry camera)";
                    if(v=="@Webcam offline")return;
                }
                bar.Value++;status.Text=v.Substring(1)+"\r\nF10  Display settings      F11  Fullscreen";
                if(v=="@Webcam ready"||v=="@Keyboard ready")Open(p);
            });
            p.ErrorDataReceived+=(s,e)=>{if(!String.IsNullOrEmpty(e.Data))detail=e.Data;};
            p.EnableRaisingEvents=true;
            p.Exited+=(s,e)=>Dispatch(p,()=>Fail("Backend stopped. "+detail));
            p.Start();p.BeginOutputReadLine();p.BeginErrorReadLine();
        }catch(Exception e){Fail(e.Message);}
    }
    async void Open(Process p){
        try{
            if(view.CoreWebView2==null){
                var env=await CoreWebView2Environment.CreateAsync(null,profile);
                if(backend!=p)return;
                await view.EnsureCoreWebView2Async(env);
                var core=view.CoreWebView2;
                var settings=core.Settings;
                settings.AreHostObjectsAllowed=false;settings.IsWebMessageEnabled=true;
                settings.AreDevToolsEnabled=false;settings.AreDefaultContextMenusEnabled=false;
                settings.AreBrowserAcceleratorKeysEnabled=false;settings.IsZoomControlEnabled=false;
                core.NavigationStarting+=(s,e)=>{e.Cancel=e.Uri!=home||backend==null;};
                core.WebMessageReceived+=(s,e)=>{
                    if(e.Source!=home||backend==null)return;
                    if(e.WebMessageAsJson=="\"fullscreen\"")Toggle();
                    if(e.WebMessageAsJson=="\"display\"")DisplayOptions();
                };
                core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
                core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
                core.ProcessFailed+=(s,e)=>Fail("WebView2 stopped. Restart the application.");
                core.NavigationCompleted+=(s,e)=>{
                    if(!e.IsSuccess){Fail("Frontend unavailable. "+e.WebErrorStatus);return;}
                    if(backend==null)return;
                    timeout.Stop();bar.Value=5;splash.Hide();view.Show();view.BringToFront();view.Focus();
                };
                await core.AddScriptToExecuteOnDocumentCreatedAsync(@"
                    if(location.href==='http://127.0.0.1:5173/'){
                      window.sixaroRenderLimit=Number(localStorage.getItem('sixaro.desktop.fps'))||0;
                      const send=action=>window.chrome.webview.postMessage(action);
                      addEventListener('click',e=>{
                        if(!e.target.closest?.('[data-action=full]'))return;
                        e.preventDefault();e.stopImmediatePropagation();send('fullscreen');
                      },true);
                      addEventListener('keydown',e=>{
                        if(!['F10','F11'].includes(e.key))return;
                        e.preventDefault();e.stopImmediatePropagation();
                        if(!e.repeat)send(e.key==='F10'?'display':'fullscreen');
                      },true);
                    }");
            }
            if(backend==p){bar.Value=4;view.CoreWebView2.Navigate(home);}
        }catch(Exception e){Fail("Check Evergreen WebView2. "+e.Message);}
    }
    void Toggle(){
        if(!full){
            state=WindowState;WindowState=FormWindowState.Normal;previous=Bounds;
            var screen=Screen.FromControl(this);FormBorderStyle=FormBorderStyle.None;Bounds=screen.Bounds;
        }else{FormBorderStyle=FormBorderStyle.Sizable;Bounds=previous;WindowState=state;}
        full=!full;
        view.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('[data-action=full]').forEach(b=>b.textContent='"+(full?"Exit fullscreen":"Fullscreen")+"')");
    }
    void DisplayOptions(){
        var menu=new ContextMenuStrip();
        menu.Items.Add("F11   "+(full?"Windowed":"Borderless fullscreen"),null,(s,e)=>Toggle());
        foreach(int width in new[]{1024,1280,1600,1920}){
            int h=width*9/16;
            menu.Items.Add(width+" x "+h,null,(s,e)=>{
                if(full)Toggle();WindowState=FormWindowState.Normal;ClientSize=new Size(width,h);CenterToScreen();
            });
        }
        foreach(int fps in new[]{0,30,60,90,120}){
            menu.Items.Add(fps==0?"System VSync":"Limit to "+fps+" FPS",null,(s,e)=>
                view.CoreWebView2.ExecuteScriptAsync("localStorage.setItem('sixaro.desktop.fps',window.sixaroRenderLimit="+fps+")"));
        }
        menu.Closed+=(s,e)=>menu.Dispose();menu.Show(this,new Point(20,20));
    }
}
