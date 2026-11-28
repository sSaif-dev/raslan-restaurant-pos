import { useState, useEffect } from "react"
import { useOrders } from "../../contexts/orders-context"
import { useAuth } from "../../contexts/auth-context"
import { Modal } from "../../components/modal"
import { toast } from "react-hot-toast"
import { driversAPI } from "../../services/driversAPI"
import { Truck, Plus, Search, Edit2, Phone, Check, X, AlertTriangle, Clock, Calendar, DollarSign, Package, ChevronDown, ChevronUp, Eye } from "lucide-react"
import { format } from "date-fns"
import { ar } from "date-fns/locale"

export default function DriversPage() {
  const { drivers, orders, addDriver, updateDriver, deleteDriver, settleDriverOrders } = useOrders()
  const { user } = useAuth()
  const canManageDriverRecords = ["admin", "superadmin"].includes(String(user?.role || "").toLowerCase())
  const [showModal, setShowModal] = useState(false)
  const [showDetailsModal, setShowDetailsModal] = useState(false)
  const [editingDriver, setEditingDriver] = useState(null)
  const [activeHistoryTab, setActiveHistoryTab] = useState("orders") // orders, settlements
  const [historyFilter, setHistoryFilter] = useState("all")
  const [activeMainTab, setActiveMainTab] = useState("drivers") // drivers, settlements
  const [selectedDriver, setSelectedDriver] = useState(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [formData, setFormData] = useState({ name: "", phoneNumber: "" })
  const [expandedOrder, setExpandedOrder] = useState(null)
  const [historySearch, setHistorySearch] = useState("")
  const [showSettlementModal, setShowSettlementModal] = useState(false)
  const [settlementDriver, setSettlementDriver] = useState(null)
  const [selectedSettlementIds, setSelectedSettlementIds] = useState(new Set())

  // State for driver shifts
  const [driverShifts, setDriverShifts] = useState([])
  const [loadingDriverShifts, setLoadingDriverShifts] = useState(false)
  const [expandedShifts, setExpandedShifts] = useState(new Set())

  // Function to print settlement receipt
  const printSettlementReceipt = (data) => {
    const printWindow = window.open('', '_blank', 'width=400,height=600')
    if (!printWindow) return

    const logoUrl = `${window.location.origin}/logo.png`
    const ordersHtml = data.orders.map((order, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${order.orderNumber}</td>
        <td>${order.amount || 0} ج.م</td>
        <td>${order.deliveryFee || 0} ج.م</td>
      </tr>
    `).join('')

    printWindow.document.write(`
      <html dir="rtl">
        <head>
          <title>إيصال تصفية طيار</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700&display=swap');
            body { font-family: 'Tajawal', sans-serif; padding: 20px; line-height: 1.6; color: #333; }
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 15px; }
            .logo { display: block; margin: 0 auto 8px; max-width: 96px; max-height: 72px; object-fit: contain; }
            .info { margin-bottom: 15px; }
            .info-row { display: flex; justify-content: space-between; font-weight: bold; padding: 4px 0; }
            .driver-name { text-align: center; font-size: 21px; font-weight: 700; border: 2px solid #111; padding: 6px; margin: 10px 0; }
            .orders-list { margin-top: 15px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border-bottom: 1px solid #ddd; padding: 5px 3px; text-align: center; }
            th { font-weight: 700; border-bottom: 2px solid #111; }
            .footer { margin-top: 20px; text-align: center; border-top: 2px solid #000; padding-top: 10px; font-weight: bold; }
            .total-fees { color: #d32f2f; font-size: 14px; margin-top: 5px; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <img src="${logoUrl}" alt="مطعم رسلان" class="logo" onerror="this.style.display='none'" />
            <h3>إيصال تصفية حساب طيار</h3>
            <p>${format(new Date(data.settledAt), "dd/MM/yyyy hh:mm a", { locale: ar })}</p>
          </div>
          <div class="info">
            <div>الطيار:</div>
            <div class="driver-name">${data.driverName}</div>
            <div class="info-row"><span>المسؤول:</span> <span>${data.settledBy}</span></div>
            <div class="info-row"><span>عدد الطلبات:</span> <span>${data.orderCount} طلب</span></div>
          </div>
          <div class="orders-list">
            <h4 style="border-bottom: 1px solid #000; padding-bottom: 5px; margin-bottom: 10px;">تفاصيل الطلبات:</h4>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>الطلب</th>
                  <th>المبلغ</th>
                  <th>التوصيل</th>
                </tr>
              </thead>
              <tbody>${ordersHtml}</tbody>
            </table>
          </div>
          <div class="footer">
            <div class="info-row" style="font-size: 16px;">
              <span>إجمالي رسوم التوصيل (المستحق):</span>
              <span class="total-fees">${data.totalDeliveryFees} ج.م</span>
            </div>
            <div class="info-row" style="font-size: 18px; margin-top: 10px; border-top: 1px solid #eee; padding-top: 10px;">
              <span>الإجمالي المحصل من الطيار:</span>
              <span>${data.totalAmount} ج.م</span>
            </div>
          </div>
          <script>
            window.onload = () => {
              window.print();
              window.onafterprint = () => window.close();
            };
          </script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  // State for API drivers
  const [apiDrivers, setApiDrivers] = useState([])
  const [loadingApiDrivers, setLoadingApiDrivers] = useState(false)
  const [driverDetails, setDriverDetails] = useState(null)
  const [loadingDriverDetails, setLoadingDriverDetails] = useState(false)
  const [unsettledMoney, setUnsettledMoney] = useState(null)
  const [loadingUnsettledMoney, setLoadingUnsettledMoney] = useState(false)
  const [driversWithUnsettledMoney, setDriversWithUnsettledMoney] = useState([])
  const [loadingDriversWithUnsettledMoney, setLoadingDriversWithUnsettledMoney] = useState(false)
  const [unsettledOrders, setUnsettledOrders] = useState([])
  const [loadingUnsettledOrders, setLoadingUnsettledOrders] = useState(false)

  const fetchApiDrivers = async () => {
    try {
      setLoadingApiDrivers(true)
      const driversData = await driversAPI.getAllDriversList()
      setApiDrivers(driversData)
    } catch (error) {
      console.error('Error fetching API drivers:', error)
      toast.error('فشل في جلب بيانات الطيارين')
    } finally {
      setLoadingApiDrivers(false)
    }
  }

  // Refresh drivers list whenever drivers tab becomes active
  useEffect(() => {
    if (activeMainTab === "drivers") {
      fetchApiDrivers()
    }
  }, [activeMainTab])

  // Change driver status
  const changeDriverStatus = async (driverId) => {
    try {
      await driversAPI.changeDriverStatus(driverId)
      toast.success('تم تغيير حالة الطيار بنجاح')
      
      // Refresh drivers list
      const driversData = await driversAPI.getAllDriversList()
      setApiDrivers(driversData)
    } catch (error) {
      console.error('Error changing driver status:', error)
      toast.error('فشل في تغيير حالة الطيار')
    }
  }

  // Fetch unsettled money when settlements tab is active
  useEffect(() => {
    if (activeMainTab === "settlements") {
      const fetchSettlementData = async () => {
        try {
          setLoadingUnsettledMoney(true)
          setLoadingDriversWithUnsettledMoney(true)
          
          const [unsettledData, driversData] = await Promise.all([
            driversAPI.getUnsettledMoney(),
            driversAPI.getDriversWithUnsettledMoney()
          ])
          
          setUnsettledMoney(unsettledData)
          setDriversWithUnsettledMoney(driversData)
        } catch (error) {
          console.error('Error fetching settlement data:', error)
          toast.error('فشل في جلب بيانات العهدة')
        } finally {
          setLoadingUnsettledMoney(false)
          setLoadingDriversWithUnsettledMoney(false)
        }
      }

      fetchSettlementData()
    }
  }, [activeMainTab])

  const filteredDrivers = apiDrivers.filter(
    (driver) => driver.name.includes(searchQuery) || driver.phone.includes(searchQuery),
  )

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      if (editingDriver) {
        await driversAPI.updateDriver(editingDriver.id, formData)
        // Refresh the drivers list to get updated data
        const driversData = await driversAPI.getAllDriversList()
        setApiDrivers(driversData)
        toast.success("تم تحديث بيانات الطيار بنجاح")
      } else {
        await driversAPI.createDriver(formData)
        // Refresh the drivers list to get new data
        const driversData = await driversAPI.getAllDriversList()
        setApiDrivers(driversData)
        toast.success("تم إضافة الطيار بنجاح")
      }
      setShowModal(false)
      setEditingDriver(null)
      setFormData({ name: "", phoneNumber: "" })
    } catch (error) {
      console.error('Error saving driver:', error)
      toast.error('فشل في حفظ بيانات الطيار')
    }
  }

  const handleEdit = (driver) => {
    setEditingDriver(driver)
    setFormData({ name: driver.name, phoneNumber: driver.phone })
    setShowModal(true)
  }

  const handleViewDetails = async (driver) => {
    setSelectedDriver(driver)
    setShowDetailsModal(true)
    setLoadingDriverDetails(true)
    
    try {
      const details = await driversAPI.getDriverDetails(driver.id)
      setDriverDetails(details)
    } catch (error) {
      console.error('Error fetching driver details:', error)
      toast.error('فشل في جلب تفاصيل الطيار')
      setDriverDetails(null)
    } finally {
      setLoadingDriverDetails(false)
    }
  }

  const handleSettlementClick = async (driver) => {
    setSettlementDriver(driver)
    setSelectedSettlementIds(new Set())
    setShowSettlementModal(true)
    setLoadingDriverShifts(true)
    setExpandedShifts(new Set())
    
    try {
      const shifts = await driversAPI.getDriverShiftsWithUnsettledOrders(driver.driverId)
      setDriverShifts(shifts || [])
      // Auto-select all orders from all shifts
      const allOrderIds = []
      shifts.forEach(shift => {
        shift.unsettledOrders.forEach(order => {
          allOrderIds.push(order.orderId)
        })
      })
      setSelectedSettlementIds(new Set(allOrderIds))
    } catch (error) {
      console.error('Error fetching driver shifts:', error)
      toast.error('فشل في جلب ورديات الطيار')
      setDriverShifts([])
    } finally {
      setLoadingDriverShifts(false)
    }
  }

  const toggleShiftExpansion = (shiftId) => {
    setExpandedShifts(prev => {
      const newSet = new Set(prev)
      if (newSet.has(shiftId)) {
        newSet.delete(shiftId)
      } else {
        newSet.add(shiftId)
      }
      return newSet
    })
  }

  const toggleStatus = async (driver) => {
    try {
      await changeDriverStatus(driver.id)
    } catch (error) {
      console.error('Error toggling driver status:', error)
    }
  }

  const getStatusBadge = (isActive) => {
    const badges = {
      true: "badge-success",
      false: "badge-danger",
    }
    const labels = {
      true: "متاح",
      false: "غير متاح",
    }
    return <span className={`badge ${badges[isActive]}`}>{labels[isActive]}</span>
  }

  const getDriverStats = (driverId) => {
    const deliveredOrders = orders.filter(o => o.driver?.id === driverId && o.status === "delivered")
    const totalEarnings = deliveredOrders.reduce((sum, o) => sum + o.total, 0)
    const currentBalance = deliveredOrders.filter(o => !o.isSettled).reduce((sum, o) => sum + o.total, 0)
    const totalSettled = deliveredOrders.filter(o => o.isSettled).reduce((sum, o) => sum + o.total, 0)

    // Average delivery time calculation
    const timedOrders = deliveredOrders.filter(o => o.outAt && o.returnedAt)
    const avgDeliveryTime = timedOrders.length > 0
      ? Math.round(timedOrders.reduce((sum, o) => {
        const duration = (new Date(o.returnedAt) - new Date(o.outAt)) / (1000 * 60)
        return sum + duration
      }, 0) / timedOrders.length)
      : 0

    return {
      count: deliveredOrders.length,
      total: totalEarnings,
      currentBalance,
      totalSettled,
      avgDeliveryTime,
      history: deliveredOrders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    }
  }

  const getFilteredHistory = (history) => {
    let filtered = history
    const now = new Date()

    if (historyFilter === "today") {
      filtered = history.filter(o => {
        const orderDate = new Date(o.createdAt)
        return orderDate.getDate() === now.getDate() &&
          orderDate.getMonth() === now.getMonth() &&
          orderDate.getFullYear() === now.getFullYear()
      })
    } else if (historyFilter === "week") {
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      filtered = history.filter(o => new Date(o.createdAt) >= weekAgo)
    } else if (historyFilter === "month") {
      const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
      filtered = history.filter(o => new Date(o.createdAt) >= monthAgo)
    }

    if (historySearch) {
      filtered = filtered.filter(o =>
        o.orderNumber.includes(historySearch) ||
        o.customer.includes(historySearch)
      )
    }

    return filtered
  }

  const getSettlementGroups = (history) => {
    const settledOrders = history.filter(o => o.isSettled && o.settledAt)
    const groups = {}

    settledOrders.forEach(order => {
      const key = order.settledAt
      if (!groups[key]) {
        groups[key] = {
          date: order.settledAt,
          orders: [],
          total: 0
        }
      }
      groups[key].orders.push(order)
      groups[key].total += order.total
    })

    return Object.values(groups).sort((a, b) => new Date(b.date) - new Date(a.date))
  }

  const uncollectedCash = drivers.reduce((sum, d) => sum + getDriverStats(d.id).currentBalance, 0)

  return (
    <div className="p-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground mb-1">إدارة الطيارين</h1>
          <p className="text-sm text-foreground opacity-70">إدارة الطاقم والتحصيلات المالية</p>
        </div>
        <div className="flex bg-card-hover rounded-xl p-1 w-full md:w-auto shadow-inner">
          <button
            onClick={() => setActiveMainTab("drivers")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeMainTab === "drivers" ? "bg-primary text-background shadow-md" : "text-foreground hover:bg-border/30"}`}
          >
            <Truck className="w-4 h-4" />
            قائمة الطيارين
          </button>
          <button
            onClick={() => setActiveMainTab("settlements")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeMainTab === "settlements" ? "bg-primary text-background shadow-md" : "text-foreground hover:bg-border/30"}`}
          >
            <DollarSign className="w-4 h-4" />
            تصفية الحسابات
          </button>
        </div>
      </div>

      {activeMainTab === "drivers" ? (
        <>
          <div className="flex items-center justify-between mb-6">
            <div className="relative w-full md:w-80">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground opacity-50" />
              <input
                type="text"
                placeholder="بحث بالاسم أو الهاتف..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    // Search is already reactive, just prevent form submission
                  }
                }}
                className="input-field pr-10 py-2 shadow-sm"
              />
            </div>
            {canManageDriverRecords && <button
              onClick={() => {
                setEditingDriver(null)
                setFormData({ name: "", phone: "" })
                setShowModal(true)
              }}
              className="btn-primary flex items-center gap-2 px-4 py-2 rounded-xl shadow-sm"
            >
              <Plus className="w-5 h-5" />
              <span className="font-semibold">إضافة طيار</span>
            </button>}
          </div>

          {/* Drivers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredDrivers.map((driver) => (
              <div key={driver.id} className="card card-hover border border-border/50 p-4 rounded-2xl">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-sm ${driver.isActive
                        ? "bg-success/20 text-success"
                        : "bg-muted/20 text-foreground"
                        }`}
                    >
                      <Truck className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-foreground">{driver.name}</h3>
                      <div className="flex items-center gap-1 text-xs font-semibold text-foreground opacity-60">
                        <Phone className="w-3 h-3" />
                        <span dir="ltr">{driver.phone}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => handleViewDetails(driver)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-foreground hover:text-primary hover:bg-primary/10 transition-all border border-border/50"
                      title="عرض التفاصيل"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {canManageDriverRecords && <button
                      onClick={() => handleEdit(driver)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-foreground hover:text-primary hover:bg-primary/10 transition-all border border-border/50"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div className="bg-danger/5 p-2 rounded-xl border border-danger/10 text-center">
                    <p className="text-[10px] font-bold text-danger uppercase mb-0.5">العهدة</p>
                    <p className="text-sm font-bold text-danger">{driver.totalCovenantMoney} ج.م</p>
                  </div>
                  <div className="bg-primary/5 p-2 rounded-xl border border-primary/10 text-center">
                    <p className="text-[10px] font-bold text-primary uppercase mb-0.5">اجمالي الاوردرات</p>
                    <p className="text-sm font-bold text-primary">{driver.totalOrders} اوردر</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-border/50">
                  <div className="flex items-center gap-2">
                    {getStatusBadge(driver.isActive)}
                  </div>
                  {canManageDriverRecords && <button
                    onClick={() => toggleStatus(driver)}
                    className={`text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all shadow-sm ${driver.isActive
                      ? "bg-danger/10 text-danger hover:bg-danger/20"
                      : "bg-success/10 text-success hover:bg-success/20"
                      }`}
                  >
                    {driver.isActive ? "إيقاف العمل" : "بدء العمل"}
                  </button>}
                </div>
              </div>
            ))}
          </div>

          {filteredDrivers.length === 0 && (
            <div className="card text-center py-12 rounded-2xl border-dashed">
              <Truck className="w-16 h-16 mx-auto text-foreground opacity-10 mb-4" />
              <p className="text-lg font-bold text-foreground opacity-50">لا يوجد طيارين مسجلين</p>
              <button
                onClick={() => setShowModal(true)}
                className="mt-2 text-primary font-semibold hover:underline"
              >
                أضف طياراً جديداً الآن
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6">
          {/* Summary Banner */}
          {loadingUnsettledMoney ? (
            <div className="card bg-primary p-6 rounded-2xl shadow-lg text-background flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-background mx-auto mr-4"></div>
              <p>جاري تحميل بيانات العهدة...</p>
            </div>
          ) : unsettledMoney ? (
            <div className="card bg-primary p-6 rounded-2xl shadow-lg text-background flex flex-col md:flex-row items-center justify-between gap-4 border-none">
              <div className="flex items-center gap-4 text-center md:text-right">
                <div className="w-16 h-16 bg-background/20 rounded-xl flex items-center justify-center shadow-inner">
                  <DollarSign className="w-8 h-8" />
                </div>
                <div>
                  <p className="text-xs text-background/80 font-bold mb-0.5 uppercase tracking-wider">إجمالي المبالغ غير المحصلة</p>
                  <h2 className="text-3xl font-bold">{unsettledMoney.totalUnsettledMoney} ج.م</h2>
                </div>
              </div>
              <div className="text-center md:text-left bg-background/10 px-6 py-2 rounded-xl border border-background/20 backdrop-blur-sm">
                <p className="text-[10px] font-bold opacity-80 mb-0.5">عدد الطيارين بالعهدة</p>
                <p className="text-xl font-bold">{unsettledMoney.numberOfDriversWithUnsettledMoney} طيار</p>
              </div>
            </div>
          ) : (
            <div className="card bg-primary p-6 rounded-2xl shadow-lg text-background flex items-center justify-center">
              <p>فشل في تحميل بيانات العهدة</p>
            </div>
          )}

          {/* Settle Grid */}
          {loadingDriversWithUnsettledMoney ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-foreground opacity-70">جاري تحميل بيانات الطيارين...</p>
            </div>
          ) : driversWithUnsettledMoney.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {driversWithUnsettledMoney.map(driver => (
                <div key={driver.driverId} className="card border border-danger/20 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-danger/10 text-danger rounded-lg flex items-center justify-center">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-foreground">{driver.driverName}</h3>
                      <p className="text-[10px] font-bold text-danger bg-danger/5 px-2 py-0.5 rounded inline-block mt-0.5">عليه مبالغ لم تُسلم</p>
                    </div>
                  </div>

                  <div className="space-y-3 mb-5">
                    <div className="flex justify-between items-center p-3 bg-card-hover rounded-xl">
                      <span className="text-xs font-semibold opacity-60">المبلغ المستحق</span>
                      <span className="text-xl font-bold text-danger">{driver.unsettledMoney} ج.م</span>
                    </div>
                    <div className="flex justify-between items-center px-2 text-xs">
                      <span className="font-semibold opacity-60">عدد الأوردرات</span>
                      <span className="font-bold">{driver.numberOfUnsettledOrders} طلب</span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleSettlementClick(driver)}
                    className="w-full py-3 bg-primary text-white rounded-xl font-bold text-base shadow-md hover:opacity-90 transition-all flex items-center justify-center gap-2"
                  >
                    <DollarSign className="w-5 h-5" />
                    بدء تصفية الحساب
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="col-span-full py-12 text-center card rounded-2xl bg-success/5 border-success/20 border-dashed">
              <div className="w-16 h-16 bg-success/20 text-success rounded-full flex items-center justify-center mx-auto mb-4">
                <Check className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-success mb-1">تم تحصيل جميع المبالغ!</h3>
              <p className="text-sm text-foreground opacity-60 font-semibold">كل الطيارين في حالة تصفية كاملة حالياً.</p>
            </div>
          )}
        </div>
      )}

      {canManageDriverRecords && <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          setEditingDriver(null)
        }}
        title={editingDriver ? "تعديل بيانات الطيار" : "إضافة طيار جديد للأسطول"}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">الاسم</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="input-field"
              placeholder="اسم الطيار"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">رقم الهاتف</label>
            <input
              type="tel"
              value={formData.phoneNumber}
              onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
              className="input-field"
              placeholder="01xxxxxxxxx"
              dir="ltr"
              required
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button type="submit" className="btn-primary flex-1">
              {editingDriver ? "حفظ التعديلات" : "إضافة الطيار"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowModal(false)
                setEditingDriver(null)
              }}
              className="btn-secondary flex-1"
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>}

      <Modal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false)
          setSelectedDriver(null)
          setExpandedOrder(null)
          setHistoryFilter("all")
          setHistorySearch("")
        }}
        title={`سجل وتصفيات: ${selectedDriver?.name || ""}`}
        size="3xl"
      >
        {selectedDriver && (
          <div className="space-y-6">
            {loadingDriverDetails ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                <p className="text-foreground opacity-70">جاري تحميل التفاصيل...</p>
              </div>
            ) : driverDetails ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="card bg-danger/5 border-danger/10 text-center p-3">
                    <div className="w-8 h-8 bg-danger/20 text-danger rounded-full flex items-center justify-center mx-auto mb-2">
                      <DollarSign className="w-4 h-4" />
                    </div>
                    <p className="text-[10px] text-foreground opacity-70">العهدة الحالية</p>
                    <p className="text-lg font-bold text-danger">{selectedDriver?.totalCovenantMoney || 0} ج.م</p>
                  </div>
                  <div className="card bg-primary/5 border-primary/10 text-center p-3">
                    <div className="w-8 h-8 bg-primary/20 text-primary rounded-full flex items-center justify-center mx-auto mb-2">
                      <Package className="w-4 h-4" />
                    </div>
                    <p className="text-[10px] text-foreground opacity-70">اجمالي الاوردرات</p>
                    <p className="text-lg font-bold text-primary">{selectedDriver?.totalOrders || 0} طلب</p>
                  </div>
                  <div className="card bg-success/5 border-success/10 text-center p-3">
                    <div className="w-8 h-8 bg-success/20 text-success rounded-full flex items-center justify-center mx-auto mb-2">
                      <Check className="w-4 h-4" />
                    </div>
                    <p className="text-[10px] text-foreground opacity-70">تم تصفيتها</p>
                    <p className="text-lg font-bold text-success">{driverDetails?.successfullySettledOrdersAmount || 0} ج.م</p>
                  </div>
                  <div className="card bg-info/5 border-info/10 text-center p-3">
                    <div className="w-8 h-8 bg-info/20 text-info rounded-full flex items-center justify-center mx-auto mb-2">
                      <Clock className="w-4 h-4" />
                    </div>
                    <p className="text-[10px] font-bold text-foreground opacity-70">متوسط وقت التوصيل</p>
                    <p className="text-lg font-bold text-info">{(driverDetails?.averageDeliveryTime || 0).toFixed(2)} د</p>
                  </div>
                </div>
              </>
            ) : null}

            {/* Tab Switcher */}
            <div className="flex bg-card-hover rounded-xl p-1">
              <button
                onClick={() => setActiveHistoryTab("orders")}
                className={`flex-1 py-3 rounded-lg text-sm font-bold transition-all ${activeHistoryTab === "orders" ? "bg-primary text-background shadow-lg" : "text-foreground hover:bg-border/30"}`}
              >
                سجل الأوردرات
              </button>
              <button
                onClick={() => setActiveHistoryTab("settlements")}
                className={`flex-1 py-3 rounded-lg text-sm font-bold transition-all ${activeHistoryTab === "settlements" ? "bg-primary text-background shadow-lg" : "text-foreground hover:bg-border/30"}`}
              >
                سجل التصفيات
              </button>
            </div>

            {activeHistoryTab === "orders" ? (
              <>
                <div className="flex flex-col md:flex-row items-center justify-between gap-4 border-b border-border pb-4">
                  <div className="relative w-full md:w-80">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground opacity-50" />
                    <input
                      type="text"
                      placeholder="بحث في السجل..."
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          // Search is already reactive, just prevent form submission
                        }
                      }}
                      className="input-field pr-10 text-sm py-3"
                    />
                  </div>
                </div>

                <div className="space-y-4 max-h-[500px] overflow-y-auto px-1">
                  {driverDetails && driverDetails.ordersRecords.length > 0 ? (
                    driverDetails.ordersRecords
                      .filter(order => 
                        order.orderNumber.toLowerCase().includes(historySearch.toLowerCase()) ||
                        order.customerName.toLowerCase().includes(historySearch.toLowerCase())
                      )
                      .map((order) => (
                      <div key={order.id} className="border-2 border-border/60 rounded-2xl overflow-hidden shadow-sm">
                        <div
                          className="bg-card-hover p-4 cursor-pointer hover:bg-border/30 transition-colors flex items-center justify-between"
                          onClick={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}
                        >
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <div className="flex items-center gap-2 mb-0.5">
                                <p className="text-base font-bold text-foreground">{order.orderNumber}</p>
                                {order.isSettled ? (
                                  <span className="text-[10px] font-bold bg-success/10 text-success px-1.5 py-0.5 rounded border border-success/20">محصل</span>
                                ) : (
                                  <span className="text-[10px] font-bold bg-danger/10 text-danger px-1.5 py-0.5 rounded border border-danger/20">غير محصل</span>
                                )}
                              </div>
                              <p className="text-xs font-medium text-foreground opacity-80">{order.customerName}</p>
                            </div>
                            <div className="h-10 w-[1px] bg-border mx-2"></div>
                            <div className="text-right">
                              <p className="text-base font-bold text-primary">{order.totalAmount} ج.م</p>
                              <p className="text-[10px] font-bold text-foreground opacity-60">{order.orderItems.length} أصناف</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-6">
                            <div className="text-left text-xs font-bold space-y-2">
                              <div className="flex items-center gap-2 justify-end">
                                <span className="opacity-60">طلب:</span>
                                <span className="p-1 bg-card-hover rounded">{format(new Date(order.createdAt), "hh:mm a", { locale: ar })}</span>
                              </div>
                              <div className="flex items-center gap-2 justify-end text-info">
                                <span className="opacity-60">خروج:</span>
                                <span className="p-1 bg-info/10 rounded">{order.leavedWithDriverAt ? format(new Date(order.leavedWithDriverAt), "hh:mm a", { locale: ar }) : "---"}</span>
                              </div>
                              <div className="flex items-center gap-2 justify-end text-success">
                                <span className="opacity-60">رجوع:</span>
                                <span className="p-1 bg-success/10 rounded">{order.arrivedAt ? format(new Date(order.arrivedAt), "hh:mm a", { locale: ar }) : "---"}</span>
                              </div>
                            </div>
                            {expandedOrder === order.id ? <ChevronUp className="w-6 h-6 text-primary" /> : <ChevronDown className="w-6 h-6 opacity-30" />}
                          </div>
                        </div>

                        {expandedOrder === order.id && (
                          <div className="p-4 bg-background border-t border-border animate-in slide-in-from-top-2 duration-200">
                            <p className="text-xs font-bold text-foreground mb-3">تفاصيل الطلب:</p>
                            <div className="space-y-2">
                              {order.orderItems.map((item, idx) => (
                                <div key={idx} className="flex justify-between text-xs py-1.5 border-b border-border/50 last:border-0">
                                  <span className="text-foreground font-medium">{item.name} × <span className="text-primary font-bold">{item.quantity}</span></span>
                                  <span className="text-foreground font-bold">{item.price * item.quantity} ج.م</span>
                                </div>
                              ))}
                            </div>
                            <div className="mt-4 flex justify-between items-center bg-primary/5 p-3 rounded-lg border border-primary/10">
                              <span className="text-xs font-bold text-primary">الإجمالي النهائي</span>
                              <span className="text-lg font-bold text-primary">{order.totalAmount} ج.م</span>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-20 card bg-card-hover/30 border-dashed-2">
                      <Package className="w-16 h-16 mx-auto text-foreground opacity-20 mb-4" />
                      <p className="text-lg font-bold text-foreground opacity-50">لا يوجد سجل أوردرات يطابق المعايير</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-6 max-h-[600px] overflow-y-auto px-1">
                {driverDetails && driverDetails.settlementsRecords && driverDetails.settlementsRecords.length > 0 ? (
                  driverDetails.settlementsRecords.map((settlement, idx) => (
                    <div key={idx} className="card border-2 border-success/20 overflow-hidden shadow-sm">
                      <div className="bg-success/5 p-4 border-b border-success/10 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-success text-white rounded-xl flex items-center justify-center shadow-md shadow-success/10">
                            <DollarSign className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-success uppercase tracking-wider">تصفية مالية</p>
                            <p className="text-base font-bold text-foreground">
                              {format(new Date(settlement.settledAt), "dd MMMM yyyy", { locale: ar })}
                              <span className="mr-2 text-xs font-normal opacity-60">
                                {format(new Date(settlement.settledAt), "hh:mm a", { locale: ar })}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="text-left">
                          <p className="text-[10px] font-bold text-foreground opacity-60">إجمالي المبلغ</p>
                          <p className="text-xl font-bold text-success">{settlement.amount} ج.م</p>
                        </div>
                      </div>
                      <div className="p-4 bg-background/50">
                        <p className="text-xs font-bold text-foreground opacity-60 mb-3 px-1">الأوردرات المشمولة ({settlement.includedOrders.length}):</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {settlement.includedOrders.map(order => (
                            <div key={order.orderId} className="flex items-center justify-between p-2.5 bg-card-hover rounded-lg border border-border/50">
                              <div className="flex items-center gap-2">
                                <span className="w-7 h-7 rounded bg-background flex items-center justify-center text-[10px] font-bold shadow-sm">
                                  #{order.orderNumber.replace('#', '')}
                                </span>
                                <span className="text-[10px] font-bold opacity-80">{order.customerName}</span>
                              </div>
                              <span className="text-xs font-bold text-primary">{order.totalAmount} ج.م</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-20 card bg-card-hover/30 border-dashed-2">
                    <DollarSign className="w-16 h-16 mx-auto text-foreground opacity-20 mb-4" />
                    <p className="text-lg font-bold text-foreground opacity-50">لا يوجد سجل تصفيات حتى الآن</p>
                    <p className="text-sm text-foreground opacity-40">قم بتصفية عهدة الطيار لتظهر هنا</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Granular Settlement Modal */}
      <Modal
        isOpen={showSettlementModal}
        onClose={() => {
          setShowSettlementModal(false)
          setSettlementDriver(null)
          setSelectedSettlementIds(new Set())
          setDriverShifts([])
          setExpandedShifts(new Set())
        }}
        title={`تصفية حساب: ${settlementDriver?.driverName}`}
        size="lg"
      >
        <div className="space-y-4">
          <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10 mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-foreground opacity-80 mb-1">إجمالي المبلغ المحدد للتصفية:</p>
              <p className="text-2xl font-bold text-primary">
                {loadingDriverShifts ? (
                  "..."
                ) : driverShifts.length > 0 ? (
                  driverShifts.reduce((total, shift) => {
                    return total + shift.unsettledOrders
                      .filter(order => selectedSettlementIds.has(order.orderId))
                      .reduce((sum, order) => sum + order.totalAmount, 0)
                  }, 0)
                ) : 0
                } ج.م
              </p>
            </div>
            <div className="text-left">
              <p className="text-[10px] font-bold opacity-60 uppercase mb-1">عدد الأوردرات</p>
              <p className="text-lg font-bold">{selectedSettlementIds.size} طلب</p>
            </div>
          </div>

          <div className="flex items-center justify-between mb-2 px-1">
            <h4 className="text-sm font-bold text-foreground">الورديات والأوردرات غير المحصلة:</h4>
            <button
              onClick={() => {
                const allOrderIds = []
                driverShifts.forEach(shift => {
                  shift.unsettledOrders.forEach(order => {
                    allOrderIds.push(order.orderId)
                  })
                })
                if (selectedSettlementIds.size === allOrderIds.length) {
                  setSelectedSettlementIds(new Set())
                } else {
                  setSelectedSettlementIds(new Set(allOrderIds))
                }
              }}
              className="text-xs font-bold text-primary hover:underline"
            >
              {selectedSettlementIds.size === driverShifts.reduce((count, shift) => count + shift.unsettledOrders.length, 0)
                ? "إلغاء تحديد الكل"
                : "تحديد الكل"}
            </button>
          </div>

          <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
            {loadingDriverShifts ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary mx-auto mb-2"></div>
                <p className="text-xs text-foreground opacity-70">جاري تحميل الورديات...</p>
              </div>
            ) : (
              <div>
   
                {driverShifts.length > 0 ? (
                  driverShifts.map((shift) => {
                    // Check if all orders in this shift are selected
                    const allShiftOrdersSelected = shift.unsettledOrders.length > 0 && 
                      shift.unsettledOrders.every(order => selectedSettlementIds.has(order.orderId))
                    
                    return (
                    <div key={shift.shiftId} className={`border rounded-xl overflow-hidden transition-all ${
                      allShiftOrdersSelected 
                        ? "border-success/50 bg-success/5" 
                        : "border-border/50 bg-card-hover"
                    }`}>
                      {/* Shift Header */}
                      <div 
                        className={`flex items-center justify-between p-3 cursor-pointer transition-colors ${
                          allShiftOrdersSelected 
                            ? "bg-success/10 hover:bg-success/20" 
                            : "hover:bg-primary/5"
                        }`}
                        onClick={() => toggleShiftExpansion(shift.shiftId)}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            {expandedShifts.has(shift.shiftId) ? (
                              <ChevronUp className={`w-4 h-4 ${allShiftOrdersSelected ? "text-success" : "text-primary"}`} />
                            ) : (
                              <ChevronDown className={`w-4 h-4 ${allShiftOrdersSelected ? "text-success" : "text-primary"}`} />
                            )}
                            <div>
                              <p className={`text-sm font-bold ${allShiftOrdersSelected ? "text-success" : "text-foreground"}`}>وردية #{shift.shiftNumber ?? shift.shiftId}</p>
                              <p className="text-[11px] font-semibold opacity-60">
                                {format(new Date(shift.shiftStart), "dd MMM yyyy", { locale: ar })} - 
                                {format(new Date(shift.shiftStart), "hh:mm a", { locale: ar })} إلى
                                {format(new Date(shift.shiftEnd), "hh:mm a", { locale: ar })}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-bold px-2 py-1 rounded-lg ${
                            allShiftOrdersSelected 
                              ? "bg-success/20 text-success" 
                              : "bg-primary/10 text-primary"
                          }`}>
                            {shift.unsettledOrders.length} أوردر
                          </span>
                          <span className={`text-xs font-bold px-2 py-1 rounded-lg ${
                            allShiftOrdersSelected 
                              ? "bg-success/20 text-success" 
                              : "bg-success/10 text-success"
                          }`}>
                            {shift.unsettledOrders.reduce((sum, order) => sum + order.totalAmount, 0)} ج.م
                          </span>
                        </div>
                      </div>

                      {/* Expandable Orders */}
                      {expandedShifts.has(shift.shiftId) && (
                        <div className="border-t border-border/30 bg-background/50">
                          {shift.unsettledOrders.map((order) => (
                            <label key={order.orderId} className="flex items-center justify-between p-3 border-b border-border/20 last:border-b-0 cursor-pointer hover:bg-primary/5 transition-colors">
                              <div className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={selectedSettlementIds.has(order.orderId)}
                                  onChange={(e) => {
                                    const newSet = new Set(selectedSettlementIds)
                                    if (e.target.checked) {
                                      newSet.add(order.orderId)
                                    } else {
                                      newSet.delete(order.orderId)
                                    }
                                    setSelectedSettlementIds(newSet)
                                  }}
                                  className="w-4 h-4 rounded border-border text-primary focus:ring-primary/20"
                                />
                                <div>
                                  <div className="flex items-center gap-2">
                                    <p className="text-sm font-bold text-foreground">{order.orderNumber}</p>
                                    <span className="text-[10px] opacity-60">{format(new Date(order.createdAt), "hh:mm a", { locale: ar })}</span>
                                  </div>
                                  <p className="text-[11px] font-semibold opacity-60">{order.customerName}</p>
                                </div>
                              </div>
                              <span className="text-xs font-bold text-primary">{order.totalAmount} ج.م</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                    )
                  })
                ) : (
                  <div className="text-center py-8">
                    <p className="text-xs text-foreground opacity-70">لا توجد ورديات غير محصلة</p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-4 border-t border-border mt-4">
            <button
              onClick={async () => {
                if (selectedSettlementIds.size === 0) {
                  toast.error("يرجى اختيار أوردر واحد على الأقل للتصفية")
                  return
                }
                const total = driverShifts.reduce((sum, shift) => {
                  return sum + shift.unsettledOrders
                    .filter(order => selectedSettlementIds.has(order.orderId))
                    .reduce((orderSum, order) => orderSum + order.totalAmount, 0)
                }, 0)

                if (confirm(`تأكيد استلام ${total} ج.م وتصفية ${selectedSettlementIds.size} أوردر للطيار ${settlementDriver?.driverName}؟`)) {
                  try {
                    await driversAPI.settleDriver(
                      settlementDriver.driverId || settlementDriver.id,
                      Array.from(selectedSettlementIds)
                    )

                    // Generate settlement receipt data
                    const selectedOrders = driverShifts.flatMap(shift => 
                      shift.unsettledOrders.filter(order => selectedSettlementIds.has(order.orderId))
                    )

                    const totalDeliveryFees = selectedOrders.reduce((sum, o) => sum + (o.deliveryFee || 0), 0)

                    const receiptData = {
                      driverName: settlementDriver.driverName,
                      settledBy: user.name || "مدير النظام",
                      settledAt: new Date().toISOString(),
                      totalAmount: total,
                      totalDeliveryFees: totalDeliveryFees,
                      orderCount: selectedSettlementIds.size,
                      orders: selectedOrders.map(o => ({
                        orderNumber: o.orderNumber,
                        customerName: o.customerName,
                        amount: o.totalAmount,
                        deliveryFee: o.deliveryFee,
                        date: o.createdAt
                      }))
                    }

                    // Print settlement receipt
                    // Receipt printing is now handled by the backend printing queue pipeline.

                    toast.success("تمت التصفية بنجاح")
                    setShowSettlementModal(false)
                    setSettlementDriver(null)
                    setSelectedSettlementIds(new Set())
                    setDriverShifts([])
                    setExpandedShifts(new Set())
                    // Refresh the settlements data
                    if (activeMainTab === "settlements") {
                      const [unsettledData, driversData] = await Promise.all([
                        driversAPI.getUnsettledMoney(),
                        driversAPI.getDriversWithUnsettledMoney()
                      ])
                      setUnsettledMoney(unsettledData)
                      setDriversWithUnsettledMoney(driversData)
                    }
                  } catch (error) {
                    console.error('Error settling driver:', error)
                    toast.error('فشل في تصفية الحساب')
                  }
                }
              }}
              className="flex-1 btn-primary py-3 font-bold"
            >
              تأكيد التصفية ({selectedSettlementIds.size})
            </button>
            <button
              onClick={() => {
                setShowSettlementModal(false)
                setSettlementDriver(null)
                setSelectedSettlementIds(new Set())
                setDriverShifts([])
                setExpandedShifts(new Set())
              }}
              className="px-6 py-3 rounded-xl bg-muted/20 text-foreground font-bold hover:bg-muted/30 transition-colors"
            >
              إلغاء
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
