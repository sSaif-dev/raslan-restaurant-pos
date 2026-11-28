namespace Server.returnObjects.Pages.Reports
{
    public class HeaderCardsFinanceAndSales
    {
        public decimal TotalSales { get; set; }
        public int NumberOfOrders { get; set; }
        public double AverageOrderValue { get; set; }
    }


    public class OrdersGraphReport
    {
        public string Day { get; set; }
        public int NumberOfOrders { get; set; }
        public decimal TotalSales { get; set; }
    }
}