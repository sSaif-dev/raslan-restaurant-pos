using Server.DTos;

namespace Server.Services;

public interface ICallerCallSessionService
{
    IncomingCallPopupDto RegisterIncomingCall(string phoneNumber, string? calledNumber, CallerIdCustomerInfoDto? customer);
    bool TryAcceptCall(string callId, int acceptedByUserId, out IncomingCallAcceptedEventDto acceptedEvent, out IncomingCallPopupDto callSnapshot);
    IReadOnlyList<IncomingCallPopupDto> GetPendingCalls();
}
