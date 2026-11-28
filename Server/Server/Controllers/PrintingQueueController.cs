using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Server.DTos;
using Server.Repos.IRepos;
using Server.Services;
using System.Security.Cryptography;
using System.Text;

namespace Server.Controllers;

[Route("api/[controller]")]
[ApiController]
public class PrintingQueueController : ControllerBase
{
    // Header request, Like: Bearer 
    private const string AgentApiKeyHeader = "X-Agent-Api-Key";
    private const int MaxWorkerIdLength = 100;

    private readonly IPrintingQueueRepo printingQueueRepo;
    private readonly IConfiguration configuration;

    public PrintingQueueController(IPrintingQueueRepo printingQueueRepo, IConfiguration configuration)
    {
        this.printingQueueRepo = printingQueueRepo;
        this.configuration = configuration;
    }

    [HttpGet("FetchNextPrintingOrder")]
    public async Task<IActionResult> FetchNextPrintingOrder([FromQuery] string? workerId = null)
    {
        var authResult = ValidateAgentRequest(workerId);
        if (authResult != null)
        {
            return authResult;
        }

        var nextRequest = await printingQueueRepo.FetchNextPrintingOrder(workerId);

        if (nextRequest == null)
        {
            return NoContent();
        }

        return Ok(new PrintingQueueDispatchDto
        {
            PrintingQueueId = nextRequest.Id,
            OrderId = nextRequest.OrderId,
            RequestedById = nextRequest.RequestedById,
            PayloadJson = nextRequest.PayloadJson,
            Copies = nextRequest.Copies,
            Tries = nextRequest.Tries,
            MaxTries = nextRequest.MaxTries,
            RequestedAt = nextRequest.RequestedAt,
            PrinterId = nextRequest.PrinterId,
            PrinterName = nextRequest.Printer?.Name,
            PrinterIp = nextRequest.Printer?.Ip,
            PrinterPort = nextRequest.Printer?.Port,
            Status = nextRequest.Status
        });
    }

    [HttpPost("MarkPrintingRequestAsPrinted")]
    public async Task<IActionResult> MarkPrintingRequestAsPrinted([FromBody] MarkPrintingRequestAsPrintedDto dto)
    {
        var authResult = ValidateAgentRequest(dto?.WorkerId);
        if (authResult != null)
        {
            return authResult;
        }

        if (dto == null || dto.PrintingQueueId <= 0)
        {
            return BadRequest("PrintingQueueId is required.");
        }

        var isUpdated = await printingQueueRepo.MarkPrintingRequestAsPrinted(dto.PrintingQueueId, dto.WorkerId);
        if (!isUpdated)
        {
            return BadRequest("Printing request was not found or cannot be marked as printed in current state.");
        }

        return Ok("Printing request marked as printed.");
    }

    [HttpPost("MarkPrintingRequestAsFailed")]
    public async Task<IActionResult> MarkPrintingRequestAsFailed([FromBody] MarkPrintingRequestAsFailedDto dto)
    {
        var authResult = ValidateAgentRequest(dto?.WorkerId);
        if (authResult != null)
        {
            return authResult;
        }

        if (dto == null || dto.PrintingQueueId <= 0)
        {
            return BadRequest("PrintingQueueId is required.");
        }

        var isUpdated = await printingQueueRepo.MarkPrintingRequestAsFailed(
            dto.PrintingQueueId,
            dto.ErrorMessage,
            dto.WorkerId);

        if (!isUpdated)
        {
            return BadRequest("Printing request was not found or cannot be marked as failed in current state.");
        }

        return Ok("Printing request failure stored successfully.");
    }

    private IActionResult? ValidateAgentRequest(string? workerId)
    {
        var expectedApiKey = configuration["Printing:AgentApiKey"];
        if (string.IsNullOrWhiteSpace(expectedApiKey))
        {
            return StatusCode(500, "Printing Agent API key is not configured.");
        }

        if (!Request.Headers.TryGetValue(AgentApiKeyHeader, out var providedApiKey))
        {
            return Unauthorized("Missing Agent API key.");
        }

        if (!IsApiKeyEqual(expectedApiKey, providedApiKey.ToString()))
        {
            return Unauthorized("Invalid Agent API key.");
        }

        if (string.IsNullOrWhiteSpace(workerId))
        {
            return BadRequest("workerId is required.");
        }

        if (workerId.Trim().Length > MaxWorkerIdLength)
        {
            return BadRequest($"workerId length must be <= {MaxWorkerIdLength}.");
        }

        return null;
    }

    private static bool IsApiKeyEqual(string expected, string provided)
    {
        if (string.IsNullOrWhiteSpace(provided))
        {
            return false;
        }

        var expectedBytes = Encoding.UTF8.GetBytes(expected);
        var providedBytes = Encoding.UTF8.GetBytes(provided.Trim());
        return expectedBytes.Length == providedBytes.Length &&
               CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes);
    }
}
