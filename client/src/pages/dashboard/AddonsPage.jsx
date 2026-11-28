import { useState, useEffect } from "react"
import { addonsAPI } from "../../services/addonsAPI"
import { Modal } from "../../components/modal"
import { toast } from "react-hot-toast"
import { Plus, Edit2, Package, Search, ToggleLeft, ToggleRight, X, Check, AlertTriangle } from "lucide-react"

export default function AddonsPage() {
  const [addons, setAddons] = useState([])
  const [loading, setLoading] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [editingAddon, setEditingAddon] = useState(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [formData, setFormData] = useState({ name: "", price: 0, isActive: true })

  // Fetch addons on component mount
  useEffect(() => {
    fetchAddons()
  }, [])

  const fetchAddons = async () => {
    try {
      setLoading(true)
      const addonsData = await addonsAPI.getAllAddons()
      setAddons(addonsData || [])
    } catch (error) {
      console.error('Error fetching addons:', error)
      toast.error('فشل في جلب الإضافات')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      const addonData = {
        id: editingAddon ? editingAddon.id : 0,
        name: formData.name.trim(),
        price: parseFloat(formData.price),
        isActive: formData.isActive
      }

      if (editingAddon) {
        await addonsAPI.editAddon(addonData)
        toast.success("تم تحديث الإضافة بنجاح")
      } else {
        await addonsAPI.createAddon({
          name: formData.name.trim(),
          price: parseFloat(formData.price),
          isActive: formData.isActive
        })
        toast.success("تم إضافة الإضافة بنجاح")
      }
      
      await fetchAddons()
      setShowModal(false)
      setEditingAddon(null)
      setFormData({ name: "", price: 0, isActive: true })
    } catch (error) {
      console.error('Error saving addon:', error)
      toast.error(editingAddon ? 'فشل في تحديث الإضافة' : 'فشل في إضافة الإضافة')
    }
  }

  const handleEdit = (addon) => {
    setEditingAddon(addon)
    setFormData({
      name: addon.name,
      price: addon.price,
      isActive: addon.isActive
    })
    setShowModal(true)
  }

  const handleToggleStatus = async (addon) => {
    try {
      if (addon.isActive) {
        await addonsAPI.deactivateAddon(addon.id)
        toast.success("تم إلغاء تفعيل الإضافة بنجاح")
      } else {
        await addonsAPI.activateAddon(addon.id)
        toast.success("تم تفعيل الإضافة بنجاح")
      }
      await fetchAddons()
    } catch (error) {
      console.error('Error toggling addon status:', error)
      toast.error('فشل في تغيير حالة الإضافة')
    }
  }

  const filteredAddons = addons.filter(addon =>
    addon.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">الإضافات</h1>
          <p className="text-foreground mt-1">إدارة إضافات المنتجات</p>
        </div>
        <button
          onClick={() => {
            setEditingAddon(null)
            setFormData({ name: "", price: 0, isActive: true })
            setShowModal(true)
          }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة إضافة
        </button>
      </div>

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-foreground opacity-60" />
          <input
            type="text"
            placeholder="بحث بالاسم..."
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

      {/* Addons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {loading ? (
          // Loading skeleton
          Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="card card-hover animate-pulse">
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 bg-muted rounded-lg"></div>
                <div className="flex gap-1">
                  <div className="w-8 h-8 bg-muted rounded-lg"></div>
                  <div className="w-8 h-8 bg-muted rounded-lg"></div>
                </div>
              </div>
              <div className="h-6 bg-muted rounded mb-2"></div>
              <div className="h-4 bg-muted rounded w-20"></div>
            </div>
          ))
        ) : filteredAddons.length > 0 ? (
          filteredAddons.map((addon) => (
            <div key={addon.id} className={`card card-hover ${!addon.isActive ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                  <Package className="w-6 h-6 text-primary" />
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => handleEdit(addon)}
                    className="p-2 rounded-lg text-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                    title="تعديل"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-1">{addon.name}</h3>
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold text-primary">{addon.price} ج.م</span>
                <button
                  onClick={() => handleToggleStatus(addon)}
                  className={`p-2 rounded-lg transition-colors ${
                    addon.isActive 
                      ? 'text-green-600 hover:bg-green-50' 
                      : 'text-gray-400 hover:bg-gray-50'
                  }`}
                  title={addon.isActive ? 'إلغاء تفعيل' : 'تفعيل'}
                >
                  {addon.isActive ? (
                    <ToggleRight className="w-5 h-5" />
                  ) : (
                    <ToggleLeft className="w-5 h-5" />
                  )}
                </button>
              </div>
              <div className="mt-2">
                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                  addon.isActive 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-gray-100 text-gray-800'
                }`}>
                  {addon.isActive ? 'مفعل' : 'غير مفعل'}
                </span>
              </div>
            </div>
          ))
        ) : (
          <div className="col-span-full">
            <div className="card text-center py-12">
              <Package className="w-16 h-16 mx-auto text-foreground mb-4 opacity-30" />
              <p className="text-lg text-foreground mb-2">
                {searchQuery ? 'لا توجد إضافات مطابقة' : 'لا توجد إضافات'}
              </p>
              <p className="text-foreground mb-4">
                {searchQuery ? 'جرب بحثاً آخر' : 'أضف إضافات لاستخدامها في المنتجات'}
              </p>
              {!searchQuery && (
                <button
                  onClick={() => {
                    setEditingAddon(null)
                    setFormData({ name: "", price: 0, isActive: true })
                    setShowModal(true)
                  }}
                  className="btn-primary"
                >
                  إضافة أول إضافة
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          setEditingAddon(null)
        }}
        title={editingAddon ? "تعديل الإضافة" : "إضافة إضافة جديدة"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">اسم الإضافة *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="input-field"
              placeholder="مثال: دقة"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">السعر *</label>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                className="input-field pl-12"
                placeholder="0.00"
                required
              />
              <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-foreground opacity-60">
                ج.م
              </span>
            </div>
          </div>

          <div>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="w-4 h-4 text-primary rounded focus:ring-primary"
              />
              <span className="text-sm font-medium text-foreground">تفعيل الإضافة</span>
            </label>
            <p className="text-xs text-foreground opacity-60 mt-1">
              الإضافات المفعلة يمكن استخدامها في المنتجات
            </p>
          </div>

          <div className="flex gap-3 pt-4">
            <button type="submit" className="btn-primary flex-1">
              {editingAddon ? "حفظ التعديلات" : "إضافة الإضافة"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowModal(false)
                setEditingAddon(null)
              }}
              className="btn-secondary flex-1"
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
