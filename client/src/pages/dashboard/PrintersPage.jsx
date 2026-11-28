import { useEffect, useMemo, useState } from "react"
import { toast } from "react-hot-toast"
import { Edit2, Link2, Plus, Printer, Search, ToggleLeft, ToggleRight, Unlink2 } from "lucide-react"
import { Modal } from "../../components/modal"
import { useAuth } from "../../contexts/auth-context"
import { printersAPI } from "../../services/printersAPI"

const EMPTY_FORM = {
  name: "",
  ip: "",
  port: 9100,
  isActive: true,
  notes: "",
}

const getField = (obj, camelCaseKey, pascalCaseKey) =>
  obj?.[camelCaseKey] ?? obj?.[pascalCaseKey]

const normalizeLinkedUser = (raw) => ({
  id: Number(getField(raw, "id", "Id") || 0),
  username: String(getField(raw, "username", "Username") || ""),
  roleName: String(getField(raw, "roleName", "RoleName") || ""),
  isActive: Boolean(getField(raw, "isActive", "IsActive")),
})

const normalizePrinter = (raw) => ({
  id: Number(getField(raw, "id", "Id") || 0),
  name: String(getField(raw, "name", "Name") || ""),
  ip: String(getField(raw, "ip", "Ip") || ""),
  port: Number(getField(raw, "port", "Port") || 0),
  isActive: Boolean(getField(raw, "isActive", "IsActive")),
  notes: String(getField(raw, "notes", "Notes") || ""),
  linkedUsers: (getField(raw, "linkedUsers", "LinkedUsers") || []).map(normalizeLinkedUser),
})

const normalizeUser = (raw) => ({
  id: Number(getField(raw, "id", "Id") || 0),
  username: String(getField(raw, "username", "Username") || ""),
  isActive: Boolean(getField(raw, "isActive", "IsActive")),
  roleName: String(getField(raw, "roleName", "RoleName") || ""),
  specialMark: String(getField(raw, "specialMark", "SpecialMark") || ""),
  printerId: getField(raw, "printerId", "PrinterId"),
  printerName: String(getField(raw, "printerName", "PrinterName") || ""),
})

const toArabicRole = (roleName) => {
  const role = String(roleName || "").toLowerCase()
  if (role === "admin") return "مشرف"
  if (role === "superadmin") return "مدير النظام"
  if (role === "cashier") return "كاشير"
  if (role === "takeaway") return "تيك أواي"
  if (role === "callcenter") return "كول سنتر"
  return roleName || "غير محدد"
}

