namespace Server.returnObjects.Pages.Dashboard
{
    public class LastOrders
    {
        public int Id { get; set; }
        public string OrderNumber { get; set; }
        public string CustomerName { get; set; }
        public decimal TotalAmount { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? ArrivedAt { get; set; }
        public int OrderStatusId { get; set; }
        public string OrderStatusName { get; set; }
       
    }
}
