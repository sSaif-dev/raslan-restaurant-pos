using Microsoft.EntityFrameworkCore;
using Server.DTos;
using Server.Data;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.DriversManagement;
using Server.returnObjects.Pages.Orders;
using Server.returnObjects.Pages.Reports;
using Server.Services;

namespace Server.Repos
{
    public class DriversRepo : GenericRepo<Driver>, IDriversRepo
    {
        protected IOrdersRepo ordersRepo;
        protected IGetDateHelper getDateHelper;
        protected ITimeService timeService;
        public DriversRepo(AppDbContext db, IOrdersRepo ordersRepo, IGetDateHelper getDateHelper, ITimeService timeService) : base(db)
        {
            this.ordersRepo = ordersRepo;
            this.getDateHelper = getDateHelper;
            this.timeService = timeService;
        }

        public async Task<bool> IsValidDriver(int driverId)
        {
            return await db.Drivers
                .AsNoTracking()
                .AnyAsync(d => d.Id == driverId && d.IsActive);
        }

        public async Task<Driver> GetDriverByIdWithOrders(int driverId)
        {
            return await db.Drivers
                .Include(d => d.Orders)
                .FirstOrDefaultAsync(d => d.Id == driverId);

        }

        public async Task<int> GetAvailableDriversCount()
        {

            return await db.Drivers
                .AsNoTracking()
                .Where(d =>
                    d.IsActive)
                .CountAsync();
        }

        public async Task<List<GetAllDriversList>> GetAllDriversListCustom()
        {
            int cancelled = (int)OrderStatusEnum.Cancelled;
            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;

            return await db.Drivers
                .AsNoTracking()
                .Select(d => new GetAllDriversList
                {
                    Id = d.Id,
                    Name = d.Name,
                    Phone = d.Phone,
                    TotalOrders = d.Orders.Count(o =>
                        o.OrderTypeId == delivery &&
                        o.OrderStatusId == delivered),
                    DriverStatus = d.DriverStatus.Name,
                    IsActive = d.IsActive,
                    AssignedOrders = d.Orders
                        .Where(o =>
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId != delivered &&
                            o.OrderStatusId != cancelled)
                        .Select(o => new AssignedDriverOrderInfo
                        {
                            Id = o.Id,
                            OrderNumber = o.OrderNumber,
                            CustomerName = o.CustomerId != null ? o.Customer.Name : "No Customer",
                            DeliveryAddress = o.LocationId != null
                                ? (o.Location!.FullAddress ?? o.Location.Home ?? o.Location.Street ?? o.Location.City ?? "No Address")
                                : "No Address",
                            OrderStatus = o.OrderStatus.Name,
                            Status = o.OrderStatus.Name == "OutForDelivery" ? "shipped" : o.OrderStatus.Name.ToLower(),
                            CreatedAt = o.CreatedAt,
                            LeavedWithDriverAt = o.LeavedWithDriverAt,
                            TotalAmount = o.TotalAmount
                        })
                        .ToList(),

                    // Performatized Approved By Visiliki: custody excludes cancelled and keeps settlement-eligible orders only.
                    TotalCovenantMoney = d.Orders
                        .Where(o =>
                            o.SettlementId == null &&
                            o.OrderStatusId != cancelled &&
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId == delivered)
                        .Sum(o => (decimal?)o.SubTotal) ?? 0
                })
                .ToListAsync();


        }

