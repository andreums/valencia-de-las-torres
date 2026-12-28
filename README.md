# Réplica 3D de Valencia de las Torres (Badajoz, INE 06139)

Maqueta navegable del casco urbano hecha con datos reales. Visor en TypeScript, Vite y Three.js; preparación con Python y GDAL dentro de Docker.

**Pruébala:** <https://www.andresmartinezsoto.eu/valencia/>

Los datos de origen (`datos/`) no están en el repositorio. El visor arranca con lo ya preparado en `public/`: `npm install && npm run dev`.

## Arrancar

Requisitos: Node 22 o posterior y Docker en marcha.

```bash
npm install
npm run demo        # prepara los datos, compila y sirve en http://localhost:4173
npm run movil       # compila y sirve en la red local para abrirlo desde el móvil
npm run dev         # desarrollo; recoge al momento los cambios de ajustes
npm test            # comprobaciones de datos (necesita Docker y datos preparados)
```

La preparación se ejecuta sin red (`--network none`) y usa solo las capas locales. El visor no consulta Overpass, Catastro ni IGN al navegar.

## En el móvil

Con el móvil en la misma wifi que el ordenador, ejecuta `npm run movil` y abre la dirección `Network:` que muestra la terminal (añade `?vista=pie` para entrar andando). Abajo aparece el nombre de la calle por la que vas. `--host` expone la demo a cualquiera de esa red mientras el comando siga en marcha; úsalo solo en redes de confianza.

## Foto real

A pie, «Ver foto real» abre Google Street View en el mismo punto y rumbo, en otra pestaña o en la app de Maps. Es un enlace: no se descarga ni se incrusta nada de Google, cuyas condiciones no permiten mostrar sus servicios junto a un mapa ajeno. Necesita conexión y que Google tenga cobertura en ese punto.

## Controles

| Vista | Teclado y ratón | Táctil |
| --- | --- | --- |
| Aérea (norte arriba al cargar) | arrastrar gira, botón derecho desplaza, rueda acerca | un dedo gira, dos desplazan y acercan |
| A pie | WASD o flechas, Q/E o ←/→ giran, Mayús corre, arrastrar mira, doble clic captura el ratón | joystick para andar (cuanto más lo inclines, más rápido) y arrastrar para mirar; el botón «Correr» se activa y desactiva con un toque |

Parámetros de URL: `?vista=pie&x=…&z=…&rumbo=…&municipio=06139`.

## Juego: misiones y paseo libre

Al entrar se elige **«🎮 Misiones»** o **«🚶 Paseo libre»**; el botón «Misiones» sigue en la cabecera. **Personajes, diálogos e incidentes son ficticios**; los lugares son los del proyecto. Enlaces directos: `?mision=agua` (o `1`), `fotos`, `cabra`, `encargo`.

| Misión | Qué se hace |
|---|---|
| El agua que recuerda | Seguir la atarjea Callejón del Pilar arriba, desatascar la rejilla y volver al pilar |
| Tres fotos | Encontrar desde dónde se tomaron tres vistas y repetirlas |
| La cabra Lucera | De noche, seguir un cencerro, coger la cabra y devolverla |
| El encargo | En coche y contrarreloj: carretera, Parque de la Presa y Plaza de España |

| Acción | Teclado | Táctil | Mando |
|---|---|---|---|
| Hablar, coger, hacer foto | F | botón central | X |
| Ver las fotos | G | «📷 Foto» | RB |
| Conducir | WASD o flechas | pedales | gatillos |

En ⚙: sensibilidad, reducir el balanceo, voz leída, sonido, empezar de nuevo y paseo libre. El progreso se guarda por misión en el navegador. No se ofrecen en el visor (sus avisos son de pantalla). Cada misión está en `src/misiones/`; lo común, en `src/juego.ts`.

Recursos provisionales: las «fotos antiguas» son capturas de la propia escena en sepia; atarjea, rejilla, cabra y macetas son geometría dibujada por código; agua, cencerro, cigüeña y demás sonidos se sintetizan; la voz es la del navegador.

## Calles alisadas

El terreno del LiDAR (rejilla de 5 m) dejaba en las calles baches de más de un metro y peraltes de hasta el 52 %. Al cargar se suaviza bajo cada calle (`src/calzadas.ts`), sin tocar el cauce del arroyo. Es una corrección **aproximada**; `?llano=0` enseña el original.

## Descargar y preparar

Paso a paso:

```bash
# 1. Edificios: descarga con el navegador el ZIP BU y guárdalo en datos/fuentes/
#    (URL en manifest.json → edificios_descarga_oficial.url)
# 2. Preparar (convierte el GML con replica.py si hace falta)
npm run preparar
```

Alternativa automática: `scripts/descargar.sh 06139 'Valencia de las Torres'` descarga las tres capas en `datos/descarga-06139/` (probado). En macOS, `curl` no validó el certificado del Catastro; dentro de Docker sí.

Si falta Catastro u OSM, la preparación avisa, lo anota en `info.errores` y genera la escena con lo que hay. El terreno es imprescindible.

## Añadir otro municipio

```bash
scripts/descargar.sh 06000 'Nombre del municipio'     # capas en datos/descarga-06000/
# si falló Catastro: guarda el ZIP BU en datos/fuentes/, o indícalo con --zip-catastro /proyecto/datos/fuentes/archivo.zip
scripts/preparar.sh --paquete /proyecto/datos/descarga-06000
npm run dev   # http://localhost:5173/?municipio=06000
```

Si el paquete no trae `casco-urbano/`, se recorta solo (vías residenciales + 200 m). El recorte y la descarga se han probado con este municipio (mismo resultado que el paquete), **no con un segundo municipio**.

## Overture Maps (opcional)

```bash
scripts/overture.sh && npm run preparar
```

