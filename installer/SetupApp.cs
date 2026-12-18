using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

namespace PorganSetup
{
    public static class Program
    {
        private static readonly string[] DawExtensions = new string[]
        {
            ".npr", ".cpr", ".dawproject", ".als", ".rpp", ".flp", ".tracktionedit", ".ardour"
        };

        [STAThread]
        public static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string testInstallDir = null;
            string testUninstallDir = null;
            bool doUninstall = false;
            bool silent = false;

            string selfExe = Assembly.GetExecutingAssembly().Location;
            if (string.Equals(Path.GetFileName(selfExe), "Uninstall.exe", StringComparison.OrdinalIgnoreCase))
            {
                doUninstall = true;
            }

            foreach (string raw in args)
            {
                if (raw.StartsWith("--test-install=", StringComparison.OrdinalIgnoreCase))
                {
                    testInstallDir = raw.Substring("--test-install=".Length).Trim('"');
                }
                else if (raw.StartsWith("--test-uninstall=", StringComparison.OrdinalIgnoreCase))
                {
                    testUninstallDir = raw.Substring("--test-uninstall=".Length).Trim('"');
                }
                else if (string.Equals(raw, "--uninstall", StringComparison.OrdinalIgnoreCase))
                {
                    doUninstall = true;
                }
                else if (string.Equals(raw, "--silent", StringComparison.OrdinalIgnoreCase))
                {
                    silent = true;
                }
            }

            if (!string.IsNullOrEmpty(testInstallDir))
            {
                return RunTestInstall(testInstallDir);
            }
            if (!string.IsNullOrEmpty(testUninstallDir))
            {
                return RunTestUninstall(testUninstallDir);
            }
            if (doUninstall)
            {
                return RunUninstall(Path.GetDirectoryName(selfExe), silent);
            }

            Application.Run(new SetupForm());
            return 0;
        }

        private static int RunTestInstall(string targetDir)
        {
            ExtractPayload(targetDir);
            string exePath = Path.Combine(targetDir, "Porgan.exe");
            string icoPath = Path.Combine(targetDir, "app.ico");
            string uninstPath = Path.Combine(targetDir, "Uninstall.exe");
            File.Copy(Assembly.GetExecutingAssembly().Location, uninstPath, true);

            string testLinks = Path.Combine(targetDir, "test_links");
            Directory.CreateDirectory(testLinks);
            CreateShortcut(
                Path.Combine(testLinks, "Porgan.lnk"),
                exePath,
                targetDir,
                icoPath,
                "Porgan"
            );
            return 0;
        }

        private static int RunTestUninstall(string targetDir)
        {
            if (Directory.Exists(targetDir))
            {
                Directory.Delete(targetDir, true);
            }
            return 0;
        }

