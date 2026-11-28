import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5002/api'
// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // Increased to 30 seconds
  withCredentials: true, // Important for HTTP-Only cookies
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  }
})

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // Add Authorization header from localStorage
    const token = localStorage.getItem('jwt_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    
    return config
  },
  (error) => {
    console.error('Request error:', error)
    return Promise.reject(error)
  }
)

// Response interceptor
api.interceptors.response.use(
  (response) => {
    return response
  },
  async (error) => {
    const originalRequest = error.config

    // Handle 401 Unauthorized
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true
      
      // Clear auth data and redirect to login
      localStorage.removeItem('jwt_token')
      localStorage.removeItem('user_role')
      localStorage.removeItem('special_mark')
      localStorage.removeItem('user_id')
      document.cookie = 'jwt_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Strict;'
      
      window.location.href = '/'
      return Promise.reject(error)
    }

    // Handle network errors
    if (!error.response) {
      console.error('Network error:', error)
      // You could show a toast notification here
    }

    return Promise.reject(error)
  }
)

export default api
