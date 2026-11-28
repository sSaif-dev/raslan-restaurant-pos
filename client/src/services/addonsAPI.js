import api from './api'

// Addons API endpoints
export const addonsAPI = {
  // Get all addons
  getAllAddons: async () => {
    const response = await api.get('/AddOn/get-all-AddOns')
    return response.data
  },

  // Create new addon
  createAddon: async (addonData) => {
    const response = await api.post('/AddOn/add-AddOn', addonData)
    return response.data
  },

  // Edit addon (new endpoint)
  editAddon: async (addonData) => {
    const response = await api.put('/AddOn/Edit-AddOn', addonData)
    return response.data
  },

  // Deactivate addon (PUT)
  deactivateAddon: async (id) => {
    const response = await api.put(`/AddOn/Deactivate-AddOn/${id}`)
    return response.data
  },

  // Activate addon (PUT)
  activateAddon: async (id) => {
    const response = await api.put(`/AddOn/Activate-AddOn/${id}`)
    return response.data
  }
}

export default addonsAPI
