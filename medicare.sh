#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  MediCare — lancement de la plateforme (Docker)
#
#  ./medicare.sh              Démarre (ou met à jour) la plateforme
#  ./medicare.sh stop         Arrête la plateforme (les données sont conservées)
#  ./medicare.sh restart      Redémarre
#  ./medicare.sh status       État des services
#  ./medicare.sh logs [svc]   Logs en direct (backend, frontend, mongo)
#  ./medicare.sh seed         Recharge les données de démo (EFFACE la base)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

cd "$(dirname "$0")"

# ── Affichage ────────────────────────────────────────────────────────────────
if [ -t 1 ]; then
  BLUE=$'\e[34m'; GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RED=$'\e[31m'; BOLD=$'\e[1m'; RESET=$'\e[0m'
else
  BLUE=''; GREEN=''; YELLOW=''; RED=''; BOLD=''; RESET=''
fi
info()  { echo "${BLUE}▸${RESET} $*"; }
ok()    { echo "${GREEN}✔${RESET} $*"; }
warn()  { echo "${YELLOW}⚠${RESET} $*"; }
fail()  { echo "${RED}✖${RESET} $*" >&2; exit 1; }

# ── Lecture d'une variable du fichier .env ───────────────────────────────────
env_get() {
  local value
  value=$(grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r' || true)
  echo "${value:-$2}"
}

# ── Prérequis ────────────────────────────────────────────────────────────────
check_docker() {
  command -v docker >/dev/null 2>&1 || fail "Docker n'est pas installé."
  docker info >/dev/null 2>&1 || fail "Docker ne répond pas. Lancez Docker Desktop puis relancez ce script."
  docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 est requis."
}

# ── Premier lancement : création du .env avec un secret JWT généré ───────────
ensure_env() {
  if [ ! -f .env ]; then
    [ -f .env.docker.example ] || fail "Fichier .env.docker.example introuvable."
    info "Premier lancement : création du fichier .env"
    local secret
    if command -v openssl >/dev/null 2>&1; then
      secret=$(openssl rand -hex 32)
    else
      secret=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
    fi
    sed "s/^JWT_SECRET=.*/JWT_SECRET=${secret}/" .env.docker.example > .env
    ok ".env créé avec un JWT_SECRET aléatoire (SMTP / JaaS à compléter si besoin)"
  fi

  [ -n "$(env_get JWT_SECRET '')" ] || fail "JWT_SECRET est vide dans .env."

  local key
  key=$(env_get JAAS_PRIVATE_KEY_PATH ./backend/jaas-private-key.pem)
  if [ ! -f "$key" ]; then
    warn "Clé JaaS introuvable ($key) : la téléconsultation ne fonctionnera pas."
  fi
}

# ── Données de démo ──────────────────────────────────────────────────────────
db_user_count() {
  docker compose exec -T mongo mongosh --quiet medicare \
    --eval "db.users.countDocuments()" 2>/dev/null | tr -d '\r[:space:]' || echo "?"
}

run_seed() {
  echo
  warn "${BOLD}Le seed EFFACE toutes les données existantes${RESET} puis charge les données de démo."
  local answer=""
  read -r -p "Continuer ? [o/N] " answer || true
  [[ "$answer" =~ ^[oOyY]$ ]] || { info "Seed annulé."; return; }
  docker compose exec -T backend node dist/seed.js
  ok "Données de démo chargées."
}

open_browser() {
  [ -z "${MEDICARE_NO_BROWSER:-}" ] || return 0
  case "${OSTYPE:-}" in
    msys*|cygwin*) start "" "$1" >/dev/null 2>&1 || true ;;
    darwin*)       open "$1"      >/dev/null 2>&1 || true ;;
    *)             command -v xdg-open >/dev/null 2>&1 && xdg-open "$1" >/dev/null 2>&1 || true ;;
  esac
}

# ── Commandes ────────────────────────────────────────────────────────────────
cmd_start() {
  check_docker
  ensure_env

  info "Construction des images et démarrage des services (peut prendre quelques minutes la première fois)…"
  if ! docker compose up -d --build --wait; then
    docker compose ps
    fail "Un service n'a pas démarré correctement. Consultez : ./medicare.sh logs"
  fi

  local url
  url=$(env_get PUBLIC_URL "http://localhost:$(env_get APP_PORT 8080)")
  echo
  ok "${BOLD}MediCare est en ligne → ${url}${RESET}"

  if [ "$(db_user_count)" = "0" ]; then
    echo
    info "La base de données est vide."
    run_seed
  fi

  open_browser "$url"
}

cmd_stop() {
  check_docker
  info "Arrêt de la plateforme…"
  docker compose stop
  ok "Plateforme arrêtée (données conservées)."
}

usage() {
  sed -n '3p;5,10p' "$0" | sed 's/^# \{0,2\}//'
}

case "${1:-start}" in
  start|up)      cmd_start ;;
  stop|down)     cmd_stop ;;
  restart)       cmd_stop; cmd_start ;;
  status|ps)     check_docker; docker compose ps ;;
  logs)          check_docker; shift; docker compose logs -f --tail 100 "$@" ;;
  seed)          check_docker; run_seed ;;
  help|-h|--help) usage ;;
  *)             usage; exit 1 ;;
esac
