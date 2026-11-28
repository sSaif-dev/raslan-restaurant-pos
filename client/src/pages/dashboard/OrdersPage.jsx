import { useState, useEffect, useMemo, useRef } from "react"
import { useOrders } from "../../contexts/orders-context"
import { useAuth } from "../../contexts/auth-context"
import { useNavigate } from "react-router-dom"
import { useSearchParams } from "react-router-dom"
import { OrderTimer } from "../../components/order-timer"
import { toast } from "react-hot-toast"
import { Modal } from "../../components/modal"
import { ordersAPI } from "../../services/ordersAPI"
import { driversAPI } from "../../services/driversAPI"
import { Truck, Users, ShoppingCart, Search, MapPin, Phone, User, Check, Calendar, ChevronLeft, ChevronRight, Clock, Edit2, ChevronDown, X } from "lucide-react"
import { format, isSameDay, isWithinInterval, startOfDay, endOfDay, subDays } from "date-fns"
import { ar } from "date-fns/locale"



const orderStatuses = {
  all: [
    { value: "all", label: "الكل" },
    { value: "pending", label: "قيد الانتظار" },
    { value: "assigned", label: "تم التعيين" },
    { value: "preparing", label: "جاري التحضير" },
    { value: "ready", label: "جاهز" },
    { value: "shipped", label: "مع الطيار" },
    { value: "delivered", label: "تم التسليم" },
  ],
  delivery: [
    { value: "all", label: "الكل" },
    { value: "pending", label: "قيد الانتظار" },
    { value: "assigned", label: "تم التعيين" },
    { value: "shipped", label: "مع الطيار" },
    { value: "delivered", label: "تم التسليم" },
  ],
  dine_in: [
    { value: "all", label: "الكل" },
    { value: "pending", label: "قيد الانتظار" },
    { value: "preparing", label: "جاري التحضير" },
    { value: "ready", label: "جاهز" },
    { value: "delivered", label: "تم التسليم" },
  ],
  takeaway: [
    { value: "all", label: "الكل" },
    { value: "pending", label: "قيد الانتظار" },
    { value: "preparing", label: "جاري التحضير" },
    { value: "ready", label: "جاهز" },
    { value: "delivered", label: "تم التسليم" },
  ],
}

const normalizeOrderItems = (items = []) => {
  if (!Array.isArray(items)) return []

  return items.map((item) => {
    const rawAddOns = Array.isArray(item.addOns)
      ? item.addOns
      : (Array.isArray(item.AddOns) ? item.AddOns : [])
    const addOns = rawAddOns.map((addOn) => ({
      id: addOn.id ?? addOn.Id,
      name: addOn.name ?? addOn.Name ?? "",
      price: Number(addOn.price ?? addOn.Price) || 0,
    }))
    const rawAddOnIds = Array.isArray(item.addOnIds)
      ? item.addOnIds
      : (Array.isArray(item.AddOnIds) ? item.AddOnIds : addOns.map((addOn) => addOn.id))
    const addOnIds = [...new Set(
      rawAddOnIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )]
    const quantity = Number(item.quantity ?? item.Quantity) || 0
    const price = Number(item.price ?? item.Price ?? item.unitPrice ?? item.UnitPrice) || 0

    return {
      ...item,
      id: item.id ?? item.Id,
      name: item.name ?? item.Name ?? item.productName ?? item.ProductName ?? "",
      quantity,
      price,
      notes: item.notes ?? item.Notes ?? "",
      addOns,
      addOnIds,
    }
  })
}

const mapSearchOrderStatus = (order) => {
  switch (Number(order.orderStatusId)) {
    case 1: return "pending"
    case 2: return "assigned"
    case 3: return "shipped"
    case 4: return "delivered"
    case 5: return "cancelled"
    default: return String(order.orderStatusName || "pending").toLowerCase()
  }
}

const mapSearchOrderType = (orderTypeId) => {
  if (Number(orderTypeId) === 1) return "delivery"
  if (Number(orderTypeId) === 2) return "takeaway"
  return "dine_in"
}

const parseDateInputValue = (value) => new Date(`${value}T00:00:00`)

const getOrderItemLineTotal = (item) => {
  const addOnsTotal = (item.addOns || []).reduce((sum, addOn) => sum + (Number(addOn.price) || 0), 0)
  return (Number(item.price) + addOnsTotal) * (Number(item.quantity) || 0)
}

const CURRENCY_LABEL = "\u062c.\u0645"
const MULTIPLY_LABEL = "\u00d7"
const BULLET_LABEL = "\u2022"
const ORDERS_REFRESH_INTERVAL_MS = 5_000
const ORDER_SEARCH_DEBOUNCE_MS = 700
const isCanceledRequest = (error) => error?.code === "ERR_CANCELED" || error?.name === "CanceledError"

const OrderItemDetails = ({ item }) => (
  <div className="min-w-0 flex-1">
    <span className="block min-w-0 break-words text-foreground/80">
      {item.name} {MULTIPLY_LABEL} {item.quantity}
    </span>
    {item.addOns?.length > 0 && (
      <div className="mt-1 flex flex-wrap gap-1">
        {item.addOns.map((addOn) => (
          <span key={addOn.id ?? addOn.name} className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
            + {addOn.name} {addOn.price ? `(${addOn.price} ${CURRENCY_LABEL})` : ""}
          </span>
        ))}
      </div>
    )}
    {item.notes && (
      <p className="mt-1 break-words text-[11px] font-semibold text-amber-600">
        {item.notes}
      </p>
    )}
  </div>
)

