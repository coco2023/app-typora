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

    static void Move(string source, string target) {
        for (int i = 0; ; i++) {
            try { Directory.Move(source, target); return; }
            catch (IOException) { if (i >= 24) throw; }
            catch (UnauthorizedAccessException) { if (i >= 24) throw; }
            Thread.Sleep(250);
        }
    }

    static Process Start(string args) {
        return Process.Start(new ProcessStartInfo(app, args) { WorkingDirectory = current, UseShellExecute = false });
    }

    static int Main(string[] args) {
        if (!Regex.IsMatch(id, @"^update-[0-9a-f]{32}$") || args.Length != 2 || !File.Exists(app)) return 2;
        bool moved = false, replaced = false;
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
                    if (!parent.WaitForExit(90000)) return 3;
                }
            }
        } catch (Exception error) {
            try { File.WriteAllText(Path.Combine(job, "wait.log"), error.ToString()); } catch { }
            return 4;
        }
        try {
            Extract(args[1]);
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
            try {
                if (next != null && !next.HasExited) {
                    // Only the hidden candidate launched above can be terminated here.
                    next.Kill();
                    next.WaitForExit(10000);
                }
                if (replaced) Move(current, Path.Combine(job,"failed"));
                if (moved) Move(backup, current);
                Start("--update-rolled-back");
            } catch (Exception recovery) {
                File.WriteAllText(Path.Combine(job,"recovery.log"), recovery.ToString());
            }
            File.WriteAllText(Path.Combine(job,"failure.log"), error.ToString());
            return 1;
        }
    }
}
