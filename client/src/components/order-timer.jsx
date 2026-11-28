// "use client"

import { useState, useEffect } from "react"
import { Clock } from "lucide-react"

const getElapsedSeconds = (createdAt, finishedAt) => {
  const startTime = new Date(createdAt).getTime()
  const fallbackEndTime = Date.now()
  const endTime = finishedAt ? new Date(finishedAt).getTime() : fallbackEndTime

  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
    return 0
  }

  return Math.max(0, Math.floor((endTime - startTime) / 1000))
}

const normalizeStatus = (status) =>
  String(status || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "")

const isTerminalStatus = (status) => {
  const normalizedStatus = normalizeStatus(status)
  return normalizedStatus === "delivered" || normalizedStatus === "cancelled" || normalizedStatus === "canceled"
}

export function OrderTimer({ createdAt, finishedAt, status, live = true }) {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    const shouldRunLive = live && !finishedAt && !isTerminalStatus(status)

    const updateTimer = () => {
      setElapsed(getElapsedSeconds(createdAt, finishedAt))
    }

    updateTimer()

    let interval
    if (shouldRunLive) {
      interval = setInterval(updateTimer, 1000)
    }

    return () => {
      if (interval) clearInterval(interval)
    }
  }, [createdAt, finishedAt, live, status])

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600)
    const mins = Math.floor(seconds / 60)
    const displayMins = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60

    if (hours > 0) {
      return `${hours.toString().padStart(2, "0")}:${displayMins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
    }

    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  const getTimerColor = () => {
    const normalizedStatus = normalizeStatus(status)
    if (normalizedStatus === "delivered") return "text-success"
    if (normalizedStatus === "cancelled" || normalizedStatus === "canceled") return "text-muted-foreground"
    const mins = Math.floor(elapsed / 60)
    if (mins >= 30) return "text-danger"
    if (mins >= 15) return "text-warning"
    return "text-primary"
  }

  return (
    <div className={`flex items-center gap-1.5 ${getTimerColor()}`}>
      <Clock className="w-4 h-4" />
      <span className="font-mono font-semibold text-sm">{formatTime(elapsed)}</span>
    </div>
  )
}







