using Server.Models;

namespace Server.returnObjects.Pages.ActivityLog;

public class OrderActionLogRow
{
    public int Id { get; set; }
    public string OrderNumber { get; set; } = "";
    public OrderActionActivityTypeEnum ActionTypeId { get; set; }
    public string ActivityType { get; set; } = "";
    public DateTime ActionOccuredAt { get; set; }
    public int? ActorUserId { get; set; }
    public string ActorUsername { get; set; } = "";
    public int? ShiftId { get; set; }
    public string Description { get; set; } = "";
    public string? Reason { get; set; }
    public string? MetadataJson { get; set; }
}

public class GetOrderActionLogsPaginatedResult
{
    public int TotalCount { get; set; }
    public List<OrderActionLogRow> Items { get; set; } = new();
}
