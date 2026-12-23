import { Globe2, Braces, Cpu, Database, Layers3, Box } from 'lucide-react'
export const types = {
  Frontend: Globe2,
  API: Braces,
  Worker: Cpu,
  Database,
  Queue: Layers3,
  Other: Box,
}
export const environments = ['Production', 'Staging', 'Development']
export const statuses = ['Unknown', 'Operational', 'Degraded', 'Down']
export const severities = ['Warning', 'High', 'Critical']
export const phases = ['Open', 'Acknowledged', 'Resolved']
export const when = (v) =>
  new Date(v).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
export function elapsed(ms) {
  if (ms == null) return 'N/A'
  const s = Math.floor(ms / 1000)
  return (
    (s >= 3600 ? Math.floor(s / 3600) + 'h ' : '') +
    (s >= 60 ? (Math.floor(s / 60) % 60) + 'm ' : '') +
    (s % 60) +
    's'
  )
}
export const percent = (n) => Number(n.toFixed(2)) + '%'
export function pathFor(result, key) {
  const path = [key]
  while (result.predecessors[key]) {
    key = result.predecessors[key]
    path.push(key)
  }
  return path
}
export function validRepo(value) {
  if (!value) return true
  try {
    const u = new URL(value)
    return (
      /^https:\/\/[^/?#]+/i.test(value) &&
      !/[\\\s]/.test(value) &&
      !value.split(/[/?#]/)[2].includes('@') &&
      !u.username &&
      !u.password
    )
  } catch {
    return false
  }
}
