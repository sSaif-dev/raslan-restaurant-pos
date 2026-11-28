namespace Server.Models;

public class OrderItemAddOn
{
    public int Id { get; set; }
    public int OrderItemId { get; set; }
    public OrderItem OrderItem { get; set; }
    public int AddOnId { get; set; }
    public AddOn AddOn { get; set; }
    public int Quantity { get; set; } = 1;
    public decimal UnitPrice { get; set; }

}   