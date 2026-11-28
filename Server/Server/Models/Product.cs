namespace Server.Models
{
    public class Product
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public decimal BasePrice { get; set; }
        public string ?Description { get; set; }
        public int CategoryId { get; set; }
        public Category Category { get; set; }
        
        public string AvailabilityStatus { get; set; }
        public List<OrderItem> OrderItems { get; set; } = new List<OrderItem>();
        

    }
}
