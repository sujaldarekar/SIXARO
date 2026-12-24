using System;
using System.IO;
using System.IO.Compression;
using System.Windows.Forms;
using System.Diagnostics;
using System.Reflection;
using System.Linq;
using Microsoft.Win32;
using System.Drawing;
class Setup {
    [System.Runtime.InteropServices.DllImport("kernel32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
    static extern uint GetLongPathName(string path,System.Text.StringBuilder result,uint size);
    static string Canonical(string path){
        var buffer=new System.Text.StringBuilder(32768);
        uint n=GetLongPathName(Path.GetFullPath(path),buffer,32768);
        if(n==0||n>=32768)throw new IOException("Cannot verify installation path.");
        return buffer.ToString();
    }
    const string key=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SIXARO";
    static string app=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","SIXARO");
    static string[] links=new[]{Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.Programs}
        .Select(x=>Path.Combine(Environment.GetFolderPath(x),"SIXARO.lnk")).ToArray();
    static string exe {get{return Path.Combine(app,"SIXARO.exe");}}
    static string un {get{return Path.Combine(app,"Uninstall.exe");}}
    static bool test;
    static string quote(string s){return "\""+s+"\"";}
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        try{
            test=args.Contains("--test");
            if(test){
                string qaInstall=Environment.GetEnvironmentVariable("SIXARO_QA_INSTALL_DIR");
                app=String.IsNullOrWhiteSpace(qaInstall)
                    ?Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Temp","SIXARO QA \u00e9 090")
                    :Path.GetFullPath(qaInstall);
                links=new[]{app+".lnk"};
            }
#if REMOVE
            if(!test){
                using(var k=Registry.CurrentUser.OpenSubKey(key)){
                    if(k==null)return 1;
                    app=(string)k.GetValue("InstallLocation");
                }
            }
            if(!args.Contains("--finish")){
                if(!String.Equals(Canonical(un),Canonical(Application.ExecutablePath),StringComparison.OrdinalIgnoreCase))return 2;
                if(!test && MessageBox.Show("Remove SIXARO? Your saves will be kept.","SIXARO",MessageBoxButtons.YesNo)!=DialogResult.Yes)return 0;
                string temp=Path.Combine(Path.GetTempPath(),"SIXARO-"+Guid.NewGuid()+".exe");
                File.Copy(un,temp);
                Process.Start(new ProcessStartInfo(temp,"--finish "+Process.GetCurrentProcess().Id+(test?" --test":"")){WorkingDirectory=Path.GetTempPath()});
                return 0;
            }
            try{Process.GetProcessById(Int32.Parse(args[1])).WaitForExit(5000);}catch(ArgumentException){}
            if(!Directory.Exists(app)||!File.Exists(un)||!File.Exists(exe))return 2;
            if(Process.GetProcessesByName("SIXARO").Length>0)throw new IOException("Close SIXARO first.");
            using(var list=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("files"))){
                var files=list.ReadToEnd().Split(new[]{'\n'},StringSplitOptions.RemoveEmptyEntries);
                var dirs=new System.Collections.Generic.HashSet<string>();
                foreach(string f in files){
                    for(var d=new FileInfo(Path.Combine(app,f)).Directory;d!=null;d=d.Parent){
                        if(d.Exists&&(d.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException("Linked installation folder. Removal stopped.");
                        if(d.FullName==app)break;
                        dirs.Add(d.FullName);
                    }
                }
                foreach(string f in files)File.Delete(Path.Combine(app,f));
                File.Delete(un);
                foreach(var dir in dirs.OrderByDescending(x=>x.Length))if(Directory.Exists(dir)&&!Directory.EnumerateFileSystemEntries(dir).Any())Directory.Delete(dir);
            }
            foreach(var link in links)if(File.Exists(link)){
                dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                if(String.Equals((string)shell.CreateShortcut(link).TargetPath,exe,StringComparison.OrdinalIgnoreCase))File.Delete(link);
            }
            if(!test)Registry.CurrentUser.DeleteSubKey(key,false);
            if(!Directory.EnumerateFileSystemEntries(app).Any())Directory.Delete(app);
            if(!test)MessageBox.Show("SIXARO removed. Your profile is preserved.");
#else
            if(!test){
                using(var k=Registry.CurrentUser.OpenSubKey(key))if(k!=null)throw new IOException("Uninstall your existing copy first. Saves are preserved.");
                var form=new Form{Text="SIXARO Setup",Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath),
                    StartPosition=FormStartPosition.CenterScreen,ClientSize=new Size(560,235),BackColor=Color.FromArgb(5,9,20),
                    ForeColor=Color.White,Font=new Font("Segoe UI",10),MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog};
                var path=new TextBox{Text=app,Left=24,Top=114,Width=410,ReadOnly=true};
                var browse=new Button{Text="Browse",Left=442,Top=111,Width=90,Height=29};
                browse.Click+=(s,e)=>{using(var dlg=new FolderBrowserDialog()){if(dlg.ShowDialog()==DialogResult.OK)path.Text=Path.Combine(dlg.SelectedPath,"SIXARO");}};
                var install=new Button{Text="Install",Left=365,Top=166,Width=165,Height=42,BackColor=Color.FromArgb(37,99,235)};
                install.Click+=(s,e)=>{app=path.Text;form.DialogResult=DialogResult.OK;};
                form.Controls.AddRange(new Control[]{new Label{Text="SIXARO     /     "+Release.Version,Left=22,Top=20,AutoSize=true,ForeColor=Color.Cyan,Font=new Font("Segoe UI",21,FontStyle.Bold)},
                    new Label{Text="Install for this user with Desktop and Start Menu shortcuts",AutoSize=true,Left=24,Top=76},path,browse,install});
                if(form.ShowDialog()!=DialogResult.OK)return 0;
            }
            if(Directory.Exists(app)||links.Any(File.Exists))throw new IOException("Destination or shortcut exists. Choose an unused location and preserve existing shortcuts.");
            Directory.CreateDirectory(app);
            using(var z=new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("payload")))z.ExtractToDirectory(app);
            if(test)File.WriteAllText(Path.Combine(app,"SIXARO-QA-TEST"),"isolated profile");
            foreach(string link in links){
                dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                dynamic l=shell.CreateShortcut(link);l.TargetPath=exe;l.WorkingDirectory=app;l.IconLocation=exe+",0";l.Save();
            }
            if(!test){
                using(var k=Registry.CurrentUser.CreateSubKey(key)){
                    k.SetValue("DisplayName","SIXARO");k.SetValue("DisplayVersion",Release.Version);
                    k.SetValue("DisplayIcon",exe);k.SetValue("InstallLocation",app);k.SetValue("UninstallString",quote(un));
                }
                MessageBox.Show("SIXARO installed. Launch from the Desktop or Start Menu.");
            }
#endif
            return 0;
        }catch(Exception e){if(!test)MessageBox.Show(e.Message,"SIXARO Setup");return 1;}
    }
}
