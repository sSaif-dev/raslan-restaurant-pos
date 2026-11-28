using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.Categories;

namespace Server.Repos;

public class CategoryRepo : GenericRepo<Category>, ICategoryRepo
{
    public CategoryRepo(AppDbContext db) : base(db)
    {
    }
    public async Task<List<GetCategoriesAndProductsCount>> GetAllCategoriesWithProductsCount()
    {
        return await db.Categories
            .AsNoTracking()
            .Select(c => new GetCategoriesAndProductsCount
            {
                Id = c.Id,
                Name = c.Name,
                ProductsCount = c.Products != null ? c.Products.Count : 0,
                IconId = c.IconId
            })
            .ToListAsync();
    }
}