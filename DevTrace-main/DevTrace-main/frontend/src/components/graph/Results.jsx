import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Badge, Card } from '../common/UI'
import { percent, pathFor } from '../../utils/format'
export function Results({ data, services, focus }) {
  const byId = Object.fromEntries(services.map((s) => [s._id, s]))
  const [selected, choose] = useState()
  return (
    <Card title="Potential impact" extra={<Badge value={data.risk} />}>
      <div className="padded stack">
        <div className="scores">
          {[
            [data.direct, 'Direct'],
            [data.indirect, 'Indirect'],
            [data.unaffected.length, 'Unaffected'],
            [percent(data.percentage), 'Reach'],
          ].map(([n, label]) => (
            <div key={label}>
              <strong>{n}</strong>
              <p>{label}</p>
            </div>
          ))}
        </div>
        <p>
          {data.total} of {services.length - 1} other services have a path to {byId[data.source]?.name}.
          Risk measures potential reach, not outage probability.
        </p>
        <small>
          Low under 25% · Medium 25% to under 50% · High 50% to under 75% · Critical 75% and above.
        </small>
        {data.affected.length > 0 && (
          <div>
            <h2>Shortest dependency paths</h2>
            <p>Expand a dependent to trace its path to the selected service.</p>
            {data.affected.map(({ id, distance }) => (
              <div key={id} className="pathRow">
                <button
                  aria-expanded={id === selected}
                  className="plain"
                  onClick={() => {
                    const next = id === selected ? undefined : id
                    choose(next)
                    focus?.(next)
                  }}
                >
                  <span>
                    {byId[id]?.name} · {byId[id]?.ownerLabel}
                  </span>
                  <small>
                    {distance === 1 ? 'Direct' : 'Indirect'} · {distance}{' '}
                    {distance === 1 ? 'hop' : 'hops'}
                  </small>
                </button>
                {selected === id && (
                  <div className="flex gap-2 items-center flex-wrap">
                    {pathFor(data, id).map((key, i) => (
                      <span className="inline-flex items-center gap-2" key={key}>
                        {i > 0 && <ArrowRight />}
                        {byId[key]?.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div>
          <h2>Unaffected services</h2>
          <p>No dependency path was found in the saved graph.</p>
          <div className="tags">
            {data.unaffected.map((key) => (
              <span key={key}>{byId[key]?.name}</span>
            ))}
            {!data.unaffected.length && 'None'}
          </div>
        </div>
      </div>
    </Card>
  )
}
