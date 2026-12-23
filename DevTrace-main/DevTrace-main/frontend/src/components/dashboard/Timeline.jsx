import { Link } from 'react-router-dom'
import { Activity, TriangleAlert } from 'lucide-react'
import { when } from '../../utils/format'
import { Badge } from '../common/UI'
export function Timeline({ items, incident = false }) {
  return items.length ? (
    <div className="timeline">
      {items.map((item) => (
        <div className="event" key={item._id}>
          <div className="eventIcon">{incident ? <TriangleAlert /> : <Activity />}</div>
          <div>
            {incident ? (
              <>
                <Link to={'/incidents/' + item._id}>{item.title}</Link>
                <p>
                  {item.serviceNameSnapshot} · {item.severity}
                </p>
              </>
            ) : (
              <>
                <b>{item.description}</b>
                <p>{item.activityType}</p>
              </>
            )}
            <small>{when(item.updatedAt || item.createdAt)}</small>
          </div>
          {incident && <Badge value={item.status} />}
        </div>
      ))}
    </div>
  ) : (
    <p className="quiet">No {incident ? 'incidents' : 'activity'} to display.</p>
  )
}
