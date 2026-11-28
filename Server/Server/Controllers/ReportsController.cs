namespace Server.Controllers;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.returnObjects.Pages.Orders;
using Server.Services;
using System.Text.Json;
using System.Threading.Tasks;


[ApiController]
[Route("api/[controller]")]
[Authorize (Roles = "Admin,SuperAdmin")]
public class ReportsController : ControllerBase
{
    
    protected ISalesRepo salesRepo;
    protected IOrdersRepo orderRepo;
    protected IDriversRepo driversRepo;
    protected IPrintingQueueRepo printingQueueRepo;
    protected ITimeService timeService;
    public ReportsController(
        ISalesRepo _salesRepo,
        IOrdersRepo _orderRepo,
        IDriversRepo _driversRepo,
        IPrintingQueueRepo _printingQueueRepo,
        ITimeService _timeService)
    {
        salesRepo = _salesRepo;
        orderRepo = _orderRepo;
        driversRepo = _driversRepo;
        printingQueueRepo = _printingQueueRepo;
        timeService = _timeService;
    }

    // ############Reports Page
    //  -- Sales and Finance sub-page -----------------------------
    [HttpGet("GetSalesAndFinanceHeaderCards/{num}")]
    public async Task<IActionResult> GetSalesAndFinanceHeaderCards(int num)
    {
        if(num != 24 && num !=7 && num !=30 && num !=365)
        {
            return BadRequest("Invalid number of days/ months/ year parameter.");
        }
        
        var HeaderCards = await salesRepo.GetHeaderCardsForFinanceByDate(num);
        return Ok(HeaderCards);
    }


    [HttpGet("GetOrdersGraphReport/{num}")]
    public async Task<IActionResult> GetOrdersGraphReport(int num)
    {
        if (num != 24 && num != 7 && num != 30 && num != 365)
        {
            return BadRequest("Invalid number of days/ months/ year parameter.");
        }

        var ordersGraphReport = await orderRepo.GetOrdersGraphReport(num);
        return Ok(ordersGraphReport);
    }




    // -- Product Analysis sub-page -----------------------------
    [HttpGet("ProductsAnalysisReports/{num}")]
    public async Task<IActionResult> GetTop10BestSellingProductsByDate(int num)
    {
        if (num != 24 && num != 7 && num != 30 && num != 365)
        {
            return BadRequest("Invalid number of days/ months/ year parameter.");
        }

        var topProducts = await salesRepo.GetTop10BestSellingProductsByDate(num);
        return Ok(topProducts);
    }
    




    // -- Performance and operations sub-page -----------------------------
    [HttpGet("GetOrdersTypeDistribution/{num}")]
    public async Task<IActionResult> GetOrdersTypeDistribution(int num)
    {
        if (num != 24 && num != 7 && num != 30 && num != 365)
        {
            return BadRequest("Invalid number of days/ months/ year parameter.");
        }

        var orderTypeDistribution = await orderRepo.GetOrdersTypeDistibution(num);
        return Ok(orderTypeDistribution);
    }



    // Drivers Performance
    [HttpGet("GetDriversPerformanceReport/{num}")]
    public async Task<IActionResult> GetDriversPerformanceReport(int num)
    {
        if (num != 24 && num != 7 && num != 30 && num != 365)
        {
            return BadRequest("Invalid number of days/ months/ year parameter.");
        }

        var driversPerformance = await driversRepo.GetDriversPerformanceReport(num);
        return Ok(driversPerformance);
    }


    // Peak Times Report
    [HttpGet("GetPeakTimesReport/{num}")]
    public async Task<IActionResult> GetPeakTimesReport(int num)
    {
        if (num != 24 && num != 7 && num != 30 && num != 365)
        {
            return BadRequest("Invalid number of days/ months/ year parameter.");
        }

        var peakTimesReport = await orderRepo.GetPeakTimesReport(num);
        return Ok(peakTimesReport);
    }

    [HttpPost("EnqueueReportPrint")]
    public async Task<IActionResult> EnqueueReportPrint([FromBody] EnqueueReportPrintDto dto)
    {
        if (dto == null)
        {
            return BadRequest("Invalid report print request.");
        }

        var requestedById = User.GetCurrentUserId();
        if (requestedById <= 0)
        {
            return Unauthorized("Invalid user token.");
        }

        if (dto.SelectedReportsCount <= 0)
        {
            return BadRequest("At least one report must be selected.");
        }

        if (string.IsNullOrWhiteSpace(dto.PrintableText))
        {
            return BadRequest("PrintableText is required.");
        }

        try
        {
            var payloadJson = JsonSerializer.Serialize(new
            {
                ReceiptType = "ReportsSummaryTicket",
                GeneratedAt = timeService.EgyptNow(),
                TimeFilterKey = dto.TimeFilterKey,
                TimeFilterLabel = dto.TimeFilterLabel,
                SelectedReportsCount = dto.SelectedReportsCount,
                PrintableText = dto.PrintableText
            });

            var queuedRequest = await printingQueueRepo.EnqueuePrintingRequest(new EnqueuePrintingRequestDto
            {
                RequestedById = requestedById,
                PayloadJson = payloadJson,
                Copies = 1,
                MaxTries = 3
            });

            return Ok(new
            {
                Message = "Report printing request queued successfully.",
                PrintingQueueId = queuedRequest.Id,
                queuedRequest.Status
            });
        }
        catch (InvalidOperationException)
        {
            return BadRequest("The report could not be queued because the printer configuration is invalid.");
        }
        catch (Exception ex)
        {
            return StatusCode(500, "An error occurred while queueing report print request.");
        }
    }

}
