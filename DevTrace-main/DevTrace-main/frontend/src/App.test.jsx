import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Workspace } from './context/Workspace'
import { ServiceName, Password } from './components/common/UI'
import { Results } from './components/graph/Results'
import { pathFor, validRepo } from './utils/format'
import { layout } from './components/graph/layout'
import Duration from './components/incidents/Duration'
import MapPage from './pages/MapPage'
import { api } from './services/api'
vi.mock('./services/api', () => ({ api: vi.fn() }))
vi.mock('./components/graph/Graph', () => ({
  default: () => null,
  rolesFor: () => ({}),
  Role: () => null,
}))
const services = ['Front', 'Orders', 'Payments'].map((_id, i) => ({
  _id,
  name: _id,
  type: 'API',
  ownerLabel: 'Team ' + i,
  status: 'Operational',
}))
const result = {
  source: 'Payments',
  graphRevision: 1,
  affected: [
    { id: 'Orders', distance: 1 },
    { id: 'Front', distance: 2 },
  ],
  direct: 1,
  indirect: 1,
  total: 2,
  percentage: 100,
  risk: 'Critical',
  predecessors: { Front: 'Orders', Orders: 'Payments' },
  unaffected: [],
}
const project = {
  _id: 'core',
  graphRevision: 1,
  services,
  cycles: { components: [], serviceIds: [] },
  dependencies: [],
}
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
})
it('labels render as text, repository URLs reject embedded credentials', () => {
  const name = '<img src=x onerror="throw Error()">'
  const { container } = render(<ServiceName service={{ ...services[0], name }} link={false} />)
  expect(screen.getByText(name)).toBeTruthy()
  expect(container.querySelector('img')).toBeNull()
  expect(validRepo('https://user:pass@example.org')).toBe(false)
  expect(validRepo('https://example.org/org/repo')).toBe(true)
})
it('password visibility is switchable', () => {
  render(<Password />)
  fireEvent.click(screen.getByLabelText('Show password'))
  expect(screen.getByPlaceholderText('Choose a password').type).toBe('text')
})
it('elapsed time advances only while active', () => {
  vi.useFakeTimers()
  const item = { startedAt: new Date().toISOString(), isActive: true }
  const view = render(<Duration item={item} />)
  act(() => vi.advanceTimersByTime(3000))
  expect(screen.getByText('3s')).toBeTruthy()
  view.rerender(<Duration item={{ isActive: false, durationMs: 3000 }} />)
  act(() => vi.advanceTimersByTime(5000))
  expect(screen.getByText('3s')).toBeTruthy()
})
it('shortest path follows original arrows on demand', () => {
  expect(pathFor(result, 'Front')).toEqual(['Front', 'Orders', 'Payments'])
  render(<Results data={result} services={services} />)
  fireEvent.click(screen.getByText(/Front · Team/))
  expect(screen.getByText('Payments')).toBeTruthy()
})
it('isolated nodes get unique layout positions', () => {
  expect(new Set(Object.values(layout(project)).map((pos) => JSON.stringify(pos))).size).toBe(3)
})
function page(p = project) {
  return (
    <MemoryRouter initialEntries={['/simulation?service=Payments']}>
      <Workspace.Provider value={{ project: p }}>
        <MapPage mode="simulation" />
      </Workspace.Provider>
    </MemoryRouter>
  )
}
describe('simulation isolation', () => {
  it('reset is local and revision changes discard results', async () => {
    api.mockResolvedValue(result)
    const view = render(page())
    fireEvent.click(screen.getByText('Run simulation'))
    fireEvent.click(await screen.findByText('Reset simulation'))
    expect(api).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Potential impact')).toBeNull()
    fireEvent.click(screen.getByText('Run simulation'))
    await screen.findByText('Potential impact')
    view.rerender(page({ ...project, graphRevision: 2 }))
    expect(screen.queryByText('Potential impact')).toBeNull()
  })
  it('switching project clears old selection and highlights', async () => {
    api.mockResolvedValue(result)
    const view = render(page())
    fireEvent.click(screen.getByText('Run simulation'))
    await screen.findByText('Potential impact')
    view.rerender(page({ ...project, _id: 'another', services: services.slice(0, 2) }))
    expect(screen.getByLabelText('Select service').value).toBe('')
    expect(screen.queryByText('Potential impact')).toBeNull()
  })
  it('late response for a previous service is ignored', async () => {
    let respond
    api.mockReturnValueOnce(new Promise((resolve) => (respond = resolve)))
    render(page())
    fireEvent.click(screen.getByText('Run simulation'))
    fireEvent.change(screen.getByLabelText('Select service'), { target: { value: 'Front' } })
    await act(async () => respond(result))
    expect(screen.queryByText('Potential impact')).toBeNull()
  })
})
