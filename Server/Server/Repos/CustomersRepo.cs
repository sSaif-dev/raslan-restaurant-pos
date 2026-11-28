using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.CustomerManagement;
using Server.Services;

namespace Server.Repos;

public class CustomersRepo : GenericRepo<Customer>, ICustomersRepo
{
    public CustomersRepo(AppDbContext db) : base(db)
    {
    }


    // Glopal Functions
    public async Task<int> GetAllCustomersCount()
    {
        return await db.Customers.AsNoTracking().CountAsync();
    }




    // CustomersForCustomerManagementPage
    // Get all customers paginated
    public async Task<List<GetAllCustomersWithInclude>> GetAllCustomersForCustomerManagementPagePaginated(int skip, int take)
    {
        if (skip < 0) skip = 0;
        if (take <= 0) take = 10;
        if (take > 100) take = 100;

        return await db.Customers
        .AsNoTracking()
        .OrderByDescending(c => c.Id)
        .Skip(skip)
        .Take(take)
        .Select(c => new GetAllCustomersWithInclude
        {
            Id = c.Id,
            Name = c.Name,
            Phone = c.Phone,

            Location = c.Locations
            .OrderByDescending(l => l.isMain)
            .ThenBy(l => l.Id)
            .Select(l => 
            new GetLocationBriefData {
                Id = l.Id,
                FullAddress = l.FullAddress,
                DeliveryZoneId = l.DeliveryZoneId,
                street = l.Street,
                City = l.City,
                Home = l.Home,
                IsMain = l.isMain
                 })
            .FirstOrDefault(),

            Locations = c.Locations
            .OrderByDescending(l => l.isMain)
            .ThenBy(l => l.Id)
            .Select(l =>
            new GetLocationBriefData {
                Id = l.Id,
                FullAddress = l.FullAddress,
                DeliveryZoneId = l.DeliveryZoneId,
                street = l.Street,
                City = l.City,
                Home = l.Home,
                IsMain = l.isMain
            })
            .ToList(),

            OrdersCount = c.Orders.Count(o => o.OrderStatusId != (int)OrderStatusEnum.Cancelled),

            TotalSpending = c.Orders
                .Where(o => o.OrderStatusId == (int)OrderStatusEnum.Delivered)
                .Sum(o => (decimal?)o.SubTotal) ?? 0m,

                DeliveryZoneId = c.Locations
                .OrderByDescending(l => l.isMain)
                .ThenBy(l => l.Id)
                .Select(l => (int?)l.DeliveryZoneId)
                .FirstOrDefault() ?? 0
        })
        
        .ToListAsync();
    }

    public async Task<CustomersPageResult> GetCustomersPage(
        string? search,
        int skip,
        int take,
        CancellationToken cancellationToken = default)
    {
        skip = Math.Max(0, skip);
        take = Math.Clamp(take, 1, 100);

        IQueryable<Customer> query = db.Customers.AsNoTracking();
        var normalizedSearch = search?.Trim();
        if (!string.IsNullOrWhiteSpace(normalizedSearch))
        {
            var searchDigits = PhoneNumberNormalizer.NormalizeDigits(normalizedSearch);
            var isFullPhoneSearch = searchDigits.Length >= 10 && normalizedSearch.All(character =>
                char.IsDigit(character) || character is '+' or '-' or ' ' or '(' or ')');

            if (isFullPhoneSearch)
            {
                var phoneCandidates = PhoneNumberNormalizer
                    .BuildEgyptianLookupCandidates(normalizedSearch)
                    .ToArray();
                query = query.Where(customer => phoneCandidates.Contains(customer.Phone));
            }
            else
            {
                query = query.Where(customer =>
                    customer.Name.Contains(normalizedSearch) ||
                    customer.Phone.Contains(normalizedSearch));
            }
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await ProjectCustomerSummary(query)
            .OrderByDescending(customer => customer.Id)
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);

        return new CustomersPageResult
        {
            Items = items,
            TotalCount = totalCount
        };
    }

    public async Task<GetAllCustomersWithInclude?> GetCustomerWithLocations(int customerId)
    {
        return await ProjectCustomerSummary(
                db.Customers.AsNoTracking().Where(customer => customer.Id == customerId))
            .FirstOrDefaultAsync();
    }

    private static IQueryable<GetAllCustomersWithInclude> ProjectCustomerSummary(IQueryable<Customer> query)
    {
        return query.Select(customer => new GetAllCustomersWithInclude
        {
            Id = customer.Id,
            Name = customer.Name,
            Phone = customer.Phone,
            Location = customer.Locations
                .OrderByDescending(location => location.isMain)
                .ThenBy(location => location.Id)
                .Select(location => new GetLocationBriefData
                {
                    Id = location.Id,
                    FullAddress = location.FullAddress,
                    DeliveryZoneId = location.DeliveryZoneId,
                    Title = location.Title,
                    street = location.Street,
                    City = location.City,
                    Home = location.Home,
                    ApartmentNumber = location.ApartmentNumber,
                    Floor = location.Floor,
                    Notes = location.Notes,
                    IsMain = location.isMain
                })
                .FirstOrDefault(),
            Locations = customer.Locations
                .OrderByDescending(location => location.isMain)
                .ThenBy(location => location.Id)
                .Select(location => new GetLocationBriefData
                {
                    Id = location.Id,
                    FullAddress = location.FullAddress,
                    DeliveryZoneId = location.DeliveryZoneId,
                    Title = location.Title,
                    street = location.Street,
                    City = location.City,
                    Home = location.Home,
                    ApartmentNumber = location.ApartmentNumber,
                    Floor = location.Floor,
                    Notes = location.Notes,
                    IsMain = location.isMain
                })
                .ToList(),
            OrdersCount = customer.Orders.Count(order =>
                order.OrderStatusId != (int)OrderStatusEnum.Cancelled),
            TotalSpending = customer.Orders
                .Where(order => order.OrderStatusId == (int)OrderStatusEnum.Delivered)
                .Sum(order => (decimal?)order.SubTotal) ?? 0m,
            DeliveryZoneId = customer.Locations
                .OrderByDescending(location => location.isMain)
                .ThenBy(location => location.Id)
                .Select(location => (int?)location.DeliveryZoneId)
                .FirstOrDefault() ?? 0
        });
    }


    

    public async Task<List<GetOrderInHistory>> GetCustomerOrderHistory(int customerId)
    {
        return await db.Orders
            .AsNoTracking()
            .Where(o => o.CustomerId == customerId)
            .AsSplitQuery()
            .Select(o => new GetOrderInHistory
            {
                Id = o.Id,
                OrderNumber = o.OrderNumber,
                OrderTypeName = o.OrderType.Name,
                OrderedAt = o.CreatedAt,
                OrderStatus = o.OrderStatus.Name,
                TotalAmount = o.TotalAmount,
                orderItems = o.OrderItems.Select(oi => new OrderItemsInHistory
                {
                    Id = oi.Id,
                    ProductName = oi.Product.Name,
                    quantity = oi.Quantity,
                    price = oi.UnitPrice,
                    notes = oi.Notes,
                    AddOn = oi.OrderItemAddOns.Select(c => new GetAddOnDto
                    {
                        Id = c.AddOnId,
                        Name = c.AddOn.Name,
                        Price = c.UnitPrice,
                        IsActive = c.AddOn.IsActive
                    }).ToList() ?? new List<GetAddOnDto>()
                }).ToList()
            })
            .ToListAsync();
    }
}
