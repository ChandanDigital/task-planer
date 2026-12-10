using System;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

internal static class OfflineUpdate
{
    private const long MaxInstallerBytes = 100L * 1024 * 1024;
    private const string ProductFamily = "{73A77D09-A46D-4710-B4BD-7C3BC75FEF34}";
    private static readonly Regex Manifest = new Regex(@"\ATask Planer Offline Update 1\nversion=([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,5})\narch=x64\nsize=([0-9]{1,9})\nsha256=([a-f0-9]{64})\n\z", RegexOptions.CultureInvariant);

    internal static Version CurrentVersion { get { return Assembly.GetExecutingAssembly().GetName().Version; } }

    internal static string VerifyAndStage(string source, string directory, Version current, out Version release)
    {
        release = null;
        if (!String.Equals(Path.GetExtension(source), ".tpu", StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Choose a Task Planer .tpu update file.");
        var staged = Path.Combine(directory, "TaskPlaner.msi");
        using (var stream = File.Open(source, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (stream.Length > MaxInstallerBytes + 65536) throw new InvalidDataException("This update file is too large.");
            CheckArchiveDirectory(stream);
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
            {
                var releaseInfo = zip.GetEntry("release.txt");
                var signed = zip.GetEntry("release.sig");
                var installer = zip.GetEntry("TaskPlaner.msi");
                if (zip.Entries.Count != 3 || releaseInfo == null || signed == null || installer == null)
                    throw new InvalidDataException("This file does not contain a complete Task Planer update.");
                var manifest = ReadSmallEntry(releaseInfo, 512);
                var signature = ReadSmallEntry(signed, 384);
                using (var key = new RSACryptoServiceProvider(new CspParameters(24)))
                using (var keyStream = Assembly.GetExecutingAssembly().GetManifestResourceStream("UpdatePublicKey.xml"))
                using (var reader = new StreamReader(keyStream))
                {
                    key.PersistKeyInCsp = false;
                    key.FromXmlString(reader.ReadToEnd());
                    if (signature.Length != 384 || !key.VerifyData(manifest, CryptoConfig.MapNameToOID("SHA256"), signature))
                        throw new InvalidDataException("The update signature does not match the Task Planer signing key.");
                }
                var match = Manifest.Match(new UTF8Encoding(false, true).GetString(manifest));
                Version candidate;
                long bytes;
                if (!match.Success || !Version.TryParse(match.Groups[1].Value, out candidate) || candidate.Major > 255 || candidate.Minor > 255 || candidate.Build > 65535 ||
                    !Int64.TryParse(match.Groups[2].Value, NumberStyles.None, CultureInfo.InvariantCulture, out bytes) || bytes <= 0 || bytes > MaxInstallerBytes || installer.Length != bytes)
                    throw new InvalidDataException("The signed update details are invalid.");
                release = new Version(candidate.Major, candidate.Minor, candidate.Build, 0);
                if (release == current) throw new InvalidDataException("This version is already installed.");
                if (release < current) throw new InvalidDataException("This update is older than your installed version.");

                Directory.CreateDirectory(directory);
                using (var item = installer.Open())
                using (var destination = new FileStream(staged, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None))
                using (var sha = SHA256.Create())
                {
                    if (CopyBounded(item, destination, bytes) != bytes) throw new InvalidDataException("The installer size does not match the signed update.");
                    destination.Position = 0;
                    var actual = BitConverter.ToString(sha.ComputeHash(destination)).Replace("-", "").ToLowerInvariant();
                    if (actual != match.Groups[3].Value) throw new InvalidDataException("The installer has changed since it was signed.");
                }
                if (!String.Equals(InstallerProperty(staged, "UpgradeCode"), ProductFamily, StringComparison.OrdinalIgnoreCase) ||
                    InstallerProperty(staged, "ProductVersion") != release.ToString(3) || InstallerProperty(staged, "ProductName") != "Task Planer")
                    throw new InvalidDataException("The installer does not match this Task Planer version.");
            }
        }
        return staged;
    }

    private static void CheckArchiveDirectory(FileStream source)
    {
        const int footerBytes = 22;
        if (source.Length < footerBytes) throw new InvalidDataException("This is not a valid Task Planer update file.");
        source.Seek(-footerBytes, SeekOrigin.End);
        using (var reader = new BinaryReader(source, Encoding.UTF8, true))
        {
            if (reader.ReadUInt32() != 0x06054B50 || reader.ReadUInt16() != 0 || reader.ReadUInt16() != 0 ||
                reader.ReadUInt16() != 3 || reader.ReadUInt16() != 3)
                throw new InvalidDataException("This file does not contain a complete Task Planer update.");
            long directoryLength = reader.ReadUInt32();
            long directoryOffset = reader.ReadUInt32();
            if (reader.ReadUInt16() != 0 || directoryLength > 4096 || directoryOffset + directoryLength + footerBytes != source.Length)
                throw new InvalidDataException("The update archive structure is invalid.");
        }
        source.Position = 0;
    }

    private static byte[] ReadSmallEntry(ZipArchiveEntry entry, int limit)
    {
        if (entry.Length > limit) throw new InvalidDataException("This update contains invalid signing details.");
        using (var source = entry.Open())
        using (var destination = new MemoryStream())
        {
            CopyBounded(source, destination, limit);
            return destination.ToArray();
        }
    }

    private static long CopyBounded(Stream source, Stream target, long limit)
    {
        long total = 0;
        int read;
        var buffer = new byte[32768];
        while ((read = source.Read(buffer, 0, buffer.Length)) != 0)
        {
            total += read;
            if (total > limit) throw new InvalidDataException("An update file is larger than its declared size.");
            target.Write(buffer, 0, read);
        }
        return total;
    }

    private static string InstallerProperty(string path, string property)
    {
        uint database = 0, view = 0, record = 0;
        try
        {
            var sql = "SELECT `Value` FROM `Property` WHERE `Property` = '" + property + "'";
            if (MsiOpenDatabaseW(path, IntPtr.Zero, out database) != 0 || MsiDatabaseOpenViewW(database, sql, out view) != 0 ||
                MsiViewExecute(view, 0) != 0 || MsiViewFetch(view, out record) != 0) throw new InvalidDataException("Windows could not verify the installer details.");
            var value = new StringBuilder(128);
            uint length = 128;
            if (MsiRecordGetStringW(record, 1, value, ref length) != 0) throw new InvalidDataException("Windows could not read the installer details.");
            return value.ToString();
        }
        finally
        {
            if (record != 0) MsiCloseHandle(record);
            if (view != 0) MsiCloseHandle(view);
            if (database != 0) MsiCloseHandle(database);
        }
    }

    [DllImport("msi.dll", CharSet = CharSet.Unicode, ExactSpelling = true)] private static extern uint MsiOpenDatabaseW(string path, IntPtr mode, out uint database);
    [DllImport("msi.dll", CharSet = CharSet.Unicode, ExactSpelling = true)] private static extern uint MsiDatabaseOpenViewW(uint database, string query, out uint view);
    [DllImport("msi.dll", ExactSpelling = true)] private static extern uint MsiViewExecute(uint view, uint record);
    [DllImport("msi.dll", ExactSpelling = true)] private static extern uint MsiViewFetch(uint view, out uint record);
    [DllImport("msi.dll", CharSet = CharSet.Unicode, ExactSpelling = true)] private static extern uint MsiRecordGetStringW(uint record, uint field, StringBuilder value, ref uint length);
    [DllImport("msi.dll", ExactSpelling = true)] private static extern uint MsiCloseHandle(uint handle);
}