Añade dos cosas: **números de portal** (aparecen junto al nombre de la calle; direcciones `es/countrywide` vía OpenAddresses, CC-BY 4.0) y algunos **lugares** que OSM no tiene, marcados «sin verificar». De los lugares solo se aceptan los de origen Meta: otras fuentes situaban aquí empresas de Valencia capital o bancos que ya no existen. Edificios y calles de Overture no se usan: repiten datos del IGN y de OSM con menos detalle que el Catastro. [Atribución y licencias](https://docs.overturemaps.org/attribution/).

## Texturas

```bash
scripts/ortofoto.sh && npm run preparar
```

Descarga la ortofoto PNOA del IGN (0,35 m por píxel, CC-BY 4.0 con su mención) y la proyecta sobre tejados, suelo y calles (con un grano de firme generado, porque de cerca la foto se ve borrosa); el botón «Ver maqueta» vuelve a los colores planos. Las **fachadas son texturas generadas** en `src/fachadas.ts` (encalado, zócalo, rejas y puertas): **no reproducen las reales**. Ventanas y puertas solo aparecen en volúmenes de uso residencial. La foto tiene la inclinación y las sombras del vuelo, así que algún alero puede no casar con la huella.

## Ir a cualquier calle

- «Ir a calle…» lleva al centro de la calle elegida, mirando en su dirección.
- En la vista aérea, tocar un punto baja a la calle más cercana (hasta 60 m).
- A pie, tocar el suelo (hasta 90 m) camina hasta allí; se detiene si hay un muro en medio. El joystick o las teclas lo cancelan.

## Envolvente por niveles

Los edificios se construyen con Catastro INSPIRE BU (`Building` y `BuildingPart`, vinculados por `localId` sin `_partN`). El terreno y el origen son los de la escena.

- Para cada altura se unen las partes que la alcanzan; sus contornos son muros y la diferencia con el nivel superior es cubierta plana (provisional).
- Cada pieza conexa de un edificio se apoya en la cota más alta de su contorno. En pendiente parece más alta ladera abajo (hasta 5,2 m de desnivel bajo un cuerpo).
- Vértices y aristas a menos de 5 cm se consideran el mismo (precisión declarada: 0,1 m).
- Cero plantas: sin volumen. Sin dato de plantas: una planta de reserva. Sin partes: la huella con una planta. Ambas reservas se registran; en estos datos no se aplica ninguna.
- Tres edificios rurales cruzan el borde de la rejilla del terreno y quedan recortados (marcados en el IFC con `RecortadoPorElBordeDelTerreno`).
- Metros por planta: `"metrosPorPlanta"` en `config/06139.json` (3,2 por defecto).
- Los ajustes por ID siguen valiendo: el color se aplica a los muros de esa parte. `altura` se aplica al preparar, así que tras cambiarla hay que ejecutar `npm run preparar`.

```sh
npm run preparar   # regenerar
npm run movil      # visualizar: http://localhost:4173/
npm test           # probar (necesita Docker y uv)
```

Selector «Por niveles / Anterior» (o `?geometria=anterior`). `x`, `z` y `d` (distancia) centran la vista aérea:

- Manzana con cuerpos de una y dos plantas: `http://localhost:4173/?x=-3548&z=4425&d=90&foto=0`
- Escalones falsos corregidos en pendiente: `http://localhost:4173/?x=-3558&z=4561&d=45&foto=0`

## Vuelo virtual

El botón «Vuelo virtual» (o `?vuelo=1`) recorre el casco en algo más de un minuto: vista general, Plaza de España, una vuelta a la iglesia y las calles del Castillo. Tocar la pantalla o `Esc` lo para donde esté.

## Volar

«Volar» permite pilotar sobre el casco: joystick o `WASD` para avanzar y desplazarse, arrastrar para mirar, ▲▼ (o `Espacio` y `C`) para subir y bajar, «Correr» (o `Mayús`) para ir más rápido. No se baja por debajo de los tejados. «Aterrizar» deja a pie en ese punto, o en la calle más cercana; «Vista aérea» vuelve al mapa.

## Árboles

```sh
scripts/arboles.sh     # descarga OpenStreetMap y, si hay LAZ, detecta copas (uv)
npm run preparar       # fusiona y genera public/datos/06139/arboles.json
npm run movil          # visualizar
```

**LiDAR (manual):** el CNIG rechaza la descarga automatizada. En [LiDAR 3ª cobertura](https://centrodedescargas.cnig.es/CentroDescargas/lidar-tercera-cobertura) filtra por Municipio → Valencia de las Torres y guarda en `datos/fuentes/lidar/`: `PNOA-2023-EXT-{761,762}-{4255,4256}-H29-NPC02.laz` y `PNOA-2023-EXT-238-{4255,4256}-H30-NPC02.laz` (unos 181 MB; el casco está sobre el límite de huso). Luego repite los comandos. `datos/arboles-06139/lidar.json` indica la cobertura conseguida.

Selector «Árboles»: **OSM** (nodos e hileras), **+ inferidos** (copas LiDAR), **Ver origen** (azul OSM, ocre estimado en hilera, morado inferido, rojo ajustado) y sin árboles; también `?arboles=todos|origen|no`. Tocar un árbol muestra su procedencia.

Correcciones por ID en `public/ajustes/06139.json` (metros locales), seguidas de `npm run preparar`:

```json
"arboles": { "node/14318815868": { "x": -3362, "z": 4039, "altura": 8, "copa": 5 }, "way/1571661492/3": { "baja": true } }
```

Tamaños estimados, separación en hileras, radio de duplicado y umbrales de detección: `config/arboles.json`. Los ID de LiDAR salen de la coordenada; si cambias los umbrales pueden cambiar y la preparación avisa de los ajustes huérfanos.

Límites: OSM no verifica nada en campo; el LiDAR es de 2023; el centro de una copa no es el tronco; sin colisión con los troncos; no se ha encontrado un inventario oficial de arbolado.

## Patrimonio del agua

```sh
npm run preparar     # posiciones y terreno de los tramos fuera del casco
scripts/agua.sh      # ortofoto PNOA de esos tramos (opcional, con red)
npm run preparar && npm run movil
```

Registro editable en `config/agua-06139.json` (ID, nombre, tipo, posición, fuente, estado). Sin posición = **pendiente de ubicar**: aparece en el selector «Agua…» con su descripción, pero no se dibuja. Ajustes por ID en `public/ajustes/06139.json`:

```json
"agua": { "agua/pilar-plaza": { "x": -3469, "z": 4251, "orientacion": 0.29, "modelo": "pila" } }
```

Modelos: `pila`, `brocal`, `marcador`. La potabilidad no se indica: no consta en ninguna fuente oficial consultada.

## Recorrido a pie: tramo de la Plaza de España

120 m (Plaza de España y calle de la Iglesia) con aceras, bordillos, un vado, 5 portales/cochera, 3 placas, 5 faroles, tapas, parches y pasos. Se configura en `config/calle-06139.json`.

```sh
npm run preparar && npm run movil   # http://localhost:4173/?vista=pie&x=-3552&z=4402&rumbo=-1.6
npm test                            # incluye bordillo, vado, fachadas y ajustes
```

**Aspecto según fotos del pueblo** (aportadas por Andrés, en `datos/fotos/`, locales y sin publicar; salen matrículas, así que no se usan como texturas): cal blanca, zócalos grises y ocres, asfalto gris oscuro, aceras estrechas, faroles de forja y placas de cerámica. Se aplica a todo el pueblo lo de fachadas y firme; a pie, la ortofoto del firme se muestra casi sin color. Las fotos no están localizadas en este tramo: **qué casa tiene qué sigue sin documentar.**

| Qué | De dónde sale |
| --- | --- |
| Trazado de la calle y nombres de las placas | OpenStreetMap |
| Distancia entre fachadas (y con ella el ancho de calzada y aceras) | Catastro, medida cada 50 cm |
| Existencia de aceras, bordillo de 13 cm, ancho máximo de 0,9 m | **supuestos** |
| Vado, cochera, portales, posición de placas y faroles, tapas, parches | **inventados como ejemplo de forma** |

Ajustes por ID en `public/ajustes/06139.json`:

```json
"calle": { "calle/plaza-iglesia": { "bordillo": 0.1, "aceraMax": 1.2 }, "vado/1": { "s": 74, "ancho": 3.5 }, "portal/2": { "baja": true } }
```

`s` son metros desde la plaza; `lado` 1 es la izquierda. Las entradas de `ajustes` cuya nota empieza por `EJEMPLO` ya no se dibujan (`?ejemplos=1` las enseña).

**Para la siguiente calle:** hoy se admite un solo tramo; hay que convertirlo en una lista, dar el eje y hacer fotos de frente de fachadas, esquinas, vados y placas.

En el quiebro de s≈37 (salida de la plaza) no hay acera interior: se plegaría. No hay bancos ni papeleras en el tramo (sin posición conocida), ni sonido de fuente (ninguna documentada como activa en el tramo), ni fotos cercanas que cargar. Táctil y audio sin probar en un móvil real.

## Tejados

A dos aguas con teja árabe, caballete paralelo a la calle más próxima, hastiales y alero (`src/tejados.ts`). **Son aproximados**: el Catastro da la planta y el número de plantas, no la cubierta; las azoteas reales no aparecen. Pendiente 0,36, subida máxima 1,5 m, crujías de hasta 11 m. Desde la vista aérea se ve la ortofoto sobre los faldones. Las chimeneas, antenas, parabólicas, canalones y bajantes son **inventados** (reparto fijo por casa): dan el aspecto de las fotos, no lo que tiene cada una.

## Bar Sol

`src/barsol.ts`: fachada, toldo con rótulo, terraza y poste del Restaurante – Bar Sol (EX-103, 8). Modelado a mano mirando Street View (marzo 2026) y la foto de la ficha de Google (2025); sin texturas ni medidas copiadas. **Antes de publicar**: las condiciones de Google no permiten crear contenido a partir de sus imágenes; conviene rehacer o contrastar el modelo con fotos propias. Se ve en `?vista=pie&x=-3481&z=4106&rumbo=0.65`.

**Actualización (2026-12-26):** además de mirarlas, se pasaron capturas de Street View del Bar Sol y del Pilar por MapAnything (en local, `~/Documents/map-anything`) para contrastar ambos modelos, por decisión del autor pese a las condiciones de Google. Las capturas no forman parte del visor.

## Piscina municipal

`src/piscina.ts`: vasos, playa, césped, sombrillas y cierre calcados de la ortofoto PNOA; muro, portada y terraza del bar según capturas de Street View (septiembre 2025), contrastadas con MapAnything, con las mismas reservas sobre las condiciones de Google. Alturas estimadas; la portada se dibuja abierta para poder entrar. Se ve en `?vista=pie&x=-3418&z=4224&rumbo=0.97`.

## Consultorio y cuartel

`src/publicos.ts`: muros según Catastro (1753201QC6515S y 1653801QC6515S); huecos, zócalos, cierres e isleta según capturas de Street View, contrastadas con MapAnything, con las mismas reservas sobre las condiciones de Google. Alturas estimadas. `?vista=pie&x=-3499&z=4174&rumbo=0.15` y `?vista=pie&x=-3424&z=4084&rumbo=0.67`.

## Calle de la Fuente

Del puente del arroyo hacia el suroeste: fachadas por tramos en `src/castillo.ts`; empedrado, aceras, portada del nº 11, Casa de la Cultura y banderines en `src/fuente.ts`. A ojo, mirando Street View (septiembre 2025). `?vista=pie&x=-3496.5&z=4256&rumbo=2.82`.

## Arroyo Riscal y puentes

`src/arroyo.ts`: cauce calcado de la ortofoto PNOA de este a oeste, con muros, lecho, puentes donde lo cruza una calle y barandillas. Trazado, ancho y fondo del cauce, y el terreno del casco, salen del suelo del LiDAR PNOA 2023 (el MDT de 5 m viene en metros enteros); muros, barandillas, tapia y pila central son a ojo. Regenerar: `scripts/lidar.sh` con las teselas 761/762-4255/4256 en `datos/fuentes/lidar/`. `?vista=pie&x=-3492.7&z=4235&rumbo=-1.45`.

## Pilar, gasolinera y silo

`src/pilar.ts` (con la pila en `src/agua.ts`) y `src/hitos.ts`. Planta según PNOA (gasolinera, silo) o la posición ya conocida (Pilar); aspecto mirando Street View y fotos de fichas de Google, a ojo, sin texturas ni medidas de Google. Alturas estimadas. La marquesina sustituye al volumen que el Catastro (`1854701QC6515S`) daba como edificio. Con el Bar Sol, hay que contrastarlos con fotos propias **antes de publicar**: las condiciones de Google no permiten crear contenido a partir de sus imágenes.

| Sitio | Enlace (tras la dirección del visor) |
| --- | --- |
| Pilar | `?vista=pie&x=-3470&z=4260&rumbo=-0.19` |
| Gasolinera | `?vista=pie&x=-3356&z=4027&rumbo=0.75` |
| Silo | `?vista=pie&x=-3360&z=4062&rumbo=-1.1` (pulsar «Volar») |

## Hostal, La Vieja Escuela y Plaza de España

`src/hostal.ts`, `src/vieja.ts` y `src/plaza.ts`. Mismo criterio y la misma advertencia sobre Google que en el apartado anterior. La plaza se dibuja **sin carpa**, según Street View de agosto de 2021 (la de septiembre de 2025 la tiene montada). No se reproduce la marca de cerveza del toldo de La Vieja Escuela. Los árboles añadidos (`vista/…`) están puestos a ojo, algo apartados para no tapar las fachadas.

| Sitio | Enlace (tras la dirección del visor) |
| --- | --- |
| Hostal Campo Abierto | `?vista=pie&x=-3784&z=4846&rumbo=-1.54` |
| La Vieja Escuela | `?vista=pie&x=-3808&z=4577&rumbo=-2.59` |
| Plaza de España | `?vista=pie&x=-3562&z=4415&rumbo=2.54` |

## Calles del Castillo, Extremadura y plaza de la iglesia

`src/castillo.ts`: las fachadas que dan a las calles 1ª y 2ª del Castillo, Extremadura y la plaza de la iglesia llevan relieve (puertas, ventanas, rejas, balcones, zócalos); la plaza lleva además solera clara. La cal, el zócalo rugoso y la placa (`public/texturas/`) salen de una foto del usuario de la calle 2ª del Castillo, y la cal y el zócalo se repiten en las otras; la posición de la placa es estimada. Colores y elementos están repartidos **por tramos**, a ojo según Street View de septiembre de 2025: no son el retrato de cada casa. Los balcones sueltos sobre algunas puertas son inventados. Los árboles del extremo este de Extremadura y el segundo de la iglesia están puestos a ojo.

En el resto del pueblo, la planta alta de las fachadas a la calle lleva balcones y ventanas en relieve (`src/balcones.ts`), en posiciones inventadas.

| Sitio | Enlace (tras la dirección del visor) |
| --- | --- |
| 2ª del Castillo | `?vista=pie&x=-3301.5&z=4465&rumbo=0.47` |
| 1ª del Castillo | `?vista=pie&x=-3352&z=4458&rumbo=0.52` |
| Plaza de la iglesia | `?vista=pie&x=-3402&z=4363&rumbo=0.25` |
| Extremadura | `?vista=pie&x=-3320&z=4330&rumbo=-1.6` |

## Ambientación, día y noche y acabado de superficies

- `src/vida.ts`: coches y personas **inventados**, repartidos al azar con semilla fija; matrículas de formato español con la serie Z, aún sin asignar. Se atraviesan (no tienen colisión).
- `src/noche.ts`: control de hora en la cabecera (o `?hora=22`). Horario de invierno aproximado; ventanas encendidas y luz de faroles son ambientación, igual que la posición de los faroles de pared de las calles modeladas.
- `src/detalle.ts`: ruido generado por código, relieve (normales), rugosidad y oclusión ambiental aproximada (base de las paredes y suelo junto a las casas). `?detalle=0` lo desactiva. Medido a 60 fps en el Mac; en móvil está sin probar.

## Iglesia

Rehecha según las fotos de Andrés: cuatro arcos (puerta en el tercero desde la torre), muros ocre, portada blanca, torre de ladrillo sobre fuste enfoscado, murete con verja, cruz, banco y un ciprés. Las medidas siguen estimadas a ojo.

`src/iglesia.ts` sustituye la envolvente de `1851401QC6515S` (para el Catastro, un cuerpo de una planta) por un modelo propio: nave, pórtico, ábside, capilla, torre, cruz, cipreses y verja. La planta es la del Catastro; **formas y alturas están estimadas a ojo** (ortofoto PNOA y observación; no usa imágenes ni texturas de terceros). Conserva la colisión de la planta, no se exporta a IFC y se desactiva quitando `"modelos"` de `public/ajustes/06139.json`.

## Exportar IFC

```sh
npm run exportar -- 1750504QC6515S                      # un edificio (o el ID de una de sus partes)
npm run exportar -- 1750504QC6515S 1750502QC6515S --salida datos/ifc/dos.ifc
npm run exportar -- --todo                              # casco completo
```

Salida en `datos/ifc/` (fuera de git y de la web). IFC4, EPSG:25830 mediante `IfcMapConversion`; Z = cota − 346. Por cada referencia catastral hay un `IfcBuilding` con las propiedades `Catastro_BU` y un `IfcBuildingElementProxy` cerrado por cuerpo.

**Alcance:** solo la envolvente exterior que respalda el Catastro, con altura estimada. No hay forjados, plantas como espacios, huecos, particiones, espesores ni materiales; no sirve como levantamiento ni como proyecto. Las ventanas y puertas del visor son decorativas y no se exportan.

## Alturas

A pie, toca un edificio: aparece su altura y de dónde sale. La mayoría son **medidas hasta el alero en el LiDAR PNOA 2023** (percentil 20 de los puntos de tejado, desde el terreno más alto del contorno). Las partes sin puntos o con una medida poco creíble siguen estimadas por plantas, y los edificios modelados a mano conservan su altura a ojo. Regenerar:

```sh
scripts/lidar.sh
uv run --no-project --python 3.12 --with 'laspy[lazrs]' --with numpy --with pyproj herramientas/alturas.py 06139
uv run --no-project --python 3.12 --with 'laspy[lazrs]' --with numpy --with scipy --with pyproj herramientas/copas.py 06139
npm run preparar && npm run build
```

Los árboles inferidos del LiDAR se muestran por defecto.

## Minimapa

A pie y en vuelo, un mapa redondo (norte arriba) marca tu posición y hacia dónde miras. Se dibuja una vez a partir de los ejes, edificios y arroyo (`src/minimapa.ts`). Al tocarlo se amplía; al tocarlo otra vez vuelve.

## Autoservicio Garay

`src/garay.ts`: la fachada de la calle Iglesia 4 (rótulo, escaparate, cortina y ventanas), a ojo según Street View.

## Calle Extremadura

Fachadas por tramos mirados en Street View (septiembre de 2025): colores, zócalos (granito, azulejo, gotelé, lajas, chino; dibujados en `src/zocalos.ts`, no son fotos), puertas, medianeras ciegas y aceras con bordillo. La acera sur va sobre un bordillo de piedra de altura distinta según el tramo; anchuras y alturas, a ojo. Entre los 14 y los 118 m las huellas del lado sur se retranquean según los tejados del LiDAR (`retranqueos` en los ajustes): el Catastro las mete en la calle. Doce partes con el alero del LiDAR demasiado bajo tienen la altura fijada a ojo en `public/ajustes/06139.json`.

## Estructura

```
capas/, casco-urbano/, manifest.json, replica.py   paquete de datos original (README-paquete-de-datos.md)
config/06139.json        EPSG, origen y cota base: fijados una vez, no se recalculan
config/anchuras.json     anchura por tipo de vía cuando OSM no la indica
herramientas/preparar.py preparación geográfica
public/datos/06139/      recursos generados (no editar)
public/ajustes/06139.json cambios manuales (la preparación solo los lee)
src/                     visor
datos/                   ZIP BU, GML y conversiones: solo en local (.gitignore)
```

Coordenadas: `x = este − origenEste`, `z = origenNorte − norte`, `y = cota − cotaBase` (EPSG:25830, origen 241212.5 / 4259265.0, cota base 346 m).

## Ajustes manuales

Por identificador, nunca por posición: `edificios` (ID catastral de parte o de edificio: `color`, `altura`), `lugares` (ID de OSM: `nombre`), `cruces` y `mobiliario` (ID de vía + `fraccion` de 0 a 1). Las entradas incluidas son **ejemplos**, no datos de la calle real. Ningún resto de huella sin partes supera los 4 m² en este casco. Para publicar un cambio en la versión compilada, repite `npm run build`.

## Qué se ha cargado

Casco de 1,07 × 1,32 km: 684 huellas, 1.460 partes (8 sin plantas sobre rasante, no extruidas), 1.451 volúmenes, 106 tramos de vía, 3 puentes, 0 túneles, 0 pasos de peatones en OSM y 14 lugares. El resto del término (capas en `capas/`) aún no se muestra.

## Qué es aproximado

- **Alturas**: aleros medidos en LiDAR en la mayoría; el resto, plantas × 3,2 m. La forma de los tejados es inventada.
- **Anchuras de calle**: casi todas salen de `config/anchuras.json`, no de mediciones.
- **Relieve**: malla de 5 m; no recoge bordillos, escalones ni muros. Calles y aceras siguen el terreno.
- **Edificios**: un volumen apoya en la cota más alta bajo su planta y baja los muros hasta la más baja. Las puertas y ventanas son genéricas.
- **Puentes**: tablero recto entre extremos, sin pilas ni colisión; el peatón camina por el terreno.
- **Táctil**: no probado en un móvil real.
- **Colisión**: solo con edificios, no con mobiliario.
- Un 0,76 % de la longitud viaria cae dentro de huellas (no revisado tramo a tramo).

## Fuentes, créditos y condiciones antes de publicar

El visor muestra siempre los créditos.

| Fuente | Crédito | Condiciones |
| --- | --- | --- |
| OpenStreetMap | © colaboradores de OpenStreetMap · ODbL | [ODbL](https://www.openstreetmap.org/copyright): atribución; una base de datos derivada que se distribuya queda bajo ODbL. `escena.json` mezcla OSM con otras capas: revisa este punto antes de publicarlo. |
| IGN/CNIG, MDT05 | Obra derivada de MDT05-cob1 2008-2015 CC-BY 4.0 scne.es | [Licencia del IGN](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf): uso libre con esa mención visible; los conjuntos de datos modificados deben llevarla también en sus metadatos. |
| IGN, LiDAR 3ª cobertura | Obra derivada de LiDAR-PNOA-cob3 2022-2025 CC-BY 4.0 scne.es | Solo si se usan las copas inferidas. |
| IGN, nomenclátor y BTN25 | IGN · CC-BY 4.0 scne.es | Posiciones de algunas fuentes. |
| Catastro, edificios | Dirección General del Catastro | [Licencia INSPIRE](https://www.catastro.hacienda.gob.es/webinspire/documentos/Licencia.pdf): se permite el uso público, incluso comercial, de información **transformada**. No se pueden difundir los originales (ZIP, GML ni su simple conversión a GeoJSON). El producto no debe presentarse como «cartografía catastral» ni «información catastral», ni alterar el sentido de los datos. |

`public/datos/` contiene geometría catastral reproyectada y recortada. Que eso baste como «transformación» es una cuestión jurídica que no está resuelta aquí: confírmalo antes de publicar los datos (una maqueta renderizada es un caso más claro que un JSON de huellas descargable).

## Peatones y coches (plaza de España)

Configuración: `public/ajustes/06139-movimiento.json` (inventada: no representa a nadie). Lógica en `src/movimiento.ts`, figuras en `src/figuras.ts`, pruebas en `pruebas/probar-movimiento.ts`.

Arranque: `npm run movil` (compila y sirve en el puerto 4173) o `npm run dev`. Pruebas: `npm test`.

Añadir un recorrido a pie: una entrada en `peatones` con su `ruta` de puntos `[x, z]`; en cada punto, opcional `pausa` (segundos), `accion` (`parado`, `portal`), `mirar`, y `cruce` si el tramo hasta el punto siguiente es un paso definido en `cruces`. Un solo punto con `accion: "hablar"` es una persona conversando. Un recorrido de coche: `recorridos` (polígono cerrado, `velocidad` en m/s, `paradas`) y una entrada en `coches`. Después, `npm test`: avisa si la ruta pisa casas, muebles o calzada, o si el coche barre una fachada.

Modelos: coches de Kenney y hombres de Quaternius (CC0); las mujeres, también de Quaternius, se tratan como CC BY y se citan en los créditos del visor. Están en `public/modelos/` con su `PROCEDENCIA.md`; los carga `src/modelos.ts`. Si no cargan, y a lo lejos, se usan las figuras de `src/figuras.ts`.

Añadir una persona: copiar el `.glb` a `public/modelos/gente/`, añadir su nombre a `PERSONAS` y su prenda de arriba a `PRENDA` y anotar la procedencia. Debe traer los clips `Walk`, `Idle_Neutral` e `Interact`, los huesos `FootL`/`FootR`, mirar a +z y avanzar 1,36 m/s con 1,82 m de alto (las `mujer_*`, 1,07 m/s); si no, ajustar `velocidadDe` y `ALTURA_MODELO`. Las pruebas miden el deslizamiento de los pies.

Añadir un coche: copiar el `.glb` (y `Textures/`) a `public/modelos/coches/`, con los nodos `body` y `wheel-{back,front}-{left,right}` mirando a +z, y asignarlo en `COCHES`. Un tipo nuevo necesita además sus medidas en `TIPOS` (`src/movimiento.ts`).

Escenas repetibles (`t` adelanta la simulación, `pausa` la congela):
- Coche aparcado: `?vista=pie&x=-3555.8&z=4408&rumbo=2.87`
- Cruzarse con un peatón: `?vista=pie&x=-3558.3&z=4423&rumbo=3.0&t=18.5&pausa`
- Coche girando en la esquina: `?vista=pie&x=-3560&z=4413&rumbo=-0.55&t=21.25&pausa`

## Aves, viento y nubes

Es ambientación inventada: no refleja fauna censada ni el tiempo real. Se ajusta en `public/ajustes/06139-ambiente.json`:

| Ajuste | Qué hace |
| --- | --- |
| `aves.frecuencia`, `aves.pajaros` | Ritmo de vuelos y cantos, y número de pájaros |
| `aves.ciguena` | Centro, radio, altura y segundos visible/ausente. `nido: [x, z, metros sobre el suelo]` solo si está documentado; hoy `null` |
| `aves.huertas` | Zonas `[x, z, radio]` para posarse en el suelo; vacío porque los datos no traen huertas |
| `viento.hacia`, `intensidad`, `rafagas` | Azimut HACIA el que sopla (90 = este), fuerza y ráfagas |
| `nubes.cobertura`, `velocidad`, `sombras` | Fracción de cielo, m/s y oscuridad de las sombras |
| `altos` | Obstáculos altos que no salen del Catastro (iglesia, silo) |

Para probar sin tocar el fichero: `?viento=1&nubes=0.7&aves=2`, con `?t=45&pausa` para repetir una escena. Los cantos se sintetizan en `src/sonido.ts` (sin archivos de audio) y los corta el botón de sonido. De noche no vuelan ni cantan. Cerca se dibujan a tamaño reducido; de lejos se agrandan poco (pájaros hasta ×1,3, cigüeña hasta ×2,2; desde el aire, pájaros hasta ×5). `pruebas/probar-aves.ts` comprueba que vuelan por encima de tejados, torre y silo.

## Fachadas medidas y paleta de materiales

`public/ajustes/06139-fachadas.json` describe casa a casa 7 edificios de la calle de la Fuente y 16 de 2ª del Castillo: edificio del Catastro, hacia dónde mira la cara, colores, zócalo, marcos y huecos en metros (`s` = metros por el eje de la calle; `bajo`/`alto` sobre la acera). Lo que no esté ahí sigue saliendo de los tramos de `src/castillo.ts`. Medidas a ojo sobre Street View (septiembre de 2025); no se recorta ninguna imagen de Google. No hay rectificación de fotos: faltan fotos frontales propias.

`src/via.ts` pone firme y aceras continuos en esas dos calles. En el nº 13 de la calle de la Fuente y el nº 30 de 2ª del Castillo la altura sale de la ficha (`altura`), no del LiDAR.

`src/materiales.ts` genera por código color (sRGB), normales y rugosidad (lineales) de cal, enfoscado, piedra, ladrillo, mampostería, lajas, asfalto, hormigón, madera, metal, vidrio, persiana y baldosa de acera; cada receta declara los metros que cubre una repetición.

Comparar con una foto: `?vista=pie&x=&z=&rumbo=&ojos=1.7&fovh=129.2&hora=11&limpio=1` (`ojos` altura en metros, `fovh` campo horizontal en grados, `inclina` cabeceo, `limpio` sin interfaz). Con la ventana de 1558×740, `fovh=129.2` equivale al `fov=90` de un enlace de Street View (que es vertical).

## Obra de 1ª del Castillo

`src/obra.ts`: estructura sin terminar (forjados, pilares, paños de ladrillo, huecos abiertos, escombro) en la parcela 1950820QC6515S, junto a la plaza; sustituye al volumen macizo. Aproximada, a ojo sobre Street View (septiembre de 2025); los carteles van sin texto.

### 1ª del Castillo, calle de la Iglesia y calle Centro

Fichas casa a casa en `public/ajustes/06139-fachadas.json` (Street View, septiembre de 2025, dibujadas a mano; APROXIMADAS). En estas tres calles (`calle`: `castillo1`, `iglesia`, `centro`) la `s` de cada hueco reparte la fachada entre sus medianeras, los tramos casi alineados del Catastro se funden y se admiten casas retranqueadas. «Centro» es el tramo oeste de la calle que en OSM figura como Cáceres. Cada calle tiene su calzada y aceras (`via.ts`); `baranda: true` pone la barandilla del borde de la acera alta.

## Trigales

`src/trigo.ts` pone trigo en las parcelas pajizas de la ortofoto, lejos de casas, caminos, arbolado y cauce. **Las parcelas se deducen del color; no es un registro de cultivos.** Se ajusta en `06139-ambiente.json` → `trigo`: `activo`, `color` (`dorado` o `verde`), `altura`, `radio` (metros con espigas alrededor de la cámara) y `excluir` (`[x, z, radio]`). `?trigo=0` lo quita.

## Parque de la Presa

`src/presa.ts`: badén del arroyo Riscal (sin puente), pasarela peatonal que se puede cruzar, muro encalado, barandillas, cañaveral, vallado de troncos, señales, panel, caseta y contenedor. Está dibujado **a ojo** sobre Street View (septiembre de 2025); el panel no reproduce escudos ni su texto. Solo está hecha la entrada y el paso del arroyo: el interior del parque no se ve desde Street View.

## Modo VR (Meta Quest 3)

El botón **Entrar en VR** solo sale si el navegador admite `immersive-vr` (WebXR). La primera escena es la Plaza de España: se aparece mirando al ayuntamiento, a escala 1:1 (1 unidad = 1 m, origen de `config/06139.json`).

### Primer paseo (con HTTPS)
1. En el Mac: `npm run movil` (compila y sirve en el puerto **4173**). Déjalo abierto.
2. En otra terminal: `ngrok http 4173 --host-header=localhost:4173`. Copia la dirección `https://….ngrok-free.app`. **Es pública**: ciérrala al acabar.
3. En las Quest, abre **Meta Quest Browser**, escribe esa dirección y pulsa **Visit Site** en el aviso de ngrok.
4. Espera a que cargue (~17 MB), colócate de pie con sitio libre y pulsa **Entrar en VR**. Acepta el permiso si lo pide.

### Por cable USB (desarrollo)
1. Activa el modo de desarrollador de las Quest (app Meta Horizon en el móvil, con una cuenta de desarrollador).
2. Conecta el cable USB y acepta dentro del visor la depuración USB.
3. `adb devices` debe mostrar las gafas como `device`.
4. `npm run movil` y, en otra terminal, `adb reverse tcp:4173 tcp:4173`.
5. En el navegador de las Quest abre `http://localhost:4173/?medir=1` (localhost cuenta como seguro; no hace falta HTTPS).
6. Para ver las medidas: en el Mac, `chrome://inspect/#devices` en Chrome → *inspect* → consola, líneas `[vr] …`. Al acabar, `adb reverse --remove-all`.

### Mandos
| Acción | Control |
| --- | --- |
| Teletransporte | Mantén el gatillo (o el joystick derecho hacia delante), apunta y suelta. Verde: se puede; rojo: no, y la placa dice por qué. |
| Paso atrás | Tira del joystick hacia atrás: 80 cm por cada tirón |
| Girar | Joystick derecho a los lados (30° por paso) |
| Cambiar el ángulo | Botón **A** (30° → 45° → 15°); o «Giro VR» en la barra antes de entrar |
| Marcha continua | Botón **X** la activa; se anda con el joystick izquierdo. O la casilla de la barra |
| Calle y portal | Apunta a un punto: aparece la placa |
| Salir | Botón Meta, o «Salir de VR» |

No se puede ir dentro de edificios, pegado a paredes, encima del mobiliario de la plaza, cuestas de más de 15°, fuera del terreno, a más de 20 m ni atravesando una pared.

### Menú de acciones
Botón **B** o **Y** (o pulgar y anular con las manos) abre un panel flotante: ir a Plaza, Iglesia, Bar Sol, Lagartino, Piscina, Vieja Escuela, Pádel, Trigal, Fútbol o Cementerio; subir o bajar del coche; cambiar entre día y noche; silenciar. Se señala el botón y se confirma con el gatillo o el pellizco.

### Saltar
Pulsa el joystick derecho, o **Saltar** en el menú de acciones. En el ordenador, a pie, la barra espaciadora. Es un salto corto (unos 45 cm) y no atraviesa paredes. En VR, el movimiento vertical puede marear.

### Con las manos
Activa el seguimiento de manos en las Quest y deja los mandos quietos.

| Acción | Gesto |
| --- | --- |
| Teletransporte | Junta **pulgar e índice**, apunta con la mano y suelta |
| Girar | Junta **pulgar y corazón**: mano derecha gira a la derecha, izquierda a la izquierda |
| Coger una alpaca | **Puño** cerrado, tocándola o señalándola |
| Menú | **Palma abierta** hacia la cara, o pulgar y anular |
| Salir | Gesto de sistema de Meta (palma hacia ti y pellizco) |

La marcha continua y el cambio de ángulo siguen siendo solo con mandos (el ángulo también en «Giro VR»). Sin probar en un visor.

### Perfil gráfico Quest
Se activa solo en el navegador de las Quest (`?perfil=quest` para forzarlo): agrupa mallas por material y zona, dibuja árboles y modelos solo cerca, reduce el trigo a 35 m, apaga de día las luces puntuales y no usa sombras dinámicas. En sesión pide 72 Hz y, si no llega, sube el *foveation* y acorta la distancia; la resolución baja en la siguiente entrada. No vuelve a subir hasta recargar la página (así no aparecen y desaparecen cosas). `?medir=1` escribe en consola mediana, p95, llamadas y triángulos cada 3 s; las últimas quedan en `localStorage["vr-medidas"]` y al salir se muestra la última.

### Probar sin gafas
`?vr=sim` añade **Simular VR**: misma lógica y perfil, sin visor ni mandos (las pruebas los imitan con `replica.vr.simulados`).

### Qué está comprobado y qué no (27/12/2026)
- En unas gafas se han visto fallos que la simulación no mostraba (pájaros enormes, bares ocultos), ya corregidos. **Sin confirmar en visor:** esas correcciones, las manos, coger alpacas, el menú, el salto, el coche, la comodidad y los FPS.
- En Chrome de escritorio con `?vr=sim`: entrada y salida (devuelve posición y vista), apoyo en el suelo, ojos a 1,65 m, dos teletransportes en la plaza, rechazo tras una pared y junto a ella, «dentro de un edificio» (validación), giro de 30° sin desplazar la cabeza, marcha continua, placa, arco, entrada desde vista aérea, a pie, volando y en vuelo virtual, y luces de noche.
- Coste en la plaza, 40 vistas simuladas en escritorio con un campo de visión como el de un ojo (96°, cuadrado): 110-410 llamadas (mediana 260) y 0,48-0,73 M triángulos. En el visor se dibuja para los dos ojos y las líneas `[vr]` probablemente sumen ambos, así que no son comparables con estas. **72 FPS es un objetivo sin confirmar.**
- Solo se ha ajustado la plaza. El resto del pueblo se puede recorrer, pero tiene calles más pesadas.

### Empezar en otro sitio
Si la dirección lleva `?x=&z=&rumbo=`, la VR empieza en ese punto en lugar de la plaza. Bar Sol: `?x=-3480&z=4107&rumbo=0.655`; Lagartino: `?x=-3669&z=4252&rumbo=0.645`.

## Junto al silo
`src/zona-silo.ts`: tanatorio, nave de tejado rojo, gimnasio, pádel, fútbol sala, pista roja y el parque tapiado. Pistas según OpenStreetMap (la de pádel figura allí como tenis); aspecto a ojo sobre Street View (sept. 2025; la nave, feb. 2009). **Cuál es el edificio del tanatorio es una suposición** (el de ladrillo claro junto al silo) y los rótulos «Tanatorio» y «Gimnasio» son añadidos. No está modelado el interior del parque que no se ve desde la calle: paseos, bancos y juegos son inventados.

## Aplicación instalable (PWA)
`public/manifest.webmanifest`, `public/sw.js` e iconos propios en `public/iconos`. Con HTTPS (o en localhost) se puede instalar («Añadir a pantalla de inicio») y, tras una primera visita completa, abre sin conexión. Si cambias modelos o texturas sin cambiarles el nombre, sube `CACHE` en `sw.js`. El cargador se oculta con el primer fotograma.

**Gafas sin conexión:** con HTTPS, abre la app en el navegador de las Quest, pulsa **«📥 Usar sin conexión»** y espera a «✓ Disponible sin conexión» (~21 MB). Después funciona sin red desde la misma dirección. La lista de ficheros (`precarga.json`) se genera al compilar. Cada dirección guarda lo suyo: si cambia (ngrok), hay que descargar otra vez.

## Camino a la presa
`src/camino.ts`: verja de ladrillo, muro de piedra, aceras, farolas, el jardín de la carretera de Maguilla y la calle Barrio Nuevo (fachadas de ladrillo en `ajustes/06139.json`). APROXIMADO.

## Callejón del Pilar
`src/callejon.ts`: paredes encaladas con zócalo, 21 portones de cochera y tapias de los corrales, anotados mirando Street View (septiembre de 2025). Posiciones, medidas y colores A OJO.

## Calles revisadas
`src/calles.ts`: fachadas por tramos (cal, zócalo, puertas, cocheras) y tapias de las calles restantes, anotadas en Street View (casi todas de septiembre de 2025). Es una muestra por calle, no casa a casa. Estado y notas en `REVISION-CALLES.md`.

## Conducir
Botón «🚗 Conducir» (o «Coche» en el menú de las gafas): el coche aparece en la calle más cercana. El acelerador empuja según la marcha puesta (D adelante, R atrás); el freno solo detiene.

| Desde | Acelerar | Frenar | Marcha atrás | Girar |
| --- | --- | --- | --- | --- |
| Ordenador | W o ↑ | Espacio; S o ↓ (parado, sigue hacia atrás) | R, o mantener S | A/D o ← → |
| Móvil | pedal «Gas» | pedal «Freno» | botón «Marcha» | joystick |
| Gafas, mandos | gatillo derecho | gatillo izquierdo | botón A o X | joystick, o los dos puños |
| Gafas, manos | dos puños (despacio) o pellizco derecho | pellizco izquierdo | pulgar y corazón | dos puños como volante |

C cambia entre vista interior y exterior.

**Colisiones** (a pie y en coche, `src/colisiones.ts`): paredes, personas, coches y camiones (en marcha o aparcados), tu coche cuando lo dejas, muebles de la plaza, troncos y alpacas. El tráfico y los peatones se paran ante tu coche. No chocan farolas, señales ni el resto del mobiliario.

## Manos, mandos y cosas
Modelos en `public/modelos/xr`. Puño o botón lateral: coger una alpaca (tocándola o señalándola). Palma abierta a la cara: menú. Los vecinos saludan al acercarte.

## Trigal entre el parque y el arroyo
En `public/ajustes/06139-ambiente.json` (`trigo.rastrojos`): la parcela se ve segada, como en una foto del pueblo, con la franja de árboles del arroyo (`src/ribera.ts`) y el ábside de la iglesia detrás. Árboles y ábside están puestos A OJO. Las alpacas de paja (`src/alpacas.ts`) son ambientación.

## Cementerio y campo de fútbol
`src/cementerio.ts`: cementerio del Camino del Cementerio (fachada con portada y espadaña, nichos y cipreses), campo de fútbol de tierra y pista pintada vallada. APROXIMADO. El cementerio cae fuera del terreno original: hay un suelo llano añadido (`AMPLIACION`), sin relieve real ni foto aérea. Las sepulturas y lápidas son genéricas.

## Materiales, luces e instanciado
- **PBR:** muros, cubiertas y suelos de la zona del silo usan la paleta de `src/materiales.ts` (color, normales y rugosidad generados) con UV en metros.
- **Emisivos:** ventanas y focos se encienden de noche (`src/noche.ts`); los vehículos de la carretera llevan faros y pilotos.
- **Instanciado en GPU:** rejas, pilares, postes, rayas y bancos de la zona del silo, además de árboles, pájaros y faros.
- **Luz volumétrica:** un cono aditivo bajo cada farol y foco. Es un efecto aproximado, sin sombras; en el perfil de las Quest está desactivado por coste.

## Sonido
Todo se sintetiza en `src/sonido.ts` (sin archivos): pasos, viento, pájaros cercanos y lejanos, tórtola, grillos de noche y motor y rodadura de los cinco vehículos más próximos, con volumen por distancia, posición izquierda/derecha y cambio de tono al pasar. Los navegadores solo lo dejan sonar después de tocar o pulsar algo; el botón 🔊 lo corta.

## Ocultar el menú
**✕ Ocultar** (o la tecla **M**, o `?menu=0`) quita la barra entera; **☰** la recupera. Los créditos se mantienen por las licencias.

## Bordes de la carretera
`src/carretera.ts` añade, a lo largo de la EX-103 (1,36 km), quitamiedos, barandillas, verjas, tapias, un portón, aceras pisables, un paseo rojizo al sur, marcas viales, la entrada de Campo Abierto (sin rótulo) y el aspecto de dos naves, un muro ciego y una fachada con reja. La BA-131 y la EX-202 solo llevan marcas. Los tramos están en `TRAMOS` (metros sobre el eje, lado y tipo); las bocacalles y los edificios se saltan solos, y las vallas cuentan como paredes al andar.

APROXIMADO. Se anotaron mirando Street View (marzo de 2026 en la EX-103, septiembre de 2025 en las otras dos) en puntos sueltos, cada 40-100 m y no siempre a los dos lados: el principio y el final de cada tramo pueden fallar en varios metros y puede faltar algo entre puntos. Los campos se han dejado como en verano (ortofoto PNOA), aunque en la EX-103 esas imágenes los muestran verdes. Sin hacer: rótulos comerciales, las demás señales (prohibiciones, stop, cedas), farolas de la carretera, las paredes de piedra de los olivares, el talud del tramo sur como tal (solo su relieve) y los tejados de las naves.

## Farmacia y banco
`src/comercios.ts`: la farmacia (Sierpes, 15) y la oficina de Banca Pueyo, dibujadas a ojo a partir de Street View (septiembre de 2025), sin teléfonos ni imágenes.

### Panadería y barbería

- **Panadería Dulcería Masther Benítez** (nº 6 del Camino del Cementerio; la ficha de Google la sitúa en la Av. José Campillo): nave encalada con zócalo azul y portón corredero. No se le ha visto rótulo y no se le ha puesto. `?vista=pie&x=-3477&z=4046&rumbo=2.2`
- **The Barber II** (C. Cartuja, 39): hastial con el letrero, escaparate y puerta; también el frente de la calle Pozos. `?vista=pie&x=-3780&z=4569&rumbo=-2.2`

## Paradas de autobús
`src/parada.ts` dibuja las dos paradas reales, a ojo a partir de Street View (septiembre de 2025): la de la esquina de Cartuja con la EX-103 (postes verdes y cubierta curva) y la de la calle de la Fuente, 20 (obra encalada de la Junta de Extremadura, sin el escudo). Posiciones en `PARADAS`. El tráfico no para en ellas.

## Tráfico y señales
- `src/trafico.ts`: dieciséis vehículos **inventados** (turismos, furgonetas y cuatro camiones articulados) recorren la EX-103 en los dos sentidos, por la derecha. Frenan detrás de otro y ante el visitante si está en su carril; al llegar a un extremo reaparecen en el otro. No giran por los cruces ni pasan por la BA-131 o la EX-202. En VR solo se dibujan cerca.
- Señales del cruce con la EX-202 (en `src/carretera.ts`): «EX-103 Llera · Castuera», «EX-103 Higuera de Llerena · Llerena», «EX-202 Usagre 16» y «N-432 Badajoz 115». Textos leídos en Street View (2025-2026) y dibujados en código; posición y tamaño a ojo.

## Más vecinos
`src/gente.ts` añade 34 paseantes (16 en el navegador de las Quest) por las aceras de la carretera y las calles del centro, y dos personas esperando en cada parada. Además hay 22 personas de pie repartidas (antes 4) y 4 coches circulando por la manzana de la plaza (antes 2). Todos inventados. En la plaza, el coste simulado en VR sube a 160-560 llamadas por ojo (mediana 350; antes 265). Con la zona del silo, el cementerio y el campo, la plaza queda en 245-590 (mediana 385; 8 vistas).

## Publicado en el servidor
<https://www.andresmartinezsoto.eu/valencia/> (Apache; carpeta `/var/www/html/andreuWP/valencia`, con su propio `.htaccess`, copia en `despliegue/htaccess`). Para actualizar: `./despliegue/subir.sh`. El certificado cubre `www` y el dominio sin ella (ampliado el 27-12-2026). Usar siempre la misma dirección: lo descargado para funcionar sin conexión es distinto en cada una.

## Cielo, colinas y relieve del campo

Todo generado por código; **es ambientación, no datos**.

- **Cielo y calima** (`src/atmosfera.ts`): dispersión de Rayleigh y Mie en forma cerrada, con disco solar, ocaso según la altura del sol y calima de distancia que apaga antes el azul. `?atmosfera=0` deja el degradado anterior.
- **Colinas** (`src/relieve.ts`): horizonte y encinas inventados alrededor del terreno real; no son el relieve de los alrededores.
- **Relieve del campo** (`src/relieve.ts`): junto a la cámara, surcos y terrones desplazados en la geometría, piedras y matas secas. Solo en campo abierto, lejos de casas y caminos. En las Quest no se dibuja el desplazamiento, solo las piedras. `?relieve=0` lo quita junto con las colinas.

## Vecinos realistas

En ordenador y móvil la gente usa catorce personajes (diez adultos y cuatro niños) de [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (licencia MIT, `public/modelos/realistas/LICENSE.txt`). Son **genéricos**: no representan a nadie del pueblo. A lo lejos, y mientras se descargan, se ven las figuras sencillas; las Quest usan las de Quaternius. `?personas=simples` vuelve a las anteriores.

## Recorrido guiado

El botón «🚶 Recorrido guiado» (o `?recorrido=1`) lleva por ocho paradas a pie con un texto en cada una; «🔈 Voz» lo lee con la voz del navegador.

## Coches y rendimiento

En ordenador y móvil los coches se dibujan en código (`src/coches.ts`); en las Quest siguen los de Kenney. Las mallas quietas se juntan por material y zona (`?lotes=0` lo quita).

## Mando de consola

Con un mando Xbox, PlayStation o similar (se detecta al pulsar un botón; en VR mandan los del visor):

| Mando | A pie | Al volante | Vista aérea |
|---|---|---|---|
| Palanca izquierda | andar | dirección | desplazar |
| Palanca derecha | mirar | mirar | girar y acercar |
| A | saltar | freno | bajar a la calle |
| B | correr | marcha atrás / adelante | |
| X | | cambiar de vista | |
| Y | coger el coche | dejarlo | coger el coche |
| Gatillos | | acelerar (derecho) y frenar | |
| LB / RB | bajar y subir volando | LB: cambiar de marcha | |
| Cruceta | hora (lados), tiempo (arriba), volar (abajo) | hora y tiempo | hora, tiempo y volar |
| Vista / Menú | minimapa / ocultar la barra | | |

## Vida en la calle

Todo **inventado**, según la fecha y la hora (`src/vecindario.ts`); `?vecinos=0` lo quita.

- Vecinos sentados a la puerta: de mayo a septiembre, desde las 19:30.
- Gente en la terraza del Bar Sol: mediodía y tarde-noche (en invierno, menos y solo de día).
- Perros y gatos, con ladridos y maullidos sintéticos.
- Humo en las chimeneas de noviembre a marzo.

Con lluvia, la gente y los animales se recogen.

## Sombras, sol según la fecha y campanas

- **Sol** (`src/sol.ts`): posición calculada para la fecha elegida (hoy por defecto, o `?fecha=2026-06-21`) y la hora oficial de la península, con cambio de verano. Se comprueba en `pruebas/probar-sol.ts`.
- **Reloj**: la hora de la escena avanza en tiempo real desde la elegida; `?pausa` la detiene.
- **Sombras** (`src/sombras.ts`): las casas y los árboles las proyectan con una maqueta invisible; la iglesia, la gente, los coches y las pacas, con sus mallas. Fuentes, farolas, rejas y demás mobiliario no dan sombra. No se hacen en las Quest ni en VR. `?sombras=0` las quita. La ortofoto trae además sus propias sombras.
- **Campanas**: dan la hora en punto desde la torre, y también al soltar el deslizador en una hora exacta. El sonido es sintético y el toque, inventado: no son las campanas reales.

## Tiempo atmosférico

Selector de la cabecera, botón «Tiempo» del menú en las gafas o `?tiempo=nublado|lluvia|tormenta` (`src/tiempo.ts`). Cambia el cielo, la luz, la calima y el viento; con lluvia caen gotas, el suelo se oscurece, los pájaros callan y suena el agua; en tormenta hay relámpagos y truenos. Todo se genera por código y **no es el tiempo real**. Los relámpagos son destellos de luz: quien sea sensible a ellos puede quedarse en «Lluvia».

### Luz volumétrica

Rayos de sol entre casas y árboles cuando el sol está a la vista y el cielo despejado (`src/rayos.ts`, `?volumen=0` los quita), y conos de luz bajo las farolas de noche y con tormenta. En VR no se dibujan los rayos; en las Quest, tampoco los conos de las farolas.
