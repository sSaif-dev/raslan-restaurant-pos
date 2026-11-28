using System.Xml;
using System.Text.Json;
using System.Globalization;
using System.Text.RegularExpressions;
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
[Authorize (Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
public class OrdersController : ControllerBase
{
    protected AppDbContext db;
    protected IOrdersRepo ordersRepo;
    protected IDriversRepo driversRepo;
    protected ISalesRepo salesRepo;
    protected IShiftRepo shiftRepo;
    protected IPrintingQueueRepo printingQueueRepo;
    protected ITimeService timeService;
    public OrdersController(
        AppDbContext _db,
        IOrdersRepo _ordersRepo,
        IDriversRepo _driversRepo,
        ISalesRepo _salesRepo,
        IShiftRepo _shiftRepo,
        IPrintingQueueRepo _printingQueueRepo,
        ITimeService _timeService)
    {
        db = _db;
        ordersRepo = _ordersRepo;
        driversRepo = _driversRepo;
        salesRepo = _salesRepo;
        shiftRepo = _shiftRepo;
        printingQueueRepo = _printingQueueRepo;
        timeService = _timeService;
    }

    // /api/Orders/EnqueueOrderReceipt
    [HttpPost("AddOrder")]
    public async Task<IActionResult> AddOrder(int orderType, AddOrderDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var userId = User.GetCurrentUserId();
        if (userId <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        var now = timeService.EgyptNow();

        var currentShift = await shiftRepo.IsShiftOpen();
        if (currentShift == null) return BadRequest("No shift open");

        if (orderType != (int)OrderTypeEnum.Delivery &&
            orderType != (int)OrderTypeEnum.TakeAway &&
            orderType != (int)OrderTypeEnum.DineIn)
            return NotFound("Invalid order type");

        if (!CanCreateOrderType(orderType))
            return Forbid();

        if (dto?.orderItems == null || dto.orderItems.Count == 0)
            return BadRequest("Order must contain at least one item.");

        if (dto.orderItems.Any(x => x.id <= 0 || x.quantity <= 0))
            return BadRequest("Invalid product id or quantity.");

        var isDelivery = orderType == (int)OrderTypeEnum.Delivery;

        // Delivery rules
        if (isDelivery)
        {
            // Performatized Approved By Visiliki: enforce explicit CustomerId for delivery orders
            if (!dto.CustomerId.HasValue || dto.CustomerId.Value <= 0)
                return BadRequest("CustomerId is required for delivery orders.");

            if (!dto.LocationId.HasValue || dto.LocationId.Value <= 0)
                return BadRequest("LocationId is required for delivery orders.");
        }

        using var transaction = await db.Database.BeginTransactionAsync();

        try
        {

            decimal deliveryFee = 0m;

            if (isDelivery)
            {
                var resolvedDeliveryFee = await ResolveDeliveryFeeForLocationAsync(dto.CustomerId.Value, dto.LocationId.Value);
                if (!resolvedDeliveryFee.HasValue)
                    return NotFound("Customer location not found or has no valid delivery zone");

                deliveryFee = resolvedDeliveryFee.Value;
            }


            var productIds = dto.orderItems.Select(x => x.id).Distinct().ToList();

            var products = await db.Products
                .AsNoTracking()
                .Where(p => productIds.Contains(p.Id))
                .Select(p => new { p.Id, p.Name, p.BasePrice, p.AvailabilityStatus })
                .ToListAsync();

            if (products.Count != productIds.Count)
            {
                var found = products.Select(x => x.Id).ToHashSet();
                var missing = productIds.First(id => !found.Contains(id));
                return NotFound($"Product with ID {missing} not found");
            }

            var unavailableProduct = products.FirstOrDefault(p => !IsProductAvailable(p.AvailabilityStatus));
            if (unavailableProduct != null)
            {
                return BadRequest($"Product '{unavailableProduct.Name}' is not available.");
            }

            var productPriceById = products.ToDictionary(x => x.Id, x => x.BasePrice);
            var productNameById = products.ToDictionary(x => x.Id, x => x.Name);


            var allAddOnIds = dto.orderItems
                .Where(x => x.addOnIds != null && x.addOnIds.Count > 0)
                .SelectMany(x => x.addOnIds!)
                .Where(id => id > 0)
                .Distinct()
                .ToList();

            Dictionary<int, decimal> addOnPriceById = new();
            Dictionary<int, string> addOnNameById = new();

            if (allAddOnIds.Count > 0)
            {
                var addOns = await db.AddOns
                    .AsNoTracking()
                    .Where(a => allAddOnIds.Contains(a.Id) && a.IsActive)
                    .Select(a => new { a.Id, a.Name, a.Price })
                    .ToListAsync();

                if (addOns.Count != allAddOnIds.Count)
                {
                    var found = addOns.Select(x => x.Id).ToHashSet();
                    var missing = allAddOnIds.First(id => !found.Contains(id));
                    return NotFound($"Add-On with ID {missing} not found or inactive");
                }

                addOnPriceById = addOns.ToDictionary(x => x.Id, x => x.Price);
                addOnNameById = addOns.ToDictionary(x => x.Id, x => x.Name);
            }


            var orderItems = new List<OrderItem>();
            decimal orderSubTotal = 0m;

            foreach (var item in dto.orderItems)
            {
                var productPrice = productPriceById[item.id];
                orderSubTotal += productPrice * item.quantity;

                var orderItem = new OrderItem
                {
                    ProductId = item.id,
                    Quantity = item.quantity,
                    UnitPrice = productPrice,
                    Notes = string.IsNullOrWhiteSpace(item.notes) ? null : item.notes.Trim(),
                    CreatedAt = now,
                    OrderItemAddOns = new List<OrderItemAddOn>()
                };

                if (item.addOnIds != null && item.addOnIds.Count > 0)
                {
                    foreach (var addOnId in item.addOnIds.Where(x => x > 0).Distinct())
                    {
                        var addOnPrice = addOnPriceById[addOnId];

                        orderItem.OrderItemAddOns.Add(new OrderItemAddOn
                        {
                            AddOnId = addOnId,
                            UnitPrice = addOnPrice,
                            Quantity = 1
                        });

                        orderSubTotal += addOnPrice * item.quantity;
                    }
                }

                orderItems.Add(orderItem);
            }

            var totalAmount = isDelivery ? (orderSubTotal + deliveryFee) : orderSubTotal;
            var orderNumber = await GetNextOrderNumberForShiftAsync(
                currentShift.ShiftId,
                currentShift.ShiftNumber);

            var newOrder = new Order
            {
                OrderNumber = orderNumber,
                OrderTypeId = orderType,
                CustomerId = isDelivery ? dto.CustomerId : null,
                LocationId = isDelivery ? dto.LocationId : null,
                Notes = dto.Notes ?? "",
                CreatedAt = now,
                DeliveryFee = isDelivery ? deliveryFee : 0m,
                SubTotal = orderSubTotal,
                TotalAmount = totalAmount,
                UserId = userId,
                OrderStatusId = (int)OrderStatusEnum.Pending,
                ShiftId = currentShift.ShiftId,
                OrderItems = orderItems
            };

            await db.Orders.AddAsync(newOrder);
            await db.SaveChangesAsync();

            var deliveryPrintData = await LoadOrderDeliveryPrintDataAsync(
                newOrder.CustomerId,
                newOrder.LocationId);
            var orderPrintPayload = BuildOrderReceiptPayload(
                isDelivery ? "DeliveryPreparationTicket" : "OrderKitchenTicket",
                newOrder,
                dto.orderItems,
                productPriceById,
                productNameById,
                addOnPriceById,
                addOnNameById,
                deliveryPrintData);

            await printingQueueRepo.EnqueuePrintingRequest(new EnqueuePrintingRequestDto
            {
                OrderId = newOrder.Id,
                RequestedById = userId,
                PayloadJson = orderPrintPayload,
                Copies = 1,
                MaxTries = 3
            });

            await transaction.CommitAsync();

            return Ok(new { Message = "Order created successfully", OrderId = newOrder.Id, OrderNumber=newOrder.OrderNumber });
        }
        catch (InvalidOperationException)
        {
            await transaction.RollbackAsync();
            return BadRequest("The order could not be created because its configuration is invalid.");
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, "An error occurred while creating the order.");
        }
    }





    [HttpPut("EditOrder")]
    [Authorize(Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
    public async Task<IActionResult> EditOrder(int orderId, EditOrderDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var userId = User.GetCurrentUserId();
        if (userId <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        var now = timeService.EgyptNow();

        var currentShift = await shiftRepo.IsShiftOpen();
        if (currentShift == null)
            return BadRequest("No shift open");

        if (dto?.orderItems == null || dto.orderItems.Count == 0)
            return BadRequest("Order must contain at least one item.");

        if (dto.orderItems.Any(x => x.id <= 0 || x.quantity <= 0))
            return BadRequest("Invalid product id or quantity.");

        await using var transaction = await db.Database.BeginTransactionAsync();

        try
        {
            var existingOrder = await db.Orders
                .Include(o => o.OrderItems)
                    .ThenInclude(oi => oi.OrderItemAddOns)
                .Include(o => o.Customer)
                .FirstOrDefaultAsync(o => o.Id == orderId);

            if (existingOrder == null)
                return NotFound("Order not found");

            if (!CanEditOrder(existingOrder))
                return Forbid();

            if (existingOrder.OrderStatusId == (int)OrderStatusEnum.Delivered ||
                existingOrder.OrderStatusId == (int)OrderStatusEnum.Cancelled ||
                existingOrder.OrderStatusId == (int)OrderStatusEnum.OutForDelivery)
                return BadRequest("This order cannot be edited in its current status.");

            if (existingOrder.OrderTypeId != (int)OrderTypeEnum.Delivery &&
                await db.OrderActionLogs.AsNoTracking().AnyAsync(log =>
                    log.OrderId == existingOrder.Id &&
                    log.ActionTypeId == OrderActionActivityTypeEnum.StaffSettledOrder))
            {
                return BadRequest("A staff-settled order cannot be edited.");
            }

            var oldCustomerId = existingOrder.CustomerId;
            var oldNotes = existingOrder.Notes;
            var oldSubTotal = existingOrder.SubTotal;
            var oldDeliveryFee = existingOrder.DeliveryFee;
            var oldTotalAmount = existingOrder.TotalAmount;
            var oldItemsCount = existingOrder.OrderItems.Count;

            var isDelivery = existingOrder.OrderTypeId == (int)OrderTypeEnum.Delivery;

            
            if (isDelivery)
            {
                // لو dto.CustomerId = null or 0 
                if (dto.CustomerId.HasValue && dto.CustomerId.Value > 0 &&
                    dto.CustomerId.Value != existingOrder.CustomerId)
                {
                    // validate customer exists
                    var customerExists = await db.Customers
                        .AsNoTracking()
                        .AnyAsync(c => c.Id == dto.CustomerId.Value);

                    if (!customerExists)
                        return NotFound("Customer not found");

                    existingOrder.CustomerId = dto.CustomerId.Value;
                }

                if (existingOrder.CustomerId == null || existingOrder.CustomerId.Value <= 0)
                    return BadRequest("Delivery order must have a customer.");

                if (!dto.LocationId.HasValue || dto.LocationId.Value <= 0)
                    return BadRequest("LocationId is required for delivery orders.");
            }
            // لو مش delivery تجاهل customerId

            decimal deliveryFee = 0m;

            if (isDelivery)
            {
                var resolvedDeliveryFee = await ResolveDeliveryFeeForLocationAsync(existingOrder.CustomerId!.Value, dto.LocationId.Value);
                if (!resolvedDeliveryFee.HasValue)
                    return NotFound("Customer location not found or has no valid delivery zone");

                deliveryFee = resolvedDeliveryFee.Value;
            }

            
            var productIds = dto.orderItems.Select(x => x.id).Distinct().ToList();

            var products = await db.Products
                .AsNoTracking()
                .Where(p => productIds.Contains(p.Id))
                .Select(p => new { p.Id, p.Name, p.BasePrice, p.AvailabilityStatus })
                .ToListAsync();

            if (products.Count != productIds.Count)
            {
                var found = products.Select(x => x.Id).ToHashSet();
                var missing = productIds.First(id => !found.Contains(id));
                return NotFound($"Product with ID {missing} not found");
            }

            var unavailableProduct = products.FirstOrDefault(p => !IsProductAvailable(p.AvailabilityStatus));
            if (unavailableProduct != null)
            {
                return BadRequest($"Product '{unavailableProduct.Name}' is not available.");
            }

            var productPriceById = products.ToDictionary(x => x.Id, x => x.BasePrice);
            var productNameById = products.ToDictionary(x => x.Id, x => x.Name);


            var allAddOnIds = dto.orderItems
                .Where(x => x.addOnIds != null && x.addOnIds.Count > 0)
                .SelectMany(x => x.addOnIds!)
                .Where(id => id > 0)
                .Distinct()
                .ToList();

            Dictionary<int, decimal> addOnPriceById = new();
            Dictionary<int, string> addOnNameById = new();

            if (allAddOnIds.Count > 0)
            {
                var addOns = await db.AddOns
                    .AsNoTracking()
                    .Where(a => allAddOnIds.Contains(a.Id) && a.IsActive)
                    .Select(a => new { a.Id, a.Name, a.Price })
                    .ToListAsync();

                if (addOns.Count != allAddOnIds.Count)
                {
                    var found = addOns.Select(x => x.Id).ToHashSet();
                    var missing = allAddOnIds.First(id => !found.Contains(id));
                    return NotFound($"Add-On with ID {missing} not found or inactive");
                }

                addOnPriceById = addOns.ToDictionary(x => x.Id, x => x.Price);
                addOnNameById = addOns.ToDictionary(x => x.Id, x => x.Name);
            }

            // ===============================
            // Rebuild OrderItems
            // ===============================
            var newOrderItems = new List<OrderItem>();
            decimal subTotal = 0m;

            foreach (var item in dto.orderItems)
            {
                var productPrice = productPriceById[item.id];
                subTotal += productPrice * item.quantity;

                var orderItem = new OrderItem
                {
                    ProductId = item.id,
                    Quantity = item.quantity,
                    UnitPrice = productPrice,
                    Notes = string.IsNullOrWhiteSpace(item.notes) ? null : item.notes.Trim(),
                    CreatedAt = now,
                    OrderItemAddOns = new List<OrderItemAddOn>()
                };

                if (item.addOnIds != null && item.addOnIds.Count > 0)
                {
                    foreach (var addOnId in item.addOnIds.Where(x => x > 0).Distinct())
                    {
                        var addOnPrice = addOnPriceById[addOnId];

                        orderItem.OrderItemAddOns.Add(new OrderItemAddOn
                        {
                            AddOnId = addOnId,
                            UnitPrice = addOnPrice,
                            Quantity = 1
                        });

                        subTotal += addOnPrice * item.quantity;
                    }
                }

                newOrderItems.Add(orderItem);
            }


            db.OrderItems.RemoveRange(existingOrder.OrderItems);

            existingOrder.OrderItems = newOrderItems;
            existingOrder.SubTotal = subTotal;

            existingOrder.DeliveryFee = isDelivery ? deliveryFee : 0m;
            existingOrder.TotalAmount = isDelivery ? (subTotal + deliveryFee) : subTotal;
            existingOrder.LocationId = isDelivery ? dto.LocationId : null;

            existingOrder.Notes = dto.Notes ?? existingOrder.Notes;

            // Performatized Approved By Visiliki: persist edit action log with change snapshot.
            await db.OrderActionLogs.AddAsync(new OrderActionLog
            {
                OrderId = existingOrder.Id,
                OrderNumberSnapshot = existingOrder.OrderNumber,
                ActionTypeId = OrderActionActivityTypeEnum.EditedOrder,
                ActorUserId = userId,
                ActionOccuredAt = now,
                ShiftId = existingOrder.ShiftId,
                MetadataJson = BuildOrderActionMetadataJson(new OrderActionLogMetadataSchema
                {
                    OrderTypeId = existingOrder.OrderTypeId,
                    // CustomerId = existingOrder.CustomerId, // remove
                    // PreviousCustomerId = oldCustomerId,
                    Notes = existingOrder.Notes,
                    PreviousNotes = oldNotes,
                    SubTotal = existingOrder.SubTotal,
                    PreviousSubTotal = oldSubTotal,
                    DeliveryFee = existingOrder.DeliveryFee,
                    PreviousDeliveryFee = oldDeliveryFee,
                    TotalAmount = existingOrder.TotalAmount,
                    PreviousTotalAmount = oldTotalAmount,
                    ItemsCount = newOrderItems.Count,
                    PreviousItemsCount = oldItemsCount,
                    CustomerName = existingOrder.Customer == null ? "" : existingOrder.Customer.Name,
                    CustomerPhone = existingOrder.Customer== null ? "" : existingOrder.Customer.Phone
                })
            });

            await db.SaveChangesAsync();

            var deliveryPrintData = await LoadOrderDeliveryPrintDataAsync(
                existingOrder.CustomerId,
                existingOrder.LocationId);
            var editPrintPayload = BuildOrderReceiptPayload(
                "EditedOrderKitchenTicket",
                existingOrder,
                dto.orderItems,
                productPriceById,
                productNameById,
                addOnPriceById,
                addOnNameById,
                deliveryPrintData);

            await printingQueueRepo.EnqueuePrintingRequest(new EnqueuePrintingRequestDto
            {
                OrderId = existingOrder.Id,
                RequestedById = userId,
                PayloadJson = editPrintPayload,
                Copies = 1,
                MaxTries = 3
            });

            await transaction.CommitAsync();

            return Ok(new
            {
                Message = "Order edited successfully",
                OrderId = existingOrder.Id
            });
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, "An error occurred while editing the order.");
        }
    }



    // Admins can cancel any order that has not already reached a terminal state.
    [HttpPost("CancelOrder")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> CancelOrder(CancelDeliveryOrderDto dto)
    {
        var adminId = User.GetCurrentUserId();
        if (adminId <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        var now = timeService.EgyptNow();

        if (dto.OrderId <= 0) return BadRequest("Invalid order id");

        await using var tx = await db.Database.BeginTransactionAsync();

        try
        {
            var orderData = await db.Orders
                .AsNoTracking()
                .Where(o => o.Id == dto.OrderId)
                .Select(o => new
                {
                    o.Id,
                    o.OrderNumber,
                    o.ShiftId,
                    o.OrderStatusId,
                    o.OrderTypeId,
                    o.CustomerId,
                    o.DriverId,
                    o.SubTotal,
                    o.DeliveryFee,
                    o.TotalAmount,
                    ItemsCount = o.OrderItems.Count(),
                    IsStaffSettled = o.OrderActionLogs.Any(log =>
                        log.ActionTypeId == OrderActionActivityTypeEnum.StaffSettledOrder)
                })
                .FirstOrDefaultAsync();

            if (orderData == null)
            {
                await tx.RollbackAsync();
                return BadRequest("Order not found or cannot be cancelled in its current status.");
            }

            if (orderData.IsStaffSettled)
            {
                await tx.RollbackAsync();
                return BadRequest("A staff-settled order cannot be cancelled.");
            }

            var affected = await db.Orders
                .Where(o => o.Id == dto.OrderId
                            && o.OrderStatusId != (int)OrderStatusEnum.Delivered
                            && o.OrderStatusId != (int)OrderStatusEnum.Cancelled)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(o => o.OrderStatusId, (int)OrderStatusEnum.Cancelled)
                    );

            if (affected == 0)
            {
                await tx.RollbackAsync();
                return BadRequest("Order not found or cannot be cancelled in its current status.");
            }

            if (orderData.OrderTypeId == (int)OrderTypeEnum.Delivery && orderData.DriverId.HasValue)
            {
                var driverHasActiveOrders = await db.Orders
                    .AsNoTracking()
                    .AnyAsync(o =>
                        o.DriverId == orderData.DriverId.Value &&
                        o.Id != orderData.Id &&
                        o.OrderStatusId != (int)OrderStatusEnum.Delivered &&
                        o.OrderStatusId != (int)OrderStatusEnum.Cancelled);

                if (!driverHasActiveOrders)
                {
                    var driver = await db.Drivers.FirstOrDefaultAsync(d => d.Id == orderData.DriverId.Value);
                    if (driver != null && driver.IsActive && driver.DriverStatusId != (int)DriverStatusEnum.Inactive)
                    {
                        driver.DriverStatusId = (int)DriverStatusEnum.Available;
                    }
                }
            }

            await db.OrderActionLogs.AddAsync(new OrderActionLog
            {
                OrderId = dto.OrderId,
                OrderNumberSnapshot = orderData.OrderNumber,
                ActionTypeId = OrderActionActivityTypeEnum.CancelledOrder,
                ActorUserId = adminId,
                ActionOccuredAt = now,
                Reason = dto.Reason?.Trim(),
                ShiftId = orderData.ShiftId,
                MetadataJson = BuildOrderActionMetadataJson(new OrderActionLogMetadataSchema
                {
                    OrderTypeId = orderData.OrderTypeId,
                    // CustomerId = orderData.CustomerId,
                    SubTotal = orderData.SubTotal,
                    DeliveryFee = orderData.DeliveryFee,
                    TotalAmount = orderData.TotalAmount,
                    ItemsCount = orderData.ItemsCount,
                    PreviousStatusId = orderData.OrderStatusId,
                    NewStatusId = (int)OrderStatusEnum.Cancelled
                })
            });

            await db.SaveChangesAsync();
            await tx.CommitAsync();

            return Ok("Order cancelled successfully");
        }
        catch (Exception ex)
        {
            await tx.RollbackAsync();
            return StatusCode(500, "An error occurred while cancelling the order.");
        }
    }

    // Performatized Approved By Visiliki: central serializer to keep MetadataJson schema fixed.
    private static string BuildOrderActionMetadataJson(OrderActionLogMetadataSchema metadata)
    {
        return JsonSerializer.Serialize(metadata);
    }







    // -----------------------------------------------------------------------------------------------------------
    //Dashboard Page
    //Section 1
    [HttpGet("DashboardHeaderCards")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> GetDashboardHeaderCards()
    {
        var todayOrdersCountAndPercentage = await ordersRepo.GetTodayOrdersCountAndPercentage();
        var availableDriversCount = await driversRepo.GetAvailableDriversCount();
        return Ok(new
        {
            todayOrdersCountAndPercentage,
            availableDriversCount,
        });
    }



    //Section 2
    [HttpGet("LastOrders")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> GetLastOrders()
    {
        var lastOrders = await ordersRepo.GetLastOrders();
        return Ok(lastOrders);
    }


    //Section 3
    [HttpGet("OrdersWithoutDriver")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> GetOrdersWithoutDriver()
    {
        var ordersWithoutDriver = await ordersRepo.GetOrdersWithoutDriver();
        return Ok(ordersWithoutDriver);
    }

    //End of Dashboard Page..





    // -----------------------------------------------------------------------------------------------------------

    // ######## Orders Page

    // Delivery sub-Page ------- 
    [HttpGet("ShiftDeliveryOrdersPaginated")]
    [Authorize(Roles = "Admin,SuperAdmin,CallCenter")]
    public async Task<IActionResult> GetShiftDeliveryOrdersPaginated(int shiftScope, int skip, int take)
    {
        if (shiftScope != 0 && shiftScope != 1)
        {
            return BadRequest("Invalid shift scope return (0 for orders in previous shift, 1 for current shift)");
        }
        var result = await ordersRepo.GetShiftDeliveryOrdersPaginated(
            shiftScope,
            skip,
            take
        );

        return Ok(result);
    }



    [HttpGet("GetDeliveryOrdersPaginatedSpecificDate")]
    [Authorize(Roles = "Admin,SuperAdmin,CallCenter")]
    public async Task<IActionResult> GetDeliveryOrdersPaginatedSpecificDate(DateTime specificDay, int skip, int take)
    {
        var result = await ordersRepo.GetDeliveryOrdersPaginatedSpecificDate(
            specificDay,
            skip,
            take
        );

        return Ok(result);
    }

    [HttpGet("GetDeliveryOrdersPaginatedDateRange")]
    [Authorize(Roles = "Admin,SuperAdmin,CallCenter")]
    public async Task<IActionResult> GetDeliveryOrdersPaginatedDateRange(DateTime startDate, DateTime endDate, int skip, int take)
    {
        if (endDate.Date < startDate.Date)
        {
            return BadRequest("endDate must be greater than or equal to startDate");
        }

        var result = await ordersRepo.GetDeliveryOrdersPaginatedDateRange(
            startDate,
            endDate,
            skip,
            take
        );

        return Ok(result);
    }



    // DineIn, TakeAway sub-Pages -------


    [HttpGet("ShiftNotDeliveryOrdersPaginated")]
    [Authorize(Roles = "Admin,SuperAdmin,Cashier,TakeAway")]
    public async Task<IActionResult> GetShiftNotDeliveryOrdersPaginated(int shiftScope, int orderTypeId, int skip, int take)
    {
        if (shiftScope != 0 && shiftScope != 1)
        {
            return BadRequest("Invalid shift scope return (0 for orders in previous shift, 1 for current shift)");
        }

        if (orderTypeId != (int)OrderTypeEnum.TakeAway && orderTypeId != (int)OrderTypeEnum.DineIn)
        {
            return BadRequest("Invalid orderTypeId");
        }

        if (!CanAccessNonDeliveryOrderType(orderTypeId))
        {
            return Forbid();
        }

        var result = await ordersRepo.GetShiftNotDeliveryOrdersPaginated(
            shiftScope,
            orderTypeId,
            skip,
            take
        );

        return Ok(result);
    }

    [HttpGet("GetNotDeliveryOrdersPaginatedSpecificDate")]
    [Authorize(Roles = "Admin,SuperAdmin,Cashier,TakeAway")]
    public async Task<IActionResult> GetNotDeliveryOrdersPaginatedSpecificDate(int orderTypeId, DateTime specificDay, int skip, int take)
    {
        if (orderTypeId != (int)OrderTypeEnum.TakeAway && orderTypeId != (int)OrderTypeEnum.DineIn)
        {
            return BadRequest("Invalid orderTypeId");
        }

        if (!CanAccessNonDeliveryOrderType(orderTypeId))
        {
            return Forbid();
        }

        var result = await ordersRepo.GetNotDeliveryOrdersPaginatedSpecificDate(
            specificDay,
            orderTypeId,
            skip,
            take
        );

        return Ok(result);
    }

    [HttpGet("GetNotDeliveryOrdersPaginatedDateRange")]
    [Authorize(Roles = "Admin,SuperAdmin,Cashier,TakeAway")]
    public async Task<IActionResult> GetNotDeliveryOrdersPaginatedDateRange(int orderTypeId, DateTime startDate, DateTime endDate, int skip, int take)
    {
        if (orderTypeId != (int)OrderTypeEnum.TakeAway && orderTypeId != (int)OrderTypeEnum.DineIn)
        {
            return BadRequest("Invalid orderTypeId");
        }

        if (!CanAccessNonDeliveryOrderType(orderTypeId))
        {
            return Forbid();
        }

        if (endDate.Date < startDate.Date)
        {
            return BadRequest("endDate must be greater than or equal to startDate");
        }

        var result = await ordersRepo.GetNotDeliveryOrdersPaginatedDateRange(
            startDate,
            endDate,
            orderTypeId,
            skip,
            take
        );

        return Ok(result);
    }

    [HttpGet("SearchOrders")]
    public async Task<IActionResult> SearchOrders(
        [FromQuery] string search,
        [FromQuery] string orderType = "all",
        [FromQuery] string status = "all",
        [FromQuery] int skip = 0,
        [FromQuery] int take = 12,
        CancellationToken cancellationToken = default)
    {
        var normalizedSearch = search?.Trim();
        if (string.IsNullOrWhiteSpace(normalizedSearch))
        {
            return BadRequest("A search value is required.");
        }

        skip = Math.Max(0, skip);
        take = Math.Clamp(take, 1, 50);

        var accessibleOrderTypes = GetAccessibleOrderTypeIds();
        var requestedOrderType = NormalizeOrderTypeFilter(orderType);
        if (requestedOrderType == -1)
        {
            return BadRequest("Invalid order type filter.");
        }

        if (requestedOrderType.HasValue && !accessibleOrderTypes.Contains(requestedOrderType.Value))
        {
            return Forbid();
        }

        var requestedStatus = NormalizeOrderStatusFilter(status);
        if (requestedStatus == -1)
        {
            return BadRequest("Invalid order status filter.");
        }

        IQueryable<Order> query = db.Orders
            .AsNoTracking()
            .Where(order => accessibleOrderTypes.Contains(order.OrderTypeId));

        if (requestedOrderType.HasValue)
        {
            query = query.Where(order => order.OrderTypeId == requestedOrderType.Value);
        }

        if (requestedStatus.HasValue)
        {
            query = query.Where(order => order.OrderStatusId == requestedStatus.Value);
        }

        if (TryParseLocalOrderSequence(normalizedSearch, out var localSequence))
        {
            var newNumberPrefix = $"ORD-{localSequence:0000}-S";
            var legacyPaddedNumber = $"ORD-{localSequence:0000}";
            var legacyNumber = $"ORD-{localSequence}";
            query = query.Where(order =>
                order.OrderNumber.StartsWith(newNumberPrefix) ||
                order.OrderNumber == legacyPaddedNumber ||
                order.OrderNumber == legacyNumber);
        }
        else
        {
            query = query.Where(order =>
                order.OrderNumber.Contains(normalizedSearch) ||
                (order.Customer != null &&
                    (order.Customer.Name.Contains(normalizedSearch) ||
                     order.Customer.Phone.Contains(normalizedSearch))));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var pageIds = await query
            .OrderByDescending(order => order.CreatedAt)
            .ThenByDescending(order => order.Id)
            .Skip(skip)
            .Take(take)
            .Select(order => order.Id)
            .ToListAsync(cancellationToken);

        if (pageIds.Count == 0)
        {
            return Ok(new OrderSearchPageDto { TotalCount = totalCount });
        }

        var orders = await db.Orders
            .AsNoTracking()
            .Where(order => pageIds.Contains(order.Id))
            .Include(order => order.OrderType)
            .Include(order => order.OrderStatus)
            .Include(order => order.Customer)
            .Include(order => order.Location)
                .ThenInclude(location => location!.DeliveryZone)
            .Include(order => order.Driver)
            .Include(order => order.Shift)
            .Include(order => order.OrderItems)
                .ThenInclude(item => item.Product)
            .Include(order => order.OrderItems)
                .ThenInclude(item => item.OrderItemAddOns!)
                    .ThenInclude(orderItemAddOn => orderItemAddOn.AddOn)
            .AsSplitQuery()
            .ToListAsync(cancellationToken);

        var orderById = orders.ToDictionary(order => order.Id);
        var items = pageIds
            .Where(orderById.ContainsKey)
            .Select(orderId => MapOrderSearchItem(orderById[orderId]))
            .ToList();

        return Ok(new OrderSearchPageDto
        {
            Items = items,
            TotalCount = totalCount
        });
    }






    // Assign Driver to an order
    [HttpPost("AssignDriver")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    // Performatized Approved By Visiliki: original version (commented for comparison)
    /*
    public async Task<IActionResult> AssignDriverToOrder([FromBody] AssignDriverToOrderDto dto)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();

        try
        {
            // Performatized Approved By Visiliki: validate input early
            if (dto == null || dto.OrderId <= 0 || dto.DriverId <= 0)
            {
                return BadRequest("Invalid order or driver id.");
            }

            var CurrentOrder = await ordersRepo.GetByIdMethod(dto.OrderId);
            var SelectedDriver = await driversRepo.GetByIdMethod(dto.DriverId);

            if (CurrentOrder == null)
            {
                return NotFound("Invalid order id");
            }
            if (CurrentOrder.OrderTypeId != (int)OrderTypeEnum.Delivery)
            {
                return BadRequest("Invalid Order type");
            }

            // Performatized Approved By Visiliki: prevent assigning cancelled/delivered/out orders
            if (CurrentOrder.OrderStatusId == (int)OrderStatusEnum.Delivered ||
                CurrentOrder.OrderStatusId == (int)OrderStatusEnum.Cancelled ||
                CurrentOrder.OrderStatusId == (int)OrderStatusEnum.OutForDelivery)
            {
                return BadRequest("Order cannot be assigned in its current status.");
            }

            if (SelectedDriver == null || SelectedDriver.IsActive == false || SelectedDriver.DriverStatusId == (int)DriverStatusEnum.Inactive)
            {
                return NotFound("Invalid driver");
            }



            if (CurrentOrder.DriverId != null)
            {
                if (CurrentOrder.DriverId == dto.DriverId)
                {
                    return BadRequest("Driver is already assigned to this order");
                }

                var PreviousDriver = await driversRepo.GetDriverByIdWithOrders(CurrentOrder.DriverId.Value);

                if (PreviousDriver.Orders.Any(o => o.Id != CurrentOrder.Id && o.OrderStatusId != (int)OrderStatusEnum.Delivered)) // has other active orders
                {
                    PreviousDriver.DriverStatusId = (int)DriverStatusEnum.Busy; // Busy
                }
                else
                {

                    PreviousDriver.DriverStatusId = (int)DriverStatusEnum.Available; // Available
                }
            }

            CurrentOrder.DriverId = dto.DriverId;
            CurrentOrder.OrderStatusId = (int)OrderStatusEnum.Assigned; // Assigned
            SelectedDriver.DriverStatusId = (int)DriverStatusEnum.Busy; // Busy

            await db.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok("Driver assigned successfully");

        }
        catch (Exception)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, "An error occurred while assigning the driver: ");
        }

    }
    */
    public async Task<IActionResult> AssignDriverToOrder([FromBody] AssignDriverToOrderDto dto)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();

        try
        {
            // Performatized Approved By Visiliki: validate input early
            if (dto == null || dto.OrderId <= 0 || dto.DriverId <= 0)
            {
                return BadRequest("Invalid order or driver id.");
            }

            var currentOrder = await db.Orders
                .FirstOrDefaultAsync(o => o.Id == dto.OrderId);

            if (currentOrder == null)
            {
                return NotFound("Invalid order id");
            }

            if (currentOrder.OrderTypeId != (int)OrderTypeEnum.Delivery)
            {
                return BadRequest("Invalid Order type");
            }

            if (currentOrder.OrderStatusId == (int)OrderStatusEnum.Cancelled)
            {
                return BadRequest("A cancelled order cannot be assigned to a driver.");
            }

            if (currentOrder.OrderStatusId != (int)OrderStatusEnum.Pending &&
                currentOrder.OrderStatusId != (int)OrderStatusEnum.Assigned &&
                currentOrder.OrderStatusId != (int)OrderStatusEnum.OutForDelivery &&
                currentOrder.OrderStatusId != (int)OrderStatusEnum.Delivered)
            {
                return BadRequest("Order cannot be assigned in its current status.");
            }

            if (currentOrder.SettlementId.HasValue)
            {
                return BadRequest("The driver cannot be changed after this order has been settled.");
            }

            var selectedDriver = await db.Drivers
                .FirstOrDefaultAsync(d => d.Id == dto.DriverId);

            if (selectedDriver == null || selectedDriver.IsActive == false || selectedDriver.DriverStatusId == (int)DriverStatusEnum.Inactive)
            {
                return NotFound("Invalid driver");
            }

            if (currentOrder.DriverId != null && currentOrder.DriverId == dto.DriverId)
            {
                return BadRequest("Driver is already assigned to this order");
            }

            var previousStatusId = currentOrder.OrderStatusId;
            var previousDriverId = currentOrder.DriverId;
            currentOrder.DriverId = dto.DriverId;
            if (currentOrder.OrderStatusId == (int)OrderStatusEnum.Pending)
            {
                currentOrder.OrderStatusId = (int)OrderStatusEnum.Assigned;
            }

            var actorUserId = User.GetCurrentUserId();
            await AddOrderActionLogAsync(
                currentOrder,
                OrderActionActivityTypeEnum.AssignedDriver,
                actorUserId > 0 ? actorUserId : null,
                timeService.EgyptNow(),
                previousStatusId,
                currentOrder.OrderStatusId,
                dto.DriverId,
                previousDriverId: previousDriverId);

            await db.SaveChangesAsync();

            if (previousDriverId.HasValue)
            {
                await RefreshDriverStatusAsync(previousDriverId.Value);
            }

            await RefreshDriverStatusAsync(dto.DriverId);
            await db.SaveChangesAsync();

            var checkReceiptPayload = await BuildPersistedOrderReceiptPayloadAsync(
                "DeliveryCheckTicket",
                currentOrder.Id,
                selectedDriver.Name);

            await printingQueueRepo.EnqueuePrintingRequest(new EnqueuePrintingRequestDto
            {
                OrderId = currentOrder.Id,
                RequestedById = actorUserId,
                PayloadJson = checkReceiptPayload,
                Copies = 1,
                MaxTries = 3
            });

            await transaction.CommitAsync();

            return Ok("Driver assigned successfully");

        }
        catch (Exception)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, "An error occurred while assigning the driver: ");
        }

    }


    // The order is now out for delivery
    [HttpPost("MarkOrderOutForDelivery")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    // Performatized Approved By Visiliki: original version (commented for comparison)
    /*
    public async Task<IActionResult> MarkOrderOutForDelivery([FromBody] LeaveWithDriverDto dto)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();

        try
        {
            // Performatized Approved By Visiliki: validate input early
            if (dto == null || dto.DriverId <= 0 || dto.OrderId == null || dto.OrderId.Count == 0)
                return BadRequest("Invalid order or driver id.");

            var isValidDriver = await db.Drivers
                .AsNoTracking()
                .AnyAsync(d => d.Id == dto.DriverId && d.IsActive && d.DriverStatusId != (int)DriverStatusEnum.Inactive);

            if (!isValidDriver)
                return BadRequest("Invalid driver.");

            var orders = await db.Orders
                .Where(o =>
                    dto.OrderId.Contains(o.Id) &&
                    o.DriverId == dto.DriverId &&
                    o.OrderTypeId == (int)OrderTypeEnum.Delivery)
                .ToListAsync();

            if (!orders.Any())
                return NotFound("No valid orders found for this driver.");

            foreach (var order in orders)
            {
                if (order.LeavedWithDriverAt != null || order.OrderStatusId != (int)OrderStatusEnum.Assigned)
                    return BadRequest($"Invalid state change for Order {order.Id}.");

                order.LeavedWithDriverAt = timeService.EgyptNow();
                order.OrderStatusId = (int)OrderStatusEnum.OutForDelivery;
            }

            await db.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok("Orders marked as out for delivery.");
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, ex.Message);
        }
    }
    */
    public async Task<IActionResult> MarkOrderOutForDelivery([FromBody] LeaveWithDriverDto dto)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();

        try
        {
            // Performatized Approved By Visiliki: validate input early
            if (dto == null || dto.DriverId <= 0 || dto.OrderId == null || dto.OrderId.Count == 0)
                return BadRequest("Invalid order or driver id.");

            var orderIds = dto.OrderId
                .Where(id => id > 0)
                .Distinct()
                .ToList();

            if (orderIds.Count == 0)
                return BadRequest("Invalid order ids.");

            var isValidDriver = await db.Drivers
                .AsNoTracking()
                .AnyAsync(d => d.Id == dto.DriverId && d.IsActive && d.DriverStatusId != (int)DriverStatusEnum.Inactive);

            if (!isValidDriver)
                return BadRequest("Invalid driver.");

            var orders = await db.Orders
                .Where(o => orderIds.Contains(o.Id))
                .ToListAsync();

            if (orders.Count != orderIds.Count)
                return NotFound("One or more orders were not found.");

            var invalidOwnership = orders.FirstOrDefault(o =>
                o.DriverId != dto.DriverId || o.OrderTypeId != (int)OrderTypeEnum.Delivery);
            if (invalidOwnership != null)
                return BadRequest($"Order {invalidOwnership.Id} is not a delivery order for this driver.");

            var invalidState = orders.FirstOrDefault(o =>
                o.LeavedWithDriverAt != null || o.OrderStatusId != (int)OrderStatusEnum.Assigned);
            if (invalidState != null)
                return BadRequest($"Invalid state change for Order {invalidState.Id}.");

            var now = timeService.EgyptNow();
            var actorUserId = User.GetCurrentUserId();
            foreach (var order in orders)
            {
                var previousStatusId = order.OrderStatusId;
                order.LeavedWithDriverAt = now;
                order.OrderStatusId = (int)OrderStatusEnum.OutForDelivery;
                await AddOrderActionLogAsync(
                    order,
                    OrderActionActivityTypeEnum.OutForDelivery,
                    actorUserId > 0 ? actorUserId : null,
                    now,
                    previousStatusId,
                    order.OrderStatusId,
                    dto.DriverId);
            }

            await db.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok("Orders marked as out for delivery.");
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, "An error occurred while marking orders out for delivery.");
        }
    }



    // Successfully delivered order
    [HttpPost("MarkOrderDelivered")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    // Performatized Approved By Visiliki: original version (commented for comparison)
    /*
    public async Task<IActionResult> MarkOrderDelivered([FromBody] LeaveWithDriverDto dto)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();

        try
        {
            // Performatized Approved By Visiliki: validate input early
            if (dto == null || dto.DriverId <= 0 || dto.OrderId == null || dto.OrderId.Count == 0)
                return BadRequest("Invalid order or driver id.");

            var isValidDriver = await db.Drivers
                .AsNoTracking()
                .AnyAsync(d => d.Id == dto.DriverId && d.IsActive && d.DriverStatusId != (int)DriverStatusEnum.Inactive);

            if (!isValidDriver)
                return BadRequest("Invalid driver.");

            var orders = await db.Orders
                .Where(o =>
                    dto.OrderId.Contains(o.Id) &&
                    o.DriverId == dto.DriverId &&
                    o.OrderTypeId == (int)OrderTypeEnum.Delivery)
                .ToListAsync();

            if (!orders.Any())
                return NotFound("No valid orders found for this driver.");

            foreach (var order in orders)
            {
                if (order.ArrivedAt != null)
                    return BadRequest($"Order {order.Id} already delivered.");

                if (order.OrderStatusId != (int)OrderStatusEnum.OutForDelivery)
                    return BadRequest($"Order {order.Id} not in out for delivery state.");

                order.ArrivedAt = timeService.EgyptNow();
                order.OrderStatusId = (int)OrderStatusEnum.Delivered;
            }

            await db.SaveChangesAsync();
            var driver = await driversRepo.GetDriverByIdWithOrders(dto.DriverId);
            if (driver.Orders.All(o => o.OrderStatusId == (int)OrderStatusEnum.Delivered))
            {
                driver.DriverStatusId = (int)DriverStatusEnum.Available; // Available
            }

            await db.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok("Orders marked as delivered.");
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, ex.Message);
        }
    }
    */
    public async Task<IActionResult> MarkOrderDelivered([FromBody] LeaveWithDriverDto dto)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();

        try
        {
            // Performatized Approved By Visiliki: validate input early
            if (dto == null || dto.DriverId <= 0 || dto.OrderId == null || dto.OrderId.Count == 0)
                return BadRequest("Invalid order or driver id.");

            var orderIds = dto.OrderId
                .Where(id => id > 0)
                .Distinct()
                .ToList();

            if (orderIds.Count == 0)
                return BadRequest("Invalid order ids.");

            var isValidDriver = await db.Drivers
                .AsNoTracking()
                .AnyAsync(d => d.Id == dto.DriverId && d.IsActive && d.DriverStatusId != (int)DriverStatusEnum.Inactive);

            if (!isValidDriver)
                return BadRequest("Invalid driver.");

            var orders = await db.Orders
                .Where(o => orderIds.Contains(o.Id))
                .ToListAsync();

            if (orders.Count != orderIds.Count)
                return NotFound("One or more orders were not found.");

            var invalidOwnership = orders.FirstOrDefault(o =>
                o.DriverId != dto.DriverId || o.OrderTypeId != (int)OrderTypeEnum.Delivery);
            if (invalidOwnership != null)
                return BadRequest($"Order {invalidOwnership.Id} is not a delivery order for this driver.");

            var invalidState = orders.FirstOrDefault(o =>
                o.ArrivedAt != null || o.OrderStatusId != (int)OrderStatusEnum.OutForDelivery);
            if (invalidState != null)
                return BadRequest($"Order {invalidState.Id} not in out for delivery state.");

            var now = timeService.EgyptNow();
            var actorUserId = User.GetCurrentUserId();
            foreach (var order in orders)
            {
                var previousStatusId = order.OrderStatusId;
                order.ArrivedAt = now;
                order.OrderStatusId = (int)OrderStatusEnum.Delivered;
                await AddOrderActionLogAsync(
                    order,
                    OrderActionActivityTypeEnum.DeliveredOrder,
                    actorUserId > 0 ? actorUserId : null,
                    now,
                    previousStatusId,
                    order.OrderStatusId,
                    dto.DriverId);
            }

            await db.SaveChangesAsync();

            var hasActiveOrders = await db.Orders
                .AsNoTracking()
                .AnyAsync(o => o.DriverId == dto.DriverId &&
                    o.OrderStatusId != (int)OrderStatusEnum.Delivered &&
                    o.OrderStatusId != (int)OrderStatusEnum.Cancelled);

            if (!hasActiveOrders)
            {
                var driver = await db.Drivers.FirstOrDefaultAsync(d => d.Id == dto.DriverId);
                if (driver != null)
                {
                    driver.DriverStatusId = (int)DriverStatusEnum.Available; // Available
                    await db.SaveChangesAsync();
                }
            }

            await transaction.CommitAsync();

            return Ok("Orders marked as delivered.");
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return StatusCode(500, "An error occurred while marking orders as delivered.");
        }
    }


    // Tracking Drivers Section  ------------
    // Get all drivers with their assigned orders if any
    private async Task AddOrderActionLogAsync(
        Order order,
        OrderActionActivityTypeEnum actionType,
        int? actorUserId,
        DateTime occurredAt,
        int? previousStatusId = null,
        int? newStatusId = null,
        int? driverId = null,
        string? reason = null,
        int? previousDriverId = null)
    {
        await db.OrderActionLogs.AddAsync(new OrderActionLog
        {
            OrderId = order.Id,
            OrderNumberSnapshot = order.OrderNumber,
            ActionTypeId = actionType,
            ActorUserId = actorUserId,
            ActionOccuredAt = occurredAt,
            ShiftId = order.ShiftId,
            Reason = reason,
            MetadataJson = BuildOrderActionMetadataJson(new OrderActionLogMetadataSchema
            {
                OrderTypeId = order.OrderTypeId,
                PreviousStatusId = previousStatusId,
                NewStatusId = newStatusId,
                DriverId = driverId ?? order.DriverId,
                PreviousDriverId = previousDriverId,
                TotalAmount = order.TotalAmount
            })
        });
    }

    private bool CanCreateOrderType(int orderType)
    {
        if (User.IsInRole("Admin") || User.IsInRole("SuperAdmin"))
        {
            return true;
        }

        if (User.IsInRole("CallCenter"))
        {
            return orderType == (int)OrderTypeEnum.Delivery;
        }

        if (User.IsInRole("Cashier"))
        {
            return orderType == (int)OrderTypeEnum.DineIn;
        }

        if (User.IsInRole("TakeAway"))
        {
            return orderType == (int)OrderTypeEnum.TakeAway;
        }

        return false;
    }

    private bool CanEditOrder(Order order)
    {
        if (User.IsInRole("Admin") || User.IsInRole("SuperAdmin"))
        {
            return true;
        }

        if (User.IsInRole("CallCenter"))
        {
            return order.OrderTypeId == (int)OrderTypeEnum.Delivery &&
                (order.OrderStatusId == (int)OrderStatusEnum.Pending ||
                 order.OrderStatusId == (int)OrderStatusEnum.Assigned);
        }

        return false;
    }

    private bool CanAccessNonDeliveryOrderType(int orderType)
    {
        if (User.IsInRole("Admin") || User.IsInRole("SuperAdmin"))
        {
            return true;
        }

        if (User.IsInRole("Cashier"))
        {
            return orderType == (int)OrderTypeEnum.DineIn;
        }

        if (User.IsInRole("TakeAway"))
        {
            return orderType == (int)OrderTypeEnum.TakeAway;
        }

        return false;
    }

    private int[] GetAccessibleOrderTypeIds()
    {
        if (User.IsInRole("Admin") || User.IsInRole("SuperAdmin"))
        {
            return new[]
            {
                (int)OrderTypeEnum.Delivery,
                (int)OrderTypeEnum.TakeAway,
                (int)OrderTypeEnum.DineIn
            };
        }

        if (User.IsInRole("CallCenter")) return new[] { (int)OrderTypeEnum.Delivery };
        if (User.IsInRole("Cashier")) return new[] { (int)OrderTypeEnum.DineIn };
        if (User.IsInRole("TakeAway")) return new[] { (int)OrderTypeEnum.TakeAway };
        return Array.Empty<int>();
    }

    private static int? NormalizeOrderTypeFilter(string? value)
    {
        return value?.Trim().ToLowerInvariant() switch
        {
            null or "" or "all" => null,
            "delivery" => (int)OrderTypeEnum.Delivery,
            "takeaway" or "take_away" => (int)OrderTypeEnum.TakeAway,
            "dinein" or "dine_in" => (int)OrderTypeEnum.DineIn,
            _ => -1
        };
    }

    private static int? NormalizeOrderStatusFilter(string? value)
    {
        return value?.Trim().ToLowerInvariant() switch
        {
            null or "" or "all" => null,
            "pending" => (int)OrderStatusEnum.Pending,
            "assigned" => (int)OrderStatusEnum.Assigned,
            "shipped" or "outfordelivery" or "out_for_delivery" => (int)OrderStatusEnum.OutForDelivery,
            "delivered" => (int)OrderStatusEnum.Delivered,
            "cancelled" or "canceled" => (int)OrderStatusEnum.Cancelled,
            "preparing" or "ready" => 0,
            _ => -1
        };
    }

    private static bool TryParseLocalOrderSequence(string value, out int sequence)
    {
        sequence = 0;
        var normalizedValue = value.Trim();
        var hasOrderPrefix = normalizedValue.StartsWith("ORD", StringComparison.OrdinalIgnoreCase);

        // Long digit-only values are normally customer phone numbers, not local order counters.
        if (!hasOrderPrefix && normalizedValue.Length > 7 && normalizedValue.All(char.IsDigit))
        {
            return false;
        }

        var match = Regex.Match(
            normalizedValue,
            @"^(?:ORD[\s-]*)?0*(\d+)$",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        return match.Success &&
            int.TryParse(match.Groups[1].Value, NumberStyles.None, CultureInfo.InvariantCulture, out sequence) &&
            sequence > 0;
    }

    private static OrderSearchItemDto MapOrderSearchItem(Order order)
    {
        return new OrderSearchItemDto
        {
            OrderId = order.Id,
            OrderNumber = order.OrderNumber,
            ShiftId = order.ShiftId,
            ShiftNumber = order.Shift?.ShiftNumber ?? order.ShiftId,
            OrderTypeId = order.OrderTypeId,
            OrderTypeName = order.OrderType?.Name ?? ResolveOrderTypeLabel(order.OrderTypeId),
            OrderStatusId = order.OrderStatusId,
            OrderStatusName = order.OrderStatus?.Name ?? order.OrderStatusId.ToString(CultureInfo.InvariantCulture),
            CustomerId = order.CustomerId,
            CustomerName = order.Customer?.Name,
            CustomerPhone = order.Customer?.Phone,
            DeliveryAddress = BuildDeliveryAddress(order.Location),
            LocationId = order.LocationId,
            LocationIsMain = order.Location?.isMain,
            DeliveryZoneId = order.Location?.DeliveryZoneId,
            DeliveryZoneName = order.Location?.DeliveryZone?.Name,
            DeliveryFee = order.DeliveryFee,
            TotalAmount = order.OrderTypeId == (int)OrderTypeEnum.Delivery
                ? order.TotalAmount
                : order.SubTotal,
            OrderNotes = order.Notes,
            CreatedAt = order.CreatedAt,
            LeavedWithDriverAt = order.LeavedWithDriverAt,
            ArrivedAt = order.ArrivedAt,
            DriverId = order.DriverId,
            DriverName = order.Driver?.Name,
            OrderItems = order.OrderItems.Select(item => new GetOrderItemDto
            {
                Id = item.ProductId,
                Name = item.Product?.Name ?? $"#{item.ProductId}",
                quantity = item.Quantity,
                Price = item.UnitPrice,
                notes = item.Notes,
                addOns = (item.OrderItemAddOns ?? new List<OrderItemAddOn>())
                    .Select(orderItemAddOn => new GetAddOnDto
                    {
                        Id = orderItemAddOn.AddOnId,
                        Name = orderItemAddOn.AddOn?.Name ?? $"#{orderItemAddOn.AddOnId}",
                        Price = orderItemAddOn.UnitPrice,
                        IsActive = orderItemAddOn.AddOn?.IsActive ?? false
                    })
                    .ToList()
            }).ToList()
        };
    }

    private static string? BuildDeliveryAddress(Location? location)
    {
        if (location == null) return null;
        if (!string.IsNullOrWhiteSpace(location.FullAddress)) return location.FullAddress.Trim();

        var parts = new List<string>();
        if (!string.IsNullOrWhiteSpace(location.Street)) parts.Add(location.Street.Trim());
        if (!string.IsNullOrWhiteSpace(location.Home)) parts.Add($"عقار {location.Home.Trim()}");
        if (location.Floor.HasValue) parts.Add($"الدور {location.Floor.Value}");
        if (location.ApartmentNumber.HasValue) parts.Add($"شقة {location.ApartmentNumber.Value}");
        if (!string.IsNullOrWhiteSpace(location.Notes)) parts.Add(location.Notes.Trim());
        return parts.Count == 0 ? null : string.Join("، ", parts);
    }

    private static bool IsProductAvailable(string? availabilityStatus)
    {
        if (string.IsNullOrWhiteSpace(availabilityStatus))
        {
            return false;
        }

        var normalized = availabilityStatus.Trim();
        return normalized.Equals("Available", StringComparison.OrdinalIgnoreCase) ||
            normalized == "متاح";
    }

    private async Task<string> GetNextOrderNumberForShiftAsync(int shiftId, int shiftNumber)
    {
        var lockResource = $"Raslan:OrderSequence:Shift:{shiftId}";
        await db.Database.ExecuteSqlInterpolatedAsync($@"
            DECLARE @LockResult int;
            EXEC @LockResult = sys.sp_getapplock
                @Resource = {lockResource},
                @LockMode = 'Exclusive',
                @LockOwner = 'Transaction',
                @LockTimeout = 10000;
            IF @LockResult < 0
                THROW 51000, 'Could not allocate an order number for the current shift.', 1;");

        var sequence = await db.Orders.CountAsync(order => order.ShiftId == shiftId) + 1;
        return $"ORD-{sequence:0000}-S{shiftNumber:0000}";
    }

    private static string BuildOrderReceiptPayload(
        string receiptType,
        Order order,
        IReadOnlyList<OrderItemMinimal> orderItems,
        IReadOnlyDictionary<int, decimal> productPriceById,
        IReadOnlyDictionary<int, string> productNameById,
        IReadOnlyDictionary<int, decimal> addOnPriceById,
        IReadOnlyDictionary<int, string> addOnNameById,
        OrderDeliveryPrintData? deliveryData,
        string? driverName = null)
    {
        const string separator = "----------------------------------------";
        var receiptItems = orderItems.Select(item =>
        {
            var addOnIds = item.addOnIds?
                .Where(id => id > 0)
                .Distinct()
                .ToList() ?? new List<int>();
            var unitPrice = productPriceById.TryGetValue(item.id, out var price) ? price : 0m;
            var addOns = addOnIds.Select(addOnId => new OrderReceiptAddOnData
            {
                AddOnId = addOnId,
                Name = addOnNameById.TryGetValue(addOnId, out var name) ? name : $"#{addOnId}",
                Price = addOnPriceById.TryGetValue(addOnId, out var addOnPrice) ? addOnPrice : 0m
            }).ToList();

            return new OrderReceiptItemData
            {
                ProductId = item.id,
                ProductName = productNameById.TryGetValue(item.id, out var productName) ? productName : $"#{item.id}",
                Quantity = item.quantity,
                UnitPrice = unitPrice,
                Notes = item.notes?.Trim() ?? string.Empty,
                AddOns = addOns,
                LineTotal = (unitPrice + addOns.Sum(addOn => addOn.Price)) * item.quantity
            };
        }).ToList();

        var printableLines = new List<string>
        {
            "مطعم رسلان",
            receiptType == "EditedOrderKitchenTicket" ? "تذكرة طلب معدلة" : "تذكرة طلب",
            separator,
            $"رقم الطلب: {order.OrderNumber}",
            $"نوع الطلب: {ResolveOrderTypeLabel(order.OrderTypeId)}",
            $"وقت الطلب: {order.CreatedAt:dd-MM-yyyy HH:mm}",
            $"رقم العميل: {(order.CustomerId.HasValue ? order.CustomerId.Value.ToString() : "-")}",
            separator,
            "الأصناف",
            separator
        };

        foreach (var item in receiptItems)
        {
            printableLines.Add($"{item.ProductName} x{item.Quantity} = {FormatAmount(item.LineTotal)} EGP");
            if (item.AddOns.Count > 0)
            {
                printableLines.Add("الإضافات: " + string.Join("، ", item.AddOns.Select(addOn => addOn.Name)));
            }

            if (!string.IsNullOrWhiteSpace(item.Notes))
            {
                printableLines.Add($"ملاحظات الصنف: {item.Notes}");
            }
        }

        if (!string.IsNullOrWhiteSpace(order.Notes))
        {
            printableLines.Add(separator);
            printableLines.Add($"ملاحظات الطلب: {order.Notes}");
            printableLines.Add(separator);
        }

        printableLines.Add($"بدون توصيل: {FormatAmount(order.SubTotal)} EGP");
        printableLines.Add($"رسوم التوصيل: {FormatAmount(order.DeliveryFee)} EGP");
        printableLines.Add($"المطلوب: {FormatAmount(order.TotalAmount)} EGP");
        printableLines.Add(separator);
        printableLines.Add("شكرا لزيارتكم");

        var printableText = string.Join(Environment.NewLine, printableLines);

        return JsonSerializer.Serialize(new
        {
            ReceiptType = receiptType,
            order.Id,
            order.OrderNumber,
            order.OrderTypeId,
            order.CustomerId,
            order.SubTotal,
            order.DeliveryFee,
            order.TotalAmount,
            order.Notes,
            order.CreatedAt,
            CustomerName = deliveryData?.CustomerName,
            CustomerPhone = deliveryData?.CustomerPhone,
            DeliveryZoneName = deliveryData?.DeliveryZoneName,
            DeliveryAddress = deliveryData?.DeliveryAddress,
            DriverName = driverName,
            Items = receiptItems,
            PrintableText = printableText
        });
    }

    private async Task<string> BuildPersistedOrderReceiptPayloadAsync(
        string receiptType,
        int orderId,
        string? driverName = null)
    {
        var order = await db.Orders
            .AsNoTracking()
            .Include(o => o.OrderItems)
                .ThenInclude(item => item.Product)
            .Include(o => o.OrderItems)
                .ThenInclude(item => item.OrderItemAddOns!)
                    .ThenInclude(orderItemAddOn => orderItemAddOn.AddOn)
            .FirstOrDefaultAsync(o => o.Id == orderId);

        if (order == null)
        {
            throw new InvalidOperationException("Order receipt data could not be loaded.");
        }

        var orderItems = order.OrderItems.Select(item => new OrderItemMinimal
        {
            id = item.ProductId,
            quantity = item.Quantity,
            notes = item.Notes,
            addOnIds = item.OrderItemAddOns?
                .Select(orderItemAddOn => orderItemAddOn.AddOnId)
                .ToList()
        }).ToList();

        var productPriceById = order.OrderItems
            .GroupBy(item => item.ProductId)
            .ToDictionary(group => group.Key, group => group.First().UnitPrice);
        var productNameById = order.OrderItems
            .GroupBy(item => item.ProductId)
            .ToDictionary(
                group => group.Key,
                group => group.First().Product?.Name ?? $"#{group.Key}");
        var addOnRows = order.OrderItems
            .SelectMany(item => item.OrderItemAddOns ?? new List<OrderItemAddOn>())
            .GroupBy(orderItemAddOn => orderItemAddOn.AddOnId)
            .Select(group => group.First())
            .ToList();
        var addOnPriceById = addOnRows.ToDictionary(row => row.AddOnId, row => row.UnitPrice);
        var addOnNameById = addOnRows.ToDictionary(
            row => row.AddOnId,
            row => row.AddOn?.Name ?? $"#{row.AddOnId}");
        var deliveryData = await LoadOrderDeliveryPrintDataAsync(order.CustomerId, order.LocationId);

        return BuildOrderReceiptPayload(
            receiptType,
            order,
            orderItems,
            productPriceById,
            productNameById,
            addOnPriceById,
            addOnNameById,
            deliveryData,
            driverName);
    }

    private async Task RefreshDriverStatusAsync(int driverId)
    {
        var driver = await db.Drivers.FirstOrDefaultAsync(d => d.Id == driverId);
        if (driver == null || !driver.IsActive || driver.DriverStatusId == (int)DriverStatusEnum.Inactive)
        {
            return;
        }

        var hasActiveOrders = await db.Orders
            .AsNoTracking()
            .AnyAsync(order =>
                order.DriverId == driverId &&
                (order.OrderStatusId == (int)OrderStatusEnum.Assigned ||
                 order.OrderStatusId == (int)OrderStatusEnum.OutForDelivery));

        driver.DriverStatusId = hasActiveOrders
            ? (int)DriverStatusEnum.Busy
            : (int)DriverStatusEnum.Available;
    }

    private async Task<OrderDeliveryPrintData?> LoadOrderDeliveryPrintDataAsync(
        int? customerId,
        int? locationId)
    {
        if (!customerId.HasValue || !locationId.HasValue)
        {
            return null;
        }

        var location = await db.Locations
            .AsNoTracking()
            .Where(l => l.Id == locationId.Value && l.CustomerId == customerId.Value)
            .Select(l => new
            {
                CustomerName = l.Customer != null ? l.Customer.Name : string.Empty,
                CustomerPhone = l.Customer != null ? l.Customer.Phone : string.Empty,
                DeliveryZoneName = l.DeliveryZone != null ? l.DeliveryZone.Name : string.Empty,
                l.FullAddress,
                l.Street,
                l.Home,
                l.Floor,
                l.ApartmentNumber,
                l.Notes
            })
            .FirstOrDefaultAsync();

        if (location == null)
        {
            return null;
        }

        var addressParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(location.Street)) addressParts.Add(location.Street.Trim());
        if (!string.IsNullOrWhiteSpace(location.Home)) addressParts.Add($"عقار {location.Home.Trim()}");
        if (location.Floor.HasValue) addressParts.Add($"الدور {location.Floor.Value}");
        if (location.ApartmentNumber.HasValue) addressParts.Add($"شقة {location.ApartmentNumber.Value}");
        if (!string.IsNullOrWhiteSpace(location.Notes)) addressParts.Add(location.Notes.Trim());

        return new OrderDeliveryPrintData
        {
            CustomerName = location.CustomerName,
            CustomerPhone = location.CustomerPhone,
            DeliveryZoneName = location.DeliveryZoneName,
            DeliveryAddress = !string.IsNullOrWhiteSpace(location.FullAddress)
                ? location.FullAddress.Trim()
                : string.Join("، ", addressParts)
        };
    }

    private sealed class OrderDeliveryPrintData
    {
        public string CustomerName { get; set; } = string.Empty;
        public string CustomerPhone { get; set; } = string.Empty;
        public string DeliveryZoneName { get; set; } = string.Empty;
        public string DeliveryAddress { get; set; } = string.Empty;
    }

    private sealed class OrderReceiptItemData
    {
        public int ProductId { get; set; }
        public string ProductName { get; set; } = string.Empty;
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public string Notes { get; set; } = string.Empty;
        public decimal LineTotal { get; set; }
        public List<OrderReceiptAddOnData> AddOns { get; set; } = new();
    }

    private sealed class OrderReceiptAddOnData
    {
        public int AddOnId { get; set; }
        public string Name { get; set; } = string.Empty;
        public decimal Price { get; set; }
    }

    private static string ResolveOrderTypeLabel(int orderTypeId)
    {
        return orderTypeId switch
        {
            (int)OrderTypeEnum.Delivery => "دليفري",
            (int)OrderTypeEnum.TakeAway => "تيك أواي",
            (int)OrderTypeEnum.DineIn => "صالة",
            _ => "غير معروف"
        };
    }

    private static string FormatAmount(decimal amount)
    {
        return amount.ToString("0.00", CultureInfo.InvariantCulture);
    }

    private async Task<decimal?> ResolveDeliveryFeeForLocationAsync(int customerId, int locationId)
    {
        return await db.Locations
            .AsNoTracking()
            .Where(l => l.Id == locationId && l.CustomerId == customerId)
            .Select(l => (decimal?)l.DeliveryZone!.DeliveryCost)
            .FirstOrDefaultAsync();
    }

    [HttpGet("TrackingDrivers/AllDriversTracked")]
    [Authorize(Roles = "Admin,SuperAdmin,CallCenter")]
    public async Task<IActionResult> GetAllDriversTracked()
    {
        var allDriversTracked = await driversRepo.GetAllDriversTracked();
        return Ok(allDriversTracked);
    }





}
