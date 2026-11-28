namespace Server.Models
{
    public class OrderItem
    {
        public int Id { get; set; }
        public int OrderId { get; set; }
        public Order Order { get; set; }
        public int ProductId { get; set; }
        public Product Product { get; set; }
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public string? Notes { get; set; }
        public DateTime CreatedAt { get; set; }

        public List<OrderItemAddOn> ?OrderItemAddOns { get; set; }
    }
}
