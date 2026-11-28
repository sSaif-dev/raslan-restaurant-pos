using System.ComponentModel.DataAnnotations;

namespace Server.DTos;

public class StaffSettlementGroupDto
{
    public int ShiftId { get; set; }
    public int ShiftNumber { get; set; }
    public int UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public int OrderTypeId { get; set; }
    public string OrderTypeName { get; set; } = string.Empty;
    public int OrderCount { get; set; }
    public decimal TotalAmount { get; set; }
    public DateTime FirstOrderAt { get; set; }
    public DateTime LastOrderAt { get; set; }
}

public class SettleStaffOrdersDto
{
    [Range(1, int.MaxValue)]
    public int ShiftId { get; set; }

    [Range(1, int.MaxValue)]
    public int UserId { get; set; }

    [Range(2, 3)]
    public int OrderTypeId { get; set; }

    [Range(1, int.MaxValue)]
    public int ExpectedOrderCount { get; set; }

    [Range(typeof(decimal), "0", "79228162514264337593543950335")]
    public decimal ExpectedTotalAmount { get; set; }

    public bool PrintReceipt { get; set; } = true;
}
