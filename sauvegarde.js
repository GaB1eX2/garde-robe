// Export et import des sauvegardes. Logique pure, sans DOM.

export const FORMAT_VERSION = 1;
export const TABLES = ['articles', 'parfums', 'tenues', 'journal', 'factures', 'photos', 'fichiers', 'reglages'];
// Champs binaires (ArrayBuffer) à convertir en base64
const CHAMPS_BINAIRES = { photos: ['vignette', 'grande'], fichiers: ['donnees'] };

export function bufferVersBase64(buffer) {
  const octets = new Uint8Array(buffer);
  let binaire = '';
  const bloc = 0x8000;
  for (let i = 0; i < octets.length; i += bloc) {
    binaire += String.fromCharCode.apply(null, octets.subarray(i, i + bloc));
  }
  return btoa(binaire);
}

export function base64VersBuffer(b64) {
  const binaire = atob(b64);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets.buffer;
}

// donnees : { articles: [...], photos: [{..., vignette: ArrayBuffer}], reglages: [{...}] ... }
export function construireSauvegarde(donnees, date = new Date().toISOString()) {
  const sortie = { application: 'garde-robe', formatVersion: FORMAT_VERSION, date, tables: {} };
  for (const table of TABLES) {
    const lignes = donnees[table] || [];
    const champs = CHAMPS_BINAIRES[table] || [];
    sortie.tables[table] = lignes.map((l) => {
      if (!champs.length) return l;
      const copie = { ...l };
      for (const c of champs) if (copie[c]) copie[c] = { base64: bufferVersBase64(copie[c]) };
      return copie;
    });
  }
  return sortie;
}

export function nomFichierSauvegarde(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `garde-robe-sauvegarde-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`;
}

// Vérifie le format. Renvoie { ok, erreur?, resume }
export function validerSauvegarde(obj) {
  if (!obj || typeof obj !== 'object') return { ok: false, erreur: "Ce fichier n'est pas une sauvegarde lisible." };
  if (obj.application !== 'garde-robe' || typeof obj.formatVersion !== 'number' || !obj.tables) {
    return { ok: false, erreur: "Ce fichier n'est pas une sauvegarde de Garde-robe." };
  }
  if (obj.formatVersion > FORMAT_VERSION) {
    return { ok: false, erreur: "Cette sauvegarde vient d'une version plus récente de l'app. Mets l'app à jour d'abord." };
  }
  for (const t of TABLES) {
    if (obj.tables[t] !== undefined && !Array.isArray(obj.tables[t])) return { ok: false, erreur: `Table « ${t} » invalide.` };
    for (const l of obj.tables[t] || []) {
      if (!l || typeof l.id !== 'string') return { ok: false, erreur: `Un enregistrement de « ${t} » n'a pas d'identifiant.` };
    }
  }
  const n = (t) => (obj.tables[t] || []).length;
  return {
    ok: true,
    resume: { date: obj.date, articles: n('articles'), parfums: n('parfums'), tenues: n('tenues'), ports: n('journal'), photos: n('photos'), factures: n('factures') },
  };
}

// Reconvertit le base64 en ArrayBuffer. Renvoie { articles: [...], ... }
export function lireSauvegarde(obj) {
  const res = {};
  for (const table of TABLES) {
    const champs = CHAMPS_BINAIRES[table] || [];
    res[table] = (obj.tables[table] || []).map((l) => {
      if (!champs.length) return { ...l };
      const copie = { ...l };
      for (const c of champs) if (copie[c] && typeof copie[c].base64 === 'string') copie[c] = base64VersBuffer(copie[c].base64);
      return copie;
    });
  }
  return res;
}

// Fusion par id : le modifieLe le plus récent l'emporte. Renvoie la liste à écrire.
export function fusionnerTable(existants, entrants) {
  const parId = new Map(existants.map((e) => [e.id, e]));
  const aEcrire = [];
  for (const e of entrants) {
    const actuel = parId.get(e.id);
    if (!actuel || (e.modifieLe || '') > (actuel.modifieLe || '')) aEcrire.push(e);
  }
  return aEcrire;
}
