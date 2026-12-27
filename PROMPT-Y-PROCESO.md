# Réplica 3D de Valencia de las Torres: prompt y proceso

Sesión del 26 de diciembre de 2026 con Claude Code.

## 1. Prompt original (tal como llegó)

> # Réplica 3D de Valencia de las Torres con datos reales
> Actúa como desarrollador especializado en SIG y Three.js. Implementa un prototipo navegable de Valencia de las Torres (Badajoz, INE 06139). La primera versión debe cubrir el casco urbano y poder ampliarse al resto del término sin mover los elementos ya creados. Trabaja sobre el repositorio disponible y aprovecha su arquitectura. Si está vacío, usa TypeScript, Vite y Three.js para el visor, y Python con GDAL para preparar los datos.
>
> ## 1. Parte de las capas verificadas
> Usa el ZIP replica-municipal-valencia-de-las-torres.zip descomprimido en el workspace. Inspecciona primero README.md, manifest.json, replica.py y Dockerfile.
> El visor debe empezar con casco-urbano/osm.geojson y casco-urbano/terreno.tif. El recorte mide 1,07 × 1,32 km, contiene 129 elementos OSM y tiene un MDT05 de 5 m. Las capas del término completo están en capas/.
> Descarga el ZIP BU de edificios desde edificios_descarga_oficial.url, o usa un ZIP local si ya está disponible. Convierte el GML con el descargador incluido. Con un ZIP local, ejecuta python3 replica.py --ine 06139 --nombre 'Valencia de las Torres' --salida datos/catastro --zip-catastro /ruta/al/BU.zip --capas catastro. Usa un directorio de salida vacío. La descarga validada contenía 827 huellas y 1.928 partes en todo el municipio. Registra los recuentos que resulten al filtrar el casco urbano.
> Reutiliza replica.py para regenerar o descargar por municipio. Añade comandos documentados de descarga y preparación. La preparación debe consumir también las capas ya descargadas, de modo que se pueda ejecutar localmente con ellas y el visor no dependa de Overpass, Catastro ni del IGN durante la navegación. Si falta una fuente, informa de cuál y conserva las capas disponibles sin inventar datos.
>
> ## 2. Alinea las capas antes de modelar
> Lee el EPSG y el origen desde manifest.json. En este paquete son EPSG:25830 y [241212.5, 4259265.0] en orden este, norte. Convierte los GeoJSON de WGS84 al CRS métrico. En Three.js usa x = este - origenEste, z = origenNorte - norte e y = cota - cotaBase. Usa la misma referencia vertical para casco y municipio.
> Construye la malla de terreno con la geotransformación del GeoTIFF y los centros de píxel. Respeta NoData y usa una sola función de muestreo de cotas para colocar carreteras, edificios y cámara. Verifica la orientación norte y al menos dos puntos cruzados entre capas.
> Convierte los ejes OSM en superficies de calzada. Usa la anchura registrada cuando exista y valores configurables por tipo de vía cuando falte. Conserva los nombres, evita superficies superpuestas en cruces y trata puentes y túneles según los atributos de OSM. Dibuja pasos de peatones a partir de datos presentes o de ajustes manuales expresos.
> Extruye las partes catastrales sobre el terreno, respetando multipolígonos y patios. Usa height_estimated_m si está presente. La estimación inicial es 3,2 m por planta. Etiqueta cualquier altura de reserva como estimada. Usa la huella general cuando falten partes de un edificio y evita extruir de nuevo superficies que ya cubren esas partes.
>
> ## 3. Entrega una primera escena jugable
> Incluye una vista aérea y un recorrido a pie con teclado y ratón, más controles táctiles básicos. Sitúa el inicio en una calle real con suelo válido, nivela la cámara con el terreno y añade colisión básica con los volúmenes de los edificios.
> Aplica un estilo de maqueta con materiales sencillos. Incluye nombres de calles o puntos de interés cuando existan en los datos. Mantén en un archivo de ajustes por ID los cambios manuales de fachadas, comercios, cruces y mobiliario. Volver a importar las capas debe conservar esos ajustes.
> Mantén la preparación geográfica fuera del navegador. Genera recursos estáticos que el visor pueda cargar directamente y agrupa geometrías por material cuando reduzca las llamadas de dibujo. Incluye créditos visibles para OpenStreetMap, IGN/CNIG y Dirección General del Catastro. Mantén el ZIP BU y los GML originales en local y documenta las condiciones de cada fuente y de sus derivados antes de publicar.
>
> ## 4. Comprueba el resultado
> Entrega el proyecto, los comandos exactos para preparar y arrancar la demo, y un README con fuentes, estructura, controles y cómo añadir otro municipio.
> Verifica que la aplicación compila, que se puede recorrer el casco y que desde la vista aérea se reconocen la red de calles, las huellas y el relieve. Comprueba que el norte no está invertido, que los edificios se apoyan en el terreno y que al recargar la escena se conservan los ajustes manuales.
> Si el entorno lo permite, prueba la aplicación en navegador a tamaño de escritorio y móvil. Indica qué pruebas ejecutaste, qué capas se cargaron y qué partes siguen siendo aproximadas. Implementa el prototipo en esta sesión y deja un comando reproducible para arrancarlo.

