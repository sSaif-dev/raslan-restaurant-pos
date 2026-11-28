using Server.Models;

namespace Server.Repos.IRepos
{
    public interface IProductsRepo : IGenericRepo<Product>
    {
        Task<List<Product>> GetProductsWithCategory();
        Task<List<Product>> GetProductsWithCategoryByCategoryId(int categoryId);
        Task<List<Product>> GetProductsWithCategoryByName(string categoryName);
    }
    
}
