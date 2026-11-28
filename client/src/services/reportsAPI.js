import api from "./api"

const reportsAPI = {
  // Get sales and finance header cards
  getSalesAndFinanceHeaderCards: async (days) => {
    const response = await api.get(`/Reports/GetSalesAndFinanceHeaderCards/${days}`)
    return response.data
  },

  // Get drivers performance report
  getDriversPerformanceReport: async (days) => {
    const response = await api.get(`/Reports/GetDriversPerformanceReport/${days}`)
    return response.data
  },

  // Get orders graph report
  getOrdersGraphReport: async (days) => {
    const response = await api.get(`/Reports/GetOrdersGraphReport/${days}`)
    return response.data
  },

  // Get products analysis reports
  getProductsAnalysisReports: async (days) => {
    const response = await api.get(`/Reports/ProductsAnalysisReports/${days}`)
    return response.data
  },

  // Get orders type distribution
  getOrdersTypeDistribution: async (days) => {
    const response = await api.get(`/Reports/GetOrdersTypeDistribution/${days}`)
    return response.data
  },

  // Get peak times report
  getPeakTimesReport: async (days) => {
    const response = await api.get(`/Reports/GetPeakTimesReport/${days}`)
    return response.data
  },

  // Enqueue report print through server-side printing pipeline
  enqueueReportPrint: async (payload) => {
    const response = await api.post('/Reports/EnqueueReportPrint', payload)
    return response.data
  }
}

export default reportsAPI
