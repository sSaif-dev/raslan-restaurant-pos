using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos.DeliveryZoneDTos;
using Server.Models;
using Server.Services;

namespace Server.Controllers;
[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
public class DeliveryZonesController : ControllerBase
{
    protected AppDbContext db;
    protected ITimeService timeService;
    public DeliveryZonesController(AppDbContext _db, ITimeService _timeService)
    {
        db = _db;
        timeService = _timeService;
    }
    [HttpGet("GetAllDeliveryZones")]
    public async Task<IActionResult> GetAllDeliveryZones()
    {
        var deliveryZones = await db.DeliveryZones
        .Where(d => d.IsActive == true)
        .AsNoTracking()
        .Select(dz => new
        {
            dz.Id,
            dz.Name,
            dz.DeliveryCost,
            dz.IsActive
        }).ToListAsync();
        return Ok(deliveryZones);
    }


    [HttpPut("UpdateDeliveryZone/{id}")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> UpdateDeliveryZone(int id, [FromBody] updateDeliveryZoneDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var deliveryZoneToUpdate = await db.DeliveryZones.FindAsync(id);
        if (deliveryZoneToUpdate == null)
        {
            return NotFound();
        }

        var normalizedName = dto.Name?.Trim();
        if (string.IsNullOrWhiteSpace(normalizedName))
        {
            return BadRequest("Delivery zone name is required.");
        }

        if (dto.DeliveryCost < 0)
        {
            return BadRequest("Delivery cost cannot be negative.");
        }

        if (normalizedName != "string")
        {
            deliveryZoneToUpdate.Name = normalizedName;
        }
        deliveryZoneToUpdate.DeliveryCost = dto.DeliveryCost;
       
        deliveryZoneToUpdate.IsActive = dto.IsActive;
        
        deliveryZoneToUpdate.UpdatedAt = timeService.EgyptNow();
        db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemUpdated,
            $"Zone:{deliveryZoneToUpdate.Name}", timeService.EgyptNow(), new { deliveryZoneToUpdate.Id, deliveryZoneToUpdate.Name, deliveryZoneToUpdate.DeliveryCost, deliveryZoneToUpdate.IsActive });
        await db.SaveChangesAsync();
        return Ok("Delivery Zone Updated Successfully");
    }


    [HttpPost("AddDeliveryZone")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> AddDeliveryZone([FromBody] addDeliveryZoneDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        try
        {
            var newDeliveryZone = new DeliveryZone
            {
                Name = dto.Name.Trim(),
                DeliveryCost = dto.DeliveryCost,
                IsActive = dto.IsActive,
                CreatedAt = timeService.EgyptNow(),
                UpdatedAt = timeService.EgyptNow()
            };
            await db.DeliveryZones.AddAsync(newDeliveryZone);
            db.AddAuditLog(User, OrderActionActivityTypeEnum.MenuItemCreated,
                $"Zone:{newDeliveryZone.Name}", timeService.EgyptNow(), new { newDeliveryZone.Name, newDeliveryZone.DeliveryCost, newDeliveryZone.IsActive });
            await db.SaveChangesAsync();
            return Ok("Delivery Zone Added Successfully");
        }
        catch (Exception ex)
        {
            return BadRequest("An error occurred while saving the delivery zone.");
        }
    }


}
