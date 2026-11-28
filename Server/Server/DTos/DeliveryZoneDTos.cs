namespace Server.DTos.DeliveryZoneDTos;

using System.ComponentModel.DataAnnotations;

public class updateDeliveryZoneDto
{
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; }
    [Range(typeof(decimal), "0", "79228162514264337593543950335", ErrorMessage = "Delivery cost cannot be negative.")]
    public decimal DeliveryCost { get; set; }
    public bool IsActive { get; set; }
}

public class addDeliveryZoneDto
{
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; }
    [Range(typeof(decimal), "0", "79228162514264337593543950335", ErrorMessage = "Delivery cost cannot be negative.")]
    public decimal DeliveryCost { get; set; }
    public bool IsActive { get; set; }
}
