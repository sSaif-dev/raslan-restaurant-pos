using Microsoft.EntityFrameworkCore;
using System.Data;
using System.Text.Json;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.Dashboard;
using Server.returnObjects.Pages.DriversManagement;
using Server.returnObjects.Pages.Orders;
using Server.returnObjects.Pages.Reports;
using Server.Services;

namespace Server.Repos.OrdersRepo
{
    public class OrdersRepo : GenericRepo<Order>, IOrdersRepo
    {
        private readonly ITimeService timeService;
        protected IGetDateHelper getDateHelper;
        protected IShiftRepo shiftRepo;
        public OrdersRepo(
            AppDbContext db,
            ITimeService _timeService,
            IGetDateHelper getDateHelper,
            IShiftRepo shiftRepo) : base(db)
        {
            timeService = _timeService;
            this.getDateHelper = getDateHelper;
            this.shiftRepo = shiftRepo;
        }

        public async Task<GetTodayOrdersCountAndPercentage> GetTodayOrdersCountAndPercentage()
        {
            // Performatized Approved By Visiliki: dashboard cards are now shift-based (current vs previous shift).
            var currentShift = await db.Shifts
                .AsNoTracking()
                .Where(s => s.IsOpen && s.ClosedAt == null)
                .OrderByDescending(s => s.OpenedAt)
                .Select(s => new { s.Id, s.OpenedAt })
                .FirstOrDefaultAsync();

            if (currentShift == null)
            {
                return new GetTodayOrdersCountAndPercentage
                {
                    TodayOrdersCount = 0,
                    Percentage = 0
                };
            }

            var previousShiftId = await db.Shifts
                .AsNoTracking()
                .Where(s => s.ClosedAt != null && s.ClosedAt <= currentShift.OpenedAt)
                .OrderByDescending(s => s.ClosedAt)
                .Select(s => (int?)s.Id)
                .FirstOrDefaultAsync();

            var shiftIdsToCompare = new List<int> { currentShift.Id };
            if (previousShiftId.HasValue)
            {
                shiftIdsToCompare.Add(previousShiftId.Value);
            }

            var counts = await db.Orders
                .AsNoTracking()
                .Where(o => shiftIdsToCompare.Contains(o.ShiftId))
                .GroupBy(o => o.ShiftId)
                .Select(g => new
                {
                    ShiftId = g.Key,
                    Count = g.Count()
                })
                .ToListAsync();

            var todayCount = counts.FirstOrDefault(x => x.ShiftId == currentShift.Id)?.Count ?? 0;
            var yesterdayCount = previousShiftId.HasValue
                ? counts.FirstOrDefault(x => x.ShiftId == previousShiftId.Value)?.Count ?? 0
                : 0;

            double percentage = 0;
            if (yesterdayCount > 0)
            {
                percentage = ((todayCount - yesterdayCount) / (double)yesterdayCount) * 100;
            }

            return new GetTodayOrdersCountAndPercentage
            {
                TodayOrdersCount = todayCount,
                Percentage = Math.Round(percentage, 2)
            };
        }




        public async Task<List<LastOrders>> GetLastOrders()
        {
            return await db.Orders
                .AsNoTracking()
                .OrderByDescending(o => o.CreatedAt)
                .Take(5)
                .Select(o => new LastOrders
                {
                    Id = o.Id,
                    OrderNumber = o.OrderNumber,
                    CustomerName = o.CustomerId == null ? "No Customer" : o.Customer.Name,
                    TotalAmount = o.TotalAmount,
                    CreatedAt = o.CreatedAt
                })
                .ToListAsync();
        }

