// "use client"

import { createContext, useContext, useState } from "react"

const OrdersContext = createContext()

const initialDeliveryZones = [
  { id: 1, name: "المنطقة الشمالية", price: 15 },
  { id: 2, name: "المنطقة الجنوبية", price: 20 },
  { id: 3, name: "وسط المدينة", price: 10 },
]

const initialOrders = [
  {
    id: 1,
    orderNumber: "#1001",
    customer: "أحمد محمد",
    phone: "01012345678",
    address: "شارع التحرير، المنصورة",
    type: "delivery",
    status: "pending",
    items: [
      { name: "برجر كلاسيك", quantity: 2, price: 85 },
      { name: "بطاطس كبير", quantity: 1, price: 25 },
    ],
    total: 195,
    driver: null,
    createdAt: new Date(Date.now() - 15 * 60000).toISOString(),
    outAt: null,
    returnedAt: null,
    isSettled: false,
  },
  {
    id: 2,
    orderNumber: "#1002",
    customer: "سارة علي",
    phone: "01112345678",
    address: "شارع الجمهورية، طنطا",
    type: "delivery",
    status: "assigned",
    items: [
      { name: "بيتزا مارجريتا", quantity: 1, price: 120 },
      { name: "كولا كبير", quantity: 2, price: 30 },
    ],
    total: 150,
    driver: { id: 1, name: "محمد أحمد" },
    createdAt: new Date(Date.now() - 25 * 60000).toISOString(),
    outAt: new Date(Date.now() - 20 * 60000).toISOString(),
    returnedAt: null,
  },
  {
    id: 3,
    orderNumber: "#1003",
    customer: "علي حسن",
    phone: "01212345678",
    address: null,
    type: "dine_in",
    tableNumber: 5,
    status: "preparing",
    items: [
      { name: "شاورما لحم", quantity: 3, price: 135 },
      { name: "حمص", quantity: 1, price: 20 },
    ],
    total: 155,
    driver: null,
    createdAt: new Date(Date.now() - 10 * 60000).toISOString(),
  },
  {
    id: 4,
    orderNumber: "#1004",
    customer: "منى خالد",
    phone: "01512345678",
    address: null,
    type: "takeaway",
    status: "ready",
    items: [
      { name: "فراخ مشوية", quantity: 1, price: 150 },
      { name: "أرز", quantity: 1, price: 25 },
    ],
    total: 175,
    driver: null,
    createdAt: new Date(Date.now() - 5 * 60000).toISOString(),
  },
  {
    id: 5,
    orderNumber: "#1005",
    customer: "كريم سعيد",
    phone: "01098765432",
    address: "شارع النصر، دمياط",
    type: "delivery",
    status: "pending",
    items: [
      { name: "كباب مشكل", quantity: 2, price: 200 },
      { name: "سلطة خضراء", quantity: 1, price: 15 },
    ],
    total: 215,
    driver: null,
    createdAt: new Date(Date.now() - 8 * 60000).toISOString(),
  },
]

const initialDrivers = [
  { id: 1, name: "محمد أحمد", phone: "01011111111", status: "busy", activeOrders: 1 },
  { id: 2, name: "أحمد علي", phone: "01022222222", status: "available", activeOrders: 0 },
  { id: 3, name: "خالد محمود", phone: "01033333333", status: "available", activeOrders: 0 },
  { id: 4, name: "عمر حسين", phone: "01044444444", status: "offline", activeOrders: 0 },
]

const initialCustomers = [
  {
    id: 1,
    name: "أحمد محمد",
    phone: "01012345678",
    address: "شارع التحرير، المنصورة",
    totalOrders: 15,
    totalSpent: 2500,
  },
  { id: 2, name: "سارة علي", phone: "01112345678", address: "شارع الجمهورية، طنطا", totalOrders: 8, totalSpent: 1200 },
  { id: 3, name: "علي حسن", phone: "01212345678", address: "شارع السلام، القاهرة", totalOrders: 22, totalSpent: 3800 },
  { id: 4, name: "منى خالد", phone: "01512345678", address: "شارع النيل، الإسكندرية", totalOrders: 5, totalSpent: 750 },
  { id: 5, name: "كريم سعيد", phone: "01098765432", address: "شارع النصر، دمياط", totalOrders: 12, totalSpent: 1900 },
]

const initialCategories = [
  { id: 1, name: "كشري", icon: "🍛", productsCount: 8 },
  { id: 2, name: "إضافات", icon: "➕", productsCount: 6 },
  { id: 3, name: "المشروبات", icon: "🥤", productsCount: 12 },
  { id: 4, name: "حلويات", icon: "🍮", productsCount: 5 },
]

