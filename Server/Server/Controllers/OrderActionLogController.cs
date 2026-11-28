using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Server.DTos;
using Server.Repos.IRepos;

namespace Server.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize(Roles = "Admin,SuperAdmin")]
public class OrderActionLogController : ControllerBase
{
    private readonly IOrderActionLogRepo orderActionLogRepo;

    public OrderActionLogController(IOrderActionLogRepo orderActionLogRepo)
    {
        this.orderActionLogRepo = orderActionLogRepo;
    }
    

    [HttpGet("GetOrderActionLogs")]
    public async Task<IActionResult> GetOrderActionLogs([FromQuery] GetOrderActionLogsQueryDto query)
    {
        if (query.StartDate.HasValue &&
            query.EndDate.HasValue &&
            query.EndDate.Value.Date < query.StartDate.Value.Date)
        {
            return BadRequest("EndDate must be greater than or equal to StartDate.");
        }

        var result = await orderActionLogRepo.GetOrderActionLogs(query);
        return Ok(result);
    }
}
