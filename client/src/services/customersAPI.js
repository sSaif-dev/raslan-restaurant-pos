import api from './api'

// Customers API endpoints
export const customersAPI = {
  getCustomersPage: async ({ search = '', skip = 0, take = 10, signal } = {}) => {
    const response = await api.get('/Customers/GetCustomersPage', {
      params: { search: search.trim() || undefined, skip, take },
      signal
    })
    return response.data
  },

  getCustomerWithLocations: async (customerId) => {
    const response = await api.get(`/Customers/GetCustomerWithLocations/${customerId}`)
    return response.data
  },

  // Get customers with pagination
  getAllCustomersWithIncludePaginated: async (skip = 0, take = 10) => {
    const response = await api.get(`/Customers/GetAllCustomersWithIncludePaginated?skip=${skip}&take=${take}`)
    return response.data
  },

  // Get customer order history
  getCustomerOrderHistory: async (customerId) => {
    const response = await api.get(`/Customers/GetCustomerOrderHistory/${customerId}`)
    return response.data
  },

  // Update customer
  updateCustomer: async (customerId, customerData) => {
    const response = await api.put(`/Customers/UpdateCustomer/${customerId}`, customerData)
    return response.data
  },

  // Add new customer
  addCustomer: async (customerData) => {
    const response = await api.post('/Customers/AddCustomer', customerData)
    return response.data
  },

  // Get all customers count
  getAllCustomersCount: async () => {
    const response = await api.get('/Customers/GetAllCustomersCount')
    return response.data
  },

  exportCustomers: async () => {
    return api.get('/Customers/ExportCustomers', {
      responseType: 'blob'
    })
  },

  // Add temporary location
  addTemporaryLocation: async (locationData) => {
    const response = await api.post('/Customers/AddTemporaryLocation', locationData)
    return response.data
  }
}

export default customersAPI