const initialProducts = [
  { id: 1, name: "كشري عادي", category: "كشري", price: 35, available: true },
  { id: 2, name: "كشري بالدجاج", category: "كشري", price: 55, available: true },
  { id: 3, name: "كشري باللحم", category: "كشري", price: 65, available: true },
  { id: 4, name: "كشري بالكبدة", category: "كشري", price: 45, available: true },
  { id: 5, name: "كشري بالشاورما", category: "كشري", price: 60, available: true },
  { id: 6, name: "كشري بالسجق", category: "كشري", price: 50, available: true },
  { id: 7, name: "كشري بالبصل", category: "كشري", price: 40, available: true },
  { id: 8, name: "كشري بالبيض", category: "كشري", price: 42, available: true },
  { id: 9, name: "إضافة أرز", category: "إضافات", price: 10, available: true },
  { id: 10, name: "إضافة عدس", category: "إضافات", price: 8, available: true },
  { id: 11, name: "إضافة مكرونة", category: "إضافات", price: 8, available: true },
  { id: 12, name: "إضافة حمص", category: "إضافات", price: 7, available: true },
  { id: 13, name: "إضافة خل", category: "إضافات", price: 5, available: true },
  { id: 14, name: "إضافة طماطم", category: "إضافات", price: 5, available: true },
  { id: 15, name: "كولا", category: "المشروبات", price: 15, available: true },
  { id: 16, name: "عصير برتقال", category: "المشروبات", price: 20, available: true },
  { id: 17, name: "عصير مانجو", category: "المشروبات", price: 25, available: true },
  { id: 18, name: "مياه غازية", category: "المشروبات", price: 12, available: true },
  { id: 19, name: "مياه معدنية", category: "المشروبات", price: 8, available: true },
  { id: 20, name: "شاي", category: "المشروبات", price: 10, available: true },
  { id: 21, name: "رز باللبن", category: "حلويات", price: 25, available: true },
  { id: 22, name: "رز بلبن فرن", category: "حلويات", price: 30, available: true },
  { id: 23, name: "جيلي", category: "حلويات", price: 15, available: true },
  { id: 24, name: "مهلبية", category: "حلويات", price: 20, available: true },
  { id: 25, name: "أم علي", category: "حلويات", price: 28, available: true },
]

