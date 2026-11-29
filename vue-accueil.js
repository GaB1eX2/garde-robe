// Écran de premier lancement
import { h } from './ui.js';
import { ouvrirAideInstallation, estInstallee } from './app.js';

export async function afficher(conteneur) {
  conteneur.append(h('div', { class: 'accueil' },
    h('img', { src: 'icon-180.png', alt: '' }),
    h('h1', {}, 'Bienvenue'),
    h('p', {}, 'Range tes vêtements et tes parfums, compose tes tenues et vois ce que te coûte chaque port. Tout reste sur ton téléphone.'),
    h('div', { class: 'pile-boutons' },
      h('a', { class: 'bouton principal', href: '#/importer' }, 'Importer une facture'),
      h('a', { class: 'bouton secondaire', href: '#/garde-robe/nouveau' }, 'Ajouter un vêtement'),
      h('a', { class: 'bouton secondaire', href: '#/parfums/nouveau' }, 'Ajouter un parfum'),
      estInstallee() ? null : h('button', { type: 'button', class: 'bouton lien', onclick: ouvrirAideInstallation }, 'Comment installer l\'app'))));
}
