using Server.DTos;
using Server.Models;

namespace Server.returnObjects.Pages.CustomerManagement;

public class GetAllCustomersWithInclude
{
    public int Id { get; set; }
    public string Name { get; set; }
    public string Phone { get; set; }
    public GetLocationBriefData Location { get; set; }
    public List<GetLocationBriefData> Locations { get; set; }
    public int OrdersCount { get; set; }
    public decimal TotalSpending { get; set; }
    public int DeliveryZoneId { get; set;}
}

public class CustomersPageResult
{
    public List<GetAllCustomersWithInclude> Items { get; set; } = new();
    public int TotalCount { get; set; }
}

public class GetOrderInHistory
{
    public int Id { get; set; }
    public string OrderNumber { get; set; }
    public string OrderTypeName { get; set; }
    public DateTime OrderedAt { get; set; }
    public string OrderStatus { get; set; }
    public decimal TotalAmount { get; set; }
    public List<OrderItemsInHistory> orderItems { get; set; }
}

public class OrderItemsInHistory {
    public int Id { get; set; }
    public string ProductName { get; set; }
    public int quantity { get; set; }
    public decimal price { get; set; }
    public string? notes {get;set;}
    public List<GetAddOnDto> ?AddOn{get;set;}
}
