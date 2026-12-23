import { useEffect, useState } from 'react'
import { api } from '../services/api'
export function useData(url, tick = 0) {
  const [state, set] = useState({})
  useEffect(() => {
    if (!url) return
    const ctrl = new AbortController()
    api(url, 'get', undefined, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) set({ url, data })
      })
      .catch((error) => {
        if (!ctrl.signal.aborted) set({ url, error })
      })
    return () => ctrl.abort()
  }, [url, tick])
  return state.url === url ? state : {}
}
