using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Repos;

public class CallerIdRepo : ICallerIdRepo
{
    private readonly AppDbContext db;

    public CallerIdRepo(AppDbContext db)
    {
        this.db = db;
    }

    public async Task<CallerIdCustomerInfoDto?> FindCustomerByPhone(string phoneNumber)
    {
        var canonicalPhone = PhoneNumberNormalizer.NormalizeEgyptianLocalNumber(phoneNumber);
        var lookupCandidates = PhoneNumberNormalizer
            .BuildEgyptianLookupCandidates(phoneNumber)
            .ToArray();

        if (string.IsNullOrWhiteSpace(canonicalPhone) || lookupCandidates.Length == 0)
        {
            return null;
        }

        var customers = db.Customers.AsNoTracking();
        var exactMatch = await ProjectCustomerInfo(
                customers.Where(customer => customer.Phone == canonicalPhone))
            .SingleOrDefaultAsync();

        if (exactMatch != null)
        {
            return exactMatch;
        }

        var legacyCandidates = lookupCandidates
            .Where(candidate => candidate != canonicalPhone)
            .ToArray();
        if (legacyCandidates.Length == 0)
        {
            return null;
        }

        return await ProjectCustomerInfo(
                customers.Where(customer => legacyCandidates.Contains(customer.Phone)))
            .OrderBy(customer => customer.CustomerId)
            .FirstOrDefaultAsync();
    }

    private static IQueryable<CallerIdCustomerInfoDto> ProjectCustomerInfo(IQueryable<Customer> query)
    {
        return query
            .Select(c => new CallerIdCustomerInfoDto
            {
                CustomerId = c.Id,
                CustomerName = c.Name,
                PhoneNumber = c.Phone,
                OrdersCount = c.Orders.Count,
                Locations = c.Locations
                    .OrderByDescending(location => location.isMain)
                    .ThenBy(location => location.Id)
                    .Select(location => new CallerIdCustomerLocationDto
                    {
                        Id = location.Id,
                        DeliveryZoneId = location.DeliveryZoneId,
                        FullAddress = location.FullAddress,
                        Title = location.Title,
                        Street = location.Street,
                        City = location.City,
                        Home = location.Home,
                        ApartmentNumber = location.ApartmentNumber,
                        Floor = location.Floor,
                        Notes = location.Notes,
                        IsMain = location.isMain
                    })
                    .ToList()
            });
    }
}
