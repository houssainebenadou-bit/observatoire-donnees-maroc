import { useState } from 'react'
import type { PageId } from '../types'
import { BrandMark } from './Ui'

const NAV: { id: PageId; label: string; hash: string }[] = [
  { id: 'accueil', label: 'Accueil', hash: '#/' },
  { id: 'carte', label: 'Carte des régions', hash: '#/carte' },
  { id: 'tableau-de-bord', label: 'Tableau de bord', hash: '#/tableau-de-bord' },
  { id: 'comparaison', label: 'Comparaison', hash: '#/comparaison' },
  { id: 'indicateurs', label: 'Indicateurs', hash: '#/indicateurs' },
  { id: 'sources', label: 'Sources et méthode', hash: '#/sources' },
]

export function Header({ page, onNavigate }: { page: PageId; onNavigate: (page: PageId) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="site-header">
      <div className="container header-inner">
        <a
          className="brand"
          href="#/"
          onClick={(e) => {
            e.preventDefault()
            onNavigate('accueil')
            setOpen(false)
          }}
        >
          <BrandMark />
          <span className="brand-text">
            <span className="brand-title">Observatoire des données du Maroc</span>
            <span className="brand-sub">Données publiques vérifiables</span>
          </span>
        </a>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Fermer le menu' : 'Menu'}
        </button>
        <nav id="site-nav" className={`site-nav ${open ? 'open' : ''}`} aria-label="Navigation principale">
          {NAV.map((item) => (
            <a
              key={item.id}
              href={item.hash}
              className="nav-link"
              aria-current={page === item.id ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault()
                onNavigate(item.id)
                setOpen(false)
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  )
}
