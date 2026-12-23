import { useEffect, useMemo } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  BaseEdge,
  getBezierPath,
} from '@xyflow/react'
import {
  TriangleAlert,
  ArrowDownRight,
  CornerDownRight,
  CircleMinus,
  Target,
  Repeat2,
} from 'lucide-react'
import { ServiceName } from '../common/UI'
import { place } from './layout'
import { pathFor } from '../../utils/format'
const labels = {
  failed: ['Simulated failure', TriangleAlert],
  source: ['Selected', Target],
  direct: ['Direct impact', ArrowDownRight],
  indirect: ['Indirect impact', CornerDownRight],
  unaffected: ['Unaffected', CircleMinus],
  dependency: ['Dependency', ArrowDownRight],
  dependent: ['Dependent', CornerDownRight],
  both: ['Both directions', Repeat2],
}
export function Role({ role }) {
  if (!role) return null
  const [label, Icon] = labels[role]
  return (
    <span className={'role ' + role}>
      <Icon />
      {label}
    </span>
  )
}
function ServiceNode({ data: { service, role, cycle, inPath, editable } }) {
  return (
    <div className={'node ' + (role || '') + (cycle ? ' cycle' : '') + (inPath ? ' inPath' : '')}>
      <Handle type="target" position={Position.Left} isConnectable={editable} />
      <ServiceName service={service} link={false} />
      <div className="nodeMeta">
        <i className={service.status} />
        Recorded · {service.status}
        {cycle && (
          <span title="Circular dependency">
            <Repeat2 /> Cycle
          </span>
        )}
      </div>
      <Role role={role} />
      <Handle type="source" position={Position.Right} isConnectable={editable} />
    </div>
  )
}
function DirectedEdge(props) {
  const { sourceX: x, sourceY: y, targetX: u, targetY: v } = props
  const path =
    x >= u && Math.abs(v - y) < 115
      ? 'M ' +
        x +
        ' ' +
        y +
        ' C ' +
        (x + 100) +
        ' ' +
        (y + 175) +
        ' ' +
        (u - 100) +
        ' ' +
        (v + 175) +
        ' ' +
        u +
        ' ' +
        v
      : getBezierPath(props)[0]
  return <BaseEdge path={path} markerEnd={props.markerEnd} style={props.style} interactionWidth={20} />
}
const nodeTypes = { service: ServiceNode },
  edgeTypes = { directed: DirectedEdge }
export function rolesFor(project, key, result, simulation) {
  const roles = {}
  if (!key) return roles
  if (result) {
    result.affected.forEach((a) => (roles[a.id] = a.distance === 1 ? 'direct' : 'indirect'))
    result.unaffected.forEach((id) => (roles[id] = 'unaffected'))
  } else {
    for (const { sourceServiceId: a, targetServiceId: b } of project.dependencies) {
      if (a === key) roles[b] = roles[b] ? 'both' : 'dependency'
      if (b === key) roles[a] = roles[a] ? 'both' : 'dependent'
    }
  }
  roles[key] = simulation && result ? 'failed' : 'source'
  return roles
}
export default function Graph({
  project,
  selected,
  select,
  roles,
  editable,
  link,
  unlink,
  move,
  result,
  focus,
}) {
  const coords = useMemo(() => place(project), [project])
  const path = result && focus ? pathFor(result, focus) : []
  const makeNodes = () =>
    project.services.map((s) => ({
      id: s._id,
      type: 'service',
      position: coords[s._id],
      ariaLabel: s.name + ' · ' + s.status,
      data: {
        service: s,
        editable,
        role: roles[s._id],
        cycle: project.cycles.serviceIds.includes(s._id),
        inPath: path.includes(s._id),
      },
    }))
  const [nodes, setNodes, changes] = useNodesState(makeNodes())
  useEffect(() => {
    setNodes(makeNodes())
  }, [project, selected, result, focus, editable])
  const edges = project.dependencies.map((e) => {
    const source = e.sourceServiceId,
      target = e.targetServiceId,
      cycle = project.cycles.edgeIds.includes(e._id)
    const highlighted = focus
      ? path.includes(source) && path[path.indexOf(source) + 1] === target
      : result
        ? result.predecessors[source] === target
        : [source, target].includes(selected)
    const color = cycle ? '#f59e0b' : highlighted ? '#569cff' : '#7185a4'
    return {
      id: e._id,
      source,
      target,
      type: 'directed',
      markerEnd: { type: MarkerType.ArrowClosed, width: 19, height: 19, color },
      style: {
        stroke: color,
        strokeWidth: highlighted ? 3 : 1.8,
        strokeDasharray: cycle ? '6 4' : undefined,
        opacity: focus && !highlighted ? 0.4 : 1,
      },
    }
  })
  return (
    <div className="canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={changes}
        nodesDraggable={editable}
        nodesConnectable={editable}
        onNodeClick={(_, node) => select(node.id)}
        onNodeDragStop={(_, node, moved) =>
          move(
            (moved.length ? moved : [node]).map((n) => ({
              serviceId: n.id,
              x: n.position.x,
              y: n.position.y,
            }))
          )
        }
        onConnect={(c) => link(c.source, c.target)}
        onEdgeClick={editable ? (_, edge) => unlink(edge.id) : undefined}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.09, maxZoom: 1.1 }}
        minZoom={0.005}
      >
        <Background gap={22} size={1.3} color="var(--dots)" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}
