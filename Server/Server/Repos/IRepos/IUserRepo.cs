using Server.Models;
using Server.returnObjects.Pages.Dashboard;

namespace Server.Repos.IRepos
{
    public interface IUserRepo : IGenericRepo<User>
    {
        // Glopal Functions
        Task<bool> IsValidUser(int userId);
    }
}