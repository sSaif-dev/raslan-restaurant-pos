namespace Server.Models
{
    public class Order
    {
        public int Id { get; set; }
        public string OrderNumber { get; set; }


        public string ?Notes { get; set; }

        public decimal SubTotal { get; set; }
        public decimal DeliveryFee { get; set; }
        public decimal TotalAmount { get; set; }


        public DateTime CreatedAt { get; set; }
        public DateTime ?LeavedWithDriverAt { get; set; }
        public DateTime ?ArrivedAt { get; set; }
        

        public int ?CustomerId { get; set; }
        public Customer? Customer { get; set; }

        public int? LocationId { get; set; }
        public Location? Location { get; set; }


        public int UserId { get; set; }
        public User User { get; set; }


        public int ?DriverId { get; set; }
        public Driver ?Driver { get; set; }


        // Delivery, Pickup, Dine-in
        public int OrderTypeId { get; set; } 
        public OrderType OrderType { get; set; }


        // Pending, In-Progress, Delivered, Cancelled
        public int OrderStatusId { get; set; }
        public OrderStatus OrderStatus { get; set; }


        public int ?SettlementId { get; set; }
        public Settlement ?Settlement { get; set; }


        // Performatized Approved By Visiliki: keep full action-history (create/edit/cancel) per order.
        public List<OrderActionLog> OrderActionLogs { get; set; } = new();

        public List<OrderItem> OrderItems { get; set; } = new List<OrderItem>();


        public int ShiftId { get; set; }
        public Shift Shift { get; set; }

        public List<PrintingQueue> PrintingQueues { get; set; } = new List<PrintingQueue>();
    }
}
