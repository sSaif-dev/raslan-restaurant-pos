using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Controllers;
[Route("api/[controller]")]
[ApiController]
[Authorize (Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
public class AddOnController : ControllerBase
{
    protected IAddOnRepo addOnRepo;
    protected AppDbContext db;
    protected ITimeService timeService;

    public AddOnController(IAddOnRepo _addOnRepo, AppDbContext _db, ITimeService _timeService)
    {
        addOnRepo = _addOnRepo;
        db = _db;
        timeService = _timeService;
    }

    [HttpPost("add-AddOn")]
    [Authorize (Roles = "Admin,SuperAdmin")]

    public async Task<IActionResult> AddAddOn(AddAddOnDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        try
        {
            var addOn = new Models.AddOn
            {
                Name = dto.Name,
                Price = dto.Price,
                IsActive = dto.IsActive
            };
            await addOnRepo.AddAddOn(addOn);
            db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemCreated,
                $"AddOn:{addOn.Name}", timeService.EgyptNow(), new { addOn.Name, addOn.Price, addOn.IsActive });
            await addOnRepo.SaveChangesMethod();
            return Ok($"Add-On added successfully {addOn.Id}");
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while saving the add-on.");
        }
    }


    [HttpGet("get-all-AddOns")]
    
    public async Task<IActionResult> GetAllAddOns()
    {
        try
        {
            var addOns = await addOnRepo.GetAllAddOns();
            var result = addOns.Select(a => new
            {
                a.Id,
                a.Name,
                a.Price,
                a.IsActive
            }).ToList();

            return Ok(result);

        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while loading add-ons.");
        }
    }

    // Edit add on 
    [HttpPut("Edit-AddOn")]
    [Authorize (Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> EditAddOn(EditAddOnDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        try
        {
            var addOn = await addOnRepo.GetAddOnById(dto.Id);
            if (addOn == null)
            {
                return NotFound("Add-On not found");
            }

            addOn.Name = dto.Name;
            addOn.Price = dto.Price;
            addOn.IsActive = dto.IsActive;

            db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemUpdated,
                $"AddOn:{addOn.Name}", timeService.EgyptNow(), new { addOn.Id, addOn.Name, addOn.Price, addOn.IsActive });
            await addOnRepo.SaveChangesMethod();
            return Ok($"Add-On updated successfully {addOn.Id}");
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while updating the add-on.");
        }
    }




    [HttpPut("Deactivate-AddOn/{id}")]
    [Authorize (Roles = "Admin,SuperAdmin")]

    public async Task<IActionResult> DeactivateAddOn(int id)
    {
        try
        {
            var addOn = await addOnRepo.GetAddOnById(id);
            if (addOn == null)
            {
                return NotFound("Add-On not found");
            }

            addOn.IsActive = false;
            db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemUpdated,
                $"AddOn:{addOn.Name}", timeService.EgyptNow(), new { addOn.Id, IsActive = false });
            await addOnRepo.SaveChangesMethod();
            return Ok($"Add-On deactivated successfully {id}");
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while deactivating the add-on.");
        }
    }


    [HttpPut("Activate-AddOn/{id}")]
    [Authorize (Roles = "Admin,SuperAdmin")]

    public async Task<IActionResult> ActivateAddOn(int id)
    {
        try
        {
            var addOn = await addOnRepo.GetAddOnById(id);
            if (addOn == null)
            {
                return NotFound("Add-On not found");
            }

            addOn.IsActive = true;
            db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemUpdated,
                $"AddOn:{addOn.Name}", timeService.EgyptNow(), new { addOn.Id, IsActive = true });
            await addOnRepo.SaveChangesMethod();
            return Ok($"Add-On activated successfully {id}");
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while activating the add-on.");
        }
    }

}
