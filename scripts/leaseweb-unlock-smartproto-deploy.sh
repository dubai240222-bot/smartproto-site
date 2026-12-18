#!/usr/bin/env bash
# SmartProto Leaseweb — one-shot installer (run as root, after review).
#
# Replaces health-only SSH with a command allowlist for smartproto-deploy.
# Does NOT grant root shell, full sudo, or raw docker.
# Does NOT touch other projects, SQLite, media, or .env.
#
# Usage:
#   sudo bash leaseweb-unlock-smartproto-deploy.sh
#   sudo bash leaseweb-unlock-smartproto-deploy.sh --codex-pubkey /path/to/codex.pub
#   sudo bash leaseweb-unlock-smartproto-deploy.sh --rollback
#
set -euo pipefail

USER_NAME="smartproto-deploy"
APP_DIR="/srv/projects/smartproto/app"
DATA_DIR="/srv/projects/smartproto/data"
IMAGES_DIR="/srv/projects/smartproto/images"
COMPOSE_FILE="docker-compose.leaseweb.yml"
PROJECT_NAME="smartproto"
WEB_SVC="smartproto-web"
WORKER_SVC="smartproto-worker"
GATE="/usr/local/sbin/smartproto-ssh-gate"
APPLY="/usr/local/sbin/smartproto-apply"
SUDOERS="/etc/sudoers.d/smartproto-deploy"
AUTH_KEYS=""
BACKUP_ROOT="/root/smartproto-access-backup"

CURSOR_PUBKEY="${CURSOR_SSH_PUBKEY:-ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHGy9C2UKY4E+xZVOsJfm4zgoxIRbJG1aFGQgjGYI6P8 cursor-cloud-smartproto}"
CODEX_PUBKEY_FILE=""
ROLLBACK=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --rollback) ROLLBACK=1; shift ;;
    --codex-pubkey) CODEX_PUBKEY_FILE="${2:-}"; shift 2 ;;
    --cursor-pubkey) CURSOR_PUBKEY="${2:-}"; shift 2 ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
done

die() { echo "ABORT: $*" >&2; exit 1; }

[[ "$(id -u)" -eq 0 ]] || die "run as root"

latest_backup() {
  ls -1dt "${BACKUP_ROOT}"-* 2>/dev/null | head -1 || true
}

if [[ "$ROLLBACK" -eq 1 ]]; then
  B="$(latest_backup)"
  [[ -n "$B" && -d "$B" ]] || die "no backup under ${BACKUP_ROOT}-*"
  echo "rollback from $B"
  id "$USER_NAME" >/dev/null || die "user $USER_NAME missing"
  HOME_DIR="$(getent passwd "$USER_NAME" | cut -d: -f6)"
  AUTH_KEYS="${HOME_DIR}/.ssh/authorized_keys"
  [[ -f "$B/authorized_keys" ]] && cp -a "$B/authorized_keys" "$AUTH_KEYS"
  if [[ -f "$B/sudoers" ]]; then
    cp -a "$B/sudoers" "$SUDOERS"
    chmod 440 "$SUDOERS"
  else
    rm -f "$SUDOERS"
  fi
  visudo -cf "$SUDOERS" 2>/dev/null || rm -f "$SUDOERS"
  echo "restored authorized_keys and sudoers. gate/apply files left in place (harmless)."
  exit 0
fi

id "$USER_NAME" >/dev/null 2>&1 || die "user $USER_NAME does not exist"
HOME_DIR="$(getent passwd "$USER_NAME" | cut -d: -f6)"
AUTH_KEYS="${HOME_DIR}/.ssh/authorized_keys"
[[ -d "$APP_DIR" ]] || die "missing $APP_DIR"
[[ -f "$APP_DIR/$COMPOSE_FILE" ]] || die "missing $APP_DIR/$COMPOSE_FILE"
[[ -d "$DATA_DIR" ]] || die "missing $DATA_DIR"
[[ -d "$IMAGES_DIR" ]] || die "missing $IMAGES_DIR"
[[ -f "$AUTH_KEYS" ]] || die "missing $AUTH_KEYS"
command -v docker >/dev/null || die "docker not found"
command -v visudo >/dev/null || die "visudo not found"
real_app="$(readlink -f "$APP_DIR")"
[[ "$real_app" == /srv/projects/smartproto/app ]] || die "APP_DIR must resolve to /srv/projects/smartproto/app (got $real_app)"

