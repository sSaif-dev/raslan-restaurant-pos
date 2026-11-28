namespace Server.DTos;

public class AddDriverDto
{
    public string Name { get; set; }
    public string PhoneNumber { get; set; }

}

public class UpdateDriverDto
{
    public string Name { get; set; }
    public string PhoneNumber { get; set; }
    
}

public class AssignDriverToOrderDto
{
    public int OrderId { get; set; }
    public int DriverId { get; set; }
}