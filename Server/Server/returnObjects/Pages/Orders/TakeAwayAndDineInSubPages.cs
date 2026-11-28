using Server.Models;

namespace Server.returnObjects.Pages.Orders
{
    public class ListTodayOrders
    {
        public int OrderId { get; set; }
        public string OrderNumber { get; set; }
        public string OrderTypeName { get; set; }
        public int OrderStatusId {get;set;}
        public string OrderStatusName {get;set;}
        public DateTime createdAt { get; set; }
        public List<GetOrderItemDto> OrderItems { get; set; }
        public string? OrderNotes { get; set; }
        // Without delivery fees
        public decimal TotalAmount { get; set; }
    }
}