CODEX_PUBKEY=""
if [[ -n "$CODEX_PUBKEY_FILE" ]]; then
  [[ -f "$CODEX_PUBKEY_FILE" ]] || die "codex pubkey file not found"
  CODEX_PUBKEY="$(tr -d '\r' < "$CODEX_PUBKEY_FILE" | awk '/^ssh-/{print; exit}')"
  [[ -n "$CODEX_PUBKEY" ]] || die "codex pubkey file has no ssh- line"
fi

echo "$CURSOR_PUBKEY" | grep -q '^ssh-ed25519 ' || die "cursor pubkey looks wrong"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP="${BACKUP_ROOT}-${STAMP}"
mkdir -p "$BACKUP"
chmod 700 "$BACKUP"
cp -a "$AUTH_KEYS" "$BACKUP/authorized_keys"
[[ -f "$SUDOERS" ]] && cp -a "$SUDOERS" "$BACKUP/sudoers"
echo "backup: $BACKUP"

# --- apply (root, via sudoers only) ---
cat > "$APPLY" <<'APPLY'
#!/usr/bin/env bash
set -euo pipefail
APP_DIR="/srv/projects/smartproto/app"
COMPOSE_FILE="docker-compose.leaseweb.yml"
PROJECT_NAME="smartproto"
WEB_SVC="smartproto-web"
WORKER_SVC="smartproto-worker"
LAST_WEB="${APP_DIR}/.smartproto-last-web.ref"
LAST_WORKER="${APP_DIR}/.smartproto-last-worker.ref"
LOCK="/var/lock/smartproto-apply.lock"

die() { echo "ABORT: $*" >&2; exit 1; }
[[ "$(id -u)" -eq 0 ]] || die "apply must run as root"
[[ "$(readlink -f "$APP_DIR")" == /srv/projects/smartproto/app ]] || die "bad APP_DIR"
[[ -f "$APP_DIR/$COMPOSE_FILE" ]] || die "compose missing"
cd "$APP_DIR"

ref_ok() {
  [[ "${1:-}" =~ ^(main|cursor/[a-z0-9._-]+|[0-9a-f]{7,40})$ ]]
}

compose() {
  docker compose -f "$APP_DIR/$COMPOSE_FILE" -p "$PROJECT_NAME" "$@"
}

checkout_ref() {
  local ref="$1"
  ref_ok "$ref" || die "ref not allowed: $ref"
  git -C "$APP_DIR" fetch --prune origin
  if git -C "$APP_DIR" rev-parse --verify -q "origin/$ref" >/dev/null; then
    git -C "$APP_DIR" checkout -q -B "$ref" "origin/$ref"
  else
    git -C "$APP_DIR" checkout -q --detach "$ref"
  fi
}

save_head() {
  git -C "$APP_DIR" rev-parse HEAD > "$1"
}

exec 9>"$LOCK"
flock -n 9 || die "another apply is running"

action="${1:-}"
shift || true
case "$action" in
  ps)
    compose ps
    ;;
  health)
    curl -fsS --max-time 8 http://127.0.0.1:3100/api/health
    echo
    ;;
  git-head)
    git -C "$APP_DIR" rev-parse --abbrev-ref HEAD
    git -C "$APP_DIR" rev-parse --short HEAD
    git -C "$APP_DIR" status -sb
    ;;
  deploy-web)
    ref="${1:-}"
    [[ -n "$ref" ]] || die "deploy-web needs ref"
    save_head "$LAST_WEB"
    checkout_ref "$ref"
    compose up -d --build --no-deps "$WEB_SVC"
    compose ps "$WEB_SVC"
    ;;
  deploy-worker)
    ref="${1:-}"
    [[ -n "$ref" ]] || die "deploy-worker needs ref"
    save_head "$LAST_WORKER"
    checkout_ref "$ref"
    # Recreate existing worker only. Never scale a second replica.
    compose up -d --build --no-deps "$WORKER_SVC" || \
      compose --profile worker up -d --build --no-deps "$WORKER_SVC"
    compose ps "$WORKER_SVC" || true
    ;;
  rollback-web)
    [[ -s "$LAST_WEB" ]] || die "no web rollback ref"
    checkout_ref "$(tr -d '[:space:]' < "$LAST_WEB")"
    compose up -d --build --no-deps "$WEB_SVC"
    compose ps "$WEB_SVC"
    ;;
  rollback-worker)
    [[ -s "$LAST_WORKER" ]] || die "no worker rollback ref"
    checkout_ref "$(tr -d '[:space:]' < "$LAST_WORKER")"
    compose up -d --build --no-deps "$WORKER_SVC" || \
      compose --profile worker up -d --build --no-deps "$WORKER_SVC"
    compose ps "$WORKER_SVC" || true
    ;;
  *)
    die "apply action not allowed: $action"
    ;;
