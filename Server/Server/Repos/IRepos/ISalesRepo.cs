using Server.returnObjects.Pages.Dashboard;
using Server.returnObjects.Pages.Reports;

namespace Server.Repos.IRepos
{
    public interface ISalesRepo
    {
        Task<TotalSales> GetTodaySalesAndPercentage();

        // ############### Reports Page
        // Finance and Sales Sub-page ----------------------------
        // Header Cards
        Task<HeaderCardsFinanceAndSales> GetHeaderCardsForFinanceByDate(int num);



        // -- Product Analysis sub-page ----------------------------
        Task<List<ProductsAnalysisTop10>> GetTop10BestSellingProductsByDate(int num);
        


        
        // -- Performance and operations sub-page -----------------------------

    }
}