import type { ReactNode } from 'react'
import { formatNumber, getSourceForObservation, isProvisional, isStale } from '../lib/data'
import type { Indicator, Observation } from '../types'

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#0b2238" />
      <g fill="none" stroke="#d4a45a" strokeWidth="2.4" strokeLinejoin="round">
        <path d="M32 9 L39 25 L55 32 L39 39 L32 55 L25 39 L9 32 L25 25 Z" />
        <path d="M32 20 L36 28 L44 32 L36 36 L32 44 L28 36 L20 32 L28 28 Z" />
      </g>
      <circle cx="32" cy="32" r="2.5" fill="#e8b96c" />
    </svg>
  )
}

export function StatusBadges({ obs, indicator }: { obs: Observation; indicator?: Indicator }) {
  return (
    <>
      {isStale(obs, indicator) && <span className="badge badge-stale">Donnée ancienne ({obs.year})</span>}
      {isProvisional(obs, indicator) && <span className="badge badge-provisional">Semi-définitive (*)</span>}
      {indicator?.derived && <span className="badge badge-derived">Indicateur calculé</span>}
    </>
  )
}

export function ScopeBadge({ scope }: { scope: 'regional' | 'national' }) {
  return scope === 'regional'
    ? <span className="badge badge-regional">Régional</span>
    : <span className="badge badge-national">National</span>
}

export type SourceRef = Pick<Observation, 'sourceId'> & {
  sourceUrl?: string
  sourceDetail?: string
  year?: number
}

export function SourceLink({ obs, compact = false }: { obs: SourceRef; compact?: boolean }) {
  const src = getSourceForObservation(obs as Observation)
  const url = obs.sourceUrl ?? src?.url ?? '#'
  const title = src?.organization ?? 'Source officielle'
  const detail = obs.sourceDetail ?? src?.reference ?? ''
  return (
    <div className="source-line">
      {compact ? 'Source : ' : 'Source exacte : '}
      <a href={url} target="_blank" rel="noopener noreferrer" title={`Ouvrir la source : ${title}`}>
        {title}
      </a>
      {!compact && detail ? ` — ${detail}` : ''}
      {!compact && obs.year != null && <span className="num"> · {obs.year}</span>}
    </div>
  )
}

export function ValueOrMissing({
  obs,
  indicator,
  decimals,
}: {
  obs?: Observation | null
  indicator?: Indicator
  decimals?: number
}) {
  if (!obs) {
    return (
      <div>
        <span className="missing-value">Donnée non disponible</span>
        <p className="source-line">Aucune valeur régionale publiée par la source officielle pour cette combinaison.</p>
      </div>
    )
  }
  const d = decimals ?? indicator?.decimalsRecommended ?? 1
  return (
    <div>
      <div className="num" style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--navy-900)' }}>
        {formatNumber(obs.value, d)}
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
        {obs.unit} · <span className="num">{obs.year}</span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <StatusBadges obs={obs} indicator={indicator} />
      </div>
      <SourceLink obs={obs} />
    </div>
  )
}

export function StateBox({
  kind = 'empty',
  title,
  children,
}: {
  kind?: 'empty' | 'loading' | 'error'
  title: string
  children?: ReactNode
}) {
  return (
    <div className={`state-box ${kind === 'error' ? 'error' : ''}`} role={kind === 'error' ? 'alert' : 'status'}>
      {kind === 'loading' && <div className="spinner" aria-hidden="true" />}
      <strong>{title}</strong>
      {children && <p style={{ marginTop: 8, fontSize: 13 }}>{children}</p>}
    </div>
  )
}
