using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;
using System.Threading;

// Compiled with the Windows .NET Framework compiler. Never takes a target directory from IPC.
internal static class AppUpdater {
    static readonly string job = CanonicalPath(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\'));
    static readonly string root = Path.GetDirectoryName(job);
    static readonly string current = Path.Combine(root, "current");
    static readonly string id = Path.GetFileName(job);
    static readonly string backup = Path.Combine(root, "backup-" + id);
    static readonly string stage = Path.Combine(job, "staged");
    static readonly string app = Path.Combine(current, "AppTypora.exe");
    const string modulus = "__MODULUS__";
    const string installed = "__VERSION__";

    static void Require(bool ok, string reason) {
        if (!ok) throw new InvalidDataException("Invalid update: " + reason);
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern uint GetLongPathName(string shortPath, StringBuilder longPath, uint bufferLength);

    static string CanonicalPath(string path) {
        string full = Path.GetFullPath(path);
        try {
            var buffer = new StringBuilder(1024);
            uint length = GetLongPathName(full, buffer, (uint)buffer.Capacity);
            if (length > 0 && length < buffer.Capacity) return buffer.ToString();
        } catch { }
        return full;
    }

    static bool IsCurrentAppProcess(Process process) {
        try {
            return String.Equals(CanonicalPath(process.MainModule.FileName), CanonicalPath(app),
                StringComparison.OrdinalIgnoreCase);
        } catch {
            // MainModule can be unreadable in restricted sessions; the process
            // name is still a safe fallback for the signed update handoff.
            return String.Equals(process.ProcessName, Path.GetFileNameWithoutExtension(app),
                StringComparison.OrdinalIgnoreCase);
        }
    }

    static void Extract(string version) {
        Require(Regex.IsMatch(version, @"^\d{1,9}\.\d{1,9}\.\d{1,9}$") &&
            new Version(version) > new Version(installed), "invalid target version");
        using (var stream = File.Open(Path.Combine(job, "package.zip"), FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var rsa = new RSACryptoServiceProvider(new CspParameters(24)))
        using (var sha = SHA256.Create()) {
            rsa.PersistKeyInCsp = false;
            rsa.ImportParameters(new RSAParameters { Modulus = Convert.FromBase64String(modulus), Exponent = new byte[]{1,0,1} });
            var digest = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
            var payload = "AppTypora-win-x64\n" + version + "\n" + stream.Length + "\n" + digest;
            Require(rsa.VerifyData(Encoding.UTF8.GetBytes(payload), "SHA256", File.ReadAllBytes(Path.Combine(job, "signature"))),
                "signature verification failed");
            stream.Position = 0;
            const string prefix = "AppTypora-win32-x64/current/";
            Require(!Directory.Exists(stage), "staging directory already exists");
            Directory.CreateDirectory(stage);
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read)) {
                long remain = 3L * 1024 * 1024 * 1024;
                foreach (var item in zip.Entries) {
                    var name = item.FullName.Replace('\\','/');
                    if (name == "AppTypora-win32-x64/" || name == prefix) continue;
                    Require(name.StartsWith(prefix, StringComparison.Ordinal) && !name.Contains(":"), "unexpected archive entry: " + name);
                    var dest = CanonicalPath(Path.Combine(stage, name.Substring(prefix.Length)));
                    Require(dest.StartsWith(stage + "\\", StringComparison.OrdinalIgnoreCase), "archive path escapes staging directory: " + name);
                    if (name.EndsWith("/")) continue;
                    remain -= item.Length;
                    Require(remain >= 0, "archive is too large");
                    Directory.CreateDirectory(Path.GetDirectoryName(dest));
                    item.ExtractToFile(dest, false);
                }
            }
        }
        Require(File.Exists(Path.Combine(stage, "AppTypora.exe")) && File.Exists(Path.Combine(stage, "AppUpdater.exe")),
            "archive is missing AppTypora.exe or AppUpdater.exe");
    }

    static void Log(string message) {
        try { File.AppendAllText(Path.Combine(job,"update.log"), DateTime.Now.ToString("O") + " " + message + Environment.NewLine); }
        catch { } // Diagnostics must never prevent recovery.
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int MessageBox(IntPtr owner, string text, string title, uint flags);

    static void Alert(string text) {
        MessageBox(IntPtr.Zero, text + "\n\n日志目录：" + job, "App Typora 更新失败", 0x10);
    }

    // Restart Manager reports file owners without requesting that they shut down.
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct Owner {
        public int pid;
        public System.Runtime.InteropServices.ComTypes.FILETIME start;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst=256)] public string name;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst=64)] public string service;
        public uint type, status, session;
        public int restartable;
    }
    [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)]
    static extern int RmStartSession(out uint handle, uint flags, StringBuilder key);
    [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)]
    static extern int RmRegisterResources(uint handle, uint count, string[] files, uint apps, IntPtr processes, uint services, IntPtr names);
    [DllImport("rstrtmgr.dll")]
    static extern int RmGetList(uint handle, out uint needed, ref uint count, [In,Out] Owner[] owners, ref uint reasons);
    [DllImport("rstrtmgr.dll")]
    static extern int RmEndSession(uint handle);

    static void FindLocks(string source) {
        try {
            var files = new System.Collections.Generic.List<string>();
            var dirs = new System.Collections.Generic.Stack<string>();
            dirs.Push(source);
            while (dirs.Count > 0) {
                string dir = dirs.Pop();
                foreach (string sub in Directory.GetDirectories(dir))
                    if ((File.GetAttributes(sub) & FileAttributes.ReparsePoint) == 0) dirs.Push(sub);
                foreach (string file in Directory.GetFiles(dir)) {
                    try { using (File.Open(file, FileMode.Open, FileAccess.Read, FileShare.None)) {} }
                    catch (IOException) { files.Add(file); }
                    catch (UnauthorizedAccessException) { files.Add(file); }
                }
            }
            if (files.Count == 0) { Log("No conflicting file handle identified; check directory handles and permissions."); return; }
            uint handle;
            int result = RmStartSession(out handle, 0, new StringBuilder(33));
            if (result != 0) { Log("RmStartSession error=" + result); return; }
            try {
                result = RmRegisterResources(handle, (uint)files.Count, files.ToArray(), 0, IntPtr.Zero, 0, IntPtr.Zero);
                if (result != 0) { Log("RmRegisterResources error=" + result); return; }
                uint count = 16, needed, reasons = 0;
                Owner[] owners = new Owner[count];
                result = RmGetList(handle, out needed, ref count, owners, ref reasons);
                if (result == 234) {
                    count = needed;
                    owners = new Owner[count];
                    result = RmGetList(handle, out needed, ref count, owners, ref reasons);
                }
                Log("Restart Manager result=" + result + " files=" + String.Join(", ", files.ToArray()));
                if (result == 0) for (int i=0; i<count; i++)
                    Log("File owner PID=" + owners[i].pid + " name=" + owners[i].name);
            } finally { RmEndSession(handle); }
        } catch (Exception e) { Log("Lock diagnostics: " + e.Message); }
    }

    static void Move(string source, string target) {
        string paths = "source=" + source + " target=" + target;
        Log("Moving " + paths);
        var timer = Stopwatch.StartNew();
        int attempt = 0;
        string previous = "";
        while (true) {
            if (source == current) {
                var active = new StringBuilder();
                foreach (Process process in Process.GetProcessesByName("AppTypora")) {
                    using (process) {
                        try {
                            if (String.Equals(CanonicalPath(process.MainModule.FileName), CanonicalPath(app), StringComparison.OrdinalIgnoreCase))
                                active.Append(" AppTypora PID=" + process.Id);
                        } catch { /* Exited or inaccessible. Directory.Move remains authoritative. */ }
                    }
                }
                if (active.Length > 0) {
                    if (previous != active.ToString()) Log("Waiting for" + active);
                    previous = active.ToString();
                    if (timer.ElapsedMilliseconds >= 30000) throw new TimeoutException("App still running:" + active + " " + paths);
                    Thread.Sleep(500);
                    continue;
                }
            }
            try { Directory.Move(source, target); Log("Moved " + paths); return; }
            catch (Exception e) {
                int code = e.HResult & 0xffff;
                if (!(e is IOException || e is UnauthorizedAccessException) ||
                    (code != 5 && code != 32 && code != 33)) throw;
                Log("Move blocked code=" + code + " attempt=" + (++attempt) + " " + paths);
                if (timer.ElapsedMilliseconds >= 30000) throw new IOException("Move timed out: " + paths, e);
                if (attempt == 1) FindLocks(source);
            }
            Thread.Sleep(500);
        }
    }

    static Process Start(string args) {
        return Process.Start(new ProcessStartInfo(app, args) { WorkingDirectory = current, UseShellExecute = false });
    }

    static int Main(string[] args) {
        if (!Regex.IsMatch(id, @"^update-[0-9a-f]{32}$") || args.Length != 2 || !File.Exists(app)) return 2;
        bool extracted = false, moved = false, replaced = false;
        Process next = null;
        try {
            Process parent = null;
            try {
                parent = Process.GetProcessById(int.Parse(args[0]));
            } catch (ArgumentException) {
                // The app exited before the helper reached this point. There is
                // no process left to wait for, so the update can continue.
            }
            if (parent != null) {
                using (parent) {
                    Require(IsCurrentAppProcess(parent), "unexpected parent process");
                    File.WriteAllText(Path.Combine(job, "waiting"), "ok");
                    if (!parent.WaitForExit(90000)) {
                        Log("Parent AppTypora PID=" + parent.Id + " source=" + current + " target=" + backup);
                        Alert("原应用未能退出，更新已取消。请保存文档并退出所有窗口后重试。");
                        return 3;
                    }
                }
            }
        } catch (Exception error) {
            try { File.WriteAllText(Path.Combine(job, "wait.log"), error.ToString()); } catch { }
            return 4;
        }
        try {
            Extract(args[1]);
            extracted = true;
            Move(current, backup);
            moved = true;
            Move(stage, current);
            replaced = true;
            next = Start("--update-health=" + id + " --expected-version=" + args[1]);
            for (int i = 0; i < 450; i++) {
                if (next.WaitForExit(100)) throw new Exception("Startup failed");
                if (File.Exists(Path.Combine(job, "ready"))) {
                    try { File.Delete(Path.Combine(job, "package.zip")); } catch {}
                    return 0;
                }
            }
            throw new TimeoutException("Startup timeout");
        } catch (Exception error) {
            Log(error.ToString());
            try { File.WriteAllText(Path.Combine(job,"failure.log"), error.ToString()); } catch {}
            bool busy = extracted && !replaced &&
                (error is TimeoutException || error is IOException || error is UnauthorizedAccessException);
            try {
                if (next != null && !next.HasExited) {
                    // Only the hidden candidate launched above can be terminated here.
                    next.Kill();
                    next.WaitForExit(10000);
                }
                if (replaced) Move(current, Path.Combine(job,"failed"));
                if (moved) Move(backup, current);
                Start("--update-rolled-back --update-job=" + id + (busy ? " --update-busy" : ""));
            } catch (Exception recovery) {
                try { File.WriteAllText(Path.Combine(job,"recovery.log"), recovery.ToString()); } catch {}
                Alert("无法自动恢复或启动原版本。请保留安装目录和备份，查看恢复日志。");
            }
            return 1;
        }
    }
}
