namespace Server.Models
{
    public class Settlement
    {
        public int Id { get; set; }

        public int DriverId { get; set; }
        public Driver Driver { get; set; }

        public int AdminId { get; set; }
        public User Admin { get; set; }

        public decimal TotalOrdersAmount { get; set; }
        public decimal CommissionAmount { get; set; }
        public decimal NetAmountReceived { get; set; }


        public DateTime SettledAt { get; set; }
        public List<Order> Orders { get; set; } = new List<Order>();
    }
}