export function OrdersProvider({ children }) {
  const [orders, setOrders] = useState(initialOrders)
  const [drivers, setDrivers] = useState(initialDrivers)
  const [customers, setCustomers] = useState(initialCustomers)
  const [categories, setCategories] = useState(initialCategories)
  const [products, setProducts] = useState(initialProducts)
  const [deliveryZones, setDeliveryZones] = useState(initialDeliveryZones)

  const addOrder = (order) => {
    const newOrder = {
      ...order,
      id: orders.length + 1,
      orderNumber: `#${1000 + orders.length + 1}`,
      createdAt: new Date().toISOString(),
      outAt: null,
      returnedAt: null,
      isSettled: false,
    }
    setOrders([newOrder, ...orders])
    return newOrder
  }

  const updateOrderStatus = (orderId, status) => {
    setOrders((prevOrders) => {
      let driverToRelease = null
      const updatedOrders = prevOrders.map((order) => {
        if (order.id !== orderId) return order

        const updates = { status }
        const now = new Date().toISOString()

        if (status === "shipped") {
          updates.outAt = now
        } else if (status === "delivered") {
          updates.returnedAt = now
          updates.finishedAt = now
          if (order.isSettled === undefined) updates.isSettled = false
          if (order.driver) {
            driverToRelease = order.driver.id
          }
        }

        return { ...order, ...updates }
      })

      if (driverToRelease) {
        setDrivers((prevDrivers) =>
          prevDrivers.map((d) => {
            if (d.id === driverToRelease) {
              const newActiveOrders = Math.max(0, d.activeOrders - 1)
              return {
                ...d,
                activeOrders: newActiveOrders,
                status: newActiveOrders === 0 ? "available" : d.status,
              }
            }
            return d
          }),
        )
      }

      return updatedOrders
    })
  }

  const assignDriver = (orderId, driver) => {
    setOrders((prevOrders) => {
      let previousDriverId = null
      const updatedOrders = prevOrders.map((order) => {
        if (order.id === orderId) {
          if (order.driver) {
            previousDriverId = order.driver.id
          }
          return { ...order, driver, status: "assigned" }
        }
        return order
      })

      setDrivers((prevDrivers) =>
        prevDrivers.map((d) => {
          if (d.id === driver.id) {
            return { ...d, status: "busy", activeOrders: d.activeOrders + 1 }
          }
          if (previousDriverId && d.id === previousDriverId) {
            const newActiveOrders = Math.max(0, d.activeOrders - 1)
            return {
              ...d,
              activeOrders: newActiveOrders,
              status: newActiveOrders === 0 ? "available" : d.status,
            }
          }
          return d
        }),
      )

      return updatedOrders
    })
  }

  const updateOrderTime = (orderId, type, time) => {
    setOrders(orders.map((order) => (order.id === orderId ? { ...order, [type]: time } : order)))
  }

  const settleDriverOrders = (driverId, orderIds = null) => {
    const now = new Date().toISOString()
    setOrders(prev => prev.map(order => {
      const isTargetDriver = order.driver?.id === driverId
      const isDelivered = order.status === "delivered"
      const isNotSettled = !order.isSettled
      const isSelected = orderIds ? orderIds.includes(order.id) : true

      if (isTargetDriver && isDelivered && isNotSettled && isSelected) {
        return { ...order, isSettled: true, settledAt: now }
      }
      return order
    }))
  }

  const addDriver = (driver) => {
    const newDriver = {
      ...driver,
      id: drivers.length + 1,
      status: "available",
      activeOrders: 0,
    }
    setDrivers([...drivers, newDriver])
    return newDriver
  }

  const updateDriver = (driverId, data) => {
    setDrivers(drivers.map((d) => (d.id === driverId ? { ...d, ...data } : d)))
  }

  const deleteDriver = (driverId) => {
    setDrivers(drivers.filter((d) => d.id !== driverId))
  }

  const addCustomer = (customer) => {
    const newCustomer = {
      ...customer,
      id: customers.length + 1,
      totalOrders: 0,
      totalSpent: 0,
    }
    setCustomers([...customers, newCustomer])
    return newCustomer
  }

  const updateCustomer = (customerId, data) => {
    setCustomers(customers.map((c) => (c.id === customerId ? { ...c, ...data } : c)))
  }

  const deleteCustomer = (customerId) => {
    setCustomers(customers.filter((c) => c.id !== customerId))
  }

  const addCategory = (category) => {
    const newCategory = {
      ...category,
      id: categories.length + 1,
      productsCount: 0,
    }
    setCategories([...categories, newCategory])
    return newCategory
  }

  const updateCategory = (categoryId, data) => {
    setCategories(categories.map((c) => (c.id === categoryId ? { ...c, ...data } : c)))
  }

  const deleteCategory = (categoryId) => {
    setCategories(categories.filter((c) => c.id !== categoryId))
  }

  const addProduct = (product) => {
    const newProduct = {
      ...product,
      id: products.length + 1,
      available: true,
    }
    setProducts([...products, newProduct])
    return newProduct
  }

  const updateProduct = (productId, data) => {
    setProducts(products.map((p) => (p.id === productId ? { ...p, ...data } : p)))
  }

  const deleteProduct = (productId) => {
    setProducts(products.filter((p) => p.id !== productId))
  }

  const addDeliveryZone = (zone) => {
    const newZone = {
      ...zone,
      id: deliveryZones.length + 1,
    }
    setDeliveryZones([...deliveryZones, newZone])
    return newZone
  }

  const updateDeliveryZone = (zoneId, data) => {
    setDeliveryZones(deliveryZones.map((z) => (z.id === zoneId ? { ...z, ...data } : z)))
  }

  const deleteDeliveryZone = (zoneId) => {
    setDeliveryZones(deliveryZones.filter((z) => z.id !== zoneId))
  }

  return (
    <OrdersContext.Provider
      value={{
        orders,
        drivers,
        customers,
        categories,
        products,
        deliveryZones,
        addOrder,
        updateOrderStatus,
        assignDriver,
        updateOrderTime,
        settleDriverOrders,
        addDriver,
        updateDriver,
        deleteDriver,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        addCategory,
        updateCategory,
        deleteCategory,
        addProduct,
        updateProduct,
        deleteProduct,
        addDeliveryZone,
        updateDeliveryZone,
        deleteDeliveryZone,
      }}
    >
      {children}
    </OrdersContext.Provider>
  )
}

export const useOrders = () => {
  const context = useContext(OrdersContext)
  if (!context) {
    throw new Error("useOrders must be used within OrdersProvider")
  }
  return context
}







