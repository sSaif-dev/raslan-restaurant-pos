using System.Collections.Concurrent;
using Server.DTos;

namespace Server.Services;

public class CallerCallSessionService : ICallerCallSessionService
{
    private readonly ConcurrentDictionary<string, CallSessionState> activeCalls = new();
    private readonly ITimeService timeService;
    private readonly int callTtlMinutes;

    public CallerCallSessionService(ITimeService timeService, IConfiguration configuration)
    {
        this.timeService = timeService;
        callTtlMinutes = ReadCallTtl(configuration);
    }

    public IncomingCallPopupDto RegisterIncomingCall(string phoneNumber, string? calledNumber, CallerIdCustomerInfoDto? customer)
    {
        CleanupExpiredCalls();

        var now = timeService.EgyptNow();
        var callId = Guid.NewGuid().ToString("N");

        var popup = new IncomingCallPopupDto
        {
            CallId = callId,
            ReceivedAt = now,
            PhoneNumber = phoneNumber,
            CalledNumber = string.IsNullOrWhiteSpace(calledNumber) ? null : calledNumber.Trim(),
            IsKnownCustomer = customer != null,
            Customer = customer
        };

        var state = new CallSessionState
        {
            Popup = popup,
            ExpiresAt = now.AddMinutes(callTtlMinutes)
        };

        activeCalls[callId] = state;
        return popup;
    }

    public bool TryAcceptCall(string callId, int acceptedByUserId, out IncomingCallAcceptedEventDto acceptedEvent, out IncomingCallPopupDto callSnapshot)
    {
        acceptedEvent = new IncomingCallAcceptedEventDto();
        callSnapshot = new IncomingCallPopupDto();

        CleanupExpiredCalls();

        if (string.IsNullOrWhiteSpace(callId))
        {
            return false;
        }

        if (!activeCalls.TryGetValue(callId.Trim(), out var state))
        {
            return false;
        }

        lock (state.Lock)
        {
            var now = timeService.EgyptNow();
            if (state.ExpiresAt <= now)
            {
                activeCalls.TryRemove(state.Popup.CallId, out _);
                return false;
            }

            if (state.AcceptedAt != null)
            {
                return false;
            }

            state.AcceptedAt = now;
            state.AcceptedByUserId = acceptedByUserId;

            acceptedEvent = new IncomingCallAcceptedEventDto
            {
                CallId = state.Popup.CallId,
                AcceptedByUserId = acceptedByUserId,
                AcceptedAt = now
            };

            callSnapshot = state.Popup;
            activeCalls.TryRemove(state.Popup.CallId, out _);
            return true;
        }
    }

    public IReadOnlyList<IncomingCallPopupDto> GetPendingCalls()
    {
        CleanupExpiredCalls();
        var now = timeService.EgyptNow();
        var pendingCalls = new List<IncomingCallPopupDto>();

        foreach (var state in activeCalls.Values)
        {
            lock (state.Lock)
            {
                if (state.AcceptedAt == null && state.ExpiresAt > now)
                {
                    pendingCalls.Add(state.Popup);
                }
            }
        }

        return pendingCalls
            .OrderByDescending(call => call.ReceivedAt)
            .ToList();
    }

    private void CleanupExpiredCalls()
    {
        var now = timeService.EgyptNow();
        var expiredCallIds = activeCalls
            .Where(entry => entry.Value.ExpiresAt <= now)
            .Select(entry => entry.Key)
            .ToList();

        foreach (var callId in expiredCallIds)
        {
            activeCalls.TryRemove(callId, out _);
        }
    }

    private static int ReadCallTtl(IConfiguration configuration)
    {
        var value = configuration.GetValue<int?>("CallerId:CallTtlMinutes") ?? 10;
        if (value <= 0)
        {
            return 10;
        }

        return value;
    }

    private class CallSessionState
    {
        public object Lock { get; } = new();
        public IncomingCallPopupDto Popup { get; set; } = new();
        public DateTime ExpiresAt { get; set; }
        public DateTime? AcceptedAt { get; set; }
        public int? AcceptedByUserId { get; set; }
    }
}
