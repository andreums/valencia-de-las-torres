# Valencia de las Torres en datos geográficos

Prueba del descargador con Valencia de las Torres, Badajoz, código INE 06139. La descarga se realizó el 26 de diciembre de 2026.

| Archivo | Contenido |
| --- | --- |
| `capas/limite.geojson` | Límite municipal en WGS84 |
| `capas/osm.geojson` | 505 elementos de OpenStreetMap recortados al término, entre ellos 60 tramos residenciales y 376 caminos etiquetados como `track` |
| `capas/terreno.tif` | Relieve MDT05 de todo el término en un marco rectangular, en EPSG:25830 y con píxeles de 5 m |
| `casco-urbano/osm.geojson` | Elementos de OpenStreetMap recortados a la zona de arranque en el casco urbano |
| `casco-urbano/terreno.tif` | Recorte del mismo MDT05, alineado con la cuadrícula del término completo |
| `manifest.json` | Fuentes, recuentos, coordenadas y origen común para la escena |

Abre los GeoJSON y el GeoTIFF en QGIS. Para Three.js, proyecta los vectores a EPSG:25830 y resta el origen en metros del manifiesto. Usa ese mismo origen para cualquiera de los dos recortes de terreno.

## Edificios

El [ZIP oficial BU de Valencia de las Torres](https://www.catastro.hacienda.gob.es/INSPIRE/Buildings/06/06139-VALENCIA%20DE%20LAS%20TORRES/A.ES.SDGC.BU.06139.zip) contiene el GML catastral. En la prueba se verificaron 827 huellas y 1.928 partes de edificio. De ellas, 1.918 tenían plantas sobre rasante. El número de plantas describe las partes. La altura para extrusión se estima por defecto a 3,2 m por planta.

## Repetir la descarga

Con Docker desde la carpeta descomprimida:

```bash
docker build -t replica-municipal .
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/datos" replica-municipal \
  --ine 06139 --nombre 'Valencia de las Torres' --salida /datos/descarga
```

Con Python 3 y las bibliotecas GDAL de Python instaladas:

```bash
python3 replica.py --ine 06139 --nombre 'Valencia de las Torres' --salida descarga
```

El directorio de salida debe estar vacío. Para convertir solamente los edificios, añade `--capas catastro`. También puedes añadir `--zip-catastro archivo.zip` para usar un ZIP BU que ya hayas descargado. El script conserva las capas terminadas si falla un proveedor. El recorte de casco urbano de este paquete se generó después de la descarga municipal, usando la envolvente de las vías etiquetadas como residenciales y un margen de 200 m.

## Fuentes

- © colaboradores de OpenStreetMap. [Licencia ODbL](https://www.openstreetmap.org/copyright).
- Obra derivada de MDT05-cob1 2008-2015 CC-BY 4.0 scne.es. [Ficha y descarga de CNIG](https://centrodedescargas.cnig.es/CentroDescargas/modelo-digital-terreno-mdt05-primera-cobertura).
- Dirección General del Catastro. El enlace anterior descarga los edificios desde la fuente oficial. [Condiciones del servicio INSPIRE](https://www.catastro.hacienda.gob.es/webinspire/documentos/Licencia.pdf).
