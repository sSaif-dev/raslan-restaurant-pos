using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Models;
using Server.Repos.IRepos;

namespace Server.Repos
{
    public class ProductsRepo : GenericRepo<Product>, IProductsRepo
    {
        public ProductsRepo(AppDbContext _db) : base(_db)
        {
        }

        public async Task<List<Product>> GetProductsWithCategory()
        {

            var products = await db.Products
                .AsNoTracking()
                .Include(p => p.Category)
                .ToListAsync();

            return products;
        }

        public async Task<List<Product>> GetProductsWithCategoryByCategoryId(int categoryId)
        {

            var products = await db.Products
                .AsNoTracking()
                .Where(p => p.CategoryId == categoryId)
                .Include(p => p.Category)
                .ToListAsync();

            return products;
        }

        public async Task<List<Product>> GetProductsWithCategoryByName(string categoryName)
        {
            var categoryId = await db.Categories
            .AsNoTracking()
            .Where(c => c.Name == categoryName)
            .Select(c => c.Id)
            .FirstOrDefaultAsync();

            if (categoryId == 0) {
                return new List<Product>();
            }

            return await db.Products
                .AsNoTracking()
                .Where(p => p.CategoryId == categoryId)
                .Include(p => p.Category)
                .ToListAsync();
        }
    }
}
