import api from './api'

// Dashboard API endpoints
export const dashboardAPI = {
  // Get dashboard header cards data
  getDashboardHeaderCards: async () => {
    const response = await api.get('/Orders/DashboardHeaderCards')
    return response.data
  },

  // Get last orders
  getLastOrders: async () => {
    const response = await api.get('/Orders/LastOrders')
    return response.data
  },

  // Get orders without driver
  getOrdersWithoutDriver: async () => {
    const response = await api.get('/Orders/OrdersWithoutDriver')
    return response.data
  }
}

export default dashboardAPI
