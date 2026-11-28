using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;
using System.Data;
using System.Text.Json;

namespace Server.Repos;

public class ShiftRepo : GenericRepo<Shift>, IShiftRepo
{
    private readonly ITimeService timeService;

    public ShiftRepo(AppDbContext db, ITimeService timeService) : base(db)
    {
        this.timeService = timeService;
    }

    public async Task<GetInitialShiftInfoDto?> IsShiftOpen()
    {
        return await db.Shifts
            .AsNoTracking()
            .Where(s => s.IsOpen && s.ClosedAt == null)
            .OrderByDescending(s => s.OpenedAt)
            .Select(s => new GetInitialShiftInfoDto
            {
                ShiftId = s.Id,
                ShiftNumber = s.ShiftNumber,
                UserId = s.OpenedByUserId,
                UserName = s.OpenedByUser.Username,
                OpeningTime = s.OpenedAt
            })
            .FirstOrDefaultAsync();
    }

    public async Task<int> GetNextShiftNumber()
    {
        var maxShiftNumber = await db.Shifts
            .AsNoTracking()
            .MaxAsync(s => (int?)s.ShiftNumber);

        return (maxShiftNumber ?? 0) + 1;
    }

    public async Task<int> GetShiftIdBasedOnShiftScope(int shiftScope)
    {
        int? targetShiftId = null;

        if (shiftScope == 0)
        {
            targetShiftId = await db.Shifts
                .AsNoTracking()
                .Where(s => s.ClosedAt != null)
                .OrderByDescending(s => s.ClosedAt)
                .Select(s => (int?)s.Id)
                .FirstOrDefaultAsync();
        }
        else if (shiftScope == 1)
        {
            targetShiftId = await db.Shifts
                .AsNoTracking()
                .Where(s => s.ClosedAt == null)
                .OrderByDescending(s => s.OpenedAt)
                .Select(s => (int?)s.Id)
                .FirstOrDefaultAsync();
        }
        else
        {
            return -1;
        }

        return targetShiftId ?? -1;
    }

