import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Boxes,
  Workflow,
  Repeat2,
  TriangleAlert,
  ArrowUpRight,
  Network,
  CheckCircle2,
  FolderKanban,
} from 'lucide-react'
import { useSpace } from '../context/Workspace'
import { useData } from '../hooks/useData'
import {
  Heading,
  Card,
  Range,
  State,
  NoServices,
  Badge,
  ServiceName,
  AddService,
  ErrorBox,
} from '../components/common/UI'
import { Timeline } from '../components/dashboard/Timeline'
import { Trends, Ranking, StatusChart } from '../components/charts/Charts'
import { elapsed, percent } from '../utils/format'
export default function Dashboard({ analytics = false }) {
  const { project, tick, user, refresh } = useSpace()
  const [range, set] = useState('7d')
  const resource = useData(
    '/dashboard/' +
      (analytics ? 'analytics' : 'overview') +
      '?projectId=' +
      project._id +
      '&range=' +
      range,
    tick
  )
  const byId = Object.fromEntries(project.services.map((s) => [s._id, s]))
  return (
    <>
      <Heading
        title={analytics ? 'Analytics' : 'Welcome back, ' + user.name.split(' ')[0]}
        sub={
          project.name +
          ' · ' +
          (analytics
            ? 'Current dependency reach and incident history'
            : 'Project overview and manually recorded health')
        }
      >
        <Link className="btn" to="/map">
          <Network />
          View map
        </Link>
        <AddService />
      </Heading>
      <State resource={resource}>
        {(data) => {
          if (data.graphRevision !== project.graphRevision)
            return (
              <ErrorBox
                error={new Error('The graph has changed. Reload to update this summary.')}
                retry={refresh}
              />
            )
          const metrics = [
            [Boxes, 'Services', data.services, 'services'],
            [Workflow, 'Dependencies', data.dependencies, 'map'],
            [Repeat2, 'Services in cycles', data.cycles.serviceIds.length, 'map'],
            [TriangleAlert, 'Active incidents', data.active, 'incidents'],
          ]
          return (
            <div className="sections">
              <div className="summaryLine">
                <span>
                  <FolderKanban />
                  {data.projects} {data.projects === 1 ? 'project' : 'projects'} owned
                </span>
                <span>
                  <CheckCircle2 />
                  {data.resolved} resolved incidents
                </span>
                <small>
                  Updated {new Date(data.updatedAt).toLocaleTimeString()} · Auto-refresh 45s
                </small>
              </div>
              <div className="metrics">
                {metrics.map(([Icon, title, value, path]) => (
                  <Link key={title} to={'/' + path} className="metric card">
                    <div>
                      <p>{title}</p>
                      <strong>{value}</strong>
                    </div>
                    <span>
                      <Icon />
                    </span>
                  </Link>
                ))}
              </div>
              {data.services ? (
                <>
                  <div className="chartGrid">
                    <Ranking data={data} byId={byId} />
                    <StatusChart data={data} />
                  </div>
                  <Card
                    title="Service status & impact"
                    extra={
                      <Link to="/services">
                        All services <ArrowUpRight />
                      </Link>
                    }
                  >
                    <div className="scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Service</th>
                            <th>Owner</th>
                            <th>Recorded status</th>
                            <th>Dependents</th>
                            <th>Reach</th>
                            <th>Risk</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.ranking.slice(0, analytics ? undefined : 5).map((r) => (
                            <tr key={r.id}>
                              <td>
                                <ServiceName service={byId[r.id]} />
                              </td>
                              <td>{byId[r.id]?.ownerLabel}</td>
                              <td>
                                <Badge value={byId[r.id]?.status} />
                              </td>
                              <td>{r.total}</td>
                              <td>{percent(r.percentage)}</td>
                              <td>
                                <Badge value={r.risk} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </>
              ) : (
                <NoServices />
              )}
              <div className="heading history">
                <div>
                  <h2>Project history</h2>
                  <p>Mean time to resolution · {elapsed(data.mttrMs)}</p>
                </div>
                <Range value={range} set={set} />
              </div>
              <Trends data={data} />
              <div className="two">
                <Card title="Recent incidents" extra={<Link to="/incidents">View all</Link>}>
                  <Timeline incident items={data.recentIncidents} />
                </Card>
                <Card title="Recent activity" extra={<Link to="/activity">View all</Link>}>
                  <Timeline items={data.recentActivity} />
                </Card>
              </div>
            </div>
          )
        }}
      </State>
    </>
  )
}
