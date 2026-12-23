import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { Workspace } from '../context/Workspace'
import { ServiceForm } from './Services'

afterEach(cleanup)
const service = {
  _id: 'payments',
  name: 'Payments',
  type: 'API',
  ownerLabel: 'Billing',
  description: 'Payment gateway',
  technologies: ['Node.js'],
  status: 'Operational',
}
const project = { _id: 'store', name: 'Store', graphRevision: 4, services: [service] }
const button = (name) => screen.getByRole('button', { name })
const owner = () => screen.getByLabelText('Owner or team')
const change = (input, value) => fireEvent.change(input, { target: { value } })

function openForm(path = '/services/payments/edit') {
  const edit = vi.fn().mockResolvedValue(true)
  const editor = (data) => (
    <MemoryRouter initialEntries={[path]}>
      <Workspace.Provider value={{ project: data, edit }}>
        <Routes>
          <Route path="/services/:id/edit" element={<ServiceForm />} />
          <Route path="/services/new" element={<ServiceForm />} />
          <Route path="/services" element={<p>Catalog</p>} />
        </Routes>
      </Workspace.Provider>
    </MemoryRouter>
  )
  const view = render(editor(project))
  const refresh = (services) => view.rerender(editor({ ...project, graphRevision: 5, services }))
  return { edit, refresh }
}

it('keeps a draft across refresh and merges untouched fields before saving the reviewed revision', async () => {
  const { edit, refresh } = openForm()
  change(owner(), 'Checkout')
  change(screen.getByLabelText('Technology stack'), 'Node.js, Redis')
  refresh([{ ...service, status: 'Degraded' }])
  expect(owner().value).toBe('Checkout')
  expect(button('Save changes').disabled).toBe(true)
  fireEvent.submit(owner().form)
  expect(edit).not.toHaveBeenCalled()
  fireEvent.click(button('Update draft'))
  expect(screen.getByLabelText(/Recorded status/).value).toBe('Degraded')
  fireEvent.click(button('Save changes'))
  await screen.findByText('Catalog')
  expect(edit).toHaveBeenCalledWith(
    '/services/payments',
    'patch',
    expect.objectContaining({
      ownerLabel: 'Checkout',
      status: 'Degraded',
      technologies: ['Node.js', 'Redis'],
    }),
    expect.objectContaining({ graphRevision: 5 })
  )
})

it('lets the editor accept a saved value for one conflict and retain another edit', () => {
  const { refresh, edit } = openForm()
  change(owner(), 'My team')
  change(screen.getByLabelText('Description'), 'My description')
  refresh([{ ...service, ownerLabel: 'Operations', description: 'New description' }])
  expect(screen.getByRole('alert').textContent).toContain('Operations')
  fireEvent.click(button('Use saved Owner or team'))
  fireEvent.click(button('Keep my remaining edits'))
  expect(owner().value).toBe('Operations')
  expect(screen.getByLabelText('Description').value).toBe('My description')
  expect(button('Save changes').disabled).toBe(false)
  expect(edit).not.toHaveBeenCalled()
})

it('keeps deleted service drafts available to copy but blocks submission', () => {
  const { edit, refresh } = openForm()
  change(owner(), 'Local team')
  refresh([])
  expect(screen.getByRole('alert').textContent).toContain('deleted')
  expect(owner().value).toBe('Local team')
  expect(button('Save changes').disabled).toBe(true)
  fireEvent.submit(owner().form)
  expect(edit).not.toHaveBeenCalled()
})

it('preserves a new service draft and checks duplicate names against the new revision', () => {
  const { edit, refresh } = openForm('/services/new')
  change(screen.getByLabelText('Service name'), 'Orders')
  change(owner(), 'Sales')
  refresh([service, { _id: 'orders', name: 'Orders', normalizedName: 'orders' }])
  fireEvent.click(button('Update draft'))
  expect(owner().value).toBe('Sales')
  fireEvent.click(button('Add service'))
  expect(edit).not.toHaveBeenCalled()
})
