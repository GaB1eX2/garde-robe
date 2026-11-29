// Écran Tenues : liste, filtres, tri, détail d'une tenue.
import * as db from './db.js';
import { h, vider, icone, ouvrirPanneau, confirmer, toast, puces, vignette, etatVide, rafraichir } from './ui.js';
import { LIBELLES, pluriel } from './format.js';
import { aujourdhuiISO } from './calculs.js';
import { remplacementArticle } from './vue-garde-robe.js';
import { ouvrirEditeurPort } from './vue-journal.js';
import { oublierPhoto } from './images.js';

const etat = { saison: null, occasion: null, tri: 'date' };

export async function afficher(conteneur) {
  const [tenues, journal, articles, parfums] = await Promise.all([db.tous('tenues'), db.tous('journal'), db.tous('articles'), db.tous('parfums')]);
  const ports = (id) => journal.filter((j) => j.tenueId === id).length;
  const parfumParId = new Map(parfums.map((p) => [p.id, p]));

  conteneur.append(h('header', { class: 'entete' },
    h('h1', {}, 'Tenues'),
    h('a', { class: 'bouton-icone', href: '#/journal', 'aria-label': 'Journal', title: 'Journal' }, icone('calendrier')),
    h('a', { class: 'bouton-icone rond', href: '#/composer', 'aria-label': 'Composer une tenue', title: 'Composer une tenue' }, icone('plus'))));

  conteneur.append(h('div', { class: 'ligne-boutons' },
    h('a', { class: 'bouton secondaire', href: '#/journal' }, icone('calendrier', 20), 'Journal'),
    h('button', { type: 'button', class: 'bouton secondaire', onclick: () => ouvrirEditeurPort({ date: aujourdhuiISO(), articleIds: [] }) }, 'Porté aujourd\'hui')));

  if (!tenues.length) {
    conteneur.append(etatVide('Aucune tenue',
      articles.length ? 'Compose ta première tenue : choisis un haut, un bas, des chaussures, et un parfum si tu veux.' : 'Ajoute d\'abord des vêtements dans ta garde-robe, puis compose tes tenues ici.',
      h('a', { class: 'bouton principal', href: articles.length ? '#/composer' : '#/garde-robe' }, articles.length ? 'Composer une tenue' : 'Aller à la garde-robe')));
    return;
  }

  const grille = h('div', { class: 'grille-tenues' });
  const pSaison = puces(Object.entries(LIBELLES.saison), etat.saison, { multiple: false, onChange: (v) => { etat.saison = v; dessiner(); } });
  const pOccasion = puces(Object.entries(LIBELLES.occasion), etat.occasion, { multiple: false, onChange: (v) => { etat.occasion = v; dessiner(); } });
  const pTri = puces([['date', 'Récentes'], ['ports', 'Plus portées']], etat.tri, { multiple: false, onChange: (v) => { etat.tri = v || 'date'; pTri.definir(etat.tri); dessiner(); } });
  conteneur.append(
    h('div', { class: 'puces' }, ...pTri.element.childNodes, h('span', { class: 'puces-sep' }), ...pSaison.element.childNodes),
    pOccasion.element,
    grille);

  function dessiner() {
    vider(grille);
    const liste = tenues
      .filter((t) => (!etat.saison || (t.saisons || []).includes(etat.saison)) && (!etat.occasion || (t.occasions || []).includes(etat.occasion)))
      .sort((a, b) => (etat.tri === 'ports' ? ports(b.id) - ports(a.id) : 0) || Number(!!b.favori) - Number(!!a.favori) || (b.modifieLe || '').localeCompare(a.modifieLe || ''));
    if (!liste.length) grille.append(h('p', { class: 'aide', style: { gridColumn: '1 / -1' } }, 'Aucune tenue ne correspond à ces filtres.'));
    for (const t of liste) {
      const parfum = parfumParId.get(t.parfumId);
      const v = vignette(t.vignetteId, { alt: t.nom });
      if (t.favori) v.append(h('span', { class: 'favori', 'aria-label': 'Favori' }, icone('coeur', 16)));
      grille.append(h('button', { type: 'button', class: 'tuile', onclick: () => ouvrirTenue(t, { articles, parfum, ports: ports(t.id) }) },
        v, h('span', { class: 'nom' }, t.nom),
        h('span', { class: 'detail' }, [parfum ? parfum.nom : null, pluriel(ports(t.id), 'port')].filter(Boolean).join(' · '))));
    }
  }
  dessiner();
}

function ouvrirTenue(t, { articles, parfum, ports }) {
  const parId = new Map(articles.map((a) => [a.id, a]));
  const p = t.pieces || {};
  const pieces = [p.veste, p.haut, p.bas, p.chaussures, ...(p.accessoires || [])].map((id) => parId.get(id)).filter(Boolean);
  const panneau = ouvrirPanneau({
    titre: t.nom,
    plein: true,
    contenu: [
      vignette(t.vignetteId, { alt: t.nom }),
      h('div', { class: 'chiffres' },
        h('div', { class: 'chiffre' }, h('strong', {}, String(ports)), h('span', {}, 'ports')),
        h('div', { class: 'chiffre' }, h('strong', {}, parfum ? parfum.nom : '—'), h('span', {}, 'parfum'))),
      h('ul', { class: 'liste' }, pieces.map((a) => h('li', {}, h('div', { class: 'ligne-liste' },
        vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) }),
        h('span', { class: 'texte' }, h('strong', {}, a.nom), h('small', {}, LIBELLES.categorie[a.categorie] + (a.statut !== 'propre' ? ' · ' + LIBELLES.statut[a.statut] : ''))))))),
      h('div', { class: 'ligne-boutons', style: { marginTop: '12px' } },
        h('button', { type: 'button', class: 'bouton secondaire', onclick: async () => {
          await db.ecrire('tenues', { ...t, favori: !t.favori });
          panneau.fermer();
          toast(t.favori ? 'Retirée des favoris' : 'Ajoutée aux favoris');
          rafraichir();
        } }, t.favori ? 'Retirer des favoris' : 'Favori'),
        h('a', { class: 'bouton secondaire', href: '#/composer/' + encodeURIComponent(t.id) }, 'Modifier')),
      h('button', { type: 'button', class: 'bouton danger plein', style: { marginTop: '10px' }, onclick: async () => {
        const ok = await confirmer({ titre: 'Supprimer cette tenue ?', message: 'Les vêtements restent dans ta garde-robe et les ports passés restent dans le journal.', bouton: 'Supprimer', danger: true });
        if (!ok) return;
        const ops = [{ store: 'tenues', supprimer: t.id }];
        if (t.vignetteId) { ops.push({ store: 'photos', supprimer: t.vignetteId }); oublierPhoto(t.vignetteId); }
        await db.ecrireLot(ops);
        panneau.fermer();
        toast('Tenue supprimée');
        rafraichir();
      } }, 'Supprimer'),
    ],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: () => {
      ouvrirEditeurPort({ date: aujourdhuiISO(), tenueId: t.id, articleIds: pieces.map((a) => a.id), parfumId: t.parfumId });
    } }, 'Je la porte aujourd\'hui')],
  });
}

