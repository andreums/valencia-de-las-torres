# Cómo se ha creado el mundo virtual de Valencia de las Torres

Réplica 3D navegable del casco urbano de Valencia de las Torres (Badajoz, INE 06139). Este documento recoge el proceso completo: qué se pidió, con qué datos, cómo se construyó, qué falló y qué sigue siendo aproximado.

**Cómo se trabajó:** Andrés dirigía con peticiones cortas, revisaba en el móvil y corregía; Claude Code descargaba, programaba, probaba y avisaba de lo que no sabía.

---

## 1. Punto de partida

Un encargo por escrito con un paquete de datos, y estas reglas:

- Usar datos reales cuando existan y marcar lo aproximado.
- Guardar en local el ZIP de edificios y los GML originales del Catastro.
- Documentar las condiciones de cada fuente y de sus derivados antes de publicar.

## 2. Herramientas

| Pieza | Uso |
| --- | --- |
| Python + GDAL en Docker, sin red | Preparar los datos geográficos |
| TypeScript, Vite y Three.js | Visor 3D en el navegador |
| Claude Code | Desarrollo y comprobaciones |
| ngrok | Enseñar la demo en el móvil |
| MapAnything | Reconstrucción a partir de imágenes, como contraste de algunos modelos |
| laspy, scipy, pyproj | Lectura y análisis del LiDAR |

Coordenadas: EPSG:25830, con origen local (241212,5 / 4259265,0) y cota base de 346 m.

## 3. Datos

| Capa | Fuente |
| --- | --- |
| Huellas y plantas de edificios | Catastro INSPIRE (Building y BuildingPart) |
| Calles, nombres, algunos lugares y árboles | OpenStreetMap |
| Números de portal y lugares | Overture Maps / OpenAddresses |
| Relieve | IGN MDT05 al principio; LiDAR PNOA 2023 después |
| Fotografía aérea | Ortofoto PNOA |
| Aspecto real | Unas veinte fotos propias y vistas de calle |

El casco mide 1,07 × 1,32 km: 684 huellas, 1.460 partes y 106 tramos de vía.

## 4. Fases

### 4.1. La maqueta

Terreno, calles y edificios extruidos. Cada edificio se construye como una envolvente por niveles a partir de las partes del Catastro, apoyada en el terreno. Se añadió exportación a IFC.

### 4.2. Recorrerlo

- Vista aérea y modo a pie, con el nombre de la calle y el portal abajo.
- Joystick táctil, botón de correr y «Ir a calle…».
- Vuelo libre y vuelo virtual automático.
- Enlace «Ver foto real» a Street View en el mismo punto y rumbo.
- Demo en el móvil a través de ngrok.

### 4.3. Ambiente

Cielo y nubes, texturas de la ortofoto y del firme, fachadas generadas, tejados a dos aguas con teja, antenas, chimeneas y canalones, árboles, fuentes y elementos del agua, coches con matrículas de serie no asignada y unas pocas personas, sonido, ciclo de día y noche, y relieve, rugosidad y sombreado de contacto generados por código.

### 4.4. Los sitios del pueblo, modelados a mano

Iglesia de Nuestra Señora de la Asunción, plaza de España y ayuntamiento, Bar Sol, Pilar, gasolinera y silo, hostal Campo Abierto, La Vieja Escuela, piscina municipal y su bar, consultorio médico y cuartel de la Guardia Civil.

### 4.5. Calle a calle

Calles 1ª y 2ª del Castillo, Extremadura, plaza de la iglesia y calle de la Fuente: colores, zócalos, puertas, rejas, balcones, faroles, empedrado y detalles como banderines o la Casa de la Cultura. Se hizo por tramos, no casa por casa.

### 4.6. El arroyo Riscal

La revisión de la calle de la Fuente salió sin puente y sin arroyo. Se añadieron el cauce de lado a lado del pueblo, cuatro puentes, muros, barandillas y la fuente junto al Pilar. El suelo se recorta sobre el cauce y unas paredes invisibles impiden caer.

### 4.7. El LiDAR

Los modelos de elevación locales venían redondeados a metros enteros. Se descargaron del CNIG cuatro teselas de 1 × 1 km (`PNOA_2023_EXT_761/762-4255/4256_H29_NPC02.laz`, unos 104 MB).

