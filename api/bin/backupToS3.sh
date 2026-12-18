#!/bin/bash
# ---------------------------------------------------------------------------
# THE DAILY DUMPS OFF THE BOX (as the other projects on the box do; docs/RUNBOOK-environments.md):
# copies this home's DAILY dumps (bin/backupDatabase.sh keeps 3 days of them on the box) to the shared backup
# bucket, which keeps every object 365 days and lets this box add, never delete:
#
#   s3://staronaut-backups/naTerenu-<prod|dev>/daily/<db>-<day>-<stamp>.sql.gz      (SSE-S3, eu-central-1)
#
# It runs with the INSTANCE's IAM role `staronaut-ec2-backups` (s3:ListBucket + s3:PutObject on that bucket only;
# no keys on the disk) -- NOT the home's .env key, which is for Na Terenu's own file bucket and may not write
# here. The .env's AWS_* variables are therefore taken out of this process's environment.
#
#   bash bin/backupToS3.sh            # sync now
#   bash bin/backupToS3.sh --dryrun   # what it would upload
#   bash bin/backupToS3.sh --list     # what the bucket holds for this home
#
# CRON (crontab -e; RUNBOOK-environments.md §10), once a day after the night's hourly dump:
#   PATH=/usr/local/bin:/usr/bin:/bin
#   47 4 * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/backupToS3.sh >> /home/ec2-user/naTerenu_prod/logs/s3backup.log 2>&1
#   52 4 * * * /bin/bash /home/ec2-user/naTerenu_dev/bin/backupToS3.sh  >> /home/ec2-user/naTerenu_dev/logs/s3backup.log  2>&1
# Override the bucket for a test: BACKUP_S3_BUCKET=<bucket> bash bin/backupToS3.sh --dryrun
# ---------------------------------------------------------------------------
source "$(dirname "${0}")/basicExports.sh" || exit 1
if [ "${ON_SERVER}" != "1" ]; then
    echo "ERROR: the server's homes only (~/naTerenu_prod, ~/naTerenu_dev); the laptop has no backups to send." >&2
    exit 1
fi
cd "${HOMEDIR}" || exit 1
command -v aws >/dev/null 2>&1 || { echo "ERROR: the AWS CLI is not on PATH (cron: put PATH=/usr/local/bin:/usr/bin:/bin in the crontab)." >&2; exit 1; }

BUCKET="${BACKUP_S3_BUCKET:-staronaut-backups}"
DEST="s3://${BUCKET}/naTerenu-${DEPLOY_ENV}/daily/"
SRC="${HOMEDIR}backups/daily/"
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_PROFILE
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-eu-central-1}"

echo "==> $(date '+%Y-%m-%d %H:%M:%S') ${SRC} -> ${DEST}"
if [ "${1:-}" = "--list" ]; then
    aws s3 ls "${DEST}" | tail -20
    exit $?
fi
[ -d "${SRC}" ] || { echo "ERROR: ${SRC} does not exist -- has bin/backupDatabase.sh run yet?" >&2; exit 1; }
N=$(find "${SRC}" -name '*.sql.gz' -size +0 | wc -l | tr -d ' ')
[ "${N}" -gt 0 ] || { echo "ERROR: no daily dump in ${SRC} -- the hourly backup is not running (crontab -l)." >&2; exit 1; }

DRY=()
[ "${1:-}" = "--dryrun" ] && DRY=(--dryrun)
# --size-only: a promoted dump is a hard link that never changes; no --delete: the box keeps 3 days, the bucket 365.
aws s3 sync "${SRC}" "${DEST}" --exclude '*' --include '*.sql.gz' --sse AES256 --size-only --no-progress "${DRY[@]}" || {
    echo "!! the upload FAILED -- the dumps are only on this box. Check the instance's IAM role (aws sts get-caller-identity)." >&2
    exit 1
}
echo "    ${N} daily dump(s) on the box; the bucket now has: $(aws s3 ls "${DEST}" | wc -l | tr -d ' ')"
echo "==> done"
