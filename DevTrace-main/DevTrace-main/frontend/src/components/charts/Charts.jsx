import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts'
import { Card } from '../common/UI'
const colors = ['#64748b', '#28c584', '#f5a524', '#f45d69']
const axis = { fontSize: 11, tickLine: false, axisLine: false, stroke: 'var(--muted)' }
const tip = {
  contentStyle: {
    background: 'var(--panel)',
    border: '1px solid var(--line)',
    borderRadius: 8,
    color: 'var(--text)',
  },
  itemStyle: { color: 'var(--text)' },
  cursor: { fill: 'var(--surface)' },
}
export function StatusChart({ data }) {
  const rows = Object.entries(data.distribution).map(([name, value]) => ({ name, value }))
  return (
    <Card title="Recorded service status">
      <div className="donut">
        <div className="pie">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                isAnimationActive={false}
                data={rows}
                dataKey="value"
                innerRadius="70%"
                outerRadius="93%"
                stroke="var(--panel)"
                strokeWidth={3}
                startAngle={90}
                endAngle={-270}
              >
                {rows.map((row, i) => (
                  <Cell key={row.name} fill={colors[i]} />
                ))}
              </Pie>
              <Tooltip {...tip} />
            </PieChart>
          </ResponsiveContainer>
          <div>
            <strong>{data.services}</strong>
            <small>Services</small>
          </div>
        </div>
        <div className="key">
          {rows.map(({ name, value }, i) => (
            <div key={name}>
              <i style={{ background: colors[i] }} />
              {name}
              <b>{value}</b>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
export function Ranking({ data, byId }) {
  const rows = data.ranking.slice(0, 6).map((r) => ({ ...r, name: byId[r.id]?.name }))
  return (
    <Card title="Most depended-on services" extra={<small>Unique dependents</small>}>
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ right: 30, left: 5 }}>
            <CartesianGrid horizontal={false} stroke="var(--line)" strokeDasharray="4 4" />
            <XAxis type="number" {...axis} domain={[0, (v) => Math.max(1, v)]} allowDecimals={false} />
            <YAxis
              type="category"
              {...axis}
              dataKey="name"
              width={105}
              interval={0}
              tickFormatter={(n) => (n?.length > 15 ? n.slice(0, 14) + '…' : n)}
            />
            <Tooltip {...tip} />
            <Bar
              dataKey="total"
              name="Dependents"
              radius={[0, 5, 5, 0]}
              maxBarSize={16}
              fill="#478cff"
              isAnimationActive={false}
              label={{ position: 'right', fill: 'var(--muted)', fontSize: 12 }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
export function Trends({ data }) {
  const format = (v) =>
    new Date(v).toLocaleString(
      undefined,
      ['1h', '24h'].includes(data.range)
        ? { hour: 'numeric', minute: '2-digit' }
        : { day: 'numeric', month: 'short' }
    )
  return (
    <Card
      title="Incident trends"
      extra={
        <div className="legend">
          <span>
            <i style={{ background: '#539aff' }} />
            Opened
          </span>
          <span>
            <i style={{ background: '#28c584' }} />
            Resolved
          </span>
        </div>
      }
    >
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data.trend} margin={{ top: 10, right: 28, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
            <XAxis {...axis} dataKey="at" tickFormatter={format} minTickGap={28} />
            <YAxis {...axis} width={35} allowDecimals={false} domain={[0, (v) => Math.max(1, v)]} />
            <Tooltip {...tip} labelFormatter={(v) => new Date(v).toLocaleString()} />
            {['opened', 'resolved'].map((key, i) => (
              <Line
                type="linear"
                key={key}
                dataKey={key}
                stroke={i ? '#28c584' : '#539aff'}
                strokeWidth={2.4}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