**Terreno y arroyo** (puntos de suelo):

| | A ojo | Medido |
| --- | --- | --- |
| Profundidad del cauce | 1,1 m | 1,16 m de mediana (0,65 a 1,78) |
| Anchura | 5 a 7,6 m | 5 a 10,4 m |
| Trazado | calcado de la ortofoto | desviado 1,3 m de mediana, hasta 5,8 m |

El borde del terreno nuevo se funde con el antiguo en 40 m para que no quede un escalón con las zonas de fuera.

**Alturas** (puntos de edificio): se toma el percentil 20 de cada parte, que aproxima el alero, y se mide desde el terreno más alto de su contorno.

- 1.246 partes medidas.
- 137 con una medida poco creíble y 30 sin puntos suficientes: siguen estimadas.
- 38 de edificios modelados a mano: sin tocar.
- Alero mediano: 2,6 m en una planta y 5,1 m en dos.

**Árboles** (puntos de vegetación): se detectan las copas y se toma su altura y diámetro. Quedan 3.441 árboles, de ellos 3.414 inferidos del LiDAR. Se descartan los duplicados y las copas que caen dentro de un edificio.

## 5. Problemas y cómo se resolvieron

| Problema | Solución |
| --- | --- |
| Demasiadas estrellas y farolas sin forma | Menos estrellas y farol con forja y cristal |
| La iglesia quedaba alta frente a la foto | Se rebajó la fachada sur |
| La calle de la Fuente sin puente ni arroyo | Se modelaron los dos |
| Relieve en metros enteros | LiDAR |
| El CNIG numera aquí las teselas en el huso 29 | Buscar `EXT-761` y `EXT-762` |
| `preparar` habría borrado el terreno nuevo | La preparación usa ahora los datos de LiDAR |
| Alturas fijas de 3,2 m por planta en las fachadas | Se ajustaron a los aleros medidos |

## 6. Comprobaciones

- `npm test`: cotas, superficies por nivel, patios, escalones, árboles, agua y calle. Al pasar a LiDAR, la comparación con el modelo antiguo admite 1,5 m, y la del escalón se aplica a todos los cuerpos con alturas distintas.
- Revisión visual en el navegador, recorriendo los sitios cambiados.
- Sin probar en un móvil real los últimos cambios.

## 7. Qué es aproximado o inventado

- **A ojo:** fachadas, colores, puertas y ventanas; modelos singulares; muros, barandillas y puentes del arroyo.
- **Estimado:** las alturas sin medida y la anchura de casi todas las calles.
- **Inventado:** forma de los tejados, antenas y chimeneas, coches, personas y la posición de muchos faroles.
- **Inferido:** la mayoría de los árboles; el centro de una copa no es el tronco.
- **Resolución:** la malla del terreno es de 5 m y no recoge bordillos ni escalones.

## 8. Condiciones antes de publicar

- **OpenStreetMap:** atribución y licencia ODbL; revisar la mezcla con otras capas en `escena.json`.
- **IGN:** mención CC-BY 4.0 de MDT05, LiDAR, PNOA y BTN25.
- **Catastro:** se puede difundir información transformada, no los originales. Sigue sin confirmarse que la geometría reproyectada de `public/datos/` baste como transformación.
- **Google:** varios modelos se hicieron mirando Street View y fichas de Google, y en algunos se procesaron capturas con MapAnything. Sus condiciones no permiten crear contenido a partir de esas imágenes: conviene rehacerlos o contrastarlos con fotos propias.
- **Fotos propias:** no publicar las originales, porque salen matrículas y personas.

## 9. Siguientes pasos

- Probarlo en el móvil, sobre todo el rendimiento con los árboles.
- Fotografiar fachadas de frente para sustituir lo dibujado a ojo.
- Sacar del LiDAR la forma real de los tejados.

---

*Los detalles técnicos y los parámetros de cada parte están en `README.md`.*

*Datos: © colaboradores de OpenStreetMap (ODbL). Dirección General del Catastro. Obra derivada de MDT05-cob1 2008-2015, LiDAR-PNOA 2023, PNOA máxima actualidad y BTN25, CC-BY 4.0 scne.es. Overture Maps Foundation.*
