#!/usr/bin/env bash
#
# ensureSecrets.sh -- make sure a home's .env carries the API's signing secrets.
#
#   bash bin/ensureSecrets.sh                  # the .env next to this bin/ (the home's)
#   bash bin/ensureSecrets.sh path/to/.env     # any other .env
#   bash bin/ensureSecrets.sh --check  [file]  # report only, change nothing (decide first)
#   bash bin/ensureSecrets.sh --rotate [file]  # REPLACE all three -> signs everyone out
#
# Works the same in ~/naTerenu_dev, ~/naTerenu_prod and the repo (local `code`).
#
# For JWT_SECRET, JWT_REFRESH_SECRET and COOKIE_SECRET (and the field-encryption key
# FIELD_ENCRYPTION_KEY, made once and never rotated -- below):
#   * missing, empty, or still a CHANGE_ME_... placeholder -> a new random value
#     (openssl rand -hex 32), written once;
#   * already set to a real value -> KEPT. Changing one signs every user out,
#     so that only happens with --rotate.
# Each home gets its own values: running this in dev and in prod can never produce
# the same secret, which is what keeps a dev token from being a valid prod login.
#
# It NEVER prints a value. It keeps a backup of the .env as it was (mode 600) and
# says where; delete it once the API is up, because it holds the old values.
# It also reports -- names only -- whether DB_HOST/DB_USER/DB_PASSWORD/DB_NAME
# are present, since the API refuses to start without them (src/loadEnv.ts).
#
# Since 2026-10-06 the API refuses to start on dev and prod without the three
# secrets (src/loadEnv.ts); before that it signed tokens with the public fallbacks.

set -euo pipefail

ROTATE=0
CHECK=0
case "${1:-}" in
    --rotate) ROTATE=1; shift ;;
    --check)  CHECK=1;  shift ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${1:-${SCRIPT_DIR}/../.env}"
ENV_FILE="$(cd "$(dirname "${ENV_FILE}")" && pwd)/$(basename "${ENV_FILE}")"

SECRETS=(JWT_SECRET JWT_REFRESH_SECRET COOKIE_SECRET)
DB_VARS=(DB_HOST DB_USER DB_PASSWORD DB_NAME)

command -v openssl >/dev/null 2>&1 || { echo "ERROR: openssl not found" >&2; exit 1; }

if [ ! -f "${ENV_FILE}" ]; then
    if [ "${CHECK}" = "1" ]; then
        echo "NOTE: ${ENV_FILE} does not exist -- all three secrets and the DB settings would be needed."
        exit 0
    fi
    echo "NOTE: ${ENV_FILE} did not exist -- creating it (mode 600)."
    ( umask 077; : > "${ENV_FILE}" )
fi

# The value the API would read: the LAST uncommented KEY= line, one layer of
# quotes stripped -- the same rule as envFileGet in basicExports.sh.
current_value() {
    sed -n "s/^[[:space:]]*$1=//p" "${ENV_FILE}" | tail -1 | sed -e "s/^[\"']//" -e "s/[\"']$//"
}
count_lines() { grep -cE "^[[:space:]]*$1=" "${ENV_FILE}" || true; }

if [ "${CHECK}" = "0" ]; then
STAMP="$(date +%Y%m%d-%H%M%S)"
# mktemp, not a bare timestamp: two runs in the same second would otherwise share
# one name, and the second (no-change) run would delete the first run's backup.
BACKUP="$(mktemp "${ENV_FILE}.bak-${STAMP}-XXXXXX")"
cat "${ENV_FILE}" > "${BACKUP}"
chmod 600 "${BACKUP}"
fi

