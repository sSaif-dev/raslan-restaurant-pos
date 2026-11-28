
using Server.Models;
namespace Server.returnObjects.Pages.DriversManagement;
public class TotalUnsettledMoneySection
{
    public decimal TotalUnsettledMoney { get; set; }
    public int NumberOfDriversWithUnsettledMoney { get; set; }

}

public class DriversWithUnsettledMoney
{
    public int DriverId { get; set; }
    public string DriverName { get; set; }
    public decimal UnsettledMoney { get; set; }
    public int NumberOfUnsettledOrders { get; set; }
}


public class UnSettledOrders
{
    public int OrderId { get; set; }
    public string OrderNumber { get; set; }
    public DateTime CreatedAt { get; set; }
    public decimal TotalAmount { get; set; }
    public string CustomerName { get; set; }
    
}


public class DriversShiftsWithUnsettledOrders
{
    public int ShiftId { get; set; }
    public int ShiftNumber { get; set; }
    public DateTime ShiftStart { get; set; }
    public DateTime? ShiftEnd { get; set; }
    public List<UnSettledOrders> UnsettledOrders { get; set; }
}
