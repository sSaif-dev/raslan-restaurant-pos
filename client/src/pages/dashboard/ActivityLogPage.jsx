import { useEffect, useMemo, useState } from "react"
import { toast } from "react-hot-toast"
import { activityLogAPI } from "../../services/activityLogAPI"
import { Activity, Check, ChevronLeft, ChevronRight, Edit3, RefreshCcw, Truck, UserCheck, UserX } from "lucide-react"

const PAGE_SIZE = 10

const ACTION_INFO_BY_ID = {
  1: { label: "تعديل طلب", icon: Edit3, color: "text-blue-600", bg: "bg-blue-50" },
  2: { label: "إلغاء طلب", icon: UserX, color: "text-red-600", bg: "bg-red-50" },
  3: { label: "تعيين طيار", icon: UserCheck, color: "text-emerald-600", bg: "bg-emerald-50" },
  4: { label: "خروج للتوصيل", icon: Truck, color: "text-amber-600", bg: "bg-amber-50" },
  5: { label: "تسليم طلب", icon: RefreshCcw, color: "text-green-600", bg: "bg-green-50" },
  6: { label: "تصفية طلب", icon: Check, color: "text-teal-700", bg: "bg-teal-50" },
  10: { label: "إضافة قائمة", icon: Activity, color: "text-blue-700", bg: "bg-blue-50" },
  11: { label: "تعديل قائمة", icon: Edit3, color: "text-amber-700", bg: "bg-amber-50" },
  12: { label: "حذف من القائمة", icon: UserX, color: "text-red-700", bg: "bg-red-50" },
  20: { label: "إنشاء مستخدم", icon: UserCheck, color: "text-emerald-700", bg: "bg-emerald-50" },
  21: { label: "تعديل مستخدم", icon: Edit3, color: "text-blue-700", bg: "bg-blue-50" },
  22: { label: "حالة مستخدم", icon: RefreshCcw, color: "text-amber-700", bg: "bg-amber-50" },
  23: { label: "حذف مستخدم", icon: UserX, color: "text-red-700", bg: "bg-red-50" },
}

const ORDER_STATUS_LABELS = {
  1: "قيد الانتظار",
  2: "تم التعيين",
  3: "مع الطيار",
  4: "تم التسليم",
  5: "ملغي",
}

const getField = (obj, camelCaseKey, pascalCaseKey) =>
  obj?.[camelCaseKey] ?? obj?.[pascalCaseKey]

const normalizeResponse = (data) => ({
  totalCount: Number(data?.totalCount ?? data?.TotalCount ?? 0),
  items: data?.items ?? data?.Items ?? [],
})

const getActionInfo = (entry) => {
  const actionTypeId = Number(getField(entry, "actionTypeId", "ActionTypeId"))
  if (ACTION_INFO_BY_ID[actionTypeId]) return ACTION_INFO_BY_ID[actionTypeId]

  const activityType = String(getField(entry, "activityType", "ActivityType") || "").toLowerCase()
  if (activityType.includes("edit")) return ACTION_INFO_BY_ID[1]
  if (activityType.includes("cancel") || activityType.includes("delete")) return ACTION_INFO_BY_ID[2]

  return {
    label: getField(entry, "activityType", "ActivityType") || "غير معروف",
    icon: Activity,
    color: "text-foreground",
    bg: "bg-muted/30",
  }
}

const isEditedAction = (entry) => {
  const actionTypeId = Number(getField(entry, "actionTypeId", "ActionTypeId"))
  if (actionTypeId === 1) return true

  const activityType = String(getField(entry, "activityType", "ActivityType") || "").toLowerCase()
  return activityType.includes("edit")
}

const parseMetadataJson = (entry) => {
  const raw = getField(entry, "metadataJson", "MetadataJson")
  if (!raw || typeof raw !== "string") return null

  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? parsed : null
  } catch {
    return null
  }
}

const hasValue = (value) => value !== null && value !== undefined

