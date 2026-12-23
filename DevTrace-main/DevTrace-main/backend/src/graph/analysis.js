// This module only needs string IDs. Build and sort adjacency lists once per snapshot.
function prepare({ services, dependencies }) {
  const ids = services.map((s) => String(s._id)).sort()
  const adjacency = () => new Map(ids.map((key) => [key, []]))
  const forward = adjacency(),
    reverse = adjacency()
  for (const e of dependencies) {
    const from = String(e.sourceServiceId),
      to = String(e.targetServiceId)
    forward.get(from).push(to)
    reverse.get(to).push(from)
  }
  for (const key of ids) {
    forward.get(key).sort()
    reverse.get(key).sort()
  }
  return { ids, forward, reverse }
}
function risk(percent) {
  return percent >= 75 ? 'Critical' : percent >= 50 ? 'High' : percent >= 25 ? 'Medium' : 'Low'
}
// Each vertex enters the queue at most once. Keep paths compact with one predecessor.
function traverse(graph, source) {
  const queue = [source],
    distance = new Map([[source, 0]]),
    predecessors = {}
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]
    for (const neighbor of graph.reverse.get(current)) {
      if (distance.has(neighbor)) continue
      distance.set(neighbor, distance.get(current) + 1)
      predecessors[neighbor] = current
      queue.push(neighbor)
    }
  }
  const affected = queue.slice(1).map((id) => ({ id, distance: distance.get(id) }))
  const direct = graph.reverse.get(source).length
  const percentage = graph.ids.length > 1 ? (affected.length / (graph.ids.length - 1)) * 100 : 0
  return {
    source,
    affected,
    predecessors,
    unaffected: graph.ids.filter((id) => !distance.has(id)),
    direct,
    indirect: affected.length - direct,
    total: affected.length,
    percentage,
    risk: risk(percentage),
  }
}
// Tarjan DFS. Only edges internal to the same nontrivial component are cyclic.
function cycles(graph, dependencies) {
  const order = new Map(),
    low = new Map(),
    active = new Set(),
    stack = [],
    components = []
  function visit(node) {
    order.set(node, order.size)
    low.set(node, order.get(node))
    stack.push(node)
    active.add(node)
    for (const next of graph.forward.get(node)) {
      if (!order.has(next)) {
        visit(next)
        low.set(node, Math.min(low.get(node), low.get(next)))
      } else if (active.has(next)) low.set(node, Math.min(low.get(node), order.get(next)))
    }
    if (low.get(node) !== order.get(node)) return
    const group = []
    let member
    do {
      member = stack.pop()
      active.delete(member)
      group.push(member)
    } while (member !== node)
    if (group.length > 1) components.push(group)
  }
  for (const id of graph.ids) if (!order.has(id)) visit(id)
  const membership = new Map()
  components.forEach((group, i) => group.forEach((id) => membership.set(id, i)))
  const edgeIds = dependencies
    .filter((e) => {
      const source = String(e.sourceServiceId)
      return (
        membership.has(source) && membership.get(source) === membership.get(String(e.targetServiceId))
      )
    })
    .map((e) => String(e._id))
  return { components, edgeIds, serviceIds: [...membership.keys()] }
}
function analyze(project, serviceId) {
  const graph = prepare(project)
  return {
    ...traverse(graph, serviceId),
    dependencies: graph.forward.get(serviceId),
    dependents: graph.reverse.get(serviceId),
    cycles: cycles(graph, project.dependencies),
    graphRevision: project.graphRevision,
  }
}
function summary(project) {
  const graph = prepare(project)
  const ranking = graph.ids
    .map((id) => {
      const { total, direct, indirect, percentage, risk } = traverse(graph, id)
      return { id, total, direct, indirect, percentage, risk }
    })
    .sort((a, b) => b.total - a.total)
  return { ranking, cycles: cycles(graph, project.dependencies) }
}
module.exports = { prepare, risk, traverse, cycles, analyze, summary }
