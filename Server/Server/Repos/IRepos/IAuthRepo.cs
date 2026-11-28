using Server.returnObjects;
namespace Server.Repos.IRepos
{
    public interface IAuthRepo
    {
        public Task<LoginAuth> Login(string username, string password);
        public Task<RegisterAuth> RegisterUser(string username, string password, string roleName, string? specialMark);
    }
}
