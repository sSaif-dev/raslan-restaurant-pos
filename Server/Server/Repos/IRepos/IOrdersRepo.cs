
using Server.Models;
using Server.returnObjects.Pages.Dashboard;
using Server.returnObjects.Pages.DriversManagement;
using Server.returnObjects.Pages.Orders;
using Server.returnObjects.Pages.Reports;

namespace Server.Repos.IRepos
{
    public interface IOrdersRepo : IGenericRepo<Order>
    {
        Task<GetTodayOrdersCountAndPercentage> GetTodayOrdersCountAndPercentage();
        Task<List<LastOrders>> GetLastOrders();
        Task<List<OrdersWithoutDriver>> GetOrdersWithoutDriver();
        Task<decimal> GetTotalUnsettledMoney();
        Task<bool> SettleOrdersOfDriver(int DriverId,int AdminId, List<int> OrderIds);


        // Used in Orders Page - Delivery sub-page - Today's Delivery Orders Section
        Task<List<TodaysDeliveryOrders>> GetShiftDeliveryOrdersPaginated(int shiftScope,int skip, int take);

        // Used in Orders Page - Delivery sub-page - Date filters
        Task<List<TodaysDeliveryOrders>> GetDeliveryOrdersPaginatedSpecificDate(DateTime day, int skip, int take);
        Task<List<TodaysDeliveryOrders>> GetDeliveryOrdersPaginatedDateRange(DateTime startDate, DateTime endDate, int skip, int take);
        

        // Used in Orders Page - TakeAway, DineIn sub-pages - ListAllOrders Section
        Task<List<ListTodayOrders>> GetShiftNotDeliveryOrdersPaginated(int shiftScope, int orderTypeId, int skip, int take);

        // Used in Orders Page - TakeAway, DineIn sub-pages - Date filters
        Task<List<ListTodayOrders>> GetNotDeliveryOrdersPaginatedSpecificDate(DateTime day, int orderTypeId, int skip, int take);
        Task<List<ListTodayOrders>> GetNotDeliveryOrdersPaginatedDateRange(DateTime startDate, DateTime endDate, int orderTypeId, int skip, int take);


        // Used in Reports Page - Financials sub-page
        Task<List<OrdersGraphReport>> GetOrdersGraphReport(int num);


        // Used in Reports Page - Performance and Operations sub-page
        Task<List<OrderTypeDistribution>> GetOrdersTypeDistibution(int num);
        Task<List<PeakTimesReport>> GetPeakTimesReport(int num);


    }
}
