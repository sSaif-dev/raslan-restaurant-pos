using Server.Models;
using System;
using System.ComponentModel.DataAnnotations;

namespace Server.DTos;

public class AddOrderDto
{
    public string? Notes { get; set; }
    [Required]
    [MinLength(1, ErrorMessage = "Order must contain at least one item.")]
    public List<OrderItemMinimal> orderItems { get; set; }
    public int? CustomerId { get; set; }
    public int? LocationId { get; set; }

}

public class EditOrderDto
{
    public string? Notes { get; set; }
    [Required]
    [MinLength(1, ErrorMessage = "Order must contain at least one item.")]
    public List<OrderItemMinimal> orderItems { get; set; }
    public int? CustomerId { get; set; }
    public int? LocationId { get; set; }
}

public class OrderItemMinimal
{
    [Range(1, int.MaxValue, ErrorMessage = "Product id is required.")]
    public int id { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "Quantity must be greater than zero.")]
    public int quantity { get; set; }
    public string? notes { get; set; }
    public List<int>? addOnIds { get; set; }
}

public class OrderResponseDto
{
    public string Message { get; set; }
    public int OrderId { get; set; }
    public OrderDto Order { get; set; }
}

public class OrderDto
{
    public int Id { get; set; }
    public string OrderNumber { get; set; }
    public int OrderTypeId { get; set; }
    public int? CustomerId { get; set; }
    public string Notes { get; set; }
    public DateTime CreatedAt { get; set; }
    public decimal DeliveryFee { get; set; }
    public decimal SubTotal { get; set; }
    public decimal TotalAmount { get; set; }
    public int? DriverId { get; set; }
    public List<OrderItemDto> OrderItems { get; set; }

    public class OrderItemDto
    {
        public int Id { get; set; }
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public int ProductId { get; set; }
        public string ProductName { get; set; }
        public string? Notes { get; set; }
    }
}



public class SettleOrdersDto
{
    [Range(1, int.MaxValue, ErrorMessage = "DriverId is required.")]
    public int DriverId { get; set; }
    public int AdminId { get; set; }
    [Required]
    [MinLength(1, ErrorMessage = "OrderIds are required.")]
    public List<int> OrderIds { get; set; }
}

public class OrderSearchPageDto
{
    public List<OrderSearchItemDto> Items { get; set; } = new();
    public int TotalCount { get; set; }
}

public class OrderSearchItemDto
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public int ShiftId { get; set; }
    public int ShiftNumber { get; set; }
    public int OrderTypeId { get; set; }
    public string OrderTypeName { get; set; } = string.Empty;
    public int OrderStatusId { get; set; }
    public string OrderStatusName { get; set; } = string.Empty;
    public int? CustomerId { get; set; }
    public string? CustomerName { get; set; }
    public string? CustomerPhone { get; set; }
    public string? DeliveryAddress { get; set; }
    public int? LocationId { get; set; }
    public bool? LocationIsMain { get; set; }
    public int? DeliveryZoneId { get; set; }
    public string? DeliveryZoneName { get; set; }
    public decimal DeliveryFee { get; set; }
    public decimal TotalAmount { get; set; }
    public string? OrderNotes { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LeavedWithDriverAt { get; set; }
    public DateTime? ArrivedAt { get; set; }
    public int? DriverId { get; set; }
    public string? DriverName { get; set; }
    public List<GetOrderItemDto> OrderItems { get; set; } = new();
}


// Leaved with Driver in Orders Page - Orders section
public class LeaveWithDriverDto
{
    [Required]
    [MinLength(1, ErrorMessage = "OrderId is required.")]
    public List<int> OrderId { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "DriverId is required.")]
    public int DriverId { get; set; }
}





public class CancelDeliveryOrderDto
{
    [Range(1, int.MaxValue, ErrorMessage = "OrderId is required.")]
    public int OrderId { get; set; }
    public int AdminId { get; set; }
    [Required]
    [StringLength(300, MinimumLength = 2)]
    public string Reason { get; set; }
}
