namespace Server.Models
{
    public class User
    {
        public int Id { get; set; }
        public string Username { get; set; }
        public string PasswordHash { get; set; }
        public bool IsActive { get; set; }
        public int RoleId { get; set; }
        public string ?SpecialMark { get; set; }

        public int? PrinterId { get; set; }
        public Printer? Printer { get; set; }

        public Role Role { get; set; }
        public List<Order> Orders { get; set; } = new List<Order>();
        public List<PrintingQueue> PrintingQueues { get; set; } = new List<PrintingQueue>();
    }
}
