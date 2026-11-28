using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Data;
using System.Globalization;
using System.Text;
using System.Text.Json;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Controllers;

[Route("api/[controller]")]
[ApiController]
[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
public class ShiftController : ControllerBase
{
    protected AppDbContext db;
    protected IShiftRepo shiftRepo;
    protected IPrintingQueueRepo printingQueueRepo;
    protected ITimeService timeService;
    public ShiftController(
        AppDbContext _db,
        IShiftRepo _shiftRepo,
        IPrintingQueueRepo _printingQueueRepo,
        ITimeService _timeService)
    {
        db = _db;
        shiftRepo = _shiftRepo;
        printingQueueRepo = _printingQueueRepo;
        timeService = _timeService;
    }



    [HttpGet("GetCurrentShiftInfo")]
    public async Task<IActionResult> GetCurrentShiftInfo()
    {
        var currentShift = await shiftRepo.IsShiftOpen();
        return Ok(currentShift);
    }




    [HttpPost("OpenShift")]
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> OpenShift()
    {
        var userId = User.GetCurrentUserId();
        if (userId <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        try
        {
            var currentShift = await db.Shifts
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.IsOpen && s.ClosedAt == null);

            if (currentShift != null)
            {
                await transaction.RollbackAsync();
                return BadRequest("Shift already open, close it first");
            }

            var nextShiftNumber = (await db.Shifts.MaxAsync(s => (int?)s.ShiftNumber) ?? 0) + 1;
            var newShift = new Shift
            {
                ShiftNumber = nextShiftNumber,
                OpenedByUserId = userId,
                OpenedAt = timeService.EgyptNow(),
                IsOpen = true
            };

            await db.Shifts.AddAsync(newShift);
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            return Ok(newShift.Id);
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync();
            return BadRequest("Shift already open, close it first");
        }
    }




    [HttpPost("CloseShift")]
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> CloseShift(
        int shiftId,
        bool includeDriverPerformance = false,
        bool includeOrderDetails = false)
    {
        var userId = User.GetCurrentUserId();
        if (userId <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var currentShift = await db.Shifts.FirstOrDefaultAsync(s => s.Id == shiftId);
        if (currentShift == null)
        {
            await transaction.RollbackAsync();
            return NotFound("Shift not found.");
        }

        if (currentShift.ClosedByUserId != null || currentShift.IsOpen == false)
        {
            await transaction.RollbackAsync();
            return BadRequest("The shift is already closed");
        }

        var unsettledDeliveryOrdersCount = await GetUnsettledDeliveryOrdersCountAsync(shiftId);
        if (unsettledDeliveryOrdersCount > 0)
        {
            var unsettledDeliveryOrders = await GetUnsettledDeliveryOrdersAsync(shiftId, 20);
            await transaction.RollbackAsync();
            return Conflict(new
            {
                Message = "لا يمكن تصفية الوردية قبل إنهاء جميع طلبات الدليفري (Delivered أو Cancelled فقط).",
                UnsettledDeliveryOrdersCount = unsettledDeliveryOrdersCount,
                UnsettledDeliveryOrders = unsettledDeliveryOrders
            });
        }

        var closedAt = timeService.EgyptNow();
        currentShift.ClosedAt = closedAt;
        currentShift.ClosedByUserId = userId;
        currentShift.IsOpen = false;
        await db.SaveChangesAsync();
        await transaction.CommitAsync();

        try
        {
            await EnqueueShiftClosingReceipt(
                shiftId,
                userId,
                includeDriverPerformance,
                includeOrderDetails);
        }
        catch
        {
            return Ok("Shift closed successfully");
        }

        return Ok("Shift closed successfully");
    }

    [HttpGet("GetShiftSettlementPreview")]
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> GetShiftSettlementPreview(
        int shiftId,
        bool includeOrderDetails = true,
        int maxBlockingOrders = 50)
    {
        var currentShift = await shiftRepo.GetByIdMethod(shiftId);
        if (currentShift == null)
        {
            return NotFound("Shift not found.");
        }

        if (currentShift.ClosedByUserId != null || currentShift.IsOpen == false)
        {
            return BadRequest("The shift is already closed");
        }

        if (maxBlockingOrders < 1)
        {
            maxBlockingOrders = 1;
        }
        else if (maxBlockingOrders > 200)
        {
            maxBlockingOrders = 200;
        }

        var receiptData = await LoadShiftClosingReceiptDataAsync(shiftId, includeOrderDetails);
        var unsettledDeliveryOrdersCount = await GetUnsettledDeliveryOrdersCountAsync(shiftId);
        var unsettledDeliveryOrders = await GetUnsettledDeliveryOrdersAsync(shiftId, maxBlockingOrders);

        var preview = new ShiftSettlementPreviewDto
        {
            GeneratedAt = timeService.EgyptNow(),
            CanSettle = unsettledDeliveryOrdersCount == 0,
            UnsettledDeliveryOrdersCount = unsettledDeliveryOrdersCount,
            BlockingReason = unsettledDeliveryOrdersCount > 0
                ? "يوجد طلبات دليفري لم تصل لحالة Delivered أو Cancelled."
                : null,
            Header = new ShiftSettlementHeaderDto
            {
                ShiftId = receiptData.Header.ShiftId,
                ShiftNumber = receiptData.Header.ShiftNumber,
                OpenedAt = receiptData.Header.OpenedAt,
                ClosedAt = receiptData.Header.ClosedAt,
                OpenedBy = receiptData.Header.OpenedBy,
                ClosedBy = receiptData.Header.ClosedBy
            },
            Totals = new ShiftSettlementTotalsDto
            {
                TotalOrdersCount = receiptData.Totals.TotalOrdersCount,
                CancelledOrdersCount = receiptData.Totals.CancelledOrdersCount,
                FinancialOrdersCount = receiptData.Totals.FinancialOrdersCount,
                TotalWithoutDelivery = receiptData.Totals.TotalWithoutDelivery,
                TotalDeliveryFees = receiptData.Totals.TotalDeliveryFees,
                TotalWithDelivery = receiptData.Totals.TotalWithDelivery
            },
            OrderTypeBreakdown = receiptData.OrderTypeBreakdown
                .Select(x => new ShiftSettlementOrderTypeBreakdownDto
                {
                    OrderTypeId = x.OrderTypeId,
                    OrderTypeName = x.OrderTypeName,
                    OrdersCount = x.OrdersCount,
                    CancelledOrdersCount = x.CancelledOrdersCount,
                    FinancialOrdersCount = x.FinancialOrdersCount,
                    TotalWithoutDelivery = x.TotalWithoutDelivery,
                    TotalDeliveryFees = x.TotalDeliveryFees,
                    TotalWithDelivery = x.TotalWithDelivery
                })
                .ToList(),
            Drivers = receiptData.Drivers
                .Select(x => new ShiftSettlementDriverSummaryDto
                {
                    DriverId = x.DriverId,
                    DriverName = x.DriverName,
                    DeliveredOrdersCount = x.DeliveredOrdersCount,
                    TotalWithoutDelivery = x.TotalWithoutDelivery,
                    TotalDeliveryFees = x.TotalDeliveryFees,
                    TotalWithDelivery = x.TotalWithDelivery
                })
                .ToList(),
            Orders = receiptData.ActiveOrders
                .Select(x => new ShiftSettlementOrderDetailDto
                {
                    OrderId = x.OrderId,
                    OrderNumber = x.OrderNumber,
                    OrderTypeName = x.OrderTypeName,
                    AmountWithoutDelivery = x.AmountWithoutDelivery,
                    DeliveryFee = x.DeliveryFee,
                    AmountWithDelivery = x.AmountWithDelivery
                })
                .ToList(),
            CancelledOrders = receiptData.CancelledOrders
                .Select(x => new ShiftSettlementOrderDetailDto
                {
                    OrderId = x.OrderId,
                    OrderNumber = x.OrderNumber,
                    OrderTypeName = x.OrderTypeName,
                    AmountWithoutDelivery = x.AmountWithoutDelivery,
                    DeliveryFee = x.DeliveryFee,
                    AmountWithDelivery = x.AmountWithDelivery
                })
                .ToList(),
            UnsettledDeliveryOrders = unsettledDeliveryOrders
                .Select(x => new ShiftSettlementUnsettledDeliveryOrderDto
                {
                    OrderId = x.OrderId,
                    OrderNumber = x.OrderNumber,
                    OrderStatusId = x.OrderStatusId,
                    OrderStatusName = x.OrderStatusName,
                    DriverId = x.DriverId,
                    DriverName = x.DriverName
                })
                .ToList()
        };

        return Ok(preview);
    }

    [HttpGet("GetShiftLogPaginated")]
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> GetShiftLogPaginated([FromQuery] GetShiftLogQueryDto query)
    {
        if (query.ShiftNumber.HasValue && query.ShiftNumber.Value <= 0)
        {
            return BadRequest("ShiftNumber must be greater than zero.");
        }

        var result = await shiftRepo.GetShiftLogPaginated(query);
        return Ok(result);
    }

    [HttpGet("GetShiftLogDetails")]
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> GetShiftLogDetails(int shiftId, bool includeOrderItems = false)
    {
        if (shiftId <= 0)
        {
            return BadRequest("Shift id must be greater than zero.");
        }

        var result = await shiftRepo.GetShiftLogDetails(shiftId, includeOrderItems);
        if (result == null)
        {
            return NotFound("Shift not found.");
        }

        return Ok(result);
    }

    [HttpDelete("DeleteClosedShift/{shiftId:int}")]
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "SuperAdmin")]
    public async Task<IActionResult> DeleteClosedShift(int shiftId)
    {
        if (shiftId <= 0)
        {
            return BadRequest("Shift id must be greater than zero.");
        }

        var shift = await db.Shifts
            .AsNoTracking()
            .Where(item => item.Id == shiftId)
            .Select(item => new { item.IsOpen, item.ClosedAt })
            .FirstOrDefaultAsync();

        if (shift == null)
        {
            return NotFound("Shift not found.");
        }

        if (shift.IsOpen || shift.ClosedAt == null)
        {
            return Conflict("The current or open shift cannot be deleted.");
        }

        var result = await shiftRepo.DeleteClosedShiftHistory(shiftId);
        return Ok(result);
    }

    [HttpDelete("DeleteAllClosedShifts")]
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "SuperAdmin")]
    public async Task<IActionResult> DeleteAllClosedShifts()
    {
        var result = await shiftRepo.DeleteClosedShiftHistory();
        return Ok(result);
    }

    private async Task EnqueueShiftClosingReceipt(
        int shiftId,
        int requestedById,
        bool includeDriverPerformance,
        bool includeOrderDetails)
    {
        var receiptData = await LoadShiftClosingReceiptDataAsync(shiftId, includeOrderDetails);
        var printableText = BuildShiftClosingPrintableText(
            receiptData.Header,
            receiptData.Totals,
            receiptData.OrderTypeBreakdown,
            receiptData.Drivers,
            receiptData.ActiveOrders,
            receiptData.CancelledOrders,
            includeDriverPerformance,
            includeOrderDetails);

        var payloadJson = JsonSerializer.Serialize(new
        {
            ReceiptType = "ShiftClosingTicket",
            Header = receiptData.Header,
            Totals = receiptData.Totals,
            OrderTypeBreakdown = receiptData.OrderTypeBreakdown,
            IncludeDriverPerformance = includeDriverPerformance,
            Drivers = includeDriverPerformance ? receiptData.Drivers : new List<ShiftDriverSummaryData>(),
            IncludeOrderDetails = includeOrderDetails,
            Orders = includeOrderDetails ? receiptData.ActiveOrders : new List<ShiftOrderDetailData>(),
            CancelledOrders = includeOrderDetails ? receiptData.CancelledOrders : new List<ShiftCancelledOrderData>(),
            PrintableText = printableText
        });

        await printingQueueRepo.EnqueuePrintingRequest(new EnqueuePrintingRequestDto
        {
            RequestedById = requestedById,
            PayloadJson = payloadJson,
            Copies = 1,
            MaxTries = 3
        });
    }

    private async Task<ShiftClosingReceiptData> LoadShiftClosingReceiptDataAsync(int shiftId, bool includeOrderDetails)
    {
        const int cancelledStatusId = (int)OrderStatusEnum.Cancelled;
        const int deliveredStatusId = (int)OrderStatusEnum.Delivered;
        const int deliveryTypeId = (int)OrderTypeEnum.Delivery;

        var shiftHeader = await db.Shifts
            .AsNoTracking()
            .Where(s => s.Id == shiftId)
            .Select(s => new ShiftClosingHeaderData
            {
                ShiftId = s.Id,
                ShiftNumber = s.ShiftNumber,
                OpenedAt = s.OpenedAt,
                ClosedAt = s.ClosedAt,
                IsOpen = s.IsOpen,
                OpenedBy = s.OpenedByUser.Username,
                ClosedBy = s.ClosedByUser != null ? s.ClosedByUser.Username : "Unknown"
            })
            .FirstOrDefaultAsync();

        if (shiftHeader == null)
        {
            throw new InvalidOperationException("Shift data not found.");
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

        var totals = new ShiftClosingTotalsData
        {
            TotalOrdersCount = totalsRaw?.TotalOrdersCount ?? 0,
            CancelledOrdersCount = totalsRaw?.CancelledOrdersCount ?? 0,
            FinancialOrdersCount = totalsRaw?.FinancialOrdersCount ?? 0,
            TotalWithoutDelivery = totalsRaw?.TotalWithoutDelivery ?? 0m,
            TotalDeliveryFees = totalsRaw?.TotalDeliveryFees ?? 0m,
            TotalWithDelivery = totalsRaw?.TotalWithDelivery ?? 0m
        };

        var orderTypeBreakdown = await shiftOrdersQuery
            .GroupBy(o => new { o.OrderTypeId, OrderTypeName = o.OrderType.Name })
            .Select(g => new ShiftOrderTypeBreakdownData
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

        var deliveredDrivers = await shiftOrdersQuery
            .Where(o =>
                o.DriverId != null &&
                o.OrderTypeId == deliveryTypeId &&
                o.OrderStatusId == deliveredStatusId)
            .GroupBy(o => new { DriverId = o.DriverId!.Value, DriverName = o.Driver!.Name })
            .Select(g => new ShiftDriverSummaryData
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

        List<ShiftOrderDetailData> activeOrders = new();
        List<ShiftCancelledOrderData> cancelledOrders = new();

        if (includeOrderDetails)
        {
            activeOrders = await shiftOrdersQuery
                .Where(o => o.OrderStatusId != cancelledStatusId)
                .OrderBy(o => o.Id)
                .Select(o => new ShiftOrderDetailData
                {
                    OrderId = o.Id,
                    OrderNumber = o.OrderNumber,
                    OrderTypeName = o.OrderType.Name,
                    AmountWithoutDelivery = o.SubTotal,
                    DeliveryFee = o.DeliveryFee,
                    AmountWithDelivery = o.TotalAmount
                })
                .ToListAsync();

            cancelledOrders = await shiftOrdersQuery
                .Where(o => o.OrderStatusId == cancelledStatusId)
                .OrderBy(o => o.Id)
                .Select(o => new ShiftCancelledOrderData
                {
                    OrderId = o.Id,
                    OrderNumber = o.OrderNumber,
                    OrderTypeName = o.OrderType.Name,
                    AmountWithoutDelivery = o.SubTotal,
                    DeliveryFee = o.DeliveryFee,
                    AmountWithDelivery = o.TotalAmount
                })
                .ToListAsync();
        }

        return new ShiftClosingReceiptData
        {
            Header = shiftHeader,
            Totals = totals,
            OrderTypeBreakdown = orderTypeBreakdown,
            Drivers = deliveredDrivers,
            ActiveOrders = activeOrders,
            CancelledOrders = cancelledOrders
        };
    }

    private async Task<int> GetUnsettledDeliveryOrdersCountAsync(int shiftId)
    {
        const int deliveryTypeId = (int)OrderTypeEnum.Delivery;
        const int deliveredStatusId = (int)OrderStatusEnum.Delivered;
        const int cancelledStatusId = (int)OrderStatusEnum.Cancelled;

        return await db.Orders
            .AsNoTracking()
            .Where(o =>
                o.ShiftId == shiftId &&
                o.OrderTypeId == deliveryTypeId &&
                o.OrderStatusId != deliveredStatusId &&
                o.OrderStatusId != cancelledStatusId)
            .CountAsync();
    }

    private async Task<List<ShiftUnsettledDeliveryOrderData>> GetUnsettledDeliveryOrdersAsync(int shiftId, int take)
    {
        const int deliveryTypeId = (int)OrderTypeEnum.Delivery;
        const int deliveredStatusId = (int)OrderStatusEnum.Delivered;
        const int cancelledStatusId = (int)OrderStatusEnum.Cancelled;

        return await db.Orders
            .AsNoTracking()
            .Where(o =>
                o.ShiftId == shiftId &&
                o.OrderTypeId == deliveryTypeId &&
                o.OrderStatusId != deliveredStatusId &&
                o.OrderStatusId != cancelledStatusId)
            .OrderBy(o => o.Id)
            .Take(take)
            .Select(o => new ShiftUnsettledDeliveryOrderData
            {
                OrderId = o.Id,
                OrderNumber = o.OrderNumber,
                OrderStatusId = o.OrderStatusId,
                OrderStatusName = o.OrderStatus.Name,
                DriverId = o.DriverId,
                DriverName = o.Driver != null ? o.Driver.Name : "-"
            })
            .ToListAsync();
    }

    private static string BuildShiftClosingPrintableText(
        ShiftClosingHeaderData header,
        ShiftClosingTotalsData totals,
        IReadOnlyList<ShiftOrderTypeBreakdownData> orderTypeBreakdown,
        IReadOnlyList<ShiftDriverSummaryData> drivers,
        IReadOnlyList<ShiftOrderDetailData> activeOrders,
        IReadOnlyList<ShiftCancelledOrderData> cancelledOrders,
        bool includeDriverPerformance,
        bool includeOrderDetails)
    {
        const string separator = "----------------------------------------";
        var sb = new StringBuilder(4096);

        AppendTextLogo(sb);
        sb.AppendLine("مطعم رسلان");
        sb.AppendLine("إيصال ملخص إغلاق الوردية");
        sb.AppendLine(separator);
        sb.AppendLine($"رقم الوردية: {header.ShiftNumber}");
        sb.AppendLine($"تاريخ/وقت الفتح: {header.OpenedAt:yyyy-MM-dd HH:mm:ss}");
        sb.AppendLine($"تاريخ/وقت الإغلاق: {(header.ClosedAt.HasValue ? header.ClosedAt.Value.ToString("yyyy-MM-dd HH:mm:ss") : "غير متاح")}");
        sb.AppendLine($"تم الفتح بواسطة: {header.OpenedBy}");
        sb.AppendLine($"تم الإغلاق بواسطة: {header.ClosedBy}");

        sb.AppendLine();
        sb.AppendLine(separator);
        sb.AppendLine("الملخص العام");
        sb.AppendLine(separator);
        sb.AppendLine($"إجمالي عدد الطلبات: {totals.TotalOrdersCount}");
        sb.AppendLine($"عدد الطلبات الملغاة: {totals.CancelledOrdersCount}");
        sb.AppendLine($"عدد الطلبات المحتسبة ماليًا: {totals.FinancialOrdersCount}");

        sb.AppendLine();
        sb.AppendLine(separator);
        sb.AppendLine("تفصيل حسب نوع الطلب");
        sb.AppendLine(separator);
        if (orderTypeBreakdown.Count == 0)
        {
            sb.AppendLine("لا توجد طلبات في هذه الوردية.");
        }
        else
        {
            foreach (var row in orderTypeBreakdown)
            {
                sb.AppendLine($"النوع: {row.OrderTypeName}");
                sb.AppendLine($"  إجمالي عدد الطلبات: {row.OrdersCount}");
                sb.AppendLine($"  عدد الطلبات الملغاة: {row.CancelledOrdersCount}");
                sb.AppendLine($"  عدد الطلبات المحتسبة ماليًا: {row.FinancialOrdersCount}");
                sb.AppendLine($"  الإجمالي بدون توصيل: {FormatAmount(row.TotalWithoutDelivery)} EGP");
                sb.AppendLine($"  رسوم التوصيل: {FormatAmount(row.TotalDeliveryFees)} EGP");
                sb.AppendLine($"  الإجمالي مع التوصيل: {FormatAmount(row.TotalWithDelivery)} EGP");
                sb.AppendLine(separator);
            }
        }

        if (includeDriverPerformance)
        {
            sb.AppendLine();
            sb.AppendLine(separator);
            sb.AppendLine("أداء الطيارين");
            sb.AppendLine(separator);
            if (drivers.Count == 0)
            {
                sb.AppendLine("لا توجد طلبات دليفري مُسلّمة للطيارين.");
            }
            else
            {
                sb.AppendLine("الطيار | طلبات | بدون توصيل | توصيل | الإجمالي");
                sb.AppendLine(separator);
                foreach (var driver in drivers)
                {
                    sb.AppendLine(
                        $"{driver.DriverName} | {driver.DeliveredOrdersCount} | " +
                        $"{FormatAmount(driver.TotalWithoutDelivery)} | " +
                        $"{FormatAmount(driver.TotalDeliveryFees)} | " +
                        $"{FormatAmount(driver.TotalWithDelivery)}");
                }
            }
        }

        if (includeOrderDetails)
        {
            sb.AppendLine();
            sb.AppendLine(separator);
            sb.AppendLine("تفاصيل الطلبات (بدون الملغى)");
            sb.AppendLine(separator);
            if (activeOrders.Count == 0)
            {
                sb.AppendLine("لا توجد طلبات مالية.");
            }
            else
            {
                foreach (var order in activeOrders)
                {
                    sb.AppendLine(
                        $"{order.OrderNumber} | {order.OrderTypeName} | " +
                        $"الاجمالي:{FormatAmount(order.AmountWithDelivery)} | " +
                        $"رسوم التوصيل:{FormatAmount(order.DeliveryFee)} | " +
                        $"بدون رسوم التوصيل:{FormatAmount(order.AmountWithoutDelivery)}");
                }
            }
        }

        sb.AppendLine();
        sb.AppendLine(separator);
        sb.AppendLine("إجماليات الوردية");
        sb.AppendLine(separator);
        sb.AppendLine($"إجمالي القيمة بدون توصيل: {FormatAmount(totals.TotalWithoutDelivery)} EGP");
        sb.AppendLine($"إجمالي رسوم التوصيل: {FormatAmount(totals.TotalDeliveryFees)} EGP");
        sb.AppendLine($"إجمالي القيمة مع التوصيل: {FormatAmount(totals.TotalWithDelivery)} EGP");

        if (includeOrderDetails)
        {
            sb.AppendLine();
            sb.AppendLine(separator);
            sb.AppendLine($"الطلبات الملغاة ({cancelledOrders.Count})");
            sb.AppendLine(separator);
            if (cancelledOrders.Count == 0)
            {
                sb.AppendLine("لا توجد طلبات ملغاة.");
            }
            else
            {
                foreach (var order in cancelledOrders)
                {
                    sb.AppendLine(
                        $"{order.OrderNumber} | {order.OrderTypeName} | " +
                        $"الاجمالي:{FormatAmount(order.AmountWithDelivery)} | " +
                        $"رسوم التوصيل:{FormatAmount(order.DeliveryFee)} | " +
                        $"بدون رسوم التوصيل:{FormatAmount(order.AmountWithoutDelivery)}");
                }
            }
        }

        sb.AppendLine();
        sb.AppendLine("ملاحظة: الطلبات الملغاة مستبعدة من جميع الإجماليات المالية.");
        sb.AppendLine(separator);

        return sb.ToString();
    }

    private static void AppendTextLogo(StringBuilder sb)
    {
        sb.AppendLine("========================================");
        sb.AppendLine("              RASLAN");
        sb.AppendLine("              رسلان");
        sb.AppendLine("========================================");
    }
    private static string FormatAmount(decimal amount)
    {
        return amount.ToString("0.00", CultureInfo.InvariantCulture);
    }

    private sealed class ShiftClosingHeaderData
    {
        public int ShiftId { get; set; }
        public int ShiftNumber { get; set; }
        public DateTime OpenedAt { get; set; }
        public DateTime? ClosedAt { get; set; }
        public bool IsOpen { get; set; }
        public string OpenedBy { get; set; } = string.Empty;
        public string ClosedBy { get; set; } = string.Empty;
    }

    private sealed class ShiftClosingTotalsData
    {
        public int TotalOrdersCount { get; set; }
        public int CancelledOrdersCount { get; set; }
        public int FinancialOrdersCount { get; set; }
        public decimal TotalWithoutDelivery { get; set; }
        public decimal TotalDeliveryFees { get; set; }
        public decimal TotalWithDelivery { get; set; }
    }

    private sealed class ShiftOrderTypeBreakdownData
    {
        public int OrderTypeId { get; set; }
        public string OrderTypeName { get; set; } = string.Empty;
        public int OrdersCount { get; set; }
        public int CancelledOrdersCount { get; set; }
        public int FinancialOrdersCount { get; set; }
        public decimal TotalWithoutDelivery { get; set; }
        public decimal TotalDeliveryFees { get; set; }
        public decimal TotalWithDelivery { get; set; }
    }

    private sealed class ShiftDriverSummaryData
    {
        public int DriverId { get; set; }
        public string DriverName { get; set; } = string.Empty;
        public int DeliveredOrdersCount { get; set; }
        public decimal TotalWithoutDelivery { get; set; }
        public decimal TotalDeliveryFees { get; set; }
        public decimal TotalWithDelivery { get; set; }
    }

    private sealed class ShiftOrderDetailData
    {
        public int OrderId { get; set; }
        public string OrderNumber { get; set; } = string.Empty;
        public string OrderTypeName { get; set; } = string.Empty;
        public decimal AmountWithoutDelivery { get; set; }
        public decimal DeliveryFee { get; set; }
        public decimal AmountWithDelivery { get; set; }
    }

    private sealed class ShiftCancelledOrderData
    {
        public int OrderId { get; set; }
        public string OrderNumber { get; set; } = string.Empty;
        public string OrderTypeName { get; set; } = string.Empty;
        public decimal AmountWithoutDelivery { get; set; }
        public decimal DeliveryFee { get; set; }
        public decimal AmountWithDelivery { get; set; }
    }

    private sealed class ShiftUnsettledDeliveryOrderData
    {
        public int OrderId { get; set; }
        public string OrderNumber { get; set; } = string.Empty;
        public int OrderStatusId { get; set; }
        public string OrderStatusName { get; set; } = string.Empty;
        public int? DriverId { get; set; }
        public string DriverName { get; set; } = string.Empty;
    }

    private sealed class ShiftClosingReceiptData
    {
        public ShiftClosingHeaderData Header { get; set; } = new();
        public ShiftClosingTotalsData Totals { get; set; } = new();
        public List<ShiftOrderTypeBreakdownData> OrderTypeBreakdown { get; set; } = new();
        public List<ShiftDriverSummaryData> Drivers { get; set; } = new();
        public List<ShiftOrderDetailData> ActiveOrders { get; set; } = new();
        public List<ShiftCancelledOrderData> CancelledOrders { get; set; } = new();
    }
}