export default function OrdersPage() {
  const { updateOrderTime } = useOrders()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [typeFilter, setTypeFilter] = useState(searchParams.get("type") || "all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("")
  const [searchedOrders, setSearchedOrders] = useState([])
  const [loadingSearchOrders, setLoadingSearchOrders] = useState(false)
  const searchRequestId = useRef(0)
  const searchRequestInFlight = useRef(false)
  const searchAbortController = useRef(null)
  const [activeTab, setActiveTab] = useState("orders") // orders, tracking
  const [expandedDrivers, setExpandedDrivers] = useState([])
  const [expandedOrderItems, setExpandedOrderItems] = useState([])
  const [driverSearchQuery, setDriverSearchQuery] = useState("")
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [showDriverModal, setShowDriverModal] = useState(false)
  const [showTimeModal, setShowTimeModal] = useState(false)
  const [editingTime, setEditingTime] = useState({ orderId: null, type: "", value: "" })
  const [showBulkExitModal, setShowBulkExitModal] = useState(false)
  const [bulkExitDriver, setBulkExitDriver] = useState(null)
  const [selectedExitIds, setSelectedExitIds] = useState(new Set())
  const [bulkExitOrders, setBulkExitOrders] = useState([])

  const [showBulkDeliveryModal, setShowBulkDeliveryModal] = useState(false)
  const [bulkDeliveryDriver, setBulkDeliveryDriver] = useState(null)
  const [selectedDeliveryIds, setSelectedDeliveryIds] = useState(new Set())
  const [bulkDeliveryOrders, setBulkDeliveryOrders] = useState([])

  // State for delivery orders
  const [deliveryOrders, setDeliveryOrders] = useState([])
  const [loadingDeliveryOrders, setLoadingDeliveryOrders] = useState(false)

  // State for tracked drivers
  const [trackedDrivers, setTrackedDrivers] = useState([])
  const [loadingTrackedDrivers, setLoadingTrackedDrivers] = useState(false)

  // State for dine-in and takeaway orders
  const [dineInOrders, setDineInOrders] = useState([])
  const [loadingDineInOrders, setLoadingDineInOrders] = useState(false)
  const [takeawayOrders, setTakeawayOrders] = useState([])
  const [loadingTakeawayOrders, setLoadingTakeawayOrders] = useState(false)
  const [shiftScope, setShiftScope] = useState(1) // 1 = current shift, 0 = previous shift
  const [dateFilterType, setDateFilterType] = useState("shift_current") // shift_current, shift_previous, custom, range
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [dateRange, setDateRange] = useState({ start: new Date(), end: new Date() })
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 12
  const [hasNextPage, setHasNextPage] = useState(false)
  const orderCardShellClass = "w-full min-w-0 sm:w-[min(100%,22rem)] sm:max-w-[22rem] sm:flex-[1_1_18.5rem]"

  // State for driver assignment
  const [assignmentDrivers, setAssignmentDrivers] = useState([])
  const [loadingAssignmentDrivers, setLoadingAssignmentDrivers] = useState(false)
  const pollingRefreshRef = useRef(null)

  const normalizedRole = String(user?.role || "")
    .toLowerCase()
    .replace(/[\s_-]/g, "")
  const isCashierRole = ["cashier", "cachier", "caheier"].includes(normalizedRole)
  const isTakeAwayRole = normalizedRole === "takeaway"
  const isCallCenterRole = normalizedRole === "callcenter"
  const isAdminRole = normalizedRole === "admin" || normalizedRole === "superadmin"
  const canDeleteOrder = isAdminRole
  const canManageDelivery = isAdminRole
  const canViewDriverTracking = isAdminRole || isCallCenterRole
  const isSearching = debouncedSearchQuery.length > 0

  const isOrderTypeAllowedForRole = (type) => {
    if (isCallCenterRole) return type === "delivery"
    if (isCashierRole) return type === "dine_in"
    if (isTakeAwayRole) return type === "takeaway"
    return true
  }

  const getDefaultOrderTypeForRole = () => {
    if (isCallCenterRole) return "delivery"
    if (isCashierRole) return "dine_in"
    if (isTakeAwayRole) return "takeaway"
    return "all"
  }

  const resetDateFilter = () => {
    const today = new Date()
    setSelectedDate(today)
    setDateRange({ start: today, end: today })
    setDateFilterType("shift_current")
    setShiftScope(1)
    setCurrentPage(1)
  }

  const handleSelectedDateChange = (value) => {
    if (!value) {
      resetDateFilter()
      return
    }

    setSelectedDate(parseDateInputValue(value))
  }

  const handleDateRangeChange = (key, value) => {
    if (!value) {
      resetDateFilter()
      return
    }

    setDateRange((currentRange) => ({
      ...currentRange,
      [key]: parseDateInputValue(value),
    }))
  }

  // Fetch delivery orders
  const fetchDeliveryOrders = async (scope = shiftScope, page = currentPage, options = {}) => {
    const { silent = false } = options

    try {
      if (!silent) setLoadingDeliveryOrders(true)
      const skip = (page - 1) * itemsPerPage
      let ordersData = []

      if (dateFilterType === "custom") {
        const specificDay = format(selectedDate, "yyyy-MM-dd'T'HH:mm:ss")
        ordersData = await ordersAPI.getDeliveryOrdersPaginatedSpecificDate(specificDay, skip, itemsPerPage)
      } else if (dateFilterType === "range") {
        const startDate = format(startOfDay(dateRange.start), "yyyy-MM-dd'T'HH:mm:ss")
        const endDate = format(endOfDay(dateRange.end), "yyyy-MM-dd'T'HH:mm:ss")
        ordersData = await ordersAPI.getDeliveryOrdersPaginatedDateRange(startDate, endDate, skip, itemsPerPage)
      } else {
        ordersData = await ordersAPI.getShiftDeliveryOrdersPaginated(scope, skip, itemsPerPage)
      }

      setHasNextPage(ordersData.length === itemsPerPage)
      setDeliveryOrders(ordersData)
    } catch (error) {
      if (silent) return

      console.error('Error fetching delivery orders:', error)
      const responseData = error?.response?.data
      const serverMessage = [
        typeof responseData === "string" ? responseData : "",
        responseData?.message || "",
        responseData?.title || "",
        JSON.stringify(responseData || "")
      ].join(" ")

      if (/enddate\s+must\s+be\s+greater\s+than\s+or\s+equal\s+to\s+startdate/i.test(serverMessage)) {
        toast.error("يجب أن يكون تاريخ النهاية أكبر من أو يساوي تاريخ البداية")
      } else {
        toast.error('فشل في جلب طلبات التوصيل')
      }
    } finally {
      if (!silent) setLoadingDeliveryOrders(false)
    }
  }

  // Fetch tracked drivers
  const fetchTrackedDrivers = async (options = {}) => {
    const { silent = false } = options

    try {
      if (!silent) setLoadingTrackedDrivers(true)
      const driversData = await ordersAPI.getAllDriversTracked()
      setTrackedDrivers(driversData)
    } catch (error) {
      if (silent) return

      console.error('Error fetching tracked drivers:', error)
      toast.error('فشل في جلب بيانات متابعة الطيارين')
    } finally {
      if (!silent) setLoadingTrackedDrivers(false)
    }
  }

  // Fetch dine-in orders
  const fetchDineInOrders = async (scope = shiftScope, page = currentPage, options = {}) => {
    const { silent = false } = options

    try {
      if (!silent) setLoadingDineInOrders(true)
      const skip = (page - 1) * itemsPerPage
      let ordersData = []
      if (dateFilterType === "custom") {
        const specificDay = format(selectedDate, "yyyy-MM-dd'T'HH:mm:ss")
        ordersData = await ordersAPI.getNotDeliveryOrdersPaginatedSpecificDate(3, specificDay, skip, itemsPerPage)
      } else if (dateFilterType === "range") {
        const startDate = format(startOfDay(dateRange.start), "yyyy-MM-dd'T'HH:mm:ss")
        const endDate = format(endOfDay(dateRange.end), "yyyy-MM-dd'T'HH:mm:ss")
        ordersData = await ordersAPI.getNotDeliveryOrdersPaginatedDateRange(3, startDate, endDate, skip, itemsPerPage)
      } else {
        ordersData = await ordersAPI.getShiftNotDeliveryOrdersPaginated(scope, 3, skip, itemsPerPage) // 3 = dine-in
      }
      setHasNextPage(ordersData.length === itemsPerPage)
      setDineInOrders(ordersData)
    } catch (error) {
      if (silent) return

      console.error('Error fetching dine-in orders:', error)
      toast.error('فشل في جلب طلبات الصالة')
    } finally {
      if (!silent) setLoadingDineInOrders(false)
    }
  }

  // Fetch takeaway orders
  const fetchTakeawayOrders = async (scope = shiftScope, page = currentPage, options = {}) => {
    const { silent = false } = options

    try {
      if (!silent) setLoadingTakeawayOrders(true)
      const skip = (page - 1) * itemsPerPage
      let ordersData = []
      if (dateFilterType === "custom") {
        const specificDay = format(selectedDate, "yyyy-MM-dd'T'HH:mm:ss")
        ordersData = await ordersAPI.getNotDeliveryOrdersPaginatedSpecificDate(2, specificDay, skip, itemsPerPage)
      } else if (dateFilterType === "range") {
        const startDate = format(startOfDay(dateRange.start), "yyyy-MM-dd'T'HH:mm:ss")
        const endDate = format(endOfDay(dateRange.end), "yyyy-MM-dd'T'HH:mm:ss")
        ordersData = await ordersAPI.getNotDeliveryOrdersPaginatedDateRange(2, startDate, endDate, skip, itemsPerPage)
      } else {
        ordersData = await ordersAPI.getShiftNotDeliveryOrdersPaginated(scope, 2, skip, itemsPerPage) // 2 = takeaway
      }
      setHasNextPage(ordersData.length === itemsPerPage)
      setTakeawayOrders(ordersData)
    } catch (error) {
      if (silent) return

      console.error('Error fetching takeaway orders:', error)
      toast.error('فشل في جلب طلبات التيك أواي')
    } finally {
      if (!silent) setLoadingTakeawayOrders(false)
    }
  }

  // Fetch drivers for assignment
  const fetchAssignmentDrivers = async () => {
    try {
      setLoadingAssignmentDrivers(true)
      const driversData = await driversAPI.getAllDriversList()
      setAssignmentDrivers(driversData)
    } catch (error) {
      console.error('Error fetching assignment drivers:', error)
      toast.error('فشل في جلب قائمة الطيارين')
    } finally {
      setLoadingAssignmentDrivers(false)
    }
  }

  const fetchSearchedOrders = async (page = currentPage, options = {}) => {
    if (!debouncedSearchQuery || searchQuery.trim() !== debouncedSearchQuery) return

    const { silent = false } = options
    if (silent && searchRequestInFlight.current) return

    searchAbortController.current?.abort()
    const abortController = new AbortController()
    searchAbortController.current = abortController
    const requestId = ++searchRequestId.current
    searchRequestInFlight.current = true
    try {
      if (!silent) setLoadingSearchOrders(true)
      const skip = (page - 1) * itemsPerPage
      const result = await ordersAPI.searchOrders({
        search: debouncedSearchQuery,
        orderType: typeFilter,
        status: statusFilter,
        skip,
        take: itemsPerPage,
        signal: abortController.signal
      })

      if (requestId !== searchRequestId.current) return
      const items = result?.items || []
      const totalCount = result?.totalCount || 0
      setSearchedOrders(items)
      setHasNextPage(skip + items.length < totalCount)
    } catch (error) {
      if (isCanceledRequest(error)) return
      if (requestId !== searchRequestId.current) return
      if (silent) return

      console.error('Error searching orders:', error)
      toast.error('فشل في البحث عن الطلبات')
      setSearchedOrders([])
      setHasNextPage(false)
    } finally {
      if (requestId === searchRequestId.current) {
        if (searchAbortController.current === abortController) {
          searchAbortController.current = null
        }
        searchRequestInFlight.current = false
        setLoadingSearchOrders(false)
      }
    }
  }

  pollingRefreshRef.current = async () => {
    const refreshOptions = { silent: true }
    const requests = []

    if (activeTab === "orders") {
      if (isSearching) {
        requests.push(fetchSearchedOrders(currentPage, refreshOptions))
      } else if (typeFilter === "delivery") {
        requests.push(fetchDeliveryOrders(shiftScope, currentPage, refreshOptions))
      } else if (typeFilter === "dine_in") {
        requests.push(fetchDineInOrders(shiftScope, currentPage, refreshOptions))
      } else if (typeFilter === "takeaway") {
        requests.push(fetchTakeawayOrders(shiftScope, currentPage, refreshOptions))
      } else if (typeFilter === "all" && isAdminRole) {
        requests.push(
          fetchDeliveryOrders(shiftScope, currentPage, refreshOptions),
          fetchDineInOrders(shiftScope, currentPage, refreshOptions),
          fetchTakeawayOrders(shiftScope, currentPage, refreshOptions)
        )
      }
    }

    if (activeTab === "tracking" && canViewDriverTracking) {
      requests.push(fetchTrackedDrivers(refreshOptions))
    }

    await Promise.all(requests)
  }

  useEffect(() => {
    let requestInFlight = false

    const refreshVisibleData = async () => {
      if (document.visibilityState !== "visible" || requestInFlight) return

      requestInFlight = true
      try {
        await pollingRefreshRef.current?.()
      } finally {
        requestInFlight = false
      }
    }

    const intervalId = window.setInterval(refreshVisibleData, ORDERS_REFRESH_INTERVAL_MS)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshVisibleData()
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  useEffect(() => {
    searchAbortController.current?.abort()
    searchAbortController.current = null
    searchRequestId.current += 1
    searchRequestInFlight.current = false
    setLoadingSearchOrders(false)

    const timer = window.setTimeout(() => {
      setCurrentPage(1)
      setDebouncedSearchQuery(searchQuery.trim())
    }, ORDER_SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    return () => searchAbortController.current?.abort()
  }, [])

  useEffect(() => {
    if (!debouncedSearchQuery) {
      searchAbortController.current?.abort()
      searchAbortController.current = null
      searchRequestId.current += 1
      searchRequestInFlight.current = false
      setSearchedOrders([])
      setLoadingSearchOrders(false)
      return
    }

    fetchSearchedOrders(currentPage)
  }, [debouncedSearchQuery, typeFilter, statusFilter, currentPage])

  // Sync type filter with URL AND Handle Page Changes
  useEffect(() => {
    const requestedType = searchParams.get("type") || "all"
    const type = isOrderTypeAllowedForRole(requestedType)
      ? requestedType
      : getDefaultOrderTypeForRole()

    if (type !== requestedType) {
      const nextParams = new URLSearchParams(searchParams)
      nextParams.set("type", type)
      setSearchParams(nextParams, { replace: true })
      return
    }

    setTypeFilter(type)

    // Auto-switch to orders tab if viewing dine-in or takeaway
    if (type === "dine_in" || type === "takeaway") {
      setActiveTab("orders")
    }

    // Fetch orders based on type for the current page
    if (debouncedSearchQuery) return
    if (type === "delivery") {
      fetchDeliveryOrders(shiftScope, currentPage)
    } else if (type === "dine_in") {
      fetchDineInOrders(shiftScope, currentPage)
    } else if (type === "takeaway") {
      fetchTakeawayOrders(shiftScope, currentPage)
    }
  }, [searchParams, currentPage, shiftScope, normalizedRole, setSearchParams, debouncedSearchQuery])

  // Fetch tracked drivers when tracking tab is active
  useEffect(() => {
    if (activeTab === "tracking" && canViewDriverTracking) {
      fetchTrackedDrivers()
    }
  }, [activeTab, canViewDriverTracking])

  useEffect(() => {
    if (!canViewDriverTracking && activeTab === "tracking") {
      setActiveTab("orders")
    }
  }, [activeTab, canViewDriverTracking])

  // Fetch orders for shift-based filters
  useEffect(() => {
    if (debouncedSearchQuery) return
    if (!isOrderTypeAllowedForRole(typeFilter)) return

    if (typeFilter === "delivery" && (dateFilterType === "shift_current" || dateFilterType === "shift_previous")) {
      fetchDeliveryOrders()
    } else if (typeFilter === "dine_in") {
      fetchDineInOrders()
    } else if (typeFilter === "takeaway") {
      fetchTakeawayOrders()
    }
  }, [typeFilter, shiftScope, dateFilterType, debouncedSearchQuery])

  // Fetch delivery orders for custom/range date filters from backend
  // Removed old date-filter-specific useEffect to prevent double fetching,
  // since the new sync effect + currentPage fetch handles it, combined with the filter resets.
  useEffect(() => {
    if (debouncedSearchQuery) return
    if (!isOrderTypeAllowedForRole(typeFilter)) return
    if (!["delivery", "dine_in", "takeaway"].includes(typeFilter)) return
    if (dateFilterType !== "custom" && dateFilterType !== "range") return

    if (typeFilter === "delivery") {
      fetchDeliveryOrders(shiftScope, currentPage)
    } else if (typeFilter === "dine_in") {
      fetchDineInOrders(shiftScope, currentPage)
    } else if (typeFilter === "takeaway") {
      fetchTakeawayOrders(shiftScope, currentPage)
    }
  }, [dateFilterType, selectedDate, dateRange.start, dateRange.end, debouncedSearchQuery])

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [typeFilter, statusFilter, dateFilterType, selectedDate, dateRange.start, dateRange.end, shiftScope])



  const getPageTitle = () => {
    switch (typeFilter) {
      case "delivery": return "أوردرات الديلفري"
      case "dine_in": return "أوردرات الصالة"
      case "takeaway": return "أوردرات التيك أواي"
      default: return "جميع الأوردرات"
    }
  }

  const filteredOrders = useMemo(() => {
    if (isSearching) {
      return searchedOrders.map(order => ({
        id: order.orderId,
        orderNumber: order.orderNumber,
        shiftId: order.shiftId,
        shiftNumber: order.shiftNumber,
        type: mapSearchOrderType(order.orderTypeId),
        status: mapSearchOrderStatus(order),
        orderStatusId: order.orderStatusId,
        orderStatusName: order.orderStatusName,
        customerId: order.customerId || 0,
        customer: order.customerName,
        phone: order.customerPhone,
        address: order.deliveryAddress,
        locationId: order.locationId || null,
        locationIsMain: order.locationIsMain,
        deliveryZoneId: order.deliveryZoneId || null,
        deliveryZoneName: order.deliveryZoneName || "",
        deliveryFee: order.deliveryFee || 0,
        notes: order.orderNotes || "",
        total: order.totalAmount,
        createdAt: order.createdAt,
        items: normalizeOrderItems(order.orderItems),
        driverName: order.driverName,
        driverId: order.driverId,
        leavedWithDriverAt: order.leavedWithDriverAt,
        arrivedAt: order.arrivedAt
      }))
    }

    // Choose data source based on type filter
    let dataSource = []

    if (typeFilter === "delivery") {
      // Use delivery orders API data
      dataSource = deliveryOrders.map(order => {
        let mappedStatus = order.orderStatus?.toLowerCase() || "pending"

        // Handle specific status mappings
        if (order.orderStatus === "OutForDelivery") {
          mappedStatus = "shipped"
        }

        return {
          id: order.orderId,
          orderNumber: order.orderNumber,
          type: "delivery",
          status: mappedStatus,
          customerId: order.customerId || 0,
          customer: order.customerName,
          phone: order.customerPhone,
          address: order.deliveryAddress,
          locationId: order.locationId || null,
          locationIsMain: order.locationIsMain,
          deliveryZoneId: order.deliveryZoneId || null,
          deliveryZoneName: order.deliveryZoneName || "",
          deliveryFee: order.deliveryFee || 0,
          notes: order.orderNotes || "",
          total: order.totalAmount,
          createdAt: order.createdAt,
          items: normalizeOrderItems(order.orderItems),
          driverName: order.driverName,
          driverId: order.driverId, // Include driverId if available in API response
          leavedWithDriverAt: order.leavedWithDriverAt,
          arrivedAt: order.arrivedAt
        }
      })
    } else if (typeFilter === "dine_in") {
      // Use dine-in orders API data
      dataSource = dineInOrders.map(order => ({
        id: order.orderId,
        orderNumber: order.orderNumber,
        type: "dine_in",
        status: order.orderStatusName === "Cancelled" ? "cancelled" : (order.orderStatus?.toLowerCase() || "pending"),
        orderStatusId: order.orderStatusId,
        orderStatusName: order.orderStatusName,
        customer: order.customerName || `طاولة ${order.tableNumber || 'N/A'}`,
        total: order.totalAmount,
        createdAt: order.createdAt,
        notes: order.orderNotes || "",
        items: normalizeOrderItems(order.orderItems),
        tableNumber: order.tableNumber
      }))
    } else if (typeFilter === "takeaway") {
      // Use takeaway orders API data
      dataSource = takeawayOrders.map(order => ({
        id: order.orderId,
        orderNumber: order.orderNumber,
        type: "takeaway",
        status: order.orderStatusName === "Cancelled" ? "cancelled" : (order.orderStatus?.toLowerCase() || "pending"),
        orderStatusId: order.orderStatusId,
        orderStatusName: order.orderStatusName,
        customer: order.customerName || `عميل #${order.customerId || 'N/A'}`,
        phone: order.customerPhone,
        total: order.totalAmount,
        createdAt: order.createdAt,
        notes: order.orderNotes || "",
        items: normalizeOrderItems(order.orderItems)
      }))
    } else {
      dataSource = [
        ...deliveryOrders.map(order => ({
          id: order.orderId,
          orderNumber: order.orderNumber,
          type: "delivery",
          status: order.orderStatus === "OutForDelivery" ? "shipped" : (order.orderStatus?.toLowerCase() || "pending"),
          customerId: order.customerId || 0,
          customer: order.customerName,
          phone: order.customerPhone,
          address: order.deliveryAddress,
          locationId: order.locationId || null,
          locationIsMain: order.locationIsMain,
          deliveryZoneName: order.deliveryZoneName || "",
          deliveryFee: order.deliveryFee || 0,
          deliveryZoneId: order.deliveryZoneId || null,
          notes: order.orderNotes || "",
          total: order.totalAmount,
          createdAt: order.createdAt,
          items: normalizeOrderItems(order.orderItems),
          driverName: order.driverName,
          driverId: order.driverId,
          leavedWithDriverAt: order.leavedWithDriverAt,
          arrivedAt: order.arrivedAt
        })),
        ...dineInOrders.map(order => ({
          id: order.orderId,
          orderNumber: order.orderNumber,
          type: "dine_in",
          status: order.orderStatusName === "Cancelled" ? "cancelled" : (order.orderStatus?.toLowerCase() || "pending"),
          orderStatusId: order.orderStatusId,
          orderStatusName: order.orderStatusName,
          customer: order.customerName || `Table ${order.tableNumber || 'N/A'}`,
          total: order.totalAmount,
          createdAt: order.createdAt,
          notes: order.orderNotes || "",
          items: normalizeOrderItems(order.orderItems),
          tableNumber: order.tableNumber
        })),
        ...takeawayOrders.map(order => ({
          id: order.orderId,
          orderNumber: order.orderNumber,
          type: "takeaway",
          status: order.orderStatusName === "Cancelled" ? "cancelled" : (order.orderStatus?.toLowerCase() || "pending"),
          orderStatusId: order.orderStatusId,
          orderStatusName: order.orderStatusName,
          customer: order.customerName || `Customer #${order.customerId || 'N/A'}`,
          phone: order.customerPhone,
          total: order.totalAmount,
          createdAt: order.createdAt,
          notes: order.orderNotes || "",
          items: normalizeOrderItems(order.orderItems)
        }))
      ]
    }

    return dataSource.filter((order) => {
      const matchesType = typeFilter === "all" || order.type === typeFilter
      const matchesStatus = statusFilter === "all" || order.status === statusFilter
      const matchesSearch = typeFilter === "delivery" || typeFilter === "all"
        ? (order.orderNumber?.includes(searchQuery) ||
          order.customer?.includes(searchQuery) ||
          order.phone?.includes(searchQuery))
        : typeFilter === "takeaway"
          ? (order.orderNumber?.includes(searchQuery) ||
            order.customer?.includes(searchQuery) ||
            order.phone?.includes(searchQuery))
          : order.orderNumber?.includes(searchQuery)

      // Date filtering logic
      const orderDate = new Date(order.createdAt)
      let matchesDate = true

      if (typeFilter === "delivery" && (dateFilterType === "custom" || dateFilterType === "range")) {
        // Delivery custom/range is already filtered from backend endpoints
        matchesDate = true
      } else if (dateFilterType === "custom") {
        matchesDate = isSameDay(orderDate, selectedDate)
      } else if (dateFilterType === "range") {
        matchesDate = isWithinInterval(orderDate, {
          start: startOfDay(dateRange.start),
          end: endOfDay(dateRange.end)
        })
      } else if (dateFilterType === "shift_current" || dateFilterType === "shift_previous") {
        matchesDate = true
      }

      return matchesType && matchesStatus && matchesSearch && matchesDate
    })
  }, [isSearching, searchedOrders, typeFilter, statusFilter, searchQuery, dateFilterType, selectedDate, dateRange, shiftScope, deliveryOrders, dineInOrders, takeawayOrders])

  // Pagination Logic
  // Use server pagination, so filteredOrders IS the paginated items.
  // Local slice is only for 'all' orders fallback.
  const paginatedOrders = useMemo(() => {
    if (!isSearching && typeFilter === "all") {
      return filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
    }
    return filteredOrders
  }, [filteredOrders, currentPage, typeFilter, isSearching])

  const refreshVisibleOrders = () => {
    if (isSearching) return fetchSearchedOrders(currentPage)
    if (typeFilter === "delivery") return fetchDeliveryOrders()
    if (typeFilter === "dine_in") return fetchDineInOrders()
    if (typeFilter === "takeaway") return fetchTakeawayOrders()
  }

  const filteredDriversForAssignment = assignmentDrivers.filter(
    (driver) =>
      driver.name.includes(driverSearchQuery) ||
      driver.phone.includes(driverSearchQuery)
  )

  const normalizeStatusToken = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]/g, "")

  const isTerminalOrderStatus = (order) => {
    const statusTokens = [
      order?.status,
      order?.orderStatus,
      order?.orderStatusName,
      order?.statusName,
    ].map(normalizeStatusToken)

    return (
      Number(order?.orderStatusId) === 4 ||
      Number(order?.orderStatusId) === 5 ||
      statusTokens.includes("delivered") ||
      statusTokens.includes("finished") ||
      statusTokens.includes("canceled") ||
      statusTokens.includes("cancelled") ||
      statusTokens.includes("ملغي")
    )
  }

  const canEditOrder = (order) => {
    if (isTerminalOrderStatus(order)) return false

    if (isCallCenterRole) {
      const status = normalizeStatusToken(order?.status)
      const statusId = Number(order?.orderStatusId)
      const isEditableStatus = statusId === 1 || statusId === 2 ||
        status === "pending" || status === "assigned"

      return order?.type === "delivery" && isEditableStatus
    }

    return isAdminRole
  }

  const getStatusBadge = (rawStatus) => {
    const status = String(rawStatus || "").toLowerCase()
    const normalizedKey = (status === "canceled" || status === "cancelled") ? "cancelled" : status

    const badges = {
      pending: "badge-warning",
      assigned: "badge-info",
      preparing: "badge-info",
      ready: "badge-success",
      shipped: "badge-info",
      delivered: "badge-success",
      cancelled: "bg-red-500/10 text-red-600 font-medium px-2 py-0.5 rounded-full text-xs",
    }
    const labels = {
      pending: "قيد الانتظار",
      assigned: "تم التعيين",
      preparing: "جاري التحضير",
      ready: "جاهز",
      shipped: "مع الطيار",
      delivered: "تم التسليم",
      cancelled: "ملغي",
    }

    // Fallback to standard badge if customized class is missing, but "cancelled" has its explicit Tailwind string above.
    const badgeClass = badges[normalizedKey] || "badge-secondary"
    const isCustomClass = badgeClass.includes(" ") ? badgeClass : `badge ${badgeClass}`

    return <span className={`${isCustomClass} shrink-0 whitespace-nowrap leading-none`}>{labels[normalizedKey] || rawStatus}</span>
  }

  const getDriverStatusLabel = (status) => {
    const labels = {
      "متاح": "متاح",
      "مشغول": "مشغول",
      "غير متصل": "غير متصل",
      available: "متاح",
      busy: "مشغول",
      offline: "غير متصل",
    }
    return labels[status] || status
  }

  const getDriverActiveTasks = (driver) => {
    const assignedOrders = Array.isArray(driver?.assignedOrders) ? driver.assignedOrders : []
    return assignedOrders
      .filter(o => o.driverName && o.status !== "delivered" && o.status !== "pending")
      .map(o => ({
        orderNumber: o.orderNumber,
        customer: o.customerName,
        address: o.deliveryAddress,
        status: o.status === "shipped" ? "على الطريق" : "بانتظار المغادرة"
      }))
  }

  const handleAssignDriver = async (driver) => {
    if (!canManageDelivery) {
      toast.error("غير مصرح لك بتعيين طيار")
      return
    }

    if (selectedOrder) {
      try {
        await ordersAPI.assignDriver(selectedOrder.id, driver.id)
        toast.success(`تم تعيين الطيار ${driver.name}`)
        setShowDriverModal(false)
        setSelectedOrder(null)
        refreshVisibleOrders()
        fetchAssignmentDrivers()
      } catch (error) {
        console.error('Error assigning driver:', error)
        toast.error('فشل في تعيين الطيار')
      }
    }
  }

  const handleEditOrder = (order) => {
    if (!canEditOrder(order)) {
      toast.error("غير مصرح لك بتعديل هذا الطلب في حالته الحالية")
      return
    }

    const editOrderData = {
      id: order.id,
      orderNumber: order.orderNumber,
      orderType: order.type,
      status: order.status,
      orderStatusId: order.orderStatusId,
      customer: {
        id: order.customerId || 0,
        name: order.customer || "",
        phone: order.phone || "",
        phoneNumber: order.phone || "",
        locations: Array.isArray(order.locations)
          ? order.locations
          : (order.locationId ? [{
            id: order.locationId,
            fullAddress: order.address || "",
            deliveryZoneId: order.deliveryZoneId || null,
            isMain: order.locationIsMain !== false
          }] : []),
        location: {
          id: order.locationId || null,
          fullAddress: order.address || "",
          street: order.address || "",
          city: order.address || "",
          home: order.address || "",
          deliveryZoneId: order.deliveryZoneId || null,
        },
        deliveryZoneId: order.deliveryZoneId || null,
      },
      customerId: order.customerId || 0,
      locationId: order.locationId || null,
      phone: order.phone || "",
      items: order.items || [],
      notes: order.notes || "",
      totalAmount: order.total || order.totalAmount || 0,
      deliveryZoneId: order.deliveryZoneId || null,
      deliveryAddress: order.address || "",
    }

    sessionStorage.setItem("editOrderData", JSON.stringify(editOrderData))
    navigate("/dashboard/new-order?edit=true")
  }

  const handleCancelOrder = async (order) => {
    if (!canDeleteOrder) {
      toast.error("غير مصرح لك بإلغاء الطلب")
      return
    }

    const reason = window.prompt("اكتب سبب إلغاء الطلب:")
    if (reason === null) return
    if (!reason.trim()) {
      toast.error("يرجى كتابة سبب الإلغاء")
      return
    }

    try {
      await ordersAPI.cancelOrder(order.id, reason.trim())
      toast.success("تم إلغاء الطلب بنجاح")

      refreshVisibleOrders()
    } catch (error) {
      console.error("Error canceling order:", error)
      toast.error("فشل في إلغاء الطلب")
    }
  }

  const renderTopCardActions = (order) => {
    if (isTerminalOrderStatus(order)) return null

    const showEditAction = canEditOrder(order)
    if (!showEditAction && !canDeleteOrder) return null

    return (
      <div className="flex items-center gap-1 shrink-0">
        {showEditAction && (
          <button
            onClick={(e) => { e.stopPropagation(); handleEditOrder(order) }}
            className="p-1.5 bg-amber-500/15 text-amber-600 rounded-lg hover:bg-amber-500/25 transition-colors duration-200"
            title="تعديل الطلب"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
        )}
        {canDeleteOrder && (
          <button
            onClick={(e) => { e.stopPropagation(); handleCancelOrder(order) }}
            className="p-1.5 bg-red-500/15 text-red-500 rounded-lg hover:bg-red-500/25 transition-colors duration-200"
            title="إلغاء الطلب"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    )
  }

  const renderActionButtons = (order) => {
    if (!canManageDelivery || order.type !== "delivery") return null

    if (order.type === "delivery") {
      switch (order.status) {
        case "pending":
          return (
            <button
              onClick={() => {
                setSelectedOrder(order)
                fetchAssignmentDrivers()
                setShowDriverModal(true)
              }}
              className="btn-primary text-sm whitespace-nowrap"
            >
              تعيين طيار
            </button>
          )
        case "assigned":
          return (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setSelectedOrder(order)
                  fetchAssignmentDrivers()
                  setShowDriverModal(true)
                }}
                className="btn-secondary text-sm whitespace-nowrap"
              >
                تغيير الطيار
              </button>
              <button
                onClick={() => handleExitClick(order)}
                className="btn-primary text-sm whitespace-nowrap flex items-center gap-1"
              >
                <Truck className="w-4 h-4" />
                تم الخروج
              </button>
            </div>
          )
        case "shipped":
          return (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setSelectedOrder(order)
                  fetchAssignmentDrivers()
                  setShowDriverModal(true)
                }}
                className="btn-secondary text-sm whitespace-nowrap"
              >
                تغيير الطيار
              </button>
              <button
                onClick={() => handleDeliveryClick(order)}
                className="btn-primary text-sm whitespace-nowrap flex items-center gap-1"
              >
                <Check className="w-4 h-4" />
                تم التسليم
              </button>
            </div>
          )
        case "delivered":
          return (
            <button
              onClick={() => {
                setSelectedOrder(order)
                fetchAssignmentDrivers()
                setShowDriverModal(true)
              }}
              className="btn-secondary text-sm whitespace-nowrap"
            >
              تصحيح الطيار
            </button>
          )
        default:
          return null
      }
    } else {
      return null
    }
  }

  const handleOpenTimeModal = (orderId, type, currentValue) => {
    setEditingTime({ orderId, type, value: currentValue ? format(new Date(currentValue), "yyyy-MM-dd'T'HH:mm") : format(new Date(), "yyyy-MM-dd'T'HH:mm") })
    setShowTimeModal(true)
  }

  const handleSaveTime = () => {
    const { orderId, type, value } = editingTime
    updateOrderTime(orderId, type, new Date(value).toISOString())
    toast.success("تم تحديث الوقت بنجاح")
    setShowTimeModal(false)
  }

  const toggleDriverExpand = (driverId) => {
    setExpandedDrivers(prev =>
      prev.includes(driverId)
        ? prev.filter(id => id !== driverId)
        : [...prev, driverId]
    )
  }

  const toggleOrderItemsExpand = (orderId) => {
    setExpandedOrderItems(prev =>
      prev.includes(orderId)
        ? prev.filter(id => id !== orderId)
        : [...prev, orderId]
    )
  }

  const handleExitClick = async (order) => {
    try {
      if (!order.driverName) {
        // If no driver assigned, just mark as out for delivery without driverId
        await ordersAPI.markOrderOutForDelivery(order.id, 0)
        toast.success("تم خروج الطلب مع الطيار")
        refreshVisibleOrders()
        return
      }

      // Use driverId directly from the order data
      const driverId = order.driverId || 0

      const otherAssignedOrders = filteredOrders.filter(o =>
        o.type === "delivery" &&
        Number(o.driverId) === Number(driverId) &&
        o.status === "assigned" &&
        o.id !== order.id
      )

      if (otherAssignedOrders.length > 0) {
        setBulkExitDriver({ name: order.driverName, id: driverId })
        const allOrders = [order, ...otherAssignedOrders]
        setBulkExitOrders(allOrders)
        setSelectedExitIds(new Set(allOrders.map(item => item.id)))
        setShowBulkExitModal(true)
      } else {
        await ordersAPI.markOrderOutForDelivery(order.id, driverId)
        toast.success("تم خروج الطلب مع الطيار")
        refreshVisibleOrders()
      }
    } catch (error) {
      console.error('Error marking order out for delivery:', error)
      toast.error('فشل في خروج الطلب')
    }
  }

  const handleBulkExitConfirm = async () => {
    try {
      const orderIds = Array.from(selectedExitIds)
      await ordersAPI.markOrderOutForDelivery(orderIds, bulkExitDriver.id || 0)
      toast.success(`تم خروج ${selectedExitIds.size} طلب مع الطيار ${bulkExitDriver.name}`)
      setShowBulkExitModal(false)
      setBulkExitDriver(null)
      setSelectedExitIds(new Set())
      setBulkExitOrders([])
      refreshVisibleOrders()
    } catch (error) {
      console.error('Error marking orders out for delivery:', error)
      toast.error('فشل في خروج الطلبات')
    }
  }

  const handleDeliveryClick = async (order) => {
    try {
      if (!order.driverName) {
        // If no driver assigned, mark as delivered without driverId
        await ordersAPI.markOrderDelivered(order.id, 0)
        toast.success("تم تسليم الطلب")
        refreshVisibleOrders()
        return
      }

      // Find driverId from order data first, then from assignment drivers
      let driverId = order.driverId || 0

      if (!driverId && order.driverName) {
        const driver = assignmentDrivers.find(d => d.name === order.driverName)
        driverId = driver ? driver.id : 0
      }

      const otherShippedOrders = filteredOrders.filter(o =>
        o.type === "delivery" &&
        Number(o.driverId) === Number(driverId) &&
        o.status === "shipped" &&
        o.id !== order.id
      )

      if (otherShippedOrders.length > 0) {
        setBulkDeliveryDriver({ name: order.driverName, id: driverId })
        const allOrders = [order, ...otherShippedOrders]
        setBulkDeliveryOrders(allOrders)
        setSelectedDeliveryIds(new Set(allOrders.map(item => item.id)))
        setShowBulkDeliveryModal(true)
      } else {
        await ordersAPI.markOrderDelivered(order.id, driverId)
        toast.success("تم تسليم الطلب")
        refreshVisibleOrders()
      }
    } catch (error) {
      console.error('Error marking order as delivered:', error)
      toast.error('فشل في تسليم الطلب')
    }
  }

  const handleBulkDeliveryConfirm = async () => {
    try {
      const orderIds = Array.from(selectedDeliveryIds)
      await ordersAPI.markOrderDelivered(orderIds, bulkDeliveryDriver.id || 0)
      toast.success(`تم تسليم ${selectedDeliveryIds.size} طلب بواسطة الطيار ${bulkDeliveryDriver.name}`)
      setShowBulkDeliveryModal(false)
      setBulkDeliveryDriver(null)
      setSelectedDeliveryIds(new Set())
      setBulkDeliveryOrders([])
      refreshVisibleOrders()
    } catch (error) {
      console.error('Error marking orders as delivered:', error)
      toast.error('فشل في تسليم الطلبات')
    }
  }

  return (
    <div className="p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">{getPageTitle()}</h1>
        <p className="text-foreground mt-1">إدارة ومتابعة {typeFilter === "all" ? "جميع الطلبات" : getPageTitle()}</p>
      </div>

      {/* View Tabs */}
      {(typeFilter === "delivery" || typeFilter === "all") && (
        <div className="flex bg-card-hover rounded-xl p-1 mb-6 w-fit shadow-inner border border-border/50">
          <button
            onClick={() => setActiveTab("orders")}
            className={`flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === "orders" ? "bg-primary text-background shadow-md" : "text-foreground opacity-70 hover:opacity-100 hover:bg-border/30"}`}
          >
            <ShoppingCart className="w-4 h-4" />
            الطلبات
          </button>
          {canViewDriverTracking && (
            <button
              onClick={() => setActiveTab("tracking")}
              className={`flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === "tracking" ? "bg-primary text-background shadow-md" : "text-foreground opacity-70 hover:opacity-100 hover:bg-border/30"}`}
            >
              <MapPin className="w-4 h-4" />
              متابعة الطيارين
            </button>
          )}
        </div>
      )}

      {activeTab === "orders" ? (
        <>
          {/* Filters */}
          <div className="card mb-6">
            <div className="flex flex-wrap items-center gap-4">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground" />
                <input
                  type="text"
                  placeholder={typeFilter === "delivery" || typeFilter === "all" ? "بحث برقم الطلب أو اسم العميل..." : "بحث برقم الطلب..."}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pr-10"
                />
              </div>

              <div className="flex items-center gap-4">
                {/* Status Filter */}
                {typeFilter !== "dine_in" && typeFilter !== "takeaway" && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-foreground opacity-70">الحالة:</span>
                    <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-auto min-w-[150px]">
                      {(orderStatuses[typeFilter] || orderStatuses.all).map((status) => (
                        <option key={status.value} value={status.value}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Date Filter Row */}
            <div className="flex flex-wrap items-center gap-4 mt-4 pt-4 border-t border-border">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setDateFilterType("shift_current")
                    setShiftScope(1)
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${dateFilterType === "shift_current"
                    ? "bg-primary text-background"
                    : "bg-card-hover text-foreground hover:text-foreground"
                    }`}
                >
                  الوردية الحالية
                </button>
                <button
                  onClick={() => {
                    setDateFilterType("shift_previous")
                    setShiftScope(0)
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${dateFilterType === "shift_previous"
                    ? "bg-primary text-background"
                    : "bg-card-hover text-foreground hover:text-foreground"
                    }`}
                >
                  الوردية السابقة
                </button>
                <button
                  onClick={() => setDateFilterType("custom")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${dateFilterType === "custom"
                    ? "bg-primary text-background"
                    : "bg-card-hover text-foreground hover:text-foreground"
                    }`}
                >
                  تاريخ معين
                </button>
                <button
                  onClick={() => setDateFilterType("range")}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${dateFilterType === "range"
                    ? "bg-primary text-background"
                    : "bg-card-hover text-foreground hover:text-foreground"
                    }`}
                >
                  فترة زمنية
                </button>
              </div>

              <div className="flex items-center gap-3">
                {dateFilterType === "custom" && (
                  <div className="flex items-center gap-2 bg-card-hover px-3 py-2 rounded-lg border border-border">
                    <Calendar className="w-4 h-4 text-primary" />
                    <input
                      type="date"
                      value={format(selectedDate, "yyyy-MM-dd")}
                      onChange={(e) => handleSelectedDateChange(e.target.value)}
                      className="bg-transparent border-none text-sm text-foreground focus:ring-0"
                    />
                  </div>
                )}

                {dateFilterType === "range" && (
                  <div className="flex items-center gap-2 bg-card-hover px-3 py-2 rounded-lg border border-border">
                    <Calendar className="w-4 h-4 text-primary" />
                    <input
                      type="date"
                      value={format(dateRange.start, "yyyy-MM-dd")}
                      onChange={(e) => handleDateRangeChange("start", e.target.value)}
                      className="bg-transparent border-none text-sm text-foreground focus:ring-0"
                    />
                    <span className="text-foreground text-xs">إلى</span>
                    <input
                      type="date"
                      value={format(dateRange.end, "yyyy-MM-dd")}
                      onChange={(e) => handleDateRangeChange("end", e.target.value)}
                      className="bg-transparent border-none text-sm text-foreground focus:ring-0"
                    />
                  </div>
                )}

                {dateFilterType !== "shift_current" && dateFilterType !== "shift_previous" && (
                  <span className="text-sm text-foreground opacity-70">
                    {dateFilterType === "custom"
                      ? format(selectedDate, "EEEE, d MMMM yyyy", { locale: ar })
                      : `من ${format(dateRange.start, "d MMM", { locale: ar })} إلى ${format(dateRange.end, "d MMM", { locale: ar })}`
                    }
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Orders Grid */}
          {(isSearching
            ? loadingSearchOrders
            : (loadingDeliveryOrders && typeFilter === "delivery") ||
              (loadingDineInOrders && typeFilter === "dine_in") ||
              (loadingTakeawayOrders && typeFilter === "takeaway")) ? (
            <div className="card text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-lg text-foreground">
                جاري تحميل {typeFilter === "delivery" ? "طلبات التوصيل" :
                  typeFilter === "dine_in" ? "طلبات الصالة" :
                    "طلبات التيك أواي"}...
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-stretch gap-4">
              {paginatedOrders.map((order) => {
                const orderItems = Array.isArray(order.items) ? order.items : []
                const hasExtraItems = orderItems.length > 2
                const isItemsExpanded = expandedOrderItems.includes(order.id)
                const visibleItems = hasExtraItems && !isItemsExpanded ? orderItems.slice(0, 2) : orderItems

                if (order.type === "delivery") {
                  return (
                    <div key={order.id} className={`${orderCardShellClass} card card-hover min-w-0`}>
                      {/* Header: Order number + status + actions */}
                      <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <h3 className="max-w-full truncate font-semibold text-foreground">{order.orderNumber}</h3>
                          {order.shiftNumber && (
                            <span className="text-[11px] font-medium text-foreground/60">
                              وردية {order.shiftNumber}
                            </span>
                          )}
                          {getStatusBadge(order.status)}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {renderTopCardActions(order)}
                        </div>
                      </div>

                      {/* Customer info - condensed */}
                      <div className="mb-4">
                        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-foreground">
                          <User className="w-4 h-4 text-foreground/50 flex-shrink-0" />
                          <span className="min-w-0 flex-1 break-words font-medium">{order.customer}</span>
                          <span className="text-foreground/30">•</span>
                          <span className="text-foreground/70 flex-shrink-0" dir="ltr">{order.phone}</span>
                        </div>
                        {order.address && (
                          <div className="flex min-w-0 items-start gap-2 text-sm text-foreground">
                            <MapPin className="w-3 h-3 flex-shrink-0 mt-0.5" />
                            <span className="min-w-0 break-words">{order.address}</span>
                          </div>
                        )}
                        {(order.deliveryZoneName || order.deliveryFee) && (
                          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-foreground/70">
                            {order.deliveryZoneName && <span>{order.deliveryZoneName}</span>}
                            {order.deliveryFee ? <span>{order.deliveryFee} {CURRENCY_LABEL}</span> : null}
                          </div>
                        )}
                      </div>

                      {/* Timeline strip - horizontal */}
                      <div className="mb-4 flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-border/30 bg-card-hover/60 px-2 py-1.5">
                        <div className="flex shrink-0 items-center gap-2 text-xs text-foreground">
                          <Clock className="w-4 h-4 text-primary" />
                          <span>{format(new Date(order.createdAt), "h:mm a", { locale: ar })}</span>
                        </div>
                        <span className="text-foreground/25 text-xs">→</span>
                        <div className="flex shrink-0 items-center gap-2 text-xs text-foreground">
                          <Truck className="w-4 h-4 text-info" />
                          <span>{order.leavedWithDriverAt ? format(new Date(order.leavedWithDriverAt), "h:mm a", { locale: ar }) : "---"}</span>
                        </div>
                        <span className="text-foreground/25 text-xs">→</span>
                        <div className="flex shrink-0 items-center gap-2 text-xs text-foreground">
                          <Check className="w-4 h-4 text-success" />
                          <span>{order.arrivedAt ? format(new Date(order.arrivedAt), "h:mm a", { locale: ar }) : "---"}</span>
                        </div>
                      </div>

                      {/* Items - show first 2, collapse extras */}
                      <div className="mb-4">
                        <div className="space-y-1 min-w-0">
                          {visibleItems.map((item, idx) => (
                            <div key={idx} className="flex min-w-0 justify-between gap-2 text-sm">
                              <span className="ml-2 min-w-0 break-words text-foreground/80">
                                {item.name} × {item.quantity}
                              </span>
                              <span className="text-foreground/60 flex-shrink-0">{getOrderItemLineTotal(item)} ج.م</span>
                            </div>
                          ))}
                        </div>
                        {orderItems.some((item) => item.notes || item.addOns?.length > 0) && (
                          <div className="mt-2 space-y-1 rounded-lg bg-card-hover/50 p-2 text-[11px]">
                            {orderItems.map((item, idx) => (
                              <OrderItemDetails key={`${order.id}-details-${idx}`} item={item} />
                            ))}
                          </div>
                        )}
                        {hasExtraItems && (
                          <button
                            type="button"
                            onClick={() => toggleOrderItemsExpand(order.id)}
                            className="flex items-center gap-1 mt-2 text-xs font-bold text-primary"
                          >
                            <span>{isItemsExpanded ? "إخفاء" : `+${orderItems.length - 2} منتجات أخرى`}</span>
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isItemsExpanded ? "rotate-180" : ""}`} />
                          </button>
                        )}
                      </div>

                      {/* Notes indicator */}
                      {order.notes && (
                        <div className="text-xs text-amber-600 bg-amber-500/10 px-2 py-1 rounded-md mb-4 truncate">
                          📝 {order.notes}
                        </div>
                      )}

                      {/* Footer: total + driver + action */}
                      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-t border-border/40 pt-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <p className="text-lg font-bold text-primary">{order.total} ج.م</p>
                        </div>
                        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                          {order.driverName && (
                            <div className="flex min-w-0 max-w-full items-center gap-1 rounded-md bg-success/10 px-2 py-1 text-xs text-success">
                              <Truck className="w-3 h-3" />
                              <span className="font-medium truncate max-w-[120px]">{order.driverName}</span>
                            </div>
                          )}
                          {renderActionButtons(order)}
                        </div>
                      </div>
                    </div>
                  )
                }

                return (
                  <div key={order.id} className={`${orderCardShellClass} card card-hover min-w-0`}>
                    <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div
                          className={`shrink-0 p-2 rounded-lg ${order.type === "dine_in"
                            ? "bg-success/20 text-success"
                            : "bg-warning/20 text-warning"
                            }`}
                        >
                          {order.type === "dine_in" ? (
                            <Users className="w-5 h-5" />
                          ) : (
                            <ShoppingCart className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <h3 className="max-w-full truncate font-semibold text-foreground">{order.orderNumber}</h3>
                            {order.shiftNumber && (
                              <span className="text-[11px] font-medium text-foreground/60">
                                وردية {order.shiftNumber}
                              </span>
                            )}
                            {getStatusBadge(order.status)}
                          </div>
                          <p className="truncate text-xs text-foreground">
                            {order.type === "dine_in" ? "صالة" : "تيك أواي"}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {renderTopCardActions(order)}
                      </div>
                    </div>

                    <div className="bg-card-hover/50 rounded-lg p-3 mb-4 space-y-2 border border-border/50">
                      <div className="flex items-center justify-between group">
                        <div className="flex items-center gap-2 text-xs text-foreground">
                          <Clock className="w-4 h-4 text-primary" />
                          <span className="font-medium">طلب:</span>
                          <span>{format(new Date(order.createdAt), "hh:mm a", { locale: ar })}</span>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-border pt-3 mb-4">
                      <p className="text-xs text-foreground mb-2">المنتجات:</p>
                      <div className="space-y-1 min-w-0">
                        {visibleItems.map((item, idx) => (
                          <div key={idx} className="flex min-w-0 justify-between gap-2 text-sm">
                            <span className="ml-2 min-w-0 break-words text-foreground/80">
                              {item.name} × {item.quantity}
                            </span>
                            <span className="text-foreground/60 flex-shrink-0">{getOrderItemLineTotal(item)} ج.م</span>
                          </div>
                        ))}
                      </div>
                      {orderItems.some((item) => item.notes || item.addOns?.length > 0) && (
                        <div className="mt-2 space-y-1 rounded-lg bg-card-hover/50 p-2 text-[11px]">
                          {orderItems.map((item, idx) => (
                            <OrderItemDetails key={`${order.id}-details-${idx}`} item={item} />
                          ))}
                        </div>
                      )}
                      {hasExtraItems && (
                        <button
                          type="button"
                          onClick={() => toggleOrderItemsExpand(order.id)}
                          className="flex items-center gap-1 mt-2 text-xs font-bold text-primary"
                        >
                          <span>{isItemsExpanded ? "إخفاء" : `+${orderItems.length - 2} منتجات أخرى`}</span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isItemsExpanded ? "rotate-180" : ""}`} />
                        </button>
                      )}
                    </div>

                    {order.notes && (
                      <div className="mb-4 break-words rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-600">
                        <span className="font-semibold">ملاحظات الطلب:</span> {order.notes}
                      </div>
                    )}

                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-t border-border pt-3">
                      <div>
                        <p className="text-lg font-bold text-primary">{order.total} ج.م</p>
                      </div>

                      <div className="flex min-w-0 flex-wrap justify-end gap-2">
                        {renderActionButtons(order)}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Pagination Controls */}
          {filteredOrders.length > 0 && (
            <div className="flex justify-center items-center gap-4 mt-8 mb-4">
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="btn-secondary px-4 py-2 disabled:opacity-50 flex items-center gap-2 rounded-lg bg-card-hover border border-border"
              >
                <ChevronRight className="w-4 h-4" />
                السابق
              </button>

              <div className="text-sm font-bold text-foreground bg-primary/10 px-4 py-2 rounded-lg text-primary">
                صفحة {currentPage}
              </div>

              <button
                onClick={() => setCurrentPage(prev => prev + 1)}
                disabled={isSearching
                  ? !hasNextPage
                  : (typeFilter !== "all" ? !hasNextPage : (Math.ceil(filteredOrders.length / itemsPerPage) <= currentPage))}
                className="btn-secondary px-4 py-2 disabled:opacity-50 flex items-center gap-2 rounded-lg bg-card-hover border border-border"
              >
                التالي
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}
          {filteredOrders.length === 0 &&
            !loadingDeliveryOrders &&
            !loadingDineInOrders &&
            !loadingTakeawayOrders &&
            !loadingSearchOrders && (
              <div className="card text-center py-12">
                <ShoppingCart className="w-16 h-16 mx-auto text-foreground mb-4" />
                <p className="text-lg text-foreground">لا توجد طلبات</p>
                <p className="text-foreground">لم يتم العثور على طلبات تطابق معايير البحث</p>
              </div>
            )}

          {/* Assign Driver Modal */}
          <Modal
            isOpen={showDriverModal}
            onClose={() => {
              setShowDriverModal(false)
              setSelectedOrder(null)
            }}
            title="تعيين طيار"
          >
            <div className="space-y-4">
              {/* Driver Search */}
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground opacity-50" />
                <input
                  type="text"
                  placeholder="بحث عن طيار..."
                  value={driverSearchQuery}
                  onChange={(e) => setDriverSearchQuery(e.target.value)}
                  className="input-field pr-10 py-2 text-sm"
                />
              </div>

              <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                {loadingAssignmentDrivers ? (
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                    <p className="text-foreground opacity-70">جاري تحميل الطيارين...</p>
                  </div>
                ) : filteredDriversForAssignment.length > 0 ? (
                  filteredDriversForAssignment.map((driver) => {
                    const activeTasks = getDriverActiveTasks(driver)
                    return (
                      <button
                        key={driver.id}
                        onClick={() => handleAssignDriver(driver)}
                        className="w-full flex flex-col p-3 rounded-xl bg-card-hover hover:bg-primary/10 border border-border/50 hover:border-primary/30 transition-all group gap-2"
                      >
                        <div className="w-full flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                              <Truck className="w-5 h-5" />
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-sm text-foreground">{driver.name}</p>
                              <p className="text-[10px] text-foreground opacity-60 font-semibold" dir="ltr">
                                {driver.phone}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className={`text-[10px] font-bold px-2 py-1 rounded-md ${driver.driverStatus === 'متاح' || driver.driverStatus === 'available'
                              ? 'bg-success/10 text-success'
                              : driver.driverStatus === 'مشغول' || driver.driverStatus === 'busy'
                                ? 'bg-warning/10 text-warning'
                                : 'bg-muted/10 text-foreground opacity-60'
                              }`}>
                              {getDriverStatusLabel(driver.driverStatus)}
                            </span>
                            {activeTasks.length > 0 && (
                              <span className="text-[9px] font-bold opacity-50 uppercase">{activeTasks.length} أوردرات نشطة</span>
                            )}
                          </div>
                        </div>

                        {activeTasks.length > 0 && (
                          <div className="w-full space-y-2">
                            {activeTasks.map((task, idx) => (
                              <div key={idx} className="w-full bg-background/50 rounded-lg p-2 text-right border border-border/30">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-[10px] font-bold text-foreground">{task.orderNumber}</span>
                                  <span className="text-[10px] font-bold text-primary">{task.status}</span>
                                </div>
                                <p className="text-[10px] text-foreground opacity-70 truncate">
                                  {task.customer} {task.address ? ` - ${task.address}` : ''}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </button>
                    )
                  })
                ) : (
                  <div className="text-center py-8 bg-card-hover/30 rounded-xl border-dashed border-2 border-border/50">
                    <Truck className="w-10 h-10 mx-auto text-foreground opacity-20 mb-2" />
                    <p className="text-sm font-bold text-foreground opacity-50">لا يوجد نتيجة للبحث</p>
                  </div>
                )}
              </div>
            </div>
          </Modal>

          {/* Edit Time Modal */}
          <Modal
            isOpen={showTimeModal}
            onClose={() => setShowTimeModal(false)}
            title="تعديل الوقت"
          >
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  {editingTime.type === "createdAt" ? "وقت الطلب" : editingTime.type === "outAt" ? "وقت الخروج" : "وقت الرجوع"}
                </label>
                <input
                  type="datetime-local"
                  value={editingTime.value}
                  onChange={(e) => setEditingTime({ ...editingTime, value: e.target.value })}
                  className="input-field"
                />
              </div>
              <button onClick={handleSaveTime} className="btn-primary w-full py-2">
                حفظ التغييرات
              </button>
            </div>
          </Modal>
        </>
      ) : (
        <div className="space-y-6">
          {/* Driver Tracking Filters */}
          <div className="card mb-6">
            <div className="relative w-full md:w-80">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground opacity-50" />
              <input
                type="text"
                placeholder="بحث عن طيار..."
                value={driverSearchQuery}
                onChange={(e) => setDriverSearchQuery(e.target.value)}
                className="input-field pr-10 py-2 shadow-sm"
              />
            </div>
          </div>

          {/* Drivers Tracking Grid */}
          <div className="grid grid-cols-1 gap-4">
            {trackedDrivers
              .filter(driver =>
                driver.driverName.toLowerCase().includes(driverSearchQuery.toLowerCase()) ||
                driver.phone.includes(driverSearchQuery)
              )
              .map((driver) => {
                const activeOrders = (Array.isArray(driver.assignedOrders) ? driver.assignedOrders : [])
                  .filter(order => order.orderStatusName !== "Delivered")
                const isExpanded = expandedDrivers.includes(driver.id)
                const oldestActiveOrder = activeOrders.reduce((oldestOrder, currentOrder) => {
                  if (!oldestOrder) return currentOrder

                  return new Date(currentOrder.createdAt).getTime() < new Date(oldestOrder.createdAt).getTime()
                    ? currentOrder
                    : oldestOrder
                }, null)

                const displayStatus = driver.driverStatusName
                const statusColorClass = driver.driverStatusName === "متاح"
                  ? 'bg-success/10 text-success'
                  : driver.driverStatusName === "مشغول"
                    ? 'bg-warning/10 text-warning'
                    : 'bg-danger/10 text-danger'

                return (
                  <div key={driver.id} className="card border border-border/50 p-4 rounded-2xl overflow-hidden transition-all duration-300">
                    {/* Driver Summary Bar */}
                    <div
                      onClick={() => activeOrders.length > 0 && toggleDriverExpand(driver.id)}
                      className={`flex items-center justify-between ${activeOrders.length > 0 ? 'cursor-pointer hover:opacity-80' : ''}`}
                    >
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-sm ${driver.driverStatusName === "متاح"
                          ? "bg-success/20 text-success"
                          : driver.driverStatusName === "مشغول"
                            ? "bg-warning/20 text-warning"
                            : "bg-muted/20 text-foreground"
                          }`}>
                          <Truck className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-foreground">{driver.driverName}</h3>
                          <p className="text-sm text-foreground opacity-70">{driver.phone}</p>
                          <div className="flex items-center gap-3 text-xs font-semibold text-foreground opacity-60">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] ${statusColorClass}`}>
                              {displayStatus}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        {activeOrders.length > 0 && (
                          <div className="hidden sm:flex items-center gap-3">
                            <div className="min-w-[96px] rounded-xl border border-border/50 bg-background/60 px-3 py-2 text-right">
                              <p className="text-[10px] font-bold opacity-60">طلبات نشطة</p>
                              <p className="text-lg font-bold text-primary">{activeOrders.length}</p>
                            </div>
                            {oldestActiveOrder && (
                              <div className="min-w-[132px] rounded-xl border border-border/50 bg-background/60 px-3 py-2 text-right">
                                <p className="text-[10px] font-bold opacity-60">منذ إنشاء أقدم طلب</p>
                                <OrderTimer
                                  createdAt={oldestActiveOrder.orderStatusName === "OutForDelivery"
                                    ? (oldestActiveOrder.leavedWithDriverAt || oldestActiveOrder.createdAt)
                                    : oldestActiveOrder.createdAt}
                                  status={oldestActiveOrder.orderStatusName === "OutForDelivery" ? "shipped" : "assigned"}
                                  live
                                />
                              </div>
                            )}
                          </div>
                        )}
                        {activeOrders.length > 0 && (
                          <div className={`p-2 rounded-lg bg-card-hover transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                            <ChevronDown className="w-5 h-5 text-foreground opacity-50" />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Collapsible Orders Detail Section */}
                    {isExpanded && activeOrders.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-border/50 space-y-4 animate-in slide-in-from-top-2 duration-300">
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                          {activeOrders.map((order) => {
                            const orderItems = normalizeOrderItems(order.orderItems)
                            const hasExtraItems = orderItems.length > 2
                            const isItemsExpanded = expandedOrderItems.includes(order.id)
                            const visibleItems = hasExtraItems && !isItemsExpanded ? orderItems.slice(0, 2) : orderItems
                            const totalQuantity = orderItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)

                            return (
                              <div key={order.id} className="rounded-2xl border border-border/60 bg-background/70 p-4 shadow-sm transition-all duration-300 hover:border-primary/30 hover:shadow-md">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <span className="text-sm font-bold text-primary">{order.orderNumber}</span>
                                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-bold">
                                      <span className={`rounded-full px-2.5 py-1 ${order.orderStatusName === 'OutForDelivery' ? 'bg-info/10 text-info' : 'bg-warning/10 text-warning'}`}>
                                        {order.orderStatusName === 'OutForDelivery' ? 'على الطريق' : 'بانتظار المغادرة'}
                                      </span>
                                      <span className="rounded-full bg-card-hover px-2.5 py-1 text-foreground/70">
                                        {orderItems.length} أصناف
                                      </span>
                                      <span className="rounded-full bg-card-hover px-2.5 py-1 text-foreground/70">
                                        الكمية {totalQuantity}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="rounded-xl border border-primary/10 bg-primary/5 px-3 py-2 text-right">
                                    <p className="text-[10px] font-bold text-foreground/60">منذ الطلب</p>
                                    <OrderTimer
                                      createdAt={order.orderStatusName === 'OutForDelivery'
                                        ? (order.leavedWithDriverAt || order.createdAt)
                                        : order.createdAt}
                                      status={order.orderStatusName === 'OutForDelivery' ? 'shipped' : 'assigned'}
                                      live
                                    />
                                  </div>
                                </div>

                                <div className="mt-4 grid gap-3 rounded-2xl bg-card-hover/40 p-3 text-xs">
                                  <p className="font-bold flex items-center gap-2"><User className="w-3.5 h-3.5 opacity-50" /> {order.customerName}</p>
                                  <p className="font-medium opacity-70 flex items-center gap-2"><Phone className="w-3.5 h-3.5 opacity-50" /> <span dir="ltr">{order.customerPhone}</span></p>
                                  {order.deliveryAddress && <p className="opacity-70 flex items-start gap-2"><MapPin className="w-3.5 h-3.5 opacity-50 mt-0.5 shrink-0" /> <span className="flex-1 leading-relaxed">{order.deliveryAddress}</span></p>}
                                </div>

                                <div className="mt-4 rounded-2xl border border-border/40 bg-background/50 p-3">
                                  <div className="flex items-center justify-between gap-3">
                                    <div>
                                      <p className="text-xs font-bold text-foreground/70">المنتجات</p>
                                      <p className="text-[11px] text-foreground/50">عرض سريع لمحتويات الطلب</p>
                                    </div>
                                    {hasExtraItems && (
                                      <button
                                        type="button"
                                        onClick={() => toggleOrderItemsExpand(order.id)}
                                        className="flex items-center gap-1 rounded-lg border border-border/60 px-2 py-1 text-[11px] font-bold text-foreground/70 transition-colors hover:border-primary/30 hover:text-primary"
                                        aria-expanded={isItemsExpanded}
                                      >
                                        {isItemsExpanded ? "إخفاء" : `+${orderItems.length - 2}`}
                                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isItemsExpanded ? 'rotate-180' : ''}`} />
                                      </button>
                                    )}
                                  </div>

                                  <div className="mt-3 space-y-2">
                                    {visibleItems.map((item, idx) => (
                                      <div key={`${order.id}-${idx}`} className="flex items-center justify-between gap-3 rounded-xl bg-card-hover/50 px-3 py-2 text-[11px]">
                                        <span className="min-w-0 flex-1 text-foreground/80">{item.name} × {item.quantity}</span>
                                        <span className="shrink-0 font-bold text-foreground">{getOrderItemLineTotal(item)} ج.م</span>
                                      </div>
                                    ))}
                                  </div>
                                  </div>
                                  {orderItems.some((item) => item.notes || item.addOns?.length > 0) && (
                                    <div className="mt-2 space-y-1 rounded-lg bg-card-hover/50 p-2 text-[11px]">
                                      {orderItems.map((item, idx) => (
                                        <OrderItemDetails key={`${order.id}-tracking-details-${idx}`} item={item} />
                                      ))}
                                    </div>
                                  )}

                                <div className="mt-4 flex flex-col gap-3 border-t border-border/40 pt-4 lg:flex-row lg:items-end lg:justify-between">
                                  <div>
                                    <span className="text-sm block font-bold text-black">الإجمالي: {order.totalAmount} ج.م</span>
                                  </div>
                                  <div className="grid gap-1 text-[10px] font-bold text-right">
                                    <span className="flex items-center justify-end gap-1 opacity-60"><Clock className="w-3 h-3 text-primary" /> وقت الطلب: {format(new Date(order.createdAt), "hh:mm a", { locale: ar })}</span>
                                    <span className="flex items-center justify-end gap-1 opacity-60"><Truck className="w-3 h-3 text-primary" /> تحرك الطيار: {order.leavedWithDriverAt ? format(new Date(order.leavedWithDriverAt), "hh:mm a", { locale: ar }) : "---"}</span>
                                    <span className="flex items-center justify-end gap-1 text-success"><Check className="w-4 h-4 text-success" /> وقت الوصول: {order.arrivedAt ? format(new Date(order.arrivedAt), "hh:mm a", { locale: ar }) : "---"}</span>
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {!activeOrders.length && (
                      <div className="mt-2 text-center py-4 bg-card-hover/20 rounded-xl border-dashed border border-border/50 opacity-40">
                        <p className="text-[10px] font-bold">لا توجد طلبات نشطة حالياً</p>
                      </div>
                    )}
                  </div>
                )
              })}

            {filteredDriversForAssignment.length === 0 && (
              <div className="col-span-full py-20 text-center card">
                <Search className="w-16 h-16 mx-auto text-foreground opacity-10 mb-4" />
                <p className="text-lg font-bold opacity-50">لم يتم العثور على طيارين يطابقون بحثك</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk Exit Modal */}
      <Modal
        isOpen={showBulkExitModal}
        onClose={() => {
          setShowBulkExitModal(false)
          setBulkExitDriver(null)
          setSelectedExitIds(new Set())
        }}
        title={`تأكيد خروج الطيار: ${bulkExitDriver?.name}`}
      >
        <div className="space-y-4">
          <div className="p-3 bg-primary/5 rounded-xl border border-primary/10 mb-4">
            <p className="text-sm font-bold text-foreground opacity-80 mb-1">الطيار لديه طلبات أخرى معينة لم تخرج بعد:</p>
            <p className="text-xs font-semibold text-primary">يرجى تحديد الطلبات التي ستخرج معه الآن</p>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {bulkExitOrders.map((order) => (
              <label key={order.id} className="flex items-center justify-between p-3 rounded-xl bg-card-hover border border-border/50 cursor-pointer hover:bg-primary/5 transition-colors">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selectedExitIds.has(order.id)}
                    onChange={(e) => {
                      const newSet = new Set(selectedExitIds)
                      if (e.target.checked) {
                        newSet.add(order.id)
                      } else {
                        if (newSet.size > 1) newSet.delete(order.id)
                        else toast.error("يجب اختيار طلب واحد على الأقل")
                      }
                      setSelectedExitIds(newSet)
                    }}
                    className="w-5 h-5 rounded border-border text-primary focus:ring-primary/20"
                  />
                  <div>
                    <p className="text-sm font-bold text-foreground">{order.orderNumber}</p>
                    <p className="text-[11px] font-semibold opacity-60">{order.customer}</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-primary">{order.total} ج.م</span>
              </label>
            ))}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              onClick={handleBulkExitConfirm}
              className="flex-1 btn-primary py-3 font-bold"
            >
              تأكيد خروج {selectedExitIds.size} طلب
            </button>
            <button
              onClick={() => {
                setShowBulkExitModal(false)
                setBulkExitDriver(null)
                setSelectedExitIds(new Set())
              }}
              className="px-6 py-3 rounded-xl bg-muted/20 text-foreground font-bold hover:bg-muted/30 transition-colors"
            >
              إلغاء
            </button>
          </div>
        </div>
      </Modal>

      {/* Bulk Delivery Modal */}
      <Modal
        isOpen={showBulkDeliveryModal}
        onClose={() => {
          setShowBulkDeliveryModal(false)
          setBulkDeliveryDriver(null)
          setSelectedDeliveryIds(new Set())
        }}
        title={`تأكيد وصول الطيار: ${bulkDeliveryDriver?.name}`}
      >
        <div className="space-y-4">
          <div className="p-3 bg-primary/5 rounded-xl border border-primary/10 mb-4">
            <p className="text-sm font-bold text-foreground opacity-80 mb-1">الطيار لديه طلبات أخرى "على الطريق" لم يتم تسليمها بعد:</p>
            <p className="text-xs font-semibold text-primary">يرجى تحديد الطلبات التي تم تسليمها الآن</p>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {bulkDeliveryOrders.map((order) => (
              <label key={order.id} className="flex items-center justify-between p-3 rounded-xl bg-card-hover border border-border/50 cursor-pointer hover:bg-primary/5 transition-colors">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selectedDeliveryIds.has(order.id)}
                    onChange={(e) => {
                      const newSet = new Set(selectedDeliveryIds)
                      if (e.target.checked) {
                        newSet.add(order.id)
                      } else {
                        if (newSet.size > 1) newSet.delete(order.id)
                        else toast.error("يجب اختيار طلب واحد على الأقل")
                      }
                      setSelectedDeliveryIds(newSet)
                    }}
                    className="w-5 h-5 rounded border-border text-primary focus:ring-primary/20"
                  />
                  <div>
                    <p className="text-sm font-bold text-foreground">{order.orderNumber}</p>
                    <p className="text-[11px] font-semibold opacity-60">{order.customer}</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-primary">{order.total} ج.م</span>
              </label>
            ))}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              onClick={handleBulkDeliveryConfirm}
              className="flex-1 btn-primary py-3 font-bold"
            >
              تأكيد توصيل {selectedDeliveryIds.size} طلب
            </button>
            <button
              onClick={() => {
                setShowBulkDeliveryModal(false)
                setBulkDeliveryDriver(null)
                setSelectedDeliveryIds(new Set())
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
