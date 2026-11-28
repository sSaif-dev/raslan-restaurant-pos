namespace Server.DTos;

public class EnqueueReportPrintDto
{
    public int RequestedById { get; set; }
    public string TimeFilterKey { get; set; } = string.Empty;
    public string TimeFilterLabel { get; set; } = string.Empty;
    public int SelectedReportsCount { get; set; }
    public string PrintableText { get; set; } = string.Empty;
}

