// "use client"

import { useState, useEffect } from "react"
import { Link, useLocation } from "react-router-dom"
import { useAuth } from "../contexts/auth-context"
import {
  LayoutGrid,
  ShoppingCart,
  PlusCircle,
  BarChart3,
  Truck,
  Users,
  FolderOpen,
  LogOut,
  UserPlus,
  ChevronDown,
  ChevronRight,
  MapPin,
  ChevronLeft,
  ChevronRight as ChevronRightIcon,
  Clock,
  Activity,
  Printer,
  FileSearch,
  WalletCards
} from "lucide-react"

const menuItems = [
  { href: "/dashboard", label: "لوحة التحكم", icon: LayoutGrid },
  { href: "/dashboard/shift-management", label: "إدارة الورديات", icon: Clock, role: "المشرف" },
  { href: "/dashboard/new-order", label: "طلب أوردر", icon: PlusCircle },
  {
    href: "/dashboard/orders",
    label: "الأوردرات",
    icon: ShoppingCart,
    subItems: [
      { href: "/dashboard/orders?type=delivery", label: "ديلفري", allowedRoles: ["admin", "superadmin", "callcenter"] },
      { href: "/dashboard/orders?type=dine_in", label: "صالة", allowedRoles: ["admin", "superadmin", "cashier"] },
      { href: "/dashboard/orders?type=takeaway", label: "تيك اواي", allowedRoles: ["admin", "superadmin", "takeaway"] },
    ]
  },
  { href: "/dashboard/customers", label: "إدارة العملاء", icon: Users },
  { href: "/dashboard/delivery-zones", label: "مناطق التوصيل", icon: MapPin },
  { href: "/dashboard/drivers", label: "إدارة الطيارين", icon: Truck },
  { href: "/dashboard/staff-settlements", label: "تصفية حسابات الموظفين", icon: WalletCards },
  { href: "/dashboard/printers", label: "إدارة الطابعات", icon: Printer },
  {
    href: "/dashboard/menu-management",
    label: "إدارة المنيو",
    icon: FolderOpen,
    subItems: [
      { href: "/dashboard/products", label: "المنتجات" },
      { href: "/dashboard/addons", label: "الاضافات" },
      { href: "/dashboard/categories", label: "التصنيفات" },
    ]
  },
  {
    href: "/dashboard/reports",
    label: "التقارير",
    icon: BarChart3,
    subItems: [
      { href: "/dashboard/reports?type=financial", label: "المبيعات والمالية" },
      { href: "/dashboard/reports?type=products", label: "تحليل المنتجات" },
      { href: "/dashboard/reports?type=operations", label: "الأداء والتشغيل" },
      { href: "/dashboard/reports/print", label: "طباعة التقارير" },
    ]
  },
  { href: "/dashboard/shift-log", label: "سجل الورديات", icon: Activity },
  { href: "/dashboard/activity-log", label: "سجل المراجعة", icon: FileSearch },
  { href: "/dashboard/users", label: "إنشاء حساب", icon: UserPlus },
]

