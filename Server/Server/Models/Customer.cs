namespace Server.Models
{
    public class Customer
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Phone { get; set; }
        public string ?SecondPhone { get; set; }
        public List<Location> Locations { get; set; } = new List<Location>();
        public List<Order> Orders { get; set; } = new List<Order>();
    }
}