        public async Task<GetDriverDetailsWithOrders> GetDriverOrderDetailsAndSettlements(int Driverid)
        {
            int cancelled = (int)OrderStatusEnum.Cancelled;
            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;

            var result = await db.Drivers
                .AsNoTracking()
                .Where(d => d.Id == Driverid)
                .Select(d => new GetDriverDetailsWithOrders
                {
                    SuccessfullySettledOrdersAmount = d.Orders
                        // Settled custody is the order value owed by the driver, excluding delivery fees.
                        .Where(o =>
                            o.SettlementId != null &&
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId == delivered)
                        .Sum(o => (decimal?)o.SubTotal) ?? 0,

                    AverageDeliveryTime = d.Orders
                        .Where(o =>
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId == delivered &&
                            o.ArrivedAt != null &&
                            o.LeavedWithDriverAt != null)
                        .Average(o => (double?)EF.Functions.DateDiffMinute(o.LeavedWithDriverAt, o.ArrivedAt)) ?? 0,

                    OrdersRecords = d.Orders
                        // Performatized Approved By Visiliki: detailed custody records should not include cancelled orders.
                        .Where(o =>
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId != cancelled)
                        .Select(o => new OrderBriefInfo
                        {
                            Id = o.Id,
                            OrderNumber = o.OrderNumber,
                            CustomerName = o.Customer != null ? o.Customer.Name : "لا يوجد عميل",
                            TotalAmount = o.TotalAmount,
                            CreatedAt = o.CreatedAt,
                            LeavedWithDriverAt = o.LeavedWithDriverAt,
                            ArrivedAt = o.ArrivedAt,
                            OrderItems = o.OrderItems
                                .Select(oi => new GetOrderItemDto
                                {
                                    Id = oi.Id,
                                    Name = oi.Product.Name,
                                    quantity = oi.Quantity,
                                    Price = oi.UnitPrice
                                }).ToList(),
                            IsSettled = o.SettlementId != null
                        }).ToList(),


                    SettlementsRecords = d.Orders
                        .Where(o =>
                            o.SettlementId != null &&
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId == delivered)
                        .Select(o => o.Settlement)
                        .Distinct()
                        .Select(s => new SettlementBriefInfo
                        {
                            Id = s.Id,
                            Amount = s.NetAmountReceived,
                            SettledAt = s.SettledAt,
                            IncludedOrders = s.Orders
                                .Where(so =>
                                    so.OrderTypeId == delivery &&
                                    so.OrderStatusId == delivered)
                                .Select(so => new OrderIncludedInSettlement
                                {
                                    OrderId = so.Id,
                                    OrderNumber = so.OrderNumber,
                                    CustomerName = so.Customer != null ? so.Customer.Name : "لا يوجد عميل",
                                    TotalAmount = so.SubTotal
                                })
                                .ToList()
                        }).ToList()
                })
                .FirstOrDefaultAsync();

            return result;



        }



        // Drivers Management Page - Settling Accounts Section - Total Unsettled Money Section
        public async Task<TotalUnsettledMoneySection> GetTotalUnsettledMoneySection()
        {
            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;

            var totalUnsettledMoney = await ordersRepo.GetTotalUnsettledMoney();

            // Performatized Approved By Visiliki: keep drivers count aligned with unsettled-custody criteria.
            var driversWithUnsettledMoney = await db.Drivers
                .AsNoTracking()
                .Where(d => d.Orders.Any(o =>
                    o.OrderTypeId == delivery &&
                    o.OrderStatusId == delivered &&
                    o.SettlementId == null))
                .CountAsync();

            return new TotalUnsettledMoneySection
            {
                TotalUnsettledMoney = totalUnsettledMoney,
                NumberOfDriversWithUnsettledMoney = driversWithUnsettledMoney
            };
        }



        // Drivers Management Page - Settling Accounts Section - List Of Drivers with Unsettled Money
        public async Task<List<DriversWithUnsettledMoney>> GetDriversWithUnsettledMoney()
        {
            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;

            return await db.Drivers
                .AsNoTracking()
                .Where(d => d.Orders.Any(o =>
                    o.OrderTypeId == delivery &&
                    o.OrderStatusId == delivered &&
                    o.DriverId != null &&
                    o.SettlementId == null
                ))
                .Select(d => new DriversWithUnsettledMoney
                {
                    DriverId = d.Id,
                    DriverName = d.Name,

                    UnsettledMoney = d.Orders
                        .Where(o =>
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId == delivered &&
                            o.SettlementId == null
                        )
                        .Sum(o => (decimal?)o.SubTotal) ?? 0m,

                    NumberOfUnsettledOrders = d.Orders
                        .Count(o =>
                            o.OrderTypeId == delivery &&
                            o.OrderStatusId == delivered &&
                            o.SettlementId == null
                        )
                })
                .OrderByDescending(x => x.UnsettledMoney)
                .ToListAsync();

        }

