#!/bin/bash
# ---------------------------------------------------------------------------------------------------------------------------
# THE UPTIME CHECK THAT MAILS (task 27; docs/RUNBOOK-environments.md §7). WRITTEN, NOT INSTALLED: the runbook's §7 adds its
# cron line once the server exists.
#
# It asks each address (10 s, no cache); an address is DOWN when it does not answer 200 -- the API's GET /api/v1/check/health
# answers 503 naming the part that failed: the database, the jobs worker (stalled / off) or the daily steps (late / failing).
# A state file remembers, per address, its state and how many runs in a row it failed, so it MAILS ONCE when an address has
# failed FAILS_BEFORE_MAIL runs in a row (default 2: with a run every 5 minutes, an outage of 5-10 minutes -- a pm2 restart
# does not mail), and ONCE when it answers again. Nothing else is ever mailed.
#
#   bash bin/uptimeCheck.sh                  # in a home on the box: this home's API health and app host (from hosts.ts' names)
#   bash bin/uptimeCheck.sh --dry-run        # the same, but a mail is PRINTED, not sent
#   CHECKS="api=https://api.naterenu.app/api/v1/check/health app=https://app.naterenu.app/" bash bin/uptimeCheck.sh
#
#   cron, one line per home (§7):
#   */5 * * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/uptimeCheck.sh >> /home/ec2-user/naTerenu_prod/logs/uptime.log 2>&1
#
# The mail goes through Amazon SES's SMTP with the home's own SMTP_USER / SMTP_PASS (.env; the API's own credentials) by curl
# -- the box has no sendmail -- to UPTIME_MAIL_TO (.env; one address). The password goes to curl in a netrc file (mode 600,
# deleted at once), never on a command line. Settings, from the environment or the home's .env:
#   CHECKS              "label=url label=url ..." (default: api + app of this home's environment)
#   UPTIME_MAIL_TO      who is told (required unless --dry-run)
#   UPTIME_MAIL_FROM    default "Na Terenu uptime <noreply@naterenu.app>"
#   FAILS_BEFORE_MAIL   default 2
#   UPTIME_STATE        the state file (default <home>/logs/uptime.state)
#   SMTP_HOST / SMTP_PORT   default email-smtp.eu-central-1.amazonaws.com / 465
# IT CANNOT SEE THE BOX ITSELF GO DOWN (it runs there): that is the Route 53 health check's job (§7, outside the box).
# Exit: 0 all up, 1 something down, 2 a setting is missing.
# ---------------------------------------------------------------------------------------------------------------------------
set -u
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
source "$(dirname "${0}")/basicExports.sh" || exit 2
ENV_FILE="${HOMEDIR%/}/.env"
setting() { local v="${!1:-}"; [ -n "$v" ] && { echo "$v"; return; }; envFileGet "$1" "${ENV_FILE}" 2>/dev/null; }

case "${DEPLOY_ENV}" in
    prod) DEFAULT_CHECKS="api=https://api.naterenu.app/api/v1/check/health app=https://app.naterenu.app/" ;;
    dev)  DEFAULT_CHECKS="api=https://api.dev.naterenu.app/api/v1/check/health app=https://app.dev.naterenu.app/" ;;
    *)    DEFAULT_CHECKS="api=http://localhost:5190/api/v1/check/health" ;;
esac
CHECKS="$(setting CHECKS)"; CHECKS="${CHECKS:-${DEFAULT_CHECKS}}"
MAIL_TO="$(setting UPTIME_MAIL_TO)"
MAIL_FROM="$(setting UPTIME_MAIL_FROM)"; MAIL_FROM="${MAIL_FROM:-Na Terenu uptime <noreply@naterenu.app>}"
FAILS_BEFORE_MAIL="$(setting FAILS_BEFORE_MAIL)"; FAILS_BEFORE_MAIL="${FAILS_BEFORE_MAIL:-2}"
STATE="$(setting UPTIME_STATE)"; STATE="${STATE:-${HOMEDIR%/}/logs/uptime.state}"
SMTP_HOST="$(setting SMTP_HOST)"; SMTP_HOST="${SMTP_HOST:-email-smtp.eu-central-1.amazonaws.com}"
SMTP_PORT="$(setting SMTP_PORT)"; SMTP_PORT="${SMTP_PORT:-465}"
if [ "${DRY}" != "1" ] && [ -z "${MAIL_TO}" ]; then
    echo "$(date '+%F %T') ERROR: UPTIME_MAIL_TO is not set (in ${ENV_FILE} or the environment): nobody would be told." >&2; exit 2
fi
[[ "${FAILS_BEFORE_MAIL}" =~ ^[1-9][0-9]*$ ]] || { echo "ERROR: FAILS_BEFORE_MAIL must be a number >= 1" >&2; exit 2; }
mkdir -p "$(dirname "${STATE}")"; touch "${STATE}"

