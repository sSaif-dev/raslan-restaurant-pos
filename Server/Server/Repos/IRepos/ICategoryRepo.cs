

using Server.Models;
using Server.returnObjects.Pages.Categories;

namespace Server.Repos.IRepos
{
    public interface ICategoryRepo : IGenericRepo<Category>
    {
        Task<List<GetCategoriesAndProductsCount>> GetAllCategoriesWithProductsCount();
        
    }
}