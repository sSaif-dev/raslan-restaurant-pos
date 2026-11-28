using Server.Models;
using Server.returnObjects.Pages.DriversManagement;
using Server.returnObjects.Pages.Orders;
using Server.returnObjects.Pages.Reports;

namespace Server.Repos.IRepos
{
    public interface IDriversRepo : IGenericRepo<Driver>
    {
        //Glopal functions
        Task<bool> IsValidDriver(int driverId);
        Task<Driver> GetDriverByIdWithOrders(int driverId);


        // used in Dashboard Page
        Task<int> GetAvailableDriversCount();


        // used in Drivers Management Page Section 1 - Drivers List
        Task<List<GetAllDriversList>> GetAllDriversListCustom();
        Task<GetDriverDetailsWithOrders> GetDriverOrderDetailsAndSettlements(int Driverid);


        // used in Drivers Management Page Section 2 - Settlements of Accounts
        Task<TotalUnsettledMoneySection> GetTotalUnsettledMoneySection();
        Task<List<DriversWithUnsettledMoney>> GetDriversWithUnsettledMoney();
        // This one will return each shift as an object with it's unsettled orders list
        Task<List<DriversShiftsWithUnsettledOrders>> GetDriverShiftsWithUnsettledOrders(int DriverId);


        // used in Orders Page - Delivery sub-page - Tracking Drivers section
        // Get all drivers, with their assigned orders if any
        Task<List<GetAllDriversTracked>> GetAllDriversTracked();



        // Used in Reports Page - Performance and Operations sub-page
        // Drivers Performance 
        Task<List<DriverPerformanceReport>> GetDriversPerformanceReport(int num);
    }   

}
