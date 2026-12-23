import { useEffect, useState } from 'react'
import { elapsed } from '../../utils/format'
export default function Duration({ item }) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    if (!item.isActive) return
    const timer = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [item.isActive])
  return (
    <span>
      {elapsed(item.isActive ? Math.max(0, now - new Date(item.startedAt)) : item.durationMs)}
    </span>
  )
}
