import { useMemo, useState } from 'react'
import { ComparisonChart, MultiSeriesChart } from '../components/Charts'
import { SourceLink, StatusBadges } from '../components/Ui'
import {
  compareRegions,
  dataset,
  formatNumber,
  getAvailableYears,
  getIndicators,
  getLatestObservation,
  getSeries,
  indicatorById,
  regionById,
} from '../lib/data'

const REGIONAL_INDICATORS = getIndicators({ scope: 'regional' })

export function CompareView({ onOpenIndicator }: { onOpenIndicator: (id: string) => void }) {
  const [indicatorId, setIndicatorId] = useState('reg_pib_par_habitant')
  const [year, setYear] = useState(2024)
  const [regionA, setRegionA] = useState('MA-06')
  const [regionB, setRegionB] = useState('MA-07')

  const indicator = indicatorById.get(indicatorId)!
  const years = useMemo(() => getAvailableYears(indicatorId, 'regional'), [indicatorId])
  const effectiveYear = years.includes(year) ? year : (years[years.length - 1] ?? year)
  const result = compareRegions(indicatorId, effectiveYear, regionA, regionB)!
  const aRegion = regionById.get(regionA)!
  const bRegion = regionById.get(regionB)!
  const seriesA = getSeries(indicatorId, regionA)
  const seriesB = getSeries(indicatorId, regionB)

  const changeIndicator = (id: string) => {
    setIndicatorId(id)
    const ys = getAvailableYears(id, 'regional')
    setYear(ys[ys.length - 1] ?? effectiveYear)
  }

  return (
    <div>
      <div className="container page-intro">
        <div className="section-kicker"> Territoires en regard</div>
        <h1>Comparer deux régions</h1>
        <p>
          Comparez deux régions sur un indicateur et une année. L'écart n'est calculé que lorsque les deux
          valeurs officielles existent ; sinon « Donnée non disponible » est affiché sans substitution.
        </p>
      </div>

      <div className="container" style={{ paddingBottom: 48 }}>
        <div className="controls" style={{ marginBottom: 20 }}>
          <div className="field" style={{ flex: '2 1 260px' }}>
            <label htmlFor="cmp-indicator">Indicateur</label>
            <select id="cmp-indicator" value={indicatorId} onChange={(e) => changeIndicator(e.target.value)}>
              {REGIONAL_INDICATORS.map((i) => (
                <option key={i.id} value={i.id}>{i.label} ({i.unit})</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: '0 1 130px' }}>
            <label htmlFor="cmp-year">Année</label>
            <select id="cmp-year" value={effectiveYear} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: '1 1 210px' }}>
            <label htmlFor="cmp-a">Région A</label>
            <select id="cmp-a" value={regionA} onChange={(e) => setRegionA(e.target.value)}>
              {dataset.regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: '1 1 210px' }}>
            <label htmlFor="cmp-b">Région B</label>
            <select id="cmp-b" value={regionB} onChange={(e) => setRegionB(e.target.value)}>
              {dataset.regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={() => { setRegionA(regionB); setRegionB(regionA) }}
            aria-label="Inverser les deux régions"
          >
            ⇄ Inverser
          </button>
        </div>

        <div className="card card-pad" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.3rem' }}>{indicator.label}</h2>
              <p className="card-desc" style={{ marginTop: 4 }}>
                {indicator.unit} · {effectiveYear} · {result.a && result.b ? 'Comparaison possible' : 'Au moins une valeur manque'}
              </p>
            </div>
            <button type="button" className="btn btn-subtle btn-sm" onClick={() => onOpenIndicator(indicatorId)}>
              Fiche de l'indicateur →
            </button>
          </div>

          <div className="compare-values">
            <div className="card compare-card">
              <div className="compare-region">A · {aRegion.name}</div>
              {result.a ? (
                <>
                  <div className="compare-value num">{formatNumber(result.a.value, indicator.decimalsRecommended)}</div>
                  <div className="compare-unit">{result.a.unit} · {result.a.year}</div>
                  <div style={{ marginTop: 8 }}><StatusBadges obs={result.a} indicator={indicator} /></div>
                  <SourceLink obs={result.a} compact />
                </>
              ) : (
                <div style={{ marginTop: 12 }}><span className="missing-value">Donnée non disponible</span></div>
              )}
            </div>
            <div className="compare-delta" aria-live="polite">
              {result.absoluteDiff != null && result.relativeDiff != null ? (
                <>
                  <strong className="num">
                    {result.absoluteDiff > 0 ? '+' : ''}{formatNumber(result.absoluteDiff, indicator.decimalsRecommended)}
                  </strong>
                  <span className="num">
                    ({result.relativeDiff > 0 ? '+' : ''}{formatNumber(result.relativeDiff, 1)} % de A vers B)
                  </span>
                  <span style={{ marginTop: 4 }}>Écart B − A</span>
                </>
              ) : (
                <>
                  <strong>—</strong>
                  <span>Écart non calculable : valeur absente</span>
                </>
              )}
            </div>
            <div className="card compare-card b">
              <div className="compare-region">B · {bRegion.name}</div>
              {result.b ? (
                <>
                  <div className="compare-value num">{formatNumber(result.b.value, indicator.decimalsRecommended)}</div>
                  <div className="compare-unit">{result.b.unit} · {result.b.year}</div>
                  <div style={{ marginTop: 8 }}><StatusBadges obs={result.b} indicator={indicator} /></div>
                  <SourceLink obs={result.b} compact />
                </>
              ) : (
                <div style={{ marginTop: 12 }}><span className="missing-value">Donnée non disponible</span></div>
              )}
            </div>
          </div>

          <ComparisonChart
            indicator={indicator}
            year={effectiveYear}
            regionA={aRegion}
            regionB={bRegion}
            a={result.a}
            b={result.b}
          />
        </div>

        <div className="grid-2" style={{ marginBottom: 20 }}>
          <div className="card card-pad">
            <h3 className="card-title">Évolution comparée</h3>
            <p className="card-desc" style={{ marginBottom: 12 }}>
              Seules les années publiées pour chaque région sont tracées ; les interruptions ne sont pas interpolées.
            </p>
            <MultiSeriesChart
              indicator={indicator}
              seriesA={seriesA}
              seriesB={seriesB}
              labelA={aRegion.shortName}
              labelB={bRegion.shortName}
            />
          </div>
          <div className="card card-pad">
            <h3 className="card-title">Définition et limites</h3>
            <p style={{ fontSize: 14, marginTop: 10 }}>{indicator.definition}</p>
            <div className="notice" style={{ marginTop: 14 }}>{indicator.limitations}</div>
            <SourceLink obs={indicator} />
          </div>
        </div>

        <div className="card card-pad">
          <h3 className="card-title">Tous les indicateurs régionaux en regard</h3>
          <p className="card-desc" style={{ marginBottom: 14 }}>
            Dernière année disponible pour chaque indicateur et chaque région (les années peuvent différer).
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Indicateur</th>
                  <th scope="col" className="num">{aRegion.shortName}</th>
                  <th scope="col" className="num">{bRegion.shortName}</th>
                  <th scope="col">Sources</th>
                </tr>
              </thead>
              <tbody>
                {REGIONAL_INDICATORS.map((ind) => {
                  const oa = getLatestObservation(ind.id, regionA)
                  const ob = getLatestObservation(ind.id, regionB)
                  return (
                    <tr key={ind.id}>
                      <th scope="row">
                        <button type="button" className="indicator-row-name" onClick={() => onOpenIndicator(ind.id)}>
                          {ind.label} ↗
                        </button>
                        <div className="card-desc">{ind.unit}</div>
                      </th>
                      <td className="num">
                        {oa ? <>{formatNumber(oa.value, ind.decimalsRecommended)}<div className="card-desc num">{oa.year} <StatusBadges obs={oa} indicator={ind} /></div></> : <span className="missing-value">Donnée non disponible</span>}
                      </td>
                      <td className="num">
                        {ob ? <>{formatNumber(ob.value, ind.decimalsRecommended)}<div className="card-desc num">{ob.year} <StatusBadges obs={ob} indicator={ind} /></div></> : <span className="missing-value">Donnée non disponible</span>}
                      </td>
                      <td>
                        {oa && <SourceLink obs={oa} compact />}
                        {ob && <SourceLink obs={ob} compact />}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
