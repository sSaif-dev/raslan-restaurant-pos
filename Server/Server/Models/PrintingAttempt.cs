namespace Server.Models
{
    public class PrintingAttempt
    {
        public int Id { get; set; }

        public int PrintingQueueId { get; set; }
        public PrintingQueue PrintingQueue { get; set; } = null!;

        public int TryNumber { get; set; }
        public bool IsSuccess { get; set; }
        public string? ErrorMessage { get; set; }
        public DateTime CreatedAt { get; set; }
    }
}
