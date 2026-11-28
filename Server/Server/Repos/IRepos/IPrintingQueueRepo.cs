using Server.DTos;
using Server.Models;

namespace Server.Repos.IRepos;

public interface IPrintingQueueRepo : IGenericRepo<PrintingQueue>
{
    Task<PrintingQueue> EnqueuePrintingRequest(EnqueuePrintingRequestDto dto);
    Task<PrintingQueue?> FetchNextPrintingOrder(string? workerId);
    Task<bool> MarkPrintingRequestAsPrinted(int printingQueueId, string? workerId = null);
    Task<bool> MarkPrintingRequestAsFailed(int printingQueueId, string? errorMessage, string? workerId = null);
}
