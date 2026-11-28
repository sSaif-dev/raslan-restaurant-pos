using Server.DTos;
using Server.Models;
using Server.returnObjects.Pages.ActivityLog;

namespace Server.Repos.IRepos;

public interface IOrderActionLogRepo : IGenericRepo<OrderActionLog>
{
    // Used in OrderActionLogController.GetOrderActionLogs
    Task<GetOrderActionLogsPaginatedResult> GetOrderActionLogs(GetOrderActionLogsQueryDto query);
}
