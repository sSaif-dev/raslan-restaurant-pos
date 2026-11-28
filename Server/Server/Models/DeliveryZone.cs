
namespace Server.Models
{
    public class DeliveryZone
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public decimal DeliveryCost { get; set; }
        public bool IsActive { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
        public List<Location> Locations { get; set; } = new List<Location>();
    }
}