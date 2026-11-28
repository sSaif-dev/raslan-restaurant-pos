namespace Server.DTos;

public class GetInitialShiftInfoDto
{
    public int ShiftId { get; set; }
    public int ShiftNumber { get; set; }
    public int UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public DateTime OpeningTime { get; set; }
}

public class ShiftSettlementPreviewDto
{
    public string SchemaVersion { get; set; } = "v1";
    public DateTime GeneratedAt { get; set; }
    public bool CanSettle { get; set; }
    public int UnsettledDeliveryOrdersCount { get; set; }
    public string? BlockingReason { get; set; }
    public ShiftSettlementHeaderDto Header { get; set; } = new();
    public ShiftSettlementTotalsDto Totals { get; set; } = new();
    public List<ShiftSettlementOrderTypeBreakdownDto> OrderTypeBreakdown { get; set; } = new();
    public List<ShiftSettlementDriverSummaryDto> Drivers { get; set; } = new();
    public List<ShiftSettlementOrderDetailDto> Orders { get; set; } = new();
    public List<ShiftSettlementOrderDetailDto> CancelledOrders { get; set; } = new();
    public List<ShiftSettlementUnsettledDeliveryOrderDto> UnsettledDeliveryOrders { get; set; } = new();
}

public class ShiftSettlementHeaderDto
{
    public int ShiftId { get; set; }
    public int ShiftNumber { get; set; }
    public DateTime OpenedAt { get; set; }
    public DateTime? ClosedAt { get; set; }
    public string OpenedBy { get; set; } = string.Empty;
    public string ClosedBy { get; set; } = string.Empty;
}

public class ShiftSettlementTotalsDto
{
    public int TotalOrdersCount { get; set; }
    public int CancelledOrdersCount { get; set; }
    public int FinancialOrdersCount { get; set; }
    public decimal TotalWithoutDelivery { get; set; }
    public decimal TotalDeliveryFees { get; set; }
    public decimal TotalWithDelivery { get; set; }
}

public class ShiftSettlementOrderTypeBreakdownDto
{
    public int OrderTypeId { get; set; }
    public string OrderTypeName { get; set; } = string.Empty;
    public int OrdersCount { get; set; }
    public int CancelledOrdersCount { get; set; }
    public int FinancialOrdersCount { get; set; }
    public decimal TotalWithoutDelivery { get; set; }
    public decimal TotalDeliveryFees { get; set; }
    public decimal TotalWithDelivery { get; set; }
}

public class ShiftSettlementDriverSummaryDto
{
    public int DriverId { get; set; }
    public string DriverName { get; set; } = string.Empty;
    public int DeliveredOrdersCount { get; set; }
    public decimal TotalWithoutDelivery { get; set; }
    public decimal TotalDeliveryFees { get; set; }
    public decimal TotalWithDelivery { get; set; }
}

public class ShiftSettlementOrderDetailDto
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public string OrderTypeName { get; set; } = string.Empty;
    public decimal AmountWithoutDelivery { get; set; }
    public decimal DeliveryFee { get; set; }
    public decimal AmountWithDelivery { get; set; }
}

public class ShiftSettlementUnsettledDeliveryOrderDto
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public int OrderStatusId { get; set; }
    public string OrderStatusName { get; set; } = string.Empty;
    public int? DriverId { get; set; }
    public string DriverName { get; set; } = string.Empty;
}

public class GetShiftLogQueryDto
{
    public int? Skip { get; set; }
    public int? Take { get; set; }
    public int? ShiftNumber { get; set; }
    public DateTime? ShiftDate { get; set; }
    public string? SortBy { get; set; }
}

public class ShiftLogListItemDto
{
    public int ShiftId { get; set; }
    public int ShiftNumber { get; set; }
    public DateTime OpenedAt { get; set; }
    public DateTime? ClosedAt { get; set; }
    public bool IsOpen { get; set; }
    public string OpenedBy { get; set; } = string.Empty;
    public string ClosedBy { get; set; } = string.Empty;
    public int TotalOrdersCount { get; set; }
    public int CancelledOrdersCount { get; set; }
    public int FinancialOrdersCount { get; set; }
    public int DriversCount { get; set; }
    public int NewCustomersCount { get; set; }
    public decimal TotalWithoutDelivery { get; set; }
    public decimal TotalDeliveryFees { get; set; }
    public decimal TotalWithDelivery { get; set; }
}

public class GetShiftLogResultDto
{
    public int TotalCount { get; set; }
    public List<ShiftLogListItemDto> Items { get; set; } = new();
}

public class DeleteShiftHistoryResultDto
{
    public int DeletedShifts { get; set; }
    public int DeletedOrders { get; set; }
    public int DeletedOrderItems { get; set; }
    public int DeletedOrderItemAddOns { get; set; }
    public int DeletedActionLogs { get; set; }
    public int DeletedPrintingJobs { get; set; }
    public int DeletedPrintingAttempts { get; set; }
    public int DeletedSettlements { get; set; }
}

public class ShiftLogDetailsDto
{
    public string SchemaVersion { get; set; } = "v1";
    public DateTime GeneratedAt { get; set; }
    public bool IncludeOrderItems { get; set; }
    public ShiftSettlementHeaderDto Header { get; set; } = new();
    public ShiftSettlementTotalsDto Totals { get; set; } = new();
    public List<ShiftSettlementOrderTypeBreakdownDto> OrderTypeBreakdown { get; set; } = new();
    public List<ShiftSettlementDriverSummaryDto> Drivers { get; set; } = new();
    public List<ShiftLogOrderDto> Orders { get; set; } = new();
    public List<ShiftLogOrderDto> CancelledOrders { get; set; } = new();
}

public class ShiftLogOrderDto
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public int OrderTypeId { get; set; }
    public string OrderTypeName { get; set; } = string.Empty;
    public int OrderStatusId { get; set; }
    public string OrderStatusName { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public int? DriverId { get; set; }
    public string DriverName { get; set; } = string.Empty;
    public decimal AmountWithoutDelivery { get; set; }
    public decimal DeliveryFee { get; set; }
    public decimal AmountWithDelivery { get; set; }
    public List<ShiftLogOrderItemDto> Items { get; set; } = new();
}

public class ShiftLogOrderItemDto
{
    public int OrderItemId { get; set; }
    public int ProductId { get; set; }
    public string ProductName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal AddOnsTotalPerUnit { get; set; }
    public decimal LineTotal { get; set; }
    public string? Notes { get; set; }
    public List<ShiftLogOrderItemAddOnDto> AddOns { get; set; } = new();
}

public class ShiftLogOrderItemAddOnDto
{
    public int AddOnId { get; set; }
    public string AddOnName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal Total { get; set; }
}
