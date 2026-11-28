using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;

namespace Server.Repos;

public class PrinterRepo : GenericRepo<Printer>, IPrinterRepo
{
    public PrinterRepo(AppDbContext db) : base(db)
    {
    }

    public async Task<bool> PrinterExistsByIpPort(string ip, int port, int? excludePrinterId = null)
    {
        var query = db.Printers
            .AsNoTracking()
            .Where(p => p.Ip == ip && p.Port == port);

        if (excludePrinterId.HasValue && excludePrinterId.Value > 0)
        {
            query = query.Where(p => p.Id != excludePrinterId.Value);
        }

        return await query.AnyAsync();
    }

    public async Task<Printer?> GetPrinterById(int id)
    {
        return await db.Printers.FirstOrDefaultAsync(p => p.Id == id);
    }

    public async Task<List<PrinterListItemDto>> GetAllPrinters()
    {
        return await db.Printers
            .AsNoTracking()
            .OrderBy(p => p.Name)
            .Select(p => new PrinterListItemDto
            {
                Id = p.Id,
                Name = p.Name,
                Ip = p.Ip,
                Port = p.Port,
                IsActive = p.IsActive,
                Notes = p.Notes,
                LinkedUsers = p.Users
                    .OrderBy(u => u.Username)
                    .Select(u => new PrinterLinkedUserDto
                    {
                        Id = u.Id,
                        Username = u.Username,
                        RoleName = u.Role.Name,
                        IsActive = u.IsActive
                    })
                    .ToList()
            })
            .ToListAsync();
    }

    public async Task<bool> PrinterExists(int printerId)
    {
        return await db.Printers
            .AsNoTracking()
            .AnyAsync(p => p.Id == printerId);
    }

    public async Task<bool> IsPrinterActive(int printerId)
    {
        return await db.Printers
            .AsNoTracking()
            .AnyAsync(p => p.Id == printerId && p.IsActive);
    }

    public async Task<List<int>> GetMissingUserIds(List<int> userIds)
    {
        var existingUserIds = await db.Users
            .AsNoTracking()
            .Where(u => userIds.Contains(u.Id))
            .Select(u => u.Id)
            .ToListAsync();

        var existingSet = existingUserIds.ToHashSet();
        return userIds.Where(id => !existingSet.Contains(id)).ToList();
    }

    public async Task AssignUsersToPrinter(int printerId, List<int> userIds)
    {
        var users = await db.Users
            .Where(u => userIds.Contains(u.Id))
            .ToListAsync();

        foreach (var user in users)
        {
            user.PrinterId = printerId;
        }
    }

    public async Task<bool> UnassignUserPrinter(int userId)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
        {
            return false;
        }

        user.PrinterId = null;
        return true;
    }
}
