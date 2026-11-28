
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.Dashboard;
using Server.returnObjects.Pages.Reports;
using Server.Services;

namespace Server.Repos
{
    public class SalesRepo : ISalesRepo
    {
        private readonly AppDbContext db;
        protected ITimeService timeService;
        protected IGetDateHelper getDateHelper;
        public SalesRepo(AppDbContext db, ITimeService _timeService, IGetDateHelper _getDateHelper)
        {
            this.db = db;
            timeService = _timeService;
            getDateHelper = _getDateHelper;
        }

        public async Task<TotalSales> GetTodaySalesAndPercentage()
        {
            var Today = timeService.EgyptToday();
            var Tomorrow = Today.AddDays(1);
            var todaySales = await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.CreatedAt >= Today &&
                    o.CreatedAt < Tomorrow
                )
                .SumAsync(o => (decimal?)o.TotalAmount) ?? 0;

            var yesterdaySales = await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.CreatedAt >= Today.AddDays(-1) &&
                    o.CreatedAt < Today
                )
                .SumAsync(o => (decimal?)o.TotalAmount) ?? 0;

            decimal percentage = 0;

            if (yesterdaySales > 0)
            {
                percentage = ((todaySales - yesterdaySales) / yesterdaySales) * 100;
            }

            return new TotalSales
            {
                TotalSalesAmount = (double)todaySales,
                Percentage = Math.Round((double)percentage, 2)
            };
        }


        // ############### Reports Page
        // Finance and Sales Sub-page ----------------------------
        // Header Cards
        public async Task<HeaderCardsFinanceAndSales> GetHeaderCardsForFinanceByDate(int num)
        {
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

            var all = await db.Orders
            .AsNoTracking()
            .Where(o =>
                o.CreatedAt >= startDate &&
                o.CreatedAt < endDate &&
                (
                    (o.OrderTypeId == (int)OrderTypeEnum.Delivery &&
                    o.OrderStatusId == (int)OrderStatusEnum.Delivered)
                    ||
                    (o.OrderTypeId != (int)OrderTypeEnum.Delivery &&
                    o.OrderStatusId != (int)OrderStatusEnum.Cancelled)
                )
            ).GroupBy(o => 1)
            .Select(g => new HeaderCardsFinanceAndSales
            {
                TotalSales = g.Sum(o => o.SubTotal),
                NumberOfOrders = g.Count(),
                AverageOrderValue = g.Average(o => (double?)o.SubTotal) ?? 0

            }).ToListAsync();

            return all.FirstOrDefault() ?? new HeaderCardsFinanceAndSales();
        }




        // -- Product Analysis sub-page ----------------------------
        public async Task<List<ProductsAnalysisTop10>> GetTop10BestSellingProductsByDate(int num)
        {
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

            var topProducts = await db.OrderItems
            .AsNoTracking()
            .Where(oi =>
                oi.Order.CreatedAt >= startDate &&
                oi.Order.CreatedAt < endDate &&
                (
                    (oi.Order.OrderTypeId == (int)OrderTypeEnum.Delivery &&
                    oi.Order.OrderStatusId == (int)OrderStatusEnum.Delivered)
                    ||
                    (oi.Order.OrderTypeId != (int)OrderTypeEnum.Delivery &&
                    oi.Order.OrderStatusId != (int)OrderStatusEnum.Cancelled)
                )
            )
            .GroupBy(oi => oi.ProductId)
            .Select(g => new ProductsAnalysisTop10
            {
                productId = g.Key,
                productName = g.Select(x => x.Product.Name).FirstOrDefault() ?? "",
                totalQuantitySold = g.Sum(oi => oi.Quantity),
                totalSalesAmount = g.Sum(oi => oi.UnitPrice * oi.Quantity)
            })
            .OrderByDescending(p => p.totalQuantitySold)
            .Take(10)
            .ToListAsync();


            return topProducts;
        }



















    }
}
