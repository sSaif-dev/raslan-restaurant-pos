
using Server.Models;
namespace Server.returnObjects.Pages.DriversManagement;
public class GetAllDriversList
{
    public int Id { get; set; }
    public string Name { get; set; }
    public string Phone { get; set; }
    public string DriverStatus { get; set; }
    public bool IsActive {get;set;}
    public int TotalOrders { get; set; }
    public decimal TotalCovenantMoney { get; set; }
    public List<AssignedDriverOrderInfo> AssignedOrders { get; set; } = new();

}

public class AssignedDriverOrderInfo
{
    public int Id { get; set; }
    public string OrderNumber { get; set; }
    public string CustomerName { get; set; }
    public string DeliveryAddress { get; set; }
    public string OrderStatus { get; set; }
    public string Status { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LeavedWithDriverAt { get; set; }
    public decimal TotalAmount { get; set; }
}


public class OrderBriefInfo
{
    public int Id { get; set; }
    public string OrderNumber { get; set; }
    public string CustomerName { get; set; }
    public decimal TotalAmount { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LeavedWithDriverAt { get; set; }
    public DateTime? ArrivedAt { get; set; }
    public List<GetOrderItemDto> OrderItems { get; set; }
    public bool IsSettled { get; set; }
}

public class OrderIncludedInSettlement
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; }
    public string CustomerName { get; set; }
    public decimal TotalAmount { get; set; }
}
public class SettlementBriefInfo
{
    public int Id { get; set; }
    public DateTime SettledAt { get; set; }
    public decimal Amount { get; set; }
    public List<OrderIncludedInSettlement> IncludedOrders { get; set; }

}


public class GetDriverDetailsWithOrders
{
    public decimal SuccessfullySettledOrdersAmount { get; set; }
    public double AverageDeliveryTime { get; set; }
    public List<OrderBriefInfo> ?OrdersRecords { get; set; }
    public List<SettlementBriefInfo> ?SettlementsRecords { get; set; }

}

