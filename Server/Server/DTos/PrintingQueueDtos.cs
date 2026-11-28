using Server.Models;

namespace Server.DTos;

public class EnqueuePrintingRequestDto
{
    public int? OrderId { get; set; }
    public int RequestedById { get; set; }
    public string PayloadJson { get; set; } = string.Empty;
    public int Copies { get; set; } = 1;
    public int MaxTries { get; set; } = 3;
    public DateTime? RequestedAt { get; set; }
}

public class MarkPrintingRequestAsPrintedDto
{
    public int PrintingQueueId { get; set; }
    public string WorkerId { get; set; } = string.Empty;
}

public class MarkPrintingRequestAsFailedDto
{
    public int PrintingQueueId { get; set; }
    public string WorkerId { get; set; } = string.Empty;
    public string? ErrorMessage { get; set; }
}

public class PrintingQueueDispatchDto
{
    public int PrintingQueueId { get; set; }
    public int? OrderId { get; set; }
    public int RequestedById { get; set; }
    public string PayloadJson { get; set; } = string.Empty;
    public int Copies { get; set; }
    public int Tries { get; set; }
    public int MaxTries { get; set; }
    public DateTime RequestedAt { get; set; }
    public int? PrinterId { get; set; }
    public string? PrinterName { get; set; }
    public string? PrinterIp { get; set; }
    public int? PrinterPort { get; set; }
    public PrintingQueueStatusEnum Status { get; set; }
}
