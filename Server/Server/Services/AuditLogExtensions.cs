using System.Security.Claims;
using System.Text.Json;
using Server.Data;
using Server.Models;

namespace Server.Services;

public static class AuditLogExtensions
{
    public static void AddAuditLog(
        this AppDbContext db,
        ClaimsPrincipal actor,
        OrderActionActivityTypeEnum actionType,
        string target,
        DateTime occurredAt,
        object? metadata = null,
        int? orderId = null,
        int? shiftId = null)
    {
        var actorUserId = actor.GetCurrentUserId();
        db.OrderActionLogs.Add(new OrderActionLog
        {
            OrderId = orderId,
            OrderNumberSnapshot = target.Length <= 30 ? target : target[..30],
            ActionTypeId = actionType,
            ActorUserId = actorUserId > 0 ? actorUserId : null,
            ActionOccuredAt = occurredAt,
            ShiftId = shiftId,
            MetadataJson = metadata == null ? null : JsonSerializer.Serialize(metadata)
        });
    }
}
