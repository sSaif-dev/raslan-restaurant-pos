import { useState, useEffect, useRef } from "react"
import { customersAPI } from "../../services/customersAPI"
import { deliveryZonesAPI } from "../../services/driversAPI"
import { useAuth } from "../../contexts/auth-context"
import { Modal } from "../../components/modal"
import { getAddCustomerErrorMessage } from "../../lib/customer-error-message"
import { toast } from "react-hot-toast"
import { Plus, Edit2, Users, Phone, MapPin, Search, ShoppingBag, Check, X, AlertTriangle, ChevronDown, ChevronLeft, Home, Building, Truck, FileSpreadsheet, RefreshCw } from "lucide-react"
import React from "react"

const limitCustomerPhone = (value) => String(value || "")
  .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06F0))
  .replace(/\D/g, "")
  .slice(0, 11)

const SEARCH_DEBOUNCE_MS = 700
const isCanceledRequest = (error) => error?.code === "ERR_CANCELED" || error?.name === "CanceledError"

export default function CustomersPage() {
  const { user } = useAuth()
  const normalizedRole = String(user?.role || "").toLowerCase().replace(/[\s_-]/g, "")
  const canManageCustomers = ["admin", "superadmin", "callcenter"].includes(normalizedRole)
  const canViewCustomerHistory = ["admin", "superadmin"].includes(normalizedRole)
  const canExportCustomers = ["admin", "superadmin"].includes(normalizedRole)
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [customerOrders, setCustomerOrders] = useState([])
  const [loadingOrders, setLoadingOrders] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("")
  const [historySearchQuery, setHistorySearchQuery] = useState("")
  const [expandedOrderId, setExpandedOrderId] = useState(null)
  const [formData, setFormData] = useState({ name: "", phone: "", address: "" })
  const [deliveryZones, setDeliveryZones] = useState([])
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false)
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

  // Edit customer form state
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

  // Pagination state for history
  const [currentPage, setCurrentPage] = useState(1)
  const [ordersPerPage] = useState(5)

  // Pagination state for customers list
  const [customersPage, setCustomersPage] = useState(1)
  const [customersPerPage] = useState(10)
  const [totalCustomers, setTotalCustomers] = useState(0)
  const [allCustomers, setAllCustomers] = useState([])
  const customerRequestId = useRef(0)
  const customerAbortController = useRef(null)
  const [exportingCustomers, setExportingCustomers] = useState(false)

  // State for detailed address visibility in edit modal
  const [showEditDetailedAddress, setShowEditDetailedAddress] = useState(false)
  const [showPrimaryLocation, setShowPrimaryLocation] = useState(false)
  const [showAdditionalLocation, setShowAdditionalLocation] = useState(false)
  const [selectedLocationToEdit, setSelectedLocationToEdit] = useState('primary') // 'primary' or 'additional'
  const [editMode, setEditMode] = useState('basic') // 'basic', 'primary', 'additional'

  // Handle edit customer
  const handleEditCustomer = (customer) => {
    setEditingCustomer(customer)
    setShowEditDetailedAddress(false)
    setShowPrimaryLocation(false)
    setShowAdditionalLocation(false)
    setSelectedLocationToEdit('primary')
    setEditMode('basic')

    const primaryLocation = customer?.locations?.find(loc => loc.isMain === true) || {}
    const additionalLocation = customer?.locations?.find(loc => loc.isMain === false) || null
    
    setEditCustomerData({
      name: customer.name || "",
      phoneNumber: customer.phoneNumber || customer.phone || "",
      primaryLocation: {
        deliveryZoneId: primaryLocation.deliveryZoneId || customer.deliveryZoneId || "",
        fullAddress: primaryLocation.fullAddress || customer.fullAddress || customer.address || "",
        title: primaryLocation.title || customer.title || "",
        street: primaryLocation.street || customer.street || "",
        city: primaryLocation.city || customer.city || "",
        home: primaryLocation.home || customer.home || "",
        apartmentNumber: primaryLocation.apartmentNumber || customer.apartmentNumber || "",
        floor: primaryLocation.floor || customer.floor || "",
        notes: primaryLocation.notes || customer.notes || ""
      },
      additionalLocation: additionalLocation ? {
        deliveryZoneId: additionalLocation.deliveryZoneId || "",
        fullAddress: additionalLocation.fullAddress || "",
        title: additionalLocation.title || "",
        street: additionalLocation.street || "",
        city: additionalLocation.city || "",
        home: additionalLocation.home || "",
        apartmentNumber: additionalLocation.apartmentNumber || "",
        floor: additionalLocation.floor || "",
        notes: additionalLocation.notes || ""
      } : {
        deliveryZoneId: "",
        fullAddress: "",
        title: "add a additional location",
        street: "",
        city: "",
        home: "",
        apartmentNumber: "",
        floor: "",
        notes: ""
      }
    })
    setShowEditModal(true)
  }

  // Handle update customer
  const handleUpdateCustomer = async (e) => {
    if (e) {
      e.preventDefault()
    }
    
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
        apartmentNumber: locationDataToUpdate.apartmentNumber ? parseInt(locationDataToUpdate.apartmentNumber) : null,
        floor: locationDataToUpdate.floor ? parseInt(locationDataToUpdate.floor) : null,
        notes: locationDataToUpdate.notes || null
      }

      await customersAPI.updateCustomer(editingCustomer.id, updateData)
      toast.success("تم تحديث بيانات العميل بنجاح")
      
      await loadCustomers()
      
      setShowEditModal(false)
      setEditingCustomer(null)
      setSelectedLocationToEdit('primary')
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

  // Handle add additional location only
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
        apartmentNumber: editCustomerData.additionalLocation.apartmentNumber ? parseInt(editCustomerData.additionalLocation.apartmentNumber) : 0,
        floor: editCustomerData.additionalLocation.floor ? parseInt(editCustomerData.additionalLocation.floor) : 0,
        notes: editCustomerData.additionalLocation.notes || "",
        customerId: editingCustomer.id,
        deliveryZoneId: editCustomerData.additionalLocation.deliveryZoneId ? parseInt(editCustomerData.additionalLocation.deliveryZoneId) : 0
      }

      await customersAPI.addTemporaryLocation(additionalLocationData)
      toast.success("تم إضافة العنوان الإضافي بنجاح")
      
      await loadCustomers()
      
      setShowEditModal(false)
      setEditingCustomer(null)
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

  // Load data on mount
  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      await loadDeliveryZones()
    } catch (error) {
      console.error('Error loading data:', error)
      toast.error('فشل في تحميل البيانات')
    }
  }

  const loadCustomers = async () => {
    customerAbortController.current?.abort()
    const abortController = new AbortController()
    customerAbortController.current = abortController
    const requestId = ++customerRequestId.current
    try {
      setLoading(true)
      const skip = (customersPage - 1) * customersPerPage
      const result = await customersAPI.getCustomersPage({
        search: debouncedSearchQuery,
        skip,
        take: customersPerPage,
        signal: abortController.signal
      })

      if (requestId !== customerRequestId.current) return
      setTotalCustomers(result?.totalCount || 0)
      setAllCustomers(result?.items || [])
    } catch (error) {
      if (isCanceledRequest(error)) return
      if (requestId !== customerRequestId.current) return
      console.error('Error loading customers:', error)
      toast.error('فشل في تحميل العملاء')
    } finally {
      if (customerAbortController.current === abortController) {
        customerAbortController.current = null
      }
      if (requestId === customerRequestId.current) setLoading(false)
    }
  }

  // Get current page customers
  const getCurrentPageCustomers = () => {
    // Data is already paginated from API, return as-is
    return allCustomers
  }

  // Calculate total pages
  const getTotalPages = () => {
    return Math.ceil(totalCustomers / customersPerPage)
  }

  const getVisiblePages = () => {
    const totalPages = getTotalPages()
    const groupStart = Math.floor((customersPage - 1) / 5) * 5 + 1
    const groupEnd = Math.min(groupStart + 4, totalPages)
    return Array.from({ length: Math.max(0, groupEnd - groupStart + 1) }, (_, index) => groupStart + index)
  }

  // Handle page change
  const handlePageChange = (page) => {
    setCustomersPage(page)
  }

  useEffect(() => {
    customerAbortController.current?.abort()
    customerAbortController.current = null
    customerRequestId.current += 1
    setLoading(false)

    const timer = window.setTimeout(() => {
      setCustomersPage(1)
      setDebouncedSearchQuery(searchQuery.trim())
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    return () => customerAbortController.current?.abort()
  }, [])

  useEffect(() => {
    if (searchQuery.trim() !== debouncedSearchQuery) return
    loadCustomers()
  }, [customersPage, searchQuery, debouncedSearchQuery])

  const loadDeliveryZones = async () => {
    try {
      const zonesData = await deliveryZonesAPI.getAllDeliveryZones()
      setDeliveryZones(zonesData || [])
    } catch (error) {
      console.error('Error loading delivery zones:', error)
      toast.error('فشل في تحميل مناطق التوصيل')
    }
  }

  const loadCustomerOrders = async (customerId) => {
    try {
      setLoadingOrders(true)
      const ordersData = await customersAPI.getCustomerOrderHistory(customerId)
      setCustomerOrders(ordersData || [])
    } catch (error) {
      console.error('Error loading customer orders:', error)
      toast.error('فشل في تحميل سجل الطلبات')
    } finally {
      setLoadingOrders(false)
    }
  }

  const filteredCustomers = getCurrentPageCustomers()

  const handleSubmit = (e) => {
    e.preventDefault()
    // Create/update functionality not available - no endpoints provided
    toast.info("إضافة/تعديل العملاء غير متاح حالياً")
  }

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
        apartmentNumber: parseInt(newCustomer.apartmentNumber) || null,
        floor: parseInt(newCustomer.floor) || null,
        notes: newCustomer.notes || null
      }

      const createdCustomer = await customersAPI.addCustomer(customerData)
      toast.success("تم إضافة العميل بنجاح")
      loadCustomers();
      
      // Create customer object with location structure for display
      const customerWithLocation = {
        id: createdCustomer.customerId,
        name: newCustomer.name,
        phoneNumber: newCustomer.phoneNumber,
        ordersCount: 0,
        totalSpending: 0,
        location: {
          deliveryZoneId: newCustomer.deliveryZoneId,
          fullAddress: newCustomer.fullAddress,
          title: newCustomer.title,
          street: newCustomer.street,
          city: newCustomer.city,
          home: newCustomer.home,
          apartmentNumber: newCustomer.apartmentNumber,
          floor: newCustomer.floor,
          notes: newCustomer.notes
        }
      }
      
      setCustomers([...customers, customerWithLocation])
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
    } catch (error) {
      console.error('Error creating customer:', error)
      toast.error(getAddCustomerErrorMessage(error), { duration: 6000 })
    }
  }

  const handleEdit = (customer) => {
    // Edit functionality not available - no endpoints provided
    toast.info("تعديل العملاء غير م تاح حالياً")
  }

  const handleExportCustomers = async () => {
    if (!canExportCustomers || exportingCustomers) return

    try {
      setExportingCustomers(true)
      const response = await customersAPI.exportCustomers()
      const disposition = response.headers?.["content-disposition"] || ""
      const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
      const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1]
      const fileName = encodedName
        ? decodeURIComponent(encodedName)
        : (plainName || `raslan-customers-${new Date().toISOString().slice(0, 10)}.xlsx`)

      const downloadUrl = window.URL.createObjectURL(response.data)
      const link = document.createElement("a")
      link.href = downloadUrl
      link.download = fileName
      link.style.display = "none"
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 0)
      toast.success("تم تصدير بيانات العملاء بنجاح")
    } catch (error) {
      console.error("Error exporting customers:", error)
      toast.error("فشل في تصدير بيانات العملاء")
    } finally {
      setExportingCustomers(false)
    }
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">إدارة العملاء</h1>
          <p className="text-foreground mt-1">إدارة بيانات العملاء</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canExportCustomers && (
            <button
              type="button"
              onClick={handleExportCustomers}
              disabled={exportingCustomers}
              className="btn-secondary flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exportingCustomers
                ? <RefreshCw className="h-5 w-5 animate-spin" />
                : <FileSpreadsheet className="h-5 w-5" />}
              {exportingCustomers ? "جاري تجهيز ملف Excel..." : "تصدير العملاء"}
            </button>
          )}
          {canManageCustomers && (
            <button
              type="button"
              onClick={() => {
                setShowNewCustomerForm(true)
              }}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="h-5 w-5" />
              إضافة عميل
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="card mb-6">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground" />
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
            className="input-field pr-10"
          />
        </div>
      </div>

      {/* Customers Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-right p-4 text-sm font-medium text-foreground">العميل</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">الهاتف</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">العنوان</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">الطلبات</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">إجمالي الإنفاق</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.map((customer) => (
                <tr key={customer.id} className="border-b border-border hover:bg-card-hover transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                        <span className="text-primary font-semibold">{customer.name.charAt(0)}</span>
                      </div>
                      <span className="font-medium text-foreground">{customer.name}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2 text-foreground">
                      <Phone className="w-4 h-4" />
                      <span dir="ltr">{customer.phone}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2 text-foreground">
                      <MapPin className="w-4 h-4 flex-shrink-0" />
                      <span className="truncate" title={
                        customer.location?.fullAddress || 
                        (customer.location ? 
                          `${customer.location.street || ''}, ${customer.location.city || ''}, ${customer.location.home || ''}`.replace(/, ,/g, ',').replace(/^, |, $/g, '') || 'لا يوجد عنوان' :
                          'لا يوجد عنوان')
                      }>
                        {customer.location?.fullAddress || 
                        (customer.location ? 
                          `${customer.location.street || ''}, ${customer.location.city || ''}, ${customer.location.home || ''}`.replace(/, ,/g, ',').replace(/^, |, $/g, '') || 'لا يوجد عنوان' :
                          'لا يوجد عنوان')
                        }
                      </span>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-foreground" />
                      <span className="text-foreground">{customer.ordersCount || 0}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <span className="font-semibold text-primary">{customer.totalSpending || 0} ج.م</span>
                  </td>
                  <td className="p-4">
                    <div className="flex gap-1">
                      {canViewCustomerHistory && (
                        <button
                          onClick={() => {
                            setSelectedCustomer(customer)
                            setShowHistoryModal(true)
                            setCurrentPage(1)
                            loadCustomerOrders(customer.id)
                          }}
                          className="p-2 rounded-lg text-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                          title="سجل الطلبات"
                        >
                          <ShoppingBag className="w-4 h-4" />
                        </button>
                      )}
                      {canManageCustomers && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEditCustomer(customer)}
                            className="p-2 rounded-lg text-white hover:bg-primary/10 hover:text-primary transition-colors"
                            title="تعديل بيانات العميل"
                          >
                            <Edit2 className="w-4 h-4 text-black" />
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalCustomers > 0 && (
          <div className="flex justify-center items-center gap-2 mt-6">
            <button
              onClick={() => handlePageChange(customersPage - 1)}
              disabled={customersPage === 1}
              className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-card-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              السابق
            </button>
            
            {/* Page Numbers */}
            {getVisiblePages().map((page) => (
              <button
                key={page}
                onClick={() => handlePageChange(page)}
                className={`px-3 py-2 rounded-lg transition-colors ${
                  customersPage === page
                    ? 'bg-primary text-white'
                    : 'border border-border bg-card hover:bg-card-hover'
                }`}
              >
                {page}
              </button>
            ))}
            
            <button
              onClick={() => handlePageChange(customersPage + 1)}
              disabled={customersPage === getTotalPages()}
              className="px-3 py-2 rounded-lg border border-border bg-card hover:bg-card-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              التالي
            </button>
          </div>
        )}
        
        {/* Page Info */}
        {totalCustomers > 0 && (
          <div className="text-center mt-4 text-foreground opacity-60">
            عرض {((customersPage - 1) * customersPerPage) + 1} إلى {Math.min(customersPage * customersPerPage, totalCustomers)} من أصل {totalCustomers} عميل
          </div>
        )}
      </div>

      {filteredCustomers.length === 0 && (
        <div className="card text-center py-12 mt-6">
          <Users className="w-16 h-16 mx-auto text-foreground mb-4" />
          <p className="text-lg text-foreground">لا يوجد عملاء</p>
          <p className="text-foreground">أضف عملاء لإدارتهم هنا</p>
        </div>
      )}

      {/* New Customer Modal */}
      {showNewCustomerForm && canManageCustomers && (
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
                      onChange={(e) => setNewCustomer({...newCustomer, name: e.target.value})}
                      className="input-field"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">رقم الهاتف *</label>
                    <input
                      type="tel"
                      placeholder="أدخل رقم الهاتف"
                      value={newCustomer.phoneNumber}
                      onChange={(e) => setNewCustomer({...newCustomer, phoneNumber: limitCustomerPhone(e.target.value)})}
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
                      onChange={(e) => setNewCustomer({...newCustomer, deliveryZoneId: e.target.value})}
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
                      onChange={(e) => setNewCustomer({...newCustomer, fullAddress: e.target.value})}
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

      {/* Customer History Modal */}
      <Modal
        isOpen={showHistoryModal}
        onClose={() => {
          setShowHistoryModal(false)
          setSelectedCustomer(null)
          setHistorySearchQuery("")
          setExpandedOrderId(null)
        }}
        title={`سجل طلبات العميل: ${selectedCustomer?.name || ""}`}
        size="3xl"
      >
        {selectedCustomer && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="card bg-card-hover p-3 border border-border/50 rounded-xl flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-foreground opacity-60">عدد الطلبات</p>
                  <p className="text-base font-bold text-foreground">{customerOrders.length || 0}</p>
                </div>
              </div>
              <div className="card bg-card-hover p-3 border border-border/50 rounded-xl flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-success/10 text-success flex items-center justify-center">
                  <Check className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-foreground opacity-60">إجمالي الإنفاق</p>
                  <p className="text-base font-bold text-success">{selectedCustomer.totalSpending || 0} ج.م</p>
                </div>
              </div>
            </div>

            {/* History Search if > 6 orders */}
            {customerOrders.length > 6 && (
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground opacity-50" />
                <input
                  type="text"
                  placeholder="بحث برقم الطلب..."
                  value={historySearchQuery}
                  onChange={(e) => {
                    setHistorySearchQuery(e.target.value)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      // Search is already reactive, just prevent form submission
                    }
                  }}
                  className="input-field pr-10 py-2 text-sm"
                />
              </div>
            )}

            <div className="card overflow-hidden border border-border/50 rounded-2xl">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-card-hover border-b border-border">
                      <th className="text-right p-3 text-[10px] font-bold text-foreground opacity-60 uppercase">الطلب</th>
                      <th className="text-right p-3 text-[10px] font-bold text-foreground opacity-60 uppercase">التاريخ</th>
                      <th className="text-right p-3 text-[10px] font-bold text-foreground opacity-60 uppercase">الحالة</th>
                      <th className="text-right p-3 text-[10px] font-bold text-foreground opacity-60 uppercase">المبلغ</th>
                      <th className="text-left p-3 text-[10px] font-bold text-foreground opacity-60 uppercase">تفاصيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {(() => {
                      const allCustomerOrders = customerOrders || []
                      const filteredOrders = allCustomerOrders.filter(o =>
                        o.orderNumber?.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
                        o.id.toString().includes(historySearchQuery.toLowerCase())
                      )

                      const indexOfLastOrder = currentPage * ordersPerPage
                      const indexOfFirstOrder = indexOfLastOrder - ordersPerPage
                      const currentOrders = filteredOrders.slice(indexOfFirstOrder, indexOfLastOrder)
                      const totalPages = Math.ceil(filteredOrders.length / ordersPerPage)

                      if (currentOrders.length === 0) {
                        return (
                          <tr>
                            <td colSpan="5" className="p-8 text-center text-foreground opacity-50 text-sm">لا يوجد نتائج للبحث</td>
                          </tr>
                        )
                      }

                      return (
                        <>
                          {currentOrders.map((order) => (
                            <React.Fragment key={order.id}>
                              <tr className="hover:bg-primary/5 transition-colors group">
                                <td className="p-3">
                                  <p className="font-bold text-sm text-foreground">{order.orderNumber}</p>
                                  <p className="text-[10px] opacity-60">{order.orderTypeName || 'N/A'}</p>
                                </td>
                                <td className="p-3 text-xs font-semibold text-foreground opacity-80">
                                  {new Date(order.orderedAt).toLocaleDateString("ar-EG", {
                                    year: "2-digit",
                                    month: "short",
                                    day: "numeric",
                                  })}
                                </td>
                                <td className="p-3">
                                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                    order.orderStatus === "Delivered" ? "bg-success/10 text-success border border-success/20" :
                                    order.orderStatus === "Cancelled" ? "bg-danger/10 text-danger border border-danger/20" :
                                    "bg-warning/10 text-warning border border-warning/20"
                                  }`}>
                                    {order.orderStatus === "Delivered" ? "تم التوصيل" : 
                                     order.orderStatus === "Cancelled" ? "ملغي" : 
                                     order.orderStatus === "Pending" ? "قيد الانتظار" :
                                     order.orderStatus}
                                  </span>
                                </td>
                                <td className="p-3 font-bold text-primary text-sm">{order.totalAmount} ج.م</td>
                                <td className="p-3 text-left">
                                  <button
                                    onClick={() => setExpandedOrderId(expandedOrderId === order.id ? null : order.id)}
                                    className={`p-1.5 rounded-lg transition-all ${expandedOrderId === order.id ? 'bg-primary text-white' : 'bg-card-hover text-foreground/50 hover:text-primary'}`}
                                  >
                                    <ChevronDown className={`w-4 h-4 transition-transform ${expandedOrderId === order.id ? 'rotate-180' : ''}`} />
                                  </button>
                                </td>
                              </tr>
                              {expandedOrderId === order.id && (
                                <tr className="bg-primary/5 animate-in slide-in-from-top-2 duration-200">
                                  <td colSpan="5" className="p-3 border-t border-primary/10">
                                    <div className="space-y-1 bg-card-hover rounded-xl p-3 border border-primary/10 shadow-inner">
                                      <p className="text-[10px] font-bold text-primary mb-2 border-b border-primary/10 pb-1">محتويات الطلب:</p>
                                      {order.orderItems && order.orderItems.length > 0 ? (
                                        order.orderItems.map((item, idx) => (
                                          <div key={idx} className="bg-background/50 rounded-lg p-2 border border-border/30">
                                            <div className="flex justify-between items-start text-xs mb-1">
                                              <div className="flex items-center gap-2">
                                                <span className="w-5 h-5 flex items-center justify-center bg-primary/10 text-primary rounded font-bold text-[10px]">{item.quantity}</span>
                                                <span className="font-medium text-foreground">{item.productName}</span>
                                              </div>
                                              <span className="font-bold text-foreground/80">{item.price} ج.م</span>
                                            </div>
                                            
                                            {/* Product Notes */}
                                            {item.notes && (
                                              <div className="mt-1 mb-2">
                                                <p className="text-[10px] font-medium text-foreground opacity-70 mb-1">ملاحظات:</p>
                                                <p className="text-[10px] text-foreground opacity-60 italic bg-warning/5 p-1 rounded border border-warning/10">
                                                  {item.notes}
                                                </p>
                                              </div>
                                            )}
                                            
                                            {/* Product Addons */}
                                            {item.addOn && item.addOn.length > 0 && (
                                              <div className="mt-1">
                                                <p className="text-[10px] font-medium text-foreground opacity-70 mb-1 flex items-center gap-1">
                                                  <Plus className="w-3 h-3" />
                                                  الإضافات:
                                                </p>
                                                <div className="space-y-0.5">
                                                  {item.addOn.map((addon, addonIdx) => (
                                                    <div key={addonIdx} className="flex justify-between text-[10px] text-foreground opacity-60 mr-2">
                                                      <span>{addon.name}</span>
                                                      <span>+{addon.price} ج.م</span>
                                                    </div>
                                                  ))}
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        ))
                                      ) : (
                                        <p className="text-xs text-foreground opacity-50">لا توجد عناصر في هذا الطلب</p>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}

                          {/* Pagination controls */}
                          {totalPages > 1 && (
                            <tr>
                              <td colSpan="5" className="p-4 bg-card-hover/30 border-t border-border mt-2">
                                <div className="flex items-center justify-between">
                                  <div className="flex gap-2">
                                    <button
                                      disabled={currentPage === 1}
                                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                      className="btn-secondary px-3 py-1.5 text-xs font-bold disabled:opacity-30"
                                    >
                                      السابق
                                    </button>
                                    <span className="flex items-center px-4 text-xs font-bold">
                                      {indexOfFirstOrder + 1}-{Math.min(indexOfLastOrder, filteredOrders.length)} من {filteredOrders.length}
                                    </span>
                                    <button
                                      disabled={currentPage === totalPages}
                                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                      className="btn-secondary px-3 py-1.5 text-xs font-bold disabled:opacity-30"
                                    >
                                      التالي
                                    </button>
                                  </div>
                                  <p className="text-[10px] font-bold opacity-60">إجمالي {filteredOrders.length} طلب</p>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      )
                    })()}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => {
                  setShowHistoryModal(false)
                  setSelectedCustomer(null)
                  setHistorySearchQuery("")
                  setExpandedOrderId(null)
                }}
                className="btn-primary w-full py-3 font-bold text-sm"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* New Customer Modal */}
      {showNewCustomerForm && canManageCustomers && (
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
                      onChange={(e) => setNewCustomer({...newCustomer, name: e.target.value})}
                      className="input-field"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">رقم الهاتف *</label>
                    <input
                      type="tel"
                      placeholder="أدخل رقم الهاتف"
                      value={newCustomer.phoneNumber}
                      onChange={(e) => setNewCustomer({...newCustomer, phoneNumber: limitCustomerPhone(e.target.value)})}
                      className="input-field"
                      dir="ltr"
                      inputMode="numeric"
                      maxLength={11}
                    />
                  </div>
                </div>
                
                {/* Address Information */}
                <div className="space-y-4 flex flex-col">
                  <h4 className="text-lg font-semibold text-foreground border-b border-border pb-2">بيانات العنوان</h4>
                  
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">منطقة التوصيل *</label>
                    <select
                      value={newCustomer.deliveryZoneId}
                      onChange={(e) => setNewCustomer({...newCustomer, deliveryZoneId: e.target.value})}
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
                      onChange={(e) => setNewCustomer({...newCustomer, fullAddress: e.target.value})}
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

      {showEditModal && canManageCustomers && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-background rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-foreground">تعديل بيانات العميل: {editingCustomer?.name || ""}</h3>
                <button
                  onClick={() => {
                    setShowEditModal(false)
                    setShowEditDetailedAddress(false)
                    setEditingCustomer(null)
                    setEditCustomerData({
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
                  }}
                  className="p-2 rounded-lg text-foreground hover:bg-muted transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6">
              <form onSubmit={handleUpdateCustomer}>
                {/* Edit Mode Selector */}
                <div className="flex gap-3 mb-6">
                  <button
                    type="button"
                    onClick={() => setEditMode('basic')}
                    className={`flex-1 px-4 py-3 rounded-xl border-2 transition-all font-medium ${
                      editMode === 'basic'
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
                    className={`flex-1 px-4 py-3 rounded-xl border-2 transition-all font-medium ${
                      editMode === 'primary'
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
                      className={`flex-1 px-4 py-3 rounded-xl border-2 transition-all font-medium ${
                        editMode === 'additional'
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
                      className={`flex-1 px-4 py-3 rounded-xl border-2 border-dashed transition-all font-medium ${
                        editMode === 'additional'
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
                    // Adding new additional location - show add button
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
                          setShowEditModal(false)
                          setShowPrimaryLocation(false)
                          setShowAdditionalLocation(false)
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
                    // Editing existing data or basic info - show save button
                    <>
                      <button type="submit" className="flex-1 btn-primary py-3">
                        حفظ التعديلات
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEditModal(false)
                          setShowPrimaryLocation(false)
                          setShowAdditionalLocation(false)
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
