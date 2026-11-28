import { useMemo, useState } from "react"
import { Phone, PhoneCall, UserRound, X } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { toast } from "react-hot-toast"
import { useCallerId } from "../contexts/caller-id-context"

const formatCallTime = (value) => {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
  })
}

export default function CallerIdPopups() {
  const navigate = useNavigate()
  const {
    isCallCenter,
    isConnected,
    incomingCalls,
    acceptingCallId,
    acceptIncomingCall,
    dismissIncomingCall,
  } = useCallerId()
  const [loadingByCallId, setLoadingByCallId] = useState({})

  const callsToRender = useMemo(() => incomingCalls.slice(0, 5), [incomingCalls])
  const extraCallsCount = Math.max(incomingCalls.length - callsToRender.length, 0)

  if (!isCallCenter || callsToRender.length === 0) {
    return null
  }

  const setCallLoading = (callId, value) => {
    setLoadingByCallId((prev) => ({ ...prev, [callId]: value }))
  }

  const handleAccept = async (call) => {
    try {
      setCallLoading(call.callId, true)
      const acceptedSnapshot = await acceptIncomingCall(call.callId)
      navigate("/dashboard/new-order")

      if (acceptedSnapshot?.isKnownCustomer) {
        toast.success("تم قبول المكالمة وتم اختيار العميل في صفحة الطلب")
      } else {
        toast.success("تم قبول المكالمة. أضف العميل الجديد لإكمال الطلب")
      }
    } catch (error) {
      if (error?.code === "CALL_ACCEPT_IN_PROGRESS") {
        toast("انتظر لحظة حتى يتم تحميل المكالمة المقبولة")
        return
      }

      const status = error?.response?.status
      if (status === 404) {
        dismissIncomingCall(call.callId)
        toast("هذه المكالمة تم التعامل معها بالفعل")
        return
      }

      console.error("Accept call failed:", error)
      toast.error("فشل قبول المكالمة")
    } finally {
      setCallLoading(call.callId, false)
    }
  }

  return (
    <div className="fixed top-6 right-6 z-[70] w-[360px] max-w-[94vw] space-y-3 pointer-events-none sm:top-8 sm:right-8">
      <div className="pointer-events-auto rounded-2xl border border-border/60 bg-card/95 p-3 shadow-lg shadow-black/5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/50"></span>
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
            </span>
            <p className="text-sm font-semibold text-foreground">مكالمات واردة</p>
          </div>
          <span className="badge badge-info text-[10px]">
            {incomingCalls.length} نشطة
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          اضغط قبول لفتح الطلب فورًا وربط البيانات بالعميل.
        </p>
      </div>

      {!isConnected && (
        <div className="pointer-events-auto rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs text-amber-800 shadow-sm">
          قناة المكالمات غير متصلة حالياً، يتم إعادة المحاولة تلقائياً.
        </div>
      )}

      {callsToRender.map((call) => {
        const isLoading = acceptingCallId === call.callId || Boolean(loadingByCallId[call.callId])
        return (
          <div
            key={call.callId}
            className="pointer-events-auto relative overflow-hidden rounded-2xl border border-border/70 bg-card/95 p-4 shadow-xl shadow-black/5 backdrop-blur"
          >
            <div className="absolute inset-y-0 right-0 w-1.5 bg-primary/60" />
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Phone size={18} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">مكالمة واردة</p>
                  <p className="text-xs text-muted-foreground">
                    {formatCallTime(call.receivedAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissIncomingCall(call.callId)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="إغلاق"
              >
                <X size={14} />
              </button>
            </div>

            <div className="space-y-2 rounded-xl bg-muted/35 p-3 text-sm">
              <p className="flex items-center gap-2 text-foreground">
                <Phone size={14} />
                <span dir="ltr">{call.phoneNumber}</span>
              </p>
              {call.calledNumber && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <PhoneCall size={14} />
                  <span dir="ltr">{call.calledNumber}</span>
                </p>
              )}
              {call.isKnownCustomer ? (
                <p className="flex items-center gap-2 text-emerald-700">
                  <UserRound size={14} />
                  <span>
                    {call.customer?.customerName} • {call.customer?.ordersCount ?? 0} طلب
                  </span>
                </p>
              ) : (
                <p className="text-amber-700">رقم غير مسجل</p>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>وقت الاستلام</span>
              <span>{formatCallTime(call.receivedAt)}</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleAccept.bind(null, call)}
                disabled={Boolean(acceptingCallId)}
                className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/15 transition hover:opacity-95 disabled:opacity-60"
              >
                {isLoading ? "جارٍ القبول..." : "قبول"}
              </button>
              <button
                type="button"
                onClick={() => dismissIncomingCall(call.callId)}
                className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground transition hover:bg-muted/60"
              >
                تجاهل
              </button>
            </div>
          </div>
        )
      })}

      {extraCallsCount > 0 && (
        <div className="pointer-events-auto rounded-xl border border-border/70 bg-card/90 px-3 py-2 text-xs text-muted-foreground shadow-sm">
          يوجد {extraCallsCount} مكالمات أخرى قيد الانتظار.
        </div>
      )}
    </div>
  )
}
