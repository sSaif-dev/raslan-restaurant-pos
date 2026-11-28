namespace Server.Models
{
    public class PrintingQueue
    {
        public int Id { get; set; }

        public int? OrderId { get; set; }
        public Order? Order { get; set; }

        public int RequestedById { get; set; }
        public User RequestedBy { get; set; } = null!;

        public string PayloadJson { get; set; } = string.Empty;
        public int Copies { get; set; }
        public int Tries { get; set; }
        public int MaxTries { get; set; }
        public DateTime RequestedAt { get; set; }
        public DateTime NextRetryAt { get; set; }

        public int? PrinterId { get; set; }
        public Printer? Printer { get; set; }

        public PrintingQueueStatusEnum Status { get; set; }
        public string? ErrorMessage { get; set; }

        public DateTime? ClaimedAt { get; set; }
        public DateTime? ClaimExpiresAt { get; set; }
        public string? ClaimedBy { get; set; }

        public List<PrintingAttempt> PrintingAttempts { get; set; } = new();
    }
}
