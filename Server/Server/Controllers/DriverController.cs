using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
// Performatized Approved By Visiliki: required for AnyAsync in validations
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using System.Text.Json;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Controllers;


[Route("api/[controller]")]
[ApiController]
[Authorize (Roles = "Admin,SuperAdmin")]
public class DriverController : ControllerBase
{

    protected AppDbContext db;
    protected IDriversRepo driversRepo;
    protected IOrdersRepo ordersRepo;
    protected IPrintingQueueRepo printingQueueRepo;


    public DriverController(
        AppDbContext _db,
        IDriversRepo _driversRepo,
        IOrdersRepo _ordersRepo,
        IPrintingQueueRepo _printingQueueRepo)
    {
        db = _db;
        driversRepo = _driversRepo;
        ordersRepo = _ordersRepo;
        printingQueueRepo = _printingQueueRepo;
    }


    // ####DriversManagement Page 

    [HttpPost("DriverManagement/AddDriver")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> AddDriver([FromBody] AddDriverDto driverDto)
    {
        // Performatized Approved By Visiliki: normalize inputs to avoid duplicate identities
        var normalizedName = driverDto.Name?.Trim();
        var normalizedPhone = driverDto.PhoneNumber?.Trim();

        if (string.IsNullOrWhiteSpace(normalizedName))
        {
            return BadRequest("Driver name cannot be empty.");
        }

        if (string.IsNullOrWhiteSpace(normalizedPhone))
        {
            return BadRequest("Driver phone number cannot be empty.");
        }

        var phoneExists = await db.Drivers
            .AsNoTracking()
            .AnyAsync(d => d.Phone == normalizedPhone);

        if (phoneExists)
        {
            return BadRequest("Driver phone number already exists.");
        }

        var driver = new Driver
        {
            Name = normalizedName,
            Phone = normalizedPhone,
            IsActive = true,
            DriverStatusId = 1 
        };

        try
        {
            await driversRepo.AddEntityMethod(driver);
            await driversRepo.SaveChangesMethod();

        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while adding the driver.");
        }

        return Ok(driver.Id);
    }


    [HttpPut("DriverManagement/UpdateDriver/{id}")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> UpdateDriver(int id, [FromBody] UpdateDriverDto driverDto)
    {
        var driver = await driversRepo.GetByIdMethod(id);
        if (driver == null)
        {
            return NotFound();
        }

        // Performatized Approved By Visiliki: normalize inputs to avoid duplicate identities
        var normalizedName = driverDto.Name?.Trim();
        var normalizedPhone = driverDto.PhoneNumber?.Trim();

        if(string.IsNullOrEmpty(normalizedName) || string.IsNullOrWhiteSpace(normalizedName))
        {
            return BadRequest("Driver name cannot be empty.");
        }

        if(string.IsNullOrEmpty(normalizedPhone) || string.IsNullOrWhiteSpace(normalizedPhone))
        {
            return BadRequest("Driver phone number cannot be empty.");
        }

        var phoneExists = await db.Drivers
            .AsNoTracking()
            .AnyAsync(d => d.Phone == normalizedPhone && d.Id != id);

        if (phoneExists)
        {
            return BadRequest("Driver phone number already exists.");
        }

        driver.Name = normalizedName;
        driver.Phone = normalizedPhone;

        try
        {
            await driversRepo.SaveChangesMethod();
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while updating the driver.");
        }

        return Ok();
    }


    // Change state of a specific driver (active/inactive)
    [HttpPatch("DriverManagement/ChangeDriverStatus/{id}")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> ChangeDriverStatus(int id)
    {
        var driver = await driversRepo.GetByIdMethod(id);
        if (driver == null)
        {
            return NotFound();
        }

        if (driver.IsActive)
        {
            var hasActiveOrders = await db.Orders
                .AsNoTracking()
                .AnyAsync(o =>
                    o.DriverId == id &&
                    o.OrderTypeId == (int)OrderTypeEnum.Delivery &&
                    o.OrderStatusId != (int)OrderStatusEnum.Delivered &&
                    o.OrderStatusId != (int)OrderStatusEnum.Cancelled);

            if (hasActiveOrders)
            {
                return BadRequest("Driver cannot be deactivated while assigned to active orders.");
            }
        }

        driver.IsActive = !driver.IsActive;
        driver.DriverStatusId = driver.IsActive
            ? (int)DriverStatusEnum.Available
            : (int)DriverStatusEnum.Inactive;

        try
        {
            await driversRepo.SaveChangesMethod();
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while changing the driver's status.");
        }

        return Ok("Driver status updated successfully.");
    }
    

    // Drivers List Section ------
    // Drivers List
    [HttpGet("DriverManagement/GetAllDriversList")]
    public async Task<ActionResult> GetAllDriversList()
    {
        var result = await driversRepo.GetAllDriversListCustom();
        if (result == null)
        {
            return NotFound();
        }
        return Ok(result);
    }


    // When u click on the eye button to view driver details
    [HttpGet("DriverManagement/{Driverid}")]
    public async Task<ActionResult> GetDriverDetailsWithOrders(int Driverid)
    {
        var result = await driversRepo.GetDriverOrderDetailsAndSettlements(Driverid);
        if (result == null)
        {
            return NotFound();
        }
        return Ok(result);
    }



    // Settlements of Accounts Section ------
    // Total Unsettled Money Card
    [HttpGet("DriverManagement/UnsettledMoney")]
    public async Task<ActionResult> GetTotalUnsettledMoney()
    {
        var result = await driversRepo.GetTotalUnsettledMoneySection();
        if (result == null)
        {
            return NotFound();
        }
        return Ok(result);
    }



    // Drivers with Unsettled Money List
    [HttpGet("DriverManagement/DriversWithUnsettledMoney")]
    public async Task<ActionResult> GetDriversWithUnsettledMoney()
    {
        var result = await driversRepo.GetDriversWithUnsettledMoney();
        if (result == null)
        {
            return NotFound();
        }
        return Ok(result);
    }


    // Driver's Shifts with Unsettled Orders
    [HttpGet("DriverManagement/DriverShiftsWithUnsettledOrders/{DriverId}")]
    public async Task<ActionResult> GetDriverShiftsWithUnsettledOrders(int DriverId)
    {
        var result = await driversRepo.GetDriverShiftsWithUnsettledOrders(DriverId);
        if (result == null)
        {
            return NotFound();
        }
        return Ok(result);
    }


    // Settle Orders of a specific Driver
    [HttpPost("DriverManagement/SettleDriver")]
    public async Task<ActionResult> SettleDriver([FromBody] SettleOrdersDto dto)
    {
        if (dto == null)
        {
            return BadRequest("Invalid settle request.");
        }

        var adminId = User.GetCurrentUserId();
        if (adminId <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        var isValidDriver = await driversRepo.IsValidDriver(dto.DriverId);
        if (!isValidDriver)
        {
            return BadRequest("Invalid driver ID.");
        }
        int DriverId = dto.DriverId;

        List<int> orderIds = dto.OrderIds?
            .Where(id => id > 0)
            .Distinct()
            .ToList() ?? new List<int>();

        if (orderIds.Count == 0)
        {
            return BadRequest("OrderIds are required.");
        }

        var isDone = await ordersRepo.SettleOrdersOfDriver(DriverId, adminId, orderIds);
        if (!isDone)
        {
            return BadRequest("Failed to settle the driver's orders.");
        }

        try
        {
            await EnqueueDriverSettlementReceipt(DriverId, adminId, orderIds);
        }
        catch
        {
            return Ok("Driver's orders settled successfully.");
        }

        return Ok("Driver's orders settled successfully.");


    }

    private async Task EnqueueDriverSettlementReceipt(int driverId, int adminId, List<int> orderIds)
    {
        var settledOrders = await db.Orders
            .AsNoTracking()
            .Where(o =>
                orderIds.Contains(o.Id) &&
                o.DriverId == driverId &&
                o.SettlementId != null)
            .Select(o => new DriverSettlementOrderData
            {
                OrderId = o.Id,
                SettlementId = o.SettlementId!.Value,
                OrderNumber = o.OrderNumber,
                CustomerName = o.Customer != null ? o.Customer.Name : "No Customer",
                DeliveryFee = o.DeliveryFee,
                AmountWithoutDelivery = o.SubTotal,
                AmountWithDelivery = o.TotalAmount
            })
            .ToListAsync();

        if (settledOrders.Count != orderIds.Count)
        {
            throw new InvalidOperationException("Some settled orders could not be loaded for receipt printing.");
        }

        var distinctSettlementIds = settledOrders
            .Select(o => o.SettlementId)
            .Distinct()
            .ToList();

        if (distinctSettlementIds.Count != 1)
        {
            throw new InvalidOperationException("Selected orders are not linked to a single settlement.");
        }

        var settlementId = distinctSettlementIds[0];

        var settlementHeader = await db.Settlements
            .AsNoTracking()
            .Where(s => s.Id == settlementId)
            .Select(s => new DriverSettlementHeaderData
            {
                SettlementId = s.Id,
                DriverName = s.Driver.Name,
                SettledBy = s.Admin.Username,
                SettledAt = s.SettledAt
            })
            .FirstOrDefaultAsync();

        if (settlementHeader == null)
        {
            throw new InvalidOperationException("Settlement header could not be loaded for receipt printing.");
        }

        var orderedDetails = settledOrders
            .OrderBy(o => o.OrderId)
            .ToList();

        var totalWithDelivery = orderedDetails.Sum(o => o.AmountWithDelivery);
        var totalWithoutDelivery = orderedDetails.Sum(o => o.AmountWithoutDelivery);
        var totalDeliveryFees = orderedDetails.Sum(o => o.DeliveryFee);
        var orderCount = orderedDetails.Count;

        var printableText = BuildDriverSettlementPrintableText(
            settlementHeader,
            orderedDetails,
            orderCount,
            totalWithDelivery,
            totalWithoutDelivery,
            totalDeliveryFees);

        var payloadJson = JsonSerializer.Serialize(new
        {
            ReceiptType = "DriverSettlementTicket",
            settlementHeader.SettlementId,
            settlementHeader.DriverName,
            settlementHeader.SettledBy,
            settlementHeader.SettledAt,
            OrderCount = orderCount,
            TotalAmountWithDelivery = totalWithDelivery,
            TotalAmountWithoutDelivery = totalWithoutDelivery,
            TotalDeliveryFees = totalDeliveryFees,
            Orders = orderedDetails.Select(o => new
            {
                o.OrderNumber,
                o.CustomerName,
                o.DeliveryFee,
                AmountWithoutDelivery = o.AmountWithoutDelivery,
                AmountWithDelivery = o.AmountWithDelivery
            }),
            PrintableText = printableText
        });

        await printingQueueRepo.EnqueuePrintingRequest(new EnqueuePrintingRequestDto
        {
            RequestedById = adminId,
            PayloadJson = payloadJson,
            Copies = 1,
            MaxTries = 3
        });
    }

    private static string BuildDriverSettlementPrintableText(
        DriverSettlementHeaderData header,
        IReadOnlyList<DriverSettlementOrderData> orders,
        int orderCount,
        decimal totalWithDelivery,
        decimal totalWithoutDelivery,
        decimal totalDeliveryFees)
    {
        const string separator = "----------------------------------------";
        var lines = new List<string>();

        AppendTextLogo(lines);
        lines.Add("مطعم رسلان");
        lines.Add("إيصال تصفية حساب طيار");
        lines.Add(separator);
        lines.Add($"رقم التصفية: {header.SettlementId}");
        lines.Add("اسم الطيار");
        lines.Add($"*** {header.DriverName} ***");
        lines.Add($"المسؤول عن التصفية: {header.SettledBy}");
        lines.Add($"تاريخ التصفية: {header.SettledAt:yyyy-MM-dd}");
        lines.Add($"وقت التصفية: {header.SettledAt:HH:mm:ss}");
        lines.Add($"عدد الطلبات: {orderCount}");
        lines.Add(separator);
        lines.Add("المبلغ المطلوب من الطيار");
        lines.Add($"*** {FormatAmount(totalWithoutDelivery)} EGP ***");
        lines.Add(separator);
        lines.Add("تفاصيل الطلبات");
        lines.Add("م | رقم الطلب | بدون توصيل | توصيل | الإجمالي");
        lines.Add(separator);

        var index = 1;
        foreach (var order in orders)
        {
            lines.Add(
                $"{index} | {order.OrderNumber} | " +
                $"{FormatAmount(order.AmountWithoutDelivery)} | " +
                $"{FormatAmount(order.DeliveryFee)} | " +
                $"{FormatAmount(order.AmountWithDelivery)}");
            index++;
        }

        lines.Add(separator);
        lines.Add("الملخص");
        lines.Add(separator);
        lines.Add($"إجمالي المبالغ شامل التوصيل: {FormatAmount(totalWithDelivery)} EGP");
        lines.Add($"إجمالي رسوم التوصيل: {FormatAmount(totalDeliveryFees)} EGP");
        lines.Add($"المبلغ المطلوب تحصيله من الطيار: {FormatAmount(totalWithoutDelivery)} EGP");
        lines.Add(separator);
        lines.Add("تم الإنشاء بواسطة نظام إدارة مطعم رسلان");

        return string.Join(Environment.NewLine, lines);
    }

    private static void AppendTextLogo(List<string> lines)
    {
        lines.Add("========================================");
        lines.Add("              RASLAN");
        lines.Add("              رسلان");
        lines.Add("========================================");
    }

    private static string FormatAmount(decimal amount)
    {
        return amount.ToString("0.00", CultureInfo.InvariantCulture);
    }

    private sealed class DriverSettlementHeaderData
    {
        public int SettlementId { get; set; }
        public string DriverName { get; set; } = string.Empty;
        public string SettledBy { get; set; } = string.Empty;
        public DateTime SettledAt { get; set; }
    }

    private sealed class DriverSettlementOrderData
    {
        public int OrderId { get; set; }
        public int SettlementId { get; set; }
        public string OrderNumber { get; set; } = string.Empty;
        public string CustomerName { get; set; } = string.Empty;
        public decimal DeliveryFee { get; set; }
        public decimal AmountWithoutDelivery { get; set; }
        public decimal AmountWithDelivery { get; set; }
    }
}
