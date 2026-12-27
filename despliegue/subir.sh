#!/bin/sh
# Publica la versión actual en https://www.andresmartinezsoto.eu/valencia/ (carpeta propia en el servidor).
set -e
cd "$(dirname "$0")/.."
npm test
npm run build
rsync -az --delete --exclude .DS_Store dist/ ubuntu@andresmartinezsoto.eu:valencia-subida/
scp -q despliegue/htaccess ubuntu@andresmartinezsoto.eu:valencia-subida/.htaccess
ssh ubuntu@andresmartinezsoto.eu 'sudo rsync -a --delete --chown=www-data:www-data ~/valencia-subida/ /var/www/html/andreuWP/valencia/'
curl -sf -o /dev/null https://www.andresmartinezsoto.eu/valencia/ && echo "Publicado"
