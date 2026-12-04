#!/usr/bin/env node
// Genera Sources/PokeTokenBarCore/Resources/zones.json.
//
// Los encuentros salen de PokeAPI (`/pokemon/{id}/encounters`), y cada región
// lee solo las versiones de sus juegos. El agrupamiento de áreas a zonas
// jugables SÍ es nuestro: la API da cientos de áreas, demasiadas para ser
// zonas de un juego, así que se agrupan con las reglas de abajo y se revisan
// a mano.

import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const API = "https://pokeapi.co/api/v2";
const MAX_DEX = 386;
const GEN12 = new Set(["red", "blue", "yellow", "gold", "silver", "crystal"]);
const RSE = new Set(["ruby", "sapphire", "emerald"]);
const OUT = resolve(import.meta.dirname, "../Sources/PokeTokenBarCore/Resources/zones.json");
const DEX = resolve(import.meta.dirname, "../Sources/PokeTokenBarCore/Resources/pokedex.json");

// Área -> zona. El orden importa: gana la primera regla que casa, así que las
// específicas van antes que las rutas genéricas.
const RULES = [
  [/ruins-of-alph/, "ruinas-alfa"],
  [/union-cave/, "cueva-union"],
  [/national-park/, "parque-nacional"],
  [/dark-cave/, "cueva-oscura"],
  [/ice-path/, "senda-helada"],
  [/burned-tower/, "torre-quemada"],
  [/(tin-tower|bell-tower)/, "torre-campana"],
  [/whirl-islands/, "islas-remolino"],
  [/mt-mortar|mount-mortar/, "monte-mortar"],
  [/slowpoke-well/, "pozo-slowpoke"],
  [/lake-of-rage/, "lago-colera"],
  // Las rutas se parten por tramos: en una sola zona, Johto entero entraba de
  // golpe con 0 medallas (111 especies) y la puerta no gateaba nada.
  [/^johto-route-(29|30|31|32|33|34)\b/, "rutas-johto-sur"],
  [/^johto-route-(35|36|37|38|39)\b/, "rutas-johto-centro"],
  [/^johto-route-(4[0-5])\b/, "rutas-johto-costa"],
  [/^johto-route-(4[6-8])\b/, "rutas-johto-norte"],
  [/^(new-bark|cherrygrove|violet)/, "rutas-johto-sur"],
  [/^(azalea|goldenrod|ecruteak)/, "rutas-johto-centro"],
  [/^(olivine|cianwood|mahogany|blackthorn)/, "rutas-johto-costa"],
  [/roaming-johto/, "rutas-johto-norte"],
  [/^johto-/, "rutas-johto-centro"],

  [/viridian-forest/, "bosque-verde"],
  [/mt-moon|mount-moon/, "monte-moon"],
  [/rock-tunnel/, "tunel-roca"],
  [/power-plant/, "central-electrica"],
  [/safari-zone/, "zona-safari"],
  [/seafoam/, "islas-espuma"],
  [/cerulean-cave/, "cueva-celeste"],
  [/victory-road/, "calle-victoria"],
  [/pokemon-mansion|pokemon-tower|silph-co|rocket/, "guaridas"],
  [/digletts-cave/, "cueva-diglett"],
  [/dragons-den/, "guarida-dragon"],
  [/ilex-forest/, "bosque-encinar"],
  [/sprout-tower/, "torre-hojalata"],
  [/tohjo-falls/, "catarata-tohjo"],
  [/mt-silver|mount-silver/, "monte-plateado"],
  [/saffron-city-fighting-dojo|prize-corner|celadon-mansion|cinnabar-lab|silph/, "guaridas"],
  [/roaming-johto/, "rutas-johto"],
  // Ciudades y muelles: son puntos de pesca y surf de su región, así que caen
  // con sus rutas en vez de inventarse una zona por ciudad.
  [/^kanto-route-([1-9]|1[0-2])\b/, "rutas-kanto-sur"],
  [/^kanto-route-(1[3-9]|2[0-8])\b/, "rutas-kanto-norte"],
  [/^(pallet|viridian|pewter|cerulean|vermilion)/, "rutas-kanto-sur"],
  [/^(celadon|fuchsia|saffron|cinnabar)/, "rutas-kanto-norte"],
  [/^kanto-/, "rutas-kanto-sur"],
];