# mail SUBJECT BODY -> sent through SES's SMTP (or printed with --dry-run)
mail() {
    local subject="[Na Terenu ${DEPLOY_ENV}] $1" body="$2" msg netrc host
    if [ "${DRY}" = "1" ]; then printf -- '--- DRY RUN: would mail %s\nSubject: %s\n\n%s\n---\n' "${MAIL_TO:-<UPTIME_MAIL_TO>}" "${subject}" "${body}"; return 0; fi
    local user pass; user="$(setting SMTP_USER)"; pass="$(setting SMTP_PASS)"
    [ -n "${user}" ] && [ -n "${pass}" ] || { echo "$(date '+%F %T') ERROR: no SMTP_USER / SMTP_PASS in ${ENV_FILE}: cannot mail '${subject}'" >&2; return 1; }
    msg="$(mktemp)"; netrc="$(mktemp)"; chmod 600 "${netrc}"
    printf 'machine %s login %s password %s\n' "${SMTP_HOST}" "${user}" "${pass}" > "${netrc}"
    host="$(hostname 2>/dev/null)"
    printf 'From: %s\r\nTo: %s\r\nSubject: %s\r\nDate: %s\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n%s\r\n\r\n-- \r\nbin/uptimeCheck.sh on %s (docs/RUNBOOK-environments.md section 7)\r\n' \
        "${MAIL_FROM}" "${MAIL_TO}" "${subject}" "$(LC_ALL=C date -R)" "${body}" "${host}" > "${msg}"
    local from_addr; from_addr="$(echo "${MAIL_FROM}" | sed -E 's/.*<([^>]+)>.*/\1/')"
    curl --silent --show-error --ssl-reqd --max-time 30 --url "smtps://${SMTP_HOST}:${SMTP_PORT}" --netrc-file "${netrc}" \
        --mail-from "${from_addr}" --mail-rcpt "${MAIL_TO}" --upload-file "${msg}"
    local rc=$?
    rm -f "${msg}" "${netrc}"
    [ ${rc} = 0 ] || echo "$(date '+%F %T') ERROR: the mail '${subject}' was not sent (curl ${rc})" >&2
    return ${rc}
}

# the state file: one line per label -- "<label> <up|down> <fails in a row> <since epoch> <mailed 0|1>"
stateOf() { awk -v l="$1" '$1 == l { print; found = 1 } END { if (!found) print l " up 0 0 0" }' "${STATE}" | head -1; }
stateSet() { local tmp; tmp="$(mktemp)"; awk -v l="$1" '$1 != l' "${STATE}" > "${tmp}"; echo "$*" >> "${tmp}"; cat "${tmp}" > "${STATE}"; rm -f "${tmp}"; }

DOWN=0; NOW=$(date +%s)
for pair in ${CHECKS}; do
    label="${pair%%=*}"; url="${pair#*=}"; [ "${label}" = "${pair}" ] && label="${url}"
    body="$(mktemp)"
    code=$(curl -s -o "${body}" -w '%{http_code}' --max-time 10 -H 'Cache-Control: no-cache' "${url}" 2>/dev/null); code="${code:-000}"
    answer="$(head -c 300 "${body}" | tr -d '\r' | tr '\n' ' ')"; rm -f "${body}"
    read -r _ was fails since mailed <<< "$(stateOf "${label}")"
    if [ "${code}" = "200" ]; then
        if [ "${was}" = "down" ] && [ "${mailed}" = "1" ]; then
            mins=$(( (NOW - since) / 60 ))
            mail "UP again: ${label}" "${url} answers 200 again (it was down for about ${mins} minutes)."
        fi
        [ "${was}" = "down" ] && echo "$(date '+%F %T') up again: ${label} (${url})"
        stateSet "${label}" up 0 0 0
    else
        DOWN=1
        fails=$((fails + 1)); [ "${was}" = "down" ] || since="${NOW}"
        echo "$(date '+%F %T') DOWN (${fails} in a row): ${label} ${url} -> ${code} ${answer}"
        if [ "${fails}" -ge "${FAILS_BEFORE_MAIL}" ] && [ "${mailed}" != "1" ]; then
            what="no answer (curl could not connect, or 10 s passed)"; [ "${code}" != "000" ] && what="HTTP ${code}: ${answer}"
            mail "DOWN: ${label}" "${url} has not answered 200 for ${fails} checks in a row (since $(date -r "${since}" '+%F %T' 2>/dev/null || date -d "@${since}" '+%F %T')).

${what}

On the box: pm2 ls; pm2 logs ${PM2_NAME:-naTerenuApiDev} --lines 50; curl -s ${url}
The health answer names the part: db (MySQL), jobs (the worker: stalled / off), daily (late / failing: GET /api/v1/check names the step)." \
                && mailed=1
        fi
        stateSet "${label}" down "${fails}" "${since}" "${mailed}"
    fi
done
exit ${DOWN}
