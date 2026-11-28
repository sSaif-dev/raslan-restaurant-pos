import { useState, useEffect } from "react"
import { useSearchParams } from "react-router-dom"
import { useOrders } from "../../contexts/orders-context"
import { useAuth } from "../../contexts/auth-context"
import reportsAPI from "../../services/reportsAPI"
import { toast } from "react-hot-toast"
import { TrendingUp, TrendingDown, ShoppingCart, Users, DollarSign, Package, Calendar, Download, PieChart as PieChartIcon, Clock, Truck, Layers, Activity, ChevronRight, Printer, Check, X } from "lucide-react"
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Legend,
} from "recharts"

const orderRateData = [
  { day: "السبت", orders: 12 },
  { day: "الأحد", orders: 25 },
  { day: "الإثنين", orders: 45 },
  { day: "الثلاثاء", orders: 38 },
  { day: "الأربعاء", orders: 32 },
  { day: "الخميس", orders: 55 },
  { day: "الجمعة", orders: 70 },
  { day: "اليوم", orders: 42 },
]

const dailySalesData = [
  { day: "السبت", sales: 2500 },
  { day: "الأحد", sales: 4200 },
  { day: "الإثنين", sales: 3800 },
  { day: "الثلاثاء", sales: 5100 },
  { day: "الأربعاء", sales: 4800 },
  { day: "الخميس", sales: 6200 },
  { day: "الجمعة", sales: 7500 },
]

const hourlyData = [
  { hour: "12 PM", orders: 15 },
  { hour: "1 PM", orders: 25 },
  { hour: "2 PM", orders: 18 },
  { hour: "3 PM", orders: 12 },
  { hour: "4 PM", orders: 10 },
  { hour: "5 PM", orders: 22 },
  { hour: "6 PM", orders: 35 },
  { hour: "7 PM", orders: 48 },
  { hour: "8 PM", orders: 55 },
  { hour: "9 PM", orders: 42 },
  { hour: "10 PM", orders: 30 },
  { hour: "11 PM", orders: 15 },
]

