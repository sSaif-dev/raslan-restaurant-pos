using System.Security.Claims;

namespace Server.Services;

public static class CurrentUserExtensions
{
    public static int GetCurrentUserId(this ClaimsPrincipal user)
    {
        var subClaim = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub");
        return int.TryParse(subClaim, out var userId) ? userId : 0;
    }
}
