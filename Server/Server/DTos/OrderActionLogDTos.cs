using Server.Models;

namespace Server.DTos;

public class GetOrderActionLogsQueryDto
{
    public int? Skip { get; set; }
    public int? Take { get; set; }
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public OrderActionActivityTypeEnum? FilterByActivityType { get; set; }
}
