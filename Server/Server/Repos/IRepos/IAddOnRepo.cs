using Server.Models;

namespace Server.Repos.IRepos
{
    public interface IAddOnRepo : IGenericRepo<AddOn>
    {
        // Used in AddOnController.GetAllAddOns
        Task<List<AddOn>> GetAllAddOns();

        // Used in AddOnController.AddAddOn
        Task AddAddOn(AddOn addOn);

        // Used in AddOnController.EditAddOn, AddOnController.ActivateAddOn, AddOnController.DeactivateAddOn
        Task<AddOn?> GetAddOnById(int id);
    }
}
