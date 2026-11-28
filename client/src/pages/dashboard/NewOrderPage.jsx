import { useState, useEffect, useCallback, useRef } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { useOrders } from "../../contexts/orders-context"
import { useAuth } from "../../contexts/auth-context"
import { useCallerId } from "../../contexts/caller-id-context"
import { ordersAPI } from "../../services/ordersAPI"
import { productsAPI } from "../../services/productsAPI"
import { categoriesAPI } from "../../services/categoriesAPI"
import { customersAPI } from "../../services/customersAPI"
import { addonsAPI } from "../../services/addonsAPI"
import { deliveryZonesAPI } from "../../services/driversAPI"
import api from "../../services/api"
import { Modal } from "../../components/modal"
import { getAddCustomerErrorMessage } from "../../lib/customer-error-message"
import { toast } from "react-hot-toast"
import { Truck, Users, ShoppingCart, Plus, Minus, Trash2, Search, Check, Printer, Utensils, User, Phone, MapPin, Building, Home, PlusCircle, X, Package, ChevronDown, Plus as AddIcon, Edit2, AlertCircle, RefreshCw } from "lucide-react"
import Receipt from "../../components/Receipt"

const orderTypes = [
  { value: "dine_in", label: "صالة", icon: Users, description: "داخل المطعم" },
  { value: "takeaway", label: "تيك أواي", icon: ShoppingCart, description: "استلام من المطعم" },
  { value: "delivery", label: "ديلفري", icon: Truck, description: "توصيل للعنوان" },
]

const normalizeRole = (role) => String(role || "").toLowerCase().replace(/[\s_-]/g, "")
const limitCustomerPhone = (value) => String(value || "")
  .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06F0))
  .replace(/\D/g, "")
  .slice(0, 11)

const CUSTOMER_SEARCH_DEBOUNCE_MS = 700
const isCanceledRequest = (error) => error?.code === "ERR_CANCELED" || error?.name === "CanceledError"

const mapCallerIdCustomer = (customer) => {
  if (!customer?.customerId) return null

  const locations = Array.isArray(customer.locations) ? customer.locations : []
  const primaryLocation = locations.find((location) => location.isMain === true) || locations[0] || null

  return {
    id: Number(customer.customerId),
    name: customer.customerName || "",
    phone: customer.phoneNumber || "",
    phoneNumber: customer.phoneNumber || "",
    ordersCount: Number(customer.ordersCount) || 0,
    totalSpending: Number(customer.totalSpending) || 0,
    deliveryZoneId: primaryLocation?.deliveryZoneId || 0,
    location: primaryLocation,
    locations,
  }
}

const getAllowedOrderTypeValues = (role) => {
  const normalizedRole = normalizeRole(role)
  if (normalizedRole === "cashier") return ["dine_in"]
  if (normalizedRole === "takeaway") return ["takeaway"]
  if (normalizedRole === "callcenter") return ["delivery"]
  return orderTypes.map((type) => type.value)
}

const getDefaultOrderType = (role) => {
  const normalizedRole = normalizeRole(role)
  if (normalizedRole === "cashier") return "dine_in"
  if (normalizedRole === "takeaway") return "takeaway"
  if (normalizedRole === "callcenter") return "delivery"
  return "takeaway"
}

const canRoleUseOrderType = (role, orderType) =>
  getAllowedOrderTypeValues(role).includes(orderType)

