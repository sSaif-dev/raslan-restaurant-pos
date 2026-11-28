using System.Runtime.InteropServices;
using System.Text.Json;

internal sealed class AgentSettings
{
    public string ApiBaseUrl { get; set; } = "http://localhost:5001";
    public string AgentApiKey { get; set; } = string.Empty;
    public string WorkerId { get; set; } = "agent-1";
    public int PollIntervalSeconds { get; set; } = 2;
    public int ErrorDelaySeconds { get; set; } = 5;
    public int HttpTimeoutSeconds { get; set; } = 15;
    public int PrinterConnectTimeoutSeconds { get; set; } = 5;
    public int PrinterWriteTimeoutSeconds { get; set; } = 15;

    public static AgentSettings Load(string path)
    {
        if (!File.Exists(path))
        {
            throw new FileNotFoundException($"Agent settings file was not found: {path}");
        }

        var settings = JsonSerializer.Deserialize<AgentSettings>(
            File.ReadAllText(path),
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true });

        return settings ?? throw new InvalidOperationException("Unable to parse Agent appsettings.json.");
    }

    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(ApiBaseUrl))
        {
            throw new InvalidOperationException("ApiBaseUrl is required in Agent appsettings.json.");
        }

        if (!Uri.TryCreate(ApiBaseUrl, UriKind.Absolute, out var apiUri) ||
            (apiUri.Scheme != Uri.UriSchemeHttp && apiUri.Scheme != Uri.UriSchemeHttps))
        {
            throw new InvalidOperationException(
                "ApiBaseUrl must be a valid absolute HTTP/HTTPS URL in Agent appsettings.json.");
        }

        if (string.IsNullOrWhiteSpace(AgentApiKey))
        {
            throw new InvalidOperationException("AgentApiKey is required in Agent appsettings.json.");
        }

        if (string.IsNullOrWhiteSpace(WorkerId))
        {
            throw new InvalidOperationException("WorkerId is required in Agent appsettings.json.");
        }

        if (PollIntervalSeconds <= 0)
        {
            throw new InvalidOperationException("PollIntervalSeconds must be > 0.");
        }

        if (ErrorDelaySeconds <= 0)
        {
            throw new InvalidOperationException("ErrorDelaySeconds must be > 0.");
        }

        if (HttpTimeoutSeconds <= 0)
        {
            throw new InvalidOperationException("HttpTimeoutSeconds must be > 0.");
        }

        if (PrinterConnectTimeoutSeconds <= 0)
        {
            throw new InvalidOperationException("PrinterConnectTimeoutSeconds must be > 0.");
        }

        if (PrinterWriteTimeoutSeconds <= 0)
        {
            throw new InvalidOperationException("PrinterWriteTimeoutSeconds must be > 0.");
        }
    }
}

internal sealed class PrintingQueueDispatchDto
{
    public int PrintingQueueId { get; set; }
    public string PayloadJson { get; set; } = string.Empty;
    public int Copies { get; set; }
    public string? PrinterIp { get; set; }
    public int? PrinterPort { get; set; }
}

internal static class RawPrinterHelper
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    private sealed class DocInfoA
    {
        [MarshalAs(UnmanagedType.LPStr)]
        public string DocumentName = "Raslan Print Job";

        [MarshalAs(UnmanagedType.LPStr)]
        public string? OutputFile;

        [MarshalAs(UnmanagedType.LPStr)]
        public string DataType = "RAW";
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
    private static extern bool OpenPrinter(string printerName, out IntPtr printerHandle, IntPtr defaults);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true)]
    private static extern bool ClosePrinter(IntPtr printerHandle);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
    private static extern bool StartDocPrinter(IntPtr printerHandle, int level, [In] DocInfoA docInfo);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true)]
    private static extern bool EndDocPrinter(IntPtr printerHandle);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true)]
    private static extern bool StartPagePrinter(IntPtr printerHandle);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true)]
    private static extern bool EndPagePrinter(IntPtr printerHandle);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true)]
    private static extern bool WritePrinter(IntPtr printerHandle, IntPtr data, int count, out int written);

    public static void SendBytesToPrinter(string printerName, byte[] bytes)
    {
        var unmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);

        try
        {
            Marshal.Copy(bytes, 0, unmanagedBytes, bytes.Length);
            SendBytesToPrinter(printerName, unmanagedBytes, bytes.Length);
        }
        finally
        {
            Marshal.FreeCoTaskMem(unmanagedBytes);
        }
    }

    private static void SendBytesToPrinter(string printerName, IntPtr bytes, int count)
    {
        if (!OpenPrinter(printerName, out var printerHandle, IntPtr.Zero))
        {
            throw new InvalidOperationException(
                $"Unable to open Windows printer '{printerName}'. Win32={Marshal.GetLastWin32Error()}");
        }

        try
        {
            var docInfo = new DocInfoA();
            if (!StartDocPrinter(printerHandle, 1, docInfo))
            {
                throw new InvalidOperationException(
                    $"Unable to start print document. Win32={Marshal.GetLastWin32Error()}");
            }

            try
            {
                if (!StartPagePrinter(printerHandle))
                {
                    throw new InvalidOperationException(
                        $"Unable to start print page. Win32={Marshal.GetLastWin32Error()}");
                }

                try
                {
                    if (!WritePrinter(printerHandle, bytes, count, out var written) || written != count)
                    {
                        throw new InvalidOperationException(
                            $"Unable to write print data. Win32={Marshal.GetLastWin32Error()}");
                    }
                }
                finally
                {
                    EndPagePrinter(printerHandle);
                }
            }
            finally
            {
                EndDocPrinter(printerHandle);
            }
        }
        finally
        {
            ClosePrinter(printerHandle);
        }
    }
}
