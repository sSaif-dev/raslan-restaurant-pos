import api from './api'

// Categories API endpoints
export const categoriesAPI = {
  // Get all categories with products count and iconId
  getAllCategoriesWithProductsCount: async () => {
    const response = await api.get('/Category/GetAllCategoriesWithProductsCount')
    return response.data
  },

  // Create new category
  createCategory: async (categoryData) => {
    const response = await api.post('/Category/AddCategory', {
      name: categoryData.name,
      iconId: categoryData.iconId
    })
    return response.data
  },

  // Update category
  updateCategory: async (id, categoryData) => {
    const response = await api.put(`/Category/UpdateCategory/${id}`, {
      name: categoryData.name,
      iconId: categoryData.iconId
    })
    return response.data
  },

  // Delete category
  deleteCategory: async (id) => {
    const response = await api.delete(`/Category/DeleteCategory/${id}`)
    return response.data
  }
}
