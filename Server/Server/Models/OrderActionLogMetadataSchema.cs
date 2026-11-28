using System.Text.Json.Serialization;

namespace Server.Models;

// Performatized Approved By Visiliki: frontend reference for fixed MetadataJson shape.
public class OrderActionLogMetadataSchema
{
    [JsonPropertyName("orderTypeId")]
    public int? OrderTypeId { get; set; }

    // [JsonPropertyName("customerId")]
    // public int? CustomerId { get; set; }

    // [JsonPropertyName("previousCustomerId")]
    // public int? PreviousCustomerId { get; set; }

    [JsonPropertyName("notes")]
    public string? Notes { get; set; }

    [JsonPropertyName("previousNotes")]
    public string? PreviousNotes { get; set; }

    [JsonPropertyName("subTotal")]
    public decimal? SubTotal { get; set; }

    [JsonPropertyName("previousSubTotal")]
    public decimal? PreviousSubTotal { get; set; }

    [JsonPropertyName("deliveryFee")]
    public decimal? DeliveryFee { get; set; }

    [JsonPropertyName("previousDeliveryFee")]
    public decimal? PreviousDeliveryFee { get; set; }

    [JsonPropertyName("totalAmount")]
    public decimal? TotalAmount { get; set; }

    [JsonPropertyName("previousTotalAmount")]
    public decimal? PreviousTotalAmount { get; set; }

    [JsonPropertyName("itemsCount")]
    public int? ItemsCount { get; set; }

    [JsonPropertyName("previousItemsCount")]
    public int? PreviousItemsCount { get; set; }

    [JsonPropertyName("previousStatusId")]
    public int? PreviousStatusId { get; set; }

    [JsonPropertyName("newStatusId")]
    public int? NewStatusId { get; set; }

    [JsonPropertyName("driverId")]
    public int? DriverId { get; set; }

    [JsonPropertyName("previousDriverId")]
    public int? PreviousDriverId { get; set; }

    [JsonPropertyName("settlementReference")]
    public string? SettlementReference { get; set; }

    [JsonPropertyName("staffUserId")]
    public int? StaffUserId { get; set; }

    [JsonPropertyName("staffUsername")]
    public string? StaffUsername { get; set; }



    // if Delivery:
    // customer name, customer phoneNumber
    [JsonPropertyName("customerName")]
    public string? CustomerName { get; set; }

    [JsonPropertyName("customerPhone")]
    public string? CustomerPhone { get; set; }
}
