import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapMaroc } from '../components/MapMaroc'
import { SourceLink, StateBox } from '../components/Ui'
import {
  dataset,
  formatNumber,
  getAvailableYears,
  getIndicators,
  getLatestObservation,
  getPreferredYear,
  getRegionalSnapshot,
  indicatorById,
  isStale,
  regionById,
  themeById,
} from '../lib/data'
import type { GeoFeatureCollection, Indicator, PageId, ThemeId } from '../types'

const MAP_INDICATORS = getIndicators({ scope: 'regional' })

export function MapView({
  onOpenIndicator,
  onNavigate,
  initialRegionId,
}: {
  onOpenIndicator: (id: string) => void
  onNavigate: (page: PageId) => void
  initialRegionId?: string | null
}) {
  const [geo, setGeo] = useState<GeoFeatureCollection | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [theme, setTheme] = useState<ThemeId | 'all'>('all')
  const [indicatorId, setIndicatorId] = useState('reg_population_legale')
  const [year, setYear] = useState<number>(() => getPreferredYear('reg_population_legale', 'regional'))
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(initialRegionId ?? 'MA-06')

  const loadGeo = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}regions-2024.geojson`)
      if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`)
      const data = (await res.json()) as GeoFeatureCollection
      if (!data.features || data.features.length !== 12) {
        throw new Error('Le fichier géographique doit contenir exactement 12 régions.')
      }
      setGeo(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur inconnue lors du chargement de la carte.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadGeo() }, [loadGeo])
  useEffect(() => {
    if (initialRegionId && regionById.has(initialRegionId)) setSelectedRegionId(initialRegionId)
  }, [initialRegionId])

  const themeOptions = useMemo(
    () => dataset.themes.filter((t) => MAP_INDICATORS.some((i) => i.theme === t.id)),
    [],
  )
  const visibleIndicators = useMemo(
    () => MAP_INDICATORS.filter((i) => theme === 'all' || i.theme === theme),
    [theme],
  )
  const indicator = indicatorById.get(indicatorId)!
  const years = useMemo(() => getAvailableYears(indicatorId, 'regional'), [indicatorId])
  const snapshot = useMemo(() => getRegionalSnapshot(indicatorId, year), [indicatorId, year])

  const selectTheme = (next: ThemeId | 'all') => {
    setTheme(next)
    const first = MAP_INDICATORS.find((i) => next === 'all' || i.theme === next)
    if (first) {
      setIndicatorId(first.id)
      setYear(getPreferredYear(first.id, 'regional'))
    }
  }

  const selectIndicator = (id: string) => {
    setIndicatorId(id)
    const ys = getAvailableYears(id, 'regional')
    setYear(ys[ys.length - 1] ?? year)
  }

  const region = selectedRegionId ? regionById.get(selectedRegionId) : undefined
  // Indicateurs de la région sélectionnée : tous les indicateurs régionaux, dernière année disponible chacun
  const regionIndicators: { ind: Indicator; obs: ReturnType<typeof getLatestObservation> }[] = region
    ? MAP_INDICATORS.map((ind) => ({ ind, obs: getLatestObservation(ind.id, region.id) }))
    : []

  return (
    <div>
      <div className="container page-intro">
        <div className="section-kicker">Territoires</div>
        <h1>Carte interactive des 12 régions</h1>
        <p>
          Limites administratives officielles du RGPH 2024. Choisissez un indicateur et une année pour colorer
          la carte, puis sélectionnez une région pour afficher ses statistiques. Une case grise signifie
          « Donnée non disponible » : aucune valeur nationale n'est attribuée à une région.
        </p>
      </div>

      <div className="container" style={{ paddingBottom: 48 }}>
        <div className="controls" style={{ marginBottom: 20 }}>
          <div className="field" style={{ flex: '1 1 100%' }}>
            <label htmlFor="map-theme">Thème</label>
            <div className="chip-row" role="group" aria-label="Filtrer les indicateurs par thème">
              <button type="button" className="chip" aria-pressed={theme === 'all'} onClick={() => selectTheme('all')}>
                Tous les thèmes
              </button>
              {themeOptions.map((t) => (
                <button key={t.id} type="button" className="chip" aria-pressed={theme === t.id} onClick={() => selectTheme(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field" style={{ flex: '2 1 300px' }}>
            <label htmlFor="map-indicator">Indicateur cartographié</label>
            <select id="map-indicator" value={indicatorId} onChange={(e) => selectIndicator(e.target.value)}>
              {visibleIndicators.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label} ({i.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: '0 1 160px' }}>
            <label htmlFor="map-year">Année</label>
            <select id="map-year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>

        <div className="map-layout">
          <div>
            <MapMaroc
              geo={geo}
              indicatorId={indicatorId}
              year={year}
              snapshot={snapshot}
              selectedRegionId={selectedRegionId}
              onSelectRegion={setSelectedRegionId}
              loading={loading}
              error={error}
              onRetry={() => void loadGeo()}
            />
            <div className="card card-pad" style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
                <div>
                  <strong>{indicator.label}</strong>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                    {indicator.unit} · {year} · {snapshot.size}/12 régions disposant d'une valeur
                  </div>
                </div>
                <button type="button" className="btn btn-subtle btn-sm" onClick={() => onOpenIndicator(indicatorId)}>
                  Fiche de l'indicateur →
                </button>
              </div>
              <SourceLink obs={indicator} />
              <p className="card-desc" style={{ marginTop: 10 }}>
                {indicator.limitations}
              </p>
            </div>
          </div>

          <aside className="card region-panel" aria-label="Indicateurs de la région sélectionnée" aria-live="polite">
            {region ? (
              <>
                <div className="section-kicker" style={{ marginBottom: 6 }}>Région sélectionnée</div>
                <h2>{region.name}</h2>
                <div className="panel-sub">
                  Code officiel RGPH 2024 : <span className="num">{region.id}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                  <button type="button" className="btn btn-subtle btn-sm" onClick={() => onNavigate('comparaison')}>
                    Comparer cette région
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('tableau-de-bord')}>
                    Ouvrir le tableau de bord
                  </button>
                </div>
                <div className="indicator-list">
                  {regionIndicators.map(({ ind, obs }) => (
                    <div className="indicator-row" key={ind.id}>
                      <div className="indicator-row-top">
                        <button
                          type="button"
                          className="indicator-row-name"
                          onClick={() => onOpenIndicator(ind.id)}
                        >
                          {ind.label} ↗
                        </button>
                        <span className="indicator-row-val num">
                          {obs ? `${formatNumber(obs.value, ind.decimalsRecommended)} ${ind.unit}` : ''}
                        </span>
                      </div>
                      {!obs ? (
                        <div className="indicator-row-meta">
                          <span className="missing-value">Donnée non disponible</span>
                        </div>
                      ) : (
                        <div className="indicator-row-meta">
                          <span className="num">{obs.year}</span>
                          <span>· {themeById.get(ind.theme)?.label}</span>
                          {isStale(obs, ind) && <span className="badge badge-stale">Ancienne</span>}
                          {obs.status === 'provisional' && <span className="badge badge-provisional">Semi-définitive</span>}
                          <SourceLink obs={obs} compact />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {regionIndicators.some(({ ind, obs }) => obs && isStale(obs, ind)) && (
                  <div className="notice" style={{ marginTop: 16 }}>
                    Certaines valeurs affichées sont anciennes (ex. enquête nutritionnelle ENPS 2018 ou
                    production d'eau potable 2023). Leur année est toujours précisée ; elles ne décrivent
                    pas la situation actuelle.
                  </div>
                )}
              </>
            ) : (
              <StateBox title="Sélectionnez une région sur la carte">Utilisez la souris ou le clavier (Tab, Entrée).</StateBox>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
