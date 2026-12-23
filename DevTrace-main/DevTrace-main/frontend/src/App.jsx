import { lazy, Suspense, useState, useEffect, useCallback } from 'react'
import { Routes, Route, Navigate, useNavigate, Link } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { api, action } from './services/api'
import { Workspace } from './context/Workspace'
import { useData } from './hooks/useData'
import { Loading, Empty, ErrorBox } from './components/common/UI'
import Layout from './layouts/Layout'
import Auth from './pages/Auth'
import Projects from './pages/Projects'
import { Services, ServiceForm, ServiceDetails } from './pages/Services'
import { Incidents, IncidentDetails } from './pages/Incidents'
import { Activity, Settings } from './pages/Account'
const Dashboard = lazy(() => import('./pages/Dashboard'))
const MapPage = lazy(() => import('./pages/MapPage'))

function Home({ user, setUser }) {
  const [tick, bump] = useState(0),
    [chosen, choose] = useState(
      () => sessionStorage.getItem('project:' + user._id) || user.preferences.defaultProject
    ),
    [conflict, setConflict] = useState(false)
  const [removed, setRemoved] = useState(null)
  const refresh = useCallback(() => {
    setConflict(false)
    bump((n) => n + 1)
  }, [])
  const navigate = useNavigate()
  const list = useData('/projects', tick)
  const projects = (list.data || []).filter((p) => p._id !== removed)
  const projectId = projects.find((p) => p._id === chosen)?._id || projects[0]?._id
  const graph = useData(projectId ? '/projects/' + projectId + '/graph' : null, tick)
  const notices = useData(projectId ? '/notifications?projectId=' + projectId + '&limit=8' : null, tick)
  const project = graph.data
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) bump((n) => n + 1)
    }, 45000)
    return () => clearInterval(id)
  }, [])
  function switchTo(id) {
    sessionStorage.setItem('project:' + user._id, id)
    choose(id)
    refresh()
    navigate('/')
  }
  async function settings(changes) {
    return action(async () => setUser(await api('/settings', 'patch', changes)), 'Preferences saved')
  }
  async function logout() {
    await action(async () => {
      await api('/auth/logout', 'post')
      sessionStorage.removeItem('project:' + user._id)
      setUser(null)
      navigate('/login')
    })
  }
  async function edit(path, method, data = {}, target = project) {
    return action(async () => {
      try {
        const response = await api('/projects/' + target._id + path, method, {
          ...data,
          graphRevision: target.graphRevision,
        })
        if (path === '' && method === 'delete') {
          // Exclude the deleted ID while the refreshed list is still in flight.
          setRemoved(target._id)
          if (target._id === projectId) {
            sessionStorage.removeItem('project:' + user._id)
            choose(null)
          }
        }
        refresh()
        return response
      } catch (e) {
        if (e.status === 409) setConflict(true)
        throw e
      }
    })
  }
  const value = {
    user,
    settings,
    logout,
    tick,
    refresh,
    projects,
    project,
    projectId,
    switchTo,
    edit,
    notices,
  }
  const failed = list.error || graph.error
  const pending = !list.data || (projectId && !project)
  const pages = [
    ['/', <Dashboard />],
    ['/projects', <Projects />],
    ['/services', <Services />],
    ['/services/new', <ServiceForm />],
    ['/services/:id/edit', <ServiceForm />],
    ['/services/:id', <ServiceDetails />],
    ['/map', <MapPage mode="map" />],
    ['/impact', <MapPage mode="impact" />],
    ['/simulation', <MapPage mode="simulation" />],
    ['/analytics', <Dashboard analytics />],
    ['/incidents', <Incidents />],
    ['/incidents/:id', <IncidentDetails />],
    ['/activity', <Activity />],
    ['/settings', <Settings />],
  ]
  return (
    <Workspace.Provider value={value}>
      <Layout>
        {conflict && (
          <ErrorBox
            error={new Error('Change not saved. Reload the latest project before retrying.')}
            retry={refresh}
          />
        )}
        {failed ? (
          <ErrorBox error={failed} retry={refresh} />
        ) : pending ? (
          <Loading />
        ) : (
          <Suspense fallback={<Loading />}>
            <Routes key={projectId || 'empty'}>
              {pages.map(([path, element]) => (
                <Route
                  path={path}
                  key={path}
                  element={!project && path !== '/settings' ? <Projects /> : element}
                />
              ))}
              <Route path="/login" element={<Navigate replace to="/" />} />
              <Route path="/register" element={<Navigate replace to="/" />} />
              <Route
                path="*"
                element={
                  <Empty
                    title="Page not found"
                    detail="This page is unavailable."
                    action={<Link to="/">Go to overview</Link>}
                  />
                }
              />
            </Routes>
          </Suspense>
        )}
      </Layout>
    </Workspace.Provider>
  )
}
export default function App() {
  const [user, setUser] = useState(),
    [error, fail] = useState()
  useEffect(() => {
    const signOut = () => setUser(null)
    window.addEventListener('signed-out', signOut)
    api('/auth/me')
      .then(setUser)
      .catch((e) => {
        if (e.status !== 401) fail(e)
      })
    return () => window.removeEventListener('signed-out', signOut)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = user?.preferences.theme || 'dark'
  }, [user])
  return (
    <>
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: { background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--line)' },
        }}
      />
      {error ? (
        <ErrorBox error={error} retry={() => location.reload()} />
      ) : user === undefined ? (
        <Loading />
      ) : user ? (
        <Home user={user} setUser={setUser} />
      ) : (
        <Routes>
          <Route path="/login" element={<Auth key="login" onLogin={setUser} />} />
          <Route path="/register" element={<Auth key="register" register onLogin={setUser} />} />
          <Route path="*" element={<Navigate replace to="/login" />} />
        </Routes>
      )}
    </>
  )
}
