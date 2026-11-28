namespace Server.DTos;

using System.ComponentModel.DataAnnotations;

public class AddAddOnDto
{
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; }
    [Range(typeof(decimal), "0.01", "79228162514264337593543950335", ErrorMessage = "Price must be greater than zero.")]
    public decimal Price { get; set; }
    public bool IsActive { get; set; }
}

public class EditAddOnDto
{
    [Range(1, int.MaxValue, ErrorMessage = "Id is required.")]
    public int Id { get; set; }
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; }
    [Range(typeof(decimal), "0.01", "79228162514264337593543950335", ErrorMessage = "Price must be greater than zero.")]
    public decimal Price { get; set; }
    public bool IsActive { get; set; }
}

public class GetAddOnDto
{
    public int Id { get; set; }
    public string Name { get; set; }
    public decimal Price { get; set; }
    public bool IsActive { get; set; }
}
