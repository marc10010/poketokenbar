# Spec: Hoenn, la tercera región

Estado: **aprobada** con todas las propuestas de la sección 4 tal como están
escritas (H1–H10). Desarrolla la fase 4 de
[spec-ramas-y-cola](spec-ramas-y-cola.md) (sección 2, decisiones H1–H4), que
ponía como condición tener Kanto y Johto terminadas. Lo están: las dos ligas
ganadas, 16 medallas y 214/251 registradas. Lo que queda son 12 salvajes, 19
evoluciones y 6 legendarios, es decir, rellenar huecos sin ningún objetivo
nuevo.

---

## 1. Alcance

| | Hoy | Con Hoenn |
|---|---|---|
| Especies | 251 | 386 (+135, #252–#386) |
| Regiones | 2 | 3 |
| Gimnasios | 16 | 24 |
| Ligas | 2 | 3 |
| Zonas | 32 | ~50 (+~18, a agrupar a mano) |
| Hitos legendarios | 11 | 21 (+10) |

Los sprites no cuestan nada: `SpriteStore` usa los GIF de Black/White, que
llegan hasta el #649.

---

## 2. Lo que el código da por hecho y deja de ser verdad

El spec anterior decía que los generadores estaban "parametrizados por rango
de dex". **No lo están**: hay dos regiones cableadas en datos, generadores y
modelo.

| Dónde | Qué asume | Qué rompe con Hoenn |
|---|---|---|
| `generate_pokedex.mjs`, `generate_zones.mjs` | `MAX_DEX = 251`, `generation: id <= 151 ? 1 : 2` | Gen 3 saldría como Gen 2 |
| `generate_zones.mjs` | `GEN12` filtra a red…crystal | Ninguna zona de Hoenn |
| `Pokemon.homeRegion` | `generation == 1 ? "Kanto" : "Johto"` | Torchic sería de Johto |
| `GameStore.transfer(to:)` | `previous = gymCatalog.regions.first` | El barco a Hoenn pediría especies **de Kanto**, no de Johto |
| `GameStore.isOpen(region:)` | fallback `wonIDs.contains("johto")` | Cualquier región sin liga quedaría abierta al ganar Johto |
| `LeagueReward` | enum `kanto`/`johto`/`champion` | No hay forma de decir "abre Hoenn" |
| `collectionBonus` | `/ 251.0` | Ver H2 |
| UI (Pokédex, caja, métricas, HUD) | "/251", selector "Kanto / Johto / Las dos" | Textos y filtros incompletos |
| `GameRules.starterByRegion` | dos entradas | Hoenn sin inicial |
| `TrainerRank` | 5 rangos, Campeón a 16 medallas | Sin rango para 17–24 |

La sección 5 convierte esto en una PR de refactor **sin contenido nuevo**, que
deja el juego exactamente igual con dos regiones y lista para N.

---

## 3. El contenido

### A. Pokédex

`generate_pokedex.mjs` con `MAX_DEX = 386` y la generación leída de
`pokemon-species.generation`. Los tipos ya son los modernos: el dex actual
trae Hada en Clefairy, Marill o Snubbull, y `generate_typechart.mjs` ya
incluye `fairy`. **H3 deja de ser una decisión**: Gardevoir sale
Psíquico/Hada, igual que hoy Clefairy sale Hada.

**Dos preevoluciones de Gen 3 rebasan líneas de Johto**: Azurill (#298) pasa a
ser la base de Marill y Azumarill, y Wynaut (#360) la de Wobbuffet. Como la
familia se identifica por `baseFormID`, esto toca partidas existentes (la tuya
tiene Marill y Wobbuffet en la caja, con 6 y 1 victorias contra sus líneas).
Ver H7.

Ninguna de las dos se encuentra en Johto, así que la regla de rescate de #55
sigue sacando a Marill y Wobbuffet en sus zonas de Johto (forma de la región,
base que no vive allí). Comprobado contra PokeAPI: Azurill no tiene ningún
encuentro en Rubí, Zafiro ni Esmeralda; Wynaut sí, en 3 áreas.

### B. Zonas

`generate_zones.mjs` gana un filtro de versiones por región (`ruby`,
`sapphire`, `emerald` para Hoenn) y reglas de agrupación nuevas. Comprobado:
PokeAPI tiene encuentros de Rubí, Zafiro y Esmeralda (Zigzagoon, 13 áreas). La
agrupación es a mano, como en Kanto y Johto: rutas por tramos y las
mazmorras con nombre propio (Bosque Petalia, Túnel Fervegal, Monte Cenizo,
Cueva Granito, Torre Cielo…). Objetivo: unas 18 zonas, el tamaño de Johto.

La HP sigue la curva de profundidad de
[spec-zona-como-unidad](spec-zona-como-unidad.md) (Z7: "Hoenn se añade detrás
y sigue subiendo sola"):

| Profundidad | HP de un salvaje |
|---|---|
| 32 (última de Johto hoy) | 359.982 |
| 33 (primera de Hoenn) | 381.401 |
| 40 | 571.595 |
| 45 | 763.121 |
| 50 | 1.018.822 |

Ver H8 sobre si esa pendiente aguanta.

### C. Gimnasios

A mano en `gyms.json`. La HP sigue la rampa de hoy (+~29k por gimnasio:
Pewter 500k, Blackthorn 935k).

| # | Líder | Ciudad | Tipo | Estrella | HP |
|---|---|---|---|---|---|
| 17 | Roxanne | Ciudad Férrica | Roca | Nosepass | 965k–1,03M |
| 18 | Brawly | Pueblo Azuliza | Lucha | Hariyama | 995k–1,06M |
| 19 | Wattson | Ciudad Malvalona | Eléctrico | Manectric | 1,02M–1,08M |
| 20 | Flannery | Pueblo Lavacalda | Fuego | Torkoal | 1,05M–1,11M |
| 21 | Norman | Ciudad Petalia | Normal | Slaking | 1,08M–1,14M |
| 22 | Winona | Ciudad Arborada | Volador | Altaria | 1,11M–1,17M |
| 23 | Tate y Liza | Ciudad Algaria | Psíquico | Solrock | 1,14M–1,20M |
| 24 | Juan o Wallace | Ciudad Arrecípolis | Agua | Kingdra o Milotic | 1,17M–1,23M |

El 24 depende de H5.

### D. Alto Mando de Hoenn

24 medallas, en Hoenn. Sigue la rampa de las ligas: Kanto va de 0,82M a 1,4M y
Johto de 1,3M a 2,2M.

| Miembro | Tipo | Estrella | HP |
|---|---|---|---|
| Sidney | Siniestro | Absol | 2,3M–2,5M |
| Phoebe | Fantasma | Dusclops | 2,4M–2,6M |
| Glacia | Hielo | Walrein | 2,5M–2,7M |
| Drake | Dragón | Salamence | 2,6M–2,8M |
| Steven o Wallace | Acero o Agua | Metagross o Milotic | 2,9M–3,1M |

### E. Hitos legendarios

Diez nuevos, siguiendo la rampa de hoy (+220k por hito; el último, Mew, está
en 3,7M–3,95M):

| Hito | Lugar | Requisito propuesto |
|---|---|---|
| Regirock, Regice, Registeel | Ruinas Desierto, Cueva Insular, Tumba Antigua | Zona abierta |
| Latias, Latios | Isla Sur | Zona abierta |
| Kyogre, Groudon | Cueva Abisal | 20 medallas |
| Rayquaza | Torre Cielo | Liga de Hoenn |
| Jirachi, Deoxys | Isla Origen | Especies registradas, como Mew |

### F. Inicial

Torchic (#255), por coherencia con Charmander y Cyndaquil. Llega con el barco,
como los anteriores.

---

## 4. Decisiones abiertas

**H1 — ¿Solo Hoenn?** Propuesta: **sí**. Sinnoh no entra hasta que Hoenn esté
jugada.

**H2 — El bonus de colección.** Hoy es `registradas / 251 × 3`, con techo +3.
Si el denominador pasa a 386, abrir Hoenn **te baja el daño de golpe**: con tus
214, de +2,56 a +1,66. "Sobre lo desbloqueado", que proponía el spec anterior,
tampoco lo evita, porque al abrir Hoenn lo desbloqueado ya es 386.
Propuesta: **cada especie vale lo mismo para siempre** (3/251 = +0,012) y el
techo crece con la Pokédex (3 × 386/251 = +4,61). Abrir una región nunca
quita nada, y el bonus no se mueve el día que llega Hoenn.

**H3 — Tabla de tipos.** Resuelta (ver 3.A): ya es la moderna, con Hada.

**H4 — Umbrales de evolución.** Propuesta: **se mantienen**. La Pokédex es una
meta larga.

**H5 — ¿Rubí/Zafiro o Esmeralda?** En R/Z, Wallace es el líder 8 y Steven el
campeón; en Esmeralda, Juan es el líder y Wallace el campeón. Propuesta:
**R/Z** (Wallace en el gimnasio, Steven con Metagross de campeón), porque
Metagross Acero/Psíquico obliga a cubrir tipos de forma distinta a Red y a
Lance. Las zonas usan las tres versiones de todas formas.

**H6 — ¿A quién pasa el título de Campeón?** Hoy lo da la Liga de Johto y abre
Cueva Celeste y Monte Plateado. Propuesta: el título pasa a la **Liga de
Hoenn**, y esas dos zonas cambian su requisito de `champion` a "Liga de Johto
ganada". Así nadie pierde nada: quien ya las tenía las sigue teniendo, y
Mewtwo y Mew no se mueven.

**H7 — Migración de Azurill y Wynaut.** Al regenerar, las líneas de Marill y
Wobbuffet cambian de `baseFormID`. Propuesta: subir `schemaVersion` y
reescribir `familyDefeats` (183 → 298, 202 → 360). La caja no se toca: agrupa
leyendo la Pokédex en cada render. Test con una partida de antes de la
migración. Snapshot de tu `state.json` antes de instalar.

**H8 — ¿La pendiente de HP aguanta?** Con r = 1,0595 y 18 zonas, el último
salvaje de Hoenn (profundidad 50) tiene 2,8 veces la vida del último de Johto,
y el daño máximo contra salvajes solo sube de ~5,5 a ~7,1 por token (por H2).
Tokens por salvaje en la última zona: de ~65k a ~143k. Propuesta: **mantener la curva** y medirlo
jugando, igual que se hizo con Kanto y Johto. Si pesa, se baja r solo a partir
de la profundidad 33, sin tocar las zonas ya jugadas.

**H9 — ¿Qué pide el barco a Hoenn?** Propuesta: lo mismo que el de Johto.
Ganar la Liga de Johto y tener **70 especies de Johto** registradas
(`regionTransferSpecies`). Tienes 71, así que se te abriría el día que salga.

**H10 — Rangos de entrenador.** Hoy hay 5, con Campeón a 16 medallas, y los
rangos abren los tiers de rareza (`requiredRank`). Propuesta: **no tocar los
cinco** y añadir uno, "Maestro", a 24 medallas, sin efecto en los tiers.

---

## 5. Plan de PRs

Cada una se puede mergear sola y deja el juego jugable.

1. **N regiones sin contenido nuevo.** `homeRegion` sale de los datos.
   `LeagueReward` pasa a guardar la región que abre, sin enum cerrado.
   `transfer(to:)` usa la región **anterior** a la de destino, no la primera.
   Se quita el fallback `"johto"`. Bonus de colección según H2. UI sin "/251"
   ni selectores fijos. Tests: un catálogo de 3 regiones de mentira donde el
   barco a la tercera cuenta especies de la segunda (rojo-verde con el
   `regions.first` de hoy).
2. **Pokédex hasta 386 y migración H7.** Generador, regeneración, migración y
   su test. La Pokédex enseña 386, pero Hoenn no aparece todavía porque no
   tiene zonas.
3. **Zonas de Hoenn.** Generador por región, reglas de agrupación y el README
   con la tabla nueva.
4. **Gimnasios, liga, hitos, inicial y rango.** JSON a mano, `LeagueReward` de
   Johto pasa a abrir Hoenn, el título pasa a Hoenn (H6) y Torchic.
5. **Documentación y capturas.**

Desde #58 los gimnasios solo avanzan cazando en su región, así que con tres
regiones abiertas no hay que tocar nada más ahí.

---

## 6. Fuera de alcance

- Sinnoh y siguientes.
- Mecánicas de Gen 3 que no existen en el juego: habilidades, naturalezas,
  concursos, bayas, formas de Castform y Deoxys.
- La segunda evolución de Wurmple (Silcoon o Cascoon) y Shedinja: se tratan
  como las ramas de hoy, con `BranchRules`, sin lógica especial. Si alguna no
  encaja, se decide en la PR 2.
