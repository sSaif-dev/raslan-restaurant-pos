import api from './api'

// Orders API endpoints
export const ordersAPI = {
  searchOrders: async ({ search, orderType = 'all', status = 'all', skip = 0, take = 12, signal }) => {
    const response = await api.get('/Orders/SearchOrders', {
      params: { search, orderType, status, skip, take },
      signal
    })
    return response.data
  },

  // Get delivery orders for specific date
  getDeliveryOrdersPaginatedSpecificDate: async (specificDay, skip = 0, take = 10) => {
    const response = await api.get('/Orders/GetDeliveryOrdersPaginatedSpecificDate', {
      params: { specificDay, skip, take }
    })
    return response.data
  },

  // Get non-delivery orders for specific date
  getNotDeliveryOrdersPaginatedSpecificDate: async (orderTypeId, specificDay, skip = 0, take = 10) => {
    const response = await api.get(`/Orders/GetNotDeliveryOrdersPaginatedSpecificDate?orderTypeId=${orderTypeId}&specificDay=${specificDay}&skip=${skip}&take=${take}`)
    return response.data
  },

  // Get delivery orders for date range
  getDeliveryOrdersPaginatedDateRange: async (startDate, endDate, skip = 0, take = 10) => {
    const response = await api.get('/Orders/GetDeliveryOrdersPaginatedDateRange', {
      params: { startDate, endDate, skip, take }
    })
    return response.data
  },

  // Get non-delivery orders for date range
  getNotDeliveryOrdersPaginatedDateRange: async (orderTypeId, startDate, endDate, skip = 0, take = 10) => {
    const response = await api.get(`/Orders/GetNotDeliveryOrdersPaginatedDateRange?orderTypeId=${orderTypeId}&startDate=${startDate}&endDate=${endDate}&skip=${skip}&take=${take}`)
    return response.data
  },

  // Get shift delivery orders paginated
  getShiftDeliveryOrdersPaginated: async (shiftScope = 0, skip = 0, take = 10) => {
    const response = await api.get(`/Orders/ShiftDeliveryOrdersPaginated?shiftScope=${shiftScope}&skip=${skip}&take=${take}`)
    return response.data
  },

  // Get shift non-delivery orders paginated
  getShiftNotDeliveryOrdersPaginated: async (shiftScope = 0, orderTypeId = 1, skip = 0, take = 10) => {
    const response = await api.get(`/Orders/ShiftNotDeliveryOrdersPaginated?shiftScope=${shiftScope}&orderTypeId=${orderTypeId}&skip=${skip}&take=${take}`)
    return response.data
  },

  // Create new order
  createOrder: async (orderType, orderData) => {
    const response = await api.post(`/Orders/AddOrder?orderType=${orderType}`, orderData)
    return response.data
  },

  // Assign driver to order
  assignDriver: async (orderId, driverId) => {
    const response = await api.post('/Orders/AssignDriver', {
      orderId: orderId,
      driverId: driverId
    })
    return response.data
  },

  // Edit order
  editOrder: async (orderId, orderData) => {
    const response = await api.put(`/Orders/EditOrder?orderId=${orderId}`, orderData)
    return response.data
  },

  // Mark order out for delivery
  markOrderOutForDelivery: async (orderIds, driverId) => {
    const orderIdArray = Array.isArray(orderIds) ? orderIds : [orderIds]
    const response = await api.post('/Orders/MarkOrderOutForDelivery', {
      orderId: orderIdArray,
      driverId: driverId
    })
    return response.data
  },

  // Mark order as delivered
  markOrderDelivered: async (orderIds, driverId) => {
    const orderIdArray = Array.isArray(orderIds) ? orderIds : [orderIds]
    const response = await api.post('/Orders/MarkOrderDelivered', {
      orderId: orderIdArray,
      driverId: driverId
    })
    return response.data
  },

  // Cancel order
  cancelOrder: async (orderId, reason) => {
    const response = await api.post('/Orders/CancelOrder', {
      orderId,
      reason
    })
    return response.data
  },

  // Get all drivers with tracking data
  getAllDriversTracked: async () => {
    const response = await api.get('/Orders/TrackingDrivers/AllDriversTracked')
    return response.data
  },

}

export default ordersAPI
