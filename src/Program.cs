using System;
using System.Drawing;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Task Planer")]
[assembly: AssemblyCompany("Chandan Digital")]
[assembly: AssemblyProduct("Task Planer")]
[assembly: AssemblyDescription("Task Planer developed by Chandan Digital")]

internal static class Program
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string className, string windowName);
    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr window, int command);

    [STAThread]
    private static void Main()
    {
        bool first;
        using (var instance = new Mutex(true, @"Local\ChandanDigital.TaskPlaner.1", out first))
        {
            if (!first)
            {
                var window = FindWindow(null, "Task Planer");
                if (window != IntPtr.Zero)
                {
                    if (IsIconic(window)) ShowWindow(window, 9);
                    SetForegroundWindow(window);
                }
                return;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new PlannerWindow());
        }
    }
}

internal sealed class PlannerWindow : Form
{
    private const string LocalHost = "task-planer.local";
    private const string LocalPage = "https://" + LocalHost + "/index.html";
    private readonly WebView2 browser;
    private readonly Label message;
    private bool minimized;
    private bool checkingUpdate;

    internal PlannerWindow()
    {
        Text = "Task Planer";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = Color.FromArgb(241, 245, 241);
        StartPosition = FormStartPosition.CenterScreen;
        var screen = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1220, screen.Width), Math.Min(830, screen.Height));
        MinimumSize = new Size(750, 475);
        message = new Label { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter,
            Text = "Opening Task Planer…", ForeColor = Color.FromArgb(24, 42, 32), Font = new Font("Segoe UI", 12f) };
        browser = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor, AllowExternalDrop = false, TabStop = false };
        Controls.Add(browser);
        Controls.Add(message);
        message.BringToFront();
        Load += InitializePlanner;
        Resize += ChangeMemoryTarget;
    }

    private async void InitializePlanner(object sender, EventArgs e)
    {
        try
        {
            browser.CreationProperties = new CoreWebView2CreationProperties
            {
                UserDataFolder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Chandan Digital", "Task Planer Data", "WebView2"),
                AdditionalBrowserArguments = "--no-proxy-server --host-resolver-rules=\"MAP * ~NOTFOUND\" " +
                    "--disable-background-networking --disable-component-update --disable-sync --no-first-run"
            };
            await browser.EnsureCoreWebView2Async();
            if (IsDisposed) return;

            var web = browser.CoreWebView2;
            var environment = web.Environment;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.AreHostObjectsAllowed = false;
            web.Settings.IsGeneralAutofillEnabled = false;
            web.Settings.IsPasswordAutosaveEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.NewWindowRequested += (s, args) => { args.Handled = true; };
            web.NavigationStarting += (s, args) => { args.Cancel = !IsPlannerPage(args.Uri); };
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            web.WebResourceRequested += (s, args) =>
            {
                if (!IsPlannerPage(args.Request.Uri))
                    args.Response = environment.CreateWebResourceResponse(null, 403, "Offline planner", "Content-Type: text/plain");
            };
            web.PermissionRequested += (s, args) => { args.State = CoreWebView2PermissionState.Deny; };
            web.DownloadStarting += (s, args) => { args.Handled = true; args.Cancel = true; };
            web.WebMessageReceived += ReceivePlannerMessage;
            web.NavigationCompleted += async (s, args) =>
            {
                if (!args.IsSuccess)
                    ShowMessage("Task Planer could not open its local files. Repair the app from Windows Settings and try again.");
                else if (!browser.TabStop)
                {
                    // Let the local script signal when it has checked the lock and rendered the correct screen.
                    await Task.Delay(15000);
                    if (!IsDisposed && browser.Visible && !browser.TabStop)
                        ShowMessage("Task Planer could not load its controls. Close the app and reopen it. If it still fails, repair it from Windows Settings.");
                }
            };
            web.ProcessFailed += (s, args) =>
            {
                if (args.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                    args.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                    ShowMessage("The planner window stopped responding. Close Task Planer and open it again.");
            };
            web.SetVirtualHostNameToFolderMapping(LocalHost, Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app"), CoreWebView2HostResourceAccessKind.Deny);
            web.Navigate(LocalPage);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            ShowMessage("Task Planer needs the Microsoft Edge WebView2 Runtime.\r\nInstall Microsoft’s WebView2 Runtime, then reopen Task Planer.");
        }
        catch (Exception)
        {
            if (!IsDisposed) ShowMessage("Task Planer could not start. Close it, then open it again. If it still fails, repair the app from Windows Settings.");
        }
    }

    private static bool IsPlannerPage(string value)
    {
        Uri uri;
        return Uri.TryCreate(value, UriKind.Absolute, out uri) && uri.Scheme == "https" && uri.Host == LocalHost && uri.IsDefaultPort;
    }

    private void ChangeMemoryTarget(object sender, EventArgs e)
    {
        var next = WindowState == FormWindowState.Minimized;
        if (next == minimized || browser == null || browser.CoreWebView2 == null) return;
        minimized = next;
        try
        {
            browser.CoreWebView2.MemoryUsageTargetLevel = next ? CoreWebView2MemoryUsageTargetLevel.Low : CoreWebView2MemoryUsageTargetLevel.Normal;
        }
        catch (NotImplementedException) { }
        catch (InvalidOperationException) { }
    }

    private void ShowMessage(string text)
    {
        browser.Visible = false;
        message.Text = text;
        message.Visible = true;
        message.BringToFront();
    }

    private void ReceivePlannerMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source != LocalPage) return;
        string content;
        try { content = e.TryGetWebMessageAsString(); }
        catch (ArgumentException) { return; }
        if (content == "planner-ready")
        {
            if (!browser.Visible) return;
            message.Hide();
            browser.TabStop = true;
            browser.BringToFront();
            if (ContainsFocus) browser.Focus();
        }
        else if (content == "app-version") Post("version:" + OfflineUpdate.CurrentVersion.ToString(3));
        else if (content == "choose-update" && !checkingUpdate) BeginInvoke(new Action(ChooseUpdate));
        else if (!String.IsNullOrEmpty(content) && content[0] == '{' && Encoding.UTF8.GetByteCount(content) <= 10 * 1024 * 1024)
            SaveBackup(content);
    }

    private void Post(string content)
    {
        if (!IsDisposed && browser.CoreWebView2 != null) browser.CoreWebView2.PostWebMessageAsString(content);
    }

    private async void ChooseUpdate()
    {
        if (checkingUpdate) return;
        checkingUpdate = true;
        string staged = null;
        string folder = null;
        bool started = false;
        try
        {
            using (var picker = new OpenFileDialog { Title = "Choose a Task Planer update", CheckFileExists = true,
                Filter = "Task Planer offline update (*.tpu)|*.tpu", RestoreDirectory = true })
            {
                if (picker.ShowDialog(this) != DialogResult.OK) return;
                Post("update-progress:Checking the update signature and installer…");
                folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Chandan Digital", "Task Planer Data", "Updates", Guid.NewGuid().ToString("N"));
                var source = picker.FileName;
                Version release = null;
                staged = await Task.Run(() => OfflineUpdate.VerifyAndStage(source, folder, OfflineUpdate.CurrentVersion, out release));
                if (IsDisposed) return;
                Post("update-progress:Verified Task Planer " + release.ToString(3) + ".");
                var answer = MessageBox.Show(this, "Install Task Planer " + release.ToString(3) + "? The app will close while Windows installs the update.",
                    "Install verified update", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
                if (answer != DialogResult.Yes) return;
                var executable = Path.Combine(Environment.SystemDirectory, "msiexec.exe");
                using (var installer = Process.Start(new ProcessStartInfo(executable, "/i \"" + staged + "\" /norestart") { UseShellExecute = false }))
                    if (installer == null) throw new InvalidOperationException("Windows Installer could not start.");
                started = true;
                Close();
            }
        }
        catch (InvalidDataException error) { Post("update-error:" + error.Message); }
        catch (Exception)
        { Post("update-error:Task Planer could not verify or open this update file."); }
        finally
        {
            if (!started && folder != null)
            {
                try
                {
                    File.Delete(Path.Combine(folder, "TaskPlaner.msi"));
                    if (Directory.Exists(folder)) Directory.Delete(folder);
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
            checkingUpdate = false;
        }
    }

    private void SaveBackup(string backup)
    {
        BeginInvoke(new Action(() =>
        {
            try
            {
                using (var picker = new SaveFileDialog { Title = "Save Task Planer backup", AddExtension = true,
                    DefaultExt = "json", FileName = "Task-Planer-Backup-" + TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, "India Standard Time").ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) + ".json",
                    Filter = "Task Planer backup (*.json)|*.json", OverwritePrompt = true, RestoreDirectory = true })
                {
                    if (picker.ShowDialog(this) != DialogResult.OK) return;
                    var temporary = Path.Combine(Path.GetDirectoryName(picker.FileName), Guid.NewGuid().ToString("N") + ".tmp");
                    try
                    {
                        File.WriteAllText(temporary, backup, new UTF8Encoding(false));
                        if (File.Exists(picker.FileName)) File.Replace(temporary, picker.FileName, null);
                        else File.Move(temporary, picker.FileName);
                    }
                    finally { if (File.Exists(temporary)) File.Delete(temporary); }
                    Post("backup-saved");
                }
            }
            catch (IOException) { Post("backup-failed"); }
            catch (UnauthorizedAccessException) { Post("backup-failed"); }
        }));
    }
}
