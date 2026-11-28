import { useState, useEffect } from "react"
import { deliveryZonesAPI } from "../../services/driversAPI"
import { Modal } from "../../components/modal"
import toast from "react-hot-toast"
import { MapPin, Plus, Edit2, Search, Check, X, AlertTriangle } from "lucide-react"

export default function DeliveryZonesPage() {
  const [deliveryZones, setDeliveryZones] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingZone, setEditingZone] = useState(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [formLoading, setFormLoading] = useState(false)
  const [formData, setFormData] = useState({ name: "", deliveryCost: "", isActive: true })

  // Load data on mount
  useEffect(() => {
    loadDeliveryZones()
  }, [])

  const loadDeliveryZones = async () => {
    try {
      setLoading(true)
      const zonesData = await deliveryZonesAPI.getAllDeliveryZones()
      setDeliveryZones(zonesData || [])
    } catch (error) {
      console.error('Error loading delivery zones:', error)
      toast.error('فشل في تحميل مناطق التوصيل')
    } finally {
      setLoading(false)
    }
  }

  const filteredZones = deliveryZones.filter(
    (zone) => zone.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!formData.name || formData.deliveryCost === "") {
      toast.error("يرجى ملء جميع الحقول المطلوبة")
      return
    }

    try {
      setFormLoading(true)
      const zoneData = {
        name: formData.name,
        deliveryCost: parseFloat(formData.deliveryCost),
        isActive: formData.isActive
      }

      if (editingZone) {
        await deliveryZonesAPI.updateDeliveryZone(editingZone.id, zoneData)
        toast.success("تم تحديث المنطقة بنجاح")
      } else {
        await deliveryZonesAPI.createDeliveryZone(zoneData)
        toast.success("تم إضافة المنطقة بنجاح")
      }
      
      setShowModal(false)
      setEditingZone(null)
      setFormData({ name: "", deliveryCost: "", isActive: true })
      await loadDeliveryZones() // Reload data
    } catch (error) {
      console.error('Error saving delivery zone:', error)
      const message = error.response?.data?.message || 'فشل في حفظ المنطقة'
      toast.error(message)
    } finally {
      setFormLoading(false)
    }
  }

  const handleEdit = (zone) => {
    setEditingZone(zone)
    setFormData({ 
      name: zone.name, 
      deliveryCost: zone.deliveryCost.toString(),
      isActive: zone.isActive
    })
    setShowModal(true)
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">مناطق التوصيل</h1>
          <p className="text-foreground mt-1">إدارة مناطق التوصيل وأسعارها</p>
        </div>
        <button
          onClick={() => {
            setEditingZone(null)
            setFormData({ name: "", deliveryCost: "", isActive: true })
            setShowModal(true)
          }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة منطقة
        </button>
      </div>

      {/* Search */}
      <div className="card mb-6">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-foreground" />
          <input
            type="text"
            placeholder="بحث بالاسم أو المنطقة..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pr-10"
          />
        </div>
      </div>

      {/* Zones Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {filteredZones.map((zone) => (
          <div key={zone.id} className="card card-hover min-w-0">
            <div className="flex items-start justify-between gap-3 mb-4 min-w-0">
              <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
                <MapPin className="w-6 h-6 text-primary" />
              </div>
              <div className="flex gap-1 shrink-0">
                <button
                  onClick={() => handleEdit(zone)}
                  className="p-2 rounded-lg text-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                  title="تعديل"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2 break-words">{zone.name}</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-foreground">سعر التوصيل:</span>
                <span className="font-bold text-primary shrink-0">{zone.deliveryCost} ج.م</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-foreground">الحالة:</span>
                <span className={`badge shrink-0 ${zone.isActive ? "badge-success" : "badge-danger"}`}>
                  {zone.isActive ? "نشط" : "غير نشط"}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredZones.length === 0 && (
        <div className="card text-center py-12">
          <MapPin className="w-16 h-16 mx-auto text-foreground mb-4" />
          <p className="text-lg text-foreground">لا توجد مناطق توصيل</p>
          <p className="text-foreground">أضف مناطق التوصيل لتحديد أسعار التوصيل</p>
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          setEditingZone(null)
        }}
        title={editingZone ? "تعديل المنطقة" : "إضافة منطقة جديدة"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">اسم المنطقة</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="input-field"
              placeholder="مثال: منا الأمير"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">سعر التوصيل (ج.م)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={formData.deliveryCost}
              onChange={(e) => setFormData({ ...formData, deliveryCost: e.target.value })}
              className="input-field"
              placeholder="مثال: 15"
              required
            />
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="isActive"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="w-5 h-5 rounded border-border text-primary focus:ring-primary"
            />
            <label htmlFor="isActive" className="text-sm text-foreground">
              منطقة نشطة
            </label>
          </div>

          <div className="flex gap-3 pt-4">
            <button type="submit" className="btn-primary flex-1 flex items-center justify-center gap-2" disabled={formLoading}>
              {formLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  جاري الإضافة...
                </>
              ) : (
                <>
                  <Plus className="w-5 h-5" />
                  {editingZone ? "تحديث المنطقة" : "إضافة المنطقة"}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowModal(false)
                setEditingZone(null)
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