// Hoenn va aparte porque sus áreas chocan con las de Kanto (`safari-zone`,
// `victory-road`). Las rutas se parten por tramos, como en Johto.
const HOENN_RULES = [
  [/^petalburg-woods/, "bosque-petalia"],
  [/^granite-cave/, "cueva-granito"],
  [/^new-mauville/, "nueva-malvalona"],
  [/^meteor-falls/, "cascada-meteoro"],
  [/^(fiery-path|jagged-pass|magma-hideout|team-magma-hideout)/, "monte-cenizo"],
  [/^mt-pyre/, "monte-pirico"],
  [/^hoenn-safari-zone/, "zona-safari-hoenn"],
  [/^shoal-cave/, "cueva-cardumen"],
  [/^(seafloor-cavern|team-aqua-hideout)/, "cueva-abisal"],
  [/^(cave-of-origin|marine-cave|terra-cave)/, "cueva-ancestral"],
  [/^sky-pillar/, "torre-cielo"],
  [/^hoenn-victory-road/, "calle-victoria-hoenn"],
  [/^(hoenn-route-111-|mirage-tower|desert-underpass|desert-ruins|rustboro-city)/, "desierto"],
  [/^(hoenn-route-10[1-4]-|petalburg-city)/, "rutas-hoenn-sur"],
  [/^(hoenn-route-(110|116|117)-|rusturf-tunnel)/, "rutas-hoenn-centro"],
  [/^hoenn-route-11[2-5]-/, "rutas-hoenn-norte"],
  [/^(hoenn-route-(11[89]|12[013])-|ancient-tomb|fortree-city)/, "rutas-hoenn-este"],
  [/^(hoenn-route-10[5-9]-|dewford|slateport|abandoned-ship)/, "mar-hoenn-sur"],
  [/^(hoenn-route-(122|12[4-9]|13[0-4])-|lilycove|mossdeep|pacifidlog|ever-grande|sootopolis|southern-island|roaming-hoenn|island-cave)/, "mar-hoenn-este"],
];

// Regalos, eventos y extras de Esmeralda que no son sitios de caza: Mew,
// Lugia, Ho-Oh o Deoxys de evento, los iniciales de Johto del profesor, el
// huevo de Wynaut o el Frente Batalla.
const HOENN_IGNORED = /^(birth-island|faraway-island|navel-rock|hoenn-pokecenter|littleroot-town|lavaridge-town|mirage-island|hoenn-altering-cave|hoenn-battle-frontier|artisan-cave)/;

// En Rubí y Zafiro, Azurill solo sale de huevo. Sin esto sería la única base
// de Hoenn sin zona, así que va donde aparece Marill al llegar.
const EXTRA = { "rutas-hoenn-sur": [298] };

