#!/usr/bin/env node
/**
 * Vérification navigateur réelle (Chromium/Chrome) de l'Observatoire des données du Maroc.
 *
 * Prérequis : serveur local démarré (`npm run dev`) et Chrome/Chromium installé
 * (ou variable d'environnement CHROME_PATH).
 * Usage : npm run check:e2e
 */

import { existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const BASE_URL = process.env.E2E_URL ?? 'http://127.0.0.1:5173/'
const CAPTURES = new URL('../docs/captures/', import.meta.url)
const capture = (name) => fileURLToPath(new URL(name, CAPTURES))

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  const found = candidates.find((p) => existsSync(p))
  if (!found) throw new Error('Chrome/Chromium introuvable : définir CHROME_PATH')
  return found
}

function assert(cond, message) {
  if (!cond) throw new Error(`ÉCHEC : ${message}`)
  console.log(`  ✓ ${message}`)
}

async function run() {
  mkdirSync(CAPTURES, { recursive: true })
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true, args: ['--no-sandbox'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
  const page = await context.newPage()
  const nav = page.getByRole('navigation', { name: 'Navigation principale' })
  const errors = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })

  try {
    console.log(`\nVérification navigateur : ${BASE_URL}`)

    // --- Accueil ---
    await page.goto(BASE_URL, { waitUntil: 'networkidle' })
    assert((await page.locator('h1').innerText()).includes('Comprendre le Maroc'), 'Page d’accueil : titre principal')
    assert((await page.locator('.kpi').count()) === 4, 'Accueil : 4 chiffres clés')
    const kpiText = await page.locator('.kpi').first().innerText()
    assert(/36.828.330/.test(kpiText), 'Accueil : population légale RGPH 2024 (36 828 330)')
    const homeLinks = await page.locator('.kpi a').evaluateAll((els) => els.map((a) => a.getAttribute('href')))
    assert(homeLinks.every((h) => h?.startsWith('https://')), 'Accueil : liens de sources HTTPS')
    await page.screenshot({ path: capture('accueil-desktop.png'), fullPage: true })

    // --- Carte ---
    await nav.getByRole('link', { name: 'Carte des régions' }).click()
    await page.locator('path.map-region').first().waitFor()
    assert((await page.locator('path.map-region').count()) === 12, 'Carte : 12 régions affichées')
    await page.locator('#map-indicator').selectOption('reg_taux_chomage')
    const missing = page.getByRole('button', { name: /Guelmim-Oued Noun : Donnée non disponible/ })
    assert(await missing.isVisible(), 'Carte : « Donnée non disponible » pour les régions du Sud (emploi)')
    await missing.click()
    assert((await page.locator('.region-panel').innerText()).includes('Donnée non disponible'), 'Carte : panneau régional sans substitution')
    await page.locator('path.map-region').first().focus()
    await page.keyboard.press('Enter')
    assert((await page.locator('.region-panel h2').innerText()).length > 3, 'Carte : sélection au clavier (Entrée)')
    await page.locator('#map-indicator').selectOption('reg_population_legale')
    assert((await page.locator('path.map-region.no-data').count()) === 0, 'Carte : population disponible pour les 12 régions')
    await page.mouse.move(5, 5)
    await page.screenshot({ path: capture('carte-desktop.png'), fullPage: true })

    // --- Tableau de bord : filtres + graphiques ---
    await nav.getByRole('link', { name: 'Tableau de bord' }).click()
    await page.locator('svg.recharts-surface').first().waitFor({ timeout: 10000 })
    assert((await page.locator('main').innerText()).includes('Une seule année disponible'), 'Tableau de bord : pas de courbe inventée pour une série à une seule année')
    await page.locator('#dash-theme').selectOption('emploi')
    await page.locator('#dash-indicator').selectOption('reg_taux_chomage')
    await page.locator('#dash-year').selectOption('2024')
    await page.locator('svg.recharts-surface').nth(1).waitFor({ timeout: 10000 })
    assert((await page.locator('svg.recharts-surface').count()) >= 2, 'Tableau de bord : graphiques Recharts rendus (classement + évolution)')
    assert((await page.locator('.data-table tbody tr').count()) === 12, 'Tableau de bord : 12 lignes régionales')
    assert((await page.locator('.data-table').innerText()).includes('Donnée non disponible'), 'Tableau de bord : valeurs manquantes signalées')
    await page.locator('#dash-scope').selectOption('national')
    assert((await page.locator('.data-table tbody tr').count()) === 1, 'Tableau de bord : filtre périmètre national')
    await page.locator('#dash-theme').selectOption('climat')
    assert((await page.locator('svg.recharts-surface').count()) >= 1, 'Tableau de bord : graphique de série temporelle (climat)')
    await page.screenshot({ path: capture('tableau-de-bord-desktop.png'), fullPage: true })

    // --- Comparaison ---
    await nav.getByRole('link', { name: 'Comparaison' }).click()
    assert((await page.locator('.compare-value').count()) === 2, 'Comparaison : deux valeurs régionales')
    assert((await page.locator('.compare-delta').innerText()).includes('Écart B − A'), 'Comparaison : écart calculé')
    await page.locator('#cmp-indicator').selectOption('reg_taux_chomage')
    await page.locator('#cmp-b').selectOption('MA-10')
    assert((await page.locator('.compare-delta').innerText()).includes('Écart non calculable'), 'Comparaison : écart non calculable si donnée absente')
    await page.screenshot({ path: capture('comparaison-desktop.png'), fullPage: true })

    // --- Recherche & fiche indicateur ---
    await nav.getByRole('link', { name: 'Indicateurs', exact: true }).click()
    await page.locator('#ind-search').fill('eau potable')
    assert((await page.locator('.indicator-card').count()) === 2, 'Recherche : filtre « eau potable »')
    await page.locator('.indicator-card', { hasText: "Production d'eau potable" }).click()
    const fiche = await page.locator('main').innerText()
    assert(fiche.includes("Production d'eau potable"), 'Fiche : titre')
    assert(fiche.includes('Dernière année publiée : 2023'), 'Fiche : limite sur donnée ancienne')
    assert(fiche.includes('Source exacte') || fiche.includes('Ouvrir la source officielle'), 'Fiche : source explicite')
    const srcHref = await page.getByRole('link', { name: /Ouvrir la source officielle/ }).getAttribute('href')
    assert(srcHref?.startsWith('https://hcp.ma'), 'Fiche : lien vers la source HCP')
    await page.screenshot({ path: capture('fiche-indicateur-desktop.png'), fullPage: true })

    // --- Sources & méthode ---
    await nav.getByRole('link', { name: 'Sources et méthode' }).click()
    assert((await page.locator('.source-card').count()) === 6, 'Sources : 6 sources documentées')
    const srcLinks = await page.locator('.source-card a').evaluateAll((els) => els.map((a) => a.getAttribute('href')))
    assert(srcLinks.every((h) => h?.startsWith('https://')), 'Sources : tous les liens sont HTTPS')
    await page.screenshot({ path: capture('sources-desktop.png'), fullPage: true })

    // --- Responsive téléphone (390 px) ---
    await page.setViewportSize({ width: 390, height: 844 })
    for (const [hash, label] of [['#/', 'accueil'], ['#/carte', 'carte'], ['#/tableau-de-bord', 'tableau de bord'], ['#/comparaison', 'comparaison'], ['#/indicateurs', 'indicateurs'], ['#/sources', 'sources']]) {
      await page.goto(`${BASE_URL}${hash}`, { waitUntil: 'networkidle' })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      assert(overflow <= 1, `Mobile 390px : aucun débordement horizontal (${label}, écart ${overflow}px)`)
    }
    await page.goto(`${BASE_URL}#/`, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Menu' }).click()
    assert(await page.getByRole('navigation', { name: 'Navigation principale' }).isVisible(), 'Mobile : menu accessible')
    await page.screenshot({ path: capture('accueil-mobile.png'), fullPage: true })
    await page.goto(`${BASE_URL}#/carte`, { waitUntil: 'networkidle' })
    await page.screenshot({ path: capture('carte-mobile.png'), fullPage: true })

    assert(errors.length === 0, `Aucune erreur console/JS (${errors.length})`)
    console.log('\nTOUTES LES VÉRIFICATIONS NAVIGATEUR SONT PASSÉES.\n')
  } finally {
    if (errors.length) console.error('Erreurs collectées :', errors)
    await browser.close()
  }
}

run().catch((e) => { console.error(e.message); process.exit(1) })
