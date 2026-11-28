import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import * as signalR from "@microsoft/signalr"
import { callerIdAPI } from "../services/callerIdAPI"
import { useAuth } from "./auth-context"

const CallerIdContext = createContext(null)
const PENDING_CALL_SYNC_INTERVAL_MS = 5000
const INITIAL_CONNECTION_RETRY_MS = 3000
const CALL_ID_MEMORY_TTL_MS = 15 * 60 * 1000

const normalizeIncomingCall = (payload) => ({
  callId: payload?.callId || "",
  receivedAt: payload?.receivedAt || new Date().toISOString(),
  phoneNumber: payload?.phoneNumber || "",
  calledNumber: payload?.calledNumber || null,
  isKnownCustomer: Boolean(payload?.isKnownCustomer),
  customer: payload?.customer || null,
})

const sortCallsNewestFirst = (calls) => [...calls].sort((left, right) => {
  const leftTime = new Date(left.receivedAt).getTime() || 0
  const rightTime = new Date(right.receivedAt).getTime() || 0
  return rightTime - leftTime
})

const rememberCallId = (callIds, callId) => {
  if (callId) {
    callIds.set(callId, Date.now() + CALL_ID_MEMORY_TTL_MS)
  }
}

const hasRememberedCallId = (callIds, callId) => {
  const expiresAt = callIds.get(callId)
  if (!expiresAt) return false
  if (expiresAt <= Date.now()) {
    callIds.delete(callId)
    return false
  }
  return true
}

const pruneRememberedCallIds = (callIds) => {
  const now = Date.now()
  for (const [callId, expiresAt] of callIds.entries()) {
    if (expiresAt <= now) {
      callIds.delete(callId)
    }
  }
}

