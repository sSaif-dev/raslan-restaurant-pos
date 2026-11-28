import { useState, useEffect } from "react"
import { categoriesAPI } from "../../services/categoriesAPI"
import { Modal } from "../../components/modal"
import { toast } from "react-hot-toast"
import { LayoutGrid, Plus, Edit2, Package, Search, Check, X, AlertTriangle, FolderOpen } from "lucide-react"

export default function CategoriesPage() {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [formData, setFormData] = useState({ name: "", iconId: 1 })

  // Fetch categories on component mount
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setLoading(true)
        const categoriesData = await categoriesAPI.getAllCategoriesWithProductsCount()
        setCategories(categoriesData)
      } catch (error) {
        console.error('Error fetching categories:', error)
        toast.error('فشل في جلب التصنيفات')
      } finally {
        setLoading(false)
      }
    }

    fetchCategories()
  }, [])

  // Icon mapping based on iconId
  const getIcon = (iconId) => {
    const icons = ["🍛", "➕", "🥤", "🍮", "🍔", "🍕", "🍖", "🌯", "🍰", "🍗", "🥗", "🍟", "🌮", "🍱", "🍜", "📦"]
    return icons[iconId - 1] || "📦"
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (editingCategory) {
      updateCategory(editingCategory.id, formData)
    } else {
      addCategory(formData)
    }
    setShowModal(false)
    setEditingCategory(null)
    setFormData({ name: "", iconId: 1 })
  }

  const handleEdit = (category) => {
    setEditingCategory(category)
    setFormData({ name: category.name, iconId: category.iconId })
    setShowModal(true)
  }

  const handleDelete = async (categoryId) => {
    if (confirm("هل أنت متأكد من حذف هذا التصنيف؟")) {
      await deleteCategory(categoryId)
    }
  }

  const addCategory = async (categoryData) => {
    try {
      await categoriesAPI.createCategory({
        name: categoryData.name,
        iconId: categoryData.iconId
      })
      // Refresh categories list to get the complete data including productsCount
      const categoriesData = await categoriesAPI.getAllCategoriesWithProductsCount()
      setCategories(categoriesData)
      toast.success("تم إضافة التصنيف بنجاح")
    } catch (error) {
      console.error('Error adding category:', error)
      toast.error('فشل في إضافة التصنيف')
    }
  }

  const updateCategory = async (categoryId, categoryData) => {
    try {
      await categoriesAPI.updateCategory(categoryId, {
        name: categoryData.name,
        iconId: categoryData.iconId
      })
      // Refresh categories list to get the complete data
      const categoriesData = await categoriesAPI.getAllCategoriesWithProductsCount()
      setCategories(categoriesData)
      toast.success("تم تحديث التصنيف بنجاح")
    } catch (error) {
      console.error('Error updating category:', error)
      toast.error('فشل في تحديث التصنيف')
    }
  }

  const deleteCategory = async (categoryId) => {
    try {
      await categoriesAPI.deleteCategory(categoryId)
      // Refresh categories list to get the updated data
      const categoriesData = await categoriesAPI.getAllCategoriesWithProductsCount()
      setCategories(categoriesData)
      toast.success("تم حذف التصنيف بنجاح")
    } catch (error) {
      console.error('Error deleting category:', error)
      toast.error('فشل في حذف التصنيف')
    }
  }

  const icons = ["🍛", "➕", "🥤", "🍮", "🍔", "🍕", "🍖", "🌯", "🍰", "🍗", "🥗", "🍟", "🌮", "🍱", "🍜", "📦"]

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">التصنيفات</h1>
          <p className="text-foreground mt-1">إدارة تصنيفات المنتجات</p>
        </div>
        <button
          onClick={() => {
            setEditingCategory(null)
            setFormData({ name: "", iconId: 1 })
            setShowModal(true)
          }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة تصنيف
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {loading ? (
          // Loading skeleton
          Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="card card-hover animate-pulse">
              <div className="flex items-start justify-between mb-4">
                <div className="w-16 h-16 bg-muted rounded-lg"></div>
                <div className="flex gap-1">
                  <div className="w-8 h-8 bg-muted rounded-lg"></div>
                  <div className="w-8 h-8 bg-muted rounded-lg"></div>
                </div>
              </div>
              <div className="h-6 bg-muted rounded mb-2"></div>
              <div className="h-4 bg-muted rounded w-20"></div>
            </div>
          ))
        ) : categories.map((category) => (
          <div key={category.id} className="card card-hover">
            <div className="flex items-start justify-between mb-4">
              <div className="text-4xl">{getIcon(category.iconId)}</div>
              <div className="flex gap-1">
                <button
                  onClick={() => handleEdit(category)}
                  className="p-2 rounded-lg text-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-1">{category.name}</h3>
            <div className="flex items-center gap-2 text-sm text-foreground">
              <Package className="w-4 h-4" />
              <span>{category.productsCount} منتج</span>
            </div>
          </div>
        ))}
      </div>

      {!loading && categories.length === 0 && (
        <div className="card text-center py-12">
          <FolderOpen className="w-16 h-16 mx-auto text-foreground mb-4" />
          <p className="text-lg text-foreground">لا توجد تصنيفات</p>
          <p className="text-foreground">أضف تصنيفات لتنظيم منتجاتك</p>
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          setEditingCategory(null)
        }}
        title={editingCategory ? "تعديل التصنيف" : "إضافة تصنيف جديد"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">اسم التصنيف</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="input-field"
              placeholder="مثال: البرجر"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">الأيقونة</label>
            <div className="grid grid-cols-6 gap-2">
              {icons.map((icon, index) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => setFormData({ ...formData, iconId: index + 1 })}
                  className={`p-3 text-2xl rounded-lg border-2 transition-all ${formData.iconId === index + 1 ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                    }`}
                >
                  {icon}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button type="submit" className="btn-primary flex-1">
              {editingCategory ? "حفظ التعديلات" : "إضافة التصنيف"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowModal(false)
                setEditingCategory(null)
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
