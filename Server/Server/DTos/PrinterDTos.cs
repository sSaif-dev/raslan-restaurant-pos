namespace Server.DTos;

public class AddPrinterDto
{
    public string Name { get; set; } = string.Empty;
    public string Ip { get; set; } = string.Empty;
    public int Port { get; set; } = 9100;
    public bool IsActive { get; set; } = true;
    public string? Notes { get; set; }
}

public class UpdatePrinterDto
{
    public string Name { get; set; } = string.Empty;
    public string Ip { get; set; } = string.Empty;
    public int Port { get; set; } = 9100;
    public bool IsActive { get; set; } = true;
    public string? Notes { get; set; }
}

public class AssignUsersToPrinterDto
{
    public int PrinterId { get; set; }
    public List<int> UserIds { get; set; } = new();
}

public class SetPrinterStatusDto
{
    public bool IsActive { get; set; }
}

public class PrinterListItemDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Ip { get; set; } = string.Empty;
    public int Port { get; set; }
    public bool IsActive { get; set; }
    public string? Notes { get; set; }
    public List<PrinterLinkedUserDto> LinkedUsers { get; set; } = new();
}

public class PrinterLinkedUserDto
{
    public int Id { get; set; }
    public string Username { get; set; } = string.Empty;
    public string? RoleName { get; set; }
    public bool IsActive { get; set; }
}
