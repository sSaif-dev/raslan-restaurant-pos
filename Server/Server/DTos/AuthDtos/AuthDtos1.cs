using System.ComponentModel.DataAnnotations;

namespace Server.DTos.AuthDtos
{
    public class LoginDto
    {
        [Required]
        public string Username { get; set; }

        [Required]
        public string Password { get; set; }
    }
    public class CreateUserDto 
    {

        [Required]
        [MaxLength(50)]
        public string Username { get; set; }

        [Required]
        [MinLength(6)]
        [MaxLength(50)]
        public string Password { get; set; }

        [Required]
        public string RoleName { get; set; }

        public string ?SpecialMark { get; set; }

    }

    public class UpdateUserDto
    {
        [Required]
        [MaxLength(50)]
        public string Username { get; set; } = string.Empty;

        [Required]
        public string RoleName { get; set; } = string.Empty;

        [MinLength(6)]
        [MaxLength(50)]
        public string? Password { get; set; }

        [MaxLength(100)]
        public string? SpecialMark { get; set; }
    }

    public class ChangeUserStatusDto
    {
        public bool IsActive { get; set; }
    }

    public class CreateDriverDto {

        [Required]
        [MaxLength(50)]
        public string Name { get; set; }

        [Required]
        [MaxLength(14)]
        public string Phone { get; set; }
    }

    public class CreateCustomerDto {

        [Required]
        [MaxLength(50)]
        public string Name { get; set; }

        [Required]
        [MaxLength(14)]
        public string Phone { get; set; }
    }
    
}
