import api from './api'

// Drivers API endpoints
export const driversAPI = {
  // Get driver shifts with unsettled orders
  getDriverShiftsWithUnsettledOrders: async (driverId) => {
    const response = await api.get(`/Driver/DriverManagement/DriverShiftsWithUnsettledOrders/${driverId}`)
    return response.data
  },

  // Create new driver
  createDriver: async (driverData) => {
    const response = await api.post('/Driver/DriverManagement/AddDriver', driverData)
    return response.data
  },

  // Update driver
  updateDriver: async (id, driverData) => {
    const response = await api.put(`/Driver/DriverManagement/UpdateDriver/${id}`, driverData)
    return response.data
  },

  // Change driver status (toggle)
  changeDriverStatus: async (driverId) => {
    const response = await api.patch(`/Driver/DriverManagement/ChangeDriverStatus/${driverId}`)
    return response.data
  },

  // Get all drivers from DriverManagement endpoint
  getAllDriversList: async () => {
    const response = await api.get('/Driver/DriverManagement/GetAllDriversList')
    return response.data
  },

  // Get driver details by ID
  getDriverDetails: async (driverId) => {
    const response = await api.get(`/Driver/DriverManagement/${driverId}`)
    return response.data
  },

  // Get unsettled money summary
  getUnsettledMoney: async () => {
    const response = await api.get('/Driver/DriverManagement/UnsettledMoney')
    return response.data
  },

  // Get drivers with unsettled money
  getDriversWithUnsettledMoney: async () => {
    const response = await api.get('/Driver/DriverManagement/DriversWithUnsettledMoney')
    return response.data
  },

  // Settle driver orders
  settleDriver: async (driverId, orderIds) => {
    const response = await api.post('/Driver/DriverManagement/SettleDriver', {
      driverId,
      orderIds
    })
    return response.data
  }
}

// Delivery Zones API endpoints
export const deliveryZonesAPI = {
  // Get all delivery zones
  getAllDeliveryZones: async () => {
    const response = await api.get('/DeliveryZones/GetAllDeliveryZones')
    return response.data
  },

  // Create new delivery zone
  createDeliveryZone: async (zoneData) => {
    const response = await api.post('/DeliveryZones/AddDeliveryZone', zoneData)
    return response.data
  },

  // Update delivery zone
  updateDeliveryZone: async (id, zoneData) => {
    const response = await api.put(`/DeliveryZones/UpdateDeliveryZone/${id}`, zoneData)
    return response.data
  }
}

export default driversAPI
