using System.ComponentModel.DataAnnotations;

namespace Server.DTos.ProductsDtos
{
    public class getProductWithCategoryDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public decimal BasePrice { get; set; }
        public string ?Description { get; set; }
        public string AvailabilityStatus { get; set; }
        public int CategoryId { get; set; }
        public string CategoryName { get; set; }
    }

    public class createProductDto
    {
        [Required] 
        [MaxLength(50)]
        public string Name { get; set; }
        [Required]
        [Range(typeof(decimal), "0.01", "79228162514264337593543950335", ErrorMessage = "Base price must be greater than zero.")]
        public decimal BasePrice { get; set; }
        public string ?Description { get; set; }
        [Required]
        public string AvailabilityStatus { get; set; }
        [Required]
        public int CategoryId { get; set; }
    }

    public class updateProductDto
    {
        [Required] 
        [MaxLength(50)]
        public string Name { get; set; }
        [Required]
        [Range(typeof(decimal), "0.01", "79228162514264337593543950335", ErrorMessage = "Base price must be greater than zero.")]
        public decimal BasePrice { get; set; }
        public string ?Description { get; set; }
        [Required]
        public string AvailabilityStatus { get; set; }
        [Required]
        public int CategoryId { get; set; }
    }
}
