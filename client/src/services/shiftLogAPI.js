import api from './api'

export const shiftLogAPI = {
  getShiftLogPaginated: async ({
    skip = 0,
    take = 12,
    shiftNumber = null,
    shiftDate = null,
    sortBy = null,
  } = {}) => {
    const response = await api.get('/Shift/GetShiftLogPaginated', {
      params: {
        skip,
        take,
        ...(shiftNumber ? { shiftNumber } : {}),
        ...(shiftDate ? { shiftDate } : {}),
        ...(sortBy ? { sortBy } : {}),
      },
    })

    return response.data
  },

  getShiftLogDetails: async ({ shiftId, includeOrderItems = false }) => {
    const response = await api.get('/Shift/GetShiftLogDetails', {
      params: {
        shiftId,
        includeOrderItems,
      },
    })

    return response.data
  },

  deleteClosedShift: async (shiftId) => {
    const response = await api.delete(`/Shift/DeleteClosedShift/${shiftId}`)
    return response.data
  },

  deleteAllClosedShifts: async () => {
    const response = await api.delete('/Shift/DeleteAllClosedShifts')
    return response.data
  },
}

export default shiftLogAPI
