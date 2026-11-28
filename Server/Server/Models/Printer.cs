namespace Server.Models
{
    public class Printer
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Ip { get; set; } = string.Empty;
        public int Port { get; set; }
        public bool IsActive { get; set; }
        public string? Notes { get; set; }

        public List<PrintingQueue> PrintingQueues { get; set; } = new();
        public List<User> Users { get; set; } = new();
    }
}
