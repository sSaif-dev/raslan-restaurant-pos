using Server.Data;
using Server.Repos.IRepos;
using Microsoft.EntityFrameworkCore;
using Server.Models;
using Server.returnObjects;
using System.IdentityModel.Tokens.Jwt;
using System.Text;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;
using Server.Services;
namespace Server.Repos
{
    public class AuthRepo : IAuthRepo
    {

        protected AppDbContext db;
        protected ITimeService timeService;
        protected IConfiguration configuration;
        // Through this variable we can access all appsetting.json values.

        public AuthRepo(AppDbContext _db, IConfiguration _configuration, ITimeService _timeService)
        {
            db = _db;
            configuration = _configuration;
            timeService = _timeService;
        }


        public string GenerateToken(int userId, string role)
        {
            var claims = new[]
            {
                new Claim(JwtRegisteredClaimNames.Sub, userId.ToString()),
                // Required for ASP.NET Core role-based authorization ([Authorize(Roles = "...")])
                new Claim(ClaimTypes.Role, role),

                new Claim(JwtRegisteredClaimNames.Iat,
                    DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(),
                    ClaimValueTypes.Integer64)
            };

            var key = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(configuration["JWT:Key"]!));

            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer: configuration["JWT:Issuer"],
                audience: configuration["JWT:Audience"],
                claims: claims,
                expires: timeService.EgyptNow().AddHours(12),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }


        public async Task<LoginAuth> Login(string username, string password)
        {
            // Performatized Approved By Visiliki: normalize input to avoid duplicate usernames with whitespace
            var normalizedUsername = username?.Trim();

            if (string.IsNullOrWhiteSpace(normalizedUsername))
            {
                return new LoginAuth { success = false, message = "Invalid credentials" };
            }

            var user = await db.Users
                .Where(u => u.Username == normalizedUsername)
                .Select(u => new
                {
                    u.Id,
                    u.Username,
                    u.PasswordHash,
                    u.IsActive,
                    RoleName = u.Role.Name,
                    SpecialMark = u.SpecialMark
                })
                .FirstOrDefaultAsync();

            if (user == null)
                return new LoginAuth { success = false, message = "Invalid credentials" };

            // Performatized Approved By Visiliki: prevent inactive accounts from logging in
            if (!user.IsActive)
                return new LoginAuth { success = false, message = "Account is inactive" };

            if (!BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
                return new LoginAuth { success = false, message = "Invalid credentials" };

            var token = GenerateToken(user.Id, user.RoleName);

            return new LoginAuth
            {
                UserId = user.Id,
                success = true,
                message = "User logged in successfully",
                role = user.RoleName,
                token = token,
                SpecialMark = user.SpecialMark
            };

        }


        public async Task<RegisterAuth> RegisterUser(string username, string password, string roleName, string? specialMark)
        {
            // Performatized Approved By Visiliki: normalize inputs to prevent subtle duplicates
            var normalizedUsername = username?.Trim();
            var normalizedRoleName = roleName?.Trim();

            if (string.IsNullOrWhiteSpace(normalizedUsername))
            {
                return new RegisterAuth { success = false, message = "Username is required" };
            }

            if (string.IsNullOrWhiteSpace(normalizedRoleName))
            {
                return new RegisterAuth { success = false, message = "Invalid role" };
            }

            var user = await db.Users
            .FirstOrDefaultAsync(u => u.Username == normalizedUsername);

            if (user != null)
            {
                return new RegisterAuth { success = false, message = "Username already exists" };
            }

            var role = await db.Roles
            .AsNoTracking()
            .FirstOrDefaultAsync(r => r.Name == normalizedRoleName);

            if (role == null)
            {
                return new RegisterAuth { success = false, message = "Invalid role" };
            }

            var newUser = new User
            {
                Username = normalizedUsername,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
                RoleId = role.Id,
                IsActive = true,
                SpecialMark = specialMark
            };

            try
            {
                db.Users.Add(newUser);
                await db.SaveChangesAsync();
                return new RegisterAuth { success = true, message = "User registered successfully" };
            }

            catch (DbUpdateException)
            {
                // Handles duplicate username (unique index)
                return new RegisterAuth { success = false, message = "User registration failed" };
            }
        }





    }
}
