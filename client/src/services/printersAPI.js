import api from "./api"

export const printersAPI = {
  getAllPrinters: async () => {
    const response = await api.get("/Printers/GetAllPrinters")
    return response.data
  },

  addPrinter: async (printerData) => {
    const response = await api.post("/Printers/AddPrinter", printerData)
    return response.data
  },

  updatePrinter: async (id, printerData) => {
    const response = await api.put(`/Printers/UpdatePrinter/${id}`, printerData)
    return response.data
  },

  setPrinterStatus: async (id, isActive) => {
    const response = await api.put(`/Printers/SetPrinterStatus/${id}`, { isActive })
    return response.data
  },

  assignUsersToPrinter: async (printerId, userIds) => {
    const response = await api.put("/Printers/AssignUsersToPrinter", { printerId, userIds })
    return response.data
  },

  unassignUserPrinter: async (userId) => {
    const response = await api.put(`/Printers/UnassignUserPrinter/${userId}`)
    return response.data
  },

  getAllUsers: async () => {
    const response = await api.get("/Auth/users")
    return response.data
  },
}

export default printersAPI
