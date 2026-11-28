namespace Server.DTos;

public class IncomingCallWebhookDto
{
    public string PhoneNumber { get; set; } = string.Empty;
    public string? CalledNumber { get; set; }
}

public class CallerIdCustomerInfoDto
{
    public int CustomerId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public int OrdersCount { get; set; }
    public List<CallerIdCustomerLocationDto> Locations { get; set; } = new();
}

public class CallerIdCustomerLocationDto
{
    public int Id { get; set; }
    public int DeliveryZoneId { get; set; }
    public string? FullAddress { get; set; }
    public string? Title { get; set; }
    public string? Street { get; set; }
    public string? City { get; set; }
    public string? Home { get; set; }
    public int? ApartmentNumber { get; set; }
    public int? Floor { get; set; }
    public string? Notes { get; set; }
    public bool IsMain { get; set; }
}

public class IncomingCallPopupDto
{
    public string CallId { get; set; } = string.Empty;
    public DateTime ReceivedAt { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string? CalledNumber { get; set; }
    public bool IsKnownCustomer { get; set; }
    public CallerIdCustomerInfoDto? Customer { get; set; }
}

public class AcceptIncomingCallDto
{
    public string CallId { get; set; } = string.Empty;
}

public class IncomingCallAcceptedEventDto
{
    public string CallId { get; set; } = string.Empty;
    public int AcceptedByUserId { get; set; }
    public DateTime AcceptedAt { get; set; }
}
