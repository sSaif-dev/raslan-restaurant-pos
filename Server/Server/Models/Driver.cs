namespace Server.Models
{
    public class Driver
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Phone { get; set; }
        public string ?SpecialMark { get; set; }
        public List<Settlement> Settlements { get; set; } = new List<Settlement>();
        public List<Order> Orders { get; set; } = new List<Order>();
        public bool IsActive { get; set; }
        public int DriverStatusId { get; set; }
        public DriverStatus DriverStatus { get; set; }
    }
}
