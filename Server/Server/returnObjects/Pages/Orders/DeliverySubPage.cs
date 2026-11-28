using Server.Models;

namespace Server.returnObjects.Pages.Orders
{
    public class TodaysDeliveryOrders
    {
        public int OrderId { get; set; }
        public string OrderNumber { get; set; }
        public string OrderType { get; set; }
        public string OrderStatus { get; set; }
        public int CustomerId { get; set; }
        public string CustomerName { get; set; }
        public string CustomerPhone { get; set; }
        public string DeliveryAddress { get; set; }
        public int? LocationId { get; set; }
        public bool? LocationIsMain { get; set; }
        public DateTime createdAt { get; set; }
        public DateTime? LeavedWithDriverAt { get; set; }
        public DateTime? ArrivedAt { get; set; }
        public List<GetOrderItemDto> OrderItems { get; set; }
        // With delivery fees
        public decimal DeliveryFee { get; set; }
        public decimal TotalAmount { get; set; }
        // if an order has a driver assigned, show driver's name
        public int ?DriverId { get; set; }
        public string ?DriverName { get; set; }  
        public string? OrderNotes { get; set; }
        public int DeliveryZoneId { get; set; }
        public string? DeliveryZoneName { get; set; }
    }




    public class AssignDriverListAll
    {


        public int Id { get; set; }
        public string DriverName { get; set; }
        public string Phone { get; set; }
        public string DriverStatusName { get; set; }
        public List<GetOrderForAssignDriver>? AssignedOrders { get; set; }

        public class GetOrderForAssignDriver
        {
            public int Id { get; set; }
            public string OrderNumber { get; set; }
            public string Location { get; set; }
            public string OrderStatus { get; set; }
        }
    }


    public class GetAllDriversTracked
    {
        public int Id { get; set; }
        public string DriverName { get; set; }
        public string Phone { get; set; }
        public string DriverStatusName { get; set; }
        
        public List<GetOrderInfoForTrackingDriver> ?AssignedOrders { get; set; }

        public class GetOrderInfoForTrackingDriver
        {
            public int Id { get; set; }
            public string OrderNumber { get; set; }
            public string OrderStatusName { get; set; } 
            public string CustomerName { get; set; }
            public string CustomerPhone { get; set; }
            public string DeliveryAddress { get; set; }
            public int? LocationId { get; set; }
            public int DeliveryZoneId { get; set; }
            public string? DeliveryZoneName { get; set; }
            public List<GetOrderItemDto> OrderItems { get; set; }
            public DateTime CreatedAt { get; set; }
            public DateTime? LeavedWithDriverAt { get; set; }
            public DateTime? ArrivedAt { get; set; }
            public decimal TotalAmount { get; set; }
        }
        
    }


}
