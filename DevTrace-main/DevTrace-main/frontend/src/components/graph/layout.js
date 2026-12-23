// Place the acyclic groups left to right. Keep members of a cycle in the same column.
export function layout(project) {
  const group = new Map(project.services.map((s) => [s._id, s._id]))
  for (const members of project.cycles.components) for (const key of members) group.set(key, members[0])
  const groups = [...new Set(group.values())],
    degree = {},
    depth = {},
    next = {}
  for (const g of groups) {
    degree[g] = 0
    depth[g] = 0
    next[g] = []
  }
  for (const e of project.dependencies) {
    const a = group.get(e.sourceServiceId),
      b = group.get(e.targetServiceId)
    if (a !== b) {
      degree[b]++
      next[a].push(b)
    }
  }
  const queue = groups.filter((g) => degree[g] === 0)
  for (const g of queue)
    for (const n of next[g]) {
      depth[n] = Math.max(depth[n], depth[g] + 1)
      if (--degree[n] === 0) queue.push(n)
    }
  const positions = {},
    rows = {}
  const columns = Math.ceil(Math.sqrt(project.services.length))
  project.services.forEach((s, i) => {
    const x = project.dependencies.length ? depth[group.get(s._id)] : i % columns
    const row = rows[x] || 0
    rows[x] = row + 1
    positions[s._id] = { x: x * 292, y: row * 175 }
  })
  for (const key of Object.keys(positions)) {
    const pos = positions[key]
    pos.y -= (rows[pos.x / 292] - 1) * 87.5
  }
  return positions
}
export function place(project) {
  const positions = layout(project)
  const used = project.services.filter((s) => s.position).map((s) => s.position)
  for (const s of project.services) {
    if (s.position) positions[s._id] = s.position
    else {
      const pos = positions[s._id]
      while (used.some((p) => Math.abs(p.x - pos.x) < 230 && Math.abs(p.y - pos.y) < 150)) pos.y += 175
      used.push(pos)
    }
  }
  return positions
}
