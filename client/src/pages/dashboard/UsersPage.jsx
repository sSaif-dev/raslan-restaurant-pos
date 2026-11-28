import { useEffect, useMemo, useState } from "react"
import { toast } from "react-hot-toast"
import {
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Power,
  RefreshCcw,
  Search,
  Shield,
  Trash2,
  UserRound,
  X,
} from "lucide-react"
import { useAuth } from "../../contexts/auth-context"
import { authAPI } from "../../services/authAPI"

const EMPTY_FORM = {
  username: "",
  password: "",
  roleName: "cashier",
  specialMark: "",
}

const roleStyles = {
  superadmin: "bg-red-50 text-red-700 border-red-200",
  admin: "bg-amber-50 text-amber-700 border-amber-200",
  cashier: "bg-blue-50 text-blue-700 border-blue-200",
  takeaway: "bg-cyan-50 text-cyan-700 border-cyan-200",
  callcenter: "bg-emerald-50 text-emerald-700 border-emerald-200",
}

const normalizeRole = (value) => String(value || "").toLowerCase()

export default function UsersPage() {
  const { user: currentUser, getRoleLabel } = useAuth()
  const canManageExistingUsers = normalizeRole(currentUser?.role) === "superadmin"
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState("")
  const [editingUser, setEditingUser] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(false)
  const [showEditor, setShowEditor] = useState(false)

  const loadUsers = async () => {
    setLoading(true)
    try {
      const [usersData, rolesData] = await Promise.all([
        authAPI.getUsers(),
        authAPI.getRoles(),
      ])
      setUsers(Array.isArray(usersData) ? usersData : [])
      setRoles(Array.isArray(rolesData) ? rolesData : [])
    } catch (error) {
      console.error("Failed to load users:", error)
      toast.error(error?.response?.data?.message || "تعذر تحميل المستخدمين")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadUsers()
  }, [])

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return users
    return users.filter((item) =>
      [item.username, item.roleName, item.specialMark]
        .some((value) => String(value || "").toLowerCase().includes(query))
    )
  }, [search, users])

  const openCreate = () => {
    setEditingUser(null)
    setForm(EMPTY_FORM)
    setShowPassword(false)
    setShowEditor(true)
  }

  const openEdit = (item) => {
    setEditingUser(item)
    setForm({
      username: item.username || "",
      password: "",
      roleName: normalizeRole(item.roleName) || "cashier",
      specialMark: item.specialMark || "",
    })
    setShowPassword(false)
    setShowEditor(true)
  }

  const closeEditor = () => {
    setShowEditor(false)
    setEditingUser(null)
    setForm(EMPTY_FORM)
  }

  const saveUser = async (event) => {
    event.preventDefault()
    if (!form.username.trim() || (!editingUser && !form.password)) {
      toast.error("اسم المستخدم وكلمة المرور مطلوبان")
      return
    }

    setSaving(true)
    try {
      if (editingUser) {
        await authAPI.updateUser(editingUser.id, {
          username: form.username.trim(),
          roleName: form.roleName,
          password: form.password || null,
          specialMark: form.specialMark.trim() || null,
        })
        toast.success("تم تحديث الحساب")
      } else {
        await authAPI.createUser({
          username: form.username.trim(),
          password: form.password,
          roleName: form.roleName,
          specialMark: form.specialMark.trim() || null,
        })
        toast.success("تم إنشاء الحساب")
      }
      closeEditor()
      await loadUsers()
    } catch (error) {
      console.error("Failed to save user:", error)
      const data = error?.response?.data
      toast.error(typeof data === "string" ? data : data?.message || "تعذر حفظ الحساب")
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (item) => {
    try {
      await authAPI.changeUserStatus(item.id, !item.isActive)
      toast.success(item.isActive ? "تم تعطيل الحساب" : "تم تفعيل الحساب")
      await loadUsers()
    } catch (error) {
      const data = error?.response?.data
      toast.error(typeof data === "string" ? data : data?.message || "تعذر تغيير حالة الحساب")
    }
  }

  const deleteUser = async (item) => {
    const confirmed = window.confirm(`حذف حساب ${item.username}؟ الحسابات المرتبطة بسجل عمل سيتم تعطيلها فقط.`)
    if (!confirmed) return

    try {
      const result = await authAPI.deleteUser(item.id)
      toast.success(result?.message || "تم تنفيذ الطلب")
      await loadUsers()
    } catch (error) {
      const data = error?.response?.data
      toast.error(typeof data === "string" ? data : data?.message || "تعذر حذف الحساب")
    }
  }

  return (
    <div className="p-6 space-y-5" dir="rtl">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">إدارة المستخدمين</h1>
          <p className="mt-1 text-sm text-muted-foreground">الحسابات والصلاحيات وحالة الوصول للنظام</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={loadUsers} className="btn-secondary p-2.5" title="تحديث">
            <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button type="button" onClick={openCreate} className="btn-primary flex items-center gap-2 px-4 py-2.5">
            <Plus className="h-4 w-4" />
            حساب جديد
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-y border-border py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="input-field w-full pr-10"
            placeholder="بحث باسم المستخدم أو الدور"
          />
        </div>
        <p className="text-sm text-muted-foreground">{filteredUsers.length} حساب</p>
      </div>

      <div className="overflow-hidden border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="border-b border-border bg-muted/40">
              <tr>
                <th className="p-3 text-sm font-semibold">المستخدم</th>
                <th className="p-3 text-sm font-semibold">الدور</th>
                <th className="p-3 text-sm font-semibold">العلامة</th>
                <th className="p-3 text-sm font-semibold">الطابعة</th>
                <th className="p-3 text-sm font-semibold">الحالة</th>
                <th className="p-3 text-sm font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {loading && users.length === 0 ? (
                <tr><td colSpan="6" className="p-10 text-center text-muted-foreground">جاري التحميل...</td></tr>
              ) : filteredUsers.length === 0 ? (
                <tr><td colSpan="6" className="p-10 text-center text-muted-foreground">لا توجد حسابات مطابقة</td></tr>
              ) : filteredUsers.map((item) => {
                const role = normalizeRole(item.roleName)
                const isSelf = Number(item.id) === Number(currentUser?.id)
                return (
                  <tr key={item.id} className="border-b border-border/60 last:border-0 hover:bg-muted/20">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 place-items-center bg-muted text-muted-foreground">
                          <UserRound className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="font-semibold text-foreground">{item.username}</p>
                          <p className="text-xs text-muted-foreground">#{item.id}{isSelf ? " · حسابك" : ""}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex border px-2 py-1 text-xs font-semibold ${roleStyles[role] || "bg-muted text-foreground border-border"}`}>
                        {getRoleLabel(role)}
                      </span>
                    </td>
                    <td className="p-3 text-sm text-muted-foreground">{item.specialMark || "—"}</td>
                    <td className="p-3 text-sm text-muted-foreground">{item.printerName || "غير مرتبطة"}</td>
                    <td className="p-3">
                      <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${item.isActive ? "text-emerald-700" : "text-red-700"}`}>
                        <span className={`h-2 w-2 rounded-full ${item.isActive ? "bg-emerald-500" : "bg-red-500"}`} />
                        {item.isActive ? "نشط" : "معطل"}
                      </span>
                    </td>
                    <td className="p-3">
                      {canManageExistingUsers ? <div className="flex items-center gap-1">
                        <button type="button" onClick={() => openEdit(item)} className="p-2 hover:bg-muted" title="تعديل">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => toggleStatus(item)} disabled={isSelf} className="p-2 hover:bg-muted disabled:opacity-30" title={item.isActive ? "تعطيل" : "تفعيل"}>
                          <Power className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => deleteUser(item)} disabled={isSelf} className="p-2 text-red-600 hover:bg-red-50 disabled:opacity-30" title="حذف">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div> : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showEditor ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <form onSubmit={saveUser} className="w-full max-w-lg border border-border bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b border-border p-4">
              <div className="flex items-center gap-3">
                <Shield className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold">{editingUser ? "تعديل الحساب" : "إنشاء حساب"}</h2>
              </div>
              <button type="button" onClick={closeEditor} className="p-2 hover:bg-muted" title="إغلاق">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">اسم المستخدم</span>
                <input className="input-field w-full" value={form.username} onChange={(event) => setForm((prev) => ({ ...prev, username: event.target.value }))} maxLength="50" required />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">الدور</span>
                <select className="input-field w-full" value={form.roleName} onChange={(event) => setForm((prev) => ({ ...prev, roleName: event.target.value }))}>
                  {roles.map((role) => <option key={role.id} value={normalizeRole(role.name)}>{getRoleLabel(normalizeRole(role.name))}</option>)}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">{editingUser ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور"}</span>
                <div className="relative">
                  <input type={showPassword ? "text" : "password"} className="input-field w-full pl-11" value={form.password} onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))} minLength="6" maxLength="50" required={!editingUser} />
                  <button type="button" onClick={() => setShowPassword((prev) => !prev)} className="absolute left-2 top-1/2 -translate-y-1/2 p-2" title={showPassword ? "إخفاء" : "إظهار"}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium">علامة الجهاز أو الموقع (اختياري)</span>
                <input className="input-field w-full" value={form.specialMark} onChange={(event) => setForm((prev) => ({ ...prev, specialMark: event.target.value }))} maxLength="100" />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-border p-4">
              <button type="button" onClick={closeEditor} className="btn-secondary px-4 py-2">إلغاء</button>
              <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2 px-4 py-2 disabled:opacity-50">
                <Check className="h-4 w-4" />
                {saving ? "جاري الحفظ..." : "حفظ"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