## 2. Peticiones posteriores, en orden

1. «Quiero poderlo recorrer en móvil y que bajo me ponga el nombre de la calle»
2. «Puedes poner o mezclar vistas tipo streetciew?»
3. «Y joystick para visor mobile?»
4. «Intrgrar oberture maps?»
5. «Y para traer texturas de los edificios?»
6. «Y texturas asfalto de las calles desde mdt o pnoa?»

## 3. Proceso

1. **Entrada.** Correo en Gmail con un enlace a la biblioteca de ChatGPT; descarga del ZIP y revisión de `replica.py` antes de ejecutarlo.
2. **Catastro.** `curl` en macOS no validó el certificado; no se desactivó la verificación y el ZIP se bajó con Chrome. Dentro de Docker sí valida.
3. **Preparación** (Python + GDAL en Docker): terreno a `terreno.bin`, calles a superficies troceadas por los triángulos del terreno, partes catastrales a volúmenes. Referencia fija en `config/06139.json`.
4. **Visor** (Vite + Three.js): una sola función de cotas para todo, vista aérea, recorrido con colisión, rótulos y ajustes por ID.
5. **Pruebas** (`npm test`): cotas contra GDAL, norte, lat/lon, apoyo de edificios, cruce OSM/Catastro, portales y ajustes. En navegador: intentos de atravesar muros, tamaño móvil y joystick con eventos simulados.
6. **Móvil**: rótulo de calle y portal, joystick analógico, servidor en la red local (`npm run movil`).
7. **Foto real**: enlace a Google Street View, sin incrustar ni copiar nada.
8. **Overture Maps**: portales y tres lugares «sin verificar»; descartadas las entradas erróneas.
9. **Texturas**: ortofoto PNOA en tejados, suelo y calles; fachadas y grano del firme generados.

### Tropiezos que conviene recordar

| Problema | Solución |
| --- | --- |
| Fallo de memoria en GDAL | Clonar las geometrías OGR antes de que muera su geometría madre |
| «Descargar y preparar» no funcionaba: `replica.py` usa otra disposición de carpetas | Aceptar las dos y probar con una descarga real |
| Faltaba una fuente y la demo no arrancaba | La preparación avisa y continúa; solo el terreno es imprescindible |
| Muros que podían quedar en el aire | Calcular la base muestreando el perímetro cada metro |
| Comercios de Overture mal situados | Aceptar solo una fuente y marcarlos sin verificar |
| Grano de las texturas en rayas | Generador pseudoaleatorio con semilla |

## 4. Prompt unificado para otro municipio

Versión que recoge lo aprendido. Sustituye lo que va entre corchetes. **No se ha probado tal cual.**

```text
Actúa como desarrollador SIG y Three.js. Crea un prototipo navegable de [MUNICIPIO] (INE [CÓDIGO]),
empezando por el casco urbano y ampliable al término sin mover lo ya creado.

Datos: OpenStreetMap (calles y lugares), MDT05 del IGN (relieve), Catastro INSPIRE BU (edificios por
partes), ortofoto PNOA (tejados, suelo y calles) y direcciones de Overture Maps (números de portal).
Prepara todo fuera del navegador con Python y GDAL en Docker; el visor (TypeScript, Vite, Three.js)
solo carga archivos estáticos. Fija EPSG, origen y cota base una vez y no los recalcules.
Usa una única función de cotas para terreno, calles, edificios y cámara.
Si falta una fuente, avisa y continúa sin inventar datos (el terreno es imprescindible).

Visor: vista aérea con el norte arriba y recorrido a pie con colisión, pensado primero para móvil:
joystick analógico, arrastre para mirar, nombre de calle y número de portal abajo, botón que abre
Street View en el mismo punto y rumbo (enlace, sin incrustar), botón foto aérea / maqueta.
Fachadas generadas al estilo local, declaradas como no reales. Cambios manuales en un archivo por ID.

Fuentes y licencias: créditos visibles; no difundas originales del Catastro; marca como «sin
verificar» los lugares de Overture y descarta los que estén mal situados.

Pruebas automáticas que puedan fallar: cotas contra GDAL, norte, apoyo de edificios en el terreno,
alineación OSM/Catastro, inicio fuera de edificios e imposibilidad de atravesar muros. Prueba en
navegador a escritorio y móvil, y di qué no has probado y qué es aproximado.
Entrega comandos exactos y README.
```

## 5. Comandos

```bash
npm install
scripts/overture.sh     # opcional (necesita uv)
scripts/ortofoto.sh     # opcional
npm run movil           # o npm run demo
npm test
```

Los dos scripts opcionales leen la escena ya preparada: la primera vez, ejecuta antes `npm run preparar` y repítelo después.
