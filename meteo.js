// Météo du jour avec Open-Meteo (gratuit, sans clé). Seule exception à « rien ne quitte le téléphone » :
// le nom de la ville (recherche) puis une position arrondie à ~10 km sont envoyés à Open-Meteo.
// Les fonctions « lire… » et « conditions » sont pures et testées ; « charger… » font les requêtes.

const URL_PREVISION = 'https://api.open-meteo.com/v1/forecast';
const URL_VILLES = 'https://geocoding-api.open-meteo.com/v1/search';

// Position arrondie au dixième de degré (~10 km) : assez pour la météo, sans adresse précise
export const arrondir = (x) => Math.round(x * 10) / 10;

export function urlPrevision(lat, lon) {
  const p = new URLSearchParams({
    latitude: String(arrondir(lat)), longitude: String(arrondir(lon)),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code',
    timezone: 'auto', forecast_days: '1',
  });
  return `${URL_PREVISION}?${p}`;
}

// Réponse Open-Meteo → { date, tmin, tmax, pluie (%), code }
export function lirePrevision(json) {
  const d = json && json.daily;
  if (!d || !Array.isArray(d.time) || !d.time.length) throw new Error('Réponse météo inattendue');
  const val = (k) => (Array.isArray(d[k]) && typeof d[k][0] === 'number' ? d[k][0] : null);
  const tmax = val('temperature_2m_max');
  const tmin = val('temperature_2m_min');
  if (tmax === null || tmin === null) throw new Error('Températures absentes');
  return { date: d.time[0], tmin, tmax, pluie: val('precipitation_probability_max') ?? 0, code: val('weather_code') ?? 0 };
}

export function lireVilles(json) {
  return ((json && json.results) || []).map((r) => ({
    nom: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    lat: arrondir(r.latitude), lon: arrondir(r.longitude),
  }));
}

// Codes météo WMO → libellé court
export function libelleTemps(code) {
  if (code === 0) return 'Soleil';
  if (code <= 3) return 'Nuageux';
  if (code === 45 || code === 48) return 'Brouillard';
  if (code >= 51 && code <= 57) return 'Bruine';
  if (code >= 61 && code <= 67) return 'Pluie';
  if (code >= 71 && code <= 77) return 'Neige';
  if (code >= 80 && code <= 82) return 'Averses';
  if (code >= 85 && code <= 86) return 'Averses de neige';
  if (code >= 95) return 'Orage';
  return '';
}

// Ce que la météo implique pour s'habiller
export function conditions(meteo) {
  if (!meteo) return null;
  const precipitation = (meteo.code >= 51 && meteo.code <= 67) || (meteo.code >= 80 && meteo.code <= 82) || meteo.code >= 95;
  const neige = (meteo.code >= 71 && meteo.code <= 77) || meteo.code === 85 || meteo.code === 86;
  return {
    chaud: meteo.tmax >= 25,
    doux: meteo.tmax >= 20,
    frais: meteo.tmax < 15 || meteo.tmin < 7,
    froid: meteo.tmax < 9,
    pluie: precipitation || meteo.pluie >= 50,
    neige,
  };
}

export function resumeMeteo(meteo) {
  if (!meteo) return '';
  const r = (x) => Math.round(x);
  return [libelleTemps(meteo.code), `${r(meteo.tmin)}° / ${r(meteo.tmax)}°`, meteo.pluie ? `pluie ${r(meteo.pluie)} %` : null].filter(Boolean).join(' · ');
}

// ---------- Requêtes ----------

export async function chercherVille(nom) {
  const p = new URLSearchParams({ name: nom, count: '5', language: 'fr', format: 'json' });
  const rep = await fetch(`${URL_VILLES}?${p}`);
  if (!rep.ok) throw new Error('Recherche de ville impossible (' + rep.status + ')');
  return lireVilles(await rep.json());
}

export async function chargerPrevision(lieu) {
  const rep = await fetch(urlPrevision(lieu.lat, lieu.lon));
  if (!rep.ok) throw new Error('Météo indisponible (' + rep.status + ')');
  return lirePrevision(await rep.json());
}
