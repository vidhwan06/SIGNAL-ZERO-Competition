using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace SignalZeroStandalone
{
    internal static class Program
    {
        private const string MutexName = @"Local\SignalZeroStandaloneLauncher";
        private const string StopEventName = @"Local\SignalZeroStandaloneStop";
        private const int InferencePort = 8765;
        private const string ExpectedModelXmlSha256 = "da9dc10ad21c8c66ef4c77ead94eb242407d67c2621ea2e12baf1e64387cde64";
        private const string ExpectedModelBinSha256 = "e536d78dd3312270abfd939b35d0628c8ce34ee694febb55b62fc550c1ddf1e0";

        private static string _root = "";
        private static string _sessionPath = "";
        private static string _logPath = "";
        private static EventWaitHandle _stopEvent;
        private static Mutex _launcherMutex;
        private static Process _inference;
        private static StaticServer _server;
        private static string _gameUrl = "";
        private static readonly object LogLock = new object();
        private static bool _cleanedUp;

        private static int Main(string[] args)
        {
            _root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
            _sessionPath = Path.Combine(Path.Combine(_root, "runtime"), "session.ini");
            _logPath = Path.Combine(Path.Combine(_root, "logs"), "inference.log");
            bool noBrowser = false;
            bool stopRequested = false;

            foreach (string arg in args)
            {
                if (string.Equals(arg, "--stop", StringComparison.OrdinalIgnoreCase)) stopRequested = true;
                else if (string.Equals(arg, "--no-browser", StringComparison.OrdinalIgnoreCase)) noBrowser = true;
                else if (string.Equals(arg, "--help", StringComparison.OrdinalIgnoreCase) || string.Equals(arg, "-h", StringComparison.OrdinalIgnoreCase))
                {
                    PrintHelp();
                    return 0;
                }
            }

            if (stopRequested)
            {
                return StopExistingSession();
            }

            try
            {
                if (!Directory.Exists(Path.Combine(_root, "runtime"))) Directory.CreateDirectory(Path.Combine(_root, "runtime"));
                if (!Directory.Exists(Path.Combine(_root, "logs"))) Directory.CreateDirectory(Path.Combine(_root, "logs"));

                _stopEvent = new EventWaitHandle(false, EventResetMode.AutoReset, StopEventName);
                bool createdNew;
                _launcherMutex = new Mutex(true, MutexName, out createdNew);
                if (!createdNew)
                {
                    string existingUrl = ReadSessionValue("url");
                    Console.WriteLine("SIGNAL ZERO is already running.");
                    if (!string.IsNullOrEmpty(existingUrl))
                    {
                        Console.WriteLine("Opening existing instance: " + existingUrl);
                        if (!noBrowser) TryOpenBrowser(existingUrl);
                    }
                    else
                    {
                        Console.WriteLine("An existing instance or shutdown is still in progress. Try again shortly.");
                    }
                    return 0;
                }

                AppDomain.CurrentDomain.ProcessExit += delegate { Cleanup(); };
                Console.CancelKeyPress += delegate(object sender, ConsoleCancelEventArgs e)
                {
                    e.Cancel = true;
                    if (_stopEvent != null) _stopEvent.Set();
                };

                CleanupStaleSession();
                ValidatePackageFiles();
                ValidateModelHashes();

                Stopwatch startup = Stopwatch.StartNew();
                StartGameServer();
                StartInferenceService();
                WaitForInferenceReady();
                WaitForGameReady();

                _gameUrl = "http://127.0.0.1:" + _server.Port.ToString(CultureInfo.InvariantCulture) + "/?runtime=local";
                WriteSession();
                startup.Stop();

                Console.WriteLine("SIGNAL ZERO is running.");
                Console.WriteLine("Game: " + _gameUrl);
                Console.WriteLine("AURA Vision: http://127.0.0.1:" + InferencePort.ToString(CultureInfo.InvariantCulture) + " (Intel CPU OpenVINO)");
                Console.WriteLine("Startup time: " + startup.Elapsed.TotalSeconds.ToString("0.00", CultureInfo.InvariantCulture) + " s");
                Console.WriteLine("Stop: run SIGNAL-ZERO-stop.cmd, run SIGNAL-ZERO.exe --stop, or press Enter in this window.");
                Console.WriteLine("Keep this window open while playing.");

                if (!noBrowser) TryOpenBrowser(_gameUrl);

                Thread consoleThread = new Thread(delegate()
                {
                    string line = null;
                    try { line = Console.ReadLine(); }
                    catch { }
                    if (line != null && _stopEvent != null) _stopEvent.Set();
                });
                consoleThread.IsBackground = true;
                consoleThread.Start();

                int code = 0;
                while (true)
                {
                    if (_stopEvent.WaitOne(250)) break;
                    if (_inference != null && _inference.HasExited)
                    {
                        Console.Error.WriteLine("AURA Vision service stopped unexpectedly (exit code " + _inference.ExitCode.ToString(CultureInfo.InvariantCulture) + ").");
                        Console.Error.WriteLine("See logs\\inference.log for details.");
                        code = 1;
                        break;
                    }
                }
                Cleanup();
                return code;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("SIGNAL ZERO could not start: " + ex.Message);
                if (File.Exists(_logPath))
                {
                    Console.Error.WriteLine("AURA Vision log: " + _logPath);
                    PrintLogTail(20);
                }
                Cleanup();
                return 1;
            }
        }

        private static void PrintHelp()
        {
            Console.WriteLine("SIGNAL ZERO portable Windows launcher");
            Console.WriteLine("  SIGNAL-ZERO.exe             Start the game and local OpenVINO service, then open the browser.");
            Console.WriteLine("  SIGNAL-ZERO.exe --stop      Stop the running package instance.");
            Console.WriteLine("  SIGNAL-ZERO.exe --no-browser  Start services without opening a browser.");
            Console.WriteLine("  SIGNAL-ZERO.exe --help      Show this help.");
        }

        private static void ValidatePackageFiles()
        {
            string[] required = new string[]
            {
                Path.Combine("app", "index.html"),
                Path.Combine("runtime", "python", "python.exe"),
                Path.Combine("vision", "local_service.py"),
                Path.Combine("vision", "openvino_detector.py"),
                Path.Combine("model", "best.xml"),
                Path.Combine("model", "best.bin"),
                Path.Combine("model", "model_metadata.json")
            };
            List<string> missing = new List<string>();
            foreach (string relative in required)
            {
                if (!File.Exists(Path.Combine(_root, relative))) missing.Add(relative);
            }
            if (missing.Count > 0)
            {
                throw new Exception("Package is incomplete; missing: " + string.Join(", ", missing.ToArray()));
            }
        }

        private static void ValidateModelHashes()
        {
            string xml = Path.Combine(Path.Combine(_root, "model"), "best.xml");
            string bin = Path.Combine(Path.Combine(_root, "model"), "best.bin");
            string xmlHash = Sha256File(xml);
            string binHash = Sha256File(bin);
            if (!string.Equals(xmlHash, ExpectedModelXmlSha256, StringComparison.OrdinalIgnoreCase))
            {
                throw new Exception("Model XML failed SHA-256 verification.");
            }
            if (!string.Equals(binHash, ExpectedModelBinSha256, StringComparison.OrdinalIgnoreCase))
            {
                throw new Exception("Model weights failed SHA-256 verification.");
            }
        }

        private static void StartGameServer()
        {
            string appRoot = Path.Combine(_root, "app");
            List<int> candidates = new List<int>(new int[] { 4173, 5173 });
            string lastError = "";
            foreach (int port in candidates)
            {
                StaticServer server = new StaticServer(appRoot);
                string error;
                if (server.TryStart(port, out error))
                {
                    _server = server;
                    return;
                }
                lastError = error;
            }
            throw new Exception("Game port conflict: ports 4173 and 5173 are unavailable. Close the conflicting application or stop an older SIGNAL ZERO instance with SIGNAL-ZERO.exe --stop. " + lastError);
        }

        private static void StartInferenceService()
        {
            if (!IsPortFree(InferencePort))
            {
                throw new Exception("Inference port 8765 is already in use. Stop the conflicting process or run SIGNAL-ZERO.exe --stop, then retry.");
            }

            string python = Path.Combine(Path.Combine(Path.Combine(_root, "runtime"), "python"), "python.exe");
            string serviceScript = Path.Combine(Path.Combine(_root, "vision"), "local_service.py");
            string modelDirectory = Path.Combine(_root, "model");
            Directory.CreateDirectory(Path.GetDirectoryName(_logPath));
            File.AppendAllText(_logPath, Environment.NewLine + "=== " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) + " starting inference service ===" + Environment.NewLine);

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = python;
            psi.Arguments = "-B -u \"" + serviceScript + "\" --model \"" + modelDirectory + "\" --port " + InferencePort.ToString(CultureInfo.InvariantCulture);
            psi.WorkingDirectory = _root;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.EnvironmentVariables["PYTHONNOUSERSITE"] = "1";
            psi.EnvironmentVariables["PYTHONDONTWRITEBYTECODE"] = "1";
            psi.EnvironmentVariables["PYTHONUTF8"] = "1";
            psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";

            Process process = new Process();
            process.StartInfo = psi;
            process.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e) { AppendLog("stdout", e.Data); };
            process.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e) { AppendLog("stderr", e.Data); };
            if (!process.Start()) throw new Exception("Could not start the bundled Python runtime.");
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();
            _inference = process;
        }

        private static void WaitForInferenceReady()
        {
            string url = "http://127.0.0.1:" + InferencePort.ToString(CultureInfo.InvariantCulture) + "/health";
            DateTime deadline = DateTime.UtcNow.AddSeconds(60);
            string lastResponse = "";
            while (DateTime.UtcNow < deadline)
            {
                if (_inference.HasExited)
                {
                    throw new Exception("AURA Vision service exited during startup (exit code " + _inference.ExitCode.ToString(CultureInfo.InvariantCulture) + ").");
                }
                int status;
                string body;
                if (TryHttpGet(url, out status, out body))
                {
                    lastResponse = status.ToString(CultureInfo.InvariantCulture) + " " + body;
                    if (status == 200 && BodyHasReadyTrue(body) && body.Contains("\"CPU\""))
                    {
                        return;
                    }
                    if (status == 503 && body.Contains("startup_error"))
                    {
                        throw new Exception("AURA Vision service reported a startup failure: " + body);
                    }
                }
                Thread.Sleep(250);
            }
            throw new Exception("Timed out waiting for AURA Vision health at " + url + ". Last response: " + lastResponse);
        }

        private static void WaitForGameReady()
        {
            string url = "http://127.0.0.1:" + _server.Port.ToString(CultureInfo.InvariantCulture) + "/index.html";
            DateTime deadline = DateTime.UtcNow.AddSeconds(10);
            while (DateTime.UtcNow < deadline)
            {
                int status;
                string body;
                if (TryHttpGet(url, out status, out body) && status == 200 && body.IndexOf("<html", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    return;
                }
                Thread.Sleep(100);
            }
            throw new Exception("Local game server did not become ready on port " + _server.Port.ToString(CultureInfo.InvariantCulture) + ".");
        }

        private static bool BodyHasReadyTrue(string body)
        {
            if (body == null) return false;
            return body.Contains("\"ready\": true") || body.Contains("\"ready\":true");
        }

        private static string Sha256File(string path)
        {
            using (FileStream stream = File.OpenRead(path))
            using (SHA256 sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(stream);
                StringBuilder text = new StringBuilder(hash.Length * 2);
                for (int i = 0; i < hash.Length; i++) text.Append(hash[i].ToString("x2", CultureInfo.InvariantCulture));
                return text.ToString();
            }
        }

        private static bool IsPortFree(int port)
        {
            TcpListener listener = null;
            try
            {
                listener = new TcpListener(IPAddress.Loopback, port);
                listener.Start();
                return true;
            }
            catch
            {
                return false;
            }
            finally
            {
                if (listener != null)
                {
                    try { listener.Stop(); } catch { }
                }
            }
        }

        private static bool TryHttpGet(string url, out int status, out string body)
        {
            status = 0;
            body = "";
            try
            {
                HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
                request.Method = "GET";
                request.Proxy = null;
                request.Timeout = 2500;
                request.ReadWriteTimeout = 2500;
                request.KeepAlive = false;
                request.AllowAutoRedirect = false;
                using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                {
                    status = (int)response.StatusCode;
                    using (StreamReader reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                    {
                        body = reader.ReadToEnd();
                    }
                    return true;
                }
            }
            catch (WebException ex)
            {
                HttpWebResponse response = ex.Response as HttpWebResponse;
                if (response != null)
                {
                    try
                    {
                        status = (int)response.StatusCode;
                        using (StreamReader reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                        {
                            body = reader.ReadToEnd();
                        }
                        return true;
                    }
                    finally
                    {
                        response.Close();
                    }
                }
                return false;
            }
            catch
            {
                return false;
            }
        }

        private static void TryOpenBrowser(string url)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = url;
                psi.UseShellExecute = true;
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                Console.WriteLine("Could not open the default browser automatically: " + ex.Message);
                Console.WriteLine("Open this URL manually: " + url);
            }
        }

        private static void AppendLog(string source, string line)
        {
            if (line == null) return;
            try
            {
                lock (LogLock)
                {
                    File.AppendAllText(_logPath, "[" + source + "] " + line + Environment.NewLine);
                }
            }
            catch
            {
            }
        }

        private static void PrintLogTail(int lines)
        {
            try
            {
                if (!File.Exists(_logPath)) return;
                string[] all = File.ReadAllLines(_logPath);
                int start = Math.Max(0, all.Length - lines);
                for (int i = start; i < all.Length; i++) Console.Error.WriteLine("  " + all[i]);
            }
            catch
            {
            }
        }

        private static void WriteSession()
        {
            StringBuilder text = new StringBuilder();
            Process self = Process.GetCurrentProcess();
            text.AppendLine("launcherPid=" + self.Id.ToString(CultureInfo.InvariantCulture));
            text.AppendLine("launcherStart=" + self.StartTime.ToFileTimeUtc().ToString(CultureInfo.InvariantCulture));
            text.AppendLine("pythonPid=" + _inference.Id.ToString(CultureInfo.InvariantCulture));
            text.AppendLine("pythonStart=" + _inference.StartTime.ToFileTimeUtc().ToString(CultureInfo.InvariantCulture));
            text.AppendLine("url=" + _gameUrl);
            text.AppendLine("gamePort=" + _server.Port.ToString(CultureInfo.InvariantCulture));
            File.WriteAllText(_sessionPath, text.ToString(), new UTF8Encoding(false));
        }

        private static Dictionary<string, string> ReadSession()
        {
            Dictionary<string, string> values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (!File.Exists(_sessionPath)) return values;
            try
            {
                string[] lines = File.ReadAllLines(_sessionPath);
                foreach (string line in lines)
                {
                    int index = line.IndexOf('=');
                    if (index > 0) values[line.Substring(0, index)] = line.Substring(index + 1);
                }
            }
            catch
            {
            }
            return values;
        }

        private static string ReadSessionValue(string key)
        {
            Dictionary<string, string> values = ReadSession();
            string value;
            return values.TryGetValue(key, out value) ? value : null;
        }

        private static void CleanupStaleSession()
        {
            if (!File.Exists(_sessionPath)) return;
            Dictionary<string, string> values = ReadSession();
            KillRecordedProcess(values, "pythonPid", "pythonStart");
            try { File.Delete(_sessionPath); } catch { }
        }

        private static int StopExistingSession()
        {
            try
            {
                EventWaitHandle handle;
                if (EventWaitHandle.TryOpenExisting(StopEventName, out handle))
                {
                    using (handle)
                    {
                        handle.Set();
                    }
                }
            }
            catch
            {
            }

            DateTime deadline = DateTime.UtcNow.AddSeconds(8);
            while (DateTime.UtcNow < deadline && File.Exists(_sessionPath))
            {
                Thread.Sleep(100);
            }

            Dictionary<string, string> values = ReadSession();
            bool killed = false;
            killed |= KillRecordedProcess(values, "pythonPid", "pythonStart");
            killed |= KillRecordedProcess(values, "launcherPid", "launcherStart");
            try { if (File.Exists(_sessionPath)) File.Delete(_sessionPath); } catch { }
            if (File.Exists(_sessionPath) || (values.Count > 0 && !killed))
            {
                Console.WriteLine("No running SIGNAL ZERO package instance was found, or it had already stopped.");
            }
            else
            {
                Console.WriteLine("SIGNAL ZERO package instance stopped.");
            }
            return 0;
        }

        private static bool KillRecordedProcess(Dictionary<string, string> values, string pidKey, string startKey)
        {
            string pidText;
            string startText;
            if (!values.TryGetValue(pidKey, out pidText) || !values.TryGetValue(startKey, out startText)) return false;
            int pid;
            if (!int.TryParse(pidText, NumberStyles.Integer, CultureInfo.InvariantCulture, out pid)) return false;
            try
            {
                Process process = Process.GetProcessById(pid);
                if (process.HasExited) return false;
                string actual = process.StartTime.ToFileTimeUtc().ToString(CultureInfo.InvariantCulture);
                if (!string.Equals(actual, startText, StringComparison.Ordinal)) return false;
                process.Kill();
                if (!process.WaitForExit(5000)) return false;
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static void Cleanup()
        {
            if (_cleanedUp) return;
            _cleanedUp = true;
            if (_server != null)
            {
                try { _server.Stop(); } catch { }
                _server = null;
            }
            if (_inference != null)
            {
                try
                {
                    if (!_inference.HasExited)
                    {
                        _inference.Kill();
                        _inference.WaitForExit(5000);
                    }
                }
                catch
                {
                }
                _inference = null;
            }
            try { if (File.Exists(_sessionPath) && HasWriteAccess()) File.Delete(_sessionPath); } catch { }
            if (_launcherMutex != null)
            {
                try { _launcherMutex.ReleaseMutex(); } catch { }
                try { _launcherMutex.Dispose(); } catch { }
                _launcherMutex = null;
            }
            if (_stopEvent != null)
            {
                try { _stopEvent.Dispose(); } catch { }
                _stopEvent = null;
            }
        }

        private static bool HasWriteAccess()
        {
            try
            {
                Dictionary<string, string> values = ReadSession();
                Process self = Process.GetCurrentProcess();
                string pidText;
                if (values.TryGetValue("launcherPid", out pidText))
                {
                    return pidText == self.Id.ToString(CultureInfo.InvariantCulture);
                }
                return false;
            }
            catch
            {
                return false;
            }
        }
    }

    internal sealed class StaticServer
    {
        private readonly string _rootFull;
        private TcpListener _listener;
        private Thread _acceptThread;
        private volatile bool _running;
        public int Port;

        public StaticServer(string root)
        {
            _rootFull = Path.GetFullPath(root);
            if (!_rootFull.EndsWith(Path.DirectorySeparatorChar.ToString())) _rootFull += Path.DirectorySeparatorChar;
            Port = 0;
            _running = false;
        }

        public bool TryStart(int port, out string error)
        {
            error = "";
            try
            {
                _listener = new TcpListener(IPAddress.Loopback, port);
                _listener.Start();
                Port = port;
                _running = true;
                _acceptThread = new Thread(AcceptLoop);
                _acceptThread.IsBackground = true;
                _acceptThread.Start();
                return true;
            }
            catch (Exception ex)
            {
                if (_listener != null)
                {
                    try { _listener.Stop(); } catch { }
                    _listener = null;
                }
                error = ex.Message;
                return false;
            }
        }

        public void Stop()
        {
            _running = false;
            try { _listener.Stop(); } catch { }
        }

        private void AcceptLoop()
        {
            while (_running)
            {
                try
                {
                    TcpClient client = _listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(delegate(object state) { HandleClient((TcpClient)state); }, client);
                }
                catch
                {
                    if (!_running) return;
                    Thread.Sleep(50);
                }
            }
        }

        private void HandleClient(TcpClient client)
        {
            try
            {
                using (client)
                {
                    client.ReceiveTimeout = 5000;
                    client.SendTimeout = 15000;
                    NetworkStream stream = client.GetStream();
                    string request = ReadHeaders(stream);
                    if (request.Length == 0) return;
                    string[] lines = request.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                    string[] parts = lines[0].Split(' ');
                    if (parts.Length < 2)
                    {
                        WriteResponse(stream, "400 Bad Request", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Bad request"), true);
                        return;
                    }
                    string method = parts[0];
                    bool head = string.Equals(method, "HEAD", StringComparison.OrdinalIgnoreCase);
                    if (!head && !string.Equals(method, "GET", StringComparison.OrdinalIgnoreCase))
                    {
                        WriteResponse(stream, "405 Method Not Allowed", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Method not allowed"), false);
                        return;
                    }
                    string rawTarget = parts[1];
                    int query = rawTarget.IndexOf('?');
                    if (query >= 0) rawTarget = rawTarget.Substring(0, query);
                    string decoded;
                    try { decoded = Uri.UnescapeDataString(rawTarget); } catch { decoded = rawTarget; }
                    string relative = decoded.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                    if (relative.Length == 0) relative = "index.html";
                    Program_HandleFileRequest(stream, relative, head);
                }
            }
            catch
            {
            }
        }

        private static string ReadHeaders(NetworkStream stream)
        {
            byte[] buffer = new byte[4096];
            MemoryStream memory = new MemoryStream();
            DateTime deadline = DateTime.UtcNow.AddSeconds(5);
            while (memory.Length < 32768 && DateTime.UtcNow < deadline)
            {
                int read = stream.Read(buffer, 0, buffer.Length);
                if (read <= 0) break;
                memory.Write(buffer, 0, read);
                string text = Encoding.ASCII.GetString(memory.ToArray());
                if (text.IndexOf("\r\n\r\n", StringComparison.Ordinal) >= 0) break;
            }
            return Encoding.ASCII.GetString(memory.ToArray());
        }

        private static void WriteResponse(Stream stream, string status, string contentType, byte[] body, bool headOnly)
        {
            string headers = "HTTP/1.1 " + status + "\r\n" +
                "Content-Type: " + contentType + "\r\n" +
                "Content-Length: " + body.Length.ToString(CultureInfo.InvariantCulture) + "\r\n" +
                "Cache-Control: no-cache\r\n" +
                "X-Content-Type-Options: nosniff\r\n" +
                "Connection: close\r\n\r\n";
            byte[] headerBytes = Encoding.ASCII.GetBytes(headers);
            stream.Write(headerBytes, 0, headerBytes.Length);
            if (!headOnly && body.Length > 0) stream.Write(body, 0, body.Length);
            stream.Flush();
        }

        private void Program_HandleFileRequest(NetworkStream stream, string relative, bool head)
        {
            try
            {
                string full = Path.GetFullPath(Path.Combine(_rootFull, relative));
                if (!full.StartsWith(_rootFull, StringComparison.OrdinalIgnoreCase))
                {
                    WriteResponse(stream, "403 Forbidden", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Forbidden"), head);
                    return;
                }
                if (Directory.Exists(full))
                {
                    full = Path.Combine(full, "index.html");
                }
                if (!File.Exists(full))
                {
                    WriteResponse(stream, "404 Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Not found"), head);
                    return;
                }
                byte[] body = File.ReadAllBytes(full);
                WriteResponse(stream, "200 OK", MimeType(full), body, head);
            }
            catch
            {
                try { WriteResponse(stream, "500 Internal Server Error", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Internal server error"), head); } catch { }
            }
        }

        private static string MimeType(string path)
        {
            switch (Path.GetExtension(path).ToLowerInvariant())
            {
                case ".html": return "text/html; charset=utf-8";
                case ".js": return "text/javascript; charset=utf-8";
                case ".mjs": return "text/javascript; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".webp": return "image/webp";
                case ".mp3": return "audio/mpeg";
                case ".wav": return "audio/wav";
                case ".ogg": return "audio/ogg";
                case ".glb": return "model/gltf-binary";
                case ".gltf": return "model/gltf+json";
                case ".hdr": return "application/octet-stream";
                case ".woff": return "font/woff";
                case ".woff2": return "font/woff2";
                case ".txt": return "text/plain; charset=utf-8";
                case ".xml": return "application/xml; charset=utf-8";
                default: return "application/octet-stream";
            }
        }
    }
}