        public async Task<List<OrdersWithoutDriver>> GetOrdersWithoutDriver()
        {
            return await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.OrderTypeId == (int)OrderTypeEnum.Delivery &&
                    o.DriverId == null &&
                    o.OrderStatusId != (int)OrderStatusEnum.Cancelled &&
                    o.OrderStatusId != (int)OrderStatusEnum.Delivered)
                .OrderByDescending(o => o.CreatedAt)// sorting by most recent orders
                .Take(5)
                .Select(o => new OrdersWithoutDriver
                {
                    Id = o.Id,
                    OrderNumber = o.OrderNumber,
                    CreatedAt = o.CreatedAt,
                    Location = o.CustomerId == null ? "no locations"
                    : o.Customer.Locations
                        .Select(l => l.Home)
                        .FirstOrDefault() ?? "no locations"
                })
                .ToListAsync();
        }


        public async Task<decimal> GetTotalUnsettledMoney()
        {
            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;

            var total = await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.OrderTypeId == delivery &&
                    o.OrderStatusId == delivered &&
                    o.DriverId != null &&
                    o.SettlementId == null
                )
                .SumAsync(o => (decimal?)o.SubTotal);

            return total ?? 0m;
        }




                // Performatized Approved By Visiliki: original version (commented for comparison)
        /*
public async Task<bool> SettleOrdersOfDriver(int driverId, int adminId, List<int> orderIds)
        {
            await using var transaction = await db.Database.BeginTransactionAsync();

            try
            {
                // Performatized Approved By Visiliki: reject invalid identifiers early
                if (driverId <= 0 || adminId <= 0)
                {
                    await transaction.RollbackAsync();
                    return false;
                }

                // Performatized Approved By Visiliki: validate order ids early to prevent incorrect settlements
                if (orderIds == null || orderIds.Count == 0)
                {
                    await transaction.RollbackAsync();
                    return false;
                }

                // Performatized Approved By Visiliki: normalize and deduplicate order ids
                var distinctOrderIds = orderIds.Where(id => id > 0).Distinct().ToList();
                if (distinctOrderIds.Count == 0)
                {
                    await transaction.RollbackAsync();
                    return false;
                }

                int delivery = (int)OrderTypeEnum.Delivery;
                int delivered = (int)OrderStatusEnum.Delivered;

                // Performatized Approved By Visiliki: ensure only delivered delivery orders for this driver are settled
                var ordersQuery = db.Orders
                    .Where(o =>
                        distinctOrderIds.Contains(o.Id) &&
                        o.DriverId == driverId &&
                        o.OrderTypeId == delivery &&
                        o.OrderStatusId == delivered &&
                        o.SettlementId == null);

                // Performatized Approved By Visiliki: verify all requested orders are valid and eligible
                var matchedCount = await ordersQuery.CountAsync();
                if (matchedCount != distinctOrderIds.Count)
                {
                    await transaction.RollbackAsync();
                    return false;
                }


                // will compute the totals in db rather than in memory
                var totals = await ordersQuery
                    .GroupBy(_ => 1)
                    .Select(g => new
                    {
                        TotalOrdersAmount = g.Sum(o => o.TotalAmount),
                        NetAmountReceived = g.Sum(o => o.TotalAmount)
                    })
                    .FirstOrDefaultAsync();

                if (totals == null)
                {
                    await transaction.RollbackAsync();
                    return false;
                }

                // Performatized Approved By Visiliki: create settlement after validation succeeds
                var settlement = new Settlement
                {
                    DriverId = driverId,
                    AdminId = adminId,
                    SettledAt = timeService.EgyptNow()
                };

                db.Settlements.Add(settlement);
                await db.SaveChangesAsync(); // get SettlementId

                settlement.TotalOrdersAmount = totals.TotalOrdersAmount;
                settlement.NetAmountReceived = totals.NetAmountReceived;
                settlement.CommissionAmount = 0m;

                // Update orders's SettlementId to the newly created settlement
                await ordersQuery.ExecuteUpdateAsync(s => s
                .SetProperty(o => o.SettlementId, settlement.Id));

                await db.SaveChangesAsync();
                await transaction.CommitAsync();
                return true;
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                throw new Exception("Error while settling orders", ex);

            }

        }
        */
        public async Task<bool> SettleOrdersOfDriver(int driverId, int adminId, List<int> orderIds)
        {
            // Performatized Approved By Visiliki: atomic settlement flow with concurrency-safe row-count validation.
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            try
            {
                if (driverId <= 0 || adminId <= 0)
                {
                    await transaction.RollbackAsync();
                    return false;
                }
                if (orderIds == null || orderIds.Count == 0)
                {
                    await transaction.RollbackAsync();
                    return false;
                }
                var distinctOrderIds = orderIds.Where(id => id > 0).Distinct().ToList();
                if (distinctOrderIds.Count == 0)
                {
                    await transaction.RollbackAsync();
                    return false;
                }
                int delivery = (int)OrderTypeEnum.Delivery;
                int delivered = (int)OrderStatusEnum.Delivered;

                var eligibleOrdersQuery = db.Orders
                    .Where(o =>
                        distinctOrderIds.Contains(o.Id) &&
                        o.DriverId == driverId &&
                        o.OrderTypeId == delivery &&
                        o.OrderStatusId == delivered &&
                        o.SettlementId == null);
                        
                var matchedCount = await eligibleOrdersQuery.CountAsync();
                if (matchedCount != distinctOrderIds.Count)
                {
                    await transaction.RollbackAsync();
                    return false;
                }
                var settlement = new Settlement
                {
                    DriverId = driverId,
                    AdminId = adminId,
                    SettledAt = timeService.EgyptNow(),
                    TotalOrdersAmount = 0m,
                    NetAmountReceived = 0m,
                    CommissionAmount = 0m
                };
                db.Settlements.Add(settlement);
                await db.SaveChangesAsync();
                var affectedRows = await db.Orders
                    .Where(o =>
                        distinctOrderIds.Contains(o.Id) &&
                        o.DriverId == driverId &&
                        o.OrderTypeId == delivery &&
                        o.OrderStatusId == delivered &&
                        o.SettlementId == null)
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(o => o.SettlementId, settlement.Id));

                // Performatized Approved By Visiliki: fail atomically if any order changed concurrently.
                if (affectedRows != distinctOrderIds.Count)
                {
                    await transaction.RollbackAsync();
                    return false;
                }
                var settledTotals = await db.Orders
                    .AsNoTracking()
                    .Where(o => o.SettlementId == settlement.Id)
                    .GroupBy(_ => 1)
                    .Select(g => new
                    {
                        OrdersCount = g.Count(),
                        TotalOrdersAmount = g.Sum(o => o.TotalAmount),
                        NetAmountReceived = g.Sum(o => o.SubTotal)
                    })
                    .FirstOrDefaultAsync();
                if (settledTotals == null || settledTotals.OrdersCount != distinctOrderIds.Count)
                {
                    await transaction.RollbackAsync();
                    return false;
                }
                settlement.TotalOrdersAmount = settledTotals.TotalOrdersAmount;
                settlement.NetAmountReceived = settledTotals.NetAmountReceived;
                settlement.CommissionAmount = 0m;

                var settledOrders = await db.Orders
                    .AsNoTracking()
                    .Where(o => o.SettlementId == settlement.Id)
                    .Select(o => new { o.Id, o.OrderNumber, o.ShiftId, o.TotalAmount, o.SubTotal })
                    .ToListAsync();

                db.OrderActionLogs.AddRange(settledOrders.Select(o => new OrderActionLog
                {
                    OrderId = o.Id,
                    OrderNumberSnapshot = o.OrderNumber,
                    ActionTypeId = OrderActionActivityTypeEnum.SettledOrder,
                    ActorUserId = adminId,
                    ActionOccuredAt = settlement.SettledAt,
                    ShiftId = o.ShiftId,
                    MetadataJson = JsonSerializer.Serialize(new
                    {
                        SettlementId = settlement.Id,
                        DriverId = driverId,
                        o.TotalAmount,
                        RequiredAmount = o.SubTotal
                    })
                }));
                await db.SaveChangesAsync();
                await transaction.CommitAsync();
                return true;
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                throw new Exception("Error while settling orders", ex);
            }
        }
        // ###### Orders Page
        // Delivery sub-Page

        public async Task<List<TodaysDeliveryOrders>> GetShiftDeliveryOrdersPaginated(int shiftScope, int skip, int take)
        {
            if (skip < 0) skip = 0;
            if (take <= 0) take = 10;
            if (take > 50) take = 50;

            // 0 => previous closed shift
            // 1 => current open shift

            int targetShiftId = await shiftRepo.GetShiftIdBasedOnShiftScope(shiftScope);
            if (targetShiftId <= 0)
            {
                return new List<TodaysDeliveryOrders>();
            }  

            return await GetDeliveryOrdersPageAsync(
                db.Orders.Where(o => o.OrderTypeId == (int)OrderTypeEnum.Delivery && o.ShiftId == targetShiftId),
                skip,
                take);
        }

        public async Task<List<TodaysDeliveryOrders>> GetDeliveryOrdersPaginatedSpecificDate(DateTime day, int skip, int take)
        {
            if (skip < 0) skip = 0;
            if (take <= 0) take = 10;
            if (take > 50) take = 50;

            var startDate = day.Date;
            var endDate = startDate.AddDays(1);

            return await GetDeliveryOrdersPageAsync(
                db.Orders.Where(o => o.OrderTypeId == (int)OrderTypeEnum.Delivery
                                     && o.CreatedAt >= startDate
                                     && o.CreatedAt < endDate),
                skip,
                take);
        }

        public async Task<List<TodaysDeliveryOrders>> GetDeliveryOrdersPaginatedDateRange(DateTime startDate, DateTime endDate, int skip, int take)
        {
            if (skip < 0) skip = 0;
            if (take <= 0) take = 10;
            if (take > 50) take = 50;

            var start = startDate.Date;
            var end = endDate.Date.AddDays(1);

            return await GetDeliveryOrdersPageAsync(
                db.Orders.Where(o => o.OrderTypeId == (int)OrderTypeEnum.Delivery
                                     && o.CreatedAt >= start
                                     && o.CreatedAt < end),
                skip,
                take);
        }

        private async Task<List<TodaysDeliveryOrders>> GetDeliveryOrdersPageAsync(IQueryable<Order> query, int skip, int take)
        {
            var orders = await query
                .AsNoTracking()
                .Include(o => o.OrderType)
                .Include(o => o.OrderStatus)
                .Include(o => o.Customer)
                    .ThenInclude(c => c.Locations)
                        .ThenInclude(l => l.DeliveryZone)
                .Include(o => o.Location)
                    .ThenInclude(l => l.DeliveryZone)
                .Include(o => o.Driver)
                .Include(o => o.OrderItems)
                    .ThenInclude(oi => oi.Product)
                .Include(o => o.OrderItems)
                    .ThenInclude(oi => oi.OrderItemAddOns)
                        .ThenInclude(oia => oia.AddOn)
                .OrderByDescending(o => o.CreatedAt)
                .ThenByDescending(o => o.Id)
                .Skip(skip)
                .Take(take)
                .AsSplitQuery()
                .ToListAsync();

            return orders.Select(o =>
            {
                var location = ResolveDeliveryLocation(o);

                return new TodaysDeliveryOrders
                {
                    OrderId = o.Id,
                    OrderNumber = o.OrderNumber,
                    OrderType = o.OrderType.Name,
                    OrderStatus = o.OrderStatus.Name,
                    CustomerId = o.CustomerId ?? 0,
                    CustomerName = o.Customer?.Name ?? "No Customer",
                    CustomerPhone = o.Customer?.Phone ?? "No Phone",
                    DeliveryAddress = FormatDeliveryAddress(location),
                    LocationId = location?.Id,
                    LocationIsMain = location?.isMain,
                    createdAt = o.CreatedAt,
                    LeavedWithDriverAt = o.LeavedWithDriverAt,
                    ArrivedAt = o.ArrivedAt,
                    OrderItems = o.OrderItems
                        .Select(oi => new GetOrderItemDto
                        {
                            Id = oi.ProductId,
                            Name = oi.Product.Name,
                            quantity = oi.Quantity,
                            Price = oi.UnitPrice,
                            notes = oi.Notes,
                            addOns = oi.OrderItemAddOns
                                .Select(oia => new GetAddOnDto
                                {
                                    Id = oia.AddOn.Id,
                                    Name = oia.AddOn.Name,
                                    Price = oia.UnitPrice,
                                    IsActive = oia.AddOn.IsActive
                                })
                                .ToList()
                        })
                        .ToList(),
                    DeliveryFee = o.DeliveryFee,
                    TotalAmount = o.TotalAmount,
                    DriverId = o.DriverId,
                    DriverName = o.Driver?.Name,
                    OrderNotes = o.Notes,
                    DeliveryZoneId = location?.DeliveryZoneId ?? 0,
                    DeliveryZoneName = location?.DeliveryZone?.Name
                };
            }).ToList();
        }

        private static Location? ResolveDeliveryLocation(Order order)
        {
            return order.Location
                ?? order.Customer?.Locations
                    .OrderByDescending(l => l.isMain)
                    .ThenBy(l => l.Id)
                    .FirstOrDefault();
        }

        private static string FormatDeliveryAddress(Location? location)
        {
            if (location == null)
                return "No Address";

            if (!string.IsNullOrWhiteSpace(location.FullAddress))
                return location.FullAddress.Trim();

            var parts = new[]
            {
                location.Title,
                location.Street,
                location.City,
                location.Home,
                location.Floor.HasValue ? $"Floor {location.Floor.Value}" : null,
                location.ApartmentNumber.HasValue ? $"Apartment {location.ApartmentNumber.Value}" : null,
                location.Notes
            };

            var address = string.Join(" - ", parts.Where(part => !string.IsNullOrWhiteSpace(part)).Select(part => part!.Trim()));
            return string.IsNullOrWhiteSpace(address) ? "No Address" : address;
        }


        // TakeAway, DineIn sub-Pages

        public async Task<List<ListTodayOrders>> GetShiftNotDeliveryOrdersPaginated(int shiftScope, int orderTypeId, int skip, int take)
        {
            if (skip < 0) skip = 0;
            if (take <= 0) take = 10;
            if (take > 50) take = 50;


            if (orderTypeId == (int)OrderTypeEnum.Delivery)
                return new List<ListTodayOrders>();


            // 0 => previous closed shift
            // 1 => current open shift

            int targetShiftId = await shiftRepo.GetShiftIdBasedOnShiftScope(shiftScope);

           
            if (targetShiftId <= 0)
            {
                return new List<ListTodayOrders>();
            }

            return await db.Orders
               .AsNoTracking()
               .Where(o => o.OrderTypeId == orderTypeId && o.ShiftId == targetShiftId)
               .OrderByDescending(o => o.CreatedAt)
               .ThenByDescending(o => o.Id)
               .Skip(skip)
               .Take(take)
               .Select(o => new ListTodayOrders
               {
                   OrderId = o.Id,
                   OrderNumber = o.OrderNumber,
                   OrderTypeName = o.OrderType.Name,
                   OrderStatusId = o.OrderStatusId,
                   OrderStatusName = o.OrderStatus.Name,
                   createdAt = o.CreatedAt,
                   OrderNotes = o.Notes,
                   OrderItems = o.OrderItems
                       .Select(oi => new GetOrderItemDto
                       {
                           Id = oi.ProductId,
                           Name = oi.Product.Name,
                           quantity = oi.Quantity,
                           Price = oi.UnitPrice,
                           notes = oi.Notes,
                            addOns = oi.OrderItemAddOns
                                .Select(oia => new GetAddOnDto
                                {
                                    Id = oia.AddOn.Id,
                                    Name = oia.AddOn.Name,
                                    Price = oia.UnitPrice,
                                    IsActive = oia.AddOn.IsActive

                                })
                                .ToList() ?? new List<GetAddOnDto>()
                       })
                       .ToList(),
                   TotalAmount = o.SubTotal // without delivery fees
               })
               .ToListAsync();

        }

        public async Task<List<ListTodayOrders>> GetNotDeliveryOrdersPaginatedSpecificDate(DateTime day, int orderTypeId, int skip, int take)
        {
            if (skip < 0) skip = 0;
            if (take <= 0) take = 10;
            if (take > 50) take = 50;

            if (orderTypeId == (int)OrderTypeEnum.Delivery)
                return new List<ListTodayOrders>();

            var startDate = day.Date;
            var endDate = startDate.AddDays(1);

            return await db.Orders
               .AsNoTracking()
               .Where(o => o.OrderTypeId == orderTypeId
                           && o.CreatedAt >= startDate
                           && o.CreatedAt < endDate)
               .OrderByDescending(o => o.CreatedAt)
               .ThenByDescending(o => o.Id)
               .Skip(skip)
               .Take(take)
               .Select(o => new ListTodayOrders
               {
                   OrderId = o.Id,
                   OrderNumber = o.OrderNumber,
                   OrderTypeName = o.OrderType.Name,
                   OrderStatusId = o.OrderStatusId,
                   OrderStatusName = o.OrderStatus.Name,
                   createdAt = o.CreatedAt,
                   OrderNotes = o.Notes,
                   OrderItems = o.OrderItems
                       .Select(oi => new GetOrderItemDto
                       {
                            Id = oi.ProductId,
                           Name = oi.Product.Name,
                           quantity = oi.Quantity,
                           Price = oi.UnitPrice,
                           notes = oi.Notes,
                            addOns = oi.OrderItemAddOns
                                .Select(oia => new GetAddOnDto
                                {
                                    Id = oia.AddOn.Id,
                                    Name = oia.AddOn.Name,
                                    Price = oia.UnitPrice,
                                    IsActive = oia.AddOn.IsActive

                                })
                                .ToList() ?? new List<GetAddOnDto>()
                       })
                       .ToList(),
                   TotalAmount = o.SubTotal // without delivery fees
               })
               .ToListAsync();
        }

        public async Task<List<ListTodayOrders>> GetNotDeliveryOrdersPaginatedDateRange(DateTime startDate, DateTime endDate, int orderTypeId, int skip, int take)
        {
            if (skip < 0) skip = 0;
            if (take <= 0) take = 10;
            if (take > 50) take = 50;

            if (orderTypeId == (int)OrderTypeEnum.Delivery)
                return new List<ListTodayOrders>();

            var start = startDate.Date;
            var end = endDate.Date.AddDays(1);

            return await db.Orders
               .AsNoTracking()
               .Where(o => o.OrderTypeId == orderTypeId
                           && o.CreatedAt >= start
                           && o.CreatedAt < end)
               .OrderByDescending(o => o.CreatedAt)
               .ThenByDescending(o => o.Id)
               .Skip(skip)
               .Take(take)
               .Select(o => new ListTodayOrders
               {
                   OrderId = o.Id,
                   OrderNumber = o.OrderNumber,
                   OrderTypeName = o.OrderType.Name,
                   OrderStatusId = o.OrderStatusId,
                   OrderStatusName = o.OrderStatus.Name,
                   createdAt = o.CreatedAt,
                   OrderNotes = o.Notes,
                   OrderItems = o.OrderItems
                       .Select(oi => new GetOrderItemDto
                       {
                            Id = oi.ProductId,
                           Name = oi.Product.Name,
                           quantity = oi.Quantity,
                           Price = oi.UnitPrice,
                           notes = oi.Notes,
                            addOns = oi.OrderItemAddOns
                                .Select(oia => new GetAddOnDto
                                {
                                    Id = oia.AddOn.Id,
                                    Name = oia.AddOn.Name,
                                    Price = oia.UnitPrice,
                                    IsActive = oia.AddOn.IsActive

                                })
                                .ToList() ?? new List<GetAddOnDto>()
                       })
                       .ToList(),
                   TotalAmount = o.SubTotal // without delivery fees
               })
               .ToListAsync();
        }

        // ###### Reports Page
        // Financials sub-page
        // Performatized Approved By Visiliki: original version (commented for comparison)   
        public async Task<List<OrdersGraphReport>> GetOrdersGraphReport(int num)
        {
            if (num != 24 && num != 7 && num != 30 && num != 365)
            {
                return new List<OrdersGraphReport>();
            }

            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;
            int cancelled = (int)OrderStatusEnum.Cancelled;
            var (startDate, endDate) = GetReportDateRange(num);

            // Performatized Approved By Visiliki: aggregate by calendar day first, then compute weekday averages.
            var dailyStats = await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.CreatedAt >= startDate &&
                    o.CreatedAt < endDate &&
                    (
                        (o.OrderTypeId == delivery && o.OrderStatusId == delivered) ||
                        (o.OrderTypeId != delivery && o.OrderStatusId != cancelled)
                    )
                )
                .GroupBy(o => o.CreatedAt.Date)
                .Select(g => new
                {
                    Day = g.Key,
                    NumberOfOrders = g.Count(),
                    TotalSales = g.Sum(x => x.SubTotal)
                })
                .ToListAsync();

            var weekdayBuckets = new Dictionary<DayOfWeek, (int TotalOrders, decimal TotalSales)>();

            foreach (var item in dailyStats)
            {
                var dayOfWeek = item.Day.DayOfWeek;
                if (!weekdayBuckets.TryGetValue(dayOfWeek, out var current))
                {
                    current = (0, 0m);
                }

                weekdayBuckets[dayOfWeek] = (
                    current.TotalOrders + item.NumberOfOrders,
                    current.TotalSales + item.TotalSales
                );
            }

            var orderedWeekDays = new[]
            {
                DayOfWeek.Saturday,
                DayOfWeek.Sunday,
                DayOfWeek.Monday,
                DayOfWeek.Tuesday,
                DayOfWeek.Wednesday,
                DayOfWeek.Thursday,
                DayOfWeek.Friday
            };

            return orderedWeekDays
                .Select(day =>
                {
                    weekdayBuckets.TryGetValue(day, out var bucket);
                    var calendarDays = CountCalendarDays(startDate, endDate, day);

                    var averageOrders = calendarDays > 0
                        ? (int)Math.Round(
                            bucket.TotalOrders / (double)calendarDays,
                            MidpointRounding.AwayFromZero)
                        : 0;

                    return new OrdersGraphReport
                    {
                        Day = day.ToString(),
                        NumberOfOrders = averageOrders,
                        TotalSales = calendarDays > 0
                            ? Math.Round(bucket.TotalSales / calendarDays, 2, MidpointRounding.AwayFromZero)
                            : 0m
                    };
                })
                .ToList();
        }
        
       


        // Used in Reports Page - Performance and Operations sub-page
        
        public async Task<List<OrderTypeDistribution>> GetOrdersTypeDistibution(int num)
        {
            // Performatized Approved By Visiliki: fail fast on invalid ranges to avoid massive scans
            if (num != 24 && num != 7 && num != 30 && num != 365)
            {
                return new List<OrderTypeDistribution>();
            }

            DateTime startDate = DateTime.MinValue;
            DateTime endDate = timeService.EgyptNow();

            if (num == 24)
            {
                startDate = getDateHelper.GetStartDateForDay();
            }

            else if (num == 7)
            {
                startDate = getDateHelper.GetStartDateForWeek();
            }

            else if (num == 30)
            {
                startDate = getDateHelper.GetStartDateForMonth();
            }

            else if (num == 365)
            {
                startDate = getDateHelper.GetStartDateForYear();
            }

            var orderTypeDistribution = await db.Orders
                .AsNoTracking()
                .Where(o => o.CreatedAt >= startDate && o.CreatedAt < endDate &&
                    (
                        (o.OrderTypeId == (int)OrderTypeEnum.Delivery &&
                        o.OrderStatusId == (int)OrderStatusEnum.Delivered)
                        ||
                        (o.OrderTypeId != (int)OrderTypeEnum.Delivery &&
                        o.OrderStatusId != (int)OrderStatusEnum.Cancelled)
                    )
                )
                .GroupBy(o => o.OrderTypeId)
                .Select(g => new OrderTypeDistribution
                {
                    OrderTypeId = g.Key,
                    OrderTypeName = g.Select(x => x.OrderType.Name).FirstOrDefault() ?? "",
                    NumberOfOrders = g.Count()
                })
                .OrderByDescending(o => o.NumberOfOrders)
                .ToListAsync();

            return orderTypeDistribution;
        }
        
     


        // Used in Reports Page - Performance and Operations sub-page
        // it will return peak hours weekaly
        // Performatized Approved By Visiliki: original version (commented for comparison)
        
        public async Task<List<PeakTimesReport>> GetPeakTimesReport(int num)
        {
            if (num != 24 && num != 7 && num != 30 && num != 365)
            {
                return new List<PeakTimesReport>();
            }

            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;
            int cancelled = (int)OrderStatusEnum.Cancelled;
            var (startDate, endDate) = GetReportDateRange(num);

            // Performatized Approved By Visiliki: average per hour = total hour orders / days where this hour had orders.
            var hourlyDailyStats = await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.CreatedAt >= startDate &&
                    o.CreatedAt < endDate &&
                    (
                        (o.OrderTypeId == delivery && o.OrderStatusId == delivered) ||
                        (o.OrderTypeId != delivery && o.OrderStatusId != cancelled)
                    )
                )
                .GroupBy(o => new { Day = o.CreatedAt.Date, Hour = o.CreatedAt.Hour })
                .Select(g => new
                {
                    g.Key.Hour,
                    OrdersCount = g.Count()
                })
                .ToListAsync();

            var hourBuckets = new Dictionary<int, int>();

            foreach (var item in hourlyDailyStats)
            {
                if (!hourBuckets.TryGetValue(item.Hour, out var current))
                {
                    current = 0;
                }

                hourBuckets[item.Hour] = current + item.OrdersCount;
            }

            var result = new List<PeakTimesReport>(24);
            var calendarDaysInRange = CountCalendarDays(startDate, endDate);
            for (int hour = 0; hour < 24; hour++)
            {
                hourBuckets.TryGetValue(hour, out var totalOrders);

                var averageOrders = calendarDaysInRange > 0
                    ? (int)Math.Round(
                        totalOrders / (double)calendarDaysInRange,
                        MidpointRounding.AwayFromZero)
                    : 0;

                result.Add(new PeakTimesReport
                {
                    Hour = $"{hour:00}:00",
                    NumberOfOrders = averageOrders
                });
            }

            return result;
        }

        private (DateTime StartDate, DateTime EndDate) GetReportDateRange(int num)
        {
            var endDate = timeService.EgyptNow();
            var startDate = num switch
            {
                24 => getDateHelper.GetStartDateForDay(),
                7 => getDateHelper.GetStartDateForWeek(),
                30 => getDateHelper.GetStartDateForMonth(),
                365 => getDateHelper.GetStartDateForYear(),
                _ => endDate
            };

            return (startDate, endDate);
        }

        private static int CountCalendarDays(DateTime startDate, DateTime endDate)
        {
            var start = startDate.Date;
            var end = endDate.Date;
            if (endDate.TimeOfDay > TimeSpan.Zero)
            {
                end = end.AddDays(1);
            }

            return Math.Max(0, (end - start).Days);
        }

        private static int CountCalendarDays(DateTime startDate, DateTime endDate, DayOfWeek dayOfWeek)
        {
            var count = 0;
            var start = startDate.Date;
            var end = endDate.Date;
            if (endDate.TimeOfDay > TimeSpan.Zero)
            {
                end = end.AddDays(1);
            }

            for (var day = start; day < end; day = day.AddDays(1))
            {
                if (day.DayOfWeek == dayOfWeek)
                {
                    count++;
                }
            }

            return count;
        }
        
       
    }

}
