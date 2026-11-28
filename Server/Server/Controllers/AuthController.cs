using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos.AuthDtos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace Server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        protected AppDbContext db;
        protected IAuthRepo authRepo;
        protected ITimeService timeService;
        public AuthController(AppDbContext _db, IAuthRepo _authRepo, ITimeService _timeService)
        {
            db = _db;
            authRepo = _authRepo;
            timeService = _timeService;
        }




        [HttpPost("Login")]
        public async Task<IActionResult> Login([FromBody] LoginDto dto)
        {
            // Performatized Approved By Visiliki: enforce model validation for stability
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var result = await authRepo.Login(dto.Username, dto.Password);
            if (!result.success)
            {
                return BadRequest(result.message);
            }
            else
            {
                return Ok(new { Token = result.token,UserId = result.UserId, Role = result.role, SpecialMark = result.SpecialMark });
            }
        }


        [HttpPost("create-user")]
        [Authorize(Roles = "Admin,SuperAdmin")]
        public async Task<IActionResult> CreateUser([FromBody] CreateUserDto dto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var requestedRole = dto.RoleName?.Trim();
            if (string.IsNullOrWhiteSpace(requestedRole))
            {
                return BadRequest("RoleName is required.");
            }

            if (User.IsInRole("Admin") &&
                string.Equals(requestedRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase))
            {
                return Forbid();
            }

            var result = await authRepo.RegisterUser(dto.Username, dto.Password, requestedRole, dto.SpecialMark);

            if (!result.success)
            {
                return BadRequest(result.message);
            }
            else
            {
                db.AddAuditLog(User, OrderActionActivityTypeEnum.UserCreated,
                    $"User:{dto.Username.Trim()}", timeService.EgyptNow(), new { dto.Username, dto.RoleName, dto.SpecialMark });
                await db.SaveChangesAsync();
                return Ok(result.message);
            }
        }


        [HttpGet("roles")]
        [Authorize(Roles = "Admin,SuperAdmin")]
        public async Task<IActionResult> GetAllRoles()
        {
            var roles = db.Roles.AsNoTracking();
            if (!User.IsInRole("SuperAdmin"))
            {
                roles = roles.Where(r => r.Name != "SuperAdmin");
            }

            return Ok(await roles.Select(r => new { r.Id, r.Name }).ToListAsync());
        }

        [HttpGet("users")]
        [Authorize(Roles = "Admin,SuperAdmin")]
        public async Task<IActionResult> GetAllUsers()
        {
            var users = await db.Users
                .Include(u => u.Role)
                .Select(u => new
                {
                    u.Id,
                    u.Username,
                    u.IsActive,
                    u.RoleId,
                    RoleName = u.Role != null ? u.Role.Name : null,
                    u.SpecialMark,
                    u.PrinterId,
                    PrinterName = u.Printer != null ? u.Printer.Name : null,
                    PrinterIp = u.Printer != null ? u.Printer.Ip : null,
                    PrinterPort = u.Printer != null ? u.Printer.Port : (int?)null,
                    PrinterIsActive = u.Printer != null && u.Printer.IsActive
                })
                .ToListAsync();
            if (users == null)
            {
                return NotFound("No users found");
            }

            return Ok(users);
        }

        [HttpGet("me")]
        [Authorize]
        public async Task<IActionResult> GetCurrentUser()
        {
            var userId = User.GetCurrentUserId();
            if (userId <= 0)
            {
                return Unauthorized();
            }

            var user = await db.Users
                .AsNoTracking()
                .Where(u => u.Id == userId && u.IsActive)
                .Select(u => new
                {
                    u.Id,
                    u.Username,
                    Role = u.Role.Name,
                    u.SpecialMark
                })
                .FirstOrDefaultAsync();

            return user == null ? Unauthorized() : Ok(user);
        }

        [HttpPut("users/{id:int}")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> UpdateUser(int id, [FromBody] UpdateUserDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id);
            if (user == null)
                return NotFound("User not found.");

            var username = dto.Username.Trim();
            var roleName = dto.RoleName.Trim();
            var actorUserId = User.GetCurrentUserId();

            if (await db.Users.AnyAsync(u => u.Id != id && u.Username == username))
                return BadRequest("Username already exists.");

            var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == roleName);
            if (role == null)
                return BadRequest("Invalid role.");

            if (id == actorUserId && user.RoleId != role.Id)
                return BadRequest("You cannot change your own role.");

            user.Username = username;
            user.RoleId = role.Id;
            user.SpecialMark = string.IsNullOrWhiteSpace(dto.SpecialMark) ? null : dto.SpecialMark.Trim();

            if (!string.IsNullOrWhiteSpace(dto.Password))
                user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password);

            db.AddAuditLog(User, OrderActionActivityTypeEnum.UserUpdated,
                $"User:{user.Username}", timeService.EgyptNow(), new { user.Id, user.Username, Role = role.Name, PasswordChanged = !string.IsNullOrWhiteSpace(dto.Password) });
            await db.SaveChangesAsync();
            return Ok("User updated successfully.");
        }

        [HttpPatch("users/{id:int}/status")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> ChangeUserStatus(int id, [FromBody] ChangeUserStatusDto dto)
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id);
            if (user == null)
                return NotFound("User not found.");

            if (id == User.GetCurrentUserId() && !dto.IsActive)
                return BadRequest("You cannot deactivate your own account.");

            user.IsActive = dto.IsActive;
            db.AddAuditLog(User, OrderActionActivityTypeEnum.UserStatusChanged,
                $"User:{user.Username}", timeService.EgyptNow(), new { user.Id, user.IsActive });
            await db.SaveChangesAsync();
            return Ok("User status updated successfully.");
        }

        [HttpDelete("users/{id:int}")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> DeleteUser(int id)
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id);
            if (user == null)
                return NotFound("User not found.");

            if (id == User.GetCurrentUserId())
                return BadRequest("You cannot delete your own account.");

            var hasHistory = await db.Orders.AnyAsync(o => o.UserId == id)
                || await db.PrintingQueues.AnyAsync(q => q.RequestedById == id)
                || await db.OrderActionLogs.AnyAsync(l => l.ActorUserId == id)
                || await db.Shifts.AnyAsync(s => s.OpenedByUserId == id || s.ClosedByUserId == id)
                || await db.Settlements.AnyAsync(s => s.AdminId == id);

            if (hasHistory)
            {
                user.IsActive = false;
                db.AddAuditLog(User, OrderActionActivityTypeEnum.UserStatusChanged,
                    $"User:{user.Username}", timeService.EgyptNow(), new { user.Id, user.IsActive, Reason = "Delete requested for account with history" });
                await db.SaveChangesAsync();
                return Ok(new { deleted = false, deactivated = true, message = "User has system history and was deactivated instead." });
            }

            db.AddAuditLog(User, OrderActionActivityTypeEnum.UserDeleted,
                $"User:{user.Username}", timeService.EgyptNow(), new { user.Id, user.Username });
            db.Users.Remove(user);
            await db.SaveChangesAsync();
            return Ok(new { deleted = true, deactivated = false, message = "User deleted successfully." });
        }

    }
}
