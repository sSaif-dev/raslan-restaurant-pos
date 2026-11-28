
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.Dashboard;
using Server.Services;

namespace Server.Repos
{
    public class UserRepo : GenericRepo<User>, IUserRepo
    {
        private readonly AppDbContext db;
        protected ITimeService timeService;
        public UserRepo(AppDbContext db, ITimeService _timeService) : base(db)
        {
            this.db = db;
            timeService = _timeService;
        }

        public async Task<bool> IsValidUser(int userId)
        {
            return await db.Users
                .AsNoTracking()
                .AnyAsync(u => u.Id == userId && u.IsActive);
        }
        public async Task<TotalSales> GetTodaySalesAndPercentage()
        {  

            var todaySales = await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.CreatedAt >= timeService.EgyptToday() &&
                    o.CreatedAt < timeService.EgyptToday().AddDays(1)
                )
                .SumAsync(o => (decimal?)o.TotalAmount) ?? 0;

            var yesterdaySales = await db.Orders
                .AsNoTracking()
                .Where(o =>
                    o.CreatedAt >= timeService.EgyptToday().AddDays(-1) &&
                    o.CreatedAt < timeService.EgyptToday()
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

    }
}