namespace Server.Models
{
    public class Location
    {
        public int Id { get; set; }
        public string? FullAddress { get; set; }
        
        public string ?Title { get; set; } // Home, Work, etc
        public string ?Street { get; set; }
        public string ?City { get; set; }

        public string ?Home { get; set; }
        public int ?ApartmentNumber { get; set; }
        public int? Floor { get; set; }
        public string? Notes { get; set; }
        public bool isMain {get;set;}

        public int CustomerId { get; set; }
        public Customer? Customer { get; set; }
        public int DeliveryZoneId { get; set; }
        public DeliveryZone? DeliveryZone { get; set; }

    }
}
