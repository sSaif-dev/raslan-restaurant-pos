import api from './api'

// Auth API endpoints
export const authAPI = {
  // Login endpoint
  login: async (credentials) => {
    try {
      const response = await api.post('/Auth/Login', credentials)
      return response.data
    } catch (error) {
      console.error('Login error:', error)
      throw error
    }
  },

  // Logout endpoint
  logout: async () => {
    localStorage.removeItem('jwt_token')
    localStorage.removeItem('user_role')
    localStorage.removeItem('special_mark')
    localStorage.removeItem('user_id')
    document.cookie = 'jwt_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Strict;'
  },

  getCurrentUser: async () => {
    const response = await api.get('/Auth/me')
    return response.data
  },

  // Create user endpoint
  createUser: async (userData) => {
    const response = await api.post('/Auth/create-user', userData)
    return response.data
  },

  getUsers: async () => {
    const response = await api.get('/Auth/users')
    return response.data
  },

  getRoles: async () => {
    const response = await api.get('/Auth/roles')
    return response.data
  },

  updateUser: async (id, userData) => {
    const response = await api.put(`/Auth/users/${id}`, userData)
    return response.data
  },

  changeUserStatus: async (id, isActive) => {
    const response = await api.patch(`/Auth/users/${id}/status`, { isActive })
    return response.data
  },

  deleteUser: async (id) => {
    const response = await api.delete(`/Auth/users/${id}`)
    return response.data
  },
}

export default authAPI
