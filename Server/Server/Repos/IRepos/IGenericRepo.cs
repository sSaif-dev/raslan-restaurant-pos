namespace Server.Repos.IRepos
{
    public interface IGenericRepo<T> where T : class
    {
        Task<T> GetByIdMethod(int id);
        Task<IEnumerable<T>> GetAllMethod();
        Task SaveChangesMethod();
        Task AddEntityMethod(T entity);
        void UpdateEntityMethod(T entity);
        void RemoveEntityMethod(T entity);

    }
}