export function CallerIdProvider({ children }) {
  const { user } = useAuth()
  const [incomingCalls, setIncomingCalls] = useState([])
  const [isConnected, setIsConnected] = useState(false)
  const [selectedCallForOrder, setSelectedCallForOrder] = useState(null)
  const [acceptingCallId, setAcceptingCallId] = useState("")
  const [lastConnectionError, setLastConnectionError] = useState("")
  const connectionRef = useRef(null)
  const dismissedCallIdsRef = useRef(new Map())
  const resolvedCallIdsRef = useRef(new Map())
  const callEventVersionRef = useRef(0)
  const acceptInFlightRef = useRef(false)
  const selectionPendingRef = useRef(false)

  const isCallCenter = user?.role === "callcenter"
  const token = user?.token

  const removeCallById = useCallback((callId) => {
    if (!callId) return
    setIncomingCalls((prev) => prev.filter((call) => call.callId !== callId))
  }, [])

  const dismissIncomingCall = useCallback((callId) => {
    if (!callId) return
    rememberCallId(dismissedCallIdsRef.current, callId)
    removeCallById(callId)
  }, [removeCallById])

  const acceptIncomingCall = useCallback(async (callId) => {
    if (acceptInFlightRef.current || selectionPendingRef.current) {
      const error = new Error("Finish loading the accepted call before accepting another one.")
      error.code = "CALL_ACCEPT_IN_PROGRESS"
      throw error
    }

    acceptInFlightRef.current = true
    setAcceptingCallId(callId)

    try {
      const acceptedCallSnapshot = await callerIdAPI.acceptCall(callId)
      rememberCallId(resolvedCallIdsRef.current, callId)
      removeCallById(callId)
      selectionPendingRef.current = true
      setSelectedCallForOrder(acceptedCallSnapshot || null)
      return acceptedCallSnapshot
    } finally {
      acceptInFlightRef.current = false
      setAcceptingCallId("")
    }
  }, [removeCallById])

  const clearSelectedCallForOrder = useCallback(() => {
    selectionPendingRef.current = false
    setSelectedCallForOrder(null)
  }, [])

  useEffect(() => {
    let isCancelled = false
    let startRetryTimer = null
    let pendingSyncInterval = null
    let pendingSyncInFlight = false

    if (!isCallCenter || !token) {
      const existingConnection = connectionRef.current
      connectionRef.current = null
      if (existingConnection) {
        existingConnection.stop().catch(() => {})
      }

      dismissedCallIdsRef.current.clear()
      resolvedCallIdsRef.current.clear()
      selectionPendingRef.current = false
      setIncomingCalls([])
      setSelectedCallForOrder(null)
      setIsConnected(false)
      return undefined
    }

    const isCallEligible = (call) => (
      call.callId &&
      !hasRememberedCallId(dismissedCallIdsRef.current, call.callId) &&
      !hasRememberedCallId(resolvedCallIdsRef.current, call.callId)
    )

    const syncPendingCalls = async () => {
      if (isCancelled || pendingSyncInFlight) return
      pendingSyncInFlight = true
      pruneRememberedCallIds(dismissedCallIdsRef.current)
      pruneRememberedCallIds(resolvedCallIdsRef.current)
      const eventVersionAtStart = callEventVersionRef.current

      try {
        const payloads = await callerIdAPI.getPendingCalls()
        if (isCancelled) return

        const pendingCalls = payloads
          .map(normalizeIncomingCall)
          .filter(isCallEligible)

        setIncomingCalls((currentCalls) => {
          if (eventVersionAtStart === callEventVersionRef.current) {
            return sortCallsNewestFirst(pendingCalls)
          }

          const callsById = new Map()
          for (const call of [...pendingCalls, ...currentCalls]) {
            if (isCallEligible(call) && !callsById.has(call.callId)) {
              callsById.set(call.callId, call)
            }
          }
          return sortCallsNewestFirst([...callsById.values()])
        })
      } catch {
        if (!isCancelled) {
          setLastConnectionError("Failed to synchronize pending Caller ID calls.")
        }
      } finally {
        pendingSyncInFlight = false
      }
    }

    const hubUrl = callerIdAPI.getHubUrl()
    if (!hubUrl) {
      setLastConnectionError("Caller ID hub URL is missing.")
      return undefined
    }

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => token,
      })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (retryContext) => {
          const retryNumber = Math.min(retryContext.previousRetryCount, 4)
          return Math.min(1000 * (2 ** retryNumber), 10000)
        },
      })
      .build()

    const scheduleConnectionStart = () => {
      if (isCancelled || startRetryTimer !== null) return
      startRetryTimer = window.setTimeout(() => {
        startRetryTimer = null
        startConnection()
      }, INITIAL_CONNECTION_RETRY_MS)
    }

    const startConnection = async () => {
      if (
        isCancelled ||
        connectionRef.current !== connection ||
        connection.state !== signalR.HubConnectionState.Disconnected
      ) {
        return
      }

      try {
        await connection.start()
        if (!isCancelled) {
          setIsConnected(true)
          setLastConnectionError("")
          await syncPendingCalls()
        }
      } catch {
        if (!isCancelled) {
          setIsConnected(false)
          setLastConnectionError("Failed to connect to Caller ID realtime channel.")
          scheduleConnectionStart()
        }
      }
    }

    connection.on("IncomingCallReceived", (payload) => {
      const call = normalizeIncomingCall(payload)
      if (!isCallEligible(call)) return

      callEventVersionRef.current += 1
      setIncomingCalls((prev) => {
        if (prev.some((item) => item.callId === call.callId)) {
          return prev
        }
        return sortCallsNewestFirst([call, ...prev])
      })
    })

    connection.on("IncomingCallAccepted", (payload) => {
      const callId = payload?.callId
      if (!callId) return

      callEventVersionRef.current += 1
      rememberCallId(resolvedCallIdsRef.current, callId)
      removeCallById(callId)
    })

    connection.onreconnecting(() => {
      if (!isCancelled) {
        setIsConnected(false)
      }
    })

    connection.onreconnected(() => {
      if (!isCancelled) {
        setIsConnected(true)
        setLastConnectionError("")
        syncPendingCalls()
      }
    })

    connection.onclose(() => {
      if (!isCancelled) {
        setIsConnected(false)
        scheduleConnectionStart()
      }
    })

    connectionRef.current = connection
    syncPendingCalls()
    startConnection()
    pendingSyncInterval = window.setInterval(syncPendingCalls, PENDING_CALL_SYNC_INTERVAL_MS)

    return () => {
      isCancelled = true
      if (startRetryTimer !== null) {
        window.clearTimeout(startRetryTimer)
      }
      if (pendingSyncInterval !== null) {
        window.clearInterval(pendingSyncInterval)
      }
      if (connectionRef.current === connection) {
        connectionRef.current = null
      }
      connection.stop().catch(() => {})
    }
  }, [isCallCenter, token, removeCallById])

  const value = useMemo(() => ({
    isCallCenter,
    isConnected,
    incomingCalls,
    acceptingCallId,
    acceptIncomingCall,
    dismissIncomingCall,
    selectedCallForOrder,
    clearSelectedCallForOrder,
    lastConnectionError,
  }), [
    isCallCenter,
    isConnected,
    incomingCalls,
    acceptingCallId,
    acceptIncomingCall,
    dismissIncomingCall,
    selectedCallForOrder,
    clearSelectedCallForOrder,
    lastConnectionError,
  ])

  return <CallerIdContext.Provider value={value}>{children}</CallerIdContext.Provider>
}

export const useCallerId = () => {
  const context = useContext(CallerIdContext)
  if (!context) {
    throw new Error("useCallerId must be used within CallerIdProvider")
  }
  return context
}
