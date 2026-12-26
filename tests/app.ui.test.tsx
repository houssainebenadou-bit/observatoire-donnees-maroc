import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import App from '../src/App'
import { dataset } from '../src/lib/data'
import geoRaw from '../public/regions-2024.geojson?raw'

const GEOJSON = JSON.parse(geoRaw)

beforeEach(() => {
  window.location.hash = '#/'
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => GEOJSON,
  })))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function clickNav(label: string) {
  const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
  fireEvent.click(within(nav).getByRole('link', { name: label }))
}

describe('Interface de l’Observatoire', () => {
  it('affiche la page d’accueil avec un chiffre clé sourcé', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Comprendre le Maroc/i)
    expect(screen.getByText(/36.828.330/)).toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: /Haut-Commissariat au Plan/i })
    expect(links.length).toBeGreaterThan(0)
    expect(links[0]).toHaveAttribute('href', expect.stringContaining('https://'))
  })

  it('affiche les 12 régions sur la carte et signale les données régionales absentes', async () => {
    render(<App />)
    clickNav('Carte des régions')
    const map = await screen.findByRole('img', { name: /Carte interactive des 12 régions du Maroc/i })
    expect(map.querySelectorAll('path.map-region')).toHaveLength(12)

    fireEvent.change(screen.getByLabelText('Indicateur cartographié'), {
      target: { value: 'reg_taux_chomage' },
    })
    const missingRegion = screen.getByRole('button', {
      name: /Guelmim-Oued Noun : Donnée non disponible/i,
    })
    expect(missingRegion).toBeInTheDocument()
    fireEvent.click(missingRegion)
    expect(screen.getByRole('complementary', { name: /Indicateurs de la région sélectionnée/i }))
      .toHaveTextContent('Donnée non disponible')
  })

  it('applique les filtres du tableau de bord et affiche les données manquantes', () => {
    render(<App />)
    clickNav('Tableau de bord')
    fireEvent.change(screen.getByLabelText('Thème'), { target: { value: 'emploi' } })
    fireEvent.change(screen.getByLabelText('Indicateur'), { target: { value: 'reg_taux_chomage' } })
    fireEvent.change(screen.getByLabelText('Année'), { target: { value: '2024' } })
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(13) // en-tête + 12 régions
    expect(within(table).getAllByText('Donnée non disponible')).toHaveLength(3)
  })

  it('recherche un indicateur et ouvre sa fiche détaillée', () => {
    render(<App />)
    clickNav('Indicateurs')
    fireEvent.change(screen.getByLabelText('Recherche'), { target: { value: 'eau potable' } })
    expect(screen.getAllByRole('button', { name: /Ouvrir la fiche/i })).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /Production d'eau potable/i }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("Production d'eau potable")
    expect(screen.getByText(/Dernière année publiée : 2023/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ouvrir la source officielle/i }))
      .toHaveAttribute('href', expect.stringContaining('https://hcp.ma'))
  })

  it('compare deux régions et gère l’absence de valeur', () => {
    render(<App />)
    clickNav('Comparaison')
    expect(screen.getAllByText(/67\s*859/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/28\s*692/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Écart B − A/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Indicateur'), { target: { value: 'reg_taux_chomage' } })
    fireEvent.change(screen.getByLabelText('Région B'), { target: { value: 'MA-10' } })
    expect(screen.getByText(/Écart non calculable/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Donnée non disponible/).length).toBeGreaterThan(0)
  })

  it('présente toutes les sources officielles et la méthode', () => {
    render(<App />)
    clickNav('Sources et méthode')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sources et méthode')
    for (const src of dataset.sources) {
      expect(screen.getByRole('heading', { name: src.title })).toBeInTheDocument()
    }
    expect(screen.getByText(/Ce que ces données ne permettent pas de conclure/i)).toBeInTheDocument()
  })
})
