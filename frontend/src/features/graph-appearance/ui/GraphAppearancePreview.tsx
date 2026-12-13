import { useId } from 'react'
import { GraphBackground } from '../../../shared/ui/graph-background/GraphBackground'
import type { GraphBackgroundPreferences } from '../../../shared/ui/graph-background/model'

/** 使用真实画布背景组件实时预览节点关系图的背景样式。 */
export function GraphAppearancePreview({ preferences }: { preferences: GraphBackgroundPreferences }) {
  const id = useId()
  return (
    <figure className="min-w-0 self-start">
      <figcaption className="mb-3 text-xs leading-5 text-muted">实时预览</figcaption>
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <div className="relative h-60 overflow-hidden">
          <GraphBackground preferences={preferences} />
          <svg className="relative size-full" viewBox="0 0 300 240">
            <defs><marker id={`${id}-arrow`} markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="var(--graph-blue)" /></marker></defs>
            <path d="M100 180 V134" fill="none" stroke="var(--graph-blue)" strokeWidth="1.6" strokeDasharray="5 4" markerEnd={`url(#${id}-arrow)`} />
            <path d="M100 102 V56" fill="none" stroke="var(--graph-blue)" strokeWidth="1.6" strokeDasharray="5 4" markerEnd={`url(#${id}-arrow)`} />
            <path d="M112 192 C112 164 210 174 210 134" fill="none" stroke="var(--graph-blue)" strokeWidth="1.6" strokeDasharray="5 4" markerEnd={`url(#${id}-arrow)`} />
            <g transform="translate(174 160)" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <circle r="8" fill="var(--surface)" stroke="var(--adopt)" strokeWidth="1.5" />
              <path d="M-4 0 L-1 3 L5 -4" stroke="var(--adopt)" strokeWidth="2" />
            </g>
            {[{ x: 100, y: 40, active: true, label: '乔' }, { x: 100, y: 118, active: false, label: '林' }, { x: 210, y: 118, active: false, label: '陈' }, { x: 100, y: 196, active: false, label: '周' }].map(({ x, y, active, label }) => (
              <g key={`${x}-${y}`}>
                {active && <circle cx={x} cy={y} r="22" fill="var(--signal)" opacity="0.1" />}
                <circle cx={x} cy={y} r="16" fill={active ? 'var(--signal-soft)' : 'var(--surface)'} stroke={active ? 'var(--signal)' : 'var(--graph-blue)'} strokeWidth={active ? '2' : '1.5'} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill={active ? 'var(--signal)' : 'var(--muted)'} fontSize="11" fontWeight="600">{label}</text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    </figure>
  )
}
