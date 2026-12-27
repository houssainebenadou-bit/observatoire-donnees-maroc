import { useCallback, useEffect, useState } from 'react'
import { Header } from './components/Header'
import { dataset, formatDate } from './lib/data'
import type { PageId } from './types'
import { CompareView } from './views/CompareView'
import { DashboardView } from './views/DashboardView'
import { HomeView } from './views/HomeView'
import { IndicatorsView } from './views/IndicatorsView'
import { MapView } from './views/MapView'
import { SourcesView } from './views/SourcesView'

interface Route {
  page: PageId
  indicatorId: string | null
}

function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '').split('?')[0]
  if (clean.startsWith('indicateur/')) {
    return { page: 'indicateurs', indicatorId: decodeURIComponent(clean.slice('indicateur/'.length)) }
  }
  const valid: PageId[] = ['accueil', 'carte', 'tableau-de-bord', 'comparaison', 'indicateurs', 'sources']
  return { page: valid.includes(clean as PageId) ? (clean as PageId) : 'accueil', indicatorId: null }
}

function routeToHash(route: Route): string {
  if (route.page === 'indicateurs' && route.indicatorId) {
    return `#/indicateur/${encodeURIComponent(route.indicatorId)}`
  }
  return route.page === 'accueil' ? '#/' : `#/${route.page}`
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash))

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = useCallback((page: PageId) => {
    const next = { page, indicatorId: null }
    setRoute(next)
    window.location.hash = routeToHash(next)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const openIndicator = useCallback((id: string) => {
    const next = { page: 'indicateurs' as PageId, indicatorId: id }
    setRoute(next)
    window.location.hash = routeToHash(next)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  return (
    <>
      <a className="skip-link" href="#main-content">Aller au contenu principal</a>
      <Header page={route.page} onNavigate={go} />
      <main id="main-content" tabIndex={-1}>
        {route.page === 'accueil' && <HomeView onNavigate={go} onOpenIndicator={openIndicator} />}
        {route.page === 'carte' && (
          <MapView onOpenIndicator={openIndicator} onNavigate={go} />
        )}
        {route.page === 'tableau-de-bord' && <DashboardView onOpenIndicator={openIndicator} />}
        {route.page === 'comparaison' && <CompareView onOpenIndicator={openIndicator} />}
        {route.page === 'indicateurs' && (
          <IndicatorsView
            selectedIndicatorId={route.indicatorId}
            onSelectIndicator={(id) => (id ? openIndicator(id) : go('indicateurs'))}
          />
        )}
        {route.page === 'sources' && <SourcesView />}
      </main>
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <h2>Observatoire des données du Maroc</h2>
              <p>
                Projet indépendant de visualisation de données publiques officielles. Toutes les statistiques
                sont accompagnées de leur année, unité, source et lien vérifiable.
              </p>
            </div>
            <div>
              <h3>Navigation</h3>
              <ul>
                <li><a href="#/carte" onClick={(e) => { e.preventDefault(); go('carte') }}>Carte des 12 régions</a></li>
                <li><a href="#/tableau-de-bord" onClick={(e) => { e.preventDefault(); go('tableau-de-bord') }}>Tableau de bord</a></li>
                <li><a href="#/comparaison" onClick={(e) => { e.preventDefault(); go('comparaison') }}>Comparaison</a></li>
                <li><a href="#/indicateurs" onClick={(e) => { e.preventDefault(); go('indicateurs') }}>Catalogue d'indicateurs</a></li>
                <li><a href="#/sources" onClick={(e) => { e.preventDefault(); go('sources') }}>Sources et méthode</a></li>
              </ul>
            </div>
            <div>
              <h3>Sources principales</h3>
              <ul>
                <li><a href="https://www.hcp.ma/" target="_blank" rel="noopener noreferrer">Haut-Commissariat au Plan ↗</a></li>
                <li><a href="https://resultats2024.rgphapps.ma/" target="_blank" rel="noopener noreferrer">RGPH 2024 (HCP) ↗</a></li>
                <li><a href="https://api.worldbank.org/v2/country/MAR/indicator/SP.POP.TOTL?format=json" target="_blank" rel="noopener noreferrer">Banque mondiale — API WDI ↗</a></li>
              </ul>
            </div>
          </div>
          <div className="footer-bottom">
            <span>{dataset.meta.observationCount} observations vérifiées · {dataset.meta.sourceCount} sources officielles · Généré le {formatDate(dataset.meta.generatedAt)}</span>
            <span>Aucune collecte de données · Aucune clé API · Code ouvert</span>
          </div>
          <div className="footer-bottom footer-author">
            <span>
              © 2026 · Conçu par <strong>El Houssaine Benadou</strong>, développé avec l'assistance de l'IA sous sa direction
              {' · '}
              <a href="mailto:houssainebenadou@gmail.com">houssainebenadou@gmail.com</a>
              {' · '}
              <a href="https://github.com/houssainebenadou-bit" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
            </span>
          </div>
        </div>
      </footer>
    </>
  )
}
