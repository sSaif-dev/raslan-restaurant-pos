import api from "./api"

const buildHubUrlFromApiBase = () => {
  const apiBase = (api.defaults.baseURL || "").replace(/\/+$/, "")
  if (!apiBase) {
    return ""
  }

  const withoutApiSuffix = apiBase.replace(/\/api$/i, "")
  return `${withoutApiSuffix}/hubs/callcenter`
}

export const callerIdAPI = {
  getHubUrl: () => buildHubUrlFromApiBase(),

  acceptCall: async (callId) => {
    const response = await api.post("/CallerId/AcceptCall", { callId })
    return response.data
  },

  getPendingCalls: async () => {
    const response = await api.get("/CallerId/PendingCalls")
    return Array.isArray(response.data) ? response.data : []
  },
}

export default callerIdAPI
