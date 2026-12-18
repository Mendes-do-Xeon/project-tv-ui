using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ProjectTVUI
{
    static class Program
    {
        [DllImport("shell32.dll", SetLastError = true)]
        static extern void SetCurrentProcessExplicitAppUserModelID([MarshalAs(UnmanagedType.LPWStr)] string AppID);

        [DllImport("user32.dll")]
        static extern bool SetProcessDPIAware();

        [STAThread]
        static void Main()
        {
            SetProcessDPIAware();
            SetCurrentProcessExplicitAppUserModelID("ProjectTVUI.DesktopApp");
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new TvForm());
        }
    }

    public class TvForm : Form
    {
        private readonly string appDir;
        private readonly WebView2 webView;
        private Process serverProc;
        private bool isFullscreen = true;

        public TvForm()
        {
            appDir = AppDomain.CurrentDomain.BaseDirectory;
            Text = "Project TV UI";
            BackColor = Color.FromArgb(14, 14, 17);
            StartPosition = FormStartPosition.Manual;
            KeyPreview = true;

            try
            {
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch { }

            ApplyFullscreen(true);

            webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(14, 14, 17)
            };
            Controls.Add(webView);

            Load += OnFormLoad;
            FormClosing += OnFormClosing;
            KeyDown += OnKeyDown;
        }

        private void ApplyFullscreen(bool fs)
        {
            isFullscreen = fs;
            if (fs)
            {
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Normal;
                Bounds = Screen.FromControl(this).Bounds;
            }
            else
            {
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = new Rectangle(120, 80, 1280, 720);
            }
        }

        private void OnKeyDown(object sender, KeyEventArgs e)
        {
            if (e.KeyCode == Keys.F11)
            {
                ApplyFullscreen(!isFullscreen);
                e.Handled = true;
            }
        }

        private void KillPort3740()
        {
            try
            {
                var p = new Process
                {
                    StartInfo = new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/c for /f \"tokens=5\" %a in ('netstat -aon ^| findstr \":3740 \" ^| findstr \"LISTENING\"') do taskkill /F /PID %a",
                        CreateNoWindow = true,
                        UseShellExecute = false
                    }
                };
                p.Start();
                p.WaitForExit(2000);
            }
            catch { }
        }

        private void StartBackendServer()
        {
            KillPort3740();
            string bundledNode = Path.Combine(appDir, "node.exe");
            string nodeExe = File.Exists(bundledNode) ? bundledNode : "node";
            serverProc = new Process
            {
                StartInfo = new ProcessStartInfo
                {
                    FileName = nodeExe,
                    Arguments = "\"" + Path.Combine(appDir, "server.js") + "\" --embedded",
                    WorkingDirectory = appDir,
                    CreateNoWindow = true,
                    UseShellExecute = false
                }
            };
            serverProc.Start();
        }

        private bool WaitForServer()
        {
            for (int i = 0; i < 40; i++)
            {
                try
                {
                    var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:3740/api/info");
                    req.Timeout = 400;
                    using (var resp = (HttpWebResponse)req.GetResponse())
                    {
                        if (resp.StatusCode == HttpStatusCode.OK) return true;
                    }
                }
                catch { }
                Thread.Sleep(150);
            }
            return false;
        }

        private async void OnFormLoad(object sender, EventArgs e)
        {
            try
            {
                await Task.Run(() =>
                {
                    StartBackendServer();
                    WaitForServer();
                });

                Environment.SetEnvironmentVariable(
                    "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
                    "--remote-debugging-port=9229 --autoplay-policy=no-user-gesture-required"
                );

                string localData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "ProjectTVUI"
                );
                string profileDir = Path.Combine(localData, "tv-profile");
                Directory.CreateDirectory(profileDir);

                var env = await CoreWebView2Environment.CreateAsync(null, profileDir);
                await webView.EnsureCoreWebView2Async(env);

                webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                webView.CoreWebView2.Settings.IsZoomControlEnabled = false;
                webView.CoreWebView2.WindowCloseRequested += (s, args) => Close();
                webView.CoreWebView2.ContainsFullScreenElementChanged += (s, args) =>
                {
                    if (webView.CoreWebView2.ContainsFullScreenElement && !isFullscreen)
                    {
                        ApplyFullscreen(true);
                    }
                };

                webView.CoreWebView2.Navigate("http://127.0.0.1:3740/tv");
            }
            catch (Exception ex)
            {
                MessageBox.Show("Erro ao iniciar Project TV UI:\n" + ex.Message, "Project TV UI", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }

        private void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            try
            {
                if (serverProc != null && !serverProc.HasExited)
                {
                    serverProc.Kill();
                }
            }
            catch { }
        }
    }
}