changed=0
echo "Secrets in ${ENV_FILE}:"
for key in "${SECRETS[@]}"; do
    value="$(current_value "${key}")"
    reason=""
    if [ "${ROTATE}" = "1" ]; then
        reason="rotated"
    elif [ -z "${value}" ]; then
        reason="added"
    elif [[ "${value}" == CHANGE_ME* ]]; then
        reason="replaced (was a CHANGE_ME placeholder)"
    fi

    if [ -n "${reason}" ] && [ "${CHECK}" = "1" ]; then
        echo "  ${key}: would be ${reason%% *} -- signs out everyone holding a token signed with the old value"
        changed=1
    elif [ -n "${reason}" ]; then
        # Drop every existing line for the key (duplicates too), then append one.
        tmp="$(mktemp)"
        awk -v k="${key}" '{ line=$0; sub(/^[ \t]+/, "", line) } index(line, k "=") != 1' "${ENV_FILE}" > "${tmp}"
        cat "${tmp}" > "${ENV_FILE}"   # cat, not mv: keeps the file's owner and mode
        rm -f "${tmp}"
        [ -n "$(tail -c1 "${ENV_FILE}")" ] && echo >> "${ENV_FILE}"
        echo "${key}=$(openssl rand -hex 32)" >> "${ENV_FILE}"
        changed=1
        echo "  ${key}: ${reason}"
    else
        dup="$(count_lines "${key}")"
        [ "${dup}" -gt 1 ] && echo "  ${key}: kept (WARNING: ${dup} lines -- the last one wins)" || echo "  ${key}: kept"
    fi
done

# The field-encryption key (PLAN §5.7; src/common/crypto): AES-256-GCM for members' OIBs and
# chat texts, one key per home (code, dev, prod), 64 hex characters. Made once, NEVER replaced
# here, not even with --rotate: whatever it encrypted would become unreadable. LOSING IT LOSES
# THAT DATA -- after it is made on dev and prod, copy it into the password manager
# (docs/RUNBOOK-environments.md "The field-encryption key").
fieldkey="$(current_value FIELD_ENCRYPTION_KEY)"
if [[ "${fieldkey}" =~ ^[0-9a-fA-F]{64}$ ]]; then
    echo "  FIELD_ENCRYPTION_KEY: kept (never rotated; keep its copy in the password manager)"
elif [ -n "${fieldkey}" ]; then
    echo "  FIELD_ENCRYPTION_KEY: SET BUT NOT 64 HEX CHARACTERS -- left alone. If nothing is encrypted with it yet, empty it and run this again."
elif [ "${CHECK}" = "1" ]; then
    echo "  FIELD_ENCRYPTION_KEY: would be added"
    changed=1
else
    tmp="$(mktemp)"
    awk '{ line=$0; sub(/^[ \t]+/, "", line) } index(line, "FIELD_ENCRYPTION_KEY=") != 1' "${ENV_FILE}" > "${tmp}"
    cat "${tmp}" > "${ENV_FILE}"
    rm -f "${tmp}"
    [ -n "$(tail -c1 "${ENV_FILE}")" ] && echo >> "${ENV_FILE}"
    echo "FIELD_ENCRYPTION_KEY=$(openssl rand -hex 32)" >> "${ENV_FILE}"
    changed=1
    echo "  FIELD_ENCRYPTION_KEY: added -- on dev / prod copy it into the password manager now (losing it loses the OIBs and chat texts)"
fi

[ "${CHECK}" = "0" ] && chmod 600 "${ENV_FILE}"

echo "Database settings (names only):"
for key in "${DB_VARS[@]}"; do
    if [ -n "$(current_value "${key}")" ]; then
        dup="$(count_lines "${key}")"
        [ "${dup}" -gt 1 ] && echo "  ${key}: present (WARNING: ${dup} lines -- the last one wins)" || echo "  ${key}: present"
    else
        echo "  ${key}: MISSING -- the API will refuse to start"
    fi
done

if [ "${CHECK}" = "1" ]; then
    echo
    if [ "${changed}" = "1" ]; then
        echo "Check only, nothing written. To write the missing ones: bash bin/ensureSecrets.sh"
    else
        echo "Check only. All are set: nothing to do, nobody is signed out."
    fi
elif [ "${changed}" = "1" ]; then
    case "$(basename "$(dirname "${ENV_FILE}")")" in
        naTerenu_dev)   pm2name="naTerenuApiDev" ;;
        naTerenu_prod)  pm2name="naTerenuApiProd" ;;
        *)            pm2name="" ;;
    esac
    echo
    echo "The new values take effect when the API restarts, and every user is signed"
    echo "out once (their old tokens no longer verify)."
    [ -n "${pm2name}" ] && echo "  pm2 reload ${pm2name} --update-env"
    echo "Backup of the previous .env (holds the OLD values -- delete it once the API is up):"
    echo "  rm ${BACKUP}"
else
    rm -f "${BACKUP}"
    echo
    echo "Nothing changed."
fi
