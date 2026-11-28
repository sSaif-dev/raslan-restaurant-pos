
using Server.DTos;

namespace Server.Models
{
    public class GetOrderItemDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public int quantity { get; set; }
        public decimal Price { get; set; }
        public string? notes { get; set; }
        public List<GetAddOnDto>? addOns { get; set; }

    }
}