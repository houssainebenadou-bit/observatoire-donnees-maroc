import {
  formatNumber,
  getLatestObservation,
  sourceById,
} from '../lib/data'
import type { PageId } from '../types'
import { StatusBadges } from '../components/Ui'

export function HomeView({ onNavigate, onOpenIndicator }: {
  onNavigate: (page: PageId) => void
  onOpenIndicator: (id: string) => void
}) {
  const kpis = [
    {
      indicatorId: 'nat_hcp_population',
      label: 'Population légale du Royaume',
      hint: 'RGPH 2024 · au 1er septembre 2024',
    },
    {
      indicatorId: 'nat_hcp_pib',
      label: 'PIB national à prix courants',
      hint: 'Comptes régionaux 2024 · semi-définitif',
    },
    {
      indicatorId: 'nat_hcp_chomage',
      label: 'Taux de chômage national',
      hint: 'HCP · Enquête nationale sur l’emploi',
    },
    {
      indicatorId: 'nat_hcp_nuitees',
      label: 'Nuitées en établissements classés',
      hint: 'Ministère du Tourisme · via HCP',
    },
  ]

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-inner">
          <div className="hero-eyebrow">Données publiques officielles · 12 régions</div>
          <h1 id="hero-title">Comprendre le Maroc <em>par les chiffres</em></h1>
          <p className="hero-lead">
            Un observatoire interactif et vérifiable : population, emploi, éducation, santé, climat, eau,
            agriculture, tourisme et économie. Chaque statistique affiche sa valeur, son unité, son année
            et un lien direct vers sa source officielle. Aucune donnée n'est inventée ni estimée.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => onNavigate('carte')}>
              Explorer la carte des régions
            </button>
            <button type="button" className="btn btn-outline-light" onClick={() => onNavigate('sources')}>
              Vérifier les sources et la méthode
            </button>
          </div>

          <div className="hero-kpis" aria-label="Chiffres clés nationaux">
            {kpis.map((k) => {
              const obs = getLatestObservation(k.indicatorId, 'MA')
              if (!obs) return null
              const src = sourceById.get(obs.sourceId)
              return (
                <div className="kpi" key={k.indicatorId}>
                  <div className="kpi-label">{k.label}</div>
                  <div className="kpi-value num">{formatNumber(obs.value, obs.indicatorId.includes('chomage') ? 1 : 0)}</div>
                  <div className="kpi-unit">{obs.unit} · {obs.year}</div>
                  <div className="kpi-meta">
                    <a href={obs.sourceUrl ?? src?.url ?? '#'} target="_blank" rel="noopener noreferrer">
                      {src?.organization ?? 'Source officielle'} ↗
                    </a>
                  </div>
                  <div className="kpi-meta">{k.hint}</div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="explore-title">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">Explorer</div>
              <h2 className="section-title" id="explore-title">Quatre façons de lire les données</h2>
              <p className="section-sub">
                Chaque vue s'appuie sur le même jeu de données structuré, documenté et contrôlé automatiquement.
              </p>
            </div>
          </div>
          <div className="grid-2">
            <button type="button" className="card feature-card" onClick={() => onNavigate('carte')}>
              <span className="feature-num">01</span>
              <h3>Carte interactive des 12 régions</h3>
              <p>
                Sélectionnez une région sur les limites officielles du RGPH 2024 et consultez ses indicateurs
                avec l'année, l'unité et le lien de la source. Les valeurs absentes sont explicitement signalées.
              </p>
            </button>
            <button type="button" className="card feature-card" onClick={() => onNavigate('tableau-de-bord')}>
              <span className="feature-num">02</span>
              <h3>Tableau de bord et graphiques</h3>
              <p>
                Filtrez par thème, périmètre (régional ou national), indicateur et année. Classez les régions,
                suivez les séries temporelles disponibles et vérifiez chaque valeur dans le tableau détaillé.
              </p>
            </button>
            <button type="button" className="card feature-card" onClick={() => onNavigate('comparaison')}>
              <span className="feature-num">03</span>
              <h3>Comparaison de deux régions</h3>
              <p>
                Mettez en regard deux régions sur un indicateur et une année, avec écart calculé uniquement
                lorsque les deux valeurs officielles existent réellement.
              </p>
            </button>
            <button type="button" className="card feature-card" onClick={() => onNavigate('indicateurs')}>
              <span className="feature-num">04</span>
              <h3>Fiches d'indicateurs</h3>
              <p>
                Recherchez un indicateur, lisez sa définition, son évolution, sa source exacte et les limites
                qui empêchent certaines interprétations.
              </p>
            </button>
          </div>
        </div>
      </section>

      <section className="section section-alt" aria-labelledby="integrity-title">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">Rigueur des données</div>
              <h2 className="section-title" id="integrity-title">Ce que garantit cet observatoire</h2>
            </div>
          </div>
          <div className="grid-3">
            <div className="card card-pad">
              <h3 className="card-title">Sources vérifiables</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Haut-Commissariat au Plan (RGPH 2024, Comptes régionaux 2024, annuaires statistiques),
                ministères marocains et Banque mondiale. Les fichiers originaux et leurs empreintes SHA-256
                sont conservés dans le dépôt.
              </p>
            </div>
            <div className="card card-pad">
              <h3 className="card-title">Aucune valeur inventée</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Quand une donnée régionale n'est pas publiée (par exemple l'emploi détaillé des trois régions
                du sud ou le climat régional), l'interface affiche « Donnée non disponible » sans jamais
                substituer une moyenne nationale.
              </p>
            </div>
            <div className="card card-pad">
              <h3 className="card-title">Transparence des limites</h3>
              <p className="card-desc" style={{ marginTop: 8 }}>
                Données semi-définitives 2024, enquêtes anciennes (2018), estimations modélisées de la Banque
                mondiale : chaque statut est affiché et expliqué sur la fiche de l'indicateur.
              </p>
            </div>
          </div>
          <div style={{ marginTop: 26, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-subtle" onClick={() => onOpenIndicator('reg_population_legale')}>
              Voir la fiche « Population légale »
            </button>
            <button type="button" className="btn btn-subtle" onClick={() => onOpenIndicator('reg_taux_chomage')}>
              Voir la fiche « Taux de chômage régional »
            </button>
            <button type="button" className="btn btn-subtle" onClick={() => onNavigate('sources')}>
              Consulter la méthode de collecte
            </button>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="spotlight-title">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">À la une</div>
              <h2 className="section-title" id="spotlight-title">Trois lectures qui éclairent les territoires</h2>
            </div>
          </div>
          <div className="grid-3">
            {[
              {
                id: 'reg_pib_par_habitant',
                title: 'Disparités régionales de richesse',
                text: 'Le PIB par habitant varie fortement entre les régions, de Marrakech-Safi à Dakhla-Oued Ed-Dahab (Comptes régionaux 2024, semi-définitifs).',
              },
              {
                id: 'reg_nuitees_touristiques',
                title: 'Concentration de l’activité touristique',
                text: 'Les nuitées en établissements classés se concentrent dans quelques régions, avec une couverture limitée à l’hébergement classé.',
              },
              {
                id: 'reg_habitants_par_medecin',
                title: 'Densité médicale par région',
                text: 'Ratio calculé à partir de deux publications officielles du HCP : population légale 2024 et effectif de médecins 2024.',
              },
            ].map((item) => {
              const obs = getLatestObservation(item.id, 'MA-06')
              return (
                <button key={item.id} type="button" className="card feature-card" onClick={() => onOpenIndicator(item.id)}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                  {obs && (
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Casablanca-Settat : <strong className="num">{formatNumber(obs.value, obs.indicatorId.includes('medecin') ? 0 : 0)}</strong> {obs.unit} ({obs.year}) ·
                      Voir la fiche →
                    </div>
                  )}
                  {obs && <StatusBadges obs={obs} />}
                </button>
              )
            })}
          </div>
        </div>
      </section>
    </>
  )
}
