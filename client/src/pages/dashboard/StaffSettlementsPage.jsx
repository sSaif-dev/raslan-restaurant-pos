import { useEffect, useState } from "react"
import { Check, Clock, Printer, RefreshCw, User } from "lucide-react"
import { toast } from "react-hot-toast"
import { Modal } from "../../components/modal"
import { staffSettlementsAPI } from "../../services/staffSettlementsAPI"

const money = (value) => `${Number(value || 0).toFixed(2)} ج.م`

const dateTime = (value) => new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short"
}).format(new Date(value))

const getErrorMessage = (error, fallback) => {
  const data = error?.response?.data
  if (typeof data === "string" && data.trim()) return data
  return data?.message || data?.title || fallback
}

const orderTypeLabel = (orderTypeId) => Number(orderTypeId) === 3 ? "صالة" : "تيك أواي"

export default function StaffSettlementsPage() {
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedGroup, setSelectedGroup] = useState(null)
  const [settlingMode, setSettlingMode] = useState(null)

  const loadGroups = async () => {
    try {
      setLoading(true)
      setGroups(await staffSettlementsAPI.getUnsettledGroups() || [])
    } catch (error) {
      toast.error(getErrorMessage(error, "فشل في تحميل الحسابات"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadGroups()
  }, [])

  const closeReview = () => {
    if (settlingMode) return
    setSelectedGroup(null)
  }

  const settleGroup = async (printReceipt) => {
    if (!selectedGroup) return

    const printLabel = printReceipt ? "مع طباعة إيصال" : "بدون طباعة"
    const confirmed = window.confirm(
      `تأكيد استلام ${money(selectedGroup.totalAmount)} وتصفية حساب ${selectedGroup.username} بالكامل عن الوردية #${selectedGroup.shiftNumber} ${printLabel}؟`
    )
    if (!confirmed) return

    try {
      setSettlingMode(printReceipt ? "print" : "settle")
      const result = await staffSettlementsAPI.settle({
        shiftId: selectedGroup.shiftId,
        userId: selectedGroup.userId,
        orderTypeId: selectedGroup.orderTypeId,
        expectedOrderCount: selectedGroup.orderCount,
        expectedTotalAmount: selectedGroup.totalAmount,
        printReceipt
      })

      toast.success(printReceipt
        ? `تمت تصفية ${result.orderCount} طلب وإرسال الملخص للطباعة بإجمالي ${money(result.totalAmount)}`
        : `تمت تصفية ${result.orderCount} طلب بدون طباعة بإجمالي ${money(result.totalAmount)}`)
      setSelectedGroup(null)
      await loadGroups()
    } catch (error) {
      toast.error(getErrorMessage(error, "فشل في تصفية الحساب"))
    } finally {
      setSettlingMode(null)
    }
  }

  const totalOrders = groups.reduce((sum, group) => sum + group.orderCount, 0)
  const totalAmount = groups.reduce((sum, group) => sum + Number(group.totalAmount || 0), 0)
  const settling = Boolean(settlingMode)

  return (
    <div className="p-4 sm:p-6" dir="rtl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">تصفية حسابات الصالة والتيك أواي</h1>
          <p className="mt-1 text-sm text-foreground/65">الحسابات غير المصفاة مرتبة حسب الوردية والموظف</p>
        </div>
        <button
          type="button"
          onClick={loadGroups}
          disabled={loading}
          className="btn-secondary flex h-10 w-10 items-center justify-center p-0"
          title="تحديث"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="mb-6 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
        <div className="bg-card p-4">
          <p className="text-xs text-foreground/60">الحسابات المفتوحة</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{groups.length}</p>
        </div>
        <div className="bg-card p-4">
          <p className="text-xs text-foreground/60">الطلبات غير المصفاة</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{totalOrders}</p>
        </div>
        <div className="bg-card p-4">
          <p className="text-xs text-foreground/60">إجمالي المطلوب</p>
          <p className="mt-1 text-2xl font-bold text-primary">{money(totalAmount)}</p>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-foreground/60">جاري تحميل الحسابات...</div>
      ) : groups.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-16 text-center">
          <Check className="mx-auto mb-3 h-10 w-10 text-success" />
          <p className="font-semibold text-foreground">لا توجد حسابات معلقة</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[780px] text-sm">
            <thead className="bg-card-hover text-foreground/70">
              <tr>
                <th className="p-3 text-right">الموظف</th>
                <th className="p-3 text-right">نوع الطلب</th>
                <th className="p-3 text-center">الوردية</th>
                <th className="p-3 text-center">الطلبات</th>
                <th className="p-3 text-right">فترة العمل</th>
                <th className="p-3 text-left">المطلوب</th>
                <th className="w-24 p-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {groups.map(group => (
                <tr key={`${group.shiftId}-${group.userId}-${group.orderTypeId}`} className="hover:bg-card-hover/60">
                  <td className="p-3 font-semibold text-foreground">
                    <span className="flex items-center gap-2"><User className="h-4 w-4 text-primary" />{group.username}</span>
                  </td>
                  <td className="p-3 text-foreground">{orderTypeLabel(group.orderTypeId)}</td>
                  <td className="p-3 text-center text-foreground">#{group.shiftNumber}</td>
                  <td className="p-3 text-center text-foreground">{group.orderCount}</td>
                  <td className="p-3 text-foreground/70">
                    <span className="flex items-center gap-2"><Clock className="h-4 w-4" />{dateTime(group.firstOrderAt)} - {dateTime(group.lastOrderAt)}</span>
                  </td>
                  <td className="p-3 text-left font-bold text-primary">{money(group.totalAmount)}</td>
                  <td className="p-3 text-left">
                    <button type="button" onClick={() => setSelectedGroup(group)} className="btn-primary whitespace-nowrap text-sm">
                      مراجعة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={Boolean(selectedGroup)} onClose={closeReview} title="مراجعة وتصفية الحساب" size="lg">
        {selectedGroup && (
          <div className="space-y-5" dir="rtl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="text-lg font-bold text-foreground">{selectedGroup.username}</p>
                <p className="text-sm text-foreground/60">{orderTypeLabel(selectedGroup.orderTypeId)} - وردية #{selectedGroup.shiftNumber}</p>
              </div>
              <User className="h-8 w-8 text-primary" />
            </div>

            <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2">
              <div className="bg-card p-4">
                <p className="text-xs text-foreground/60">عدد الطلبات</p>
                <p className="mt-1 text-2xl font-bold text-foreground">{selectedGroup.orderCount}</p>
              </div>
              <div className="bg-card p-4">
                <p className="text-xs text-foreground/60">المبلغ المطلوب</p>
                <p className="mt-1 text-2xl font-bold text-primary">{money(selectedGroup.totalAmount)}</p>
              </div>
            </div>

            <div className="border-y border-border py-3">
              <p className="text-xs text-foreground/60">فترة الطلبات</p>
              <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Clock className="h-4 w-4 text-primary" />
                {dateTime(selectedGroup.firstOrderAt)} - {dateTime(selectedGroup.lastOrderAt)}
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => settleGroup(false)}
                disabled={settling}
                className="btn-secondary flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {settlingMode === "settle" ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                تصفية فقط
              </button>
              <button
                type="button"
                onClick={() => settleGroup(true)}
                disabled={settling}
                className="btn-primary flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {settlingMode === "print" ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                تصفية وطباعة
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
