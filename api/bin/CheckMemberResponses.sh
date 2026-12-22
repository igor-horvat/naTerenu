#!/bin/bash
# ---------------------------------------------------------------------------
# THE CONTACT-DETAILS CHECK (task 19; PLAN §4.0, §4.9 rule 5, §2.1, §5.12): every member-facing GET route of the running
# local API, called as each demo persona (a parent, another parent, a helper, two coaches, a 16-year-old player; TK Primjer's parent, player and coach since task 70) with every
# id of the demo clubs' records; FAILS (exit 1) when an answer carries another person's e-mail, phone, address or OIB beyond
# what the plan allows that persona. The rules and how values are found: bin/checkMemberResponses.js (its header).
#
#   bash bin/withLocalServers.sh -- bash bin/CheckMemberResponses.sh     # starts the API from dist/ and stops it
#   bash bin/CheckMemberResponses.sh [--persona mama] [--route /members] [--verbose]   # the API already on 5190
#
# The CODE PROFILE ONLY, against the DEMO SEED (bin/seedDemo.sh). It writes nothing: it mints a short-lived token per persona
# with the code profile's JWT_SECRET (the demo passwords are stored nowhere) and reads the database to know whose value is whose.
# Needs dist/ (npm run build) to decrypt the OIBs it looks for.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the contact-details check is for the local (code) profile only." >&2
    exit 1
fi
command -v unzip >/dev/null 2>&1 || { echo "ERROR: unzip not found (the Excel answers are read with it)" >&2; exit 1; }
DEPLOY_ENV=code node bin/checkMemberResponses.js "$@"
