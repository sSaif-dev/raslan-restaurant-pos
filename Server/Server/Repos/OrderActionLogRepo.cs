using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.ActivityLog;

namespace Server.Repos;

public class OrderActionLogRepo : GenericRepo<OrderActionLog>, IOrderActionLogRepo
{
    public OrderActionLogRepo(AppDbContext db) : base(db)
    {
    }

    public async Task<GetOrderActionLogsPaginatedResult> GetOrderActionLogs(GetOrderActionLogsQueryDto query)
    {
        // Performatized Approved By Visiliki: nullable paging with guarded defaults.
        var skip = query.Skip.GetValueOrDefault();
        if (skip < 0) skip = 0;

        var take = (!query.Take.HasValue || query.Take.Value <= 0) ? 20 : query.Take.Value;

        var logsQuery = db.OrderActionLogs.AsNoTracking().AsQueryable();

        if (query.StartDate.HasValue)
        {
            var start = query.StartDate.Value.Date;
            logsQuery = logsQuery.Where(l => l.ActionOccuredAt >= start);
        }

        if (query.EndDate.HasValue)
        {
            var endExclusive = query.EndDate.Value.Date.AddDays(1);
            logsQuery = logsQuery.Where(l => l.ActionOccuredAt < endExclusive);
        }

        if (query.FilterByActivityType.HasValue)
        {
            var activityType = query.FilterByActivityType.Value;
            logsQuery = logsQuery.Where(l => l.ActionTypeId == activityType);
        }

        var totalCount = await logsQuery.CountAsync();

        var rows = await logsQuery
            .OrderByDescending(l => l.ActionOccuredAt)
            .ThenByDescending(l => l.Id)
            .Select(l => new
            {
                l.Id,
                l.OrderNumberSnapshot,
                l.ActionTypeId,
                l.ActionOccuredAt,
                l.ActorUserId,
                ActorUsername = l.ActorUser != null ? l.ActorUser.Username : "System",
                l.ShiftId,
                l.Reason,
                l.MetadataJson
            })
            .Skip(skip)
            .Take(take)
            .ToListAsync();

        return new GetOrderActionLogsPaginatedResult
        {
            TotalCount = totalCount,
            Items = rows.Select(l => new OrderActionLogRow
            {
                Id = l.Id,
                OrderNumber = l.OrderNumberSnapshot,
                ActionTypeId = l.ActionTypeId,
                ActivityType = l.ActionTypeId.ToString(),
                ActionOccuredAt = l.ActionOccuredAt,
                ActorUserId = l.ActorUserId,
                ActorUsername = l.ActorUsername,
                ShiftId = l.ShiftId,
                Description = BuildDescription(l.ActionTypeId, l.OrderNumberSnapshot),
                Reason = l.Reason,
                MetadataJson = l.MetadataJson
            }).ToList()
        };
    }

    private static string BuildDescription(OrderActionActivityTypeEnum actionType, string orderNumber)
    {
        if (actionType == OrderActionActivityTypeEnum.CancelledOrder)
            return $"Cancelled Order #{orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.AssignedDriver)
            return $"Assigned Driver to Order #{orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.OutForDelivery)
            return $"Order Out For Delivery #{orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.DeliveredOrder)
            return $"Delivered Order #{orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.SettledOrder)
            return $"Settled Order #{orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.StaffSettledOrder)
            return $"Settled staff order #{orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.MenuItemCreated)
            return $"Created menu item: {orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.MenuItemUpdated)
            return $"Updated menu item: {orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.MenuItemDeleted)
            return $"Deleted menu item: {orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.UserCreated)
            return $"Created user: {orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.UserUpdated)
            return $"Updated user: {orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.UserStatusChanged)
            return $"Changed user status: {orderNumber}";

        if (actionType == OrderActionActivityTypeEnum.UserDeleted)
            return $"Deleted user: {orderNumber}";

        return $"Order Edited #{orderNumber}";
    }
}
