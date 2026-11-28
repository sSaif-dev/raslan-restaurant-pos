using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos.AuthDtos;
using Server.DTos.ProductsDtos;
using Server.Models;
using Server.Repos.IRepos;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Server.Services;

namespace Server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize (Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
    public class ProductsController : ControllerBase
    {
        protected AppDbContext db;
        protected IProductsRepo productsRepo;
        protected ICategoryRepo categoryRepo;
        protected ITimeService timeService;
        public ProductsController(AppDbContext _db, IProductsRepo _productsRepo, ICategoryRepo _categoryRepo, ITimeService _timeService)
        {
            db = _db;
            productsRepo = _productsRepo;
            categoryRepo = _categoryRepo;
            timeService = _timeService;
        }


        // ####Product Page
        // Add product function left upward corner
        [HttpPost("addProduct")]
        [Authorize (Roles = "Admin,SuperAdmin")]

        public async Task<IActionResult> AddProduct([FromBody] createProductDto dto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var product = new Product
            {
                Name = dto.Name,
                Description = dto.Description,
                BasePrice = dto.BasePrice,
                AvailabilityStatus = dto.AvailabilityStatus,
                CategoryId = dto.CategoryId
            };

            try
            {
                await productsRepo.AddEntityMethod(product);
                db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemCreated,
                    $"Product:{product.Name}", timeService.EgyptNow(), new { product.Name, product.BasePrice, product.CategoryId });
                await productsRepo.SaveChangesMethod();
                return Ok(product);
            }
            catch (Exception ex)
            {
                return BadRequest("An error occurred while saving the product.");
            }
        }


        [HttpPut("updateProduct/{id}")]
        [Authorize (Roles = "Admin,SuperAdmin")]

        public async Task<IActionResult> UpdateProduct(int id, [FromBody] updateProductDto dto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }
            var product = await productsRepo.GetByIdMethod(id);

            if (product == null)
            {
                return NotFound();
            }

            try
            {
                if (!string.IsNullOrWhiteSpace(dto.Name) && dto.Name != "string") {
                    product.Name = dto.Name;
                }

                if (!string.IsNullOrWhiteSpace(dto.Description) && dto.Description != "string") {
                    product.Description = dto.Description;
                }

                if (dto.BasePrice > 0){
                    product.BasePrice = dto.BasePrice;
                }

                if (!string.IsNullOrWhiteSpace(dto.AvailabilityStatus) && dto.AvailabilityStatus != "string"){
                    product.AvailabilityStatus = dto.AvailabilityStatus;
                }

                var isValidCategory = await categoryRepo.GetByIdMethod(dto.CategoryId);
                if (isValidCategory == null)
                {
                    return NotFound($"Category with ID {dto.CategoryId} not found.");
                }
  
                product.CategoryId = dto.CategoryId;
            

                db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemUpdated,
                    $"Product:{product.Name}", timeService.EgyptNow(), new { product.Id, product.Name, product.BasePrice, product.CategoryId, product.AvailabilityStatus });
                await productsRepo.SaveChangesMethod();

                return Ok("Product updated successfully.");
            }
            catch (Exception ex)
            {
                return BadRequest("An error occurred while updating the product.");
            }

        }



        [HttpGet("allProductsWithCategory")]
        [Authorize (Roles = "Cashier,TakeAway,CallCenter,Admin,SuperAdmin")]
        public async Task<IActionResult> GetAllProducts()
        {
            var products = await productsRepo
            .GetProductsWithCategory()
            .ContinueWith(t => t.Result.Select(p => new getProductWithCategoryDto()
            {

                Id = p.Id,
                Name = p.Name,
                Description = p.Description,
                BasePrice = p.BasePrice,
                AvailabilityStatus = p.AvailabilityStatus,
                CategoryId = p.CategoryId,
                CategoryName = p.Category.Name
            }).ToList());

            return Ok(products);
        }


    }
}
