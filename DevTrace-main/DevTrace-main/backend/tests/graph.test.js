const { prepare, traverse, cycles, summary, risk } = require('../src/graph/analysis')
function graph(ids, edges = []) {
  const p = {
    services: [...ids].map((_id) => ({ _id })),
    dependencies: edges.map(([sourceServiceId, targetServiceId], _id) => ({
      _id,
      sourceServiceId,
      targetServiceId,
    })),
  }
  const g = prepare(p)
  return { run: (key) => traverse(g, key), cycles: cycles(g, p.dependencies), summary: summary(p) }
}
test('A depends on B, reverse impact', () => {
  const g = graph('AB', ['AB'])
  expect(g.run('A').total).toBe(0)
  expect(g.run('B')).toMatchObject({ direct: 1, percentage: 100, predecessors: { A: 'B' } })
})
test('empty and isolated graphs', () => {
  expect(graph('').summary.ranking).toEqual([])
  expect(graph('A').run('A')).toMatchObject({ total: 0, percentage: 0, risk: 'Low' })
})
test('diamond, stable ties, disconnection and direct shortcut', () => {
  const g = graph('ABCDE', ['AC', 'AB', 'CD', 'BD'])
  expect(g.run('D')).toMatchObject({
    total: 3,
    direct: 2,
    indirect: 1,
    unaffected: ['E'],
    predecessors: { A: 'B' },
    risk: 'Critical',
  })
  expect(g.summary.ranking[0]).toMatchObject({ id: 'D', total: 3 })
  expect(graph('ABD', ['AB', 'BD', 'AD']).run('D')).toMatchObject({
    total: 2,
    direct: 2,
    indirect: 0,
    predecessors: { A: 'D' },
  })
})
test('two cycles joined by a bridge exclude adjacent nodes and BFS source', () => {
  const g = graph('ABCDEFG', ['AB', 'BA', 'BC', 'CD', 'DE', 'EF', 'FD', 'GA'])
  expect(g.cycles.serviceIds.sort()).toEqual([...'ABDEF'])
  expect(g.cycles.edgeIds).toEqual(['0', '1', '4', '5', '6'])
  expect(g.cycles.components).toHaveLength(2)
  expect(g.run('D').total).toBe(6)
  expect(g.run('D').affected.map((a) => a.id)).not.toContain('D')
})
test.each([
  [0, 'Low'],
  [24.999, 'Low'],
  [25, 'Medium'],
  [49.999, 'Medium'],
  [50, 'High'],
  [74.999, 'High'],
  [75, 'Critical'],
  [100, 'Critical'],
])('risk at %s%%', (n, expected) => expect(risk(n)).toBe(expected))