        public static void ExtractPayload(string targetDir)
        {
            string fullTargetDir = Path.GetFullPath(targetDir);
            if (!fullTargetDir.EndsWith(Path.DirectorySeparatorChar.ToString(), StringComparison.Ordinal))
            {
                fullTargetDir += Path.DirectorySeparatorChar;
            }
            Directory.CreateDirectory(fullTargetDir);
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream stream = asm.GetManifestResourceStream("payload.zip"))
            {
                if (stream == null)
                {
                    throw new InvalidOperationException("Khong tim thay payload.zip ben trong bo cai.");
                }
                using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        string destPath = Path.GetFullPath(Path.Combine(fullTargetDir, entry.FullName));
                        if (!destPath.StartsWith(fullTargetDir, StringComparison.OrdinalIgnoreCase))
                        {
                            throw new InvalidOperationException("Duong dan khong hop le trong goi cai dat: " + entry.FullName);
                        }
                        string destDir = Path.GetDirectoryName(destPath);
                        if (!string.IsNullOrEmpty(destDir))
                        {
                            Directory.CreateDirectory(destDir);
                        }
                        if (!string.IsNullOrEmpty(entry.Name))
                        {
                            entry.ExtractToFile(destPath, true);
                        }
                    }
                }
            }
        }

        public static void CreateShortcut(string lnkPath, string targetPath, string workDir, string iconPath, string desc)
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            object shell = Activator.CreateInstance(shellType);
            object shortcut = shellType.InvokeMember(
                "CreateShortcut",
                BindingFlags.InvokeMethod,
                null,
                shell,
                new object[] { lnkPath }
            );
            Type scType = shortcut.GetType();
            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workDir });
            scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { iconPath + ",0" });
            scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { desc });
            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
        }

        public static void PerformFullInstall(
            string installDir,
            bool createDesktop,
            bool createStartMenu,
            bool registerContextMenu,
            Action<int, string> onProgress)
        {
            onProgress(15, "Dang giai nen Porgan.exe...");
            ExtractPayload(installDir);

            string exePath = Path.Combine(installDir, "Porgan.exe");
            string icoPath = Path.Combine(installDir, "app.ico");
            string uninstPath = Path.Combine(installDir, "Uninstall.exe");

            onProgress(40, "Dang tao trinh go cai dat...");
            File.Copy(Assembly.GetExecutingAssembly().Location, uninstPath, true);

            if (createDesktop)
            {
                onProgress(55, "Dang tao shortcut tren Desktop...");
                string desktopDir = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                CreateShortcut(
                    Path.Combine(desktopDir, "Porgan.lnk"),
                    exePath,
                    installDir,
                    icoPath,
                    "Sap xep Folder, Bus Routing & to mau project DAW"
                );
            }

            if (createStartMenu)
            {
                onProgress(70, "Dang tao shortcut trong Start Menu...");
                string smRoot = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                    "Porgan"
                );
                Directory.CreateDirectory(smRoot);
                CreateShortcut(
                    Path.Combine(smRoot, "Porgan.lnk"),
                    exePath,
                    installDir,
                    icoPath,
                    "Sap xep Folder, Bus Routing & to mau project DAW"
                );
                CreateShortcut(
                    Path.Combine(smRoot, "Go cai dat Porgan.lnk"),
                    uninstPath,
                    installDir,
                    icoPath,
                    "Go cai dat Porgan"
                );
            }

            if (registerContextMenu)
            {
                onProgress(85, "Dang them menu chuot phai trong Windows Explorer...");
                foreach (string ext in DawExtensions)
                {
                    string baseKey = string.Format(@"Software\Classes\SystemFileAssociations\{0}\shell\Porgan", ext);
                    using (RegistryKey k = Registry.CurrentUser.CreateSubKey(baseKey))
                    {
                        if (k != null)
                        {
                            k.SetValue("MUIVerb", "Sap xep Bus (Porgan)");
                            k.SetValue("Icon", exePath);
                        }
                    }
                    using (RegistryKey cmd = Registry.CurrentUser.CreateSubKey(baseKey + @"\command"))
                    {
                        if (cmd != null)
                        {
                            cmd.SetValue("", string.Format("\"{0}\" \"%1\"", exePath));
                        }
                    }
                }
            }

            onProgress(95, "Dang dang ky voi Windows Programs & Features...");
            long totalBytes = new FileInfo(exePath).Length + new FileInfo(uninstPath).Length;
            int sizeKb = (int)Math.Max(1, totalBytes / 1024);
            using (RegistryKey uk = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Porgan"))
            {
                if (uk != null)
                {
                    uk.SetValue("DisplayName", "Porgan");
                    uk.SetValue("DisplayVersion", "1.0.0");
                    uk.SetValue("Publisher", "Porgan");
                    uk.SetValue("DisplayIcon", exePath);
                    uk.SetValue("InstallLocation", installDir);
                    uk.SetValue("UninstallString", string.Format("\"{0}\" --uninstall", uninstPath));
                    uk.SetValue("NoModify", 1, RegistryValueKind.DWord);
                    uk.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                    uk.SetValue("EstimatedSize", sizeKb, RegistryValueKind.DWord);
                }
            }

            onProgress(100, "Cai dat hoan tat!");
        }

        private static int RunUninstall(string installDir, bool silent)
        {
            if (!silent)
            {
                DialogResult ans = MessageBox.Show(
                    "Ban co chac chan muon go cai dat Porgan?",
                    "Go cai dat Porgan",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question
                );
                if (ans != DialogResult.Yes)
                {
                    return 0;
                }
            }

            try
            {
                string desktopLnk = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                    "Porgan.lnk"
                );
                if (File.Exists(desktopLnk)) File.Delete(desktopLnk);

                string smRoot = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                    "Porgan"
                );
                if (Directory.Exists(smRoot)) Directory.Delete(smRoot, true);

                foreach (string ext in DawExtensions)
                {
                    string baseKey = string.Format(@"Software\Classes\SystemFileAssociations\{0}\shell", ext);
                    using (RegistryKey k = Registry.CurrentUser.OpenSubKey(baseKey, true))
                    {
                        if (k != null)
                        {
                            k.DeleteSubKeyTree("Porgan", false);
                        }
                    }
                }

                using (RegistryKey uk = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall", true))
                {
                    if (uk != null)
                    {
                        uk.DeleteSubKeyTree("Porgan", false);
                    }
                }

                string exePath = Path.Combine(installDir, "Porgan.exe");
                string icoPath = Path.Combine(installDir, "app.ico");
                if (File.Exists(exePath)) File.Delete(exePath);
                if (File.Exists(icoPath)) File.Delete(icoPath);

                // Schedule self-removal of installDir after this process exits
                ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", string.Format("/C ping 127.0.0.1 -n 2 > nul & rmdir /S /Q \"{0}\"", installDir));
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process.Start(psi);

                if (!silent)
                {
                    MessageBox.Show("Da go cai dat Porgan thanh cong.", "Go cai dat", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
                return 0;
            }
            catch (Exception ex)
            {
                if (!silent)
                {
                    MessageBox.Show("Loi khi go cai dat: " + ex.Message, "Loi", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                return 1;
            }
        }
    }

    public class SetupForm : Form
    {
        private TextBox txtDir;
        private CheckBox chkDesktop;
        private CheckBox chkStartMenu;
        private CheckBox chkContextMenu;
        private CheckBox chkLaunch;
        private ProgressBar progressBar;
        private Label lblStatus;
        private Button btnInstall;
        private Button btnBrowse;
        private Button btnClose;

        public SetupForm()
        {
            Text = "Cai dat Porgan v1.0";
            Size = new Size(560, 410);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(22, 25, 34);
            ForeColor = Color.FromArgb(243, 244, 246);
            Font = new Font("Segoe UI", 9.5F);

            try
            {
                Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
            }
            catch { }

            BuildControls();
        }

        private void BuildControls()
        {
            Label lblTitle = new Label();
            lblTitle.Text = "Porgan — TRINH CAI DAT";
            lblTitle.Font = new Font("Segoe UI", 13F, FontStyle.Bold);
            lblTitle.Location = new Point(22, 18);
            lblTitle.AutoSize = true;
            Controls.Add(lblTitle);

            Label lblSub = new Label();
            lblSub.Text = "Tu dong gom Folder, Bus Routing & to màu cho Nuendo, Cubase, Studio One, Ableton, REAPER, FL...";
            lblSub.ForeColor = Color.FromArgb(156, 163, 175);
            lblSub.Font = new Font("Segoe UI", 8.5F);
            lblSub.Location = new Point(22, 46);
            lblSub.AutoSize = true;
            Controls.Add(lblSub);

            Label lblDir = new Label();
            lblDir.Text = "Thu muc cai dat:";
            lblDir.Location = new Point(22, 80);
            lblDir.AutoSize = true;
            Controls.Add(lblDir);

            string defaultDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs",
                "Porgan"
            );
            txtDir = new TextBox();
            txtDir.Text = defaultDir;
            txtDir.Location = new Point(22, 104);
            txtDir.Size = new Size(410, 25);
            txtDir.BackColor = Color.FromArgb(31, 36, 48);
            txtDir.ForeColor = Color.White;
            txtDir.BorderStyle = BorderStyle.FixedSingle;
            Controls.Add(txtDir);

            btnBrowse = new Button();
            btnBrowse.Text = "Chon...";
            btnBrowse.Location = new Point(440, 103);
            btnBrowse.Size = new Size(86, 27);
            btnBrowse.FlatStyle = FlatStyle.Flat;
            btnBrowse.BackColor = Color.FromArgb(45, 51, 67);
            btnBrowse.ForeColor = Color.White;
            btnBrowse.Click += OnBrowse;
            Controls.Add(btnBrowse);

            chkDesktop = MakeCheck("Tao shortcut tren Desktop", 145, true);
            chkStartMenu = MakeCheck("Tao shortcut trong Start Menu", 173, true);
            chkContextMenu = MakeCheck("Them menu chuot phai \"Sap xep Bus\" cho file DAW", 201, true);
            chkLaunch = MakeCheck("Mo Porgan ngay sau khi cai dat", 229, true);

            progressBar = new ProgressBar();
            progressBar.Location = new Point(22, 268);
            progressBar.Size = new Size(504, 20);
            progressBar.Minimum = 0;
            progressBar.Maximum = 100;
            Controls.Add(progressBar);

            lblStatus = new Label();
            lblStatus.Text = "San sang cai dat.";
            lblStatus.ForeColor = Color.FromArgb(156, 163, 175);
            lblStatus.Location = new Point(22, 294);
            lblStatus.Size = new Size(504, 20);
            Controls.Add(lblStatus);

            btnInstall = new Button();
            btnInstall.Text = "Cai dat";
            btnInstall.Location = new Point(322, 326);
            btnInstall.Size = new Size(100, 32);
            btnInstall.FlatStyle = FlatStyle.Flat;
            btnInstall.BackColor = Color.FromArgb(59, 130, 246);
            btnInstall.ForeColor = Color.White;
            btnInstall.Font = new Font("Segoe UI", 9.5F, FontStyle.Bold);
            btnInstall.Click += OnInstall;
            Controls.Add(btnInstall);

            btnClose = new Button();
            btnClose.Text = "Dong";
            btnClose.Location = new Point(430, 326);
            btnClose.Size = new Size(96, 32);
            btnClose.FlatStyle = FlatStyle.Flat;
            btnClose.BackColor = Color.FromArgb(45, 51, 67);
            btnClose.ForeColor = Color.White;
            btnClose.Click += delegate { Close(); };
            Controls.Add(btnClose);
        }

        private CheckBox MakeCheck(string text, int y, bool checkedByDefault)
        {
            CheckBox cb = new CheckBox();
            cb.Text = text;
            cb.Checked = checkedByDefault;
            cb.Location = new Point(22, y);
            cb.AutoSize = true;
            cb.BackColor = BackColor;
            cb.ForeColor = ForeColor;
            Controls.Add(cb);
            return cb;
        }

        private void OnBrowse(object sender, EventArgs e)
        {
            using (FolderBrowserDialog dlg = new FolderBrowserDialog())
            {
                dlg.SelectedPath = txtDir.Text;
                if (dlg.ShowDialog() == DialogResult.OK)
                {
                    txtDir.Text = dlg.SelectedPath;
                }
            }
        }

        private void OnInstall(object sender, EventArgs e)
        {
            string dir = txtDir.Text.Trim();
            if (string.IsNullOrEmpty(dir))
            {
                MessageBox.Show("Vui long chon thu muc cai dat.", "Thieu thong tin", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            btnInstall.Enabled = false;
            btnBrowse.Enabled = false;
            try
            {
                Program.PerformFullInstall(
                    dir,
                    chkDesktop.Checked,
                    chkStartMenu.Checked,
                    chkContextMenu.Checked,
                    delegate(int pct, string msg)
                    {
                        progressBar.Value = pct;
                        lblStatus.Text = msg;
                        Application.DoEvents();
                    }
                );

                if (chkLaunch.Checked)
                {
                    string exePath = Path.Combine(dir, "Porgan.exe");
                    if (File.Exists(exePath))
                    {
                        Process.Start(exePath);
                    }
                }
                MessageBox.Show("Da cai dat Porgan thanh cong!", "Hoan tat", MessageBoxButtons.OK, MessageBoxIcon.Information);
                Close();
            }
            catch (Exception ex)
            {
                lblStatus.Text = "Loi: " + ex.Message;
                MessageBox.Show("Loi trong qua trinh cai dat:\n" + ex.Message, "Loi", MessageBoxButtons.OK, MessageBoxIcon.Error);
                btnInstall.Enabled = true;
                btnBrowse.Enabled = true;
            }
        }
    }
}
