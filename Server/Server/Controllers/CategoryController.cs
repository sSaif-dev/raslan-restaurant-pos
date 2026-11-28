using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Controllers;
[Route("api/[controller]")]
[ApiController]
[Authorize (Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
public class CategoryController : ControllerBase
{
    protected AppDbContext db;
    protected ICategoryRepo categoryRepo;
    protected ITimeService timeService;
    public CategoryController(AppDbContext _db, ICategoryRepo _categoryRepo, ITimeService _timeService)
    {
        db = _db;
        categoryRepo = _categoryRepo;
        timeService = _timeService;
    }
    [HttpGet("GetAllCategoriesWithProductsCount")]
    public async Task<IActionResult> GetAllCategoriesWithProductsCount()
    {
        var categories = await categoryRepo.GetAllCategoriesWithProductsCount();
        return Ok(categories);
    }

    [HttpPost("AddCategory")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> AddCategory([FromBody] AddCategoryDto categoryDto)
    {
        var category = new Category
        {
            Name = categoryDto.Name,
            IconId = categoryDto.IconId
        };

        try
        {
            await categoryRepo.AddEntityMethod(category);
            db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemCreated,
                $"Category:{category.Name}", timeService.EgyptNow(), new { category.Name, category.IconId });
            await categoryRepo.SaveChangesMethod();

        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while adding the category.");
        }
        

        return Ok(category.Id);
    }


    [HttpPut("UpdateCategory/{id}")]
    [Authorize(Roles = "Admin,SuperAdmin")]

    public async Task<IActionResult> UpdateCategory(int id, [FromBody] UpdateCategoryDto categoryDto)
    {
        var category = await categoryRepo.GetByIdMethod(id);
        if (category == null)
        {
            return NotFound();
        }

        if(string.IsNullOrEmpty(categoryDto.Name))
        {
            return BadRequest("Category name cannot be empty.");
        }

        if(categoryDto.IconId < 0)
        {
            return BadRequest("Invalid IconId.");
        }

        category.Name = categoryDto.Name;
        category.IconId = categoryDto.IconId;

        try 
        {           
            db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemUpdated,
                $"Category:{category.Name}", timeService.EgyptNow(), new { category.Id, category.Name, category.IconId });
            await categoryRepo.SaveChangesMethod();
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while updating the category.");
        }
        return Ok(category.Name);

    }

    [HttpDelete("DeleteCategory/{id}")]
    [Authorize(Roles = "SuperAdmin")]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        var category = await db.Categories
            .Include(c => c.Products)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (category == null)
        {
            return NotFound();
        }

        if (category.Products.Any())
        {
            return BadRequest("Cannot delete a category that still has products.");
        }

        db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemDeleted,
            $"Category:{category.Name}", timeService.EgyptNow(), new { category.Id, category.Name });
        db.Categories.Remove(category);
        await db.SaveChangesAsync();
        return Ok("Category deleted successfully.");
    }
}