esac
APPLY
chmod 750 "$APPLY"

# --- ssh command gate (runs as smartproto-deploy) ---
cat > "$GATE" <<'GATE'
#!/usr/bin/env bash
set -euo pipefail
APPLY="/usr/local/sbin/smartproto-apply"
raw="${SSH_ORIGINAL_COMMAND:-health}"
# Reject metacharacters / shell chaining.
if [[ "$raw" =~ [\;\|\&\`\$\(\)\<\>\n] ]]; then
  echo "ABORT: command rejected" >&2
  exit 2
fi
# shellcheck disable=SC2206
set -- $raw
verb="${1:-health}"
arg="${2:-}"
case "$verb" in
  health) exec sudo -n "$APPLY" health ;;
  ps) exec sudo -n "$APPLY" ps ;;
  git-head) exec sudo -n "$APPLY" git-head ;;
  deploy-web)
    [[ -n "$arg" ]] || { echo "ABORT: deploy-web needs ref" >&2; exit 2; }
    exec sudo -n "$APPLY" deploy-web "$arg"
    ;;
  deploy-worker)
    [[ -n "$arg" ]] || { echo "ABORT: deploy-worker needs ref" >&2; exit 2; }
    exec sudo -n "$APPLY" deploy-worker "$arg"
    ;;
  rollback-web) exec sudo -n "$APPLY" rollback-web ;;
  rollback-worker) exec sudo -n "$APPLY" rollback-worker ;;
  *)
    echo "ABORT: not allowed: $verb" >&2
    echo "allowed: health ps git-head deploy-web <ref> deploy-worker <ref> rollback-web rollback-worker" >&2
    exit 2
    ;;
esac
GATE
chmod 755 "$GATE"

cat > "$SUDOERS" <<SUDO
# SmartProto deploy allowlist — no shell, no raw docker.
Defaults:${USER_NAME} !requiretty
${USER_NAME} ALL=(root) NOPASSWD: ${APPLY}
SUDO
chmod 440 "$SUDOERS"
visudo -cf "$SUDOERS" || { rm -f "$SUDOERS"; die "sudoers failed visudo"; }

opts='command="/usr/local/sbin/smartproto-ssh-gate",no-agent-forwarding,no-port-forwarding,no-X11-forwarding,no-pty'

tmp="$(mktemp)"
{
  echo "# managed by leaseweb-unlock-smartproto-deploy.sh ${STAMP}"
  echo "# previous authorized_keys saved under ${BACKUP}"
  echo "${opts} ${CURSOR_PUBKEY}"
  if [[ -n "$CODEX_PUBKEY" ]]; then
    echo "${opts} ${CODEX_PUBKEY}"
  fi
} > "$tmp"
chown "$USER_NAME":"$USER_NAME" "$tmp" 2>/dev/null || chown "$USER_NAME" "$tmp"
chmod 600 "$tmp"
mv "$tmp" "$AUTH_KEYS"
chmod 600 "$AUTH_KEYS"
chown "$USER_NAME":"$USER_NAME" "$AUTH_KEYS" 2>/dev/null || chown "$USER_NAME" "$AUTH_KEYS"

echo
echo "OK. health-only replaced with allowlist gate."
echo "backup: $BACKUP"
echo "rollback: sudo bash $0 --rollback"
echo
echo "Cursor / Codex SSH commands (no shell):"
echo "  ssh ${USER_NAME}@HOST health"
echo "  ssh ${USER_NAME}@HOST ps"
echo "  ssh ${USER_NAME}@HOST git-head"
echo "  ssh ${USER_NAME}@HOST 'deploy-web cursor/sp-contact-form-16d4'"
echo "  ssh ${USER_NAME}@HOST rollback-web"
echo
echo "Codex: pass --codex-pubkey FILE if not done this run."