// Metadatos de cada zona: región y con qué se abre.
const ZONES = {
  "rutas-johto-sur":    { name: "Rutas del sur de Johto",  region: "johto", unlock: { region: "johto" } },
  "rutas-johto-centro": { name: "Rutas centrales de Johto", region: "johto", unlock: { region: "johto", medals: 10 } },
  "rutas-johto-costa":  { name: "Rutas de la costa",        region: "johto", unlock: { region: "johto", medals: 12 } },
  "rutas-johto-norte":  { name: "Rutas del norte de Johto", region: "johto", unlock: { region: "johto", medals: 14 } },
  "cueva-union":       { name: "Cueva Unión",      region: "johto", unlock: { region: "johto" } },
  "parque-nacional":   { name: "Parque Nacional",  region: "johto", unlock: { region: "johto", medals: 10 } },
  "pozo-slowpoke":     { name: "Pozo Slowpoke",    region: "johto", unlock: { region: "johto", medals: 10 } },
  "ruinas-alfa":       { name: "Ruinas Alfa",      region: "johto", unlock: { region: "johto", medals: 11 } },
  "cueva-oscura":      { name: "Cueva Oscura",     region: "johto", unlock: { region: "johto", medals: 12 } },
  "monte-mortar":      { name: "Monte Mortar",     region: "johto", unlock: { region: "johto", medals: 13 } },
  "lago-colera":       { name: "Lago de la Furia", region: "johto", unlock: { region: "johto", medals: 14 } },
  "senda-helada":      { name: "Senda Helada",     region: "johto", unlock: { region: "johto", medals: 15 } },
  "torre-quemada":     { name: "Torre Quemada",    region: "johto", unlock: { region: "johto", medals: 16 } },
  "torre-campana":     { name: "Torre Campana",    region: "johto", unlock: { region: "johto", medals: 16 } },
  "islas-remolino":    { name: "Islas Remolino",   region: "johto", unlock: { region: "johto", medals: 16 } },

  "bosque-encinar":    { name: "Bosque Encinar",   region: "johto", unlock: { region: "johto" } },
  "torre-hojalata":    { name: "Torre Hojalata",   region: "johto", unlock: { region: "johto" } },
  "catarata-tohjo":    { name: "Catarata Tohjo",   region: "johto", unlock: { region: "johto", medals: 16 } },
  "guarida-dragon":    { name: "Guarida Dragón",   region: "johto", unlock: { region: "johto", medals: 16 } },
  // `region: johto` solo las ordena detrás de Johto y delante de Hoenn.
  "monte-plateado":    { name: "Monte Plateado",   region: "kanto", unlock: { region: "johto", champion: true } },
  "cueva-diglett":     { name: "Cueva Diglett",    region: "kanto", unlock: { medals: 2 } },
  "rutas-kanto-sur":   { name: "Rutas del sur de Kanto",  region: "kanto", unlock: { medals: 0 } },
  "rutas-kanto-norte": { name: "Rutas del norte de Kanto", region: "kanto", unlock: { medals: 6 } },
  "bosque-verde":      { name: "Bosque Verde",     region: "kanto", unlock: { medals: 1 } },
  "monte-moon":        { name: "Monte Moon",       region: "kanto", unlock: { medals: 2 } },
  "tunel-roca":        { name: "Túnel Roca",       region: "kanto", unlock: { medals: 3 } },
  "guaridas":          { name: "Edificios y guaridas", region: "kanto", unlock: { medals: 4 } },
  "central-electrica": { name: "Central Eléctrica", region: "kanto", unlock: { medals: 5 } },
  "zona-safari":       { name: "Zona Safari",      region: "kanto", unlock: { medals: 6 } },
  "islas-espuma":      { name: "Islas Espuma",     region: "kanto", unlock: { medals: 7 } },
  "calle-victoria":    { name: "Calle Victoria",   region: "kanto", unlock: { medals: 8 } },
  "cueva-celeste":     { name: "Cueva Celeste",    region: "kanto", unlock: { region: "johto", champion: true } },

  // Se llega con 16 medallas, y cada gimnasio de Hoenn abre lo que hay
  // después de él en la historia de Rubí y Zafiro.
  "rutas-hoenn-sur":      { name: "Rutas del sur de Hoenn",   region: "hoenn", unlock: { region: "hoenn", medals: 16 } },
  "bosque-petalia":       { name: "Bosque Petalia",           region: "hoenn", unlock: { region: "hoenn", medals: 16 } },
  "cueva-granito":        { name: "Cueva Granito",            region: "hoenn", unlock: { region: "hoenn", medals: 17 } },
  "rutas-hoenn-centro":   { name: "Rutas centrales de Hoenn", region: "hoenn", unlock: { region: "hoenn", medals: 18 } },
  "rutas-hoenn-norte":    { name: "Rutas del norte de Hoenn", region: "hoenn", unlock: { region: "hoenn", medals: 19 } },
  "nueva-malvalona":      { name: "Nueva Malvalona",          region: "hoenn", unlock: { region: "hoenn", medals: 19 } },
  "cascada-meteoro":      { name: "Cascada Meteoro",          region: "hoenn", unlock: { region: "hoenn", medals: 19 } },
  "monte-cenizo":         { name: "Monte Cenizo",             region: "hoenn", unlock: { region: "hoenn", medals: 19 } },
  "desierto":             { name: "Desierto",                 region: "hoenn", unlock: { region: "hoenn", medals: 20 } },
  "rutas-hoenn-este":     { name: "Rutas del este de Hoenn",  region: "hoenn", unlock: { region: "hoenn", medals: 21 } },
  "mar-hoenn-sur":        { name: "Mar del sur de Hoenn",     region: "hoenn", unlock: { region: "hoenn", medals: 21 } },
  "monte-pirico":         { name: "Monte Pírico",             region: "hoenn", unlock: { region: "hoenn", medals: 22 } },
  "zona-safari-hoenn":    { name: "Zona Safari de Hoenn",     region: "hoenn", unlock: { region: "hoenn", medals: 22 } },
  "mar-hoenn-este":       { name: "Mar del este de Hoenn",    region: "hoenn", unlock: { region: "hoenn", medals: 23 } },
  "cueva-cardumen":       { name: "Cueva Cardumen",           region: "hoenn", unlock: { region: "hoenn", medals: 23 } },
  "cueva-abisal":         { name: "Cueva Abisal",             region: "hoenn", unlock: { region: "hoenn", medals: 23 } },
  "cueva-ancestral":      { name: "Cueva Ancestral",          region: "hoenn", unlock: { region: "hoenn", medals: 24 } },
  "torre-cielo":          { name: "Torre Cielo",              region: "hoenn", unlock: { region: "hoenn", medals: 24 } },
  "calle-victoria-hoenn": { name: "Calle Victoria de Hoenn",  region: "hoenn", unlock: { region: "hoenn", medals: 24 } },
};

