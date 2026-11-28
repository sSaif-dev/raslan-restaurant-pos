
namespace Server.Models;
public class Shift
{
    public int Id { get; set; }
    public int ShiftNumber { get; set; }

    public DateTime OpenedAt { get; set; }
    public DateTime? ClosedAt { get; set; }

    public int OpenedByUserId { get; set; }
    public User OpenedByUser { get; set; }

    public int? ClosedByUserId { get; set; }
    public User? ClosedByUser { get; set; }

    public decimal? OpeningCash { get; set; }      
    public decimal? ClosingCash { get; set; }     

    public bool IsOpen { get; set; }                
    public string? Notes { get; set; }

    public List<Order> Orders { get; set; } = new();
}