export default function NewOrderPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isEditMode = searchParams.get('edit') === 'true'
  const { customers } = useOrders() // Remove deliveryZones from context
  const { user } = useAuth()
  const { selectedCallForOrder, clearSelectedCallForOrder } = useCallerId()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [deliveryZones, setDeliveryZones] = useState([]) // Add local state
  const [addons, setAddons] = useState([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [customersList, setCustomersList] = useState([])
  const [customersLoading, setCustomersLoading] = useState(false)
  const [totalCustomers, setTotalCustomers] = useState(0)
  const [customersPage, setCustomersPage] = useState(1)
  const [customersPerPage] = useState(10)
  const [orderType, setOrderType] = useState(() => getDefaultOrderType(user?.role))
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [expandedAddonsItems, setExpandedAddonsItems] = useState(new Set())
  const [cart, setCart] = useState([])
  const [searchQuery, setSearchQuery] = useState("")

  // Customer management state
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [selectedDeliveryLocation, setSelectedDeliveryLocation] = useState('main') // 'main' | 'additional'
  const [showCustomerSearch, setShowCustomerSearch] = useState(false)
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false)
  const [customerSearchQuery, setCustomerSearchQuery] = useState("")
  const [debouncedCustomerSearchQuery, setDebouncedCustomerSearchQuery] = useState("")
  const customerRequestId = useRef(0)
  const customerAbortController = useRef(null)
  const [newCustomer, setNewCustomer] = useState({
    name: "",
    phoneNumber: "",
    deliveryZoneId: "",
    fullAddress: "",
    title: "",
    street: "",
    city: "",
    home: "",
    apartmentNumber: "",
    floor: "",
    notes: ""
  })

  const [showEditCustomerModal, setShowEditCustomerModal] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [showEditCustomerDetailedAddress, setShowEditCustomerDetailedAddress] = useState(false)
  const [editCustomerData, setEditCustomerData] = useState({
    name: "",
    phoneNumber: "",
    primaryLocation: {
      deliveryZoneId: "",
      fullAddress: "",
      title: "",
      street: "",
      city: "",
      home: "",
      apartmentNumber: "",
      floor: "",
      notes: ""
    },
    additionalLocation: {
      deliveryZoneId: "",
      fullAddress: "",
      title: "",
      street: "",
      city: "",
      home: "",
      apartmentNumber: "",
      floor: "",
      notes: ""
    }
  })
  const [editMode, setEditMode] = useState('basic') // 'basic', 'primary', 'additional'

  // Legacy state for delivery orders
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [customerAddress, setCustomerAddress] = useState("")
  const [tableNumber, setTableNumber] = useState("")
  const [orderNotes, setOrderNotes] = useState("")
  const [selectedZone, setSelectedZone] = useState(null)
  const [showReceipt, setShowReceipt] = useState(false)
  const [createdOrder, setCreatedOrder] = useState(null)
  const [loading, setLoading] = useState(false)
  const [currentShiftInfo, setCurrentShiftInfo] = useState(null)
  const [shiftStatusLoading, setShiftStatusLoading] = useState(true)
  const handledCallerIdRef = useRef("")
  const normalizedUserRole = normalizeRole(user?.role)
  const availableOrderTypes = orderTypes.filter((type) =>
    canRoleUseOrderType(normalizedUserRole, type.value)
  )
  const isCashierOrCallCenter = ["cashier", "cachier", "takeaway", "callcenter"].includes(normalizedUserRole)
  const hasActiveShift = Boolean(currentShiftInfo?.shiftId)
  const noActiveShiftMessage = isCashierOrCallCenter
    ? "بأنتظار فتح الوردية من قبل المشرف اولا"
    : "لا توجد وردية مفتوحة حالياً. يرجى فتح وردية من صفحة إدارة الورديات أولاً."

  // Edit mode state
  const [editOrderData, setEditOrderData] = useState(null)
  const createCartItemId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const normalizeCartItems = (items = []) => {
    if (!Array.isArray(items)) return []
    return items.map(item => {
      const itemAddOns = Array.isArray(item.addOns)
        ? item.addOns
        : (Array.isArray(item.AddOns) ? item.AddOns : [])
      const rawAddOnIds = Array.isArray(item.addOnIds)
        ? item.addOnIds
        : (Array.isArray(item.AddOnIds)
          ? item.AddOnIds
          : itemAddOns.map(addOn => addOn.id ?? addOn.Id))
      const addOnIds = [...new Set(
        rawAddOnIds
          .map(id => Number(id))
          .filter(id => Number.isInteger(id) && id > 0)
      )]

      return {
        ...item,
        quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
        notes: item.notes ?? item.Notes ?? "",
        addOnIds,
        cartItemId: item.cartItemId || createCartItemId()
      }
    })
  }

  const clearCart = () => {
    setCart([])
    setExpandedAddonsItems(new Set())
  }

  const parseOptionalInteger = (value) => {
    if (value === null || value === undefined || value === "") return null
    const parsed = Number.parseInt(value, 10)
    return Number.isFinite(parsed) ? parsed : null
  }

  const fetchCurrentShiftInfo = useCallback(async (silent = false) => {
    if (!silent) {
      setShiftStatusLoading(true)
    }

    try {
      const response = await api.get('/Shift/GetCurrentShiftInfo')
      const shiftData = response.data
      const isEmptyShift = !shiftData || (typeof shiftData === 'object' && Object.keys(shiftData).length === 0)
      setCurrentShiftInfo(isEmptyShift ? null : shiftData)
    } catch (error) {
      if (error?.response?.status === 404) {
        setCurrentShiftInfo(null)
      } else {
        console.error('Error fetching current shift info:', error)
        if (!silent) {
          toast.error('تعذر التحقق من حالة الوردية الحالية')
        }
      }
    } finally {
      if (!silent) {
        setShiftStatusLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    fetchCurrentShiftInfo()

    const interval = setInterval(() => {
      fetchCurrentShiftInfo(true)
    }, 30000)

    return () => clearInterval(interval)
  }, [fetchCurrentShiftInfo])

  // Load data on mount
  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (!isEditMode && !canRoleUseOrderType(normalizedUserRole, orderType)) {
      setOrderType(getDefaultOrderType(normalizedUserRole))
    }
  }, [isEditMode, normalizedUserRole, orderType])

  useEffect(() => {
    customerAbortController.current?.abort()
    customerAbortController.current = null
    customerRequestId.current += 1
    setCustomersLoading(false)

    const timer = window.setTimeout(
      () => {
        setCustomersPage(1)
        setDebouncedCustomerSearchQuery(customerSearchQuery.trim())
      },
      CUSTOMER_SEARCH_DEBOUNCE_MS
    )
    return () => window.clearTimeout(timer)
  }, [customerSearchQuery])

  useEffect(() => {
    return () => customerAbortController.current?.abort()
  }, [])

  useEffect(() => {
    const waitingForDebounce = customerSearchQuery.trim() !== debouncedCustomerSearchQuery
    if (orderType === "delivery" && showCustomerSearch && !waitingForDebounce) {
      loadCustomers()
      return
    }

    customerAbortController.current?.abort()
    customerAbortController.current = null
    customerRequestId.current += 1
    setCustomersLoading(false)
  }, [customersPage, customerSearchQuery, debouncedCustomerSearchQuery, orderType, showCustomerSearch])

  // Handle edit mode
  useEffect(() => {
    if (!isEditMode) return

    const applyEditModeData = async () => {
      const storedEditData = sessionStorage.getItem('editOrderData')
      if (!storedEditData) return

      const editData = JSON.parse(storedEditData)

      if (editData.orderType && !canRoleUseOrderType(normalizedUserRole, editData.orderType)) {
        sessionStorage.removeItem('editOrderData')
        toast.error("غير مصرح لك بتعديل هذا النوع من الطلبات")
        navigate(`/dashboard/orders?type=${getDefaultOrderType(normalizedUserRole)}`, { replace: true })
        return
      }

      setEditOrderData(editData)

      if (editData.orderType) {
        setOrderType(editData.orderType)
      }

      if (editData.customer) {
        let resolvedCustomer = editData.customer
        const customerId = Number(
          editData.customer?.id ||
          editData.customer?.customerId ||
          editData.customerId ||
          0
        )

        if (customerId > 0) {
          try {
            const matchedCustomer = await findCustomerByIdAcrossPages(customerId)
            if (matchedCustomer) {
              resolvedCustomer = matchedCustomer
            }
          } catch (customerLookupError) {
            console.error('Error resolving customer locations for edit mode:', customerLookupError)
          }
        }

        setSelectedCustomer(resolvedCustomer)

        const savedLocationId = Number(editData.locationId || editData.customer?.location?.id || 0)
        const customerLocations = Array.isArray(resolvedCustomer.locations)
          ? resolvedCustomer.locations
          : []
        const savedLocation = customerLocations.find(location => Number(location.id) === savedLocationId)
          || (Number(resolvedCustomer.location?.id) === savedLocationId ? resolvedCustomer.location : null)
        const locationSelection = savedLocation?.isMain === false ? 'additional' : 'main'
        const effectiveSavedLocation = savedLocation || getEffectiveLocation(resolvedCustomer, locationSelection)

        setSelectedDeliveryLocation(locationSelection)

        const savedZoneId = effectiveSavedLocation?.deliveryZoneId
          ?? effectiveSavedLocation?.zoneId
          ?? editData.deliveryZoneId
          ?? resolvedCustomer.deliveryZoneId
        const zone = deliveryZones.find(item => Number(item.id) === Number(savedZoneId))
        setSelectedZone(zone || null)
      }

      if (editData.items && editData.items.length > 0) {
        setCart(normalizeCartItems(editData.items))
      }

      setOrderNotes(editData.notes ?? "")
    }

    applyEditModeData()
  }, [isEditMode, deliveryZones, navigate, normalizedUserRole])

  // Auto-focus on order type when in edit mode
  useEffect(() => {
    if (isEditMode) {
      // Focus on the order type section
      const orderTypeElement = document.querySelector('[data-order-type-section]')
      if (orderTypeElement) {
        orderTypeElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
        orderTypeElement.classList.add('ring-2', 'ring-primary', 'ring-offset-2')
        setTimeout(() => {
          orderTypeElement.classList.remove('ring-2', 'ring-primary', 'ring-offset-2')
        }, 2000)
      }
    }
  }, [isEditMode])

  // Handle Enter key to create order
  useEffect(() => {
    if (!hasActiveShift) {
      return
    }

    const handleKeyPress = (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        // Check if we're not in a textarea or input that should handle Enter normally
        const activeElement = document.activeElement
        const isInput = activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA'

        // Only create order if not in an input/textarea or if Shift+Enter is pressed
        if (!isInput || event.shiftKey) {
          event.preventDefault()
          handleSubmit()
        }
      }
    }

    document.addEventListener('keydown', handleKeyPress)
    return () => {
      document.removeEventListener('keydown', handleKeyPress)
    }
  }, [cart, selectedCustomer, selectedZone, orderType, loading, hasActiveShift]) // Dependencies to ensure latest state

  const loadData = async () => {
    try {
      await Promise.all([
        loadProducts(),
        loadCategories(),
        loadDeliveryZones(),
        loadAddons()
      ])
    } catch (error) {
      console.error('Error loading data:', error)
      toast.error('فشل في تحميل البيانات')
    }
  }

  const handleEditCustomer = (customer) => {
    setEditingCustomer(customer)
    setShowEditCustomerDetailedAddress(false)
    setEditMode('basic')

    const primaryLocation = customer?.locations?.find(loc => loc.isMain === true) || {}
    const additionalLocation = customer?.locations?.find(loc => loc.isMain === false) || null

    // Start with primary location data
    let locationData = {
      deliveryZoneId: primaryLocation.deliveryZoneId || customer.deliveryZoneId || "",
      fullAddress: primaryLocation.fullAddress || customer.fullAddress || customer.address || "",
      title: primaryLocation.title || customer.title || "",
      street: primaryLocation.street || customer.street || "",
      city: primaryLocation.city || customer.city || "",
      home: primaryLocation.home || customer.home || "",
      apartmentNumber: primaryLocation.apartmentNumber || customer.apartmentNumber || "",
      floor: primaryLocation.floor || customer.floor || "",
      notes: primaryLocation.notes || customer.notes || ""
    }

    // If additional location exists, use its data for the additional location fields
    if (additionalLocation) {
      // We'll store both locations in a structure similar to CustomersPage
      setEditCustomerData({
        name: customer.name || "",
        phoneNumber: customer.phoneNumber || customer.phone || "",
        primaryLocation: locationData,
        additionalLocation: {
          deliveryZoneId: additionalLocation.deliveryZoneId || "",
          fullAddress: additionalLocation.fullAddress || "",
          title: additionalLocation.title || "",
          street: additionalLocation.street || "",
          city: additionalLocation.city || "",
          home: additionalLocation.home || "",
          apartmentNumber: additionalLocation.apartmentNumber || "",
          floor: additionalLocation.floor || "",
          notes: additionalLocation.notes || ""
        }
      })
    } else {
      // No additional location, use primary location data for both
      setEditCustomerData({
        name: customer.name || "",
        phoneNumber: customer.phoneNumber || customer.phone || "",
        primaryLocation: locationData,
        additionalLocation: {
          deliveryZoneId: "",
          fullAddress: "",
          title: "",
          street: "",
          city: "",
          home: "",
          apartmentNumber: "",
          floor: "",
          notes: ""
        }
      })
    }

    setShowEditCustomerModal(true)
  }

  const handleUpdateCustomer = async (e) => {
    if (e) e.preventDefault()

    try {
      if (!editCustomerData.name || !editCustomerData.phoneNumber) {
        toast.error("يرجى ملء اسم العميل ورقم الهاتف")
        return
      }

      // Check if customer has locations
      const primaryLocation = editingCustomer?.locations?.find(loc => loc.isMain === true)
      const additionalLocation = editingCustomer?.locations?.find(loc => loc.isMain === false)

      // Determine which location data and ID to use based on editMode
      let locationDataToUpdate, locationIdToUpdate

      if (editMode === 'basic') {
        // For basic info edit, use primary location data
        locationDataToUpdate = editCustomerData.primaryLocation
        locationIdToUpdate = primaryLocation?.id
      } else if (editMode === 'primary') {
        // For primary location edit
        locationDataToUpdate = editCustomerData.primaryLocation
        locationIdToUpdate = primaryLocation?.id
      } else if (editMode === 'additional') {
        // For additional location edit
        locationDataToUpdate = editCustomerData.additionalLocation
        locationIdToUpdate = additionalLocation?.id

        if (!additionalLocation?.id) {
          console.error('ERROR: Additional location ID is null or undefined!')
          toast.error('لا يمكن العثور على معرف العنوان الإضافي')
          return
        }
      }

      // Update customer with selected location data
      const updateData = {
        name: editCustomerData.name,
        locationId: locationIdToUpdate,
        phoneNumber: editCustomerData.phoneNumber,
        deliveryZoneId: locationDataToUpdate.deliveryZoneId ? parseInt(locationDataToUpdate.deliveryZoneId) : null,
        fullAddress: locationDataToUpdate.fullAddress || null,
        title: locationDataToUpdate.title || null,
        street: locationDataToUpdate.street || null,
        city: locationDataToUpdate.city || null,
        home: locationDataToUpdate.home || null,
        apartmentNumber: parseOptionalInteger(locationDataToUpdate.apartmentNumber),
        floor: parseOptionalInteger(locationDataToUpdate.floor),
        notes: locationDataToUpdate.notes || null
      }

      await customersAPI.updateCustomer(editingCustomer.id, updateData)
      toast.success("تم تحديث بيانات العميل بنجاح")

      try {
        const updatedCustomer = await customersAPI.getCustomerWithLocations(editingCustomer.id)
        setCustomersList(prev => prev.map(customer =>
          customer.id === updatedCustomer.id ? updatedCustomer : customer
        ))
        setSelectedCustomer(updatedCustomer)
      } catch (_) {
        // Fallback: update in-memory
        const updatedCustomer = {
          ...editingCustomer,
          name: updateData.name,
          phoneNumber: updateData.phoneNumber,
          phone: updateData.phoneNumber,
          deliveryZoneId: updateData.deliveryZoneId,
          location: {
            ...(editingCustomer.location || {}),
            deliveryZoneId: updateData.deliveryZoneId,
            fullAddress: updateData.fullAddress,
            title: updateData.title,
            street: updateData.street,
            city: updateData.city,
            home: updateData.home,
            apartmentNumber: updateData.apartmentNumber,
            floor: updateData.floor,
            notes: updateData.notes,
          }
        }
        setCustomersList(prev => prev.map(c => (c.id === editingCustomer.id ? updatedCustomer : c)))
        setSelectedCustomer(prev => (prev?.id === editingCustomer.id ? updatedCustomer : prev))
      }

      if (updateData.deliveryZoneId && deliveryZones) {
        const zone = deliveryZones.find(z => z.id === parseInt(updateData.deliveryZoneId))
        if (zone) {
          setSelectedZone(zone)
        }
      }

      setShowEditCustomerModal(false)
      setEditingCustomer(null)
      setEditMode('basic')
      setEditCustomerData({
        name: "",
        phoneNumber: "",
        primaryLocation: {
          deliveryZoneId: "",
          fullAddress: "",
          title: "",
          street: "",
          city: "",
          home: "",
          apartmentNumber: "",
          floor: "",
          notes: ""
        },
        additionalLocation: {
          deliveryZoneId: "",
          fullAddress: "",
          title: "",
          street: "",
          city: "",
          home: "",
          apartmentNumber: "",
          floor: "",
          notes: ""
        }
      })
    } catch (error) {
      console.error('Error updating customer:', error)
      toast.error('فشل في تحديث بيانات العميل')
    }
  }

  // Add new additional location (same as CustomersPage)
  const handleAddAdditionalLocation = async () => {
    try {
      if (!editCustomerData.additionalLocation.fullAddress &&
        !editCustomerData.additionalLocation.street &&
        !editCustomerData.additionalLocation.city) {
        toast.error("يرجى ملء بيانات العنوان الإضافي")
        return
      }

      const additionalLocationData = {
        fullAddress: editCustomerData.additionalLocation.fullAddress || "",
        title: editCustomerData.additionalLocation.title || "",
        street: editCustomerData.additionalLocation.street || "",
        city: editCustomerData.additionalLocation.city || "",
        home: editCustomerData.additionalLocation.home || "",
        apartmentNumber: parseOptionalInteger(editCustomerData.additionalLocation.apartmentNumber),
        floor: parseOptionalInteger(editCustomerData.additionalLocation.floor),
        notes: editCustomerData.additionalLocation.notes || "",
        customerId: editingCustomer.id,
        deliveryZoneId: editCustomerData.additionalLocation.deliveryZoneId ? parseInt(editCustomerData.additionalLocation.deliveryZoneId) : 0
      }

      await customersAPI.addTemporaryLocation(additionalLocationData)
      toast.success("تم إضافة العنوان الإضافي بنجاح")

      const updatedCustomer = await customersAPI.getCustomerWithLocations(editingCustomer.id)
      setCustomersList(prev => prev.map(customer =>
        customer.id === updatedCustomer.id ? updatedCustomer : customer
      ))
      setSelectedCustomer(updatedCustomer)
      setSelectedDeliveryLocation('additional')
      applyZoneFromLocation(getEffectiveLocation(updatedCustomer, 'additional'))

      setShowEditCustomerModal(false)
      setEditingCustomer(null)
      setEditMode('basic')
      setEditCustomerData({
        name: "",
        phoneNumber: "",
        primaryLocation: {
          deliveryZoneId: "",
          fullAddress: "",
          title: "",
          street: "",
          city: "",
          home: "",
          apartmentNumber: "",
          floor: "",
          notes: ""
        },
        additionalLocation: {
          deliveryZoneId: "",
          fullAddress: "",
          title: "",
          street: "",
          city: "",
          home: "",
          apartmentNumber: "",
          floor: "",
          notes: ""
        }
      })
    } catch (error) {
      console.error('Error adding additional location:', error)
      toast.error('فشل في إضافة العنوان الإضافي')
    }
  }

  const loadAddons = async () => {
    try {
      const addonsData = await addonsAPI.getAllAddons()
      setAddons(addonsData || [])
    } catch (error) {
      console.error('Error loading addons:', error)
      toast.error('فشل في تحميل الإضافات')
    }
  }

  const loadCustomers = async () => {
    customerAbortController.current?.abort()
    const abortController = new AbortController()
    customerAbortController.current = abortController
    const requestId = ++customerRequestId.current
    try {
      setCustomersLoading(true)
      const skip = (customersPage - 1) * customersPerPage
      const result = await customersAPI.getCustomersPage({
        search: debouncedCustomerSearchQuery,
        skip,
        take: customersPerPage,
        signal: abortController.signal
      })

      if (requestId !== customerRequestId.current) return
      setCustomersList(result?.items || [])
      setTotalCustomers(result?.totalCount || 0)
    } catch (error) {
      if (isCanceledRequest(error)) return
      if (requestId !== customerRequestId.current) return
      console.error('Error loading customers:', error)
      toast.error('فشل في جلب العملاء')
    } finally {
      if (customerAbortController.current === abortController) {
        customerAbortController.current = null
      }
      if (requestId === customerRequestId.current) setCustomersLoading(false)
    }
  }

  // Icon mapping based on iconId
  const getIcon = (iconId) => {
    const icons = ["🍛", "+", "🥤", "🍮", "🍔", "🍕", "🍖", "🌯", "🍰", "🍗", "🥗", "🍟", "🌮", "🍱", "🍜", "📦"]
    return icons[iconId - 1] || "📦"
  }

  // Get the location object to use for delivery (main or additional)
  const getEffectiveLocation = (customer, which) => {
    if (!customer) return null
    const locs = customer.locations
    if (locs && Array.isArray(locs) && locs.length > 0) {
      if (which === 'additional') {
        const add = locs.find(l => l.isMain === false)
        return add || null
      }
      const main = locs.find(l => l.isMain === true)
      return main || locs[0] || null
    }
    return customer.location || null
  }

  const applyZoneFromLocation = (location) => {
    if (!location || !deliveryZones?.length) return
    const zoneId = location.deliveryZoneId ?? location.zoneId
    if (zoneId) {
      const zone = deliveryZones.find(z => z.id === parseInt(zoneId))
      if (zone) setSelectedZone(zone)
    } else {
      setSelectedZone(null)
    }
  }

  useEffect(() => {
    if (orderType !== "delivery" || !selectedCustomer || selectedZone || deliveryZones.length === 0) {
      return
    }

    const selectedLocation = getEffectiveLocation(selectedCustomer, selectedDeliveryLocation)
    if (selectedLocation) {
      applyZoneFromLocation(selectedLocation)
      return
    }

    const fallbackZoneId = selectedCustomer.deliveryZoneId || selectedCustomer.zoneId
    const fallbackZone = deliveryZones.find((zone) => Number(zone.id) === Number(fallbackZoneId))
    if (fallbackZone) {
      setSelectedZone(fallbackZone)
    }
  }, [deliveryZones, orderType, selectedCustomer, selectedDeliveryLocation, selectedZone])

  // Customer management functions
  const handleCustomerSelect = (customer) => {
    setSelectedCustomer(customer)
    setSelectedDeliveryLocation('main')
    setShowCustomerSearch(false)
    setCustomerSearchQuery("")
    const primaryLoc = getEffectiveLocation(customer, 'main')
    applyZoneFromLocation(primaryLoc)
    if (!primaryLoc && customer.location) applyZoneFromLocation(customer.location)
    if (!primaryLoc && !customer.location && (customer.deliveryZoneId || customer.zoneId)) {
      const zoneId = customer.deliveryZoneId || customer.zoneId
      const zone = deliveryZones?.find(z => z.id === parseInt(zoneId))
      if (zone) setSelectedZone(zone)
    }
  }

  const findCustomerByIdAcrossPages = useCallback(async (customerId) => {
    if (!customerId) return null

    const existingCustomer = customersList.find((item) => Number(item?.id) === Number(customerId))
    if (existingCustomer) {
      return existingCustomer
    }

    const found = await customersAPI.getCustomerWithLocations(customerId)
    return found || null
  }, [customersList])

  const applyCallerIdSelection = useCallback(async () => {
    if (!selectedCallForOrder || isEditMode) {
      return
    }
    if (selectedCallForOrder.callId && handledCallerIdRef.current === selectedCallForOrder.callId) {
      return
    }

    handledCallerIdRef.current = selectedCallForOrder.callId || ""

    setOrderType("delivery")

    if (selectedCallForOrder?.isKnownCustomer && selectedCallForOrder?.customer?.customerId) {
      const customerId = Number(selectedCallForOrder.customer.customerId)
      const hasEmbeddedLocations = Array.isArray(selectedCallForOrder.customer.locations)
      const matchedCustomer = hasEmbeddedLocations
        ? mapCallerIdCustomer(selectedCallForOrder.customer)
        : await findCustomerByIdAcrossPages(customerId)

      if (handledCallerIdRef.current !== (selectedCallForOrder.callId || "")) {
        return
      }

      if (matchedCustomer) {
        handleCustomerSelect(matchedCustomer)
        toast.success("تم اختيار العميل تلقائياً من مكالمة واردة")
      } else {
        setShowCustomerSearch(true)
        setCustomerSearchQuery(selectedCallForOrder.phoneNumber || "")
        toast("تعذر تحميل العميل تلقائياً. اختره من قائمة العملاء")
      }

      clearSelectedCallForOrder()
      return
    }

    setSelectedCustomer(null)
    setSelectedZone(null)
    setShowCustomerSearch(false)
    setShowNewCustomerForm(true)
    setNewCustomer((prev) => ({
      ...prev,
      phoneNumber: selectedCallForOrder.phoneNumber || prev.phoneNumber,
    }))

    toast("الرقم غير مسجل. أضف العميل الجديد")
    clearSelectedCallForOrder()
  }, [
    selectedCallForOrder,
    isEditMode,
    findCustomerByIdAcrossPages,
    clearSelectedCallForOrder,
  ])

  useEffect(() => {
    applyCallerIdSelection()
  }, [applyCallerIdSelection])

  const handleCreateCustomer = async () => {
    try {
      if (!newCustomer.name || !newCustomer.phoneNumber) {
        toast.error("يرجى ملء اسم العميل ورقم الهاتف")
        return
      }

      const customerData = {
        name: newCustomer.name,
        phoneNumber: newCustomer.phoneNumber,
        deliveryZoneId: parseInt(newCustomer.deliveryZoneId) || 0,
        fullAddress: newCustomer.fullAddress || null, // عنوان المكان goes to fullAddress
        title: newCustomer.title || null, // Keep for backward compatibility
        street: newCustomer.street || null,
        city: newCustomer.city || null,
        home: newCustomer.home || null,
        apartmentNumber: parseOptionalInteger(newCustomer.apartmentNumber),
        floor: parseOptionalInteger(newCustomer.floor),
        notes: newCustomer.notes || null
      }

      const createdCustomer = await customersAPI.addCustomer(customerData)
      toast.success("تم إضافة العميل بنجاح")
      loadCustomers()

      // Keep local state in the same shape expected by delivery submit logic.
      const createdLocation = {
        id: createdCustomer.locationId,
        deliveryZoneId: parseInt(newCustomer.deliveryZoneId) || 0,
        fullAddress: newCustomer.fullAddress || null,
        title: newCustomer.title || null,
        street: newCustomer.street || null,
        city: newCustomer.city || null,
        home: newCustomer.home || null,
        apartmentNumber: parseOptionalInteger(newCustomer.apartmentNumber),
        floor: parseOptionalInteger(newCustomer.floor),
        notes: newCustomer.notes || null,
        isMain: true
      }

      const customerWithLocation = {
        id: createdCustomer.customerId,
        name: newCustomer.name,
        phoneNumber: newCustomer.phoneNumber,
        phone: newCustomer.phoneNumber,
        ordersCount: 0,
        totalSpending: 0,
        deliveryZoneId: parseInt(newCustomer.deliveryZoneId) || 0,
        location: createdLocation,
        locations: [createdLocation]
      }

      setCustomersList([...customersList, customerWithLocation])
      setSelectedCustomer(customerWithLocation)
      setSelectedDeliveryLocation('main')
      setShowNewCustomerForm(false)

      // Reset form
      setNewCustomer({
        name: "",
        phoneNumber: "",
        deliveryZoneId: "",
        fullAddress: "",
        title: "",
        street: "",
        city: "",
        home: "",
        apartmentNumber: "",
        floor: "",
        notes: ""
      })

      // Auto-select delivery zone if new customer has one
      if (newCustomer.deliveryZoneId && deliveryZones) {
        const zone = deliveryZones.find(z => z.id === parseInt(newCustomer.deliveryZoneId))
        if (zone) {
          setSelectedZone(zone)
        }
      }
    } catch (error) {
      console.error('Error creating customer:', error)
      toast.error(getAddCustomerErrorMessage(error), { duration: 6000 })
    }
  }

  const filteredCustomers = customersList

  // Pagination functions for customers
  const getTotalCustomerPages = () => {
    return Math.ceil(totalCustomers / customersPerPage)
  }

  const handleCustomerPageChange = (page) => {
    setCustomersPage(page)
  }

  const loadProducts = async () => {
    try {
      setProductsLoading(true)
      const productsData = await productsAPI.getAllProductsWithCategory()
      setProducts(productsData || [])
    } catch (error) {
      console.error('Error loading products:', error)
      toast.error('فشل في تحميل المنتجات')
    } finally {
      setProductsLoading(false)
    }
  }

  const loadCategories = async () => {
    try {
      setCategoriesLoading(true)
      const categoriesData = await categoriesAPI.getAllCategoriesWithProductsCount()
      setCategories(categoriesData || [])
    } catch (error) {
      console.error('Error loading categories:', error)
      toast.error('فشل في جلب التصنيفات')
    } finally {
      setCategoriesLoading(false)
    }
  }

  const loadDeliveryZones = async () => {
    try {
      const zonesData = await deliveryZonesAPI.getAllDeliveryZones()
      setDeliveryZones(zonesData || [])
    } catch (error) {
      console.error('Error loading delivery zones:', error)
      toast.error('فشل في تحميل مناطق التوصيل')
    }
  }

  const filteredProducts = products.filter((product) => {
    const matchesCategory = selectedCategory === "all" || product.categoryName === selectedCategory
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase())
    const isAvailable = product.availabilityStatus === "Available"
    return matchesCategory && matchesSearch && isAvailable
  })

  const addToCart = (product) => {
    // Create a unique key for this product with empty addons and notes
    const newItem = {
      ...product,
      quantity: 1,
      notes: "",
      addOnIds: [],
      cartItemId: createCartItemId()
    }

    setCart(prev => [...prev, newItem])
  }

  const updateQuantity = (cartItemId, delta) => {
    setCart(prev =>
      prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            const newQty = item.quantity + delta
            return newQty > 0 ? { ...item, quantity: newQty } : item
          }
          return item
        })
        .filter((item) => item.quantity > 0)
    )
  }

  const setQuantity = (cartItemId, value) => {
    const numeric = Number(value)
    if (!Number.isFinite(numeric)) return
    const nextQty = Math.max(1, Math.floor(numeric))
    setCart(prev =>
      prev.map(item =>
        item.cartItemId === cartItemId ? { ...item, quantity: nextQty } : item
      )
    )
  }

  const removeFromCart = (cartItemId) => {
    setCart(prev => prev.filter((item) => item.cartItemId !== cartItemId))
    setExpandedAddonsItems(prev => {
      const next = new Set(prev)
      next.delete(cartItemId)
      return next
    })
  }

  const updateItemNotes = (cartItemId, notes) => {
    setCart(prev => prev.map(item =>
      item.cartItemId === cartItemId ? { ...item, notes } : item
    ))
  }

  const updateItemAddons = (cartItemId, addonId) => {
    setCart(prev => prev.map(item => {
      if (item.cartItemId === cartItemId) {
        const addOnIds = item.addOnIds || []
        if (addOnIds.includes(addonId)) {
          return { ...item, addOnIds: addOnIds.filter(id => id !== addonId) }
        } else {
          return { ...item, addOnIds: [...addOnIds, addonId] }
        }
      }
      return item
    }))
  }

  const cartTotal = cart.reduce((sum, item) => {
    // Try different price fields
    const price = item.basePrice || item.price || item.unitPrice || item.sellingPrice || 0

    // Calculate addons total for this item
    const addonsTotal = (item.addOnIds || []).reduce((addonSum, addonId) => {
      const addon = addons.find(a => a.id === addonId)
      return addonSum + (addon?.price || 0)
    }, 0)

    return sum + ((price + addonsTotal) * item.quantity)
  }, 0)
  const deliveryFee = selectedZone ? selectedZone.deliveryCost : 0
  const orderTotal = cartTotal + deliveryFee

  const renderCartSummary = () => (
    <div className="sticky top-4 z-10 rounded-lg border border-primary/20 bg-background/95 p-3 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex justify-between text-lg font-bold">
        <span className="text-foreground">الإجمالي</span>
        <span className="text-primary">{cartTotal} ج.م</span>
      </div>
      {deliveryFee > 0 && (
        <div className="flex justify-between text-sm font-medium mt-2">
          <span className="text-foreground">رسوم التوصيل</span>
          <span className="text-primary">{deliveryFee} ج.م</span>
        </div>
      )}
      {orderType === 'delivery' && (
        <div className="flex justify-between text-xl font-bold mt-2 pt-2 border-t border-border">
          <span className="text-foreground">الإجمالي الكلي</span>
          <span className="text-primary">{orderTotal} ج.م</span>
        </div>
      )}
    </div>
  )

  const handleSubmit = async () => {
    if (!canRoleUseOrderType(normalizedUserRole, orderType)) {
      toast.error("غير مصرح لك بإنشاء هذا النوع من الطلبات")
      return
    }

    if (!hasActiveShift) {
      toast.error(noActiveShiftMessage)
      return
    }

    if (cart.length === 0) {
      toast.error("يرجى إضافة منتجات للطلب")
      return
    }

    // Validation
    if (orderType === "delivery" && (!selectedCustomer || !selectedZone)) {
      toast.error("يرجى اختيار العميل ومنطقة التوصيل")
      return
    }

    try {
      setLoading(true)
      const effectiveDeliveryCustomer =
        orderType === "delivery"
          ? (selectedCustomer || editOrderData?.customer || null)
          : null
      const selectedLocation =
        orderType === "delivery"
          ? getEffectiveLocation(effectiveDeliveryCustomer, selectedDeliveryLocation)
          : null

      if (orderType === "delivery" && !selectedLocation?.id) {
        toast.error("Please select a valid delivery address for this customer")
        return
      }

      const orderData = {
        notes: orderNotes || "",
        orderItems: cart.map(item => ({
          id: item.id,
          quantity: item.quantity,
          notes: item.notes || "",
          addOnIds: item.addOnIds || []
        })),
        customerId: orderType === "delivery"
          ? (effectiveDeliveryCustomer?.id || 0)
          : (orderType === "takeaway" ? (selectedCustomer?.id || 0) : 0),
        locationId: orderType === "delivery" ? Number(selectedLocation.id) : null
      }

      if (isEditMode && editOrderData) {
        // Edit existing order
        await ordersAPI.editOrder(editOrderData.id, orderData)
        toast.success("تم تحديث الطلب بنجاح")

        // Clear edit data from sessionStorage
        sessionStorage.removeItem('editOrderData')

        const returnType = editOrderData.type || orderType || 'delivery'
        navigate(`/dashboard/orders?type=${returnType}`)
      } else {
        // Create new order
        const orderTypeMap = {
          "delivery": 1,
          "takeaway": 2,
          "dine_in": 3
        }

        const orderTypeId = orderTypeMap[orderType]

        const newOrder = await ordersAPI.createOrder(orderTypeId, orderData)

        // Extract order data properly - handle different response structures
        let extractedOrderData = null

        if (newOrder.Order) {
          extractedOrderData = newOrder.Order
        } else if (newOrder.order) {
          extractedOrderData = newOrder.order
        } else if (newOrder.data) {
          extractedOrderData = newOrder.data
        } else if (newOrder.id || newOrder.orderNumber) {
          extractedOrderData = newOrder
        } else {
          console.error('Could not extract order data from response:', newOrder)
          extractedOrderData = newOrder
        }

        // Build receipt data from cart so we have all names, prices, addons regardless of API response
        const receiptOrderItems = cart.map(item => {
          const itemAddons = (item.addOnIds || []).map(addonId => {
            const addon = addons.find(a => a.id === addonId)
            return addon ? { id: addon.id, name: addon.name, price: addon.price } : null
          }).filter(Boolean)
          const unitPrice = item.basePrice ?? item.price ?? item.unitPrice ?? 0
          return {
            id: item.id,
            productName: item.name ?? 'منتج',
            unitPrice,
            price: unitPrice,
            quantity: item.quantity,
            notes: item.notes || '',
            addOns: itemAddons,
            addOnIds: item.addOnIds || []
          }
        })

        const enrichedOrderData = {
          ...extractedOrderData,
          orderNumber: extractedOrderData.orderNumber ?? extractedOrderData.id,
          orderTypeId,
          customerId: orderData.customerId,
          notes: orderData.notes || '',
          deliveryFee: deliveryFee || 0,
          totalAmount: orderTotal,
          total: orderTotal,
          orderItems: receiptOrderItems,
          customer: selectedCustomer ? (() => {
            const loc = getEffectiveLocation(selectedCustomer, selectedDeliveryLocation)
            const address = loc?.fullAddress
              || (loc ? [loc.title, loc.street, loc.city, loc.home].filter(Boolean).join('، ') : null)
              || customerAddress
              || ''
            return {
              id: selectedCustomer.id,
              name: selectedCustomer.name,
              phoneNumber: selectedCustomer.phoneNumber ?? selectedCustomer.phone,
              phone: selectedCustomer.phoneNumber ?? selectedCustomer.phone,
              address
            }
          })() : null,
          createdAt: extractedOrderData.createdAt || new Date().toISOString()
        }

        setCreatedOrder(enrichedOrderData)
        // setShowReceipt(true) // Auto-print disabled per user request
        toast.success("تم إنشاء الطلب بنجاح")
        clearCart()
        setSelectedCustomer(null)
        setCustomerName("")
        setCustomerPhone("")
        setCustomerAddress("")
        setOrderNotes("")
        setSelectedZone(null)
      }
    } catch (error) {
      console.error('Error submitting order:', error)

      // Enhanced error logging
      let message = isEditMode ? 'Failed to update order' : 'Failed to create order'

      if (error.response?.data?.message) {
        message = error.response.data.message
      } else if (error.response?.data?.errors) {
        const errorGroups = Object.values(error.response.data.errors)
        const flattened = errorGroups.flat().filter(Boolean)
        if (flattened.length > 0) {
          message = flattened.join(' | ')
        }
      } else if (typeof error.response?.data === 'string') {
        message = error.response.data
      } else if (error.response?.data) {
        message = `Server error: ${JSON.stringify(error.response.data)}`
      } else if (error.message) {
        message = error.message
      }

      toast.error(message)

    } finally {
      setLoading(false)
    }
  }

  if (shiftStatusLoading) {
    return (
      <div className="p-6">
        <div className="max-w-3xl mx-auto">
          <div className="card text-center py-16">
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-foreground">جاري التحقق من حالة الوردية...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!hasActiveShift) {
    return (
      <div className="p-6">
        <div className="max-w-3xl mx-auto">
          <div className="card text-center py-12">
            <AlertCircle className="w-14 h-14 text-warning mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-foreground mb-2">لا يمكن إنشاء طلبات الآن</h2>
            <p className="text-foreground opacity-80 mb-6">
              {noActiveShiftMessage}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => fetchCurrentShiftInfo()}
                className="btn-primary py-2 px-5 inline-flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                تحديث الحالة
              </button>
              {!isCashierOrCallCenter && (
                <button
                  onClick={() => navigate('/dashboard/shift-management')}
                  className="btn-secondary py-2 px-5"
                >
                  إدارة الورديات
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">طلب أوردر جديد</h1>
        <p className="text-foreground mt-1">إنشاء طلب جديد للعميل</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Products Section */}
        <div className="lg:col-span-2 space-y-4">
          {/* Order Type */}
          <div className="card" data-order-type-section>
            <h3 className="font-semibold text-foreground mb-4">نوع الطلب</h3>
            <div className="grid grid-cols-3 gap-3">
              {availableOrderTypes.map((type) => {
                const Icon = type.icon
                return (
                  <button
                    key={type.value}
                    onClick={() => setOrderType(type.value)}
                    className={`p-4 rounded-xl border-2 transition-all ${orderType === type.value
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/50"
                      }`}
                  >
                    <Icon
                      className={`w-8 h-8 mx-auto mb-2 ${orderType === type.value ? "text-primary" : "text-foreground"}`}
                    />
                    <p className={`font-medium ${orderType === type.value ? "text-primary" : "text-foreground"}`}>
                      {type.label}
                    </p>
                    <p className="text-xs text-foreground mt-1">{type.description}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Products */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-foreground">المنتجات</h3>
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground" />
                <input
                  type="text"
                  placeholder="بحث..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      // Search is already reactive, just prevent form submission
                    }
                  }}
                  className="input-field pr-9 py-2 text-sm w-48"
                />
              </div>
            </div>

            {/* Categories */}
            <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
              <button
                onClick={() => setSelectedCategory("all")}
                className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${selectedCategory === "all"
                  ? "bg-primary text-background"
                  : "bg-card-hover text-foreground hover:text-foreground"
                  }`}
              >
                الكل
              </button>
              {categoriesLoading ? (
                // Loading skeleton for categories
                [...Array(4)].map((_, index) => (
                  <div key={index} className="px-4 py-2 rounded-lg bg-gray-300 animate-pulse w-20 h-8"></div>
                ))
              ) : (
                categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all flex items-center gap-2 ${selectedCategory === cat.name
                      ? "bg-primary text-background"
                      : "bg-card-hover text-foreground hover:text-foreground"
                      }`}
                  >
                    <span className="text-lg">{getIcon(cat.iconId)}</span>
                    {cat.name}
                  </button>
                ))
              )}
            </div>

            {/* Products Loading State */}
            {productsLoading ? (
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                {[...Array(12)].map((_, index) => (
                  <div key={index} className="bg-card-hover rounded-xl p-4 animate-pulse">
                    <div className="h-24 bg-gray-300 rounded-lg mb-3"></div>
                    <div className="h-4 bg-gray-300 rounded mb-2"></div>
                    <div className="h-3 bg-gray-300 rounded w-3/4 mb-3"></div>
                    <div className="h-6 bg-gray-300 rounded w-20"></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                {filteredProducts.map((product) => {
                  const inCart = cart.find((item) => item.id === product.id)
                  return (
                    <div
                      key={product.id}
                      onClick={() => addToCart(product)}
                      className={`group relative bg-background rounded-lg border transition-all duration-200 overflow-hidden hover:shadow-md hover:scale-[1.02] cursor-pointer ${inCart ? "border-success bg-success/5" : "border-border hover:border-primary/30"
                        }`}
                    >
                      <div className="p-3">
                        {/* Top Row: Icon and Action */}
                        <div className="flex items-start justify-between mb-2">
                          {/* Category Icon */}
                          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <span className="text-base">{getIcon(product.category?.iconId || 1)}</span>
                          </div>

                          {/* Status Indicator */}
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${inCart
                            ? "bg-success text-white"
                            : product.availabilityStatus !== "Available"
                              ? "bg-muted text-muted-foreground"
                              : "bg-primary text-white"
                            }`}>
                            {inCart ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : product.availabilityStatus !== "Available" ? (
                              <X className="w-3.5 h-3.5" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                          </div>
                        </div>

                        {/* Product Title - Full Width */}
                        <div className="mb-2">
                          <h3 className="font-bold text-foreground text-sm leading-tight">
                            {product.name}
                          </h3>
                          <span className="text-xs text-foreground/50">
                            {product.categoryName}
                          </span>
                        </div>

                        {/* Bottom Row: Price */}
                        <div className="flex items-center justify-between pt-2 border-t border-border/20">
                          <span className="text-sm font-bold text-primary">{product.basePrice} ج.م</span>
                          {inCart && (
                            <span className="text-xs text-success font-medium">
                              في السلة: {inCart.quantity}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Cart/Info Section */}
        <div className="space-y-4">
          {/* Customer Info (Only for Delivery) */}
          {orderType === "delivery" && (
            <div className="card">
              <h3 className="font-semibold text-foreground mb-4">بيانات العميل</h3>

              {selectedCustomer ? (
                <div className="space-y-3">
                  <div className="p-4 bg-primary/5 rounded-lg border border-primary/10">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-primary/20 text-primary rounded-full flex items-center justify-center">
                          <User className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{selectedCustomer.name}</p>
                          <p className="text-sm text-foreground opacity-70">{selectedCustomer.phone}</p>
                          <p className="text-xs text-foreground opacity-60">
                            {selectedCustomer.ordersCount || 0} طلبات • {selectedCustomer.totalSpending || 0} ج.م إجمالي
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleEditCustomer(selectedCustomer)}
                          className="p-2 rounded-lg text-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                          title="تعديل بيانات العميل"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setSelectedCustomer(null)
                            setSelectedZone(null)
                            setSelectedDeliveryLocation('main')
                          }}
                          className="p-2 rounded-lg text-foreground hover:text-danger hover:bg-danger/10 transition-colors"
                          title="إزالة العميل"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Choose main or additional address when customer has both */}
                  {selectedCustomer?.locations?.some(l => l.isMain === false) && (
                    <div className="flex gap-2 p-2 bg-muted/30 rounded-lg">
                      <span className="text-sm font-medium text-foreground self-center">عنوان التوصيل:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDeliveryLocation('main')
                          applyZoneFromLocation(getEffectiveLocation(selectedCustomer, 'main'))
                        }}
                        className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${selectedDeliveryLocation === 'main'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-card border border-border hover:bg-card-hover'
                          }`}
                      >
                        العنوان الرئيسي
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDeliveryLocation('additional')
                          applyZoneFromLocation(getEffectiveLocation(selectedCustomer, 'additional'))
                        }}
                        className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${selectedDeliveryLocation === 'additional'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-card border border-border hover:bg-card-hover'
                          }`}
                      >
                        العنوان الإضافي
                      </button>
                    </div>
                  )}

                  <div className="text-sm text-foreground opacity-70">
                    <p className="font-medium mb-1">عنوان التوصيل:</p>
                    <div className="space-y-1">
                      {(() => {
                        const loc = getEffectiveLocation(selectedCustomer, selectedDeliveryLocation)
                        if (!loc) return <p className="text-muted-foreground">-</p>
                        if (loc.fullAddress) return <p>📍 {loc.fullAddress}</p>
                        return (
                          <>
                            {loc.title && <p>📍 {loc.title}</p>}
                            {loc.street && <p>🏠 {loc.street}</p>}
                            {loc.city && <p>🏙️ {loc.city}</p>}
                            {loc.home && <p>🏢 {loc.home}</p>}
                            {loc.floor && <p>📋 الطابق: {loc.floor}</p>}
                            {loc.notes && <p>📝 {loc.notes}</p>}
                          </>
                        )
                      })()}
                    </div>
                  </div>

                  {selectedZone && (
                    <div className="p-3 bg-success/5 rounded-lg border border-success/10">
                      <p className="text-sm font-medium text-success">
                        🚚 منطقة التوصيل: {selectedZone.name} ({selectedZone.deliveryCost} ج.م)
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowCustomerSearch(true)}
                      className="flex-1 btn-primary py-2 flex items-center justify-center gap-2"
                    >
                      <Search className="w-4 h-4" />
                      البحث عن عميل
                    </button>
                    <button
                      onClick={() => setShowNewCustomerForm(true)}
                      className="flex-1 btn-secondary py-2 flex items-center justify-center gap-2"
                    >
                      <PlusCircle className="w-4 h-4" />
                      عميل جديد
                    </button>
                  </div>

                  <p className="text-sm text-foreground opacity-60 text-center">
                    اختر عميلًا من القائمة أو أضف عميلًا جديدًا
                  </p>
                </div>
              )}
            </div>
          )}


          {/* Cart */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-foreground">سلة الطلب</h3>
              {cart.length > 0 && (
                <button
                  onClick={() => {
                    clearCart()
                    toast.success("تم مسح السلة")
                  }}
                  className="text-sm text-danger hover:text-danger/80 transition-colors flex items-center gap-1"
                >
                  <Trash2 className="w-4 h-4" />
                  مسح السلة
                </button>
              )}
            </div>
            {cart.length > 0 ? (
              <div className="space-y-3">
                {renderCartSummary()}
                {cart.map((item, index) => {
                  const itemPrice = item.basePrice || item.price || item.unitPrice || item.sellingPrice || 0
                  const addonsTotal = (item.addOnIds || []).reduce((sum, addonId) => {
                    const addon = addons.find(a => a.id === addonId)
                    return sum + (addon?.price || 0)
                  }, 0)
                  const itemTotal = (itemPrice + addonsTotal) * item.quantity

                  return (
                    <div key={item.cartItemId || `${item.id}-${index}`} className="p-4 rounded-lg bg-card-hover border border-border min-w-0">
                      <div className="flex flex-col gap-3 mb-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-foreground break-words">{item.name}</p>
                          <p className="text-sm text-foreground opacity-70 break-words">
                            {itemPrice} ج.م × {item.quantity}
                            {addonsTotal > 0 && ` + ${addonsTotal} ج.م إضافات`}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          <button
                            onClick={() => updateQuantity(item.cartItemId, -1)}
                            className="p-1 rounded bg-card hover:bg-danger/20 text-foreground hover:text-danger transition-colors"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => setQuantity(item.cartItemId, e.target.value)}
                            onFocus={(e) => e.target.select()}
                            className="w-14 h-8 text-center font-medium text-foreground bg-background border border-border rounded-md focus:outline-none focus:border-primary"
                          />
                          <button
                            onClick={() => updateQuantity(item.cartItemId, 1)}
                            className="p-1 rounded bg-card hover:bg-primary/20 text-foreground hover:text-primary transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => removeFromCart(item.cartItemId)}
                            className="p-1.5 rounded bg-danger/10 text-danger hover:bg-danger/20 transition-colors mr-2"
                            title="حذف المنتج"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Item details (notes + addons) */}
                      <div className="mb-3">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedAddonsItems(prev => {
                              const next = new Set(prev)
                              if (next.has(item.cartItemId)) next.delete(item.cartItemId)
                              else next.add(item.cartItemId)
                              return next
                            })
                          }}
                          className="w-full flex items-center justify-between gap-3 text-xs font-medium text-foreground opacity-80 mb-2"
                        >
                          <span>{"\u0645\u0644\u0627\u062d\u0638\u0627\u062a \u0627\u0644\u0645\u0646\u062a\u062c \u0648\u0627\u0644\u0625\u0636\u0627\u0641\u0627\u062a"} ({(item.addOnIds || []).length})</span>
                          <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${expandedAddonsItems.has(item.cartItemId) ? 'rotate-180' : ''}`} />
                        </button>
                        {expandedAddonsItems.has(item.cartItemId) && (
                          <div className="p-3 rounded-lg bg-card border border-border/70 space-y-3">
                            <div>
                              <label className="block text-xs font-medium text-foreground opacity-70 mb-1">
                                {"\u0645\u0644\u0627\u062d\u0638\u0627\u062a \u0627\u0644\u0645\u0646\u062a\u062c:"}
                              </label>
                              <textarea
                                value={item.notes || ""}
                                onChange={(e) => updateItemNotes(item.cartItemId, e.target.value)}
                                placeholder={"\u0645\u0644\u0627\u062d\u0638\u0627\u062a \u062e\u0627\u0635\u0629 \u0628\u0647\u0630\u0627 \u0627\u0644\u0645\u0646\u062a\u062c..."}
                                className="w-full p-2 text-sm border border-border rounded-lg resize-none focus:border-primary focus:outline-none bg-background"
                                rows={2}
                              />
                            </div>
                            <div>
                              <p className="text-xs font-medium text-foreground opacity-70 mb-2">
                                {"\u0627\u0644\u0625\u0636\u0627\u0641\u0627\u062a"} ({(item.addOnIds || []).length})
                              </p>
                              {addons.length > 0 ? (
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                  {addons.filter(addon => addon.isActive).map((addon) => {
                                    const isSelected = (item.addOnIds || []).includes(addon.id)
                                    return (
                                      <button
                                        key={addon.id}
                                        onClick={() => updateItemAddons(item.cartItemId, addon.id)}
                                        className={`p-2 rounded-lg border text-xs font-medium transition-all ${isSelected
                                          ? 'border-primary bg-primary/10 text-primary'
                                          : 'border-border hover:border-primary/50 text-foreground'
                                          }`}
                                      >
                                        <div className="flex items-center justify-between">
                                          <span>{addon.name}</span>
                                          <span className="text-xs opacity-70">+{addon.price} {"\u062c.\u0645"}</span>
                                        </div>
                                      </button>
                                    )
                                  })}
                                </div>
                              ) : (
                                <p className="text-xs text-foreground opacity-60">{"\u0644\u0627 \u062a\u0648\u062c\u062f \u0625\u0636\u0627\u0641\u0627\u062a \u0645\u062a\u0627\u062d\u0629"}</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      {/* Item Total */}
                      <div className="flex justify-between items-center mt-3 pt-3 border-t border-border">
                        <span className="text-sm font-medium text-foreground">إجمالي المنتج:</span>
                        <span className="text-lg font-bold text-primary">{itemTotal} ج.م</span>
                      </div>
                    </div>
                  )
                })}

              </div>
            ) : (
              <div className="text-center py-8">
                <ShoppingCart className="w-12 h-12 mx-auto text-foreground mb-2" />
                <p className="text-foreground">السلة فارغة</p>
                <p className="text-xs text-foreground mt-1">اختر منتجات لإضافتها للطلب</p>
              </div>
            )}
          </div>

          {/* Notes Section */}
          <div className="card">
            <h3 className="font-semibold text-foreground mb-4">الملاحظات</h3>

            {/* Quick Note Buttons */}
            <div className="mb-3">
              <p className="text-xs text-foreground opacity-60 mb-2">ملاحظات سريعة:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setOrderNotes(prev => prev ? `${prev}, بدون عدس` : "بدون عدس")}
                  className="px-3 py-1 text-xs bg-card-hover border border-border rounded-lg hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors"
                >
                  بدون عدس
                </button>
                <button
                  onClick={() => setOrderNotes(prev => prev ? `${prev}, بدون مكرونة` : "بدون مكرونة")}
                  className="px-3 py-1 text-xs bg-card-hover border border-border rounded-lg hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors"
                >
                  بدون مكرونة
                </button>
                <button
                  onClick={() => setOrderNotes(prev => prev ? `${prev}, بدون حمص` : "بدون حمص")}
                  className="px-3 py-1 text-xs bg-card-hover border border-border rounded-lg hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors"
                >
                  بدون حمص
                </button>
                <button
                  onClick={() => setOrderNotes(prev => prev ? `${prev}, بدون بصل` : "بدون بصل")}
                  className="px-3 py-1 text-xs bg-card-hover border border-border rounded-lg hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors"
                >
                  بدون بصل
                </button>



              </div>
            </div>

            <textarea
              placeholder="اكتب أي ملاحظات خاصة بالطلب هنا..."
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSubmit()
                }
              }}
              className="input-field resize-none"
              rows={3}
            />

            {/* Text Print Button - Admin Only */}
            {user?.role === "admin" && (
              <button
                onClick={() => {
                  const deliveryLoc = orderType === "delivery" && selectedCustomer ? getEffectiveLocation(selectedCustomer, selectedDeliveryLocation) : null
                  const addressStr = deliveryLoc?.fullAddress || [deliveryLoc?.street, deliveryLoc?.city, deliveryLoc?.home].filter(Boolean).join(' ') || ''
                  const orderText = `
طلب جديد - ${new Date().toLocaleDateString('ar-EG')}
===============================
نوع الطلب: ${orderType === "delivery" ? "ديلفري" : orderType === "dine_in" ? "صالة" : "تيك أواي"}
${orderType === "delivery" && selectedCustomer ? `
العميل: ${selectedCustomer.name}
الهاتف: ${selectedCustomer.phone}
العنوان: ${addressStr}
${selectedZone ? `منطقة التوصيل: ${selectedZone.name} (${selectedZone.deliveryCost} ج.م)` : ""}
` : ""}
===============================
المنتجات:
${cart.map(item => `${item.name} x${item.quantity} - ${item.basePrice * item.quantity} ج.م`).join('\n')}
===============================
الإجمالي: ${cartTotal} ج.م
${deliveryFee > 0 ? `رسوم التوصيل: ${deliveryFee} ج.م\n` : ""}الإجمالي الكلي: ${orderTotal} ج.م
${orderNotes ? `\nملاحظات: ${orderNotes}` : ""}
===============================
                  `.trim()

                  const printWindow = window.open('', '_blank')
                  printWindow.document.write(`
                    <html>
                      <head>
                        <title>طباعة الطلب</title>
                        <style>
                          body { font-family: Arial, sans-serif; padding: 20px; direction: rtl; }
                          pre { white-space: pre-wrap; font-family: monospace; }
                        </style>
                      </head>
                      <body>
                        <pre>${orderText}</pre>
                        <script>
                          window.onload = function() {
                            window.print()
                            window.close()
                          }
                        </script>
                      </body>
                    </html>
                  `)
                  printWindow.document.close()
                }}
                disabled={cart.length === 0}
                className="btn-secondary w-full py-2 mt-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                اختبار الطابعة
              </button>
            )}

            <button
              onClick={handleSubmit}
              disabled={
                cart.length === 0 ||
                (orderType === "delivery" && (!selectedCustomer || !selectedZone)) ||
                loading
              }
              className="btn-primary w-full py-3 mt-3 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {isEditMode ? 'جاري حفظ التعديلات...' : 'جاري إنشاء الطلب...'}
                </>
              ) : (
                isEditMode ? 'حفظ التعديلات' : 'إضافة ملاحظة وإنشاء الطلب'
              )}
            </button>


          </div>
        </div>
      </div>

      {/* Customer Search Modal */}
      {showCustomerSearch && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-background rounded-2xl shadow-xl max-w-md w-full max-h-[80vh] overflow-hidden">
            <div className="p-6 border-b border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-foreground">اختر عميل</h3>
                <button
                  onClick={() => setShowCustomerSearch(false)}
                  className="p-2 rounded-lg text-foreground hover:bg-muted transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="relative mb-4">
                <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-foreground opacity-60" />
                <input
                  type="text"
                  placeholder="ابحث بالاسم أو رقم الهاتف..."
                  value={customerSearchQuery}
                  onChange={(e) => {
                    setCustomerSearchQuery(e.target.value)
                    setCustomersPage(1)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      // Search is already reactive, just prevent form submission
                    }
                  }}
                  className="input-field pr-10"
                  autoFocus
                />
              </div>

              <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                {customersLoading ? (
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                    <p className="text-foreground opacity-70">جاري تحميل العملاء...</p>
                  </div>
                ) : filteredCustomers.length > 0 ? (
                  <>
                    {filteredCustomers.map((customer) => (
                      <button
                        key={customer.id}
                        onClick={() => handleCustomerSelect(customer)}
                        className="w-full p-4 rounded-lg bg-card-hover border border-border/50 hover:bg-primary/5 transition-colors text-left"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-foreground">{customer.name}</div>
                            <div className="text-sm text-foreground opacity-70">{customer.phone}</div>
                            {customer.location?.fullAddress && (
                              <div className="text-sm text-foreground opacity-50 mt-1">
                                <MapPin className="w-3 h-3 inline ml-1" />
                                {customer.location.fullAddress}
                              </div>
                            )}
                          </div>
                          <div className="text-sm text-foreground opacity-50">
                            {customer.ordersCount || 0} طلب
                          </div>
                        </div>
                      </button>
                    ))}

                    {/* Pagination Controls */}
                    {getTotalCustomerPages() > 1 && (
                      <div className="flex items-center justify-center gap-2 pt-4 border-t border-border">
                        <button
                          onClick={() => handleCustomerPageChange(customersPage - 1)}
                          disabled={customersPage === 1}
                          className="px-3 py-1 rounded-lg text-sm bg-card hover:bg-card-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          السابق
                        </button>

                        <span className="text-sm text-foreground opacity-70 px-3">
                          صفحة {customersPage} من {getTotalCustomerPages()}
                        </span>

                        <button
                          onClick={() => handleCustomerPageChange(customersPage + 1)}
                          disabled={customersPage === getTotalCustomerPages()}
                          className="px-3 py-1 rounded-lg text-sm bg-card hover:bg-card-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          التالي
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-8">
                    <User className="w-16 h-16 mx-auto text-foreground opacity-30 mb-4" />
                    <p className="text-foreground opacity-70">لا يوجد عملاء مطابقين</p>
                    <button
                      onClick={() => {
                        setShowCustomerSearch(false)
                        setShowNewCustomerForm(true)
                      }}
                      className="mt-4 btn-primary py-2"
                    >
                      إضافة عميل جديد
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Customer Modal */}
      {showNewCustomerForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-background rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-foreground">عميل جديد</h3>
                <button
                  onClick={() => setShowNewCustomerForm(false)}
                  className="p-2 rounded-lg text-foreground hover:bg-muted transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Basic Information */}
                <div className="space-y-4">
                  <h4 className="text-lg font-semibold text-foreground border-b border-border pb-2">المعلومات الأساسية</h4>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">اسم العميل *</label>
                    <input
                      type="text"
                      placeholder="أدخل اسم العميل"
                      value={newCustomer.name}
                      onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">رقم الهاتف *</label>
                    <input
                      type="tel"
                      placeholder="أدخل رقم الهاتف"
                      value={newCustomer.phoneNumber}
                      onChange={(e) => setNewCustomer({ ...newCustomer, phoneNumber: limitCustomerPhone(e.target.value) })}
                      className="input-field"
                      dir="ltr"
                      inputMode="numeric"
                      maxLength={11}
                    />
                  </div>
                </div>

                {/* Address Information */}
                <div className="space-y-4">
                  <h4 className="text-lg font-semibold text-foreground border-b border-border pb-2">بيانات العنوان</h4>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">منطقة التوصيل *</label>
                    <select
                      value={newCustomer.deliveryZoneId}
                      onChange={(e) => setNewCustomer({ ...newCustomer, deliveryZoneId: e.target.value })}
                      className="input-field"
                    >
                      <option value="">اختر المنطقة</option>
                      {deliveryZones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.name} ({zone.deliveryCost} ج.م)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-primary mb-2">عنوان المكان</label>
                    <textarea
                      placeholder="ادخل العنوان بالكامل"
                      value={newCustomer.fullAddress}
                      onChange={(e) => setNewCustomer({ ...newCustomer, fullAddress: e.target.value })}
                      className="input-field border-2 border-primary/30 focus:border-primary/50 bg-primary/5 resize-none text-base"
                      rows={2}
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-6 border-t border-border">
                <button
                  onClick={handleCreateCustomer}
                  className="flex-1 btn-primary py-3"
                >
                  إضافة العميل
                </button>
                <button
                  onClick={() => setShowNewCustomerForm(false)}
                  className="flex-1 btn-secondary py-3"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Receipt - Auto Print */}
      {showReceipt && createdOrder && (
        <Receipt order={createdOrder} />
      )}

      {/* Edit Customer Modal - same design and logic as CustomersPage */}
      {showEditCustomerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-background rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-foreground">تعديل بيانات العميل: {editingCustomer?.name || ""}</h3>
                <button
                  onClick={() => {
                    setShowEditCustomerModal(false)
                    setEditingCustomer(null)
                    setEditMode('basic')
                    setEditCustomerData({
                      name: "",
                      phoneNumber: "",
                      primaryLocation: {
                        deliveryZoneId: "",
                        fullAddress: "",
                        title: "",
                        street: "",
                        city: "",
                        home: "",
                        apartmentNumber: "",
                        floor: "",
                        notes: ""
                      },
                      additionalLocation: {
                        deliveryZoneId: "",
                        fullAddress: "",
                        title: "",
                        street: "",
                        city: "",
                        home: "",
                        apartmentNumber: "",
                        floor: "",
                        notes: ""
                      }
                    })
                  }}
                  className="p-2 rounded-lg text-foreground hover:bg-muted transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6">
              <form onSubmit={handleUpdateCustomer}>
                {/* Edit Mode Selector - same as CustomersPage */}
                <div className="flex gap-3 mb-6">
                  <button
                    type="button"
                    onClick={() => setEditMode('basic')}
                    className={`flex-1 px-4 py-3 rounded-xl border-2 transition-all font-medium ${editMode === 'basic'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card hover:bg-card-hover text-foreground'
                      }`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-primary"></div>
                      المعلومات الأساسية
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditMode('primary')}
                    className={`flex-1 px-4 py-3 rounded-xl border-2 transition-all font-medium ${editMode === 'primary'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-card hover:bg-card-hover text-foreground'
                      }`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-primary"></div>
                      العنوان الأساسي
                    </div>
                  </button>
                  {editingCustomer?.locations?.some(location => location.isMain === false) ? (
                    <button
                      type="button"
                      onClick={() => setEditMode('additional')}
                      className={`flex-1 px-4 py-3 rounded-xl border-2 transition-all font-medium ${editMode === 'additional'
                        ? 'border-success bg-success/10 text-success'
                        : 'border-border bg-card hover:bg-card-hover text-foreground'
                        }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-success"></div>
                        العنوان الإضافي
                      </div>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditMode('additional')}
                      className={`flex-1 px-4 py-3 rounded-xl border-2 border-dashed transition-all font-medium ${editMode === 'additional'
                        ? 'border-success bg-success/10 text-success'
                        : 'border-border bg-card hover:bg-card-hover text-foreground'
                        }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-success"></div>
                        إضافة عنوان إضافي
                      </div>
                    </button>
                  )}
                </div>

                {/* Dynamic Content Based on Edit Mode */}
                {editMode === 'basic' && (
                  <div className="space-y-4">
                    <h4 className="text-lg font-semibold text-foreground border-b border-border pb-2">تعديل المعلومات الأساسية</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">اسم العميل *</label>
                        <input
                          type="text"
                          placeholder="أدخل اسم العميل"
                          value={editCustomerData.name}
                          onChange={(e) => setEditCustomerData({ ...editCustomerData, name: e.target.value })}
                          className="input-field"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-foreground mb-2">رقم الهاتف *</label>
                        <input
                          type="tel"
                          placeholder="أدخل رقم الهاتف"
                          value={editCustomerData.phoneNumber}
                          onChange={(e) => setEditCustomerData({ ...editCustomerData, phoneNumber: limitCustomerPhone(e.target.value) })}
                          className="input-field"
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={11}
                          required
                        />
                      </div>
                    </div>
                    <div className="bg-muted/30 border border-border rounded-lg p-3">
                      <p className="text-sm text-foreground">
                        سيتم تحديث المعلومات الأساسية مع بيانات العنوان الأساسي
                      </p>
                    </div>
                  </div>
                )}

                {editMode === 'primary' && (
                  <div className="space-y-4">
                    <h4 className="text-lg font-semibold text-foreground border-b border-border pb-2">تعديل العنوان الأساسي</h4>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">منطقة التوصيل *</label>
                      <select
                        value={editCustomerData.primaryLocation.deliveryZoneId}
                        onChange={(e) => setEditCustomerData({
                          ...editCustomerData,
                          primaryLocation: {
                            ...editCustomerData.primaryLocation,
                            deliveryZoneId: e.target.value
                          }
                        })}
                        className="input-field"
                      >
                        <option value="">اختر المنطقة</option>
                        {deliveryZones.map((zone) => (
                          <option key={zone.id} value={zone.id}>
                            {zone.name} ({zone.deliveryCost} ج.م)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-primary mb-2">عنوان المكان</label>
                      <textarea
                        placeholder="ادخل العنوان بالكامل"
                        value={editCustomerData.primaryLocation.fullAddress}
                        onChange={(e) => setEditCustomerData({
                          ...editCustomerData,
                          primaryLocation: {
                            ...editCustomerData.primaryLocation,
                            fullAddress: e.target.value
                          }
                        })}
                        className="input-field border-2 border-primary/30 focus:border-primary/50 bg-primary/5 resize-none text-base"
                        rows={2}
                      />
                    </div>

                  </div>
                )}

                {editMode === 'additional' && (
                  <div className="space-y-4">
                    {editingCustomer?.locations?.some(location => location.isMain === false) ? (
                      // Edit existing additional location
                      <>
                        <h4 className="text-lg font-semibold text-foreground border-b border-border pb-2">تعديل العنوان الإضافي</h4>
                        <div className="bg-success/5 border border-success/20 rounded-lg p-3">
                          <p className="text-sm text-success font-medium">
                            يتم تعديل العنوان الإضافي الموجود للعميل
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-foreground mb-2">منطقة التوصيل</label>
                          <select
                            value={editCustomerData.additionalLocation.deliveryZoneId}
                            onChange={(e) => setEditCustomerData({
                              ...editCustomerData,
                              additionalLocation: {
                                ...editCustomerData.additionalLocation,
                                deliveryZoneId: e.target.value
                              }
                            })}
                            className="input-field"
                          >
                            <option value="">اختر المنطقة</option>
                            {deliveryZones.map((zone) => (
                              <option key={zone.id} value={zone.id}>
                                {zone.name} ({zone.deliveryCost} ج.م)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-success mb-2">عنوان المكان</label>
                          <textarea
                            placeholder="ادخل العنوان الإضافي بالكامل"
                            value={editCustomerData.additionalLocation.fullAddress}
                            onChange={(e) => setEditCustomerData({
                              ...editCustomerData,
                              additionalLocation: {
                                ...editCustomerData.additionalLocation,
                                fullAddress: e.target.value
                              }
                            })}
                            className="input-field border-2 border-success/30 focus:border-success/50 bg-success/5 resize-none text-base"
                            rows={2}
                          />
                        </div>

                      </>
                    ) : (
                      // Add new additional location
                      <>
                        <h4 className="text-lg font-semibold text-foreground border-b border-border pb-2">إضافة عنوان إضافي جديد</h4>
                        <div className="bg-success/5 border border-success/20 rounded-lg p-3">
                          <p className="text-sm text-success font-medium">
                            العميل ليس لديه عنوان إضافي، قم بإضافة عنوان جديد
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-foreground mb-2">منطقة التوصيل</label>
                          <select
                            value={editCustomerData.additionalLocation.deliveryZoneId}
                            onChange={(e) => setEditCustomerData({
                              ...editCustomerData,
                              additionalLocation: {
                                ...editCustomerData.additionalLocation,
                                deliveryZoneId: e.target.value
                              }
                            })}
                            className="input-field"
                          >
                            <option value="">اختر المنطقة</option>
                            {deliveryZones.map((zone) => (
                              <option key={zone.id} value={zone.id}>
                                {zone.name} ({zone.deliveryCost} ج.م)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-success mb-2">عنوان المكان</label>
                          <textarea
                            placeholder="ادخل العنوان الإضافي بالكامل"
                            value={editCustomerData.additionalLocation.fullAddress}
                            onChange={(e) => setEditCustomerData({
                              ...editCustomerData,
                              additionalLocation: {
                                ...editCustomerData.additionalLocation,
                                fullAddress: e.target.value
                              }
                            })}
                            className="input-field border-2 border-success/30 focus:border-success/50 bg-success/5 resize-none text-base"
                            rows={2}
                          />
                        </div>

                      </>
                    )}
                  </div>
                )}

                <div className="flex gap-3 pt-6 border-t border-border">
                  {editMode === 'additional' && !editingCustomer?.locations?.some(location => location.isMain === false) ? (
                    <>
                      <button
                        type="button"
                        onClick={handleAddAdditionalLocation}
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white font-medium py-3 rounded-xl transition-colors"
                      >
                        إضافة عنوان إضافي
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEditCustomerModal(false)
                          setEditingCustomer(null)
                          setEditMode('basic')
                          setEditCustomerData({
                            name: "",
                            phoneNumber: "",
                            primaryLocation: {
                              deliveryZoneId: "",
                              fullAddress: "",
                              title: "",
                              street: "",
                              city: "",
                              home: "",
                              apartmentNumber: "",
                              floor: "",
                              notes: ""
                            },
                            additionalLocation: {
                              deliveryZoneId: "",
                              fullAddress: "",
                              title: "",
                              street: "",
                              city: "",
                              home: "",
                              apartmentNumber: "",
                              floor: "",
                              notes: ""
                            }
                          })
                        }}
                        className="flex-1 btn-secondary py-3"
                      >
                        إلغاء
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="submit" className="flex-1 btn-primary py-3">
                        حفظ التعديلات
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEditCustomerModal(false)
                          setEditingCustomer(null)
                          setEditMode('basic')
                          setEditCustomerData({
                            name: "",
                            phoneNumber: "",
                            primaryLocation: {
                              deliveryZoneId: "",
                              fullAddress: "",
                              title: "",
                              street: "",
                              city: "",
                              home: "",
                              apartmentNumber: "",
                              floor: "",
                              notes: ""
                            },
                            additionalLocation: {
                              deliveryZoneId: "",
                              fullAddress: "",
                              title: "",
                              street: "",
                              city: "",
                              home: "",
                              apartmentNumber: "",
                              floor: "",
                              notes: ""
                            }
                          })
                        }}
                        className="flex-1 btn-secondary py-3"
                      >
                        إلغاء
                      </button>
                    </>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
