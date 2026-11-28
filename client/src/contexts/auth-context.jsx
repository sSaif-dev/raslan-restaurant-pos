// "use client"

import { createContext, useContext, useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { authAPI } from "../services/authAPI"
import { toast } from "react-hot-toast"

const AuthContext = createContext()

const ROLES = {
  cashier: {
    label: "كاشير",
    allowedRoutes: ["/dashboard/new-order", "/dashboard/orders", "/dashboard/customers"],
    canCreateRoles: [],
  },
  takeaway: {
    label: "تيك أواي",
    allowedRoutes: ["/dashboard/new-order", "/dashboard/orders", "/dashboard/customers"],
    canCreateRoles: [],
  },
  callcenter: {
    label: "ديليفيري",
    allowedRoutes: ["/dashboard/new-order", "/dashboard/orders", "/dashboard/customers",],
    canCreateRoles: [],
  },
  admin: {
    label: "مشرف",
    allowedRoutes: [
      "/dashboard",
      "/dashboard/new-order",
      "/dashboard/orders",
      "/dashboard/customers",
      "/dashboard/products",
      "/dashboard/categories",
      "/dashboard/addons",
      "/dashboard/delivery-zones",
      "/dashboard/drivers",
      "/dashboard/staff-settlements",
      "/dashboard/shift-management",
      "/dashboard/reports",
      "/dashboard/reports/print",
      "/dashboard/shift-log",
      "/dashboard/activity-log",
      "/dashboard/users",
    ],
    canCreateRoles: ["cashier", "takeaway", "callcenter", "admin"],
  },
  superadmin: {
    label: "مدير النظام",
    allowedRoutes: [
      "/dashboard",
      "/dashboard/new-order",
      "/dashboard/orders",
      "/dashboard/customers",
      "/dashboard/products",
      "/dashboard/categories",
      "/dashboard/addons",
      "/dashboard/delivery-zones",
      "/dashboard/drivers",
      "/dashboard/staff-settlements",
      "/dashboard/printers",
      "/dashboard/shift-management",
      "/dashboard/reports",
      "/dashboard/reports/print",
      "/dashboard/shift-log",
      "/dashboard/activity-log",
      "/dashboard/users",
    ],
    canCreateRoles: ["cashier", "takeaway", "callcenter", "admin", "superadmin"],
  },
}

const LEGACY_AUTH_KEYS = ["user_role", "special_mark", "user_id"]

const buildAuthenticatedUser = (identity, token) => {
  const role = String(identity?.role || "").toLowerCase()
  if (!identity?.id || !ROLES[role]) return null

  return {
    id: identity.id,
    username: identity.username || null,
    role,
    token,
    specialMark: identity.specialMark || null,
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState({
    id: null,
    role: null,
    specialMark: null,
    token: null,
  })
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    checkAuth()
  }, [])

  // Token storage functions
  const getStoredToken = () => {
    // Try to get from localStorage first (backup)
    return localStorage.getItem('jwt_token')
  }

  const clearLegacyAuthMetadata = () => {
    LEGACY_AUTH_KEYS.forEach((key) => localStorage.removeItem(key))
  }

  const setStoredToken = (token) => {
    localStorage.setItem('jwt_token', token)
    clearLegacyAuthMetadata()
  }

  const clearStoredAuth = () => {
    localStorage.removeItem('jwt_token')
    clearLegacyAuthMetadata()
    document.cookie = 'jwt_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Strict;'
  }

  const checkAuth = async () => {
    try {
      const token = getStoredToken()

      if (!token) {
        clearLegacyAuthMetadata()
        setUser(null)
        return
      }

      clearLegacyAuthMetadata()
      const identity = await authAPI.getCurrentUser()
      const authenticatedUser = buildAuthenticatedUser(identity, token)
      if (!authenticatedUser) {
        throw new Error("The authenticated user response is invalid.")
      }

      setUser(authenticatedUser)
    } catch (error) {
      console.error('Auth check error:', error)
      clearStoredAuth()
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  const login = async (username, password) => {
    try {
      setLoading(true)
      const response = await authAPI.login({ username, password })
      
      if (response.token) {
        setStoredToken(response.token)
        const identity = await authAPI.getCurrentUser()
        const user = buildAuthenticatedUser(identity, response.token)
        if (!user) {
          throw new Error("The authenticated user response is invalid.")
        }
        
        setUser(user)
        
        toast.success('تم تسجيل الدخول بنجاح')
        
        // Navigate based on user role
        const userRole = user.role
        
        switch (userRole) {
          case 'superadmin':
            navigate("/dashboard/shift-management")
            break
          case 'admin':
            navigate("/dashboard/shift-management")
            break
          case 'cashier':
          case 'takeaway':
            navigate("/dashboard/new-order")
            break
          case 'callcenter':
            navigate("/dashboard/new-order")
            break
          default:
            navigate(ROLES[userRole]?.allowedRoutes?.[0] || "/dashboard/new-order")
        }
      } else {
        toast.error('فشل تسجيل الدخول: بيانات المستخدم غير موجودة')
        return false
      }
      
      return true
    } catch (error) {
      console.error('Login error:', error) // Debug log
      clearStoredAuth()
      setUser(null)
      
      let message = 'فشل تسجيل الدخول'
      
      if (error.response?.status === 400) {
        message = 'اسم المستخدم أو كلمة المرور غير صحيح'
      } else if (error.response?.data?.message) {
        message = error.response.data.message
      } else if (error.message) {
        message = error.message
      }
      
      toast.error(message)
      return false
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    try {
      await authAPI.logout()
    } catch (error) {
      console.error('Logout error:', error)
    } finally {
      // Clear all stored auth data
      clearStoredAuth()
      setUser(null)
      navigate("/")
      toast.success('تم تسجيل الخروج بنجاح')
    }
  }

  const hasAccess = (route) => {
    if (!user) return false
    const roleConfig = ROLES[user.role]
    if (!roleConfig) return false
    return roleConfig.allowedRoutes.some((r) => route === r || route.startsWith(r + "/"))
  }

  const getCreatableRoles = () => {
    if (!user) return []
    return ROLES[user.role]?.canCreateRoles || []
  }

  const addUser = async (userData) => {
    // This would be implemented with a real API endpoint
    // For now, keeping the mock implementation
    return true
  }

  const deleteUser = async (userId) => {
    // This would be implemented with a real API endpoint
    // For now, keeping the mock implementation
    return true
  }

  const getRoleLabel = (role) => {
    return ROLES[role]?.label || role
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        loading,
        hasAccess,
        getCreatableRoles,
        addUser,
        deleteUser,
        getRoleLabel,
        ROLES,
        checkAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider")
  }
  return context
}
