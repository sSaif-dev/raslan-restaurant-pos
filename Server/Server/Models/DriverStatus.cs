
namespace Server.Models;
public class DriverStatus
{
    public int Id { get; set; }
    public string Name { get; set; }
    public List<Driver> Drivers { get; set; } = new List<Driver>();
}