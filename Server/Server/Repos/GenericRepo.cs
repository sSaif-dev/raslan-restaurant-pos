using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Repos.IRepos;

namespace Server.Repos
{
    public class GenericRepo<T> : IGenericRepo<T> where T : class
    {
        protected readonly AppDbContext db;
        public GenericRepo(AppDbContext _db)
        {
            db = _db;
        }

        public async Task AddEntityMethod(T entity)
        {
            await db.Set<T>().AddAsync(entity);

        }

        public async Task<IEnumerable<T>> GetAllMethod()
        {
            return await db.Set<T>().ToListAsync();
        }

        public async Task<T> GetByIdMethod(int id)
        {
            return await db.Set<T>().FindAsync(id);
        }

        public void UpdateEntityMethod(T entity)
        {
             db.Set<T>().Update(entity);
        }

        public void RemoveEntityMethod(T entity)
        {
            db.Set<T>().Remove(entity);
        }

        public async Task SaveChangesMethod()
        {
            await db.SaveChangesAsync();
        }
    }
}
