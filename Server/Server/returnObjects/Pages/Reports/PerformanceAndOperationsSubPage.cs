namespace Server.returnObjects.Pages.Reports
{
    public class OrderTypeDistribution
    {  
        public int OrderTypeId { get; set; }
        public string OrderTypeName { get; set; }
        public int NumberOfOrders { get; set; }
    }

    public class PeakTimesReport
    {
        public string Hour { get; set; }
        // Performatized Approved By Visiliki: return integer average orders per hour
        public int NumberOfOrders { get; set; }
    }

    public class DriverPerformanceReport
    {
        public int DriverId { get; set; }
        public string DriverName { get; set; }
        public int TotalDeliveries { get; set; }
        public double AverageDeliveryTimeMinutes { get; set; }
    }



    
}
