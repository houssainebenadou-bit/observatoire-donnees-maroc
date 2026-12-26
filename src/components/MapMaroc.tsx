import { useMemo, useState } from 'react'
import { geoMercator, geoPath } from 'd3-geo'
import { formatNumber, formatValue, indicatorById, regionById } from '../lib/data'
import type { GeoFeatureCollection, Observation } from '../types'
import { StateBox } from './Ui'

const WIDTH = 520
const HEIGHT = 580
const SCALE = ['#e6f1f0', '#b6d8d6', '#7bb7b4', '#3d8a8a', '#1f6f78', '#0b2238']

function quantize(value: number, min: number, max: number): number {
  if (max <= min) return SCALE.length - 1
  const t = (value - min) / (max - min)
  return Math.min(SCALE.length - 1, Math.floor(t * SCALE.length))
}

export function MapMaroc({
  geo,
  indicatorId,
  year,
  snapshot,
  selectedRegionId,
  onSelectRegion,
  loading = false,
  error = null,
  onRetry,
}: {
  geo: GeoFeatureCollection | null
  indicatorId: string
  year: number
  snapshot: Map<string, Observation>
  selectedRegionId: string | null
  onSelectRegion: (id: string) => void
  loading?: boolean
  error?: string | null
  onRetry?: () => void
}) {
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null)
  const indicator = indicatorById.get(indicatorId)
  const indices = [...snapshot.values()].map((o) => o.value)
  const min = indices.length ? Math.min(...indices) : 0
  const max = indices.length ? Math.max(...indices) : 0

  const projected = useMemo(() => {
    if (!geo) return null
    const projection = geoMercator().fitExtent([[22, 18], [WIDTH - 22, HEIGHT - 18]], geo)
    const path = geoPath(projection)
    return geo.features.map((feature) => ({
      id: feature.properties.code,
      name: feature.properties.name_fr,
      d: path(feature) ?? '',
      centroid: path.centroid(feature),
    }))
  }, [geo])

  if (loading) {
    return <StateBox kind="loading" title="Chargement des limites régionales officielles…">Fichier géographique RGPH 2024</StateBox>
  }
  if (error || !projected) {
    return (
      <StateBox kind="error" title="Impossible d'afficher la carte">
        {error ?? 'Le fichier des limites régionales est indisponible.'}{' '}
        {onRetry && <button type="button" className="btn btn-subtle btn-sm" onClick={onRetry}>Réessayer</button>}
      </StateBox>
    )
  }

  const hoveredObs = hover ? snapshot.get(hover.id) : undefined
  const hoveredRegion = hover ? regionById.get(hover.id) : undefined

  return (
    <div className="card map-panel">
      <svg
        className="map-svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Carte interactive des 12 régions du Maroc : ${indicator?.label ?? ''}, ${year}`}
      >
        {projected.map((f) => {
          const obs = snapshot.get(f.id)
          const isSelected = selectedRegionId === f.id
          const fill = obs ? SCALE[quantize(obs.value, min, max)] : '#e8e5dd'
          return (
            <g key={f.id}>
              <path
                d={f.d}
                className={`map-region ${obs ? '' : 'no-data'} ${isSelected ? 'selected' : ''}`}
                fill={fill}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${f.name} : ${obs ? `${formatValue(obs, indicator?.decimalsRecommended)} ${obs.unit} en ${obs.year}` : 'Donnée non disponible'}`}
                onClick={() => onSelectRegion(f.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectRegion(f.id)
                  }
                }}
                onMouseMove={(e) => {
                  const box = e.currentTarget.ownerSVGElement?.getBoundingClientRect()
                  if (!box) return
                  setHover({ id: f.id, x: e.clientX - box.left, y: e.clientY - box.top })
                }}
                onMouseLeave={() => setHover(null)}
              />
              <text
                className="map-label"
                x={f.centroid[0]}
                y={f.centroid[1]}
                textAnchor="middle"
                aria-hidden="true"
              >
                {f.name.length > 20 ? f.name.replace('Tanger-Tétouan-Al Hoceima', 'Tanger-T.-A.H.')
                  .replace('Laâyoune-Sakia El Hamra', 'Laâyoune-Sakia')
                  .replace('Dakhla-Oued Ed-Dahab', 'Dakhla-Oued Ed-D.')
                  .replace('Béni Mellal-Khénifra', 'Béni Mellal-Kh.')
                  .replace('Rabat-Salé-Kénitra', 'Rabat-Salé-K.')
                  .replace('Casablanca-Settat', 'Casablanca-S.')
                  .replace('Guelmim-Oued Noun', 'Guelmim-O. N.')
                  : f.name}
              </text>
            </g>
          )
        })}
      </svg>
      {hover && hoveredRegion && (
        <div
          className="map-tooltip"
          style={{ left: Math.min(hover.x + 14, 260), top: Math.max(hover.y - 48, 8) }}
          role="tooltip"
        >
          <strong>{hoveredRegion.name}</strong>
          <div>
            {hoveredObs
              ? `${formatValue(hoveredObs, indicator?.decimalsRecommended)} ${hoveredObs.unit} (${hoveredObs.year})`
              : 'Donnée non disponible'}
          </div>
        </div>
      )}
      <div className="map-legend" aria-label="Légende de l'échelle">
        <span className="num">{indices.length ? formatNumber(min, indicator?.decimalsRecommended ?? 1) : '—'}</span>
        <div className="legend-scale" aria-hidden="true">
          {SCALE.map((c) => <span key={c} style={{ background: c }} />)}
        </div>
        <span className="num">{indices.length ? formatNumber(max, indicator?.decimalsRecommended ?? 1) : '—'}</span>
        <span style={{ marginLeft: 8 }}>· Gris : donnée non disponible</span>
      </div>
    </div>
  )
}
