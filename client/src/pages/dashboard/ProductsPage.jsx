import { useState, useEffect } from "react"
import { productsAPI } from "../../services/productsAPI"
import { categoriesAPI } from "../../services/categoriesAPI"
import { toast } from "react-hot-toast"
import { Package, Plus, Search, Filter, Edit2, Check, X, AlertTriangle } from "lucide-react"
import { Modal } from "../../components/modal"

export default function ProductsPage() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [formData, setFormData] = useState({ name: "", categoryId: "", basePrice: "", availabilityStatus: "Available" })

  // Load data on mount
  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      setLoading(true)
      // Load products and categories from their respective endpoints
      const [productsData, categoriesData] = await Promise.all([
        productsAPI.getAllProductsWithCategory(),
        categoriesAPI.getAllCategoriesWithProductsCount()
      ])
      
      setProducts(productsData || [])
      setCategories(categoriesData || [])
    } catch (error) {
      console.error('Error loading data:', error)
      toast.error('فشل في تحميل البيانات')
    } finally {
      setLoading(false)
    }
  }

  const filteredProducts = products.filter((product) => {
    const matchesCategory = categoryFilter === "all" || product.categoryId === parseInt(categoryFilter)
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesCategory && matchesSearch
  })

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      const data = { 
        ...formData, 
        basePrice: Number.parseFloat(formData.basePrice),
        categoryId: parseInt(formData.categoryId),
        availabilityStatus: formData.availabilityStatus
      }
      
      if (editingProduct) {
        await productsAPI.updateProduct(editingProduct.id, data)
        toast.success("تم تحديث المنتج بنجاح")
      } else {
        await productsAPI.createProduct(data)
        toast.success("تم إضافة المنتج بنجاح")
      }
      
      setShowModal(false)
      setEditingProduct(null)
      setFormData({ name: "", categoryId: "", basePrice: "", availabilityStatus: "Available" })
      await loadData() // Reload data
    } catch (error) {
      console.error('Error saving product:', error)
      toast.error('فشل في حفظ المنتج')
    }
  }

  const handleEdit = (product) => {
    setEditingProduct(product)
    setFormData({
      name: product.name,
      categoryId: product.categoryId.toString(),
      basePrice: product.basePrice.toString(),
      availabilityStatus: product.availabilityStatus || "Available"
    })
    setShowModal(true)
  }

  const handleDelete = (productId) => {
    // Delete functionality not available - no endpoint provided
    toast.info("حذف المنتج غير متاح حالياً")
  }

  const toggleAvailability = async (product) => {
    try {
      const newStatus = product.availabilityStatus === "Available" ? "Unavailable" : "Available"
      await productsAPI.updateProduct(product.id, { ...product, availabilityStatus: newStatus })
      toast.success(`تم ${newStatus === "Available" ? "تفعيل" : "تعطيل"} المنتج بنجاح`)
      await loadData() // Reload data
    } catch (error) {
      console.error('Error toggling availability:', error)
      toast.error('فشل في تحديث حالة المنتج')
    }
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">المنتجات</h1>
          <p className="text-foreground mt-1">إدارة قائمة المنتجات</p>
        </div>
        <button
          onClick={() => {
            setEditingProduct(null)
            setFormData({ name: "", categoryId: categories[0]?.id?.toString() || "", basePrice: "", availabilityStatus: "Available" })
            setShowModal(true)
          }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة منتج
        </button>
      </div>

      {/* Filters */}
      <div className="card mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground" />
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
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-field w-auto"
          >
            <option value="all">كل التصنيفات</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Products Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-right p-4 text-sm font-medium text-foreground">المنتج</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">التصنيف</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">السعر</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">الحالة</th>
                <th className="text-right p-4 text-sm font-medium text-foreground">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.id} className="border-b border-border hover:bg-card-hover transition-colors">
                  <td className="p-4">
                    <p className="font-medium text-foreground">{product.name}</p>
                  </td>
                  <td className="p-4">
                    <span className="badge bg-card-hover text-foreground">{product.categoryName}</span>
                  </td>
                  <td className="p-4">
                    <span className="font-semibold text-primary">{product.basePrice} ج.م</span>
                  </td>
                  <td className="p-4">
                    <button
                      onClick={() => toggleAvailability(product)}
                      className={`badge cursor-pointer ${product.availabilityStatus === "Available" ? "badge-success" : "badge-danger"}`}
                    >
                      {product.availabilityStatus === "Available" ? (
                        <>
                          <Check className="w-3 h-3 ml-1" />
                          متاح
                        </>
                      ) : (
                        <>
                          <X className="w-3 h-3 ml-1" />
                          غير متاح
                        </>
                      )}
                    </button>
                  </td>
                  <td className="p-4">
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleEdit(product)}
                        className="p-2 rounded-lg text-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {filteredProducts.length === 0 && (
        <div className="card text-center py-12 mt-6">
          <Package className="w-16 h-16 mx-auto text-foreground mb-4" />
          <p className="text-lg text-foreground">لا توجد منتجات</p>
          <p className="text-foreground">أضف منتجات لعرضها هنا</p>
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          setEditingProduct(null)
        }}
        title={editingProduct ? "تعديل المنتج" : "إضافة منتج جديد"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">اسم المنتج</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="input-field"
              placeholder="مثال: برجر كلاسيك"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">التصنيف</label>
            <select
              value={formData.categoryId}
              onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
              className="input-field"
              required
            >
              <option value="">اختر التصنيف</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">السعر (ج.م)</label>
            <input
              type="number"
              value={formData.basePrice}
              onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
              className="input-field"
              placeholder="0"
              min="0"
              step="0.01"
              required
            />
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="available"
              checked={formData.availabilityStatus === "Available"}
              onChange={(e) => setFormData({ ...formData, availabilityStatus: e.target.checked ? "Available" : "Unavailable" })}
              className="w-5 h-5 rounded border-border text-primary focus:ring-primary"
            />
            <label htmlFor="available" className="text-sm text-foreground">
              متاح للبيع
            </label>
          </div>

          <div className="flex gap-3 pt-4">
            <button type="submit" className="btn-primary flex-1">
              {editingProduct ? "حفظ التعديلات" : "إضافة المنتج"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowModal(false)
                setEditingProduct(null)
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
