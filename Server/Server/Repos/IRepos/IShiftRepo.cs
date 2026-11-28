using Server.DTos;
using Server.Models;

namespace Server.Repos.IRepos
{
    public interface IShiftRepo : IGenericRepo<Shift>
    {
        Task<GetInitialShiftInfoDto?> IsShiftOpen();
        Task<int> GetShiftIdBasedOnShiftScope(int shiftScope);
        Task<int> GetNextShiftNumber();
        Task<GetShiftLogResultDto> GetShiftLogPaginated(GetShiftLogQueryDto query);
        Task<ShiftLogDetailsDto?> GetShiftLogDetails(int shiftId, bool includeOrderItems);
        Task<DeleteShiftHistoryResultDto> DeleteClosedShiftHistory(int? shiftId = null);
    }
}
