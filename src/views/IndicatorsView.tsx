import { useMemo, useState } from 'react'
import { EvolutionChart } from '../components/Charts'
import { ScopeBadge, SourceLink, StateBox, StatusBadges } from '../components/Ui'
import {
  dataset,
  formatNumber,
  getAvailableYears,
  getIndicators,
  getLatestObservation,
  getObservation,
  getSeries,
  indicatorById,
  regionById,
  sourceById,
  themeById,
} from '../lib/data'
import type { Indicator, Scope, ThemeId } from '../types'

export function IndicatorsView({
  selectedIndicatorId,
  onSelectIndicator,
}: {
  selectedIndicatorId: string | null
  onSelectIndicator: (id: string | null) => void
}) {
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState<ThemeId | 'all'>('all')
  const [scope, setScope] = useState<Scope | 'all'>('all')
  const [ficheGeo, setFicheGeo] = useState('MA-06')
  const [ficheYear, setFicheYear] = useState<number | null>(null)

  const results = useMemo(
    () => getIndicators({ query, theme, scope }),
    [query, theme, scope],
  )

  const fiche: Indicator | undefined = selectedIndicatorId
    ? indicatorById.get(selectedIndicatorId)
    : undefined

  if (fiche) {
    const geos = fiche.scope === 'regional'
      ? dataset.regions.map((r) => ({ id: r.id, name: r.name }))
      : [{ id: 'MA', name: 'Maroc (national)' }]
    const effectiveGeo = geos.some((g) => g.id === ficheGeo) ? ficheGeo : geos[0].id
    const years = getAvailableYears(fiche.id)
    const latest = getLatestObservation(fiche.id, effectiveGeo)
    const effectiveYear = ficheYear && years.includes(ficheYear) ? ficheYear : (latest?.year ?? years[years.length - 1])
    const obs = effectiveYear != null ? getObservation(fiche.id, effectiveGeo, effectiveYear) : undefined
    const series = getSeries(fiche.id, effectiveGeo)
    const src = sourceById.get(fiche.sourceId)
    const geoName = effectiveGeo === 'MA' ? 'Maroc (national)' : regionById.get(effectiveGeo)?.name ?? effectiveGeo

    return (
      <div className="container" style={{ paddingBottom: 48 }}>
        <div className="page-intro">
          <button type="button" className="btn btn-subtle btn-sm" onClick={() => onSelectIndicator(null)}>
            ← Retour au catalogue d'indicateurs
          </button>
          <div className="section-kicker" style={{ marginTop: 20 }}>Fiche détaillée</div>
          <h1>{fiche.label}</h1>
          <p>{fiche.definition}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
            <ScopeBadge scope={fiche.scope} />
            <span className="badge badge-missing">{themeById.get(fiche.theme)?.label}</span>
            {fiche.provisional && <span className="badge badge-provisional">Données semi-définitives</span>}
            {fiche.derived && <span className="badge badge-derived">Indicateur calculé</span>}
          </div>
        </div>

        <div className="fiche-layout">
          <div>
            <div className="card fiche-section">
              <h2>Valeur et évolution</h2>
              <div className="controls" style={{ marginBottom: 18, boxShadow: 'none' }}>
                <div className="field">
                  <label htmlFor="fiche-geo">Territoire</label>
                  <select id="fiche-geo" value={effectiveGeo} onChange={(e) => { setFicheGeo(e.target.value); setFicheYear(null) }}>
                    {geos.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </div>
                <div className="field" style={{ flex: '0 1 150px' }}>
                  <label htmlFor="fiche-year">Année</label>
                  <select id="fiche-year" value={effectiveYear ?? ''} onChange={(e) => setFicheYear(Number(e.target.value))}>
                    {years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              </div>
              <div className="fiche-value-big num">
                {obs ? formatNumber(obs.value, fiche.decimalsRecommended) : 'Donnée non disponible'}
              </div>
              <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>
                {obs ? `${obs.unit} · ${geoName} · ${obs.year}` : `Aucune valeur officielle publiée pour ${geoName} en ${effectiveYear}`}
              </div>
              {obs && (
                <div style={{ marginTop: 10 }}>
                  <StatusBadges obs={obs} indicator={fiche} />
                  <SourceLink obs={obs} />
                </div>
              )}
              <div style={{ marginTop: 20 }}>
                <EvolutionChart series={series} indicator={fiche} label={geoName} />
              </div>
              {series.length > 0 && (
                <div className="table-wrap" style={{ marginTop: 14 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col" className="num">Année</th>
                        <th scope="col" className="num">Valeur</th>
                        <th scope="col">Statut</th>
                        <th scope="col">Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...series].reverse().map((s) => (
                        <tr key={s.year}>
                          <td className="num">{s.year}</td>
                          <td className="num">{formatNumber(s.value, fiche.decimalsRecommended)} {s.unit}</td>
                          <td><StatusBadges obs={s} indicator={fiche} /></td>
                          <td><SourceLink obs={s} compact /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card fiche-section">
              <h2>Limites et précautions d'interprétation</h2>
              <div className="notice">{fiche.limitations}</div>
            </div>
          </div>

          <aside>
            <div className="card fiche-section">
              <h2>Métadonnées</h2>
              <div className="fiche-meta-grid">
                <div className="meta-item">
                  <div className="meta-k">Unité</div>
                  <div className="meta-v">{fiche.unit}</div>
                </div>
                <div className="meta-item">
                  <div className="meta-k">Année(s) disponible(s)</div>
                  <div className="meta-v num">{years.length ? `${years[0]} – ${years[years.length - 1]}` : '—'}</div>
                </div>
                <div className="meta-item">
                  <div className="meta-k">Périmètre</div>
                  <div className="meta-v">{fiche.scope === 'regional' ? '12 régions (selon publication)' : 'National (Maroc)'}</div>
                </div>
                <div className="meta-item">
                  <div className="meta-k">Thème</div>
                  <div className="meta-v">{themeById.get(fiche.theme)?.label}</div>
                </div>
                <div className="meta-item" style={{ gridColumn: '1 / -1' }}>
                  <div className="meta-k">Organisme producteur</div>
                  <div className="meta-v">{src?.organization}</div>
                </div>
                <div className="meta-item" style={{ gridColumn: '1 / -1' }}>
                  <div className="meta-k">Référence exacte</div>
                  <div className="meta-v">{fiche.sourceDetail || src?.reference}</div>
                </div>
                {fiche.wbCode && (
                  <div className="meta-item" style={{ gridColumn: '1 / -1' }}>
                    <div className="meta-k">Code indicateur</div>
                    <div className="meta-v num">{fiche.wbCode}</div>
                  </div>
                )}
              </div>
              <div style={{ marginTop: 18 }}>
                <a className="btn btn-primary" style={{ width: '100%' }} href={fiche.sourceUrl} target="_blank" rel="noopener noreferrer">
                  Ouvrir la source officielle ↗
                </a>
              </div>
              {src?.downloadUrl && src.downloadUrl !== fiche.sourceUrl && (
                <div style={{ marginTop: 8 }}>
                  <a className="btn btn-outline btn-sm" style={{ width: '100%' }} href={src.downloadUrl} target="_blank" rel="noopener noreferrer">
                    Télécharger le fichier source ↗
                  </a>
                </div>
              )}
            </div>
            <div className="notice notice-info">
              <strong>Règle de vérification :</strong> cette fiche n'affiche aucune valeur estimée.
              Si une combinaison territoire/année est absente de la source, « Donnée non disponible » est affiché.
            </div>
          </aside>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="container page-intro">
        <div className="section-kicker">Catalogue</div>
        <h1>Rechercher un indicateur</h1>
        <p>
          {dataset.indicators.length} indicateurs documentés, couvrant 9 thèmes et deux périmètres
          (régional et national). Chaque fiche précise définition, unité, année, évolution, source et limites.
        </p>
      </div>
      <div className="container" style={{ paddingBottom: 48 }}>
        <div className="controls" style={{ marginBottom: 20 }}>
          <div className="field" style={{ flex: '2 1 300px' }}>
            <label htmlFor="ind-search">Recherche</label>
            <input
              id="ind-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex. chômage, eau, PIB, tourisme, médecins…"
            />
          </div>
          <div className="field" style={{ flex: '1 1 190px' }}>
            <label htmlFor="ind-theme">Thème</label>
            <select id="ind-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeId | 'all')}>
              <option value="all">Tous les thèmes</option>
              {dataset.themes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: '0 1 170px' }}>
            <label htmlFor="ind-scope">Périmètre</label>
            <select id="ind-scope" value={scope} onChange={(e) => setScope(e.target.value as Scope | 'all')}>
              <option value="all">Tous</option>
              <option value="regional">Régional</option>
              <option value="national">National</option>
            </select>
          </div>
        </div>
        <p aria-live="polite" className="card-desc" style={{ marginBottom: 14 }}>
          {results.length} indicateur{results.length > 1 ? 's' : ''} trouvé{results.length > 1 ? 's' : ''}
        </p>
        {results.length === 0 ? (
          <StateBox title="Aucun indicateur ne correspond à cette recherche">
            Essayez un autre mot-clé ou réinitialisez les filtres.
          </StateBox>
        ) : (
          <div className="catalog-grid">
            {results.map((ind) => (
              <button key={ind.id} type="button" className="indicator-card" onClick={() => onSelectIndicator(ind.id)}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <ScopeBadge scope={ind.scope} />
                  <span className="badge badge-missing">{themeById.get(ind.theme)?.label}</span>
                  {ind.derived && <span className="badge badge-derived">Calculé</span>}
                </div>
                <h3>{ind.label}</h3>
                <div className="ind-meta">
                  <span>{ind.unit}</span>
                  <span>· {getAvailableYears(ind.id).join(', ')}</span>
                </div>
                <p className="ind-def">{ind.definition}</p>
                <div style={{ fontSize: 12, color: 'var(--teal-600)', fontWeight: 700, marginTop: 'auto' }}>
                  Ouvrir la fiche →
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