export function Sidebar({ isCollapsed: propIsCollapsed, setIsCollapsed: propSetIsCollapsed }) {
  const location = useLocation()
  const pathname = location.pathname
  const { logout, user, getRoleLabel, loading, ROLES } = useAuth()
  const [expandedMenus, setExpandedMenus] = useState(["/dashboard/orders"]) // Keep orders expanded by default
  const [isCollapsed, setIsCollapsed] = useState(propIsCollapsed || false)

  // Role translation function
  const translateRole = (role) => {
    const roleTranslations = {
      'admin': 'مشرف',
      'superadmin': 'مدير النظام',
      'cashier': 'كاشير',
      'takeaway': 'تيك أواي',
      'manager': 'مدير',
      'employee': 'موظف'
    }
    return roleTranslations[role?.toLowerCase()] || role || 'مستخدم'
  }

  // Get user display name (you might want to get this from the user object)
  const getUserDisplayName = () => {
    // For now, use role as display name since we don't have user.name in the auth context
    // You can modify this to use actual user name when available
    return user?.specialMark || translateRole(user?.role) || 'مستخدم'
  }

  // Sync with parent state if provided
  useEffect(() => {
    if (propSetIsCollapsed && propIsCollapsed !== undefined) {
      setIsCollapsed(propIsCollapsed)
    }
  }, [propIsCollapsed, propSetIsCollapsed])

  const handleCollapseToggle = () => {
    const newCollapsed = !isCollapsed
    setIsCollapsed(newCollapsed)
    if (propSetIsCollapsed) {
      propSetIsCollapsed(newCollapsed)
    }
  }

  const toggleMenu = (path) => {
    setExpandedMenus(prev =>
      prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
    )
  }

  // Sync expansion with current path
  useEffect(() => {
    const currentRoute = `${pathname}${location.search}`
    setExpandedMenus((prev) => {
      const next = [...prev]
      let changed = false

      menuItems.forEach((item) => {
        if (!item.subItems?.length) return

        const hasActiveSubItem = item.subItems.some(
          (sub) => currentRoute === sub.href || pathname === sub.href
        )

        if (hasActiveSubItem && !next.includes(item.href)) {
          next.push(item.href)
          changed = true
        }
      })

      return changed ? next : prev
    })
  }, [pathname, location.search])

  // Filter menu items based on user role permissions - only show allowed tabs
  const filteredMenuItems = user
    ? menuItems
      .map((item) => {
        const roleConfig = ROLES[user.role]
        if (!roleConfig) return null

        const isRouteAllowed = (targetRoute) =>
          roleConfig.allowedRoutes.some(
            (allowedRoute) =>
              targetRoute === allowedRoute ||
              targetRoute.startsWith(allowedRoute + "?") ||
              targetRoute.startsWith(allowedRoute + "/")
          )

        if (item.subItems?.length) {
          const normalizedRole = String(user.role || "").toLowerCase()
          const allowedSubItems = item.subItems.filter((sub) => {
            const isRoleAllowed = !sub.allowedRoles || sub.allowedRoles.includes(normalizedRole)
            return isRoleAllowed && isRouteAllowed(sub.href)
          })

          if (allowedSubItems.length === 0) return null
          return { ...item, subItems: allowedSubItems }
        }

        return isRouteAllowed(item.href) ? item : null
      })
      .filter(Boolean)
    : []

  // Show loading state while user is being loaded
  if (loading || !user) {
    return (
      <aside className="fixed right-0 top-0 h-screen w-64 bg-sidebar border-l border-border flex flex-col z-50">
        <div className="p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center animate-pulse">
              <img
                src="/logo.png"
                alt="Loading"
                className="h-8 w-auto object-contain opacity-50"
              />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-24 bg-muted/20 rounded animate-pulse" />
              <div className="h-3 w-16 bg-muted/20 rounded animate-pulse" />
            </div>
          </div>
        </div>
        <nav className="flex-1 p-4">
          <ul className="space-y-1">
            {[1, 2, 3, 4].map((i) => (
              <li key={i} className="h-10 bg-muted/10 rounded-lg animate-pulse" />
            ))}
          </ul>
        </nav>
      </aside>
    )
  }

  return (
    <aside className={`fixed right-0 top-0 h-screen bg-sidebar border-l border-border flex flex-col z-50 transition-all duration-300 ${isCollapsed ? 'w-16' : 'w-64'}`}>
      {/* Logo Header */}
      <div className={`p-6 border-b border-border relative ${isCollapsed ? 'p-4' : ''}`}>
        <button
          onClick={handleCollapseToggle}
          className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-card-hover text-foreground hover:bg-primary/10 hover:text-primary transition-all duration-200"
          title={isCollapsed ? "فتح الشريط الجانبي" : "إغلاق الشريط الجانبي"}
        >
          {isCollapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRightIcon className="w-4 h-4" />}
        </button>
        {!isCollapsed && (
          <div className="flex items-center gap-3 transition-all duration-300">
            <img
              src="/logo.png"
              alt="مطعم رسلان"
              className="h-12 w-auto object-contain"
            />
            <div>
              <h1 className="text-lg font-bold text-foreground">مطعم رسلان</h1>
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 overflow-y-auto">
        <ul className="space-y-1">
          {filteredMenuItems.map((item) => {
            const Icon = item.icon
            const hasSubItems = item.subItems && item.subItems.length > 0
            const isExpanded = expandedMenus.includes(item.href)
            const currentRoute = location.pathname + location.search
            const isSubItemActive = hasSubItems && item.subItems.some(
              (sub) => currentRoute === sub.href || pathname === sub.href
            )
            // Active if exact match OR if it's a parent of the current sub-page
            const isActive = pathname === item.href || isSubItemActive || (hasSubItems && pathname.startsWith(item.href))

            return (
              <li key={item.href}>
                <div className="flex flex-col">
                  {hasSubItems ? (
                    <button
                      onClick={() => !isCollapsed && toggleMenu(item.href)}
                      className={`sidebar-item w-full flex items-center gap-3 ${isActive ? "sidebar-item-active" : ""} ${isCollapsed ? 'justify-center' : ''}`}
                      title={isCollapsed ? item.label : ''}
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" />
                      {!isCollapsed && (
                        <>
                          <span className="font-medium flex-1 text-right">{item.label}</span>
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </>
                      )}
                    </button>
                  ) : (
                    <Link
                      to={item.href}
                      className={`sidebar-item flex items-center gap-3 ${pathname === item.href ? "sidebar-item-active" : ""} ${isCollapsed ? 'justify-center' : ''}`}
                      title={isCollapsed ? item.label : ''}
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" />
                      {!isCollapsed && <span className="font-medium flex-1 text-right">{item.label}</span>}
                    </Link>
                  )}

                  {hasSubItems && isExpanded && !isCollapsed && (
                    <ul className="mr-6 mt-1 space-y-1 border-r border-border/50 pr-2">
                      {item.subItems.map((sub) => {
                        const subIsActive = location.pathname + location.search === sub.href;

                        return (
                          <li key={sub.href}>
                            <Link
                              to={sub.href}
                              className={`flex items-center gap-2 p-2 rounded-lg text-sm transition-colors ${subIsActive
                                ? "text-primary font-bold bg-primary/10"
                                : "text-foreground hover:bg-card-hover"
                                }`}
                            >
                              <div className={`w-1.5 h-1.5 rounded-full ${subIsActive ? "bg-primary" : "bg-border"}`} />
                              <span className="text-right flex-1">{sub.label}</span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* User Section */}
      <div className="p-4 border-t border-border">
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
          <div className={`flex items-center gap-3 ${isCollapsed ? '' : ''}`}>
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
              <span className="text-primary font-semibold">{getUserDisplayName()?.charAt(0) || "م"}</span>
            </div>
            {!isCollapsed && (
              <div>
                <p className="text-sm font-medium text-foreground">{getUserDisplayName()}</p>
                <p className="text-xs text-foreground opacity-70">{translateRole(user?.role)}</p>
              </div>
            )}
          </div>
          {!isCollapsed && (
            <button
              onClick={logout}
              className="p-2 rounded-lg text-foreground hover:text-danger hover:bg-danger/10 transition-colors"
              title="تسجيل الخروج"
            >
              <LogOut className="w-5 h-5" />
            </button>
          )}
        </div>
        {isCollapsed && (
          <button
            onClick={logout}
            className="w-full mt-3 p-2 rounded-lg text-foreground hover:text-danger hover:bg-danger/10 transition-colors flex justify-center"
            title="تسجيل الخروج"
          >
            <LogOut className="w-5 h-5" />
          </button>
        )}
      </div>
    </aside>
  )
}
