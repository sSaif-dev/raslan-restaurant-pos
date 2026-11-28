using Server.DTos;

namespace Server.Repos.IRepos;

public interface ICallerIdRepo
{
    Task<CallerIdCustomerInfoDto?> FindCustomerByPhone(string phoneNumber);
}
