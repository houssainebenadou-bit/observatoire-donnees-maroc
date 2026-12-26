import { useMemo, useState } from 'react'
import { EvolutionChart, RankingChart } from '../components/Charts'
import { SourceLink, StatusBadges } from '../components/Ui'
import {
  dataset,
  formatNumber,
  getAvailableYears,
  getIndicators,
  getObservation,
  getPreferredYear,
  getSeries,
  indicatorById,
  isStale,
  regionById,
} from '../lib/data'
import type { Scope, ThemeId } from '../types'

export function DashboardView({ onOpenIndicator }: { onOpenIndicator: (id: string) => void }) {
  const [scope, setScope] = useState<Scope>('regional')
  const [theme, setTheme] = useState<ThemeId | 'all'>('all')
  const [indicatorId, setIndicatorId] = useState('reg_population_legale')
  const [year, setYear] = useState(2024)
  const [geoId, setGeoId] = useState('MA-06')

  const filteredIndicators = useMemo(
    () => getIndicators({ scope, theme: theme === 'all' ? undefined : theme }),
    [scope, theme],
  )
  const indicator = indicatorById.get(indicatorId) ?? filteredIndicators[0]
  const years = useMemo(() => getAvailableYears(indicator.id, scope), [indicator.id, scope])
  const effectiveYear = years.includes(year) ? year : (years[years.length - 1] ?? year)

  const changeScope = (next: Scope) => {
    setScope(next)
    const first = getIndicators({ scope: next, theme: theme === 'all' ? undefined : theme })[0]
      ?? getIndicators({ scope: next })[0]
    if (first) {
      setIndicatorId(first.id)
      setYear(getPreferredYear(first.id, next))
      setGeoId(next === 'national' ? 'MA' : geoId === 'MA' ? 'MA-06' : geoId)
    }
  }

  const changeTheme = (next: ThemeId | 'all') => {
    setTheme(next)
    const first = getIndicators({ scope, theme: next === 'all' ? undefined : next })[0]
    if (first) {
      setIndicatorId(first.id)
      setYear(getPreferredYear(first.id, scope))
    }
  }

  const changeIndicator = (id: string) => {
    setIndicatorId(id)
    const ys = getAvailableYears(id, scope)
    setYear(ys[ys.length - 1] ?? effectiveYear)
  }

  const rows = scope === 'regional'
    ? dataset.regions.map((r) => ({ geoId: r.id, label: r.name, obs: getObservation(indicator.id, r.id, effectiveYear) }))
    : [{ geoId: 'MA', label: 'Maroc (national)', obs: getObservation(indicator.id, 'MA', effectiveYear) }]

  const geoLabel = geoId === 'MA' ? 'Maroc (national)' : regionById.get(geoId)?.name ?? geoId
  const series = getSeries(indicator.id, geoId)
  const currentObs = getObservation(indicator.id, geoId, effectiveYear)
  const availableGeos = scope === 'regional'
    ? dataset.regions.map((r) => ({ id: r.id, name: r.name }))
    : [{ id: 'MA', name: 'Maroc (national)' }]
  const effectiveGeoId = availableGeos.some((g) => g.id === geoId) ? geoId : availableGeos[0].id

  return (
    <div>
      <div className="container page-intro">
        <div className="section-kicker">Analyses</div>
        <h1>Tableau de bord interactif</h1>
        <p>
          Filtrez par périmètre, thème, indicateur et année. Les graphiques et le tableau n'affichent
          que des valeurs publiées : toute combinaison absente est signalée « Donnée non disponible ».
        </p>
      </div>

      <div className="container" style={{ paddingBottom: 48 }}>
        <div className="controls" style={{ marginBottom: 20 }}>
          <div className="field" style={{ flex: '0 1 180px' }}>
            <label htmlFor="dash-scope">Périmètre</label>
            <select id="dash-scope" value={scope} onChange={(e) => changeScope(e.target.value as Scope)}>
              <option value="regional">Régional (12 régions)</option>
              <option value="national">National (séries temporelles)</option>
            </select>
          </div>
          <div className="field" style={{ flex: '0 1 200px' }}>
            <label htmlFor="dash-theme">Thème</label>
            <select id="dash-theme" value={theme} onChange={(e) => changeTheme(e.target.value as ThemeId | 'all')}>
              <option value="all">Tous les thèmes</option>
              {dataset.themes.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: '2 1 280px' }}>
            <label htmlFor="dash-indicator">Indicateur</label>
            <select id="dash-indicator" value={indicator.id} onChange={(e) => changeIndicator(e.target.value)}>
              {filteredIndicators.map((i) => (
                <option key={i.id} value={i.id}>{i.label} ({i.unit})</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: '0 1 130px' }}>
            <label htmlFor="dash-year">Année</label>
            <select id="dash-year" value={effectiveYear} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: '1 1 200px' }}>
            <label htmlFor="dash-geo">Évolution pour</label>
            <select id="dash-geo" value={effectiveGeoId} onChange={(e) => setGeoId(e.target.value)}>
              {availableGeos.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
        </div>

        <div className="card card-pad" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <div className="section-kicker" style={{ marginBottom: 4 }}>{indicator.scope === 'regional' ? 'Donnée régionale' : 'Donnée nationale'}</div>
              <h2 style={{ fontSize: '1.4rem' }}>{indicator.label}</h2>
              <p className="card-desc" style={{ marginTop: 6 }}>
                {indicator.unit} · {indicator.definition}
              </p>
            </div>
            <button type="button" className="btn btn-subtle btn-sm" onClick={() => onOpenIndicator(indicator.id)}>
              Fiche complète →
            </button>
          </div>
          <SourceLink obs={indicator} />
        </div>

        <div className="grid-2" style={{ marginBottom: 20 }}>
          <div className="card card-pad">
            <h3 className="card-title">
              {scope === 'regional' ? `Classement des régions (${effectiveYear})` : `Valeur nationale (${effectiveYear})`}
            </h3>
            <p className="card-desc" style={{ marginBottom: 12 }}>
              {scope === 'regional'
                ? `${rows.filter((r) => r.obs).length} régions disposent d'une valeur pour cette année.`
                : 'Série nationale unique : utilisez le graphique d’évolution pour les autres années.'}
            </p>
            {scope === 'regional' ? (
              <RankingChart
                rows={rows.map((r) => ({
                  region: regionById.get(r.geoId)!,
                  obs: r.obs ?? undefined,
                }))}
                indicator={indicator}
                selectedRegionId={effectiveGeoId}
              />
            ) : (
              <div className="state-box">
                <strong className="num" style={{ fontSize: '2.2rem', color: 'var(--navy-900)', display: 'block' }}>
                  {currentObs ? formatNumber(currentObs.value, indicator.decimalsRecommended) : 'Donnée non disponible'}
                </strong>
                <span style={{ fontSize: 13 }}>{currentObs ? `${currentObs.unit} · ${effectiveYear}` : ''}</span>
                {currentObs && <div style={{ marginTop: 10 }}><StatusBadges obs={currentObs} indicator={indicator} /><SourceLink obs={currentObs} compact /></div>}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h3 className="card-title">Évolution · {geoLabel}</h3>
            <p className="card-desc" style={{ marginBottom: 12 }}>
              {series.length >= 2
                ? `${series.length} années publiées (${series[0].year} – ${series[series.length - 1].year}). Aucune interpolation.`
                : 'Une seule année disponible : aucune évolution ne peut être tracée.'}
            </p>
            <EvolutionChart series={series} indicator={indicator} label={geoLabel} />
            {series.length >= 2 && (
              <>
                <SourceLink obs={series[series.length - 1]} />
                <p className="card-desc" style={{ marginTop: 8 }}>{indicator.limitations}</p>
              </>
            )}
          </div>
        </div>

        <div className="card card-pad">
          <h3 className="card-title" style={{ marginBottom: 4 }}>
            Valeurs détaillées · {effectiveYear}
          </h3>
          <p className="card-desc" style={{ marginBottom: 14 }}>
            Chaque ligne indique sa source exacte et son statut. Statistiques anciennes ou semi-définitives signalées.
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{scope === 'regional' ? 'Région' : 'Périmètre'}</th>
                  <th scope="col" className="num">Valeur</th>
                  <th scope="col">Unité</th>
                  <th scope="col" className="num">Année</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Source exacte & lien</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ geoId: gid, label, obs }) => (
                  <tr key={gid}>
                    <th scope="row" style={{ color: 'var(--ink)', fontWeight: 600 }}>{label}</th>
                    <td className="num">{obs ? formatNumber(obs.value, indicator.decimalsRecommended) : <span className="missing-value">Donnée non disponible</span>}</td>
                    <td>{obs ? obs.unit : '—'}</td>
                    <td className="num">{obs ? obs.year : '—'}</td>
                    <td>{obs ? <StatusBadges obs={obs} indicator={indicator} /> : <span className="badge badge-missing">Absente</span>}</td>
                    <td>{obs ? <SourceLink obs={obs} /> : <span className="card-desc">Aucune valeur publiée pour {effectiveYear}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.some((r) => r.obs && isStale(r.obs, indicator)) && (
            <div className="notice" style={{ marginTop: 16 }}>
              <strong>Donnée ancienne :</strong> {indicator.limitations}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
