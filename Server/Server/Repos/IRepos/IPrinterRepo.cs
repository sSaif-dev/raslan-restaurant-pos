using Server.DTos;
using Server.Models;

namespace Server.Repos.IRepos;

public interface IPrinterRepo : IGenericRepo<Printer>
{
    Task<bool> PrinterExistsByIpPort(string ip, int port, int? excludePrinterId = null);
    Task<Printer?> GetPrinterById(int id);
    Task<List<PrinterListItemDto>> GetAllPrinters();
    Task<bool> PrinterExists(int printerId);
    Task<bool> IsPrinterActive(int printerId);
    Task<List<int>> GetMissingUserIds(List<int> userIds);
    Task AssignUsersToPrinter(int printerId, List<int> userIds);
    Task<bool> UnassignUserPrinter(int userId);
}
