import api from './api'

export const staffSettlementsAPI = {
  getUnsettledGroups: async () => {
    const response = await api.get('/StaffSettlements/UnsettledGroups')
    return response.data
  },

  settle: async ({
    shiftId,
    userId,
    orderTypeId,
    expectedOrderCount,
    expectedTotalAmount,
    printReceipt = true
  }) => {
    const response = await api.post('/StaffSettlements/Settle', {
      shiftId,
      userId,
      orderTypeId,
      expectedOrderCount,
      expectedTotalAmount,
      printReceipt
    })
    return response.data
  }
}

export default staffSettlementsAPI
