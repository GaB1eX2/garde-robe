// Écran de premier lancement
import { h } from './ui.js';
import { ouvrirAideInstallation, estInstallee } from './app.js';

export async function afficher(conteneur) {
  conteneur.append(h('div', { class: 'accueil' },
    h('img', { src: 'icon-180.png', alt: '' }),
    h('h1', {}, 'Bienvenue'),
    h('p', {}, 'Importe ta garde-robe et tes parfums depuis ton Google Sheet, compose tes tenues et vois ce que te coûte chaque port. Tout reste sur ton téléphone.'),
    h('div', { class: 'pile-boutons' },
      h('a', { class: 'bouton principal', href: '#/importer' }, 'Importer mon Google Sheet (CSV)'),
      estInstallee() ? null : h('button', { type: 'button', class: 'bouton lien', onclick: ouvrirAideInstallation }, 'Comment installer l\'app'))));
}
