
namespace Server.DTos;

using System.ComponentModel.DataAnnotations;

public class AddLocationDto : IValidatableObject
{
    [StringLength(200)]
    public string? FullAddress { get; set; }
    [StringLength(40)]
    public string ?Title { get; set; } // Home, Work, etc
    [StringLength(200)]
    public string ?Street { get; set; }
    [StringLength(100)]
    public string ?City { get; set; }
    [StringLength(50)]
    public string ?Home { get; set; }
    public int ?ApartmentNumber { get; set; }
    public int? Floor { get; set; }
    [StringLength(300)]
    public string? Notes { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "CustomerId is required.")]
    public int CustomerId { get; set; }
    [Range(1, int.MaxValue, ErrorMessage = "DeliveryZoneId is required.")]
    public int DeliveryZoneId { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(FullAddress) &&
            string.IsNullOrWhiteSpace(Home) &&
            string.IsNullOrWhiteSpace(Street))
        {
            yield return new ValidationResult(
                "Location address is required.",
                new[] { nameof(FullAddress), nameof(Home), nameof(Street) });
        }
    }
}


public class GetLocationBriefData
{
    public int Id { get; set; }
    public string? FullAddress { get; set; }
    public int DeliveryZoneId {get;set;}
    public string? Title { get; set; }
    public string? street { get; set; }
    public string ?City { get; set; }
    public string ?Home { get; set; }
    public int? ApartmentNumber { get; set; }
    public int? Floor { get; set; }
    public string? Notes { get; set; }
    public bool IsMain { get; set; }
}
