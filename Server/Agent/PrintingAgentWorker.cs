using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Text.Json;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

internal sealed class PrintingAgentWorker : BackgroundService
{
    private readonly AgentSettings _settings;
    private readonly ILogger<PrintingAgentWorker> _logger;

    public PrintingAgentWorker(AgentSettings settings, ILogger<PrintingAgentWorker> logger)
    {
        _settings = settings;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var httpClient = new HttpClient
        {
            Timeout = TimeSpan.FromSeconds(_settings.HttpTimeoutSeconds)
        };

        _logger.LogInformation(
            "Agent started. WorkerId={WorkerId}, ApiBaseUrl={ApiBaseUrl}",
            _settings.WorkerId,
            _settings.ApiBaseUrl);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var nextJob = await FetchNextJob(httpClient, stoppingToken);
                if (nextJob == null)
                {
                    await Task.Delay(TimeSpan.FromSeconds(_settings.PollIntervalSeconds), stoppingToken);
                    continue;
                }

                try
                {
                    await PrintJob(nextJob, stoppingToken);
                    var successMarked = await MarkPrinted(httpClient, nextJob.PrintingQueueId, stoppingToken);
                    if (!successMarked)
                    {
                        _logger.LogWarning(
                            "Failed to mark queue {PrintingQueueId} as printed.",
                            nextJob.PrintingQueueId);
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Print failed for queue {PrintingQueueId}.", nextJob.PrintingQueueId);

                    var failedMarked = await MarkFailed(
                        httpClient,
                        nextJob.PrintingQueueId,
                        ex.Message,
                        stoppingToken);

                    if (!failedMarked)
                    {
                        _logger.LogWarning(
                            "Failed to mark queue {PrintingQueueId} as failed.",
                            nextJob.PrintingQueueId);
                    }
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Agent polling loop failed. Retrying after the configured delay.");
                try
                {
                    await Task.Delay(TimeSpan.FromSeconds(_settings.ErrorDelaySeconds), stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
            }
        }

        _logger.LogInformation("Agent stopped.");
    }

    private async Task<PrintingQueueDispatchDto?> FetchNextJob(HttpClient httpClient, CancellationToken ct)
    {
        var url =
            $"{_settings.ApiBaseUrl.TrimEnd('/')}/api/PrintingQueue/FetchNextPrintingOrder?workerId={Uri.EscapeDataString(_settings.WorkerId)}";

        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Add("X-Agent-Api-Key", _settings.AgentApiKey);

        using var response = await httpClient.SendAsync(request, ct);
        if (response.StatusCode == HttpStatusCode.NoContent)
        {
            return null;
        }

        if (!response.IsSuccessStatusCode)
        {
            var content = await response.Content.ReadAsStringAsync(ct);
            throw new Exception($"FetchNext failed ({(int)response.StatusCode}): {content}");
        }

        var contentType = response.Content.Headers.ContentType?.MediaType;
        var responseBody = await response.Content.ReadAsStringAsync(ct);

        if (string.IsNullOrWhiteSpace(responseBody))
        {
            throw new Exception("FetchNext returned empty response body.");
        }

        if (!LooksLikeJson(responseBody))
        {
            var snippet = CreateBodySnippet(responseBody, 120);
            throw new Exception(
                $"FetchNext returned non-JSON content (Content-Type: {contentType ?? "unknown"}). " +
                $"Check Agent ApiBaseUrl. Body starts with: {snippet}");
        }

        PrintingQueueDispatchDto? job;
        try
        {
            job = JsonSerializer.Deserialize<PrintingQueueDispatchDto>(
                responseBody,
                new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });
        }
        catch (JsonException ex)
        {
            var snippet = CreateBodySnippet(responseBody, 120);
            throw new Exception(
                $"FetchNext returned invalid JSON (Content-Type: {contentType ?? "unknown"}). " +
                $"Body starts with: {snippet}. Parse error: {ex.Message}");
        }

        return job ?? throw new Exception("FetchNext returned empty payload.");
    }

    private async Task PrintJob(PrintingQueueDispatchDto job, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(job.PrinterIp))
        {
            throw new InvalidOperationException("Printer destination is missing in fetched job.");
        }

        var copies = Math.Max(1, job.Copies);
        for (var i = 0; i < copies; i++)
        {
            await SendToPrinter(job.PrinterIp, job.PrinterPort, job.PayloadJson, ct);
        }
    }