    public async Task<GetShiftLogResultDto> GetShiftLogPaginated(GetShiftLogQueryDto query)
    {
        var skip = Math.Max(0, query.Skip ?? 0);
        var take = query.Take ?? 12;
        if (take <= 0) take = 12;
        if (take > 100) take = 100;

        var shiftsQuery = db.Shifts
            .AsNoTracking()
            .Where(s => s.ClosedAt != null);

        if (query.ShiftNumber.HasValue && query.ShiftNumber.Value > 0)
        {
            shiftsQuery = shiftsQuery.Where(s => s.ShiftNumber == query.ShiftNumber.Value);
        }

        if (query.ShiftDate.HasValue)
        {
            var startDate = query.ShiftDate.Value.Date;
            var endDate = startDate.AddDays(1);
            shiftsQuery = shiftsQuery.Where(s => s.OpenedAt >= startDate && s.OpenedAt < endDate);
        }

        var totalCount = await shiftsQuery.CountAsync();

        const int cancelledStatusId = (int)OrderStatusEnum.Cancelled;
        const int deliveredStatusId = (int)OrderStatusEnum.Delivered;
        const int deliveryTypeId = (int)OrderTypeEnum.Delivery;

        var sortBy = (query.SortBy ?? string.Empty).Trim().ToLowerInvariant();
        var pagedShiftsQuery = sortBy switch
        {
            "openedat" => shiftsQuery.OrderByDescending(s => s.OpenedAt).ThenByDescending(s => s.ShiftNumber),
            "highestmoney" => shiftsQuery
                .OrderByDescending(s => db.Orders
                    .Where(o => o.ShiftId == s.Id && o.OrderStatusId != cancelledStatusId)
                    .Sum(o => (decimal?)o.TotalAmount) ?? 0m)
                .ThenByDescending(s => s.ClosedAt)
                .ThenByDescending(s => s.ShiftNumber),
            _ => shiftsQuery.OrderByDescending(s => s.ClosedAt).ThenByDescending(s => s.ShiftNumber)
        };

        var pagedShifts = await pagedShiftsQuery
            .Select(s => new ShiftLogListItemDto
            {
                ShiftId = s.Id,
                ShiftNumber = s.ShiftNumber,
                OpenedAt = s.OpenedAt,
                ClosedAt = s.ClosedAt,
                IsOpen = s.IsOpen,
                OpenedBy = s.OpenedByUser.Username,
                ClosedBy = s.ClosedByUser != null ? s.ClosedByUser.Username : "Unknown"
            })
            .Skip(skip)
            .Take(take)
            .ToListAsync();

        if (pagedShifts.Count == 0)
        {
            return new GetShiftLogResultDto
            {
                TotalCount = totalCount,
                Items = pagedShifts
            };
        }

        var shiftIds = pagedShifts.Select(s => s.ShiftId).ToList();

        var orderAgg = await db.Orders
            .AsNoTracking()
            .Where(o => shiftIds.Contains(o.ShiftId))
            .GroupBy(o => o.ShiftId)
            .Select(g => new ShiftLogOrdersAggregateRow
            {
                ShiftId = g.Key,
                TotalOrdersCount = g.Count(),
                CancelledOrdersCount = g.Count(o => o.OrderStatusId == cancelledStatusId),
                FinancialOrdersCount = g.Count(o => o.OrderStatusId != cancelledStatusId),
                TotalWithoutDelivery = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.SubTotal),
                TotalDeliveryFees = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.DeliveryFee),
                TotalWithDelivery = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.TotalAmount),
                DriversCount = g
                    .Where(o =>
                        o.DriverId != null &&
                        o.OrderTypeId == deliveryTypeId &&
                        o.OrderStatusId == deliveredStatusId)
                    .Select(o => o.DriverId!.Value)
                    .Distinct()
                    .Count(),
                NewCustomersCount = g
                    .Where(o => o.CustomerId != null)
                    .Select(o => o.CustomerId!.Value)
                    .Distinct()
                    .Count()
            })
            .ToListAsync();

        var orderAggByShiftId = orderAgg.ToDictionary(x => x.ShiftId);

        foreach (var shift in pagedShifts)
        {
            if (orderAggByShiftId.TryGetValue(shift.ShiftId, out var row))
            {
                shift.TotalOrdersCount = row.TotalOrdersCount;
                shift.CancelledOrdersCount = row.CancelledOrdersCount;
                shift.FinancialOrdersCount = row.FinancialOrdersCount;
                shift.DriversCount = row.DriversCount;
                shift.NewCustomersCount = row.NewCustomersCount;
                shift.TotalWithoutDelivery = row.TotalWithoutDelivery;
                shift.TotalDeliveryFees = row.TotalDeliveryFees;
                shift.TotalWithDelivery = row.TotalWithDelivery;
            }
        }
        return new GetShiftLogResultDto
        {
            TotalCount = totalCount,
            Items = pagedShifts
        };
    }

    public async Task<ShiftLogDetailsDto?> GetShiftLogDetails(int shiftId, bool includeOrderItems)
    {
        var shiftExists = await db.Shifts
            .AsNoTracking()
            .AnyAsync(s => s.Id == shiftId && s.ClosedAt != null);

        if (!shiftExists)
        {
            return null;
        }

        var summary = await LoadShiftLogSummaryAsync(shiftId);

        var allOrders = await db.Orders
            .AsNoTracking()
            .Where(o => o.ShiftId == shiftId)
            .OrderByDescending(o => o.CreatedAt)
            .ThenByDescending(o => o.Id)
            .Select(o => new ShiftLogOrderDto
            {
                OrderId = o.Id,
                OrderNumber = o.OrderNumber,
                OrderTypeId = o.OrderTypeId,
                OrderTypeName = o.OrderType.Name,
                OrderStatusId = o.OrderStatusId,
                OrderStatusName = o.OrderStatus.Name,
                CreatedAt = o.CreatedAt,
                CustomerName = o.Customer != null ? o.Customer.Name : "لا يوجد عميل",
                DriverId = o.DriverId,
                DriverName = o.Driver != null ? o.Driver.Name : "لا يوجد طيار",
                AmountWithoutDelivery = o.SubTotal,
                DeliveryFee = o.DeliveryFee,
                AmountWithDelivery = o.TotalAmount
            })
            .ToListAsync();

        if (includeOrderItems && allOrders.Count > 0)
        {
            var orderIds = allOrders.Select(o => o.OrderId).ToList();

            var orderItems = await db.OrderItems
                .AsNoTracking()
                .Where(oi => orderIds.Contains(oi.OrderId))
                .Select(oi => new ShiftLogOrderItemRow
                {
                    OrderId = oi.OrderId,
                    Item = new ShiftLogOrderItemDto
                    {
                        OrderItemId = oi.Id,
                        ProductId = oi.ProductId,
                        ProductName = oi.Product.Name,
                        Quantity = oi.Quantity,
                        UnitPrice = oi.UnitPrice,
                        AddOnsTotalPerUnit = oi.OrderItemAddOns!.Sum(a => (decimal?)a.UnitPrice * a.Quantity) ?? 0m,
                        LineTotal = (oi.UnitPrice + (oi.OrderItemAddOns!.Sum(a => (decimal?)a.UnitPrice * a.Quantity) ?? 0m)) * oi.Quantity,
                        Notes = oi.Notes,
                        AddOns = oi.OrderItemAddOns!
                            .OrderBy(a => a.Id)
                            .Select(a => new ShiftLogOrderItemAddOnDto
                            {
                                AddOnId = a.AddOnId,
                                AddOnName = a.AddOn.Name,
                                Quantity = a.Quantity,
                                UnitPrice = a.UnitPrice,
                                Total = a.UnitPrice * a.Quantity
                            })
                            .ToList()
                    }
                })
                .ToListAsync();

            var itemsByOrderId = orderItems
                .GroupBy(x => x.OrderId)
                .ToDictionary(g => g.Key, g => g.Select(x => x.Item).ToList());

            foreach (var order in allOrders)
            {
                if (itemsByOrderId.TryGetValue(order.OrderId, out var items))
                {
                    order.Items = items;
                }
            }
        }

        const int cancelledStatusId = (int)OrderStatusEnum.Cancelled;

        return new ShiftLogDetailsDto
        {
            GeneratedAt = timeService.EgyptNow(),
            IncludeOrderItems = includeOrderItems,
            Header = new ShiftSettlementHeaderDto
            {
                ShiftId = summary.Header.ShiftId,
                ShiftNumber = summary.Header.ShiftNumber,
                OpenedAt = summary.Header.OpenedAt,
                ClosedAt = summary.Header.ClosedAt,
                OpenedBy = summary.Header.OpenedBy,
                ClosedBy = summary.Header.ClosedBy
            },
            Totals = summary.Totals,
            OrderTypeBreakdown = summary.OrderTypeBreakdown,
            Drivers = summary.Drivers,
            Orders = allOrders.Where(o => o.OrderStatusId != cancelledStatusId).ToList(),
            CancelledOrders = allOrders.Where(o => o.OrderStatusId == cancelledStatusId).ToList()
        };
    }

    public async Task<DeleteShiftHistoryResultDto> DeleteClosedShiftHistory(int? shiftId = null)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        try
        {
            var targetShiftsQuery = db.Shifts
                .Where(shift => !shift.IsOpen && shift.ClosedAt != null);

            if (shiftId.HasValue)
            {
                targetShiftsQuery = targetShiftsQuery.Where(shift => shift.Id == shiftId.Value);
            }

            var targetShifts = await targetShiftsQuery
                .Select(shift => new { shift.Id, shift.ShiftNumber })
                .ToListAsync();

            if (targetShifts.Count == 0)
            {
                await transaction.CommitAsync();
                return new DeleteShiftHistoryResultDto();
            }

            var targetShiftIds = targetShifts.Select(shift => shift.Id).ToHashSet();
            var targetShiftNumbers = targetShifts.Select(shift => shift.ShiftNumber).ToHashSet();
            var targetOrdersQuery = db.Orders.Where(order => targetShiftIds.Contains(order.ShiftId));

            var deletedOrders = await targetOrdersQuery.CountAsync();
            var deletedOrderItems = await db.OrderItems
                .CountAsync(item => targetOrdersQuery.Any(order => order.Id == item.OrderId));
            var deletedOrderItemAddOns = await db.OrderItemAddOns
                .CountAsync(addOn => targetOrdersQuery.Any(order => order.OrderItems.Any(item => item.Id == addOn.OrderItemId)));

            var orphanSettlementIds = await db.Settlements
                .Where(settlement =>
                    targetOrdersQuery.Any(order => order.SettlementId == settlement.Id) &&
                    !db.Orders.Any(order =>
                        order.SettlementId == settlement.Id &&
                        !targetShiftIds.Contains(order.ShiftId)))
                .Select(settlement => settlement.Id)
                .ToListAsync();
            var orphanSettlementIdSet = orphanSettlementIds.ToHashSet();

            var linkedPrintingQueueIds = await db.PrintingQueues
                .Where(queue =>
                    queue.OrderId.HasValue &&
                    targetOrdersQuery.Any(order => order.Id == queue.OrderId.Value))
                .Select(queue => queue.Id)
                .ToListAsync();

            var receiptQueueCandidates = await db.PrintingQueues
                .AsNoTracking()
                .Where(queue =>
                    queue.OrderId == null &&
                    (queue.PayloadJson.Contains("\"ReceiptType\":\"ShiftClosingTicket\"") ||
                     queue.PayloadJson.Contains("\"ReceiptType\":\"StaffSettlementTicket\"") ||
                     queue.PayloadJson.Contains("\"ReceiptType\":\"DriverSettlementTicket\"")))
                .Select(queue => new { queue.Id, queue.PayloadJson })
                .ToListAsync();

            var receiptPrintingQueueIds = receiptQueueCandidates
                .Where(queue => IsReceiptForDeletedHistory(
                    queue.PayloadJson,
                    targetShiftIds,
                    targetShiftNumbers,
                    orphanSettlementIdSet))
                .Select(queue => queue.Id);

            var printingQueueIds = linkedPrintingQueueIds
                .Concat(receiptPrintingQueueIds)
                .Distinct()
                .ToList();

            var deletedPrintingAttempts = await CountPrintingAttempts(printingQueueIds);
            var deletedPrintingJobs = await DeletePrintingQueues(printingQueueIds);

            var actionLogsQuery = db.OrderActionLogs.Where(log =>
                (log.OrderId.HasValue && targetOrdersQuery.Any(order => order.Id == log.OrderId.Value)) ||
                (!log.OrderId.HasValue && log.ShiftId.HasValue && targetShiftIds.Contains(log.ShiftId.Value)));

            var deletedActionLogs = await actionLogsQuery.CountAsync();
            await actionLogsQuery.ExecuteDeleteAsync();

            await targetOrdersQuery.ExecuteDeleteAsync();

            var deletedSettlements = 0;
            foreach (var settlementIdBatch in orphanSettlementIds.Chunk(500))
            {
                deletedSettlements += await db.Settlements
                    .Where(settlement => settlementIdBatch.Contains(settlement.Id) && !settlement.Orders.Any())
                    .ExecuteDeleteAsync();
            }

            var deletedShifts = 0;
            foreach (var shiftIdBatch in targetShiftIds.Chunk(500))
            {
                deletedShifts += await db.Shifts
                    .Where(shift =>
                        shiftIdBatch.Contains(shift.Id) &&
                        !shift.IsOpen &&
                        shift.ClosedAt != null)
                    .ExecuteDeleteAsync();
            }

            await transaction.CommitAsync();

            return new DeleteShiftHistoryResultDto
            {
                DeletedShifts = deletedShifts,
                DeletedOrders = deletedOrders,
                DeletedOrderItems = deletedOrderItems,
                DeletedOrderItemAddOns = deletedOrderItemAddOns,
                DeletedActionLogs = deletedActionLogs,
                DeletedPrintingJobs = deletedPrintingJobs,
                DeletedPrintingAttempts = deletedPrintingAttempts,
                DeletedSettlements = deletedSettlements
            };
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    private async Task<int> CountPrintingAttempts(IReadOnlyCollection<int> printingQueueIds)
    {
        var count = 0;
        foreach (var queueIdBatch in printingQueueIds.Chunk(500))
        {
            count += await db.PrintingAttempts
                .CountAsync(attempt => queueIdBatch.Contains(attempt.PrintingQueueId));
        }

        return count;
    }

    private async Task<int> DeletePrintingQueues(IReadOnlyCollection<int> printingQueueIds)
    {
        var count = 0;
        foreach (var queueIdBatch in printingQueueIds.Chunk(500))
        {
            count += await db.PrintingQueues
                .Where(queue => queueIdBatch.Contains(queue.Id))
                .ExecuteDeleteAsync();
        }

        return count;
    }

    private static bool IsReceiptForDeletedHistory(
        string payloadJson,
        IReadOnlySet<int> shiftIds,
        IReadOnlySet<int> shiftNumbers,
        IReadOnlySet<int> settlementIds)
    {
        try
        {
            using var payload = JsonDocument.Parse(payloadJson);
            var root = payload.RootElement;
            if (!root.TryGetProperty("ReceiptType", out var receiptTypeElement))
            {
                return false;
            }

            var receiptType = receiptTypeElement.GetString();
            if (receiptType == "ShiftClosingTicket" &&
                root.TryGetProperty("Header", out var header))
            {
                return (TryGetInt32(header, "ShiftId", out var shiftId) && shiftIds.Contains(shiftId)) ||
                    (TryGetInt32(header, "ShiftNumber", out var shiftNumber) && shiftNumbers.Contains(shiftNumber));
            }

            if (receiptType == "StaffSettlementTicket")
            {
                return TryGetInt32(root, "ShiftNumber", out var shiftNumber) &&
                    shiftNumbers.Contains(shiftNumber);
            }

            if (receiptType == "DriverSettlementTicket")
            {
                return TryGetInt32(root, "SettlementId", out var settlementId) &&
                    settlementIds.Contains(settlementId);
            }

            return false;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static bool TryGetInt32(JsonElement element, string propertyName, out int value)
    {
        value = 0;
        if (!element.TryGetProperty(propertyName, out var property))
        {
            return false;
        }

        return property.ValueKind switch
        {
            JsonValueKind.Number => property.TryGetInt32(out value),
            JsonValueKind.String => int.TryParse(property.GetString(), out value),
            _ => false
        };
    }

    private async Task<ShiftLogSummaryData> LoadShiftLogSummaryAsync(int shiftId)
    {
        const int cancelledStatusId = (int)OrderStatusEnum.Cancelled;
        const int deliveredStatusId = (int)OrderStatusEnum.Delivered;
        const int deliveryTypeId = (int)OrderTypeEnum.Delivery;

        var header = await db.Shifts
            .AsNoTracking()
            .Where(s => s.Id == shiftId)
            .Select(s => new ShiftLogHeaderData
            {
                ShiftId = s.Id,
                ShiftNumber = s.ShiftNumber,
                OpenedAt = s.OpenedAt,
                ClosedAt = s.ClosedAt,
                OpenedBy = s.OpenedByUser.Username,
                ClosedBy = s.ClosedByUser != null ? s.ClosedByUser.Username : "Unknown"
            })
            .FirstOrDefaultAsync();

        if (header == null)
        {
            throw new InvalidOperationException("Shift not found.");
        }

        var shiftOrdersQuery = db.Orders
            .AsNoTracking()
            .Where(o => o.ShiftId == shiftId);

        var totalsRaw = await shiftOrdersQuery
            .GroupBy(_ => 1)
            .Select(g => new
            {
                TotalOrdersCount = g.Count(),
                CancelledOrdersCount = g.Count(o => o.OrderStatusId == cancelledStatusId),
                FinancialOrdersCount = g.Count(o => o.OrderStatusId != cancelledStatusId),
                TotalWithoutDelivery = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.SubTotal),
                TotalDeliveryFees = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.DeliveryFee),
                TotalWithDelivery = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.TotalAmount)
            })
            .FirstOrDefaultAsync();

        var orderTypeBreakdown = await shiftOrdersQuery
            .GroupBy(o => new { o.OrderTypeId, OrderTypeName = o.OrderType.Name })
            .Select(g => new ShiftSettlementOrderTypeBreakdownDto
            {
                OrderTypeId = g.Key.OrderTypeId,
                OrderTypeName = g.Key.OrderTypeName,
                OrdersCount = g.Count(),
                CancelledOrdersCount = g.Count(o => o.OrderStatusId == cancelledStatusId),
                FinancialOrdersCount = g.Count(o => o.OrderStatusId != cancelledStatusId),
                TotalWithoutDelivery = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.SubTotal),
                TotalDeliveryFees = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.DeliveryFee),
                TotalWithDelivery = g.Where(o => o.OrderStatusId != cancelledStatusId).Sum(o => o.TotalAmount)
            })
            .OrderBy(x => x.OrderTypeId)
            .ToListAsync();

        var drivers = await shiftOrdersQuery
            .Where(o =>
                o.DriverId != null &&
                o.OrderTypeId == deliveryTypeId &&
                o.OrderStatusId == deliveredStatusId)
            .GroupBy(o => new { DriverId = o.DriverId!.Value, DriverName = o.Driver!.Name })
            .Select(g => new ShiftSettlementDriverSummaryDto
            {
                DriverId = g.Key.DriverId,
                DriverName = g.Key.DriverName,
                DeliveredOrdersCount = g.Count(),
                TotalWithoutDelivery = g.Sum(o => o.SubTotal),
                TotalDeliveryFees = g.Sum(o => o.DeliveryFee),
                TotalWithDelivery = g.Sum(o => o.TotalAmount)
            })
            .OrderByDescending(x => x.DeliveredOrdersCount)
            .ThenBy(x => x.DriverName)
            .ToListAsync();

        return new ShiftLogSummaryData
        {
            Header = header,
            Totals = new ShiftSettlementTotalsDto
            {
                TotalOrdersCount = totalsRaw?.TotalOrdersCount ?? 0,
                CancelledOrdersCount = totalsRaw?.CancelledOrdersCount ?? 0,
                FinancialOrdersCount = totalsRaw?.FinancialOrdersCount ?? 0,
                TotalWithoutDelivery = totalsRaw?.TotalWithoutDelivery ?? 0m,
                TotalDeliveryFees = totalsRaw?.TotalDeliveryFees ?? 0m,
                TotalWithDelivery = totalsRaw?.TotalWithDelivery ?? 0m
            },
            OrderTypeBreakdown = orderTypeBreakdown,
            Drivers = drivers
        };
    }

    private sealed class ShiftLogOrdersAggregateRow
    {
        public int ShiftId { get; set; }
        public int TotalOrdersCount { get; set; }
        public int CancelledOrdersCount { get; set; }
        public int FinancialOrdersCount { get; set; }
        public int DriversCount { get; set; }
        public int NewCustomersCount { get; set; }
        public decimal TotalWithoutDelivery { get; set; }
        public decimal TotalDeliveryFees { get; set; }
        public decimal TotalWithDelivery { get; set; }
    }

    private sealed class ShiftLogHeaderData
    {
        public int ShiftId { get; set; }
        public int ShiftNumber { get; set; }
        public DateTime OpenedAt { get; set; }
        public DateTime? ClosedAt { get; set; }
        public string OpenedBy { get; set; } = string.Empty;
        public string ClosedBy { get; set; } = string.Empty;
    }

    private sealed class ShiftLogSummaryData
    {
        public ShiftLogHeaderData Header { get; set; } = new();
        public ShiftSettlementTotalsDto Totals { get; set; } = new();
        public List<ShiftSettlementOrderTypeBreakdownDto> OrderTypeBreakdown { get; set; } = new();
        public List<ShiftSettlementDriverSummaryDto> Drivers { get; set; } = new();
    }

    private sealed class ShiftLogOrderItemRow
    {
        public int OrderId { get; set; }
        public ShiftLogOrderItemDto Item { get; set; } = new();
    }
}
