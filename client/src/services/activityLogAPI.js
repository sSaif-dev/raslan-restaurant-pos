import api from './api'

const pad2 = (num) => String(num).padStart(2, '0')

const formatDateTimeForApi = (value) => {
  if (!value) return null

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null

  const yyyy = date.getFullYear()
  const MM = pad2(date.getMonth() + 1)
  const dd = pad2(date.getDate())
  const HH = pad2(date.getHours())
  const mm = pad2(date.getMinutes())
  const ss = pad2(date.getSeconds())

  return `${yyyy}-${MM}-${dd} ${HH}:${mm}:${ss}`
}

export const activityLogAPI = {
  getOrderActionLogs: async ({
    take,
    skip = 0,
    startDate = null,
    endDate = null,
    filterByActivityType = null,
  } = {}) => {
    if (!take || take <= 0) {
      throw new Error('Take is required and must be greater than 0')
    }

    const params = new URLSearchParams()
    params.append('Take', String(take))

    if (skip > 0) {
      params.append('Skip', String(skip))
    }

    const formattedStartDate = formatDateTimeForApi(startDate)
    if (formattedStartDate) {
      params.append('StartDate', formattedStartDate)
    }

    const formattedEndDate = formatDateTimeForApi(endDate)
    if (formattedEndDate) {
      params.append('EndDate', formattedEndDate)
    }

    if (Number(filterByActivityType) > 0) {
      params.append('FilterByActivityType', String(filterByActivityType))
    }

    const response = await api.get(`/OrderActionLog/GetOrderActionLogs?${params.toString()}`)
    return response.data
  },
}

export default activityLogAPI