    private async Task SendToPrinter(string destination, int? port, string payloadJson, CancellationToken ct)
    {
        var printBytes = ThermalReceiptRenderer.Render(payloadJson);

        const string winspoolPrefix = "winspool:";
        if (destination.StartsWith(winspoolPrefix, StringComparison.OrdinalIgnoreCase))
        {
            var printerName = destination[winspoolPrefix.Length..].Trim();
            if (string.IsNullOrWhiteSpace(printerName))
            {
                throw new InvalidOperationException("Windows printer name is missing after winspool: prefix.");
            }

            RawPrinterHelper.SendBytesToPrinter(printerName, printBytes);
            return;
        }

        if (!port.HasValue || port.Value <= 0)
        {
            throw new InvalidOperationException("Printer port is missing in fetched job.");
        }

        using var client = new TcpClient();
        using var connectTimeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        connectTimeout.CancelAfter(TimeSpan.FromSeconds(_settings.PrinterConnectTimeoutSeconds));

        await client.ConnectAsync(destination, port.Value, connectTimeout.Token);

        using var networkStream = client.GetStream();
        networkStream.WriteTimeout = _settings.PrinterWriteTimeoutSeconds * 1000;

        await networkStream.WriteAsync(printBytes, ct);
        await networkStream.FlushAsync(ct);
    }

    private async Task<bool> MarkPrinted(HttpClient httpClient, int printingQueueId, CancellationToken ct)
    {
        var url = $"{_settings.ApiBaseUrl.TrimEnd('/')}/api/PrintingQueue/MarkPrintingRequestAsPrinted";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        request.Headers.Add("X-Agent-Api-Key", _settings.AgentApiKey);
        request.Content = JsonContent.Create(new
        {
            PrintingQueueId = printingQueueId,
            WorkerId = _settings.WorkerId
        });

        using var response = await httpClient.SendAsync(request, ct);
        if (response.IsSuccessStatusCode)
        {
            return true;
        }

        var content = await response.Content.ReadAsStringAsync(ct);
        _logger.LogError(
            "MarkPrinted failed with HTTP {StatusCode}: {ResponseBody}",
            (int)response.StatusCode,
            content);
        return false;
    }

    private async Task<bool> MarkFailed(
        HttpClient httpClient,
        int printingQueueId,
        string errorMessage,
        CancellationToken ct)
    {
        var url = $"{_settings.ApiBaseUrl.TrimEnd('/')}/api/PrintingQueue/MarkPrintingRequestAsFailed";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        request.Headers.Add("X-Agent-Api-Key", _settings.AgentApiKey);
        request.Content = JsonContent.Create(new
        {
            PrintingQueueId = printingQueueId,
            WorkerId = _settings.WorkerId,
            ErrorMessage = errorMessage
        });

        using var response = await httpClient.SendAsync(request, ct);
        if (response.IsSuccessStatusCode)
        {
            return true;
        }

        var content = await response.Content.ReadAsStringAsync(ct);
        _logger.LogError(
            "MarkFailed failed with HTTP {StatusCode}: {ResponseBody}",
            (int)response.StatusCode,
            content);
        return false;
    }

    private static bool LooksLikeJson(string value)
    {
        foreach (var c in value)
        {
            if (char.IsWhiteSpace(c))
            {
                continue;
            }

            return c == '{' || c == '[';
        }

        return false;
    }

    private static string CreateBodySnippet(string body, int maxLength)
    {
        var normalized = body
            .Replace("\r", " ")
            .Replace("\n", " ")
            .Trim();

        return normalized.Length <= maxLength
            ? normalized
            : normalized[..maxLength] + "...";
    }
}
