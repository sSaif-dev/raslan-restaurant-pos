
using System.ComponentModel.DataAnnotations;

namespace Server.DTos;


public class AddCustomerDto : IValidatableObject
{
    [Required(ErrorMessage = "اسم العميل مطلوب.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "اسم العميل يجب أن يكون بين حرفين و100 حرف.")]
    public string Name { get; set; }

    [Required(ErrorMessage = "رقم الهاتف مطلوب.")]
    [StringLength(11, MinimumLength = 6, ErrorMessage = "رقم الهاتف يجب أن يكون من 6 إلى 11 رقمًا.")]
    [RegularExpression(@"^\p{Nd}+$", ErrorMessage = "رقم الهاتف يجب أن يحتوي على أرقام فقط.")]
    public string PhoneNumber { get; set; }

    [Required(ErrorMessage = "منطقة التوصيل مطلوبة.")]
    [Range(1, int.MaxValue, ErrorMessage = "اختر منطقة توصيل صحيحة.")]
    public int DeliveryZoneId { get; set; }

    [StringLength(200, ErrorMessage = "العنوان يجب ألا يزيد عن 200 حرف.")]
    public string? FullAddress { get; set; }

    // Home, Work, Office, etc
    [StringLength(40, ErrorMessage = "وصف العنوان يجب ألا يزيد عن 40 حرفًا.")]
    public string? Title { get; set; }

    [StringLength(200, ErrorMessage = "اسم الشارع يجب ألا يزيد عن 200 حرف.")]
    public string? Street { get; set; }

    [StringLength(100, ErrorMessage = "اسم المدينة يجب ألا يزيد عن 100 حرف.")]
    public string? City { get; set; }

    [StringLength(50, ErrorMessage = "رقم المنزل يجب ألا يزيد عن 50 حرفًا.")]
    public string? Home { get; set; }

    public int? ApartmentNumber { get; set; }

    public int? Floor { get; set; }

    [StringLength(300, ErrorMessage = "الملاحظات يجب ألا تزيد عن 300 حرف.")]
    public string? Notes { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(FullAddress) &&
            string.IsNullOrWhiteSpace(Home) &&
            string.IsNullOrWhiteSpace(Street))
        {
            yield return new ValidationResult(
                "عنوان العميل مطلوب.",
                new[] { nameof(FullAddress), nameof(Home), nameof(Street) });
        }
    }
}


public class UpdateCustomerDto : IValidatableObject
{
   [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; }

    [Required]
    [Range(1, int.MaxValue, ErrorMessage = "LocationId is required")]
    public int LocationId { get; set; }

    [Required]
    [StringLength(11, MinimumLength = 6)]
    [RegularExpression(@"^\p{Nd}+$", ErrorMessage = "Phone number must contain digits only.")]
    public string PhoneNumber { get; set; }

    [Required]
    [Range(1, int.MaxValue, ErrorMessage = "Delivery zone is required")]
    public int DeliveryZoneId { get; set; }

    [StringLength(200)]
    public string? FullAddress { get; set; }

    // Home, Work, Office, etc
    [StringLength(40)]
    public string? Title { get; set; }

    [StringLength(200)]
    public string? Street { get; set; }

    [StringLength(100)]
    public string? City { get; set; }

    [StringLength(50)]
    public string? Home { get; set; }

    public int? ApartmentNumber { get; set; }

    public int? Floor { get; set; }

    [StringLength(300)]
    public string? Notes { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(FullAddress) &&
            string.IsNullOrWhiteSpace(Home) &&
            string.IsNullOrWhiteSpace(Street))
        {
            yield return new ValidationResult(
                "Customer address is required.",
                new[] { nameof(FullAddress), nameof(Home), nameof(Street) });
        }
    }
    
}