export default function ReportsPage({ printMode = false }) {
  const { orders, customers, products, drivers, categories } = useOrders()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const reportType = searchParams.get("type") || "financial" // financial, products, operations
  const [timeFilter, setTimeFilter] = useState("day")
  const [financialData, setFinancialData] = useState(null)
  const [loadingFinancialData, setLoadingFinancialData] = useState(false)
  const [driversPerformance, setDriversPerformance] = useState(null)
  const [loadingDriversPerformance, setLoadingDriversPerformance] = useState(false)
  const [ordersGraphData, setOrdersGraphData] = useState(null)
  const [loadingOrdersGraphData, setLoadingOrdersGraphData] = useState(false)
  const [productsAnalysisData, setProductsAnalysisData] = useState(null)
  const [loadingProductsAnalysisData, setLoadingProductsAnalysisData] = useState(false)
  const [ordersTypeDistribution, setOrdersTypeDistribution] = useState(null)
  const [loadingOrdersTypeDistribution, setLoadingOrdersTypeDistribution] = useState(false)
  const [peakTimesData, setPeakTimesData] = useState(null)
  const [loadingPeakTimesData, setLoadingPeakTimesData] = useState(false)
  const [showPrintModal, setShowPrintModal] = useState(printMode)
  const [isQueuePrinting, setIsQueuePrinting] = useState(false)
  const [selectedReports, setSelectedReports] = useState({
    // Financial Reports
    financialSummary: false,
    financialDailySales: false,
    // Products Reports
    productsSummary: false,
    productsTop10: false,
    // Operations Reports
    operationsOrderTypes: false,
    operationsDailyOrders: false,
    operationsPeakTimes: false,
    operationsDriversSummary: false,
    operationsDriversTable: false,
  })

  const selectedReportsCount = Object.values(selectedReports).filter(Boolean).length
  const totalReportsCount = Object.keys(selectedReports).length
  const hasSelectedReports = selectedReportsCount > 0
  const ENGLISH_DIGITS_LOCALE = 'ar-EG-u-nu-latn'

  const setAllReportsSelection = (value) => {
    setSelectedReports((prev) =>
      Object.keys(prev).reduce((acc, key) => {
        acc[key] = value
        return acc
      }, {})
    )
  }

  useEffect(() => {
    setShowPrintModal(printMode)
  }, [printMode])

  // When on print tab, load all report data for selected period
  useEffect(() => {
    if (!printMode && !showPrintModal) return
    const daysMap = { day: 24, week: 7, month: 30, year: 365 }
    const days = daysMap[timeFilter] ?? daysMap.day
    fetchFinancialData(days)
    fetchOrdersGraphData(days)
    fetchProductsAnalysisData(days)
    fetchOrdersTypeDistribution(days)
    fetchPeakTimesData(days)
    fetchDriversPerformance(days)
  }, [printMode, showPrintModal, timeFilter])

  // Fetch financial data from API
  const fetchFinancialData = async (days) => {
    try {
      setLoadingFinancialData(true)
      const data = await reportsAPI.getSalesAndFinanceHeaderCards(days)
      setFinancialData(data)
    } catch (error) {
      console.error('Error fetching financial data:', error)
    } finally {
      setLoadingFinancialData(false)
    }
  }

  // Fetch drivers performance data from API
  const fetchDriversPerformance = async (days) => {
    try {
      setLoadingDriversPerformance(true)
      const data = await reportsAPI.getDriversPerformanceReport(days)
      setDriversPerformance(data)
    } catch (error) {
      console.error('Error fetching drivers performance:', error)
    } finally {
      setLoadingDriversPerformance(false)
    }
  }

  // Fetch orders graph data from API
  const fetchOrdersGraphData = async (days) => {
    try {
      setLoadingOrdersGraphData(true)
      const data = await reportsAPI.getOrdersGraphReport(days)
      setOrdersGraphData(data)
    } catch (error) {
      console.error('Error fetching orders graph data:', error)
    } finally {
      setLoadingOrdersGraphData(false)
    }
  }

  // Fetch products analysis data from API
  const fetchProductsAnalysisData = async (days) => {
    try {
      setLoadingProductsAnalysisData(true)
      const data = await reportsAPI.getProductsAnalysisReports(days)
      setProductsAnalysisData(data)
    } catch (error) {
      console.error('Error fetching products analysis data:', error)
    } finally {
      setLoadingProductsAnalysisData(false)
    }
  }

  // Fetch orders type distribution from API
  const fetchOrdersTypeDistribution = async (days) => {
    try {
      setLoadingOrdersTypeDistribution(true)
      const data = await reportsAPI.getOrdersTypeDistribution(days)
      setOrdersTypeDistribution(data)
    } catch (error) {
      console.error('Error fetching orders type distribution:', error)
    } finally {
      setLoadingOrdersTypeDistribution(false)
    }
  }

  // Fetch peak times data from API
  const fetchPeakTimesData = async (days) => {
    try {
      setLoadingPeakTimesData(true)
      const data = await reportsAPI.getPeakTimesReport(days)
      setPeakTimesData(data)
    } catch (error) {
      console.error('Error fetching peak times data:', error)
    } finally {
      setLoadingPeakTimesData(false)
    }
  }

  // Fetch financial data when time filter changes
  useEffect(() => {
    if (printMode || showPrintModal) return
    if (reportType === "financial") {
      const daysMap = {
        day: 24,    // اليوم
        week: 7,    // الأسبوع
        month: 30,  // الشهر
        year: 365    // السنة
      }
      const days = daysMap[timeFilter] ?? daysMap.day
      fetchFinancialData(days)
      fetchOrdersGraphData(days)
    }
  }, [timeFilter, reportType, printMode, showPrintModal])

  // Fetch drivers performance when operations tab is active
  useEffect(() => {
    if (printMode || showPrintModal) return
    if (reportType === "operations") {
      const daysMap = {
        day: 24,    // اليوم
        week: 7,    // الأسبوع
        month: 30,  // الشهر
        year: 365    // السنة
      }
      const days = daysMap[timeFilter] ?? daysMap.day
      fetchDriversPerformance(days)
      fetchOrdersTypeDistribution(days)
      fetchPeakTimesData(days)
    }
  }, [timeFilter, reportType, printMode, showPrintModal])

  // Fetch products analysis data when products tab is active
  useEffect(() => {
    if (printMode || showPrintModal) return
    if (reportType === "products") {
      const daysMap = {
        day: 24,    // اليوم
        week: 7,    // الأسبوع
        month: 30,  // الشهر
        year: 365    // السنة
      }
      fetchProductsAnalysisData(daysMap[timeFilter])
    }
  }, [timeFilter, reportType, printMode, showPrintModal])

  // Format time function for better readability
  const formatTime = (timeString) => {
    try {
      // Handle different time formats
      if (timeString.includes(':')) {
        const [hours, minutes] = timeString.split(':')
        const hour = parseInt(hours)
        const period = hour >= 12 ? 'مساءً' : 'صباحاً'
        const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour
        return `${displayHour} ${period}`
      }
      // Handle numeric hour (like "9" or "09")
      const hour = parseInt(timeString)
      if (!isNaN(hour)) {
        const period = hour >= 12 ? 'مساءً' : 'صباحاً'
        const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour
        return `${displayHour} ${period}`
      }
      return timeString
    } catch (error) {
      return timeString
    }
  }

  // Calculate statistics
  const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0)
  const totalOrders = orders.length
  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0

  const deliveryOrders = orders.filter((o) => o.type === "delivery")
  const dineInOrders = orders.filter((o) => o.type === "dine_in")
  const takeawayOrders = orders.filter((o) => o.type === "takeaway")

  // Category Breakdown
  const categoryStats = categories.map(cat => {
    const catProducts = products.filter(p => p.category === cat.name)
    const catSales = orders.reduce((sum, order) => {
      const catItems = order.items.filter(item => catProducts.some(p => p.name === item.name))
      return sum + catItems.reduce((s, i) => s + (i.price * i.quantity), 0)
    }, 0)
    return { name: cat.name, value: catSales }
  }).filter(c => c.value > 0).sort((a, b) => b.value - a.value)

  const productSales = {}
  orders.forEach((order) => {
    order.items?.forEach((item) => {
      if (productSales[item.name]) {
        productSales[item.name].quantity += item.quantity
        productSales[item.name].revenue += item.price * item.quantity
      } else {
        productSales[item.name] = {
          name: item.name,
          quantity: item.quantity,
          revenue: item.price * item.quantity,
        }
      }
    })
  })
  const topProducts = Object.values(productSales)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 10)

  const financialStats = [
    {
      title: "إجمالي المبيعات",
      value: financialData ? `${(financialData.totalSales ?? 0).toLocaleString(ENGLISH_DIGITS_LOCALE)} ج.م` : "0 ج.م",
      icon: DollarSign,
      color: "primary",
      trend: 12.5,
    },
    {
      title: "عدد الطلبات",
      value: financialData ? (financialData.numberOfOrders ?? 0).toLocaleString(ENGLISH_DIGITS_LOCALE) : "0",
      icon: ShoppingCart,
      color: "info",
      trend: 8.2,
    },
    {
      title: "متوسط قيمة الطلب",
      value: financialData ? `${parseFloat(financialData.averageOrderValue ?? 0).toFixed(1)} ج.م` : "0.0 ج.م",
      icon: Package,
      color: "success",
      trend: 3.1,
    },
  ]


  const productStats = [
    {
      title: "أصناف مباعة",
      value: productsAnalysisData ? productsAnalysisData.length : 0,
      icon: Package,
      color: "primary",
      trend: null,
    },
    {
      title: "أفضل منتج",
      value: productsAnalysisData && productsAnalysisData.length > 0 ? productsAnalysisData[0].productName : "---",
      icon: TrendingUp,
      color: "warning",
      trend: null,
    },
    {
      title: "إيرادات الأصناف",
      value: productsAnalysisData ? `${productsAnalysisData.reduce((sum, product) => sum + product.totalSalesAmount, 0).toLocaleString(ENGLISH_DIGITS_LOCALE)} ج.م` : "0 ج.م",
      icon: DollarSign,
      color: "success",
      trend: null,
    },
  ]

  const operationalStats = [
    {
      title: "طلبات الديلفري",
      value: ordersTypeDistribution ? ordersTypeDistribution.find(item => item.orderTypeName === "Delivery")?.numberOfOrders || 0 : 0,
      icon: Truck,
      color: "primary",
      trend: null,
    },
    {
      title: "طلبات الصالة",
      value: ordersTypeDistribution ? ordersTypeDistribution.find(item => item.orderTypeName === "DineIn")?.numberOfOrders || 0 : 0,
      icon: Users,
      color: "warning",
      trend: null,
    },
    {
      title: "طلبات التيك أواي",
      value: ordersTypeDistribution ? ordersTypeDistribution.find(item => item.orderTypeName === "TakeAway")?.numberOfOrders || 0 : 0,
      icon: ShoppingCart,
      color: "info",
      trend: null,
    },
  ]

  const getActiveStats = () => {
    switch (reportType) {
      case "products": return productStats
      case "operations": return operationalStats
      default: return financialStats
    }
  }

  const getPageTitle = () => {
    switch (reportType) {
      case "products": return "تحليل المنتجات والأصناف"
      case "operations": return "الأداء والتشغيل"
      default: return "التقارير المالية والمبيعات"
    }
  }

  const timeFilters = [
    { id: "day", label: "اليوم" },
    { id: "week", label: "الأسبوع" },
    { id: "month", label: "الشهر" },
    { id: "year", label: "السنة" },
  ]

  const activeStats = getActiveStats()

  // Helper function to format currency
  const formatCurrency = (amount) => {
    if (!amount && amount !== 0) return '0.00'
    return parseFloat(amount).toLocaleString(ENGLISH_DIGITS_LOCALE, { 
      minimumFractionDigits: 2, 
      maximumFractionDigits: 2 
    })
  }

  // Helper function to format currency with 1 decimal (for average order value)
  const formatCurrencyOneDecimal = (amount) => {
    if (!amount && amount !== 0) return '0.0'
    return parseFloat(amount).toLocaleString(ENGLISH_DIGITS_LOCALE, { 
      minimumFractionDigits: 1, 
      maximumFractionDigits: 1 
    })
  }

  // Helper function to format numbers
  const formatNumber = (num) => {
    if (!num && num !== 0) return '0'
    return parseInt(num).toLocaleString(ENGLISH_DIGITS_LOCALE)
  }

  // Helper function to get time filter label
  const getTimeFilterLabel = () => {
    const labels = {
      day: 'اليوم',
      week: 'الأسبوع',
      month: 'الشهر',
      year: 'السنة'
    }
    return labels[timeFilter] || 'الفترة المحددة'
  }

  const getDayName = (value) => {
  if (!value) return 'يوم'

  const dayMap = {
    Saturday: 'السبت',
    Sunday: 'الأحد',
    Monday: 'الإثنين',
    Tuesday: 'الثلاثاء',
    Wednesday: 'الأربعاء',
    Thursday: 'الخميس',
    Friday: 'الجمعة',
  }

  // لو القيمة اسم يوم بالإنجليزي
  if (typeof value === 'string' && dayMap[value]) {
    return dayMap[value]
  }

  try {
    let date

    // لو جاي تاريخ بصيغة yyyy-MM-dd
    if (typeof value === 'string' && value.includes('-')) {
      const [year, month, day] = value.split('-')
      date = new Date(+year, +month - 1, +day)
    } else {
      date = new Date(value)
    }

    // لو التاريخ مش صالح
    if (isNaN(date.getTime())) return value

    return date.toLocaleDateString('ar-EG', { weekday: 'long' })
  } catch {
    return value
  }
}


  // Print functions
  const buildPrintableReportText = () => {
    const currentDate = new Date()
    const dateStr = currentDate.toLocaleDateString(ENGLISH_DIGITS_LOCALE, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    })
    const timeStr = currentDate.toLocaleTimeString(ENGLISH_DIGITS_LOCALE, {
      hour: "2-digit",
      minute: "2-digit",
    })

    const lines = []
    const separator = "----------------------------------------"

    const appendSectionHeader = (title) => {
      lines.push("")
      lines.push(separator)
      lines.push(title)
      lines.push(separator)
    }

    lines.push("========================================")
    lines.push("              RASLAN")
    lines.push("              رسلان")
    lines.push("========================================")
    lines.push("مطعم رسلان")
    lines.push("إيصال ملخص التقارير")
    lines.push(`التاريخ: ${dateStr}`)
    lines.push(`الوقت: ${timeStr}`)
    lines.push(`الفترة: ${getTimeFilterLabel()}`)
    lines.push(`عدد التقارير المختارة: ${selectedReportsCount}`)
    lines.push(separator)

    if (selectedReports.financialSummary) {
      appendSectionHeader("الملخص المالي")
      lines.push(`إجمالي المبيعات: ${financialData ? `${formatCurrency(financialData.totalSales)} EGP` : "0.00 EGP"}`)
      lines.push(`عدد الطلبات: ${financialData ? formatNumber(financialData.numberOfOrders) : "0"}`)
      lines.push(`متوسط الطلب: ${financialData ? `${formatCurrencyOneDecimal(financialData.averageOrderValue)} EGP` : "0.0 EGP"}`)
    }

    if (selectedReports.financialDailySales || selectedReports.operationsDailyOrders) {
      appendSectionHeader("الطلبات اليومية")
      if (ordersGraphData && ordersGraphData.length > 0) {
        ordersGraphData.forEach((item, index) => {
          const dayValue = item.Day || item.day || item.date || "Day"
          const dayLabel = getDayName(dayValue)
          const ordersCount = item.NumberOfOrders || item.numberOfOrders || item.orders || item.orderCount || 0
          const sales = item.TotalSales || item.totalSales || item.sales || item.revenue || 0
          lines.push(
            `${index + 1}. ${dayLabel} | الطلبات: ${formatNumber(ordersCount)} | المبيعات: ${formatCurrency(sales)} EGP`
          )
        })
      } else {
        lines.push("لا توجد بيانات طلبات يومية للفترة المحددة.")
      }
    }

    if (selectedReports.productsSummary) {
      const totalProductsRevenue = productsAnalysisData
        ? productsAnalysisData.reduce((sum, p) => sum + (p.totalSalesAmount || 0), 0)
        : 0
      const totalProductsQuantity = productsAnalysisData
        ? productsAnalysisData.reduce((sum, p) => sum + (p.totalQuantitySold || p.totalQuantity || 0), 0)
        : 0

      appendSectionHeader("ملخص المنتجات")
      lines.push(`عدد المنتجات المباعة: ${productsAnalysisData ? formatNumber(productsAnalysisData.length) : "0"}`)
      lines.push(`إجمالي الكمية: ${formatNumber(totalProductsQuantity)}`)
      lines.push(`إجمالي الإيراد: ${formatCurrency(totalProductsRevenue)} EGP`)
    }

    if (selectedReports.productsTop10) {
      appendSectionHeader("أفضل 10 منتجات")
      if (productsAnalysisData && productsAnalysisData.length > 0) {
        productsAnalysisData.slice(0, 10).forEach((product, index) => {
          const quantity = product.totalQuantitySold || product.totalQuantity || 0
          const sales = product.totalSalesAmount || product.totalRevenue || 0
          lines.push(
            `${index + 1}. ${product.productName || product.name || "غير معروف"} | الكمية: ${formatNumber(quantity)} | المبيعات: ${formatCurrency(sales)} EGP`
          )
        })
      } else {
        lines.push("لا توجد بيانات منتجات للفترة المحددة.")
      }
    }

    if (selectedReports.operationsOrderTypes) {
      appendSectionHeader("توزيع أنواع الطلبات")
      if (ordersTypeDistribution && ordersTypeDistribution.length > 0) {
        ordersTypeDistribution.forEach((orderType) => {
          const typeName = orderType.OrderTypeName || orderType.orderTypeName || "غير معروف"
          const ordersCount = orderType.NumberOfOrders || orderType.numberOfOrders || 0
          lines.push(`${typeName}: ${formatNumber(ordersCount)} طلب`)
        })
      } else {
        lines.push("لا توجد بيانات أنواع طلبات للفترة المحددة.")
      }
    }

    if (selectedReports.operationsPeakTimes) {
      appendSectionHeader("أوقات الذروة")
      if (peakTimesData && peakTimesData.length > 0) {
        peakTimesData.slice(0, 12).forEach((item, index) => {
          const hour = item.Hour || item.hour || "N/A"
          const ordersCount = item.NumberOfOrders || item.numberOfOrders || 0
          lines.push(`${index + 1}. ${formatTime(hour)} | الطلبات: ${formatNumber(ordersCount)}`)
        })
      } else {
        lines.push("لا توجد بيانات أوقات ذروة للفترة المحددة.")
      }
    }

    if (selectedReports.operationsDriversSummary) {
      appendSectionHeader("ملخص الطيارين")
      if (driversPerformance && driversPerformance.length > 0) {
        const totalDeliveries = driversPerformance.reduce((sum, d) => sum + (d.totalDeliveries || d.TotalDeliveries || 0), 0)
        const avgDeliveryTime = driversPerformance.reduce((sum, d) => {
          const value = d.averageDeliveryTimeMinutes || d.AverageDeliveryTimeMinutes || d.averageDeliveryTime || d.AverageDeliveryTime || 0
          return sum + value
        }, 0) / driversPerformance.length

        lines.push(`عدد الطيارين: ${formatNumber(driversPerformance.length)}`)
        lines.push(`إجمالي عمليات التوصيل: ${formatNumber(totalDeliveries)}`)
        lines.push(`متوسط وقت التوصيل: ${parseFloat(avgDeliveryTime).toFixed(1)} دقيقة`)
      } else {
        lines.push("لا توجد بيانات أداء طيارين للفترة المحددة.")
      }
    }

    if (selectedReports.operationsDriversTable) {
      appendSectionHeader("جدول الطيارين")
      if (driversPerformance && driversPerformance.length > 0) {
        driversPerformance.forEach((driver, index) => {
          const deliveries = driver.totalDeliveries || driver.TotalDeliveries || 0
          const avgTime = driver.averageDeliveryTimeMinutes || driver.AverageDeliveryTimeMinutes || driver.averageDeliveryTime || driver.AverageDeliveryTime || 0
          const driverName = driver.driverName || driver.DriverName || "غير معروف"
          lines.push(`${index + 1}. ${driverName} | التوصيلات: ${formatNumber(deliveries)} | المتوسط: ${parseFloat(avgTime).toFixed(1)} دقيقة`)
        })
      } else {
        lines.push("لا توجد بيانات جدول طيارين للفترة المحددة.")
      }
    }

    lines.push("")
    lines.push(separator)
    lines.push("تم الإنشاء بواسطة نظام مطعم رسلان")
    return lines.join("\n")
  }

  const handlePrintReports = async () => {
    if (!hasSelectedReports) {
      toast.error("اختر تقرير واحد على الأقل للطباعة")
      return
    }

    try {
      setIsQueuePrinting(true)

      const printableText = buildPrintableReportText()
      const result = await reportsAPI.enqueueReportPrint({
        timeFilterKey: timeFilter,
        timeFilterLabel: getTimeFilterLabel(),
        selectedReportsCount,
        printableText,
      })

      toast.success(`تم إرسال التقرير للطباعة (Queue #${result?.printingQueueId || result?.PrintingQueueId || "-"})`)

      if (!printMode) {
        setShowPrintModal(false)
      }
    } catch (error) {
      console.error("Error enqueueing report print request:", error)
      const responseData = error?.response?.data
      const serverMessage =
        (typeof responseData === "string" && responseData) ||
        responseData?.message ||
        responseData?.title ||
        ""

      toast.error(serverMessage || "تعذر إرسال التقرير للطباعة")
    } finally {
      setIsQueuePrinting(false)
    }
  }

  const generatePrintContent = () => {
    const currentDate = new Date()
    const dateStr = currentDate.toLocaleDateString(ENGLISH_DIGITS_LOCALE, { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    })
    const timeStr = currentDate.toLocaleTimeString(ENGLISH_DIGITS_LOCALE, { 
      hour: '2-digit', 
      minute: '2-digit' 
    })
    
    let content = `
      <div class="header">
        <img src="/logo.png" alt="مطعم رسلان" style="display:block;margin:0 auto 10px;max-width:110px;max-height:80px;object-fit:contain;" />
        <h1>تقرير المطعم الشامل</h1>
        <div class="subtitle">نظام إدارة مطعم رسلان · ${dateStr} · ${timeStr} · الفترة: ${getTimeFilterLabel()}</div>
      </div>
    `

    // Financial Reports
    if (selectedReports.financialSummary || selectedReports.financialDailySales) {
      content += `
        <div class="section">
          <div class="section-header">
            <span>📊</span>
            <span>التقارير المالية والمبيعات</span>
          </div>
      `
      
      if (selectedReports.financialSummary) {
        content += `
          <div class="stats-grid">
        `
        
        financialStats.forEach(stat => {
          content += `
            <div class="stat-card">
              <div class="stat-value">${stat.value}</div>
              <div class="stat-label">${stat.title}</div>
            </div>
          `
        })
        
        content += `
          </div>
          
          <div class="summary-box">
            <h4>ملخص الأداء المالي</h4>
            <div class="summary-row">
              <span>إجمالي المبيعات:</span>
              <span class="text-bold text-primary">${financialData ? formatCurrency(financialData.totalSales) + ' ج.م' : '0.00 ج.م'}</span>
            </div>
            <div class="summary-row">
              <span>عدد الطلبات:</span>
              <span class="text-bold">${financialData ? formatNumber(financialData.numberOfOrders) : '0'}</span>
            </div>
            <div class="summary-row">
              <span>متوسط قيمة الطلب:</span>
              <span class="text-bold">${financialData ? formatCurrencyOneDecimal(financialData.averageOrderValue) + ' ج.م' : '0.0 ج.م'}</span>
            </div>
          </div>
        `
      }
      
      if (selectedReports.financialDailySales) {
        content += `
          <h3>متوسط عدد الطلبات يوميًا</h3>
          <div class="table-container">
            <table class="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>التاريخ / اليوم</th>
                  <th>عدد الطلبات</th>
                  <th>إجمالي المبيعات (ج.م)</th>
                </tr>
              </thead>
              <tbody>
      `
      
      if (ordersGraphData && ordersGraphData.length > 0) {
        let totalOrders = 0
        let totalSales = 0
        
        ordersGraphData.forEach((item, index) => {
          const orders = item.NumberOfOrders || item.numberOfOrders || item.orders || item.orderCount || 0
          const sales = item.TotalSales || item.totalSales || item.sales || item.revenue || 0
          totalOrders += parseInt(orders) || 0
          totalSales += parseFloat(sales) || 0
          
          // Get just the day name - API returns Day as "yyyy-MM-dd" string
          const dayValue = item.Day || item.day || item.date || 'يوم'
          const dayLabel = getDayName(dayValue)
          
          content += `
            <tr>
              <td class="text-center">${index + 1}</td>
              <td class="text-bold">${dayLabel}</td>
              <td class="text-center">${formatNumber(orders)}</td>
              <td class="text-center text-primary text-bold">${formatCurrency(sales)}</td>
            </tr>
          `
        })
        
        content += `
            <tr style="background: #f0fdfa; font-weight: 700;">
              <td colspan="2" class="text-center text-bold">الإجمالي</td>
              <td class="text-center text-bold">${formatNumber(totalOrders)}</td>
              <td class="text-center text-primary text-bold">${formatCurrency(totalSales)}</td>
            </tr>
          `
      } else {
        content += `
          <tr>
            <td colspan="4" class="empty-state">
              لا توجد بيانات للمبيعات في الفترة المحددة
            </td>
          </tr>
        `
      }
      
      content += `
              </tbody>
            </table>
          </div>
        `
      }
      
      content += `</div>`
    }

    // Products Reports
    if (selectedReports.productsSummary || selectedReports.productsTop10) {
      const totalProductsRevenue = productsAnalysisData 
        ? productsAnalysisData.reduce((sum, p) => sum + (p.totalSalesAmount || 0), 0)
        : 0
      const totalProductsQuantity = productsAnalysisData
        ? productsAnalysisData.reduce((sum, p) => sum + (p.totalQuantitySold || p.totalQuantity || 0), 0)
        : 0
      
      content += `
        <div class="section">
          <div class="section-header">
            <span>📦</span>
            <span>تحليل المنتجات والأصناف</span>
          </div>
      `
      
      if (selectedReports.productsSummary) {
        content += `
          <div class="summary-box">
            <h4>ملخص أداء المنتجات</h4>
            <div class="summary-row">
              <span>عدد المنتجات المباعة:</span>
              <span class="text-bold">${productsAnalysisData ? formatNumber(productsAnalysisData.length) : '0'}</span>
            </div>
            <div class="summary-row">
              <span>إجمالي الكمية المباعة:</span>
              <span class="text-bold">${formatNumber(totalProductsQuantity)} قطعة</span>
            </div>
            <div class="summary-row">
              <span>إجمالي إيرادات المنتجات:</span>
              <span class="text-bold text-primary">${formatCurrency(totalProductsRevenue)} ج.م</span>
            </div>
          </div>
        `
      }
      
      if (selectedReports.productsTop10) {
        content += `
          <h3>المنتجات الأكثر مبيعاً (Top 10)</h3>
          <div class="table-container">
            <table class="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>اسم المنتج</th>
                  <th>الكمية المباعة</th>
                  <th>إجمالي المبيعات (ج.م)</th>
                </tr>
              </thead>
              <tbody>
      `
      
      if (productsAnalysisData && productsAnalysisData.length > 0) {
        productsAnalysisData.slice(0, 10).forEach((product, index) => {
          const quantity = product.totalQuantitySold || product.totalQuantity || 0
          const sales = product.totalSalesAmount || product.totalRevenue || 0
          
          content += `
            <tr>
              <td class="text-center">${index + 1}</td>
              <td class="text-bold">${product.productName || product.name || 'منتج غير معروف'}</td>
              <td class="text-center">${formatNumber(quantity)}</td>
              <td class="text-center text-primary text-bold">${formatCurrency(sales)}</td>
            </tr>
          `
        })
      } else {
        content += `
          <tr>
            <td colspan="4" class="empty-state">
              لا توجد بيانات للمنتجات في الفترة المحددة
            </td>
          </tr>
        `
      }
      
      content += `
              </tbody>
            </table>
          </div>
        `
      }
      
      content += `</div>`
    }

    // Operations Reports
    if (selectedReports.operationsOrderTypes || selectedReports.operationsDailyOrders || 
        selectedReports.operationsPeakTimes || selectedReports.operationsDriversSummary || 
        selectedReports.operationsDriversTable) {
      const totalOrdersByType = ordersTypeDistribution
        ? ordersTypeDistribution.reduce((sum, item) => sum + (item.NumberOfOrders || item.numberOfOrders || 0), 0)
        : 0
      
      content += `
        <div class="section">
          <div class="section-header">
            <span>🚚</span>
            <span>تقارير الأداء والتشغيل</span>
          </div>
      `
      
      if (selectedReports.operationsOrderTypes) {
        content += `
          <h3>توزيع أنواع الطلبات</h3>
          <div class="stats-grid">
        `
        
        if (ordersTypeDistribution && ordersTypeDistribution.length > 0) {
          ordersTypeDistribution.forEach(orderType => {
            const typeName = orderType.OrderTypeName || orderType.orderTypeName
            const displayName = typeName === 'Delivery' ? 'ديلفري' :
                            typeName === 'DineIn' ? 'صالة' :
                            typeName === 'TakeAway' ? 'تيك أواي' :
                            typeName || 'نوع طلب'
            const orders = orderType.NumberOfOrders || orderType.numberOfOrders || 0
            const percentage = totalOrdersByType > 0 ? ((orders / totalOrdersByType) * 100).toFixed(1) : 0
            
            content += `
              <div class="stat-card">
                <div class="stat-value">${formatNumber(orders)}</div>
                <div class="stat-label">${displayName}</div>
                <div style="font-size: 11px; color: #6b7280; margin-top: 5px;">${percentage}%</div>
              </div>
            `
          })
        } else {
          content += `
            <div class="stat-card">
              <div class="stat-value">0</div>
              <div class="stat-label">لا توجد بيانات</div>
            </div>
          `
        }
        
        content += `
          </div>
          
          <div class="summary-box">
            <h4>ملخص أنواع الطلبات</h4>
            <div class="summary-row">
              <span>إجمالي الطلبات:</span>
              <span class="text-bold">${formatNumber(totalOrdersByType)}</span>
            </div>
        `
        
        if (ordersTypeDistribution && ordersTypeDistribution.length > 0) {
          ordersTypeDistribution.forEach(orderType => {
            const typeName = orderType.OrderTypeName || orderType.orderTypeName
            const displayName = typeName === 'Delivery' ? 'ديلفري' :
                            typeName === 'DineIn' ? 'صالة' :
                            typeName === 'TakeAway' ? 'تيك أواي' :
                            typeName || 'نوع طلب'
            const orders = orderType.NumberOfOrders || orderType.numberOfOrders || 0
            
            content += `
              <div class="summary-row">
                <span>${displayName}:</span>
                <span>${formatNumber(orders)} طلب</span>
              </div>
            `
          })
        }
        
        content += `
          </div>
        `
      }
      
      if (selectedReports.operationsDailyOrders) {
        content += `
   
      `
      
      if (ordersGraphData && ordersGraphData.length > 0) {
        let totalOrders = 0
        let totalSales = 0
        
        ordersGraphData.forEach((item, index) => {
          const orders = item.NumberOfOrders || item.numberOfOrders || item.orders || item.orderCount || 0
          const sales = item.TotalSales || item.totalSales || item.sales || item.revenue || 0
          totalOrders += parseInt(orders) || 0
          totalSales += parseFloat(sales) || 0
          
          // Get just the day name - API returns Day as "yyyy-MM-dd" string
          const dayValue = item.Day || item.day || item.date || 'يوم'
          const dayLabel = getDayName(dayValue)
          
          content += `
            <tr>
              <td class="text-center">${index + 1}</td>
              <td class="text-bold">${dayLabel}</td>
              <td class="text-center">${formatNumber(orders)}</td>
              <td class="text-center text-primary text-bold">${formatCurrency(sales)}</td>
            </tr>
          `
        })
        
        content += `
            <tr style="background: #f0fdfa; font-weight: 700;">
              <td colspan="2" class="text-center text-bold">الإجمالي</td>
              <td class="text-center text-bold">${formatNumber(totalOrders)}</td>
              <td class="text-center text-primary text-bold">${formatCurrency(totalSales)}</td>
            </tr>
          `
      } else {
        content += `
          <tr>
            <td colspan="4" class="empty-state">
              لا توجد بيانات للطلبات في الفترة المحددة
            </td>
          </tr>
        `
      }
      
      content += `
              </tbody>
            </table>
          </div>
        `
      }
      
      if (selectedReports.operationsPeakTimes) {
        content += `
          <h3>متوسط عدد الطلبات حسب الساعة</h3>
          <div class="table-container">
            <table class="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>الوقت</th>
                  <th>عدد الطلبات</th>
                  <th>النسبة المئوية</th>
                </tr>
              </thead>
              <tbody>
      `
      
      if (peakTimesData && peakTimesData.length > 0) {
        const totalPeakOrders = peakTimesData.reduce((sum, item) => sum + (item.NumberOfOrders || item.numberOfOrders || 0), 0)
        
        peakTimesData.slice(0, 12).forEach((item, index) => {
          const orders = item.NumberOfOrders || item.numberOfOrders || 0
          const percentage = totalPeakOrders > 0 ? ((orders / totalPeakOrders) * 100).toFixed(1) : 0
          const hour = item.Hour || item.hour || 'وقت غير محدد'
          const formattedHour = formatTime(hour)
          
          content += `
            <tr>
              <td class="text-center">${index + 1}</td>
              <td class="text-bold">${formattedHour}</td>
              <td class="text-center">${formatNumber(orders)}</td>
              <td class="text-center">${percentage}%</td>
            </tr>
          `
        })
      } else {
        content += `
          <tr>
            <td colspan="4" class="empty-state">
              لا توجد بيانات لأوقات الذروة
            </td>
          </tr>
        `
      }
      
      content += `
              </tbody>
            </table>
          </div>
        `
      }
      
      // Add driver performance
      if (selectedReports.operationsDriversSummary || selectedReports.operationsDriversTable) {
        if (driversPerformance && driversPerformance.length > 0) {
          const totalDeliveries = driversPerformance.reduce((sum, d) => sum + (d.totalDeliveries || d.TotalDeliveries || 0), 0)
          const avgDeliveryTime = driversPerformance.reduce((sum, d) => {
            const time = d.averageDeliveryTimeMinutes || d.AverageDeliveryTimeMinutes || d.averageDeliveryTime || d.AverageDeliveryTime || 0
            return sum + time
          }, 0) / driversPerformance.length
          
          if (selectedReports.operationsDriversSummary) {
            content += `
              <h3>أداء الطيارين</h3>
              <div class="summary-box">
                <h4>ملخص أداء الطيارين</h4>
                <div class="summary-row">
                  <span>عدد الطيارين:</span>
                  <span class="text-bold">${formatNumber(driversPerformance.length)}</span>
                </div>
                <div class="summary-row">
                  <span>إجمالي التوصيلات:</span>
                  <span class="text-bold">${formatNumber(totalDeliveries)}</span>
                </div>
                <div class="summary-row">
                  <span>متوسط وقت التوصيل:</span>
                  <span class="text-bold">${parseFloat(avgDeliveryTime).toFixed(1)} دقيقة</span>
                </div>
              </div>
            `
          }
          
          if (selectedReports.operationsDriversTable) {
            content += `
              <h3>جدول أداء الطيارين</h3>
              <div class="table-container">
                <table class="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>اسم الطيار</th>
                      <th>عدد التوصيلات</th>
                      <th>متوسط وقت التوصيل (دقيقة)</th>
                    </tr>
                  </thead>
                  <tbody>
            `
        
        driversPerformance.forEach((driver, index) => {
          const deliveries = driver.totalDeliveries || driver.TotalDeliveries || 0
          const avgTime = driver.averageDeliveryTimeMinutes || driver.AverageDeliveryTimeMinutes || driver.averageDeliveryTime || driver.AverageDeliveryTime || 0
          const driverName = driver.driverName || driver.DriverName || 'طيار غير معروف'
          
          content += `
            <tr>
              <td class="text-center">${index + 1}</td>
              <td class="text-bold">${driverName}</td>
              <td class="text-center text-primary text-bold">${formatNumber(deliveries)}</td>
              <td class="text-center">${parseFloat(avgTime).toFixed(1)}</td>
            </tr>
          `
        })
        
        content += `
              </tbody>
            </table>
          </div>
            `
          }
        } else {
          if (selectedReports.operationsDriversSummary || selectedReports.operationsDriversTable) {
            content += `
              <h3>أداء الطيارين</h3>
              <div class="empty-state">
                لا توجد بيانات لأداء الطيارين في الفترة المحددة
              </div>
            `
          }
        }
      }
      
      content += `</div>`
    }

    // Add footer
    content += `
      <div class="footer">
        <p>تم إنشاء هذا التقرير تلقائياً بواسطة نظام إدارة المطاعم</p>
        <p>تاريخ الطباعة: ${dateStr} - ${timeStr}</p>
      </div>
    `

    return content
  }

  const printReportSections = [
    {
      id: "financial",
      title: "التقارير المالية والمبيعات",
      subtitle: "لوحة مؤشرات المبيعات والاتجاهات اليومية",
      icon: DollarSign,
      accent: "from-primary/20 via-primary/5 to-transparent",
      items: [
        {
          key: "financialSummary",
          title: "ملخص الأداء المالي",
          description: "إجمالي المبيعات، عدد الطلبات، ومتوسط قيمة الطلب",
        },
        {
          key: "financialDailySales",
          title: "متوسط عدد الطلبات يوميًا",
          description: "تفصيل يومي للطلبات والمبيعات",
        },
      ],
    },
    {
      id: "products",
      title: "تحليل المنتجات والأصناف",
      subtitle: "قراءة سريعة لأداء الأصناف الأكثر تأثيرًا",
      icon: Package,
      accent: "from-info/20 via-info/5 to-transparent",
      items: [
        {
          key: "productsSummary",
          title: "ملخص أداء المنتجات",
          description: "عدد الأصناف المباعة، الكمية، وإجمالي الإيرادات",
        },
        {
          key: "productsTop10",
          title: "أفضل 10 منتجات",
          description: "أعلى المنتجات بيعًا حسب الكمية والإيراد",
        },
      ],
    },
    {
      id: "operations",
      title: "تقارير التشغيل والأداء",
      subtitle: "متابعة العمليات، الذروة، وفرق التوصيل",
      icon: Activity,
      accent: "from-warning/25 via-warning/5 to-transparent",
      items: [
        {
          key: "operationsOrderTypes",
          title: "توزيع أنواع الطلبات",
          description: "Delivery / TakeAway / DineIn",
        },
        {
          key: "operationsDailyOrders",
          title: "الطلبات اليومية",
          description: "اتجاه الطلبات اليومية في الفترة المحددة",
        },
        {
          key: "operationsPeakTimes",
          title: "متوسط عدد الطلبات لكل ساعة",
          description: "فترات الذروة على مدار اليوم",
        },
        {
          key: "operationsDriversSummary",
          title: "ملخص أداء الطيارين",
          description: "إجمالي التوصيلات ومتوسط زمن التوصيل",
        },
        {
          key: "operationsDriversTable",
          title: "جدول أداء الطيارين",
          description: "تفاصيل كل طيار بعدد التوصيلات والزمن",
        },
      ],
    },
  ]

  const toggleReportSelection = (key) => {
    setSelectedReports((prev) => ({
      ...prev,
      [key]: !prev[key],
    }))
  }

  const getSectionSelectedCount = (section) =>
    section.items.reduce((count, item) => count + (selectedReports[item.key] ? 1 : 0), 0)

  const renderPrintConfigurator = ({ isModal = false }) => (
    <div className="flex h-full flex-col bg-background">
      <div className="border-b border-border/80 bg-gradient-to-r from-card via-card to-primary/10 px-6 py-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-4">
            <div className="rounded-2xl border border-primary/20 bg-primary/15 p-3">
              <Printer className="h-7 w-7 text-primary" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-foreground">مركز طباعة التقارير</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                اختر التقارير المطلوبة واضبط الفترة ثم أرسلها مباشرة إلى طابعات النظام
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start xl:self-auto">
            <span className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-muted-foreground">
              تم اختيار {selectedReportsCount} من {totalReportsCount}
            </span>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {getTimeFilterLabel()}
            </span>
            {isModal && (
              <button
                onClick={() => setShowPrintModal(false)}
                className="rounded-xl border border-border bg-background p-2.5 text-foreground transition-colors hover:bg-card-hover"
                title="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto grid max-w-7xl gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            {printReportSections.map((section) => {
              const Icon = section.icon
              const selectedCount = getSectionSelectedCount(section)

              return (
                <section
                  key={section.id}
                  className="overflow-hidden rounded-3xl border border-border/70 bg-card/70 shadow-sm"
                >
                  <div className={`bg-gradient-to-r ${section.accent} px-5 py-4`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl border border-border/50 bg-background/80 p-2.5">
                          <Icon className="h-5 w-5 text-foreground" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-foreground">{section.title}</h3>
                          <p className="text-xs text-muted-foreground">{section.subtitle}</p>
                        </div>
                      </div>
                      <span className="rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-semibold text-foreground">
                        محدد {selectedCount}/{section.items.length}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-3 p-4 sm:grid-cols-2">
                    {section.items.map((item) => {
                      const isSelected = Boolean(selectedReports[item.key])
                      return (
                        <button
                          key={item.key}
                          onClick={() => toggleReportSelection(item.key)}
                          className={`group rounded-2xl border-2 p-4 text-right transition-all duration-200 ${
                            isSelected
                              ? "border-primary bg-primary/10 shadow-sm"
                              : "border-border/70 bg-background hover:border-primary/40 hover:bg-card-hover/70"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background"
                              }`}
                            >
                              {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                            </div>
                            <div>
                              <p className="font-bold text-foreground">{item.title}</p>
                              <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>

          <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
            <div className="rounded-3xl border border-border/70 bg-card p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="font-bold text-foreground">فلتر الفترة</h4>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {timeFilters.map((filter) => (
                  <button
                    key={filter.id}
                    onClick={() => setTimeFilter(filter.id)}
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                      timeFilter === filter.id
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background text-foreground hover:bg-card-hover"
                    }`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-border/70 bg-card p-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-foreground">حالة الطباعة</h4>
                <Layers className="h-4 w-4 text-muted-foreground" />
              </div>

              <div className="mt-4 rounded-2xl border border-border bg-background p-4 text-center">
                <p className="text-3xl font-black text-primary">{selectedReportsCount}</p>
                <p className="text-xs text-muted-foreground">تقارير محددة من أصل {totalReportsCount}</p>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => setAllReportsSelection(true)}
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold text-foreground transition-colors hover:bg-card-hover"
                >
                  تحديد الكل
                </button>
                <button
                  onClick={() => setAllReportsSelection(false)}
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold text-foreground transition-colors hover:bg-card-hover"
                >
                  إلغاء الكل
                </button>
              </div>
            </div>

            <div className="rounded-3xl border border-border/70 bg-card p-4">
              <button
                onClick={handlePrintReports}
                disabled={!hasSelectedReports || isQueuePrinting}
                className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isQueuePrinting ? "جارٍ إرسال طلب الطباعة..." : "طباعة التقارير المحددة"}
              </button>

              {isModal && (
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-bold text-foreground transition-colors hover:bg-card-hover"
                >
                  إلغاء
                </button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )

  if (printMode) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 p-6">
        <div className="overflow-hidden rounded-3xl border border-border shadow-xl">
          {renderPrintConfigurator({ isModal: false })}
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-sm text-foreground opacity-60 mb-1">
            <span>التقارير</span>
            <ChevronRight className="w-4 h-4" />
            <span className="text-primary font-bold">
              {reportType === "financial" ? "المبيعات والمالية" : reportType === "products" ? "تحليل المنتجات" : "الأداء والتشغيل"}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">{getPageTitle()}</h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-card-hover rounded-xl p-1 shadow-inner">
            {timeFilters.map((filter) => (
              <button
                key={filter.id}
                onClick={() => setTimeFilter(filter.id)}
                className={`px-5 py-2.5 rounded-lg text-sm font-bold transition-all ${timeFilter === filter.id ? "bg-primary text-background shadow-md" : "text-foreground hover:bg-border/30"
                  }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-6 mb-8">
        {activeStats.map((stat, index) => {
          const Icon = stat.icon
          const colors = {
            primary: "bg-primary/20 text-primary",
            secondary: "bg-secondary/20 text-secondary",
            success: "bg-success/20 text-success",
            info: "bg-info/20 text-info",
            warning: "bg-warning/20 text-warning",
          }

          return (
            <div key={index} className="card card-hover p-6 rounded-2xl border border-border/50">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-2xl font-bold text-foreground mb-1">{stat.value}</p>
                  <p className="text-xs font-bold text-foreground opacity-60 uppercase tracking-wider">{stat.title}</p>
                </div>
                <div className={`p-4 rounded-xl shadow-inner ${colors[stat.color]}`}>
                  <Icon className="w-6 h-6" />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {reportType === "financial" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          <div className="card p-6 rounded-3xl">
            <h2 className="text-lg font-bold text-foreground mb-8 text-center">متوسط عدد الطلبات يوميًا</h2>
            {loadingOrdersGraphData ? (
              <div className="h-[350px] flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
              </div>
            ) : ordersGraphData && ordersGraphData.length > 0 ? (
              <div className="h-[350px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={ordersGraphData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                    <XAxis 
                      dataKey="day" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fill: "#6b7280", fontSize: 12 }}
                      tickFormatter={(value) => getDayName(value)}
                    />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: "#6b7280", fontSize: 12 }} domain={[0, 'dataMax + 10']} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "12px", color: "var(--foreground)" }}
                      labelFormatter={(value) => getDayName(value)}
                      formatter={(value) => [`${value} طلب`, 'عدد الطلبات']}
                    />
                    <Line type="monotone" dataKey="numberOfOrders" stroke="#2dd4bf" strokeWidth={4} dot={{ fill: "#2dd4bf", r: 4 }} activeDot={{ r: 8 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[350px] flex items-center justify-center">
                <p className="text-foreground opacity-50">لا توجد بيانات متاحة</p>
              </div>
            )}
          </div>

          <div className="card p-6 rounded-3xl">
  <h2 className="text-lg font-bold text-foreground mb-8 text-center">
    متوسط المبيعات يوميًا
  </h2>

  {loadingOrdersGraphData ? (
    <div className="h-[350px] flex items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
    </div>
  ) : ordersGraphData && ordersGraphData.length > 0 ? (
    <div className="h-[350px]" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={ordersGraphData}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#e5e7eb"
            vertical={false}
          />

          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#6b7280", fontSize: 12 }}
            tickFormatter={(value) => getDayName(value)}
          />

          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#6b7280", fontSize: 12 }}
          />

          <Tooltip
            contentStyle={{
              backgroundColor: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "12px",
              color: "var(--foreground)",
            }}
            labelFormatter={(value) => getDayName(value)}
            formatter={(value) => [`${value} ج.م`, 'إجمالي المبيعات']}
          />

          <Bar
            dataKey="totalSales"
            fill="#2dd4bf"
            radius={[6, 6, 0, 0]}
            barSize={40}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <div className="h-[350px] flex items-center justify-center">
      <p className="text-foreground opacity-50">
        لا توجد بيانات متاحة
      </p>
    </div>
  )}
</div>

        </div>
      )}

      {reportType === "products" && (
        <div className="card p-6 rounded-3xl">
          <h2 className="text-lg font-bold text-foreground mb-6">المنتجات الأكثر مبيعاً (Top 10)</h2>
          {loadingProductsAnalysisData ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            </div>
          ) : productsAnalysisData && productsAnalysisData.length > 0 ? (
            <div className="space-y-4">
              {productsAnalysisData.map((product, index) => (
                <div key={product.productId} className="flex items-center justify-between p-4 bg-card-hover rounded-2xl group hover:shadow-md transition-all">
                  <div className="flex items-center gap-4">
                    <span className="w-10 h-10 flex items-center justify-center bg-primary/10 text-primary rounded-xl font-bold border border-primary/20">
                      {index + 1}
                    </span>
                    <div>
                      <p className="font-bold text-foreground">{product.productName}</p>
                      <p className="text-xs text-foreground opacity-60">إجمالي المبيعات: {product.totalSalesAmount.toLocaleString(ENGLISH_DIGITS_LOCALE)} ج.م</p>
                    </div>
                  </div>
                  <div className="text-left">
                    <p className="text-lg font-bold text-primary">{product.totalQuantitySold}</p>
                    <p className="text-[10px] font-bold text-foreground opacity-40 uppercase">قطعة</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center py-12">
              <p className="text-foreground opacity-50">لا توجد بيانات متاحة</p>
            </div>
          )}
        </div>
      )}

      {reportType === "operations" && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="card p-6 rounded-3xl">
              <h2 className="text-lg font-bold text-foreground mb-8 text-center">متوسط عدد الطلبات حسب الساعة</h2>
              {loadingPeakTimesData ? (
                <div className="h-[300px] flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
                </div>
              ) : peakTimesData && peakTimesData.length > 0 ? (
                <div className="h-[300px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={peakTimesData.map(item => ({
                      ...item,
                      formattedHour: formatTime(item.hour)
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                      <XAxis 
                        dataKey="formattedHour" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fill: "#6b7280", fontSize: 10 }} 
                      />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: "#6b7280", fontSize: 12 }} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "12px", color: "var(--foreground)" }}
                        formatter={(value) => [`${value} طلب`, 'عدد الطلبات']}
                        labelFormatter={(label) => `الساعة: ${label}`}
                      />
                      <Bar dataKey="numberOfOrders" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[300px] flex items-center justify-center">
                  <p className="text-foreground opacity-50">لا توجد بيانات متاحة</p>
                </div>
              )}
            </div>

            <div className="card p-6 rounded-3xl">
              <h2 className="text-lg font-bold text-foreground mb-8 text-center">توزيع أنواع الطلبات</h2>
              {loadingOrdersTypeDistribution ? (
                <div className="h-[300px] flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
                </div>
              ) : ordersTypeDistribution && ordersTypeDistribution.length > 0 ? (
                <div className="h-[300px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={ordersTypeDistribution.map(item => ({
                          name: item.orderTypeName === "Delivery" ? "ديلفري" : 
                                item.orderTypeName === "TakeAway" ? "تيك أواي" : 
                                item.orderTypeName === "DineIn" ? "صالة" : item.orderTypeName,
                          value: item.numberOfOrders,
                          fill: item.orderTypeName === "Delivery" ? "#2dd4bf" : 
                                item.orderTypeName === "TakeAway" ? "#60a5fa" : 
                                item.orderTypeName === "DineIn" ? "#fbbf24" : "#94a3b8"
                        }))}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} ${String.fromCharCode(0x200E)}${(percent * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {ordersTypeDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.orderTypeName === "Delivery" ? "#2dd4bf" : 
                                                           entry.orderTypeName === "TakeAway" ? "#60a5fa" : 
                                                           entry.orderTypeName === "DineIn" ? "#fbbf24" : "#94a3b8"} />
                        ))}
                      </Pie>
                      <Tooltip 
  formatter={(value) => [`${value} طلب`, "عدد الطلبات"]}
  contentStyle={{ 
    backgroundColor: '#ffffff', 
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    color: '#1f2937'
  }}
  labelStyle={{ color: '#1f2937' }}
/>
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[300px] flex items-center justify-center">
                  <p className="text-foreground opacity-50">لا توجد بيانات متاحة</p>
                </div>
              )}
            </div>
          </div>

          <div className="card p-6 rounded-3xl">
            <h2 className="text-lg font-bold text-foreground mb-6">أداء الطيارين</h2>
            {loadingDriversPerformance ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
                <p className="text-foreground opacity-70">جاري تحميل أداء الطيارين...</p>
              </div>
            ) : driversPerformance && driversPerformance.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {driversPerformance.map((driver, index) => (
                  <div key={index} className="flex items-center justify-between p-4 bg-card-hover rounded-2xl border border-border/50">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                        <Truck className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="font-bold text-foreground">{driver.driverName}</p>
                        <p className="text-xs text-foreground opacity-60">
                          متوسط الوقت: {parseFloat(driver.averageDeliveryTimeMinutes).toFixed(2)} دقيقة
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-primary">{driver.totalDeliveries}</p>
                      <p className="text-xs text-foreground opacity-60">توصيلات</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Truck className="w-10 h-10 mx-auto text-foreground opacity-20 mb-2" />
                <p className="text-sm font-bold text-foreground opacity-50">لا توجد بيانات أداء للطيارين</p>
              </div>
            )}
          </div>
        </div>
      )}

      {!printMode && showPrintModal && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/55 backdrop-blur-sm">
          <div className="m-4 flex max-h-[95vh] flex-1 flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-2xl">
            {renderPrintConfigurator({ isModal: true })}
          </div>
        </div>
      )}
    </div>
  )
}


