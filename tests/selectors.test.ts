import { describe, expect, it } from 'vitest'
import {
  compareRegions,
  getIndicators,
  getObservation,
  getSeries,
} from '../src/lib/data'

describe('Filtres, recherche et comparaison', () => {
  it('filtre par thème, périmètre et recherche textuelle', () => {
    const chomage = getIndicators({ query: 'chômage' })
    expect(chomage.some((i) => i.id === 'reg_taux_chomage')).toBe(true)
    expect(chomage.some((i) => i.id === 'nat_chomage')).toBe(true)

    const onlyRegional = getIndicators({ query: 'chômage', scope: 'regional' })
    expect(onlyRegional).toHaveLength(1)
    expect(onlyRegional[0].id).toBe('reg_taux_chomage')

    const santeRegionale = getIndicators({ theme: 'sante', scope: 'regional' })
    expect(santeRegionale.length).toBeGreaterThanOrEqual(3)
    expect(santeRegionale.every((i) => i.theme === 'sante' && i.scope === 'regional')).toBe(true)

    expect(getIndicators({ query: 'mot-qui-nexiste-pas-xyz' })).toHaveLength(0)
  })

  it('compare deux régions et calcule un écart uniquement si les deux valeurs existent', () => {
    const ok = compareRegions('reg_pib_par_habitant', 2024, 'MA-06', 'MA-07')!
    expect(ok.a?.value).toBe(67859)
    expect(ok.b?.value).toBe(28692)
    expect(ok.absoluteDiff).toBe(28692 - 67859)
    expect(ok.relativeDiff).toBeCloseTo(((28692 - 67859) / 67859) * 100, 5)

    const missing = compareRegions('reg_taux_chomage', 2024, 'MA-06', 'MA-10')!
    expect(missing.a?.value).toBe(15)
    expect(missing.b).toBeNull()
    expect(missing.absoluteDiff).toBeNull()
    expect(missing.relativeDiff).toBeNull()
  })

  it('renvoie les séries dans l’ordre chronologique sans interpolation', () => {
    const series = getSeries('reg_taux_chomage', 'MA-01')
    expect(series.map((s) => s.year)).toEqual([2020, 2023, 2024])
    expect(series.map((s) => s.value)).toEqual([10.4, 10.1, 10.2])
    expect(getObservation('reg_taux_chomage', 'MA-01', 2021)).toBeUndefined()
    expect(getObservation('reg_taux_chomage', 'MA-01', 2022)).toBeUndefined()
  })
})
