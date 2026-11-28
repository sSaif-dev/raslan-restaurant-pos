using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;

namespace Server.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "SuperAdmin")]
public class PrintersController : ControllerBase
{
    private readonly IPrinterRepo printerRepo;

    public PrintersController(IPrinterRepo printerRepo)
    {
        this.printerRepo = printerRepo;
    }

    [HttpPost("AddPrinter")]
    public async Task<IActionResult> AddPrinter([FromBody] AddPrinterDto dto)
    {
        var validationError = ValidatePrinterInput(dto.Name, dto.Ip, dto.Port);
        if (validationError != null)
        {
            return BadRequest(validationError);
        }

        var ip = dto.Ip.Trim();
        var name = dto.Name.Trim();

        var duplicate = await printerRepo.PrinterExistsByIpPort(ip, dto.Port);
        if (duplicate)
        {
            return BadRequest("A printer with the same IP and Port already exists.");
        }

        var printer = new Printer
        {
            Name = name,
            Ip = ip,
            Port = dto.Port,
            IsActive = dto.IsActive,
            Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim()
        };

        await printerRepo.AddEntityMethod(printer);
        await printerRepo.SaveChangesMethod();

        return Ok(new { Message = "Printer added successfully.", PrinterId = printer.Id });
    }

    [HttpPut("UpdatePrinter/{id}")]
    public async Task<IActionResult> UpdatePrinter(int id, [FromBody] UpdatePrinterDto dto)
    {
        var validationError = ValidatePrinterInput(dto.Name, dto.Ip, dto.Port);
        if (validationError != null)
        {
            return BadRequest(validationError);
        }

        var printer = await printerRepo.GetPrinterById(id);
        if (printer == null)
        {
            return NotFound("Printer not found.");
        }

        var ip = dto.Ip.Trim();
        var name = dto.Name.Trim();

        var duplicate = await printerRepo.PrinterExistsByIpPort(ip, dto.Port, id);
        if (duplicate)
        {
            return BadRequest("Another printer with the same IP and Port already exists.");
        }

        printer.Name = name;
        printer.Ip = ip;
        printer.Port = dto.Port;
        printer.IsActive = dto.IsActive;
        printer.Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();

        await printerRepo.SaveChangesMethod();
        return Ok("Printer updated successfully.");
    }

    [HttpPut("SetPrinterStatus/{id}")]
    public async Task<IActionResult> SetPrinterStatus(int id, [FromBody] SetPrinterStatusDto dto)
    {
        var printer = await printerRepo.GetPrinterById(id);
        if (printer == null)
        {
            return NotFound("Printer not found.");
        }

        printer.IsActive = dto.IsActive;
        await printerRepo.SaveChangesMethod();
        return Ok($"Printer status updated to {(dto.IsActive ? "Active" : "Inactive")}.");
    }
    [HttpGet("GetAllPrinters")]
    public async Task<IActionResult> GetAllPrinters()
    {
        var printers = await printerRepo.GetAllPrinters();
        return Ok(printers);
    }

    [HttpPut("AssignUsersToPrinter")]
    public async Task<IActionResult> AssignUsersToPrinter([FromBody] AssignUsersToPrinterDto dto)
    {
        if (dto == null || dto.PrinterId <= 0 || dto.UserIds == null || dto.UserIds.Count == 0)
        {
            return BadRequest("PrinterId and UserIds are required.");
        }

        var userIds = dto.UserIds
            .Where(id => id > 0)
            .Distinct()
            .ToList();

        if (userIds.Count == 0)
        {
            return BadRequest("UserIds are invalid.");
        }

        var printerExists = await printerRepo.PrinterExists(dto.PrinterId);
        if (!printerExists)
        {
            return NotFound("Printer not found.");
        }

        var isPrinterActive = await printerRepo.IsPrinterActive(dto.PrinterId);
        if (!isPrinterActive)
        {
            return BadRequest("Cannot assign users to an inactive printer.");
        }

        var missingIds = await printerRepo.GetMissingUserIds(userIds);
        if (missingIds.Count > 0)
        {
            return NotFound($"User with ID {missingIds[0]} was not found.");
        }

        await printerRepo.AssignUsersToPrinter(dto.PrinterId, userIds);
        await printerRepo.SaveChangesMethod();
        return Ok("Users assigned to printer successfully.");
    }

    [HttpPut("UnassignUserPrinter/{userId}")]
    public async Task<IActionResult> UnassignUserPrinter(int userId)
    {
        if (userId <= 0)
        {
            return BadRequest("Invalid user id.");
        }

        var unassigned = await printerRepo.UnassignUserPrinter(userId);
        if (!unassigned)
        {
            return NotFound("User not found.");
        }

        await printerRepo.SaveChangesMethod();

        return Ok("User printer link removed successfully.");
    }

    private static string? ValidatePrinterInput(string? name, string? ip, int port)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            return "Printer name is required.";
        }

        if (string.IsNullOrWhiteSpace(ip))
        {
            return "Printer IP is required.";
        }

        if (port <= 0 || port > 65535)
        {
            return "Printer port must be between 1 and 65535.";
        }

        return null;
    }
}
