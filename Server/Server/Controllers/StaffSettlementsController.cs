using System.Data;
using System.Globalization;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin,SuperAdmin")]
public class StaffSettlementsController : ControllerBase
{
    private readonly AppDbContext db;
    private readonly IPrintingQueueRepo printingQueueRepo;
    private readonly ITimeService timeService;

    public StaffSettlementsController(
        AppDbContext db,
        IPrintingQueueRepo printingQueueRepo,
        ITimeService timeService)
    {
        this.db = db;
        this.printingQueueRepo = printingQueueRepo;
        this.timeService = timeService;
    }

    [HttpGet("UnsettledGroups")]
    public async Task<IActionResult> GetUnsettledGroups()
    {
        var eligibleOrders = GetEligibleOrdersQuery();
        var groups = await eligibleOrders
            .GroupBy(order => new
            {
                order.ShiftId,
                order.Shift.ShiftNumber,
                order.UserId,
                order.User.Username,
                order.OrderTypeId,
                OrderTypeName = order.OrderType.Name
            })
            .Select(group => new StaffSettlementGroupDto
            {
                ShiftId = group.Key.ShiftId,
                ShiftNumber = group.Key.ShiftNumber,
                UserId = group.Key.UserId,
                Username = group.Key.Username,
                OrderTypeId = group.Key.OrderTypeId,
                OrderTypeName = group.Key.OrderTypeName,
                OrderCount = group.Count(),
                TotalAmount = group.Sum(order => order.SubTotal),
                FirstOrderAt = group.Min(order => order.CreatedAt),
                LastOrderAt = group.Max(order => order.CreatedAt)
            })
            .OrderByDescending(group => group.ShiftNumber)
            .ThenBy(group => group.OrderTypeId)
            .ThenBy(group => group.Username)
            .ToListAsync();

        return Ok(groups);
    }

    [HttpPost("Settle")]
    public async Task<IActionResult> Settle([FromBody] SettleStaffOrdersDto dto)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);
        if (!IsStaffOrderType(dto.OrderTypeId)) return BadRequest("Invalid order type.");

        var adminId = User.GetCurrentUserId();
        if (adminId <= 0) return Unauthorized("Invalid user token.");

        var settledByUsername = await db.Users
            .AsNoTracking()
            .Where(user => user.Id == adminId && user.IsActive)
            .Select(user => user.Username)
            .FirstOrDefaultAsync();
        if (string.IsNullOrWhiteSpace(settledByUsername))
        {
            return Unauthorized("Invalid user token.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        try
        {
            var orders = await GetEligibleOrdersQuery()
                .Where(order =>
                    order.ShiftId == dto.ShiftId &&
                    order.UserId == dto.UserId &&
                    order.OrderTypeId == dto.OrderTypeId)
                .Include(order => order.Shift)
                .Include(order => order.User)
                .OrderBy(order => order.CreatedAt)
                .ThenBy(order => order.Id)
                .ToListAsync();

            if (orders.Count == 0)
            {
                return Conflict("This account was already settled or no eligible orders remain.");
            }

            var totalAmount = orders.Sum(order => order.SubTotal);
            if (orders.Count != dto.ExpectedOrderCount || totalAmount != dto.ExpectedTotalAmount)
            {
                return Conflict(new
                {
                    Message = "The account changed after review. Refresh it before settling.",
                    CurrentOrderCount = orders.Count,
                    CurrentTotalAmount = totalAmount
                });
            }

            var settledAt = timeService.EgyptNow();
            var settlementReference = $"STAFF-{settledAt:yyyyMMddHHmmss}-{Guid.NewGuid():N}"[..34];
            var username = orders[0].User.Username;
            var shiftNumber = orders[0].Shift.ShiftNumber;
            var orderTypeName = ResolveOrderType(dto.OrderTypeId);

            var settlementLogs = orders
                .Select(order => new OrderActionLog
                {
                    OrderId = order.Id,
                    OrderNumberSnapshot = order.OrderNumber,
                    ActionTypeId = OrderActionActivityTypeEnum.StaffSettledOrder,
                    ActorUserId = adminId,
                    ActionOccuredAt = settledAt,
                    ShiftId = order.ShiftId,
                    MetadataJson = JsonSerializer.Serialize(new OrderActionLogMetadataSchema
                    {
                        OrderTypeId = order.OrderTypeId,
                        SubTotal = order.SubTotal,
                        TotalAmount = order.SubTotal,
                        SettlementReference = settlementReference,
                        StaffUserId = order.UserId,
                        StaffUsername = username
                    })
                })
                .ToList();

            await db.OrderActionLogs.AddRangeAsync(settlementLogs);

            await db.SaveChangesAsync();

            if (dto.PrintReceipt)
            {
                var payloadJson = JsonSerializer.Serialize(new
                {
                    ReceiptType = "StaffSettlementTicket",
                    SettlementReference = settlementReference,
                    ShiftNumber = shiftNumber,
                    UserId = dto.UserId,
                    Username = username,
                    OrderTypeId = dto.OrderTypeId,
                    OrderTypeName = orderTypeName,
                    SettledBy = settledByUsername,
                    SettledAt = settledAt,
                    FirstOrderAt = orders[0].CreatedAt,
                    LastOrderAt = orders[^1].CreatedAt,
                    OrderCount = orders.Count,
                    TotalAmount = totalAmount
                });

                await printingQueueRepo.EnqueuePrintingRequest(new EnqueuePrintingRequestDto
                {
                    RequestedById = adminId,
                    PayloadJson = payloadJson,
                    Copies = 1,
                    MaxTries = 3
                });
            }

            await transaction.CommitAsync();
            return Ok(new
            {
                SettlementReference = settlementReference,
                OrderCount = orders.Count,
                TotalAmount = totalAmount,
                ReceiptQueued = dto.PrintReceipt
            });
        }
        catch (InvalidOperationException)
        {
            await transaction.RollbackAsync();
            return BadRequest("The settlement could not be printed. Check the assigned printer.");
        }
        catch (Exception)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, "An error occurred while settling the staff account.");
        }
    }

    private IQueryable<Order> GetEligibleOrdersQuery()
    {
        return db.Orders
            .AsNoTracking()
            .Where(order =>
                ((order.OrderTypeId == (int)OrderTypeEnum.DineIn &&
                  order.User.Role.Name == "Cashier") ||
                 (order.OrderTypeId == (int)OrderTypeEnum.TakeAway &&
                  order.User.Role.Name == "TakeAway")) &&
                order.OrderStatusId != (int)OrderStatusEnum.Cancelled &&
                !db.OrderActionLogs.Any(log =>
                    log.OrderId == order.Id &&
                    log.ActionTypeId == OrderActionActivityTypeEnum.StaffSettledOrder));
    }

    private static bool IsStaffOrderType(int orderTypeId)
    {
        return orderTypeId == (int)OrderTypeEnum.DineIn ||
            orderTypeId == (int)OrderTypeEnum.TakeAway;
    }

    private static string ResolveOrderType(int orderTypeId)
    {
        return orderTypeId == (int)OrderTypeEnum.DineIn ? "صالة" : "تيك أواي";
    }
}
