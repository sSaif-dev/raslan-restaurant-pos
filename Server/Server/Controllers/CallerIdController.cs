using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Server.DTos;
using Server.Hubs;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Controllers;

[Route("api/[controller]")]
[ApiController]
public class CallerIdController : ControllerBase
{
    private const string CallerIdApiKeyHeader = "X-CallerId-Key";

    private readonly ICallerIdRepo callerIdRepo;
    private readonly ICallerCallSessionService callSessionService;
    private readonly IHubContext<CallCenterHub> hubContext;
    private readonly IConfiguration configuration;
    private readonly ILogger<CallerIdController> logger;

    public CallerIdController(
        ICallerIdRepo callerIdRepo,
        ICallerCallSessionService callSessionService,
        IHubContext<CallCenterHub> hubContext,
        IConfiguration configuration,
        ILogger<CallerIdController> logger)
    {
        this.callerIdRepo = callerIdRepo;
        this.callSessionService = callSessionService;
        this.hubContext = hubContext;
        this.configuration = configuration;
        this.logger = logger;
    }

    [HttpPost("IncomingCall")]
    [AllowAnonymous]
    public async Task<IActionResult> IncomingCall([FromBody] IncomingCallWebhookDto dto)
    {
        if (!IsCallerIdSourceAuthorized())
        {
            return Unauthorized("Invalid caller id source key.");
        }

        if (dto == null || string.IsNullOrWhiteSpace(dto.PhoneNumber))
        {
            return BadRequest("PhoneNumber is required.");
        }

        var normalizedPhone = PhoneNumberNormalizer.NormalizeEgyptianLocalNumber(dto.PhoneNumber);
        if (string.IsNullOrWhiteSpace(normalizedPhone))
        {
            return BadRequest("PhoneNumber is invalid.");
        }

        var customer = await callerIdRepo.FindCustomerByPhone(normalizedPhone);

        var popup = callSessionService.RegisterIncomingCall(
            normalizedPhone,
            dto.CalledNumber,
            customer);

        try
        {
            await hubContext.Clients.Group(CallCenterHub.CallCenterGroup)
                .SendAsync("IncomingCallReceived", popup);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Caller ID call {CallId} was registered but its realtime broadcast failed.", popup.CallId);
        }

        return Ok(new
        {
            popup.CallId,
            popup.IsKnownCustomer
        });
    }

    [HttpGet("PendingCalls")]
    [Authorize(Roles = "CallCenter")]
    public IActionResult GetPendingCalls()
    {
        return Ok(callSessionService.GetPendingCalls());
    }

    [HttpPost("AcceptCall")]
    [Authorize(Roles = "CallCenter")]
    public async Task<IActionResult> AcceptCall([FromBody] AcceptIncomingCallDto dto)
    {
        if (dto == null || string.IsNullOrWhiteSpace(dto.CallId))
        {
            return BadRequest("CallId is required.");
        }

        var acceptedByUserId = GetCurrentUserId();
        if (acceptedByUserId <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        var accepted = callSessionService.TryAcceptCall(
            dto.CallId,
            acceptedByUserId,
            out var acceptedEvent,
            out var callSnapshot);

        if (!accepted)
        {
            return NotFound("Call is no longer available.");
        }

        try
        {
            await hubContext.Clients.Group(CallCenterHub.CallCenterGroup)
                .SendAsync("IncomingCallAccepted", acceptedEvent);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Caller ID call {CallId} was accepted but its realtime broadcast failed.", acceptedEvent.CallId);
        }

        return Ok(callSnapshot);
    }

    private bool IsCallerIdSourceAuthorized()
    {
        var expectedKey = configuration["CallerId:IngestApiKey"];
        if (string.IsNullOrWhiteSpace(expectedKey))
        {
            return false;
        }

        if (!Request.Headers.TryGetValue(CallerIdApiKeyHeader, out var providedKey))
        {
            return false;
        }

        return string.Equals(expectedKey, providedKey.ToString().Trim(), StringComparison.Ordinal);
    }

    private int GetCurrentUserId()
    {
        var subClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!int.TryParse(subClaim, out var userId))
        {
            return 0;
        }

        return userId;
    }
}
