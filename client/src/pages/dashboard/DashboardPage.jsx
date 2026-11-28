import { useState, useEffect } from "react"
import { dashboardAPI } from "../../services/dashboardAPI"
import { StatsCard } from "../../components/stats-card"
import { OrderTimer } from "../../components/order-timer"
import { ShoppingCart, Truck, Users, DollarSign, Clock, CheckCircle, AlertCircle } from "lucide-react"

const getOrderStatus = (order) =>
  order?.orderStatusName || order?.status || order?.orderStatus || ""

const isTerminalOrder = (order) => {
  const statusId = Number(order?.orderStatusId)
  const normalizedStatus = String(getOrderStatus(order))
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "")

  return (
    statusId === 4 ||
    statusId === 5 ||
    normalizedStatus === "delivered" ||
    normalizedStatus === "cancelled" ||
    normalizedStatus === "canceled"
  )
}

export default function DashboardPage() {
  const [dashboardData, setDashboardData] = useState(null)
  const [lastOrders, setLastOrders] = useState([])
  const [ordersWithoutDriver, setOrdersWithoutDriver] = useState([])
  const [loading, setLoading] = useState(true)

  // Load dashboard data on mount
  useEffect(() => {
    loadDashboardData()
  }, [])

  const loadDashboardData = async () => {
    try {
      setLoading(true)
      const [headerData, ordersData, driverlessOrdersData] = await Promise.all([
        dashboardAPI.getDashboardHeaderCards(),
        dashboardAPI.getLastOrders(),
        dashboardAPI.getOrdersWithoutDriver()
      ])
      setDashboardData(headerData)
      setLastOrders(ordersData || [])
      setOrdersWithoutDriver(driverlessOrdersData || [])
    } catch (error) {
      console.error('Error loading dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground">لوحة التحكم</h1>
        <p className="text-foreground mt-1">مرحباً بك في نظام إدارة المطعم</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4 mb-8">
        {dashboardData ? (
          <>
            <StatsCard 
              title="طلبات الوردية الحالية" 
              value={dashboardData.todayOrdersCountAndPercentage.todayOrdersCount} 
              icon={ShoppingCart} 
              trend={dashboardData.todayOrdersCountAndPercentage.percentage} 
              color="primary" 
            />
            <StatsCard 
              title="الطيارين المتاحين" 
              value={dashboardData.availableDriversCount} 
              icon={Truck} 
              color="success" 
            />
          </>
        ) : (
          <>
            <StatsCard title="الطلبات اليوم" value="..." icon={ShoppingCart} color="primary" />
            <StatsCard title="الطيارين المتاحين" value="..." icon={Truck} color="success" />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Orders */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-foreground">آخر الطلبات</h2>
           
          </div>
          <div className="space-y-3">
            {lastOrders.map((order) => (
              <div key={order.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-card-hover min-w-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="p-2 rounded-lg bg-info/20 text-info shrink-0">
                    <ShoppingCart className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-foreground break-words">{order.orderNumber}</p>
                    <p className="text-xs text-foreground break-words">{order.customerName}</p>
                  </div>
                </div>
                <div className="text-left shrink-0">
                  <p className="font-semibold text-foreground">{order.totalAmount} ج.م</p>
                  <OrderTimer
                    createdAt={order.createdAt}
                    finishedAt={order.arrivedAt}
                    status={getOrderStatus(order)}
                    live={!isTerminalOrder(order)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Delivery Orders Without Driver */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-foreground">طلبات بدون طيار</h2>
            <span className="badge badge-warning">{ordersWithoutDriver.length} طلب</span>
          </div>
          <div className="space-y-3">
            {ordersWithoutDriver.slice(0, 4).map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg bg-card-hover border border-warning/20 min-w-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="font-medium text-foreground break-words">{order.orderNumber}</p>
                    <AlertCircle className="w-4 h-4 text-warning shrink-0" />
                  </div>
                  <p className="text-sm text-foreground break-words">{order.location}</p>
                </div>
                <div className="text-left shrink-0">
                  <OrderTimer createdAt={order.createdAt} />
                  <a href="/dashboard/orders?type=delivery" className="text-xs text-primary hover:underline">
                    تعيين طيار
                  </a>
                </div>
              </div>
            ))}
            {ordersWithoutDriver.length === 0 && (
              <div className="text-center py-8 text-foreground">
                <CheckCircle className="w-12 h-12 mx-auto mb-2 text-success" />
                <p>جميع الطلبات لها طيار</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
