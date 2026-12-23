import { Link } from 'react-router-dom'
import { Pencil, Trash2 } from 'lucide-react'
import { ServiceName, Badge } from '../common/UI'
export default function ServiceTable({ services, remove }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Service</th>
            <th>Type</th>
            <th>Environment</th>
            <th>Owner</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {services.map((s) => (
            <tr key={s._id}>
              <td>
                <ServiceName service={s} />
                <small className="block mt-1">{s.technologies.join(', ')}</small>
              </td>
              <td>{s.type}</td>
              <td>{s.environment}</td>
              <td>{s.ownerLabel}</td>
              <td>
                <Badge value={s.status} />
              </td>
              <td>
                <div className="flex">
                  <Link
                    className="icon"
                    aria-label={'Edit ' + s.name}
                    to={'/services/' + s._id + '/edit'}
                  >
                    <Pencil />
                  </Link>
                  <button className="icon" aria-label={'Delete ' + s.name} onClick={() => remove(s)}>
                    <Trash2 />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
