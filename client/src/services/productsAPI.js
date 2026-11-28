import api from './api'

// Products API endpoints
export const productsAPI = {
  // Get all products with categories
  getAllProductsWithCategory: async () => {
    const response = await api.get('/Products/allProductsWithCategory')
    return response.data
  },

  // Create new product
  createProduct: async (productData) => {
    const response = await api.post('/Products/addProduct', productData)
    return response.data
  },

  // Update product
  updateProduct: async (id, productData) => {
    const response = await api.put(`/Products/updateProduct/${id}`, productData)
    return response.data
  }
}
