using Server.Models;
using Server.returnObjects.Pages.CustomerManagement;

namespace Server.Repos.IRepos
{
    public interface ICustomersRepo : IGenericRepo<Customer>
    {
        // Glopal functions
        Task<int> GetAllCustomersCount();


        // Customer Management Page
        Task<List<GetAllCustomersWithInclude>> GetAllCustomersForCustomerManagementPagePaginated(int skip, int take);
        Task<CustomersPageResult> GetCustomersPage(string? search, int skip, int take, CancellationToken cancellationToken = default);
        Task<GetAllCustomersWithInclude?> GetCustomerWithLocations(int customerId);
        Task<List<GetOrderInHistory>> GetCustomerOrderHistory(int customerId);
        
        
    }
}
