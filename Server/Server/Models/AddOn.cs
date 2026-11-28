namespace Server.Models;
public class AddOn
{
    public int Id { get; set; }
    public string Name { get; set; }
    public decimal Price { get; set; }
    public bool IsActive { get; set; }

    public List<OrderItemAddOn> ?OrderItemAddOns { get; set; }


}

