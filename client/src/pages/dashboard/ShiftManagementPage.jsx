import { useState, useEffect, useRef } from "react"
import { useAuth } from "../../contexts/auth-context"
import { toast } from "react-hot-toast"
import api from "../../services/api"
import { Clock, Users, Play, Square, RefreshCw, Calendar, User, AlertCircle, CheckCircle, Printer, X } from "lucide-react"

export default function ShiftManagementPage() {
  const { user } = useAuth()
  const [currentShift, setCurrentShift] = useState(null)
  const [loading, setLoading] = useState(false)
  const [closingShift, setClosingShift] = useState(false)
  const [openingShift, setOpeningShift] = useState(false)
  const [loadingSettlementPreview, setLoadingSettlementPreview] = useState(false)
  const [settlementPreview, setSettlementPreview] = useState(null)
  const [isSettlementPreviewOpen, setIsSettlementPreviewOpen] = useState(false)
  const [previewScrolledToEnd, setPreviewScrolledToEnd] = useState(false)
  const [includeDriverPerformance, setIncludeDriverPerformance] = useState(false)
  const [includeOrderDetails, setIncludeOrderDetails] = useState(false)
  const receiptPreviewScrollRef = useRef(null)

  // Allow shift management for admin, superadmin, and legacy Arabic supervisor label
  const canManageShifts = ["admin", "superadmin"].includes((user?.role || "").toLowerCase())

  // Fetch current shift info
  const fetchCurrentShift = async () => {
    try {
      setLoading(true)
      const response = await api.get('/Shift/GetCurrentShiftInfo')
      const data = response.data
      
      if (response.status >= 200 && response.status < 300) {
        setCurrentShift(data)
        if (!data?.shiftId) {
          setSettlementPreview(null)
          setIsSettlementPreviewOpen(false)
          setPreviewScrolledToEnd(false)
        }
      } else {
        setCurrentShift(null)
        setSettlementPreview(null)
        setIsSettlementPreviewOpen(false)
        setPreviewScrolledToEnd(false)
      }
    } catch (error) {
      if (error?.response?.status === 404) {
        setCurrentShift(null)
        setSettlementPreview(null)
        setIsSettlementPreviewOpen(false)
        setPreviewScrolledToEnd(false)
        return
      }
      console.error('Error fetching current shift:', error)
      setCurrentShift(null)
      setSettlementPreview(null)
      setIsSettlementPreviewOpen(false)
      setPreviewScrolledToEnd(false)
    } finally {
      setLoading(false)
    }
  }

  // Open new shift
  const handleOpenShift = async () => {
    if (!canManageShifts) {
      toast.error('ليس لديك صلاحية فتح وردية جديدة')
      return
    }

    if (currentShift) {
      toast.error('يجب إغلاق الوردية الحالية أولاً')
      return
    }

    try {
      setOpeningShift(true)
      const response = await api.post('/Shift/OpenShift')

      if (response.status >= 200 && response.status < 300) {
        toast.success('تم فتح وردية جديدة بنجاح')
        setSettlementPreview(null)
        setIsSettlementPreviewOpen(false)
        setPreviewScrolledToEnd(false)
        await fetchCurrentShift()
      } else {
        const errorData = response.data
        toast.error(errorData.message || 'فشل في فتح وردية جديدة')
      }
    } catch (error) {
      console.error('Error opening shift:', error)
      toast.error('فشل في فتح وردية جديدة')
    } finally {
      setOpeningShift(false)
    }
  }

  const getServerMessage = (error, fallbackMessage) => {
    const responseData = error?.response?.data
    if (typeof responseData === 'string' && responseData) {
      return responseData
    }

    return responseData?.message || responseData?.Message || fallbackMessage
  }

  const formatAmount = (value) => {
    const parsed = Number(value || 0)
    if (Number.isNaN(parsed)) {
      return '0.00'
    }

    return parsed.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }

  // Step 1: prepare shift settlement preview
  const handlePrepareShiftSettlement = async () => {
    if (!canManageShifts) {
      toast.error('ليس لديك صلاحية تصفية الوردية')
      return
    }

    if (!currentShift) {
      toast.error('لا توجد وردية مفتوحة حالياً')
      return
    }

    try {
      setLoadingSettlementPreview(true)
      const response = await api.get('/Shift/GetShiftSettlementPreview', {
        params: {
          shiftId: currentShift.shiftId,
          includeOrderDetails: true,
          maxBlockingOrders: 50,
        },
      })

      if (response.status >= 200 && response.status < 300) {
        const previewData = response.data
        setSettlementPreview(previewData)
        setIsSettlementPreviewOpen(true)
        setPreviewScrolledToEnd(false)

        if (previewData?.canSettle) {
          toast.success('تم تجهيز بيانات تصفية الوردية')
        } else {
          toast.error(`لا يمكن التصفية: يوجد ${previewData?.unsettledDeliveryOrdersCount || 0} طلب دليفري غير مستقر`)
        }
      } else {
        toast.error('فشل في تجهيز معاينة تصفية الوردية')
      }
    } catch (error) {
      console.error('Error preparing shift settlement preview:', error)
      toast.error(getServerMessage(error, 'فشل في تجهيز معاينة تصفية الوردية'))
    } finally {
      setLoadingSettlementPreview(false)
    }
  }

  // Step 2: print and settle current shift
  const handleConfirmShiftSettlement = async () => {
    if (!canManageShifts) {
      toast.error('ليس لديك صلاحية تصفية الوردية')
      return
    }

    if (!currentShift) {
      toast.error('لا توجد وردية مفتوحة حالياً')
      return
    }

    if (!settlementPreview) {
      toast.error('يجب تجهيز معاينة التصفية أولاً')
      return
    }

    if (!settlementPreview.canSettle) {
      toast.error(`لا يمكن التصفية: يوجد ${settlementPreview.unsettledDeliveryOrdersCount || 0} طلب دليفري غير مستقر`)
      return
    }

    try {
      setClosingShift(true)
      const response = await api.post(
        '/Shift/CloseShift',
        null,
        {
          params: {
            shiftId: currentShift.shiftId,
            includeDriverPerformance,
            includeOrderDetails,
          },
        }
      )

      if (response.status >= 200 && response.status < 300) {
        toast.success('تمت تصفية الوردية وإرسال طلب الطباعة')
        setSettlementPreview(null)
        setIsSettlementPreviewOpen(false)
        setPreviewScrolledToEnd(false)
        setIncludeDriverPerformance(false)
        setIncludeOrderDetails(false)
        setCurrentShift(null)
      } else {
        toast.error('فشل في تصفية الوردية')
      }
    } catch (error) {
      console.error('Error closing shift after preview:', error)

      if (error?.response?.status === 409) {
        const responseData = error?.response?.data || {}
        setSettlementPreview((prev) => {
          if (!prev) {
            return prev
          }

          return {
            ...prev,
            canSettle: false,
            unsettledDeliveryOrdersCount: responseData.unsettledDeliveryOrdersCount ?? responseData.UnsettledDeliveryOrdersCount ?? prev.unsettledDeliveryOrdersCount ?? 0,
            unsettledDeliveryOrders: responseData.unsettledDeliveryOrders ?? responseData.UnsettledDeliveryOrders ?? prev.unsettledDeliveryOrders ?? [],
            blockingReason: responseData.message || responseData.Message || prev.blockingReason,
          }
        })
      }

      toast.error(getServerMessage(error, 'فشل في تصفية الوردية'))
    } finally {
      setClosingShift(false)
    }
  }

  // Format date
  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  }

  // Calculate shift duration
  const calculateDuration = (openingTime) => {
    const now = new Date()
    const opened = new Date(openingTime)
    const diff = now - opened
    
    const hours = Math.floor(diff / (1000 * 60 * 60))
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    
    return `${hours} ساعة و ${minutes} دقيقة`
  }

  const previewHeader = settlementPreview?.header || {}
  const previewTotals = settlementPreview?.totals || {}
  const previewOrderTypeBreakdown = Array.isArray(settlementPreview?.orderTypeBreakdown) ? settlementPreview.orderTypeBreakdown : []
  const previewDrivers = Array.isArray(settlementPreview?.drivers) ? settlementPreview.drivers : []
  const previewOrders = Array.isArray(settlementPreview?.orders) ? settlementPreview.orders : []
  const previewCancelledOrders = Array.isArray(settlementPreview?.cancelledOrders) ? settlementPreview.cancelledOrders : []
  const previewUnsettledDeliveryOrders = Array.isArray(settlementPreview?.unsettledDeliveryOrders) ? settlementPreview.unsettledDeliveryOrders : []

  const handleReceiptPreviewScroll = () => {
    const element = receiptPreviewScrollRef.current
    if (!element) {
      return
    }

    const reachedBottom = element.scrollHeight - element.scrollTop - element.clientHeight <= 24
    if (reachedBottom) {
      setPreviewScrolledToEnd(true)
    }
  }

  useEffect(() => {
    if (!settlementPreview) {
      setIsSettlementPreviewOpen(false)
      setPreviewScrolledToEnd(false)
    }
  }, [settlementPreview])

  useEffect(() => {
    if (!isSettlementPreviewOpen) {
      return
    }

    const element = receiptPreviewScrollRef.current
    if (!element) {
      return
    }

    if (element.scrollHeight <= element.clientHeight + 24) {
      setPreviewScrolledToEnd(true)
    }
  }, [
    isSettlementPreviewOpen,
    settlementPreview,
    includeDriverPerformance,
    includeOrderDetails,
  ])

  useEffect(() => {
    fetchCurrentShift()
    
    // Refresh every 30 seconds
    const interval = setInterval(fetchCurrentShift, 30000)
    
    return () => clearInterval(interval)
  }, [])

  if (!canManageShifts) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-4xl mx-auto">
          <div className="bg-card rounded-xl shadow-lg p-8 text-center border border-border/50">
            <AlertCircle className="w-16 h-16 text-warning mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-foreground mb-2">وصول غير مصرح به</h2>
            <p className="text-foreground opacity-70">ليس لديك صلاحية الوصول إلى صفحة إدارة الورديات</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground mb-2">إدارة الورديات</h1>
          <p className="text-foreground opacity-70">إدارة وردية العمل والمتابعة اليومية</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Current Shift Status */}
          <div className="lg:col-span-2">
            <div className="bg-card rounded-xl shadow-lg border border-border/50 overflow-hidden">
              <div className="bg-primary text-primary-foreground p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold">الوردية الحالية</h2>
                  <button
                    onClick={fetchCurrentShift}
                    disabled={loading}
                    className="p-2 bg-primary-foreground/20 hover:bg-primary-foreground/30 rounded-lg transition-colors"
                  >
                    <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="p-6">
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
                  </div>
                ) : currentShift ? (
                  <div className="space-y-6">
                    {/* Active Shift Info */}
                    <div className="bg-success/10 border border-success/20 rounded-xl p-6">
                      <div className="flex items-center gap-3 mb-4">
                        <CheckCircle className="w-6 h-6 text-success" />
                        <h3 className="text-lg font-semibold text-success">الوردية مفتوحة</h3>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex items-center gap-3">
                          <div className="p-3 bg-primary/10 rounded-lg">
                            <Calendar className="w-5 h-5 text-primary" />
                          </div>
                          <div>
                            <p className="text-sm text-foreground opacity-70">رقم الوردية</p>
                            <p className="font-semibold text-foreground">#{currentShift.shiftNumber ?? currentShift.shiftId}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="p-3 bg-info/10 rounded-lg">
                            <User className="w-5 h-5 text-info" />
                          </div>
                          <div>
                            <p className="text-sm text-foreground opacity-70">تم الفتح بواسطة</p>
                            <p className="font-semibold text-foreground">{currentShift.userName}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="p-3 bg-success/10 rounded-lg">
                            <Clock className="w-5 h-5 text-success" />
                          </div>
                          <div>
                            <p className="text-sm text-foreground opacity-70">وقت الفتح</p>
                            <p className="font-semibold text-foreground">{formatDate(currentShift.openingTime)}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="p-3 bg-warning/10 rounded-lg">
                            <Users className="w-5 h-5 text-warning" />
                          </div>
                          <div>
                            <p className="text-sm text-foreground opacity-70">مدة الوردية</p>
                            <p className="font-semibold text-foreground">{calculateDuration(currentShift.openingTime)}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Prepare Shift Settlement Button */}
                    <div className="flex justify-center">
                      <button
                        onClick={handlePrepareShiftSettlement}
                        disabled={loadingSettlementPreview || closingShift}
                        className="flex items-center gap-3 px-8 py-3 bg-danger hover:bg-danger/90 disabled:bg-danger/50 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {loadingSettlementPreview ? (
                          <>
                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            جاري تجهيز بيانات التصفية...
                          </>
                        ) : (
                          <>
                            <Square className="w-5 h-5" />
                            تصفية الوردية الحالية
                          </>
                        )}
                      </button>
                    </div>

                    {settlementPreview && (
                      <div className="bg-card-hover/60 border border-border/70 rounded-xl p-4">
                        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                          <div>
                            <h3 className="font-bold text-foreground">تم تجهيز معاينة الإيصال</h3>
                            <p className="text-sm text-foreground opacity-70">
                              سيتم عرض المعاينة في نافذة كبيرة لمراجعة شكل الإيصال بالكامل قبل الطباعة.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-3 py-1 rounded-full text-sm font-semibold ${
                                settlementPreview.canSettle
                                  ? 'bg-success/15 text-success border border-success/30'
                                  : 'bg-danger/15 text-danger border border-danger/30'
                              }`}
                            >
                              {settlementPreview.canSettle ? 'جاهزة للتصفية' : 'غير قابلة للتصفية'}
                            </span>
                            <button
                              onClick={() => {
                                setPreviewScrolledToEnd(false)
                                setIsSettlementPreviewOpen(true)
                              }}
                              className="px-4 py-2 border border-border rounded-lg text-sm font-semibold text-foreground hover:bg-card transition-colors"
                            >
                              عرض المعاينة الكبيرة
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <div className="p-4 bg-card-hover rounded-full w-20 h-20 mx-auto mb-6 flex items-center justify-center border border-border/50">
                      <AlertCircle className="w-10 h-10 text-foreground opacity-40" />
                    </div>
                    <h3 className="text-xl font-semibold text-foreground mb-2">لا توجد وردية مفتوحة</h3>
                    <p className="text-foreground opacity-70 mb-8">يمكنك فتح وردية جديدة لبدء العمل</p>
                    
                    <button
                      onClick={handleOpenShift}
                      disabled={openingShift}
                      className="flex items-center gap-3 px-8 py-3 bg-success hover:bg-success/90 disabled:bg-success/50 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed mx-auto"
                    >
                      {openingShift ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          جاري فتح وردية جديدة...
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5" />
                          فتح وردية جديدة
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="space-y-6">
            {/* User Info */}
            <div className="bg-card rounded-xl shadow-lg p-6 border border-border/50">
              <h3 className="text-lg font-semibold text-foreground mb-4">معلومات المستخدم</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <User className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm text-foreground opacity-70">المستخدم الحالي</p>
                    <p className="font-semibold text-foreground">{user?.username}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-info/10 rounded-lg">
                    <Users className="w-4 h-4 text-info" />
                  </div>
                  <div>
                    <p className="text-sm text-foreground opacity-70">الصلاحية</p>
                    <p className="font-semibold text-foreground">{user?.role}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* System Status */}
            <div className="bg-card rounded-xl shadow-lg p-6 border border-border/50">
              <h3 className="text-lg font-semibold text-foreground mb-4">حالة النظام</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-foreground opacity-70">حالة الوردية</span>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                    currentShift 
                      ? 'bg-success/10 text-success' 
                      : 'bg-card-hover text-foreground'
                  }`}>
                    {currentShift ? 'مفتوحة' : 'مغلقة'}
                  </span>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-foreground opacity-70">آخر تحديث</span>
                  <span className="text-sm text-foreground">
                    {new Date().toLocaleTimeString('ar-EG')}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="bg-gradient-to-r from-primary to-info rounded-xl shadow-lg p-6 text-primary-foreground">
              <h3 className="text-lg font-semibold mb-4">إحصائيات سريعة</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-primary-foreground/80">الوردية الحالية</span>
                  <span className="font-bold">
                    {currentShift ? `#${currentShift.shiftNumber ?? currentShift.shiftId}` : 'لا توجد'}
                  </span>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-primary-foreground/80">مدة العمل</span>
                  <span className="font-bold">
                    {currentShift ? calculateDuration(currentShift.openingTime) : '0 ساعة'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isSettlementPreviewOpen && settlementPreview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm p-3 md:p-6">
          <div className="h-full w-full max-w-7xl mx-auto bg-background border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-foreground">معاينة إيصال تصفية الوردية</h2>
                <p className="text-sm text-foreground opacity-70">
                  راجع شكل الإيصال كاملاً قبل الطباعة والتصفية.
                </p>
              </div>
              <button
                onClick={() => setIsSettlementPreviewOpen(false)}
                disabled={closingShift}
                className="p-2 rounded-lg border border-border text-foreground hover:bg-card-hover transition-colors disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[420px_1fr]">
              <div className="border-b xl:border-b-0 xl:border-l border-border p-4 overflow-auto space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border/70 bg-card p-3">
                    <p className="text-xs text-foreground opacity-70">إجمالي الطلبات</p>
                    <p className="text-lg font-bold text-foreground">{settlementPreview?.totals?.totalOrdersCount || 0}</p>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-card p-3">
                    <p className="text-xs text-foreground opacity-70">المحتسبة ماليًا</p>
                    <p className="text-lg font-bold text-foreground">{settlementPreview?.totals?.financialOrdersCount || 0}</p>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-card p-3">
                    <p className="text-xs text-foreground opacity-70">الملغاة</p>
                    <p className="text-lg font-bold text-foreground">{settlementPreview?.totals?.cancelledOrdersCount || 0}</p>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-card p-3">
                    <p className="text-xs text-foreground opacity-70">الإجمالي</p>
                    <p className="text-lg font-bold text-foreground">{formatAmount(settlementPreview?.totals?.totalWithDelivery)} ج.م</p>
                  </div>
                </div>

                <div
                  className={`rounded-lg border p-3 text-sm ${
                    settlementPreview.canSettle
                      ? 'border-success/40 bg-success/10 text-success'
                      : 'border-danger/40 bg-danger/10 text-danger'
                  }`}
                >
                  {settlementPreview.canSettle
                    ? 'الوردية جاهزة للتصفية بعد مراجعة الإيصال.'
                    : `الوردية غير قابلة للتصفية حالياً. طلبات دليفري غير مستقرة: ${settlementPreview.unsettledDeliveryOrdersCount || 0}`}
                </div>

                {settlementPreview.blockingReason && (
                  <div className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
                    {settlementPreview.blockingReason}
                  </div>
                )}

                {(settlementPreview?.unsettledDeliveryOrders || []).length > 0 && (
                  <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                    <h3 className="text-sm font-semibold text-danger mb-2">عينات الطلبات غير المستقرة</h3>
                    <div className="max-h-56 overflow-auto space-y-1 text-sm">
                      {(settlementPreview.unsettledDeliveryOrders || []).map((order) => (
                        <div key={order.orderId} className="flex items-center justify-between gap-3">
                          <span className="font-medium text-foreground">{order.orderNumber}</span>
                          <span className="text-danger">{order.orderStatusName}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/70 bg-card p-3">
                  <input
                    type="checkbox"
                    checked={includeDriverPerformance}
                    onChange={(event) => {
                      setIncludeDriverPerformance(event.target.checked)
                      setPreviewScrolledToEnd(false)
                    }}
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-bold text-foreground">طباعة أداء الطيارين</span>
                    <span className="block text-xs text-foreground opacity-70">
                      اختياري، فعّله فقط لو محتاج تفاصيل الطيارين في إيصال إغلاق الوردية.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/70 bg-card p-3">
                  <input
                    type="checkbox"
                    checked={includeOrderDetails}
                    onChange={(event) => {
                      setIncludeOrderDetails(event.target.checked)
                      setPreviewScrolledToEnd(false)
                    }}
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-bold text-foreground">طباعة تفاصيل الطلبات</span>
                    <span className="block text-xs text-foreground opacity-70">
                      اختياري، ويشمل تفاصيل الطلبات المحتسبة وتفاصيل الطلبات الملغاة.
                    </span>
                  </span>
                </label>
              </div>

              <div className="p-4 min-h-0 flex flex-col">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">شكل الإيصال النهائي</h3>
                  {!previewScrolledToEnd && (
                    <span className="text-xs text-warning font-semibold">
                      مرر لنهاية الإيصال لتفعيل الطباعة
                    </span>
                  )}
                </div>

                <div
                  ref={receiptPreviewScrollRef}
                  onScroll={handleReceiptPreviewScroll}
                  className="flex-1 min-h-0 overflow-auto rounded-xl border border-border bg-card p-4"
                >
                  <div className="mx-auto w-full max-w-[430px] rounded-2xl border border-[#d9d2bf] bg-[#fffdf7] text-[#2d2517] shadow-sm overflow-hidden">
                    <div className="px-5 py-4 text-center border-b border-dashed border-[#d9d2bf]">
                      <img src="/logo.png" alt="مطعم رسلان" className="mx-auto mb-2 h-14 w-auto object-contain" />
                      <p className="text-base font-extrabold tracking-wide">مطعم رسلان</p>
                      <p className="text-xs mt-1">معاينة إيصال تصفية الوردية</p>
                      <p className="text-[11px] mt-2">رقم الوردية: {previewHeader.shiftNumber ?? previewHeader.shiftId ?? '-'}</p>
                      <p className="text-[11px]">تم الفتح بواسطة: {previewHeader.openedBy || '-'}</p>
                      <p className="text-[11px]">
                        وقت الفتح: {previewHeader.openedAt ? formatDate(previewHeader.openedAt) : '-'}
                      </p>
                    </div>

                    <div className="px-4 py-3 space-y-4 text-[12px] leading-5">
                      <section>
                        <h4 className="font-bold text-[12px] mb-2">الملخص العام</h4>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between border-b border-[#efe8d8] pb-1">
                            <span>إجمالي عدد الطلبات</span>
                            <span className="font-semibold">{previewTotals.totalOrdersCount || 0}</span>
                          </div>
                          <div className="flex items-center justify-between border-b border-[#efe8d8] pb-1">
                            <span>عدد الطلبات الملغاة</span>
                            <span className="font-semibold">{previewTotals.cancelledOrdersCount || 0}</span>
                          </div>
                          <div className="flex items-center justify-between border-b border-[#efe8d8] pb-1">
                            <span>عدد الطلبات المحتسبة</span>
                            <span className="font-semibold">{previewTotals.financialOrdersCount || 0}</span>
                          </div>
                          <div className="flex items-center justify-between border-b border-[#efe8d8] pb-1">
                            <span>بدون رسوم التوصيل</span>
                            <span className="font-semibold">{formatAmount(previewTotals.totalWithoutDelivery)} ج.م</span>
                          </div>
                          <div className="flex items-center justify-between border-b border-[#efe8d8] pb-1">
                            <span>رسوم التوصيل</span>
                            <span className="font-semibold">{formatAmount(previewTotals.totalDeliveryFees)} ج.م</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-bold">الإجمالي</span>
                            <span className="font-extrabold">{formatAmount(previewTotals.totalWithDelivery)} ج.م</span>
                          </div>
                        </div>
                      </section>

                      <section className="pt-2 border-t border-dashed border-[#d9d2bf]">
                        <h4 className="font-bold text-[12px] mb-2">تفاصيل حسب نوع الطلب</h4>
                        {previewOrderTypeBreakdown.length === 0 ? (
                          <p className="text-[11px] text-[#766d5c]">لا توجد بيانات.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {previewOrderTypeBreakdown.map((row) => (
                              <div key={row.orderTypeId} className="rounded-lg border border-[#efe8d8] px-2.5 py-2">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-semibold">{row.orderTypeName || '-'}</span>
                                  <span className="text-[11px] text-[#6d6556]">{row.ordersCount || 0} طلب</span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-[11px]">
                                  <div className="rounded-md bg-[#f7f1e4] px-2 py-1">
                                    <p className="text-[#6d6556]">بدون رسوم التوصيل</p>
                                    <p className="font-semibold text-[#3c3429]">{formatAmount(row.totalWithoutDelivery)} ج.م</p>
                                  </div>
                                  <div className="rounded-md bg-[#fff1ee] px-2 py-1">
                                    <p className="text-[#a23f2b]">رسوم التوصيل</p>
                                    <p className="font-semibold text-[#c91818]">{formatAmount(row.totalDeliveryFees)} ج.م</p>
                                  </div>
                                  <div className="rounded-md bg-[#f2efe8] px-2 py-1">
                                    <p className="text-[#4b4438]">الإجمالي</p>
                                    <p className="font-extrabold text-[#111111]">{formatAmount(row.totalWithDelivery)} ج.م</p>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>

                      {includeDriverPerformance && (
                        <section className="pt-2 border-t border-dashed border-[#d9d2bf]">
                          <h4 className="font-bold text-[12px] mb-2">تفاصيل الطيارين</h4>
                          {previewDrivers.length === 0 ? (
                            <p className="text-[11px] text-[#766d5c]">لا توجد بيانات.</p>
                          ) : (
                            <table className="w-full border-collapse text-[10px]">
                              <thead>
                                <tr className="border-b border-[#d9d2bf]">
                                  <th className="py-1 text-right">الطيار</th>
                                  <th className="py-1 text-center">طلبات</th>
                                  <th className="py-1 text-left">الإجمالي</th>
                                </tr>
                              </thead>
                              <tbody>
                                {previewDrivers.map((driver) => (
                                  <tr key={driver.driverId} className="border-b border-[#efe8d8]">
                                    <td className="py-1 font-semibold">{driver.driverName || '-'}</td>
                                    <td className="py-1 text-center">{driver.deliveredOrdersCount || 0}</td>
                                    <td className="py-1 text-left font-bold">{formatAmount(driver.totalWithDelivery)} ج.م</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </section>
                      )}

                      {includeOrderDetails && (
                        <>
                          <section className="pt-2 border-t border-dashed border-[#d9d2bf]">
                            <h4 className="font-bold text-[12px] mb-2">تفاصيل الطلبات المحتسبة ({previewOrders.length})</h4>
                            {previewOrders.length === 0 ? (
                              <p className="text-[11px] text-[#766d5c]">لا توجد طلبات محتسبة.</p>
                            ) : (
                              <div className="space-y-1">
                                {previewOrders.map((order) => (
                                  <div key={order.orderId} className="rounded-md border border-[#efe8d8] px-2 py-1.5">
                                    <div className="flex items-center justify-between font-semibold">
                                      <span>{order.orderNumber || '-'}</span>
                                      <span>{order.orderTypeName || '-'}</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-[11px] mt-1 text-[#5d5547]">
                                      <span>الإجمالي: {formatAmount(order.amountWithDelivery)}</span>
                                      <span>التوصيل: {formatAmount(order.deliveryFee)}</span>
                                      <span>بدون توصيل: {formatAmount(order.amountWithoutDelivery)}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </section>

                          <section className="pt-2 border-t border-dashed border-[#d9d2bf]">
                            <h4 className="font-bold text-[12px] mb-2">تفاصيل الطلبات الملغاة ({previewCancelledOrders.length})</h4>
                            {previewCancelledOrders.length === 0 ? (
                              <p className="text-[11px] text-[#766d5c]">لا توجد طلبات ملغاة.</p>
                            ) : (
                              <div className="space-y-1">
                                {previewCancelledOrders.map((order) => (
                                  <div key={order.orderId} className="rounded-md border border-[#efe8d8] px-2 py-1.5">
                                    <div className="flex items-center justify-between font-semibold">
                                      <span>{order.orderNumber || '-'}</span>
                                      <span>{order.orderTypeName || '-'}</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-[11px] mt-1 text-[#5d5547]">
                                      <span>الإجمالي: {formatAmount(order.amountWithDelivery)}</span>
                                      <span>التوصيل: {formatAmount(order.deliveryFee)}</span>
                                      <span>بدون توصيل: {formatAmount(order.amountWithoutDelivery)}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </section>
                        </>
                      )}

                      {previewUnsettledDeliveryOrders.length > 0 && (
                        <section className="pt-2 border-t border-dashed border-[#d9d2bf]">
                          <h4 className="font-bold text-[12px] mb-2 text-[#a23f2b]">
                            طلبات دليفري غير مستقرة ({settlementPreview.unsettledDeliveryOrdersCount || 0})
                          </h4>
                          <div className="space-y-1">
                            {previewUnsettledDeliveryOrders.map((order) => (
                              <div key={order.orderId} className="flex items-center justify-between rounded-md border border-[#f0c6bc] bg-[#fff1ee] px-2 py-1 text-[11px]">
                                <span>{order.orderNumber || '-'}</span>
                                <span className="font-semibold">{order.orderStatusName || '-'}</span>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-border flex flex-wrap items-center justify-end gap-3">
              <button
                onClick={handlePrepareShiftSettlement}
                disabled={loadingSettlementPreview || closingShift}
                className="px-5 py-2.5 border border-border rounded-lg text-foreground hover:bg-card-hover transition-colors disabled:opacity-50"
              >
                تحديث المعاينة
              </button>

              <button
                onClick={handleConfirmShiftSettlement}
                disabled={closingShift || !settlementPreview.canSettle || !previewScrolledToEnd}
                className="flex items-center gap-2 px-6 py-2.5 bg-success hover:bg-success/90 disabled:bg-success/40 text-white font-semibold rounded-lg transition-colors disabled:cursor-not-allowed"
              >
                {closingShift ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    جاري التصفية والطباعة...
                  </>
                ) : (
                  <>
                    <Printer className="w-4 h-4" />
                    طباعة وتصفية الوردية
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
