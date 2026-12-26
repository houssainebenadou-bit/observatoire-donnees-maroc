import regionsJson from '../../data/processed/regions.json'
import themesJson from '../../data/processed/themes.json'
import sourcesJson from '../../data/processed/sources.json'
import indicatorsJson from '../../data/processed/indicators.json'
import observationsJson from '../../data/processed/observations.json'
import metaJson from '../../data/processed/meta.json'
import type {
  Dataset,
  Indicator,
  Observation,
  Region,
  Scope,
  Source,
  Theme,
  ThemeId,
} from '../types'

export const dataset: Dataset = {
  regions: regionsJson as Region[],
  themes: themesJson as Theme[],
  sources: sourcesJson as Source[],
  indicators: indicatorsJson as Indicator[],
  observations: observationsJson as Observation[],
  meta: metaJson,
}

export const NATIONAL_GEO = 'MA'
export const CURRENT_REFERENCE_YEAR = 2026

export const regionById = new Map(dataset.regions.map((r) => [r.id, r]))
export const themeById = new Map(dataset.themes.map((t) => [t.id, t]))
export const sourceById = new Map(dataset.sources.map((s) => [s.id, s]))
export const indicatorById = new Map(dataset.indicators.map((i) => [i.id, i]))

const obsKey = (indicatorId: string, geoId: string, year: number) => `${indicatorId}|${geoId}|${year}`
const obsIndex = new Map<string, Observation>(
  dataset.observations.map((o) => [obsKey(o.indicatorId, o.geoId, o.year), o]),
)
const byIndicator = new Map<string, Observation[]>()
for (const o of dataset.observations) {
  const list = byIndicator.get(o.indicatorId) ?? []
  list.push(o)
  byIndicator.set(o.indicatorId, list)
}

export function getObservation(indicatorId: string, geoId: string, year: number): Observation | undefined {
  return obsIndex.get(obsKey(indicatorId, geoId, year))
}

export function getSeries(indicatorId: string, geoId: string): Observation[] {
  return (byIndicator.get(indicatorId) ?? [])
    .filter((o) => o.geoId === geoId)
    .sort((a, b) => a.year - b.year)
}

export function getLatestObservation(indicatorId: string, geoId: string): Observation | undefined {
  const series = getSeries(indicatorId, geoId)
  return series[series.length - 1]
}

export function getAvailableYears(indicatorId: string, scope?: Scope): number[] {
  const rows = (byIndicator.get(indicatorId) ?? []).filter((o) => !scope || o.scope === scope)
  return [...new Set(rows.map((o) => o.year))].sort((a, b) => a - b)
}

export function getPreferredYear(indicatorId: string, scope?: Scope): number {
  const years = getAvailableYears(indicatorId, scope)
  return years[years.length - 1] ?? CURRENT_REFERENCE_YEAR
}

export function getRegionalSnapshot(indicatorId: string, year: number): Map<string, Observation> {
  const result = new Map<string, Observation>()
  for (const r of dataset.regions) {
    const obs = getObservation(indicatorId, r.id, year)
    if (obs) result.set(r.id, obs)
  }
  return result
}

export function getIndicators(filters?: {
  theme?: ThemeId | 'all'
  scope?: Scope | 'all'
  query?: string
}): Indicator[] {
  const q = (filters?.query ?? '').trim().toLocaleLowerCase('fr')
  return dataset.indicators.filter((ind) => {
    if (filters?.theme && filters.theme !== 'all' && ind.theme !== filters.theme) return false
    if (filters?.scope && filters.scope !== 'all' && ind.scope !== filters.scope) return false
    if (!q) return true
    const src = sourceById.get(ind.sourceId)
    const haystack = [
      ind.label,
      ind.definition,
      ind.unit,
      ind.id,
      ind.wbCode ?? '',
      themeById.get(ind.theme)?.label ?? '',
      src?.title ?? '',
      src?.organization ?? '',
    ]
      .join(' ')
      .toLocaleLowerCase('fr')
    return q.split(/\s+/).every((token) => haystack.includes(token))
  })
}

export function indicatorsForTheme(theme: ThemeId): Indicator[] {
  return dataset.indicators.filter((i) => i.theme === theme)
}

export function isStale(obs: Observation, indicator?: Indicator): boolean {
  const ind = indicator ?? indicatorById.get(obs.indicatorId)
  if (obs.status === 'stale') return true
  if (ind?.obsoleteAfter != null) return obs.year <= ind.obsoleteAfter
  return CURRENT_REFERENCE_YEAR - obs.year >= 5
}

export function isProvisional(obs: Observation, indicator?: Indicator): boolean {
  const ind = indicator ?? indicatorById.get(obs.indicatorId)
  return obs.status === 'provisional' || Boolean(ind?.provisional)
}

export function formatNumber(value: number, decimals = 1): string {
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

export function formatValue(obs: Observation, decimals?: number): string {
  const ind = indicatorById.get(obs.indicatorId)
  const d = decimals ?? ind?.decimalsRecommended ?? 1
  return formatNumber(obs.value, d)
}

export function formatYearRange(years: number[]): string {
  if (years.length === 0) return '—'
  if (years.length === 1) return String(years[0])
  return `${years[0]} – ${years[years.length - 1]}`
}

export function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(d)
}

export interface ComparisonResult {
  indicator: Indicator
  year: number
  a: Observation | null
  b: Observation | null
  absoluteDiff: number | null
  relativeDiff: number | null
}

export function compareRegions(
  indicatorId: string,
  year: number,
  regionA: string,
  regionB: string,
): ComparisonResult | null {
  const indicator = indicatorById.get(indicatorId)
  if (!indicator) return null
  const a = getObservation(indicatorId, regionA, year) ?? null
  const b = getObservation(indicatorId, regionB, year) ?? null
  const absoluteDiff = a && b ? b.value - a.value : null
  const relativeDiff = a && b && a.value !== 0 ? ((b.value - a.value) / Math.abs(a.value)) * 100 : null
  return { indicator, year, a, b, absoluteDiff, relativeDiff }
}

export function getSourceForObservation(obs: Observation): Source | undefined {
  return sourceById.get(obs.sourceId)
}

export function getObservationSourceUrl(obs: Observation): string {
  return obs.sourceUrl ?? sourceById.get(obs.sourceId)?.url ?? '#'
}