async function get(url, attempt = 0) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } catch (err) {
    if (attempt >= 4) return null;
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    return get(url, attempt + 1);
  }
}

function zoneFor(area, rules) {
  for (const [pattern, zone] of rules) {
    if (pattern.test(area)) return zone;
  }
  return null;
}

const dex = JSON.parse(readFileSync(DEX, "utf8")).pokemon;
const byID = new Map(dex.map((p) => [p.id, p]));

const members = new Map(Object.keys(ZONES).map((id) => [id, new Set()]));
const unassigned = [];
const unknownAreas = new Set();

const ids = Array.from({ length: MAX_DEX }, (_, i) => i + 1);
let cursor = 0;
await Promise.all(
  Array.from({ length: 14 }, async () => {
    while (cursor < ids.length) {
      const id = ids[cursor++];
      const data = await get(`${API}/pokemon/${id}/encounters`);
      if (!data) continue;
      // Área -> reglas de su región, según en qué juegos sale el encuentro.
      const areas = new Map();
      for (const entry of data) {
        const area = entry.location_area.name;
        const versions = entry.version_details.map((v) => v.version.name);
        if (versions.some((v) => GEN12.has(v))) areas.set(area, RULES);
        else if (versions.some((v) => RSE.has(v)) && !HOENN_IGNORED.test(area)) areas.set(area, HOENN_RULES);
      }
      if (areas.size === 0) {
        // Sin encuentro salvaje: casi todas son formas evolucionadas, que se
        // consiguen evolucionando. Se anotan igual para la red de seguridad.
        unassigned.push(id);
        continue;
      }
      let placed = false;
      for (const [area, rules] of areas) {
        const zone = zoneFor(area, rules);
        if (zone) {
          members.get(zone).add(id);
          placed = true;
        } else {
          unknownAreas.add(area);
        }
      }
      if (!placed) unassigned.push(id);
    }
  })
);

const extra = new Set(Object.values(EXTRA).flat());
for (const [zone, species] of Object.entries(EXTRA)) {
  for (const id of species) members.get(zone).add(id);
}

const zones = Object.entries(ZONES).map(([id, meta]) => ({
  id,
  name: meta.name,
  region: meta.region,
  unlock: meta.unlock,
  species: [...members.get(id)].sort((a, b) => a - b),
}));

const payload = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: "PokeAPI /pokemon/{id}/encounters: Kanto y Johto de rojo a cristal, Hoenn de rubí, zafiro y esmeralda",
  note: "El agrupamiento de áreas a zonas es curado; los encuentros son de la API.",
  zones,
  /// Especies sin zona: aparecen en cualquiera con probabilidad de tier raro.
  unassigned: [...new Set(unassigned)].filter((id) => !extra.has(id)).sort((a, b) => a - b),
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(payload, null, 1) + "\n");

const err = process.stderr;
err.write(`escrito ${OUT}\n`);
for (const zone of zones) {
  err.write(`  ${zone.id.padEnd(18)} ${String(zone.species.length).padStart(3)} especies · ${JSON.stringify(zone.unlock)}\n`);
}
err.write(`\nsin zona: ${payload.unassigned.length}`);
const bases = payload.unassigned.filter((id) => byID.get(id)?.stage === 0);
err.write(` (formas base, o sea inalcanzables sin la red: ${bases.length} -> ${bases.join(",")})\n`);
if (unknownAreas.size) {
  err.write(`\náreas sin regla (${unknownAreas.size}):\n  ${[...unknownAreas].sort().join("\n  ")}\n`);
}
