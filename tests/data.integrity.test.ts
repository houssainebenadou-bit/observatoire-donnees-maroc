import { describe, expect, it } from 'vitest'
import {
  CURRENT_REFERENCE_YEAR,
  dataset,
  formatNumber,
  getAvailableYears,
  getIndicators,
  getObservation,
  getRegionalSnapshot,
  getSeries,
  indicatorById,
  isStale,
  regionById,
  sourceById,
} from '../src/lib/data'

const ALLOWED_HOSTS = new Set([
  'hcp.ma', 'www.hcp.ma', 'tilesbis.rgphapps.ma',
  'data.worldbank.org', 'api.worldbank.org', 'github.com', 'raw.githubusercontent.com',
])

describe('Intégrité des données', () => {
  it('contient exactement 12 régions et 9 thèmes', () => {
    expect(dataset.regions).toHaveLength(12)
    expect(dataset.themes).toHaveLength(9)
    expect(new Set(dataset.regions.map((r) => r.id)).size).toBe(12)
    expect(new Set(dataset.themes.map((t) => t.id)).size).toBe(9)
  })

  it('chaque indicateur possède une définition, une unité, des limites et une source vérifiable', () => {
    for (const ind of dataset.indicators) {
      expect(ind.label.length).toBeGreaterThan(3)
      expect(ind.unit.length).toBeGreaterThanOrEqual(1)
      expect(ind.definition.length).toBeGreaterThan(20)
      expect(ind.limitations.length).toBeGreaterThan(20)
      const source = sourceById.get(ind.sourceId)
      expect(source, `source manquante pour ${ind.id}`).toBeDefined()
      expect(ind.sourceUrl.startsWith('https://')).toBe(true)
      expect(ALLOWED_HOSTS.has(new URL(ind.sourceUrl).hostname)).toBe(true)
      expect(ALLOWED_HOSTS.has(new URL(source!.url).hostname)).toBe(true)
    }
  })

  it('n’a aucune observation dupliquée et toutes les références sont valides', () => {
    const keys = new Set<string>()
    for (const o of dataset.observations) {
      const key = `${o.indicatorId}|${o.geoId}|${o.year}`
      expect(keys.has(key), `doublon : ${key}`).toBe(false)
      keys.add(key)
      expect(indicatorById.has(o.indicatorId)).toBe(true)
      expect(sourceById.has(o.sourceId)).toBe(true)
      expect(o.geoId === 'MA' || regionById.has(o.geoId)).toBe(true)
      expect(Number.isFinite(o.value)).toBe(true)
      const ind = indicatorById.get(o.indicatorId)!
      expect(o.scope).toBe(ind.scope)
      expect(o.unit).toBe(ind.unit)
      expect(o.sourceId).toBe(ind.sourceId)
    }
  })

  it('ne substitue jamais une donnée nationale à une donnée régionale manquante', () => {
    // Le HCP agrège les 3 régions du sud pour l'emploi : aucune valeur individuelle ne doit exister
    for (const indId of ['reg_taux_activite', 'reg_taux_chomage']) {
      for (const rid of ['MA-10', 'MA-11', 'MA-12']) {
        expect(getObservation(indId, rid, 2024)).toBeUndefined()
      }
    }
    // Pêche côtière : 3 régions sans façade maritime
    for (const rid of ['MA-03', 'MA-05', 'MA-08']) {
      expect(getObservation('reg_debarquements_peche', rid, 2024)).toBeUndefined()
    }
    // Climat : aucun indicateur régional
    expect(getIndicators({ theme: 'climat', scope: 'regional' })).toHaveLength(0)
    const snapshot = getRegionalSnapshot('reg_taux_chomage', 2024)
    expect(snapshot.size).toBe(9)
    expect(snapshot.has('MA-10')).toBe(false)
  })

  it('conserve les valeurs exactes publiées par le HCP', () => {
    expect(getObservation('nat_hcp_population', 'MA', 2024)?.value).toBe(36828330)
    expect(getObservation('reg_population_legale', 'MA-06', 2024)?.value).toBe(7688967)
    expect(getObservation('reg_pib_par_habitant', 'MA-12', 2024)?.value).toBe(92904)
    expect(getObservation('nat_hcp_croissance_pib', 'MA', 2024)?.value).toBe(4.4)
    expect(getObservation('nat_hcp_chomage', 'MA', 2024)?.value).toBe(13.3)
    expect(getObservation('reg_nuitees_touristiques', 'MA-07', 2024)?.value).toBe(11728)
  })

  it('signale les données anciennes et les séries courtes', () => {
    const nutrition = getObservation('reg_retard_croissance_2018', 'MA-05', 2018)!
    expect(isStale(nutrition)).toBe(true)
    expect(CURRENT_REFERENCE_YEAR - nutrition.year).toBeGreaterThanOrEqual(5)
    expect(getSeries('reg_retard_croissance_2018', 'MA-05')).toHaveLength(1)
    expect(getAvailableYears('reg_taux_chomage', 'regional')).toEqual([2020, 2023, 2024])
    expect(formatNumber(36828330, 0)).toBe('36 828 330')
  })
})