export default function PrintersPage() {
  const { user } = useAuth()
  const normalizedRole = String(user?.role || "").toLowerCase()
  const canManagePrinters = normalizedRole === "admin" || normalizedRole === "superadmin"

  const [printers, setPrinters] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [assignSearch, setAssignSearch] = useState("")

  const [showPrinterModal, setShowPrinterModal] = useState(false)
  const [editingPrinter, setEditingPrinter] = useState(null)
  const [printerForm, setPrinterForm] = useState(EMPTY_FORM)

  const [showAssignModal, setShowAssignModal] = useState(false)
  const [selectedPrinter, setSelectedPrinter] = useState(null)
  const [selectedUserIds, setSelectedUserIds] = useState(new Set())

  const loadData = async () => {
    if (!canManagePrinters) return

    try {
      setLoading(true)
      const [printersData, usersData] = await Promise.all([
        printersAPI.getAllPrinters(),
        printersAPI.getAllUsers(),
      ])

      setPrinters(Array.isArray(printersData) ? printersData.map(normalizePrinter) : [])
      setUsers(Array.isArray(usersData) ? usersData.map(normalizeUser) : [])
    } catch (error) {
      console.error("Failed to load printers data:", error)
      const responseData = error?.response?.data
      const message =
        typeof responseData === "string"
          ? responseData
          : responseData?.message || "فشل تحميل بيانات الطابعات"
      toast.error(message)
      setPrinters([])
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [canManagePrinters])

  const filteredPrinters = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return printers

    return printers.filter((printer) => {
      return (
        printer.name.toLowerCase().includes(query) ||
        printer.ip.toLowerCase().includes(query) ||
        String(printer.port).includes(query) ||
        printer.notes.toLowerCase().includes(query)
      )
    })
  }, [printers, searchQuery])

  const assignableUsers = useMemo(() => {
    const query = assignSearch.trim().toLowerCase()

    return users.filter((u) => {
      if (!query) return true
      return (
        u.username.toLowerCase().includes(query) ||
        u.specialMark.toLowerCase().includes(query) ||
        u.roleName.toLowerCase().includes(query) ||
        u.printerName.toLowerCase().includes(query)
      )
    })
  }, [users, assignSearch])

  const openCreateModal = () => {
    setEditingPrinter(null)
    setPrinterForm(EMPTY_FORM)
    setShowPrinterModal(true)
  }

  const openEditModal = (printer) => {
    setEditingPrinter(printer)
    setPrinterForm({
      name: printer.name,
      ip: printer.ip,
      port: printer.port,
      isActive: printer.isActive,
      notes: printer.notes || "",
    })
    setShowPrinterModal(true)
  }

  const handleSavePrinter = async (e) => {
    e.preventDefault()
    if (!printerForm.name.trim()) {
      toast.error("اسم الطابعة مطلوب")
      return
    }
    if (!printerForm.ip.trim()) {
      toast.error("عنوان IP للطابعة مطلوب")
      return
    }
    const port = Number(printerForm.port)
    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
      toast.error("منفذ الطابعة يجب أن يكون بين 1 و 65535")
      return
    }

    const payload = {
      name: printerForm.name.trim(),
      ip: printerForm.ip.trim(),
      port,
      isActive: Boolean(printerForm.isActive),
      notes: printerForm.notes?.trim() || null,
    }

    try {
      setSaving(true)
      if (editingPrinter) {
        await printersAPI.updatePrinter(editingPrinter.id, payload)
        toast.success("تم تحديث بيانات الطابعة بنجاح")
      } else {
        await printersAPI.addPrinter(payload)
        toast.success("تمت إضافة الطابعة بنجاح")
      }

      setShowPrinterModal(false)
      setEditingPrinter(null)
      setPrinterForm(EMPTY_FORM)
      await loadData()
    } catch (error) {
      console.error("Failed to save printer:", error)
      const responseData = error?.response?.data
      const message =
        typeof responseData === "string"
          ? responseData
          : responseData?.message || "فشل حفظ بيانات الطابعة"
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (printer) => {
    try {
      await printersAPI.setPrinterStatus(printer.id, !printer.isActive)
      toast.success(printer.isActive ? "تم إيقاف الطابعة" : "تم تفعيل الطابعة")
      await loadData()
    } catch (error) {
      console.error("Failed to update printer status:", error)
      const responseData = error?.response?.data
      const message =
        typeof responseData === "string"
          ? responseData
          : responseData?.message || "فشل تحديث حالة الطابعة"
      toast.error(message)
    }
  }

  const openAssignModal = (printer) => {
    setSelectedPrinter(printer)
    setAssignSearch("")
    setSelectedUserIds(new Set((printer.linkedUsers || []).map((u) => u.id)))
    setShowAssignModal(true)
  }

  const toggleUserSelection = (userId) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev)
      if (next.has(userId)) {
        next.delete(userId)
      } else {
        next.add(userId)
      }
      return next
    })
  }

  const handleAssignUsers = async () => {
    if (!selectedPrinter) return

    const userIds = Array.from(selectedUserIds)
    if (userIds.length === 0) {
      toast.error("اختر مستخدمًا واحدًا على الأقل")
      return
    }

    try {
      setSaving(true)
      await printersAPI.assignUsersToPrinter(selectedPrinter.id, userIds)
      toast.success("تم ربط المستخدمين بالطابعة بنجاح")
      setShowAssignModal(false)
      setSelectedPrinter(null)
      setSelectedUserIds(new Set())
      await loadData()
    } catch (error) {
      console.error("Failed to assign users to printer:", error)
      const responseData = error?.response?.data
      const message =
        typeof responseData === "string"
          ? responseData
          : responseData?.message || "فشل ربط المستخدمين بالطابعة"
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const handleUnassignUser = async (linkedUser) => {
    try {
      await printersAPI.unassignUserPrinter(linkedUser.id)
      toast.success(`تم فك ربط ${linkedUser.username} بنجاح`)
      await loadData()
    } catch (error) {
      console.error("Failed to unassign user printer:", error)
      const responseData = error?.response?.data
      const message =
        typeof responseData === "string"
          ? responseData
          : responseData?.message || "فشل فك ربط المستخدم"
      toast.error(message)
    }
  }

  if (!canManagePrinters) {
    return (
      <div className="p-6">
        <div className="card text-center py-12">
          <Printer className="w-12 h-12 mx-auto text-foreground/40 mb-3" />
          <h2 className="text-xl font-bold text-foreground mb-2">غير مصرح</h2>
          <p className="text-muted-foreground">هذه الصفحة متاحة للمشرف ومدير النظام فقط.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">إدارة الطابعات</h1>
          <p className="text-muted-foreground mt-1">إضافة وتعديل الطابعات وربط المستخدمين بها</p>
        </div>
        <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          إضافة طابعة
        </button>
      </div>

      <div className="card">
        <div className="relative max-w-md">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            className="input-field pr-9"
            placeholder="ابحث بالاسم أو الـ IP أو المنفذ..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="card py-12 text-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-muted-foreground">جاري تحميل الطابعات...</p>
        </div>
      ) : filteredPrinters.length === 0 ? (
        <div className="card py-12 text-center">
          <Printer className="w-12 h-12 mx-auto text-foreground/40 mb-3" />
          <p className="text-foreground font-medium mb-2">لا توجد طابعات</p>
          <button onClick={openCreateModal} className="btn-primary">
            إضافة أول طابعة
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {filteredPrinters.map((printer) => (
            <div key={printer.id} className="card border border-border/60">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Printer className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground">{printer.name}</h3>
                    <p className="text-sm text-muted-foreground" dir="ltr">
                      {printer.ip}:{printer.port}
                    </p>
                  </div>
                </div>
                <span className={`badge ${printer.isActive ? "badge-success" : "badge-danger"}`}>
                  {printer.isActive ? "نشطة" : "متوقفة"}
                </span>
              </div>

              {printer.notes && (
                <p className="text-sm text-muted-foreground mb-3">الملاحظات: {printer.notes}</p>
              )}

              <div className="flex flex-wrap gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => openEditModal(printer)}
                  className="btn-secondary text-sm flex items-center gap-1"
                >
                  <Edit2 className="w-4 h-4" />
                  تعديل
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleStatus(printer)}
                  className="btn-secondary text-sm flex items-center gap-1"
                >
                  {printer.isActive ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                  {printer.isActive ? "إيقاف" : "تفعيل"}
                </button>
                <button
                  type="button"
                  onClick={() => openAssignModal(printer)}
                  className="btn-primary text-sm flex items-center gap-1 disabled:opacity-60"
                  disabled={!printer.isActive}
                  title={!printer.isActive ? "لا يمكن ربط مستخدمين بطابعة متوقفة" : ""}
                >
                  <Link2 className="w-4 h-4" />
                  ربط مستخدمين
                </button>
              </div>

              <div className="border rounded-lg border-border/60 overflow-hidden">
                <div className="bg-muted/30 px-3 py-2 text-sm font-semibold text-foreground">
                  المستخدمون المرتبطون ({printer.linkedUsers.length})
                </div>
                {printer.linkedUsers.length === 0 ? (
                  <p className="p-3 text-sm text-muted-foreground">لا يوجد مستخدمون مرتبطون.</p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {printer.linkedUsers.map((linkedUser) => (
                      <div key={linkedUser.id} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{linkedUser.username}</p>
                          <p className="text-xs text-muted-foreground">
                            {toArabicRole(linkedUser.roleName)} | {linkedUser.isActive ? "نشط" : "موقوف"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnassignUser(linkedUser)}
                          className="btn-secondary text-xs flex items-center gap-1"
                        >
                          <Unlink2 className="w-3.5 h-3.5" />
                          فك الربط
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={showPrinterModal}
        onClose={() => {
          setShowPrinterModal(false)
          setEditingPrinter(null)
          setPrinterForm(EMPTY_FORM)
        }}
        title={editingPrinter ? "تعديل الطابعة" : "إضافة طابعة جديدة"}
      >
        <form onSubmit={handleSavePrinter} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">اسم الطابعة</label>
            <input
              type="text"
              className="input-field"
              value={printerForm.name}
              onChange={(e) => setPrinterForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="مثال: طابعة الكاشير"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">عنوان IP</label>
              <input
                type="text"
                className="input-field"
                value={printerForm.ip}
                onChange={(e) => setPrinterForm((prev) => ({ ...prev, ip: e.target.value }))}
                placeholder="192.168.1.50"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">المنفذ</label>
              <input
                type="number"
                className="input-field"
                min="1"
                max="65535"
                value={printerForm.port}
                onChange={(e) => setPrinterForm((prev) => ({ ...prev, port: e.target.value }))}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">ملاحظات</label>
            <textarea
              className="input-field min-h-[90px]"
              value={printerForm.notes}
              onChange={(e) => setPrinterForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="اختياري"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={printerForm.isActive}
              onChange={(e) => setPrinterForm((prev) => ({ ...prev, isActive: e.target.checked }))}
              className="w-4 h-4"
            />
            تفعيل الطابعة
          </label>

          <div className="flex gap-2 pt-2">
            <button type="submit" className="btn-primary flex-1" disabled={saving}>
              {saving ? "جاري الحفظ..." : editingPrinter ? "حفظ التعديلات" : "إضافة الطابعة"}
            </button>
            <button
              type="button"
              className="btn-secondary flex-1"
              onClick={() => {
                setShowPrinterModal(false)
                setEditingPrinter(null)
                setPrinterForm(EMPTY_FORM)
              }}
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showAssignModal}
        onClose={() => {
          setShowAssignModal(false)
          setSelectedPrinter(null)
          setSelectedUserIds(new Set())
          setAssignSearch("")
        }}
        title={selectedPrinter ? `ربط المستخدمين بـ ${selectedPrinter.name}` : "ربط المستخدمين بالطابعة"}
        size="xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              className="input-field pr-9"
              placeholder="ابحث بالمستخدم..."
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
            />
          </div>

          <div className="border border-border rounded-lg max-h-[45vh] overflow-y-auto divide-y divide-border/60">
            {assignableUsers.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">لا يوجد مستخدمون مطابقون.</p>
            ) : (
              assignableUsers.map((appUser) => {
                const isChecked = selectedUserIds.has(appUser.id)
                const linkedToAnotherPrinter =
                  appUser.printerId && selectedPrinter && Number(appUser.printerId) !== selectedPrinter.id

                return (
                  <label
                    key={appUser.id}
                    className={`p-3 flex items-start gap-3 cursor-pointer transition-colors ${
                      isChecked ? "bg-primary/5" : "hover:bg-muted/30"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleUserSelection(appUser.id)}
                      className="mt-1 w-4 h-4"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-foreground">{appUser.username}</p>
                      <p className="text-xs text-muted-foreground">
                        {toArabicRole(appUser.roleName)} | {appUser.isActive ? "نشط" : "موقوف"}
                      </p>
                      {linkedToAnotherPrinter && (
                        <p className="text-xs text-amber-600 mt-1">
                          مرتبط حالياً بطابعة: {appUser.printerName || `#${appUser.printerId}`}
                        </p>
                      )}
                    </div>
                  </label>
                )
              })
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            عند الحفظ سيتم ربط المستخدمين المختارين بهذه الطابعة (وإذا كان المستخدم مربوطًا بطابعة أخرى سيتم نقله).
          </p>

          <div className="flex gap-2 pt-2">
            <button type="button" className="btn-primary flex-1" onClick={handleAssignUsers} disabled={saving}>
              {saving ? "جاري الحفظ..." : "حفظ الربط"}
            </button>
            <button
              type="button"
              className="btn-secondary flex-1"
              onClick={() => {
                setShowAssignModal(false)
                setSelectedPrinter(null)
                setSelectedUserIds(new Set())
                setAssignSearch("")
              }}
            >
              إلغاء
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