const formatMoney = (value) => {
  if (!hasValue(value)) return "—"
  const num = Number(value)
  if (Number.isNaN(num)) return "—"
  return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const formatText = (value) => {
  if (!hasValue(value)) return "—"
  const str = String(value).trim()
  return str.length ? str : "—"
}

const formatCount = (value) => {
  if (!hasValue(value)) return "—"
  const num = Number(value)
  if (Number.isNaN(num)) return "—"
  return num.toLocaleString("en-US")
}

const formatStatus = (value) => {
  if (!hasValue(value)) return "—"
  const id = Number(value)
  if (Number.isNaN(id)) return "—"
  return ORDER_STATUS_LABELS[id] || `حالة #${id}`
}

const buildBeforeAfterRows = (entry) => {
  if (!isEditedAction(entry)) return []

  const metadata = parseMetadataJson(entry)
  if (!metadata) return []

  const fieldMap = [
    { label: "العميل", beforeKey: "previousCustomerId", afterKey: "customerId", formatter: formatCount },
    { label: "الملاحظات", beforeKey: "previousNotes", afterKey: "notes", formatter: formatText },
    { label: "عدد الأصناف", beforeKey: "previousItemsCount", afterKey: "itemsCount", formatter: formatCount },
    { label: "المجموع الفرعي", beforeKey: "previousSubTotal", afterKey: "subTotal", formatter: formatMoney },
    { label: "رسوم التوصيل", beforeKey: "previousDeliveryFee", afterKey: "deliveryFee", formatter: formatMoney },
    { label: "الإجمالي", beforeKey: "previousTotalAmount", afterKey: "totalAmount", formatter: formatMoney },
    { label: "الحالة", beforeKey: "previousStatusId", afterKey: "newStatusId", formatter: formatStatus },
  ]

  return fieldMap
    .filter(({ beforeKey, afterKey }) => hasValue(metadata?.[beforeKey]) || hasValue(metadata?.[afterKey]))
    .map(({ label, beforeKey, afterKey, formatter }) => {
      const beforeValue = formatter(metadata?.[beforeKey])
      const afterValue = formatter(metadata?.[afterKey])
      return { label, beforeValue, afterValue }
    })
}

const localizeDescription = (description) => {
  if (!description) return "—"

  return description
    .replace(/Order Edited\s*#/gi, "تم تعديل الطلب رقم #")
    .replace(/Cancelled Order\s*#/gi, "تم إلغاء الطلب رقم #")
    .replace(/Canceled Order\s*#/gi, "إلغاء الطلب #")
}

export default function ActivityLogPage() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [activityTypeFilter, setActivityTypeFilter] = useState("")
  const [expandedDetailsId, setExpandedDetailsId] = useState(null)

  const canGoPrev = page > 0
  const canGoNext = (page + 1) * PAGE_SIZE < totalCount

  const fromCount = totalCount === 0 ? 0 : page * PAGE_SIZE + 1
  const toCount = Math.min((page + 1) * PAGE_SIZE, totalCount)

  const currentPage = page + 1
  const totalPages = useMemo(() => Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), [totalCount])

  const loadLogs = async () => {
    setLoading(true)

    try {
      const data = await activityLogAPI.getOrderActionLogs({
        take: PAGE_SIZE,
        skip: page * PAGE_SIZE,
        startDate: startDate || null,
        endDate: endDate || null,
        filterByActivityType: activityTypeFilter ? Number(activityTypeFilter) : null,
      })

      const normalized = normalizeResponse(data)
      setLogs(normalized.items)
      setTotalCount(normalized.totalCount)
    } catch (error) {
      console.error("Failed to load activity logs:", error)
      const backendError = error?.response?.data
      const errorMessage =
        typeof backendError === "string"
          ? backendError
          : backendError?.message || "فشل تحميل سجل المراجعة"
      toast.error(errorMessage)
      setLogs([])
      setTotalCount(0)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLogs()
  }, [page, startDate, endDate, activityTypeFilter])

  const formatDate = (dateStr) => {
    if (!dateStr) return "—"
    const d = new Date(dateStr)
    if (Number.isNaN(d.getTime())) return "—"
    return d.toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
  }

  const resetFilters = () => {
    setStartDate("")
    setEndDate("")
    setActivityTypeFilter("")
    setPage(0)
    setExpandedDetailsId(null)
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">سجل المراجعة</h1>
            <p className="text-muted-foreground mt-1">الطلبات المعتدلة او الملغية مع فلاتر بالتاريخ والنوع</p>
          </div>
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className="btn-secondary py-2 px-4 flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCcw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">نوع النشاط</label>
            <select
              value={activityTypeFilter}
              onChange={(e) => {
                setActivityTypeFilter(e.target.value)
                setPage(0)
              }}
              className="input-field"
            >
              <option value="">الكل</option>
              <option value="1">الاوردات المتعدلة</option>
              <option value="2">الاوردرات الملغية</option>
              <option value="6">تصفية الطلبات</option>
              <option value="10">إضافة عناصر القائمة</option>
              <option value="11">تعديل عناصر القائمة</option>
              <option value="12">حذف عناصر القائمة</option>
              <option value="20">إنشاء المستخدمين</option>
              <option value="21">تعديل المستخدمين</option>
              <option value="22">حالة المستخدمين</option>
              <option value="23">حذف المستخدمين</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">من تاريخ</label>
            <input
              type="datetime-local"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value)
                setPage(0)
              }}
              className="input-field"
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">إلى تاريخ</label>
            <input
              type="datetime-local"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value)
                setPage(0)
              }}
              className="input-field"
            />
          </div>

          <div className="flex items-end">
            <button type="button" onClick={resetFilters} className="btn-secondary w-full">
              إعادة تعيين الفلاتر
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        {loading && logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-muted-foreground">جاري تحميل سجل المراجعة...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Activity className="w-16 h-16 text-muted-foreground/50 mb-4" />
            <p className="text-foreground font-medium">لا توجد سجلات نشاط</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead>
                  <tr className="border-b border-border">
                    <th className="p-3 text-sm font-semibold text-foreground">التاريخ والوقت</th>
                    <th className="p-3 text-sm font-semibold text-foreground">نوع النشاط</th>
                    <th className="p-3 text-sm font-semibold text-foreground">الهدف</th>
                    <th className="p-3 text-sm font-semibold text-foreground">المستخدم</th>
                    <th className="p-3 text-sm font-semibold text-foreground">الوصف</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((entry) => {
                    const info = getActionInfo(entry)
                    const Icon = info.icon

                    const id = getField(entry, "id", "Id")
                    const actionOccuredAt = getField(entry, "actionOccuredAt", "ActionOccuredAt")
                    const orderNumber = getField(entry, "orderNumber", "OrderNumber")
                    const actorUsername = getField(entry, "actorUsername", "ActorUsername")
                    const description = getField(entry, "description", "Description")
                    const reason = getField(entry, "reason", "Reason")

                    const localizedDescription = localizeDescription(description)
                    const details = reason ? `${localizedDescription} | السبب: ${reason}` : localizedDescription
                    const beforeAfterRows = buildBeforeAfterRows(entry)
                    const isDetailsOpen = expandedDetailsId === id

                    return (
                      <tr key={id} className="border-b border-border/50 hover:bg-card-hover transition-colors">
                        <td className="p-3 text-sm text-muted-foreground whitespace-nowrap">
                          {formatDate(actionOccuredAt)}
                        </td>
                        <td className="p-3">
                          <span className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg text-sm font-medium ${info.bg} ${info.color}`}>
                            <Icon className="w-4 h-4" />
                            {info.label}
                          </span>
                        </td>
                        <td className="p-3 text-sm text-foreground">
                          {orderNumber || "—"}
                        </td>
                        <td className="p-3 text-sm font-medium text-foreground">
                          {actorUsername || "—"}
                        </td>
                        <td className="p-3 text-sm text-muted-foreground max-w-xl">
                          <div className="space-y-2">
                            <p className="leading-6">{details}</p>
                            {beforeAfterRows.length > 0 && (
                              <div className="space-y-2">
                                <button
                                  type="button"
                                  onClick={() => setExpandedDetailsId((prev) => (prev === id ? null : id))}
                                  className="btn-secondary py-1.5 px-3 text-xs"
                                >
                                  {isDetailsOpen ? "إخفاء التفاصيل" : "عرض التفاصيل"}
                                </button>

                                {isDetailsOpen && (
                                  <div className="rounded-lg border border-border overflow-hidden">
                                    <div className="grid grid-cols-3 bg-muted/40 text-xs font-semibold text-foreground">
                                      <p className="p-2 border-l border-border">الحقل</p>
                                      <p className="p-2 border-l border-border">قبل</p>
                                      <p className="p-2">بعد</p>
                                    </div>
                                    {beforeAfterRows.map((row, rowIndex) => (
                                      <div
                                        key={`${id}-diff-${rowIndex}`}
                                        className="grid grid-cols-3 text-xs border-t border-border/60"
                                      >
                                        <p className="p-2 border-l border-border text-foreground font-medium">{row.label}</p>
                                        <p className="p-2 border-l border-border text-red-700">{row.beforeValue}</p>
                                        <p className="p-2 text-green-700">{row.afterValue}</p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 border-t border-border/50">
              <p className="text-sm text-muted-foreground">
                عرض {fromCount} - {toCount} من {totalCount}
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((prev) => Math.max(prev - 1, 0))}
                  disabled={!canGoPrev || loading}
                  className="btn-secondary py-2 px-3 disabled:opacity-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <span className="text-sm text-foreground min-w-[110px] text-center">
                  صفحة {currentPage} من {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() => setPage((prev) => prev + 1)}
                  disabled={!canGoNext || loading}
                  className="btn-secondary py-2 px-3 disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
