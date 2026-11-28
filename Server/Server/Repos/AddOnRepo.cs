using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Models;
using Server.Repos.IRepos;

namespace Server.Repos
{
    public class AddOnRepo : GenericRepo<AddOn>, IAddOnRepo
    {
        public AddOnRepo(AppDbContext db) : base(db)
        {
        }

        public async Task<List<AddOn>> GetAllAddOns()
        {
            return await db.AddOns
                .AsNoTracking()
                .ToListAsync();
        }

        public async Task AddAddOn(AddOn addOn)
        {
            await db.AddOns.AddAsync(addOn);
        }

        public async Task<AddOn?> GetAddOnById(int id)
        {
            return await db.AddOns.FindAsync(id);
        }
    }
}
