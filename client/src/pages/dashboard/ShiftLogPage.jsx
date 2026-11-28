import { useEffect, useMemo, useState } from "react"
import { toast } from "react-hot-toast"
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  Users,
} from "lucide-react"
import { Modal } from "../../components/modal"
import { useAuth } from "../../contexts/auth-context"
import { shiftLogAPI } from "../../services/shiftLogAPI"

const PAGE_SIZE = 12

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const formatDateTime = (value) => {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"

  return date.toLocaleString("ar-EG", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const durationLabel = (openedAt, closedAt) => {
  if (!openedAt || !closedAt) return "—"
  const start = new Date(openedAt)
  const end = new Date(closedAt)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "—"

  const minutes = Math.max(0, Math.round((end - start) / 60000))
  return `${Math.floor(minutes / 60)} ساعة و ${minutes % 60} دقيقة`
}

export default function ShiftLogPage() {
  const { user } = useAuth()
  const normalizedRole = String(user?.role || "").toLowerCase().replace(/[\s_-]/g, "")
  const canDeleteShiftHistory = normalizedRole === "superadmin"
  const [shiftNumberInput, setShiftNumberInput] = useState("")
  const [dateFilter, setDateFilter] = useState("")
  const [sortBy, setSortBy] = useState("closedAt")
  const [searchShiftNumber, setSearchShiftNumber] = useState(null)
  const [searchDate, setSearchDate] = useState("")
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [result, setResult] = useState({ totalCount: 0, items: [] })

  const [selectedShiftId, setSelectedShiftId] = useState(null)
  const [details, setDetails] = useState(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [deleteRequest, setDeleteRequest] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [includeOrderItems, setIncludeOrderItems] = useState(false)
  const [driverFilterId, setDriverFilterId] = useState("all")
  const [orderTypeFilter, setOrderTypeFilter] = useState("all")
  const [ordersPage, setOrdersPage] = useState(0)
  const ordersPageSize = 12

  const totalPages = Math.max(1, Math.ceil((result.totalCount || 0) / PAGE_SIZE))

  const loadShiftLogs = async (silent = false) => {
    try {
      if (silent) setRefreshing(true)
      else setLoading(true)

      const data = await shiftLogAPI.getShiftLogPaginated({
        skip: page * PAGE_SIZE,
        take: PAGE_SIZE,
        shiftNumber: searchShiftNumber,
        shiftDate: searchDate || null,
        sortBy,
      })

      const items = Array.isArray(data?.items) ? data.items : []
      setResult({
        totalCount: Number(data?.totalCount ?? 0),
        items,
      })

      setSelectedShiftId((prev) => {
        if (prev && items.some((item) => item.shiftId === prev)) return prev
        return items[0]?.shiftId ?? null
      })
    } catch (error) {
      console.error("Failed to load shift logs:", error)
      const backendError = error?.response?.data
      toast.error(typeof backendError === "string" ? backendError : backendError?.message || "Failed to load shift log")
      setResult({ totalCount: 0, items: [] })
      setSelectedShiftId(null)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const loadDetails = async (shiftId, nextIncludeItems = includeOrderItems) => {
    if (!shiftId) {
      setDetails(null)
      return
    }

    try {
      setDetailsLoading(true)
      const data = await shiftLogAPI.getShiftLogDetails({
        shiftId,
        includeOrderItems: nextIncludeItems,
      })
      setDetails(data)
    } catch (error) {
      console.error("Failed to load shift details:", error)
      const backendError = error?.response?.data
      toast.error(typeof backendError === "string" ? backendError : backendError?.message || "Failed to load shift details")
      setDetails(null)
    } finally {
      setDetailsLoading(false)
    }
  }

  useEffect(() => {
    loadShiftLogs()
  }, [page, searchShiftNumber, searchDate, sortBy])

  useEffect(() => {
    setOrdersPage(0)
    setDriverFilterId("all")
    setOrderTypeFilter("all")
  }, [selectedShiftId])

  useEffect(() => {
    if (selectedShiftId) {
      loadDetails(selectedShiftId, includeOrderItems)
    } else {
      setDetails(null)
    }
  }, [selectedShiftId])

  const selectedShift = useMemo(
    () => result.items.find((item) => item.shiftId === selectedShiftId) || null,
    [result.items, selectedShiftId]
  )

  const applyFilters = () => {
    const trimmed = shiftNumberInput.trim()
    if (trimmed && !/^\d+$/.test(trimmed)) {
      toast.error("Shift number must be numeric")
      return
    }

    setPage(0)
    setSearchShiftNumber(trimmed ? Number(trimmed) : null)
    setSearchDate(dateFilter || "")
  }

  const resetFilters = () => {
    setShiftNumberInput("")
    setDateFilter("")
    setSearchShiftNumber(null)
    setSearchDate("")
    setSortBy("closedAt")
    setPage(0)
  }

  const confirmDeleteShiftHistory = async () => {
    if (!canDeleteShiftHistory || !deleteRequest || deleting) return

    try {
      setDeleting(true)
      const data = deleteRequest.mode === "all"
        ? await shiftLogAPI.deleteAllClosedShifts()
        : await shiftLogAPI.deleteClosedShift(deleteRequest.shiftId)

      const deletedShifts = Number(data?.deletedShifts || 0)
      const deletedOrders = Number(data?.deletedOrders || 0)
      toast.success(`تم حذف ${deletedShifts} وردية و ${deletedOrders} طلب بنجاح`)

      const nextPage = deleteRequest.mode === "all"
        ? 0
        : (result.items.length === 1 && page > 0 ? page - 1 : page)

      setDeleteRequest(null)
      setSelectedShiftId(null)
      setDetails(null)

      if (nextPage === page) {
        await loadShiftLogs()
      } else {
        setPage(nextPage)
      }
    } catch (error) {
      console.error("Failed to delete shift history:", error)
      const backendError = error?.response?.data
      toast.error(
        typeof backendError === "string"
          ? backendError
          : backendError?.message || "تعذر حذف سجل الوردية"
      )
    } finally {
      setDeleting(false)
    }
  }

  const detailsHeader = details?.header || {}
  const detailsTotals = details?.totals || {}
  const detailsDrivers = Array.isArray(details?.drivers) ? details.drivers : []
  const detailsBreakdown = Array.isArray(details?.orderTypeBreakdown) ? details.orderTypeBreakdown : []
  const activeOrders = Array.isArray(details?.orders) ? details.orders : []
  const cancelledOrders = Array.isArray(details?.cancelledOrders) ? details.cancelledOrders : []

  const driverOptions = detailsDrivers

  const filteredOrders = useMemo(() => {
    let orders = activeOrders

    if (orderTypeFilter !== "all") {
      orders = orders.filter((order) => String(order.orderTypeId) === orderTypeFilter)
    }

    if (driverFilterId !== "all") {
      orders = orders.filter((order) => String(order.driverId) === driverFilterId)
    }

    return orders
  }, [activeOrders, orderTypeFilter, driverFilterId])

  const ordersPageCount = Math.max(1, Math.ceil(filteredOrders.length / ordersPageSize))
  const paginatedOrders = filteredOrders.slice(ordersPage * ordersPageSize, ordersPage * ordersPageSize + ordersPageSize)

  useEffect(() => {
    setOrdersPage(0)
  }, [driverFilterId, orderTypeFilter, selectedShiftId])

  return (
    <div className="p-6" dir="rtl">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            سجل الورديات
          </h1>
          <p className="text-sm text-muted-foreground mt-1">عرض الورديات السابقة ببيانات حقيقية من النظام.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canDeleteShiftHistory && (
            <button
              type="button"
              onClick={() => setDeleteRequest({ mode: "all" })}
              disabled={deleting}
              className="flex items-center gap-2 rounded-lg bg-danger px-4 py-2 text-white transition-colors hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              مسح الورديات السابقة
            </button>
          )}
          <button
            type="button"
            onClick={() => loadShiftLogs(true)}
            disabled={refreshing || deleting}
            className="btn-secondary py-2 px-4 flex items-center gap-2"
          >
            <RefreshCcw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            تحديث
          </button>
        </div>
      </div>

      <div className="card mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">رقم الوردية</label>
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground opacity-50" />
              <input
                type="text"
                inputMode="numeric"
                value={shiftNumberInput}
                onChange={(e) => setShiftNumberInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applyFilters()}
                className="input-field pr-10"
                placeholder="ابحث برقم الوردية"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-primary" />
              التاريخ
            </label>
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="input-field" />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-primary" />
              الترتيب
            </label>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="input-field">
              <option value="closedAt">الأحدث إغلاقا</option>
              <option value="openedAt">الأحدث فتحا</option>
              <option value="highestMoney">أعلى وردية مبيعات</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <button type="button" onClick={applyFilters} className="btn-primary flex-1 py-2.5">
              بحث
            </button>
            <button type="button" onClick={resetFilters} className="btn-secondary flex-1 py-2.5">
              إعادة
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6">
        <div className="card">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">الورديات</h2>
              <p className="text-xs text-muted-foreground mt-1">{result.totalCount} نتيجة</p>
            </div>
            <div className="text-xs text-muted-foreground">صفحة {page + 1} / {totalPages}</div>
          </div>

          {loading ? (
            <div className="py-14 text-center text-muted-foreground">جاري تحميل الورديات...</div>
          ) : result.items.length === 0 ? (
            <div className="py-14 text-center text-muted-foreground">لا توجد ورديات مطابقة.</div>
          ) : (
            <div className="space-y-3">
              {result.items.map((shift) => {
                const isActive = shift.shiftId === selectedShiftId
                return (
                  <div
                    key={shift.shiftId}
                    className={`relative overflow-hidden rounded-2xl border transition-colors ${
                      isActive ? "border-primary/40 bg-primary/10" : "border-border/50 bg-card-hover hover:border-primary/20"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedShiftId(shift.shiftId)}
                      className="w-full p-4 text-right"
                    >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-bold text-foreground">وردية #{shift.shiftNumber}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatDateTime(shift.openedAt)} - {formatDateTime(shift.closedAt)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {durationLabel(shift.openedAt, shift.closedAt)}
                        </div>
                      </div>
                      <Eye className={`ml-9 w-4 h-4 ${isActive ? "text-primary" : "text-foreground/40"}`} />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                      <div className="rounded-xl bg-background/70 p-2">
                        <p className="text-[11px] text-muted-foreground">الطلبات</p>
                        <p className="text-sm font-bold text-foreground">{shift.totalOrdersCount}</p>
                      </div>
                      <div className="rounded-xl bg-background/70 p-2">
                        <p className="text-[11px] text-muted-foreground">الطيارين</p>
                        <p className="text-sm font-bold text-foreground">{shift.driversCount}</p>
                      </div>
                      <div className="rounded-xl bg-background/70 p-2">
                        <p className="text-[11px] text-muted-foreground">الملغي</p>
                        <p className="text-sm font-bold text-danger">{shift.cancelledOrdersCount}</p>
                      </div>
                      <div className="rounded-xl bg-background/70 p-2">
                        <p className="text-[11px] text-muted-foreground">الإجمالي</p>
                        <p className="text-sm font-bold text-primary">{formatMoney(shift.totalWithDelivery)} ج.م</p>
                      </div>
                    </div>
                    </button>
                    {canDeleteShiftHistory && (
                      <button
                        type="button"
                        onClick={() => setDeleteRequest({
                          mode: "single",
                          shiftId: shift.shiftId,
                          shiftNumber: shift.shiftNumber,
                          orderCount: shift.totalOrdersCount,
                        })}
                        disabled={deleting}
                        className="absolute left-3 top-3 rounded-lg p-2 text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
                        title={`حذف الوردية رقم ${shift.shiftNumber}`}
                        aria-label={`حذف الوردية رقم ${shift.shiftNumber}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-4">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              disabled={page === 0}
              className="btn-secondary px-3 py-2 disabled:opacity-50"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
              disabled={page + 1 >= totalPages}
              className="btn-secondary px-3 py-2 disabled:opacity-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6">
          {!selectedShift ? (
            <div className="card py-16 text-center text-muted-foreground">اختر وردية من القائمة لعرض التفاصيل.</div>
          ) : detailsLoading && !details ? (
            <div className="card py-16 text-center text-muted-foreground">جاري تحميل تفاصيل الوردية...</div>
          ) : (
            <>
              <div className="card">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-foreground">الوردية #{selectedShift.shiftNumber}</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                      {formatDateTime(detailsHeader.openedAt || selectedShift.openedAt)} - {formatDateTime(detailsHeader.closedAt || selectedShift.closedAt)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="badge badge-success">المحتسبة: {detailsTotals.financialOrdersCount || 0}</span>
                      <span className="badge badge-danger">الملغاة: {detailsTotals.cancelledOrdersCount || 0}</span>
                      <span className="badge badge-info">عملاء: {selectedShift.newCustomersCount || 0}</span>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={includeOrderItems}
                      onChange={async (e) => {
                        const nextValue = e.target.checked
                        setIncludeOrderItems(nextValue)
                        if (selectedShiftId) {
                          await loadDetails(selectedShiftId, nextValue)
                        }
                      }}
                      className="w-4 h-4"
                    />
                    عرض منتجات كل طلب
                  </label>
                </div>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-border/50 bg-card-hover p-4">
                    <p className="text-xs text-muted-foreground">إجمالي الطلبات</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{detailsTotals.totalOrdersCount || 0}</p>
                  </div>
                  <div className="rounded-xl border border-border/50 bg-card-hover p-4">
                    <p className="text-xs text-muted-foreground">بدون التوصيل</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{formatMoney(detailsTotals.totalWithoutDelivery)} ج.م</p>
                  </div>
                  <div className="rounded-xl border border-border/50 bg-card-hover p-4">
                    <p className="text-xs text-muted-foreground">رسوم التوصيل</p>
                    <p className="text-2xl font-bold text-danger mt-1">{formatMoney(detailsTotals.totalDeliveryFees)} ج.م</p>
                  </div>
                  <div className="rounded-xl border border-border/50 bg-card-hover p-4">
                    <p className="text-xs text-muted-foreground">الإجمالي</p>
                    <p className="text-2xl font-bold text-primary mt-1">{formatMoney(detailsTotals.totalWithDelivery)} ج.م</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="card">
                  <div className="mb-4 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    <h3 className="text-lg font-bold text-foreground">التفصيل حسب نوع الطلب</h3>
                  </div>
                  <div className="space-y-3">
                    {detailsBreakdown.map((row) => (
                      <div key={row.orderTypeId} className="rounded-xl border border-border/50 bg-card-hover p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="font-bold text-foreground">{row.orderTypeName}</div>
                          <span className="badge badge-info">{row.ordersCount} طلب</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-lg bg-background p-3">
                            <p className="text-[11px] text-muted-foreground">بدون</p>
                            <p className="mt-1 text-sm font-bold">{formatMoney(row.totalWithoutDelivery)}</p>
                          </div>
                          <div className="rounded-lg bg-background p-3">
                            <p className="text-[11px] text-muted-foreground">رسوم</p>
                            <p className="mt-1 text-sm font-bold text-danger">{formatMoney(row.totalDeliveryFees)}</p>
                          </div>
                          <div className="rounded-lg bg-background p-3">
                            <p className="text-[11px] text-muted-foreground">الإجمالي</p>
                            <p className="mt-1 text-sm font-bold">{formatMoney(row.totalWithDelivery)}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <div className="mb-4 flex items-center gap-2">
                    <Truck className="w-4 h-4 text-primary" />
                    <h3 className="text-lg font-bold text-foreground">أداء الطيارين</h3>
                  </div>
                  {detailsDrivers.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground">لا توجد طلبات دليفري مسلمة في هذه الوردية.</div>
                  ) : (
                    <div className="space-y-3">
                      {detailsDrivers.map((driver) => (
                        <div key={driver.driverId} className="rounded-xl border border-border/50 bg-card-hover p-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="font-bold text-foreground">{driver.driverName}</div>
                            <span className="badge badge-info">{driver.deliveredOrdersCount} طلب</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-lg bg-background p-3">
                              <p className="text-[11px] text-muted-foreground">بدون</p>
                              <p className="mt-1 text-sm font-bold">{formatMoney(driver.totalWithoutDelivery)}</p>
                            </div>
                            <div className="rounded-lg bg-background p-3">
                              <p className="text-[11px] text-muted-foreground">رسوم</p>
                              <p className="mt-1 text-sm font-bold text-danger">{formatMoney(driver.totalDeliveryFees)}</p>
                            </div>
                            <div className="rounded-lg bg-background p-3">
                              <p className="text-[11px] text-muted-foreground">الإجمالي</p>
                              <p className="mt-1 text-sm font-bold">{formatMoney(driver.totalWithDelivery)}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="card">
                <div className="mb-4 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-foreground">الاوردرات المحتسبة</h3>
                    <p className="text-xs text-muted-foreground mt-1">فلترة داخل تفاصيل الوردية الحالية فقط.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto">
                    <select value={driverFilterId} onChange={(e) => setDriverFilterId(e.target.value)} className="input-field min-w-[180px]">
                      <option value="all">كل الطيارين</option>
                      {driverOptions.map((driver) => (
                        <option key={driver.driverId} value={String(driver.driverId)}>
                          {driver.driverName}
                        </option>
                      ))}
                    </select>

                    <select value={orderTypeFilter} onChange={(e) => setOrderTypeFilter(e.target.value)} className="input-field min-w-[180px]">
                      <option value="all">كل الأنواع</option>
                      {detailsBreakdown.map((row) => (
                        <option key={row.orderTypeId} value={String(row.orderTypeId)}>
                          {row.orderTypeName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {paginatedOrders.length === 0 ? (
                  <div className="py-12 text-center text-muted-foreground">لا توجد طلبات مطابقة للفلاتر الحالية.</div>
                ) : (
                  <div className="space-y-3">
                    {paginatedOrders.map((order) => (
                      <div key={order.orderId} className="rounded-2xl border border-border/50 bg-card-hover p-4">
                        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="badge badge-info">{order.orderNumber}</span>
                              <span className="badge">{order.orderTypeName}</span>
                              <span className="badge">{order.orderStatusName}</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm text-foreground/80">
                              <p>العميل: <span className="font-semibold text-foreground">{order.customerName}</span></p>
                              <p>الطيار: <span className="font-semibold text-foreground">{order.driverName}</span></p>
                              <p>الوقت: <span className="font-semibold text-foreground">{formatDateTime(order.createdAt)}</span></p>
                            </div>
                          </div>

                          <div className="grid min-w-[260px] grid-cols-3 gap-3 text-center">
                            <div className="rounded-xl bg-background p-3">
                              <p className="text-[11px] text-muted-foreground">بدون</p>
                              <p className="mt-1 text-sm font-bold">{formatMoney(order.amountWithoutDelivery)}</p>
                            </div>
                            <div className="rounded-xl bg-background p-3">
                              <p className="text-[11px] text-muted-foreground">رسوم</p>
                              <p className="mt-1 text-sm font-bold text-danger">{formatMoney(order.deliveryFee)}</p>
                            </div>
                            <div className="rounded-xl bg-background p-3">
                              <p className="text-[11px] text-muted-foreground">الإجمالي</p>
                              <p className="mt-1 text-sm font-bold">{formatMoney(order.amountWithDelivery)}</p>
                            </div>
                          </div>
                        </div>

                        {includeOrderItems && Array.isArray(order.items) && order.items.length > 0 && (
                          <div className="mt-4 rounded-2xl border border-border/50 bg-background p-4">
                            <div className="mb-2 flex items-center gap-2">
                              <Users className="w-4 h-4 text-primary" />
                              <p className="text-sm font-bold text-foreground">منتجات الطلب</p>
                            </div>
                            <div className="space-y-2">
                              {order.items.map((item) => (
                                <div key={item.orderItemId} className="rounded-xl bg-card-hover p-3 text-sm">
                                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                                    <div>
                                      <p className="font-bold text-foreground">{item.productName}</p>
                                      <p className="text-xs text-muted-foreground">
                                        كود المنتج: {item.productId}
                                        {item.notes ? ` • ${item.notes}` : ""}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs font-semibold">
                                      <span>كمية: {item.quantity}</span>
                                      <span>سعر: {formatMoney(item.unitPrice)}</span>
                                      <span>إجمالي: {formatMoney(item.lineTotal)}</span>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-4">
                  <p className="text-xs text-muted-foreground">
                    عرض {filteredOrders.length === 0 ? 0 : ordersPage * ordersPageSize + 1} - {Math.min(filteredOrders.length, ordersPage * ordersPageSize + ordersPageSize)} من {filteredOrders.length}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOrdersPage((current) => Math.max(0, current - 1))}
                      disabled={ordersPage === 0}
                      className="btn-secondary px-3 py-2 disabled:opacity-50"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="text-xs text-muted-foreground">صفحة {ordersPage + 1} / {ordersPageCount}</span>
                    <button
                      type="button"
                      onClick={() => setOrdersPage((current) => Math.min(ordersPageCount - 1, current + 1))}
                      disabled={ordersPage + 1 >= ordersPageCount}
                      className="btn-secondary px-3 py-2 disabled:opacity-50"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="card">
                <h3 className="text-lg font-bold text-foreground mb-4">الطلبات الملغاة</h3>
                {cancelledOrders.length === 0 ? (
                  <div className="py-10 text-center text-muted-foreground">لا توجد طلبات ملغاة في هذه الوردية.</div>
                ) : (
                  <div className="space-y-3">
                    {cancelledOrders.map((order) => (
                      <div key={order.orderId} className="rounded-xl border border-danger/20 bg-danger/5 p-4">
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                          <div>
                            <p className="font-bold text-foreground">{order.orderNumber}</p>
                            <p className="text-sm text-muted-foreground">{order.customerName} • {order.orderTypeName}</p>
                          </div>
                          <div className="text-sm text-danger font-bold">{formatMoney(order.amountWithDelivery)} ج.م</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <Modal
        isOpen={canDeleteShiftHistory && Boolean(deleteRequest)}
        onClose={() => {
          if (!deleting) setDeleteRequest(null)
        }}
        title={deleteRequest?.mode === "all" ? "مسح سجل الورديات السابقة" : "حذف وردية"}
        size="sm"
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg border border-danger/20 bg-danger/10 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div className="space-y-2 text-sm">
              <p className="font-bold text-foreground">
                {deleteRequest?.mode === "all"
                  ? "سيتم حذف كل الورديات المغلقة السابقة بكل طلباتها وبياناتها التابعة."
                  : `سيتم حذف الوردية رقم ${deleteRequest?.shiftNumber} وكل طلباتها (${deleteRequest?.orderCount || 0}).`}
              </p>
              <p className="text-muted-foreground">
                لن يتم حذف الوردية المفتوحة حاليا، أو العملاء، أو العناوين، أو الطيارين، أو المستخدمين، أو بيانات المنيو. لا يمكن التراجع عن هذه العملية.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteRequest(null)}
              disabled={deleting}
              className="btn-secondary px-4 py-2 disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={confirmDeleteShiftHistory}
              disabled={deleting}
              className="flex items-center gap-2 rounded-lg bg-danger px-4 py-2 font-semibold text-white transition-colors hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? "جاري الحذف..." : "تأكيد الحذف"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
