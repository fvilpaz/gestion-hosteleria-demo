#!/usr/bin/env bash
# Regenera la demo desde la app real:  bash tools/generate.sh [ruta de gestion-hosteleria]
# Usa una instalación DESECHABLE (contenedores ghdemo-*, base de datos en memoria y claves al azar). No lee el .env
# ni toca ninguna instalación existente: demo_refresh borra eventos y aquí solo puede borrar los suyos.
set -euo pipefail

APP="${1:-$HOME/code/github/gestion-hosteleria}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE=ghdemo-gen:local NET=ghdemo-net DB=ghdemo-db WEB=ghdemo-web

for name in "$DB" "$WEB"; do
  if docker container inspect "$name" >/dev/null 2>&1; then echo "Ya existe el contenedor $name: no lo toco." >&2; exit 1; fi
done
if docker network inspect "$NET" >/dev/null 2>&1; then echo "Ya existe la red $NET: no la toco." >&2; exit 1; fi

TMP="$(mktemp -d)"
cleanup() {  # solo borra lo que crea este script
  docker rm -f -v "$WEB" "$DB" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

random() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9'; }
PASSWORD="$(random)"
PG=(-e POSTGRES_DB=demo -e POSTGRES_USER=demo -e "POSTGRES_PASSWORD=$PASSWORD")

docker build -q -f "$APP/deploy/Dockerfile" -t "$IMAGE" "$APP"
docker network create "$NET" >/dev/null
docker run -d --name "$DB" --network "$NET" --network-alias db --tmpfs /var/lib/postgresql/data "${PG[@]}" postgres:17.11 >/dev/null
for _ in $(seq 60); do  # por TCP: así no vale el servidor provisional del primer arranque
  docker exec "$DB" pg_isready -q -h 127.0.0.1 -U demo && break
  sleep 1
done

docker create --name "$WEB" --network "$NET" "${PG[@]}" -e "SECRET_KEY=$(random)" -e DEMO_MODE=true \
  -e HTTPS_ONLY=false -e ALLOWED_HOSTS=testserver "$IMAGE" \
  sh -c 'python manage.py migrate -v0 && python manage.py demo_refresh && python /tmp/capture.py /tmp/site' >/dev/null
docker cp "$HERE/tools/capture.py" "$WEB:/tmp/capture.py"
docker start -a "$WEB"
docker cp "$WEB:/tmp/site/." "$TMP/site"
test -s "$TMP/site/index.html"

# Las fichas tal como las pinta Django: solo para las pruebas (tools/ref no se sube, ver .gitignore)
rm -rf "${HERE:?}/tools/ref"
mv "$TMP/site/_ref" "$HERE/tools/ref"
# Sustituye SOLO lo generado: las páginas de la raíz y static/ (lo escrito a mano vive en assets/ y tools/)
rm -rf "${HERE:?}/static"
rm -f "$HERE"/*.html
cp -r "$TMP/site/." "$HERE/"
echo "Demo regenerada en $HERE"