        public async Task<List<DriversShiftsWithUnsettledOrders>> GetDriverShiftsWithUnsettledOrders(int DriverId)
        {
            int delivery = (int)OrderTypeEnum.Delivery;
            int delivered = (int)OrderStatusEnum.Delivered;

            return await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.DriverId == DriverId &&
                    o.OrderTypeId == delivery &&
                    o.OrderStatusId == delivered &&
                    o.SettlementId == null 
                )
                .GroupBy(o => new
                {
                    o.ShiftId,
                    o.Shift.ShiftNumber,
                    o.Shift.OpenedAt,
                    o.Shift.ClosedAt
                })
                .Select(g => new DriversShiftsWithUnsettledOrders
                {
                    ShiftId = g.Key.ShiftId,
                    ShiftNumber = g.Key.ShiftNumber,
                    ShiftStart = g.Key.OpenedAt,
                    ShiftEnd = g.Key.ClosedAt,
                    UnsettledOrders = g.Select(o => new UnSettledOrders
                    {
                        OrderId = o.Id,
                        OrderNumber = o.OrderNumber,
                        CreatedAt = o.CreatedAt,
                        TotalAmount = o.SubTotal,
                        CustomerName = o.Customer != null ? o.Customer.Name : "لا يوجد عميل"
                    }).ToList()
                })
                .ToListAsync();


        }


        // Tracking Drivers section in Orders Page - Delivery sub-page
        public async Task<List<GetAllDriversTracked>> GetAllDriversTracked()
        {
            return await db.Drivers
                .AsNoTracking()
                .Select(d => new GetAllDriversTracked
                {
                    Id = d.Id,
                    DriverName = d.Name,
                    Phone = d.Phone,
                    DriverStatusName = d.DriverStatus.Name,
                    AssignedOrders = d.Orders
                        .Where(o => o.OrderStatusId != (int)OrderStatusEnum.Delivered && o.OrderStatusId != (int)OrderStatusEnum.Cancelled) // Not Delivered or Cancelled
                        .Select(o => new GetAllDriversTracked.GetOrderInfoForTrackingDriver
                        {
                            Id = o.Id,
                            OrderNumber = o.OrderNumber,
                            OrderStatusName = o.OrderStatus.Name,
                            CustomerName = o.CustomerId != null ? o.Customer.Name : "No Customer",
                            CustomerPhone = o.CustomerId != null ? o.Customer.Phone : "No Customer",
                            DeliveryAddress = o.LocationId != null
                                ? (o.Location!.FullAddress ?? o.Location.Home ?? o.Location.Street ?? o.Location.City ?? "No Address")
                                : "No Address",
                            LocationId = o.LocationId,
                            DeliveryZoneId = o.LocationId != null ? o.Location!.DeliveryZoneId : 0,
                            DeliveryZoneName = o.LocationId != null ? o.Location!.DeliveryZone!.Name : null,
                            OrderItems = o.OrderItems
                                .Select(oi => new GetOrderItemDto
                                {
                                    Id = oi.Id,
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
                                }).ToList(),
                            CreatedAt = o.CreatedAt,
                            LeavedWithDriverAt = o.LeavedWithDriverAt,
                            ArrivedAt = o.ArrivedAt,
                            TotalAmount = o.TotalAmount
                        })
                        .ToList()
                })
                .ToListAsync();
        }



        // Reports Page - Performance and Operations sub-page
        // Drivers Performance
        public async Task<List<DriverPerformanceReport>> GetDriversPerformanceReport(int num)
        {
            if (num != 24 && num != 7 && num != 30 && num != 365)
            {
                return new List<DriverPerformanceReport>();
            }

            var (startDate, endDate) = GetReportDateRange(num);

            return await db.Drivers
                .AsNoTracking()
                .Select(d => new DriverPerformanceReport
                {
                    DriverId = d.Id,
                    DriverName = d.Name,
                    TotalDeliveries = d.Orders
                        .Count(o =>
                            o.CreatedAt >= startDate &&
                            o.CreatedAt < endDate &&
                            o.OrderStatusId == (int)OrderStatusEnum.Delivered &&
                            o.OrderTypeId == (int)OrderTypeEnum.Delivery),

                    AverageDeliveryTimeMinutes = d.Orders
                        .Where(o =>
                                    o.CreatedAt >= startDate &&
                                    o.CreatedAt < endDate &&
                                    o.OrderStatusId == (int)OrderStatusEnum.Delivered &&
                                    o.OrderTypeId == (int)OrderTypeEnum.Delivery &&
                                    o.LeavedWithDriverAt != null && o.ArrivedAt != null)
                        .Average(o => (double?)EF.Functions.DateDiffMinute(o.LeavedWithDriverAt, o.ArrivedAt)) ?? 0
                })
                .OrderByDescending(r => r.TotalDeliveries)
                .ToListAsync();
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



    }
}
