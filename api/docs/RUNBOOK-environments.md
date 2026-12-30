# Na Terenu — the server: dev and prod on one box (the runbook)

Written 2026-11-11 (task 02), adapted from the runbook the earlier ports use; **revised 2026-11-13 (task 27, pilot
readiness)**: DB version 20, the health check that also watches the daily steps, the uptime script that mails, the daily
job, restoring a backup. **The domain is `naterenu.app`** (registered 2026-12-09, its Route 53 zone made: §1 is done).
**Carried out 2026-12-18, each round checked**: §0 (room: dev fits, prod needs `t3.medium`; the box's libcurl swapped to
the full one), §2 but production access (SES identity, the buckets, the IAM users), §2d (`info@` / `support@` in myMails), §3
(both homes, their `.env` complete with keys that were proven to work, both databases and users), §4 (the nine A records, the
eight vhosts, one certificate for the nine names until 2027-03-18, renewal dry run OK), §5 for **dev** (0.0.1, DB version 20,
`naTerenuApiDev` 155 MB, 358 MB left on the box; round 5's check all as its table; the procedures first failed on MySQL 8.4:
ERROR 4089, an emoji in two comments -- fixed in the repo, `sqlCharset.spec.ts`). §6 and §7's box part for **dev** (4 cron lines: hourly dump, log cleaning, S3 copy, uptime every 5 min; the first dump
restored and in `s3://staronaut-backups/naTerenu-dev/daily/`; the uptime test mailed). **Not yet: prod** (after the resize to
`t3.medium`) with its cron lines and §7's Route 53 alarms, and the name is not checked in TMview (`docs/PLAN.md` §10 step 1). It
is the setup to do, in order (PLAN §10 steps 13 and 16). The per-release steps are `../ORDERTODO.md`; **the order of everything left before
the pilot goes live -- this runbook is part B of it -- is `../../docs/GO-LIVE.md`**.

**Since task 76 (2026-12-23, written, not carried out): the clubs' console has hosts of its own**, `klub.naterenu.app` and
`klub.dev.naterenu.app` (task 75 split the console: klub for a club's board, admin for us). §4 and §5 below name them for a box
built from nothing; **this box already runs §1–§7 for dev and has prod's DNS, vhosts and certificate, so the two names are added
by §4b, "Adding klub to a running box"** (two A records, two new vhosts, the certificate expanded keeping all nine old names, the
first dev deploy, a read-only check), not by running §4 again.

**How to use it.** Every step is a block to paste. Prompts are pre-answered (`printf 'YES\n' | …`);
where a password is asked, that line is the LAST of its block. Each round ends with a **read-only
check** and a table of what each line should show: paste the check and send its output back.
**Where:** *CloudShell* = AWS CloudShell in `eu-central-1` (the Mac has no AWS CLI); *the box* =
`ssh awsStaronautGen` (the Staronaut box `ec2-63-185-243-214`, Elastic IP **63.185.243.214**, as
`ec2-user`); *the laptop* = `~/_mycode/naTerenu` on the Mac.

**The hosts are PLAN §1.5's** (`naterenu.app`, a placeholder until the name is checked). In the API they
live in one file, `src/configs/hosts.ts`; a change of host is that file plus §1 (DNS), §6 (vhosts)
and the front ends' deploy scripts.

## What we end up with

|                    | **prod**                                   | **dev**                                      |
|--------------------|--------------------------------------------|----------------------------------------------|
| deploy home        | `/home/ec2-user/naTerenu_prod/`           | `/home/ec2-user/naTerenu_dev/`              |
| `.env` NODE_ENV    | `production`                               | `development`                                |
| pm2 process        | `naTerenuApiProd`                         | `naTerenuApiDev`                            |
| API profile        | `configEnv.prod.ts`                        | `configEnv.dev.ts`                           |
| port (127.0.0.1)   | **5192**                                   | **5191**                                     |
| database / user    | `naTerenu_prod` / `naTerenuDbUserProd`   | `naTerenu_dev` / `naTerenuDbUserDev`       |
| S3 bucket (files)  | `staronaut-naterenu`                      | `staronaut-naterenu-dev`                    |
| IAM user (S3)      | `naterenu-api-prod`                       | `naterenu-api-dev`                          |
| field-encryption key | its own, in the home's `.env` **and in the password manager** | its own, in the home's `.env` |
| backups off the box| `s3://staronaut-backups/naTerenu-prod/daily/` | `s3://staronaut-backups/naTerenu-dev/daily/` |
| API                | `api.naterenu.app`                         | `api.dev.naterenu.app`                       |
| app on the web     | `app.naterenu.app` (the claim letters' host) | `app.dev.naterenu.app`                       |
| our admin's console (srv, ours only) | `admin.naterenu.app`     | `admin.dev.naterenu.app`                     |
| the clubs' console (klub, task 75; a club's board) | `klub.naterenu.app` | `klub.dev.naterenu.app`            |
| site (web)         | `naterenu.app`, `www.naterenu.app`         | `dev.naterenu.app` (noindex)                 |
| uptime check       | Route 53 health checks + an e-mail alarm (the box from outside) and `bin/uptimeCheck.sh` (cron on the box, mails) | `bin/uptimeCheck.sh` (cron on the box, mails) |
| app bundle         | `com.staronaut.naterenu` (task 34; final) | `com.staronaut.naterenu.dev`                |
| mail From          | `"Na Terenu" <noreply@naterenu.app>`      | `"Na Terenu (dev)" <noreply@naterenu.app>`  |
| demo data          | none                                       | the demo seed's shape, typed by hand (`bin/seedDemo.sh` is for the laptop only) |

**No outside money or tax service exists in the first version** (PLAN §1.4), so there is no
production endpoint to guard yet. When Phase 2 adds a payment provider and Phase 4 the fiscal
module, they come with mojaRunda's hard guard (the production endpoints exist only in the prod
profile and the API refuses to start if another profile names them).

**`NODE_ENV` lives in each home's `.env`, not in `~/.bashrc`.** Every server script reads it from
its own home's `.env` and refuses to run if it is missing or disagrees with the directory name.
`runWorkingToRunning.sh` passes it to pm2 explicitly (`--update-env`). Prod and dev **must** have
different secrets: UserIDs repeat across the two databases, so a shared `JWT_SECRET` makes a dev
token a valid prod login.

**The laptop's exports** take `TARGET=dev` (default) or `TARGET=prod` and ship up to five
archives (the API, our admin's console `srv_`, the clubs' console `klub_` since task 76, the site, the
app's web build; the API's carries the front ends' server scripts too). The API archive is the same
for both targets; the front ends are compiled per target. The console is one source built twice
(task 75): both archives deploy with `bin/deploySrvVersion.sh` (`--klub` for the clubs'), each into its
own docroot, and the script refuses the other console's archive and the other environment's bundle.

---

## 0. Before anything: is there room on the box? (the box, read-only)

```bash
pm2 ls; free -m; df -h /; ss -ltnp 2>/dev/null | grep -E ':(5191|5192) ' || echo "5191 and 5192 are free"
ls -d ~/naTerenu_* /var/www/*naterenu* 2>/dev/null || echo "no Na Terenu home or docroot yet"
node -v; pnpm -v; httpd -v | head -1; mysql --version; aws --version; aws sts get-caller-identity --query Arn --output text
curl -V | grep -qw smtps && echo "curl can send mail (smtps)" || echo "curl has NO smtps: swap libcurl (below)"
```

| line | should show |
|---|---|
| `pm2 ls` | the box's apps (myMails, kenoLogic, myTasks …); **none on 5191 / 5192** |
| `free -m` | "available" **≥ 700 MB** for two more NestJS processes (~200–300 MB each). Less: resize the box to 4 GB first (MIGRATION-PLAN 1b "resize"), or deploy prod only |
| `df -h /` | ≥ 2 GB free (two homes, release archives, hourly dumps) |
| the `ss` line | `5191 and 5192 are free` |
| `ls -d …` | `no Na Terenu home or docroot yet` |
| versions | Node ≥ 22.13, pnpm 11.28.5, Apache 2.4.68, MySQL 8.4, AWS CLI 2 |
| `aws sts …` | `…:assumed-role/staronaut-ec2-backups/…` (the instance's role: the backups to S3) |
| the `curl` line | `curl can send mail (smtps)` |

**Found 2026-12-18: Amazon Linux 2023 ships `libcurl-minimal`, which has no SMTP** (`curl: (1) Protocol "smtps" is
disabled`), and `bin/uptimeCheck.sh` (§7) mails through `curl smtps://`. The fix, done on this box that day (the `curl`
program was already the full one; the running APIs and Apache do not use libcurl):
`sudo dnf swap -y libcurl-minimal libcurl-full && sudo dnf swap -y curl-minimal curl-full` (the second finds nothing to do
when `curl` is already installed; the full library's package is named `libcurl`, so `rpm -q libcurl-full` says "not
installed" while `curl -V` lists smtps). Undo: `sudo dnf swap -y libcurl-full libcurl-minimal`.

**Also seen that day, not Na Terenu's**: every `dnf` run prints a 404 for the three repo.mysql.com repositories (it asks
for `el/2023.12.20261102`, which does not exist there) and skips them, so MySQL's updates do not come through `dnf` until
those repositories point at a path that exists. A fix for the box on its own, not in a Na Terenu round.

---

## 1. DNS: the zone (CloudShell) — DONE 2026-12-09

**Done by you on 2026-12-09**: `naterenu.app` registered at Namecheap (20:20 UTC, until 2027-12-09), a Route 53
hosted zone made for it, and Namecheap's name servers set to the zone's four (`ns-368.awsdns-46.com`,
`ns-682.awsdns-21.net`, `ns-1197.awsdns-21.org`, `ns-1692.awsdns-19.co.uk`). Checked from the Mac the same evening:
the `.app` registry hands out exactly those four, and they answer for the zone (its SOA; no records yet). Nothing
to paste here any more; how the zone was made, for another domain:

```bash
aws route53 create-hosted-zone --name <domain> --caller-reference "naterenu-$(date +%s)" \
    --hosted-zone-config Comment="Na Terenu (PLAN 1.5)" --query 'DelegationSet.NameServers' --output text
```

The A records come on the day of §4 (certbot needs them; the box's rule: an A record on the day its
vhost exists). **`.app` is on the browsers' HSTS preload list**: every name under `naterenu.app` is
reached over https only, so nothing answers in a browser before its certificate exists (§4), and there
is never a plain-http step to try first. `naterenu.hr` and `naterenu.eu` were still free on 2026-12-09
(not registered by us); `naterenu.com` is somebody else's (GoDaddy, since June 2025).

Check (CloudShell, read-only; the second line from the Mac or anywhere):

```bash
aws route53 list-hosted-zones-by-name --dns-name naterenu.app --query 'HostedZones[0].[Name,Id]' --output text
dig +short NS naterenu.app
```

| line | should show |
|---|---|
| zone | `naterenu.app.  /hostedzone/Z…` |
| `dig` | the four `ns-….awsdns-….` names (a few hours after the registrar's change) |

---

## 2. AWS: mail, the buckets, the API's users (CloudShell)

### 2a. SES: the domain, DKIM, MAIL FROM, DMARC

The API sends through SES over SMTP from the **`naterenu.app`** identity (Na Terenu's own; never
another project's), region eu-central-1, `email-smtp.eu-central-1.amazonaws.com:465`.

```bash
R=eu-central-1; ZONE=$(aws route53 list-hosted-zones-by-name --dns-name naterenu.app --query 'HostedZones[0].Id' --output text | cut -d/ -f3)
aws sesv2 create-email-identity --region $R --email-identity naterenu.app --dkim-signing-attributes NextSigningKeyLength=RSA_2048_BIT > /dev/null
aws sesv2 put-email-identity-mail-from-attributes --region $R --email-identity naterenu.app --mail-from-domain mail.naterenu.app --behavior-on-mx-failure USE_DEFAULT_VALUE
CH=""; for t in $(aws sesv2 get-email-identity --region $R --email-identity naterenu.app --query 'DkimAttributes.Tokens' --output text); do
  CH="$CH{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"$t._domainkey.naterenu.app\",\"Type\":\"CNAME\",\"TTL\":1800,\"ResourceRecords\":[{\"Value\":\"$t.dkim.amazonses.com\"}]}},"; done
CH="$CH{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"mail.naterenu.app\",\"Type\":\"MX\",\"TTL\":1800,\"ResourceRecords\":[{\"Value\":\"10 feedback-smtp.eu-central-1.amazonses.com\"}]}},"
CH="$CH{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"mail.naterenu.app\",\"Type\":\"TXT\",\"TTL\":1800,\"ResourceRecords\":[{\"Value\":\"\\\"v=spf1 include:amazonses.com ~all\\\"\"}]}},"
CH="$CH{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"_dmarc.naterenu.app\",\"Type\":\"TXT\",\"TTL\":1800,\"ResourceRecords\":[{\"Value\":\"\\\"v=DMARC1; p=none; rua=mailto:info@naterenu.app\\\"\"}]}}"
aws route53 change-resource-record-sets --hosted-zone-id "$ZONE" --change-batch "{\"Comment\":\"Na Terenu SES\",\"Changes\":[$CH]}" --query 'ChangeInfo.Status' --output text
```

Tighten DMARC to `p=quarantine` once its reports show only SES sending. Bounces and complaints: the
account's suppression list (on), and the identity's default configuration set `mylife` as staronaut.app's
(events to `staronaut-mail/ses-events/`; `PLAN-ses-bounce-events.md`). **Incoming mail: §2d.**

### 2d. Incoming mail: `info@` and `support@` in myMails (decided 2026-12-18)

`info@naterenu.app` (the app's and the site's contact, DMARC's reports) and `support@naterenu.app` (support; the API's mails' Reply-To)
are **inboxes in myMails**, as staronaut.app's mail is (`~/_mycode/_docs/MIGRATION-PLAN.md` D6, Phase 3;
`myMails/api/docs/RUNBOOK-environments.md` §2c): the apex MX points at SES receiving, the receipt rule `to-s3`
of rule set `staronaut` stores the message under `s3://staronaut-mail/inbound/`, and myMails' sync routes it
by its headers to the inbox with that address. Nothing per environment. After §2a (SES receives only for a
verified domain), the rule first, then the MX (no mail arrives before the rule takes it):

```bash
R=eu-central-1; ZONE=$(aws route53 list-hosted-zones-by-name --dns-name naterenu.app --query 'HostedZones[0].Id' --output text | cut -d/ -f3)
aws ses describe-active-receipt-rule-set --region $R --query 'Metadata.Name' --output text      # must print: staronaut
aws ses describe-receipt-rule --region $R --rule-set-name staronaut --rule-name to-s3 --query Rule > rule-to-s3.json
# A rule with no recipient list already takes every verified domain: then change nothing (jq stops).
jq 'if ((.Recipients // []) | length) == 0 then error("to-s3 has no recipient list: it takes every verified domain already; change nothing")
    else .Recipients = ((.Recipients + ["naterenu.app"]) | unique) end' rule-to-s3.json > rule-to-s3-new.json \
  && aws ses update-receipt-rule --region $R --rule-set-name staronaut --rule file://rule-to-s3-new.json \
  && aws ses describe-receipt-rule --region $R --rule-set-name staronaut --rule-name to-s3 --query 'Rule.Recipients' --output text
aws route53 change-resource-record-sets --hosted-zone-id "$ZONE" --query 'ChangeInfo.Status' --output text --change-batch \
  '{"Comment":"Na Terenu incoming mail","Changes":[{"Action":"UPSERT","ResourceRecordSet":{"Name":"naterenu.app","Type":"MX","TTL":1800,"ResourceRecords":[{"Value":"10 inbound-smtp.eu-central-1.amazonaws.com"}]}}]}'
aws sesv2 put-email-identity-configuration-set-attributes --region $R --email-identity naterenu.app --configuration-set-name mylife
```

**Found 2026-12-18: on this account `to-s3` has NO recipient list**, so it already stores mail for every verified
domain: the `jq` step stops by design and naterenu.app's mail lands in `inbound/` once the identity is verified and the
apex MX is there (both done that day).

Then myMails takes the domain (the box; an inbox can only be made on a domain in `MAIL_DOMAINS`, 120006
otherwise; `pm2 restart` re-reads the home's `.env`):

```bash
cd ~/myMails_prod && cp -p .env .env.bak-naterenu && grep '^MAIL_DOMAINS=' .env || echo "(no MAIL_DOMAINS line: staronaut.app only)"
if grep -q '^MAIL_DOMAINS=' .env; then sed -i '/^MAIL_DOMAINS=/{/naterenu\.app/!s/$/,naterenu.app/}' .env; else echo 'MAIL_DOMAINS=staronaut.app,naterenu.app' >> .env; fi
grep '^MAIL_DOMAINS=' .env && pm2 restart myMailsApiProd && sleep 5 && pm2 logs myMailsApiProd --lines 15 --nostream | grep -i "mail\|error"
```

In the myMails app: **Novi sandučić** → `info@naterenu.app` (Na Terenu), then `support@naterenu.app` (Na Terenu
podrška). A mail to either from your own mailbox lands there from the next sync (60 s). While the account is in
the SES sandbox, an answer from them reaches only verified addresses (MIGRATION-PLAN Phase 9), the same as from
staronaut.app.

### 2b. SES: production access (required for prod) and the SMTP credentials

Slips, reminders and invitations go to **any parent** (PLAN §1.4), so SES must leave its sandbox
for prod. **This is per AWS account and region**: it lifts the sandbox for every app of the
account in eu-central-1. It is a request AWS answers within a day or so:

```bash
aws sesv2 put-account-details --region eu-central-1 --production-access-enabled --mail-type TRANSACTIONAL \
    --website-url https://naterenu.app --contact-language EN --additional-contact-email-addresses support@naterenu.app \
    --use-case-description "Na Terenu (naterenu.app) is an app for Croatian sports clubs: members, fees, the team's week. It sends only transactional mail: account verification, password reset, invitations to a club role or to be a child's guardian, payment slips and reminders a club sends to its own members' guardians. No marketing. Bounces and complaints go to the SES suppression list."
```

The SMTP credentials (one per environment, IAM users `ses-smtp-naterenu-dev` / `-prod`, policy `ses:SendRawEmail` only)
are **made from CloudShell by §3's block "The keys into `.env`"** (done 2026-12-18), which creates the user and its access
key and computes the SMTP password from the key's secret (AWS's documented conversion: HMAC-SHA256 over `11111111`,
`eu-central-1`, `ses`, `aws4_request`, `SendRawEmail`, version byte 4, base64: 44 characters). They are not the S3 keys.
The console's **SES → SMTP settings → Create SMTP credentials** makes the same thing, but it shows the password once and
in a browser.

### 2c. The buckets (files) and the API's users

Na Terenu's own buckets, one per environment (none came with the platform ported from weAndMe: PLAN
§1.4): avatars, persons' photos, club logos, the signed contracts (the DPA); later bills' photos,
decisions' attachments, chat photos, bank statement files. Block public access,
SSE-S3, versioning (old versions expire after 30 days). Sharing one — between dev and prod, or
with another project — means either side's orphan sweep could delete the other's files.

```bash
for E in prod dev; do
  B=staronaut-naterenu; [ $E = dev ] && B=staronaut-naterenu-dev
  aws s3api create-bucket --bucket $B --region eu-central-1 --create-bucket-configuration LocationConstraint=eu-central-1
  aws s3api put-public-access-block --bucket $B --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  aws s3api put-bucket-versioning --bucket $B --versioning-configuration Status=Enabled
  aws s3api put-bucket-lifecycle-configuration --bucket $B --lifecycle-configuration '{"Rules":[{"ID":"old-versions-30-days","Status":"Enabled","Filter":{},"NoncurrentVersionExpiration":{"NoncurrentDays":30},"AbortIncompleteMultipartUpload":{"DaysAfterInitiation":7}}]}'
done
```

(A name that is taken, `BucketAlreadyExists`: pick another, e.g. `staronaut-naterenu-prod`, and
use it in §3's `.env`.) One IAM user per environment, allowed its own bucket only:

```bash
for E in prod dev; do
  B=staronaut-naterenu; [ $E = dev ] && B=staronaut-naterenu-dev; U=naterenu-api-$E
  aws iam create-user --user-name $U --tags Key=app,Value=naTerenu Key=env,Value=$E > /dev/null
  aws iam put-user-policy --user-name $U --policy-name $U --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[
    {\"Sid\":\"Bucket\",\"Effect\":\"Allow\",\"Action\":\"s3:ListBucket\",\"Resource\":\"arn:aws:s3:::$B\"},
    {\"Sid\":\"Files\",\"Effect\":\"Allow\",\"Action\":[\"s3:GetObject\",\"s3:PutObject\",\"s3:DeleteObject\"],\"Resource\":\"arn:aws:s3:::$B/*\"}]}"
  echo "== $U: its access key (shown ONCE; §3's 'The keys into .env' replaces it with a new one anyway):"
  aws iam create-access-key --user-name $U --query 'AccessKey.[AccessKeyId,SecretAccessKey]' --output text
done
```

Round 2's check (CloudShell, read-only):

```bash
aws sesv2 get-email-identity --region eu-central-1 --email-identity naterenu.app --query '[VerifiedForSendingStatus,DkimAttributes.Status,MailFromAttributes.MailFromDomainStatus]' --output text
aws sesv2 get-account --region eu-central-1 --query '[ProductionAccessEnabled,Details.ReviewDetails.Status]' --output text
for B in staronaut-naterenu staronaut-naterenu-dev; do echo "$B $(aws s3api get-bucket-versioning --bucket $B --query Status --output text) $(aws s3api get-public-access-block --bucket $B --query 'PublicAccessBlockConfiguration.BlockPublicPolicy' --output text)"; done
for U in naterenu-api-prod naterenu-api-dev; do echo "$U $(aws iam list-access-keys --user-name $U --query 'length(AccessKeyMetadata)') $(aws iam list-user-policies --user-name $U --query PolicyNames --output text)"; done
aws ses describe-receipt-rule --region eu-central-1 --rule-set-name staronaut --rule-name to-s3 --query 'Rule.Recipients' --output text
ZONE=$(aws route53 list-hosted-zones-by-name --dns-name naterenu.app --query 'HostedZones[0].Id' --output text | cut -d/ -f3); aws route53 list-resource-record-sets --hosted-zone-id "$ZONE" --query "ResourceRecordSets[?Type=='MX'].[Name,ResourceRecords[0].Value]" --output text
```

| line | should show |
|---|---|
| identity | `True  SUCCESS  SUCCESS` (DKIM and MAIL FROM take up to an hour after the records) |
| account | `True  GRANTED` once AWS has answered (`False  PENDING` before) |
| buckets | `staronaut-naterenu Enabled True`, `staronaut-naterenu-dev Enabled True` |
| users | `naterenu-api-prod 1 naterenu-api-prod`, `naterenu-api-dev 1 naterenu-api-dev` |
| receipt rule | the domains it had, now with `naterenu.app` (§2d) |
| MX | `mail.naterenu.app. 10 feedback-smtp.eu-central-1.amazonses.com` and `naterenu.app. 10 inbound-smtp.eu-central-1.amazonaws.com` |

---

## 3. The homes, their `.env`, the databases (the box)

One block for both homes: it makes the folders, generates the two database passwords **straight
into each `.env`** (never printed), writes the SQL, and asks for MySQL's root password on its last
line. Two schemas, **two users** — a dev `.env` cannot reach production even by mistake.

```bash
umask 077
mkdir -p ~/naTerenu_prod/{exports,logs} ~/naTerenu_dev/{exports,logs}
# The box's MySQL has validate_password (a capital, a digit, a special character: ERROR 1819 on 2026-12-18), hence the suffix.
PWP="$(openssl rand -hex 24)-Kx9_"; PWD_="$(openssl rand -hex 24)-Kx9_"; DOCS=$(openssl rand -hex 16)
cat > ~/naTerenu_prod/.env <<EOF
NODE_ENV=production
DB_HOST=127.0.0.1
DB_USER=naTerenuDbUserProd
DB_PASSWORD=$PWP
DB_NAME=naTerenu_prod
AWS_REGION=eu-central-1
AWS_S3_BUCKET=staronaut-naterenu
AWS_ACCESS_KEY_ID=<naterenu-api-prod access key id, 2c>
AWS_SECRET_ACCESS_KEY=<naterenu-api-prod secret, 2c>
SMTP_USER=<ses-smtp-naterenu-prod username, 2b>
SMTP_PASS=<ses-smtp-naterenu-prod password, 2b>
UPTIME_MAIL_TO=<your e-mail: bin/uptimeCheck.sh mails it, section 7>
EOF
cat > ~/naTerenu_dev/.env <<EOF
NODE_ENV=development
DB_HOST=127.0.0.1
DB_USER=naTerenuDbUserDev
DB_PASSWORD=$PWD_
DB_NAME=naTerenu_dev
AWS_REGION=eu-central-1
AWS_S3_BUCKET=staronaut-naterenu-dev
AWS_ACCESS_KEY_ID=<naterenu-api-dev access key id, 2c>
AWS_SECRET_ACCESS_KEY=<naterenu-api-dev secret, 2c>
SMTP_USER=<ses-smtp-naterenu-dev username, 2b>
SMTP_PASS=<ses-smtp-naterenu-dev password, 2b>
UPTIME_MAIL_TO=<your e-mail: bin/uptimeCheck.sh mails it, section 7>
DOCS_USER=naterenu
DOCS_PASSWORD=$DOCS
EOF
chmod 600 ~/naTerenu_prod/.env ~/naTerenu_dev/.env
cat > /tmp/naterenu-db.sql <<EOF
CREATE DATABASE IF NOT EXISTS naTerenu_prod CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS naTerenu_dev  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'naTerenuDbUserProd'@'127.0.0.1' IDENTIFIED BY '$PWP';
CREATE USER IF NOT EXISTS 'naTerenuDbUserDev'@'127.0.0.1'  IDENTIFIED BY '$PWD_';
GRANT ALL PRIVILEGES ON naTerenu_prod.* TO 'naTerenuDbUserProd'@'127.0.0.1';
GRANT ALL PRIVILEGES ON naTerenu_dev.*  TO 'naTerenuDbUserDev'@'127.0.0.1';
GRANT ALL PRIVILEGES ON naTerenu_prod_restoretest.* TO 'naTerenuDbUserProd'@'127.0.0.1';
GRANT ALL PRIVILEGES ON naTerenu_dev_restoretest.*  TO 'naTerenuDbUserDev'@'127.0.0.1';
FLUSH PRIVILEGES;
SELECT @@log_bin_trust_function_creators AS trust_creators, (SELECT COUNT(*) FROM mysql.time_zone_name) AS time_zones;
EOF
unset PWP PWD_ DOCS; umask 022     # back to the usual: files deployed later must stay readable to Apache
mysql -u root -p < /tmp/naterenu-db.sql; rm -f /tmp/naterenu-db.sql
```

The last line prints `trust_creators 1` and `time_zones` > 0. **`trust_creators 0`**: stored
procedures and triggers would fail with errno 1419 —
`echo "SET PERSIST log_bin_trust_function_creators = 1;" | mysql -u root -p`.
**`time_zones 0`**: `mysql_tzinfo_to_sql /usr/share/zoneinfo 2>/dev/null | mysql -u root -p mysql`.
The database runs in UTC.

### The keys into `.env` (CloudShell, then the box; done 2026-12-18)

The AWS key (2c), the SMTP credentials (2b) and `UPTIME_MAIL_TO` go in **without anybody copying a secret by hand**:
CloudShell makes them and prints ONE `sed` line, which is pasted on the box. **Never paste that line anywhere else** (not
into a chat, a ticket, a note): it holds the secrets. Per environment, dev first (`E=dev`, then the same with `E=prod`). It
**deletes every older key** of both users first, so it is also the way to replace a lost or leaked key (a user may hold
two keys):

```bash
E=dev; U=naterenu-api-$E; S=ses-smtp-naterenu-$E
aws iam get-user --user-name $S > /dev/null 2>&1 || { aws iam create-user --user-name $S --tags Key=app,Value=naTerenu Key=env,Value=$E > /dev/null && echo "user $S created"; }
aws iam put-user-policy --user-name $S --policy-name AmazonSesSendingAccess --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"ses:SendRawEmail","Resource":"*"}]}' && echo "SMTP policy set"
for X in $U $S; do for K in $(aws iam list-access-keys --user-name $X --query 'AccessKeyMetadata[].AccessKeyId' --output text); do aws iam delete-access-key --user-name $X --access-key-id $K && echo "old key of $X deleted"; done; done
read AK SK < <(aws iam create-access-key --user-name $U --query 'AccessKey.[AccessKeyId,SecretAccessKey]' --output text)
read SAK SSK < <(aws iam create-access-key --user-name $S --query 'AccessKey.[AccessKeyId,SecretAccessKey]' --output text)
SP=$(python3 -c 'import hmac,hashlib,base64,sys
s=lambda k,m: hmac.new(k,m.encode(),hashlib.sha256).digest()
k=s(("AWS4"+sys.argv[1]).encode(),"11111111")
for m in ("eu-central-1","ses","aws4_request","SendRawEmail"): k=s(k,m)
print(base64.b64encode(bytes([4])+k).decode())' "$SSK")
echo; echo "===== copy the ONE line below and paste it on the BOX ====="
echo "sed -i -e 's|^AWS_ACCESS_KEY_ID=.*|AWS_ACCESS_KEY_ID=$AK|' -e 's|^AWS_SECRET_ACCESS_KEY=.*|AWS_SECRET_ACCESS_KEY=$SK|' -e 's|^SMTP_USER=.*|SMTP_USER=$SAK|' -e 's|^SMTP_PASS=.*|SMTP_PASS=$SP|' -e 's|^UPTIME_MAIL_TO=.*|UPTIME_MAIL_TO=info@naterenu.app|' ~/naTerenu_$E/.env"
echo "====="; unset AK SK SAK SSK SP
```

`UPTIME_MAIL_TO` is `info@naterenu.app` (a myMails inbox, §2d). A key replaced on a running home takes effect after
`pm2 restart naTerenuApi<Dev|Prod> --update-env`. The three signing secrets and the field-encryption key come in §5
(`bin/ensureSecrets.sh`).

The keys' check (the box, read-only; it prints lengths and names, never a secret). Each key is tried for real, inside
`( … )`, so the shell goes back to the box's own role after it. A key made a few seconds earlier may answer
`InvalidClientTokenId`: wait a minute and run it again.

```bash
( export AWS_DEFAULT_REGION=eu-central-1
for H in dev prod; do
  F=~/naTerenu_$H/.env; O=prod; [ $H = prod ] && O=dev
  echo "== $H: $(awk '/^(AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|SMTP_USER|SMTP_PASS|UPTIME_MAIL_TO)=/{n=index($0,"="); printf "%s ", length(substr($0,n+1))}' $F)chars, placeholders left: $(grep -c '<' $F)"
  export AWS_ACCESS_KEY_ID=$(sed -n 's/^AWS_ACCESS_KEY_ID=//p' $F) AWS_SECRET_ACCESS_KEY=$(sed -n 's/^AWS_SECRET_ACCESS_KEY=//p' $F)
  B=$(sed -n 's/^AWS_S3_BUCKET=//p' $F); OB=$(sed -n 's/^AWS_S3_BUCKET=//p' ~/naTerenu_$O/.env)
  echo "   key belongs to: $(aws sts get-caller-identity --query Arn --output text 2>&1 | tail -1 | sed 's|.*:user/|user |')"
  R=$(aws s3 ls s3://$B/ 2>&1 >/dev/null); echo "   own bucket $B: ${R:-ok}"
  R=$(aws s3 ls s3://$OB/ 2>&1 >/dev/null); case "$R" in *AccessDenied*) echo "   other bucket $OB: AccessDenied";; "") echo "   other bucket $OB: OPEN (should not be)";; *) echo "   other bucket $OB: $R";; esac
done )
```

| line | should show |
|---|---|
| `== dev: …` / `== prod: …` | `20 40 20 44 17 chars, placeholders left: 0` |
| `key belongs to` | `user naterenu-api-dev` / `user naterenu-api-prod` |
| `own bucket` | `ok` |
| `other bucket` | `AccessDenied` (dev cannot read prod's files, nor prod dev's) |

The SMTP credentials, proven by a real mail from each home to `info@naterenu.app` (both on the verified domain, so the
SES sandbox lets it through; the password goes to curl in a temporary netrc, never on a command line; needs §0's smtps):

```bash
for H in dev prod; do
  F=~/naTerenu_$H/.env; N=$(mktemp); chmod 600 $N
  printf 'machine email-smtp.eu-central-1.amazonaws.com login %s password %s\n' "$(sed -n 's/^SMTP_USER=//p' $F)" "$(sed -n 's/^SMTP_PASS=//p' $F)" > $N
  printf 'From: "Na Terenu (%s)" <noreply@naterenu.app>\r\nTo: info@naterenu.app\r\nSubject: SMTP test %s %s\r\n\r\nThe %s SMTP credentials work.\r\n' $H $H "$(date '+%F %T')" $H \
  | curl -sS --ssl-reqd --max-time 30 --url smtps://email-smtp.eu-central-1.amazonaws.com:465 --netrc-file $N \
      --mail-from noreply@naterenu.app --mail-rcpt info@naterenu.app --upload-file - && echo "$H: sent"
  rm -f $N
done
```

It prints `dev: sent` and `prod: sent`, and both "SMTP test" mails arrive in myMails' Na Terenu inbox within a minute.
`535 Authentication Credentials Invalid` / `(67) Login denied`: the password was computed from another secret, or the
user lacks the policy: run the keys' block again.

### The field-encryption key: where it is kept

`FIELD_ENCRYPTION_KEY` (64 hex characters; PLAN §5.7, §9 question 25) encrypts members' OIBs and
chat texts in the database (AES-256-GCM, `src/common/crypto/`), and the keyed hashes for duplicate
checks are derived from it. **One key per environment; losing prod's loses every OIB and every
chat text for good** (a database backup without the key is unreadable in those fields, which is
the point).

- **It is made once**, by `bin/ensureSecrets.sh` in §5, straight into the home's `.env`, never
  printed. The script never replaces it, not even with `--rotate`. The API refuses to start on a
  server without it.
- **Right after §5 on prod, copy it into your password manager** (an entry "Na Terenu prod
  FIELD_ENCRYPTION_KEY", with the date). Read it on the box without leaving it in the shell
  history or a log: `sed -n 's/^FIELD_ENCRYPTION_KEY=//p' ~/naTerenu_prod/.env` — copy it from
  the terminal, then `clear`. Dev's key may be kept the same way; losing it only loses test data.
- **It is in three places and no others**: the home's `.env` (mode 600), the password manager,
  and the nightly EBS snapshot of the box (which holds the `.env`). It is NOT in the database
  dumps, not in S3, not in the repository, not in a deploy archive.
- **Never copy one environment's key to another**, and never restore a prod dump into dev: dev's
  key cannot read it (by design: a dev copy of real OIBs is what we do not want).
- **Restoring the box or moving it**: the `.env` comes back with the snapshot; on a new box put
  the key from the password manager into the new `.env` BEFORE the first start.
- **Replacing the key** (a leak): give the new key the next id — `FIELD_ENCRYPTION_KEY=<new>`,
  `FIELD_ENCRYPTION_KEY_ID=2`, `FIELD_ENCRYPTION_KEYS_OLD=1:<old>` — so old rows still read, set
  `FIELD_HASH_KEY` to the value the hashes were made with before key 1 is ever dropped, and
  re-encrypt the rows. **No re-encryption script exists yet** (the encrypted columns: the members' and sign-up requests'
  OIBs, an OIB correction, the treasury partners' OIBs, every chat text and its kept / reported copies, the concerns, the
  chat polls' options): it is written when a rotation is first needed (`../../docs/GO-LIVE.md` E). Until then a leaked
  key means: a new key id, the old key kept in `FIELD_ENCRYPTION_KEYS_OLD` so everything still reads.
- A KMS key (as mojaRunda's vault) replaces this when Phase 2 brings payment credentials.

Round 3's check (the box, read-only):

```bash
for H in prod dev; do echo "$H: $(stat -c %a ~/naTerenu_$H/.env) $(grep -c '<' ~/naTerenu_$H/.env) placeholders, $(grep -c '^DB_PASSWORD=[0-9a-f]\{48\}-Kx9_$' ~/naTerenu_$H/.env) db password, NODE_ENV=$(sed -n 's/^NODE_ENV=//p' ~/naTerenu_$H/.env)"; done
for H in Prod:prod Dev:dev; do (set -a; . ~/naTerenu_${H#*:}/.env; set +a; MYSQL_PWD=$DB_PASSWORD mysql -h 127.0.0.1 -u $DB_USER -N -e "SELECT CONCAT(CURRENT_USER(), ' -> ', DATABASE(), ', tables: ', COUNT(*)) FROM information_schema.tables WHERE table_schema = DATABASE()" $DB_NAME); done
```

| line | should show |
|---|---|
| `prod: …` | `600 0 placeholders, 1 db password, NODE_ENV=production` |
| `dev: …` | the same with `NODE_ENV=development` |
| the two `mysql` lines | `naTerenuDbUserProd@127.0.0.1 -> naTerenu_prod, tables: 0` and `…Dev… -> naTerenu_dev, tables: 0` |

---

## 4. Apache: the vhosts, DNS A records, certificates (CloudShell, then the box)

**On a box that already runs (this one) do not run §4 again: §4b adds the two klub names.** On a new box, all of §4.

**First the A records** (CloudShell; all eleven names at the box's Elastic IP; the two `klub` names since task 76):

```bash
ZONE=$(aws route53 list-hosted-zones-by-name --dns-name naterenu.app --query 'HostedZones[0].Id' --output text | cut -d/ -f3); CH=""
for n in naterenu.app www.naterenu.app api.naterenu.app app.naterenu.app admin.naterenu.app klub.naterenu.app dev.naterenu.app api.dev.naterenu.app app.dev.naterenu.app admin.dev.naterenu.app klub.dev.naterenu.app; do
  CH="$CH{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"$n\",\"Type\":\"A\",\"TTL\":300,\"ResourceRecords\":[{\"Value\":\"63.185.243.214\"}]}},"; done
aws route53 change-resource-record-sets --hosted-zone-id "$ZONE" --change-batch "{\"Comment\":\"Na Terenu hosts\",\"Changes\":[${CH%,}]}" --query 'ChangeInfo.Status' --output text
```

**Then the vhosts** (the box): one file per host in `/etc/httpd/conf.d/`, port 80 only — certbot
adds each one's 443 copy and the redirect. Keep **one host per file**: the front ends' deploy
scripts find a site's docroot from its `ServerName` line. `AllowOverride All` is not optional: the
SPA rewrite is in each bundle's `.htaccess`, and without it every mailed `/invite/<token>` and
every claim letter's `/p/<code>` 404s on a cold load. `/.well-known/` (the universal-link files, and
Let's Encrypt's check) is served straight from the docroot, with no redirect. The dev hosts are
`noindex`. The API vhosts **must** proxy WebSockets (the alerts and the live screens, `/socket.io/`), to
`127.0.0.1` literally (the API listens there only). **No link's secret stays in Apache's access log** (task 32): the
slip `/u/<token>`, an invitation `/invite/<token>`, a claim letter's `/p/<code>`, the reset and verify pages and the API
routes that carry those tokens are not logged, no query string is logged (`%U`), and no Referer. The API's own log has
every API request with the token cut. What can remain is the **error log**: mod_proxy names the path of a request the API
failed to answer (the API down mid-request) -- rare, kept as long as logrotate keeps it (4 weeks by default).

```bash
api() { sudo tee /etc/httpd/conf.d/$1.conf > /dev/null <<EOF
<VirtualHost *:80>
    ServerName $2
    ProxyPreserveHost On
    # Let's Encrypt's check stays with Apache; everything else goes to the API.
    ProxyPass        /.well-known/acme-challenge/ !
    ProxyPass        / http://127.0.0.1:$3/ upgrade=websocket
    ProxyPassReverse / http://127.0.0.1:$3/
    RequestHeader set X-Forwarded-Proto "https"
    Header always set X-Robots-Tag "noindex, nofollow"
    ErrorLog  /var/log/httpd/$1-error.log
    # No link's secret in the access log (task 32): the path without its query string (%U, not %r), no Referer (a page
    # at /u/<token> sends its own address as the Referer of every file it loads), and a request whose path IS a secret
    # is not logged here at all -- the API logs it itself with the token cut (startEnd.middleware.ts). (`expr=-z`: an
    # exclamation mark in a pasted heredoc would be bash's history expansion.)
    SetEnvIf Request_URI "^/(u|invite|p|newpassword|verifyemail)/" naterenu_secret
    SetEnvIf Request_URI "^/api/v1/(invites|public/slips|user/verifyemail)/" naterenu_secret
    CustomLog /var/log/httpd/$1-access.log "%h %l %u %t \"%m %U %H\" %>s %b \"%{User-Agent}i\"" "expr=-z reqenv('naterenu_secret')"
</VirtualHost>
EOF
}
static() { sudo mkdir -p /var/www/$2 && sudo chown ec2-user: /var/www/$2
sudo tee /etc/httpd/conf.d/$1.conf > /dev/null <<EOF
<VirtualHost *:80>
    ServerName $2
$3    DocumentRoot /var/www/$2
    <Directory "/var/www/$2">
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted
    </Directory>
$4    ErrorLog  /var/log/httpd/$1-error.log
    # No link's secret in the access log (task 32): the path without its query string (%U, not %r), no Referer (a page
    # at /u/<token> sends its own address as the Referer of every file it loads), and a request whose path IS a secret
    # is not logged here at all -- the API logs it itself with the token cut (startEnd.middleware.ts). (`expr=-z`: an
    # exclamation mark in a pasted heredoc would be bash's history expansion.)
    SetEnvIf Request_URI "^/(u|invite|p|newpassword|verifyemail)/" naterenu_secret
    SetEnvIf Request_URI "^/api/v1/(invites|public/slips|user/verifyemail)/" naterenu_secret
    CustomLog /var/log/httpd/$1-access.log "%h %l %u %t \"%m %U %H\" %>s %b \"%{User-Agent}i\"" "expr=-z reqenv('naterenu_secret')"
</VirtualHost>
EOF
}
NOINDEX='    Header always set X-Robots-Tag "noindex, nofollow"
'
api    naterenuapi           api.naterenu.app        5192
api    naterenudev-api       api.dev.naterenu.app    5191
static naterenuweb           naterenu.app            '    ServerAlias www.naterenu.app
' ''
static naterenuapp           app.naterenu.app        '' ''
static naterenuadmin         admin.naterenu.app      '' "$NOINDEX"
static naterenuklub          klub.naterenu.app       '' "$NOINDEX"
static naterenudev-web       dev.naterenu.app        '' "$NOINDEX"
static naterenudev-app       app.dev.naterenu.app    '' "$NOINDEX"
static naterenudev-admin     admin.dev.naterenu.app  '' "$NOINDEX"
static naterenudev-klub      klub.dev.naterenu.app   '' "$NOINDEX"
sudo httpd -t && sudo systemctl reload httpd
```

**The certificates** (the box; once `dig +short api.naterenu.app` from the box answers
63.185.243.214 — certbot asks for an e-mail and the terms only the first time on a box that has
none yet):

```bash
sudo certbot --apache --redirect --cert-name naterenu.app -d naterenu.app -d www.naterenu.app -d api.naterenu.app -d app.naterenu.app \
    -d admin.naterenu.app -d klub.naterenu.app -d dev.naterenu.app -d api.dev.naterenu.app -d app.dev.naterenu.app \
    -d admin.dev.naterenu.app -d klub.dev.naterenu.app
```

Round 4's check (the box, read-only):

```bash
sudo httpd -S 2>&1 | grep -E 'namevhost .*naterenu' | sed 's/^ *//' | sort -u
for h in naterenu.app www.naterenu.app app.naterenu.app admin.naterenu.app klub.naterenu.app api.naterenu.app dev.naterenu.app app.dev.naterenu.app admin.dev.naterenu.app klub.dev.naterenu.app api.dev.naterenu.app; do printf '%-24s %s\n' $h "$(curl -s -o /dev/null -w '%{http_code} %{ssl_verify_result}' https://$h/)"; done
sudo certbot certificates 2>/dev/null | grep -E 'Domains|Expiry' | head -4; sudo httpd -M 2>/dev/null | grep -cE 'rewrite|headers|proxy_module|proxy_http|proxy_wstunnel|ssl'
curl -s -o /dev/null "https://dev.naterenu.app/u/00000000-0000-4000-8000-000000000000?token=x"; sleep 1; sudo grep -cE '/(u|invite|p|newpassword|verifyemail)/|\?' /var/log/httpd/naterenudev-web-access.log
```

| line | should show |
|---|---|
| `httpd -S` | each of the eleven hosts with `port 443 namevhost …` and `port 80 namevhost …` (www as an alias) |
| the `curl` lines | static hosts `403 0` (an empty docroot) or `200 0`; the API hosts `503 0` (nothing on 5191 / 5192 yet). `0` = a valid certificate |
| `certbot certificates` | the eleven names, expiry in ~90 days (renewed by `/etc/cron.d/certbot`) |
| the module count | `6` |
| the last `grep -c` (a made-up slip link opened once) | `0`: the link's path and its query string are not in the access log (task 32) |

---

## 4b. Adding klub to a running box (task 76; written, not carried out)

The clubs' console (task 75) gets two hosts of its own, `klub.naterenu.app` and `klub.dev.naterenu.app`, on this box, which
already runs dev and has prod's DNS, vhosts and certificate (§4, 2026-12-18). **Do not run §4 again**: these steps touch only
the two new names. **The order matters**: `klub.dev.naterenu.app` answers first (steps 1-4); then what sends people there --
our admin's console (since task 75 it sends a board's `/club/...` and `/app-only` to klub), the API (its CORS lets klub's page
in, and its mails link to klub: `fixLinks.klubLink`), the site's "Prijava za upravu kluba" and the web app's "Otvori konzolu"
(step 5); last the phone app's update (step 7). Until step 5 the board keeps working at `admin.dev.naterenu.app`, as deployed
with 0.0.2. Prod gets its DNS, vhost and certificate now and its first klub deploy with prod's first deploy (§5).

**1. The two A records** (CloudShell; UPSERT, so pasting it twice changes nothing; the other nine records are not touched):

```bash
ZONE=$(aws route53 list-hosted-zones-by-name --dns-name naterenu.app --query 'HostedZones[0].Id' --output text | cut -d/ -f3); echo "zone: $ZONE"
aws route53 change-resource-record-sets --hosted-zone-id "$ZONE" --query 'ChangeInfo.Status' --output text --change-batch '{"Comment":"Na Terenu klub hosts (task 76)","Changes":[
 {"Action":"UPSERT","ResourceRecordSet":{"Name":"klub.naterenu.app","Type":"A","TTL":300,"ResourceRecords":[{"Value":"63.185.243.214"}]}},
 {"Action":"UPSERT","ResourceRecordSet":{"Name":"klub.dev.naterenu.app","Type":"A","TTL":300,"ResourceRecords":[{"Value":"63.185.243.214"}]}}]}'
aws route53 list-resource-record-sets --hosted-zone-id "$ZONE" --query "ResourceRecordSets[?Type=='A'].[Name,ResourceRecords[0].Value]" --output text
```

Expect `PENDING`, then eleven A lines, every one `63.185.243.214`, `klub.naterenu.app.` and `klub.dev.naterenu.app.` among them.

**2. The two vhosts** (the box). First the names must answer from the box (a minute after step 1; ask again if a line is empty):

```bash
dig +short klub.naterenu.app; dig +short klub.dev.naterenu.app
```

Both `63.185.243.214`. Then §4's `static()` (copied here unchanged, so the block stands alone), and the two files, only if no
klub vhost is there yet (an existing file is never overwritten); both `noindex`, like admin:

```bash
static() { sudo mkdir -p /var/www/$2 && sudo chown ec2-user: /var/www/$2
sudo tee /etc/httpd/conf.d/$1.conf > /dev/null <<EOF
<VirtualHost *:80>
    ServerName $2
$3    DocumentRoot /var/www/$2
    <Directory "/var/www/$2">
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted
    </Directory>
$4    ErrorLog  /var/log/httpd/$1-error.log
    # No link's secret in the access log (task 32): the path without its query string (%U, not %r), no Referer (a page
    # at /u/<token> sends its own address as the Referer of every file it loads), and a request whose path IS a secret
    # is not logged here at all -- the API logs it itself with the token cut (startEnd.middleware.ts). (`expr=-z`: an
    # exclamation mark in a pasted heredoc would be bash's history expansion.)
    SetEnvIf Request_URI "^/(u|invite|p|newpassword|verifyemail)/" naterenu_secret
    SetEnvIf Request_URI "^/api/v1/(invites|public/slips|user/verifyemail)/" naterenu_secret
    CustomLog /var/log/httpd/$1-access.log "%h %l %u %t \"%m %U %H\" %>s %b \"%{User-Agent}i\"" "expr=-z reqenv('naterenu_secret')"
</VirtualHost>
EOF
}
NOINDEX='    Header always set X-Robots-Tag "noindex, nofollow"
'
if ls /etc/httpd/conf.d/ | grep -q klub; then echo "STOP: a klub vhost is already there:"; ls /etc/httpd/conf.d/ | grep klub
else static naterenuklub          klub.naterenu.app       '' "$NOINDEX" \
  && static naterenudev-klub      klub.dev.naterenu.app   '' "$NOINDEX" \
  && sudo httpd -t && sudo systemctl reload httpd && echo "klub vhosts: OK"; fi
```

Expect `Syntax OK` and `klub vhosts: OK`.

**3. The certificate, expanded** (the box). certbot's `--cert-name` with `-d` REPLACES the certificate's list of names, so the
new list must hold all nine old ones. First a look (read-only):

```bash
sudo certbot certificates 2>/dev/null | grep -E 'Certificate Name|Domains|Identifiers|Expiry'
```

Expect `Certificate Name: naterenu.app`, the nine names, `Expiry Date: 2027-03-18 …`. Then the expansion, which runs only when
every old name is in the new list and there are exactly nine of them now (otherwise it stops and says so: send the output back);
`--non-interactive` answers certbot's "update the certificate?" with its default, yes. The names are read from the certificate file,
not from certbot's text (2026-12-30: the text gave no `Domains:` line on the box, and the block stopped at "0 names"):

```bash
CERT=naterenu.app
NAMES="naterenu.app www.naterenu.app api.naterenu.app app.naterenu.app admin.naterenu.app klub.naterenu.app dev.naterenu.app api.dev.naterenu.app app.dev.naterenu.app admin.dev.naterenu.app klub.dev.naterenu.app"
OLD=$(sudo openssl x509 -in "/etc/letsencrypt/live/$CERT/fullchain.pem" -noout -text | grep -o 'DNS:[^, ]*' | cut -d: -f2); MISSING=""
for d in $OLD; do case " $NAMES " in *" $d "*) ;; *) MISSING="$MISSING $d" ;; esac; done
echo "now: $(echo $OLD | wc -w) names; old names missing from the new list:${MISSING:- none}"
if [ -z "$MISSING" ] && [ "$(echo $OLD | wc -w)" -eq 9 ]; then
  sudo certbot --apache --redirect --expand --non-interactive --cert-name "$CERT" $(printf -- '-d %s ' $NAMES)
else echo "STOP: the certificate is not the nine names this block expects; nothing was changed"; fi
```

Expect `now: 9 names; old names missing from the new list: none`, then certbot's "Successfully deployed certificate" for the
two klub vhosts and "Congratulations! You have successfully enabled HTTPS". `https://klub.dev.naterenu.app/` answers `403` now (an
empty docroot).

**4. The first klub deploy, dev** (the laptop, then the box). The laptop builds the clubs' console for dev, checks the bundle
(`checkSrvBundle.sh`: dev's API only, klub's build mark, none of our admin's routes) and copies `klub_dev_<stamp>.tar.bz2` to
`~/naTerenu_dev/exports/`:

```bash
cd ~/_mycode/naTerenu/app && TARGET=dev bash bin/exportSrvToAWSgen.sh --klub
```

The box: dev's `bin/` still has 0.0.2's deploy script, which knows no `--klub`, so the three scripts come out of the archive
first (the next API deploy brings the same three in its own archive):

```bash
cd ~/naTerenu_dev && K=$(ls -t exports/klub_dev_*.tar.bz2 | head -1) && echo "klub archive: $K" \
  && tar xvfj "$K" bin/deploySrvVersion.sh bin/basicSrvExports.sh bin/checkSrvBundle.sh \
  && bash bin/deploySrvVersion.sh --klub "$K"
```

Expect `console : klub, the clubs' console  (klub.dev.naterenu.app)`, `docroot : /var/www/klub.dev.naterenu.app`, `==> bundle  :
… for dev, API https://api.dev.naterenu.app`, `docroot is empty, nothing to back up`, then `/` and `/club/overview` `HTTP 200`, the
`X-Robots-Tag` line and `DONE`. **Signing in there fails until step 5** (the running API 0.0.2 does not let klub's page in: a
CORS refusal in the browser); nobody is sent there before step 5. From now on the deploy script refuses an archive made before
task 76 (it has no `CONSOLE` file); rollbacks are unaffected (they use the docroot backups).

**5. The release: the API, both consoles, the site, the web app** (0.0.2 update 1 also carries tasks 77–84: the transforms 27–34, DB
version 26 → 34, with the API stopped). On the laptop, after
`../ORDERTODO.md` §1-§5 (the checks, `/changes`, the commit of the update) and this file's "Before every deploy":

```bash
cd ~/_mycode/naTerenu/api && bash bin/exportVersionToAWSgen.sh
```

The box, in this order (the API first: its CORS and its links; then the consoles; then what links to klub):

```bash
cd ~/naTerenu_dev && echo "SELECT MAX(Version) FROM VersionDB;" | bash bin/connectToDB.sh \
  && bash bin/prepareThatVersion.sh "$(ls -t exports/api_dev_*.tar.bz2 | head -1)" \
  && pm2 stop naTerenuApiDev \
  && bash bin/backupDatabase.sh \
  && ( for n in 26 27 28 29 30 31 32 33; do bash bin/importInDBFromFile.sh -f mysql/transform/ver${n}_to_ver$((n+1)).sql || { echo "STOP at ver${n}: send the output back"; exit 1; }; done ) \
  && bash bin/saveProceduresInDB.sh \
  && bash bin/runWorkingToRunning.sh
cd ~/naTerenu_dev && bash bin/deploySrvVersion.sh "$(ls -t exports/srv_dev_*.tar.bz2 | head -1)" \
  && bash bin/deploySrvVersion.sh --klub "$(ls -t exports/klub_dev_*.tar.bz2 | head -1)" \
  && bash bin/deployWebVersion.sh "$(ls -t exports/web_dev_*.tar.bz2 | head -1)" \
  && bash bin/deployAppWebVersion.sh "$(ls -t exports/appweb_dev_*.tar.bz2 | head -1)"
```

The `connectToDB.sh` line says `26` (another number: stop, and start the loop at that one); the last import says "database version now
34"; each deploy ends `DONE`. **Going back to the dump this block made** (version 26, so its `MemberCredits` view stops a plain restore
with `ERROR 1166`): restore it with `mysql --force …`, then `bash bin/importInDBFromFile.sh -f mysql/tables/245_MemberCredits.sql`. A dump
made at 27 or later restores without either.

**6. The check** (the box, read-only):

```bash
sudo httpd -S 2>&1 | grep -E 'namevhost klub' | sed 's/^ *//' | sort -u
for h in klub.dev.naterenu.app klub.naterenu.app admin.dev.naterenu.app dev.naterenu.app app.dev.naterenu.app; do printf '%-24s %s\n' $h "$(curl -s -o /dev/null -w '%{http_code} %{ssl_verify_result}' https://$h/)"; done
sudo certbot certificates --cert-name naterenu.app 2>/dev/null | grep -E 'Domains|Identifiers|Expiry'
curl -s -o /dev/null -w 'klub deep link %{http_code}\n' https://klub.dev.naterenu.app/club/overview; curl -s -o /dev/null -D - https://klub.dev.naterenu.app/club/overview | grep -i '^x-robots-tag'
curl -s -o /dev/null -D - -X OPTIONS -H 'Origin: https://klub.dev.naterenu.app' -H 'Access-Control-Request-Method: POST' https://api.dev.naterenu.app/api/v1/login | grep -i '^access-control-allow-origin'
curl -s -o /dev/null -w 'admin deep link %{http_code}\n' https://admin.dev.naterenu.app/club/members
cd ~/naTerenu_dev && bash bin/deploySrvVersion.sh --klub --list | tail -3
grep -o 'naterenu-console:[a-z]*' /var/www/klub.dev.naterenu.app/assets/*.js | sort -u; grep -o 'naterenu-console:[a-z]*' /var/www/admin.dev.naterenu.app/assets/*.js | sort -u
grep -c 'klub.dev.naterenu.app' /var/www/dev.naterenu.app/assets/*.js | grep -v ':0$'
curl -s https://api.dev.naterenu.app/api/v1/check/health; echo; curl -s https://api.dev.naterenu.app/api/v1/health; echo
```

| line | should show |
|---|---|
| `httpd -S` | `klub.naterenu.app` and `klub.dev.naterenu.app`, each `port 443 namevhost …` and `port 80 namevhost …` |
| the `curl` lines | `klub.dev.naterenu.app 200 0`; `klub.naterenu.app 403 0` (prod's docroot is empty until prod's first deploy); the other three `200 0`. `0` = a valid certificate |
| `certbot certificates` | the eleven names, the expiry ~90 days from step 3 |
| klub deep link | `200` (the SPA rewrite of the bundle's `.htaccess`), then `X-Robots-Tag: noindex, nofollow` |
| the CORS preflight | `Access-Control-Allow-Origin: https://klub.dev.naterenu.app` (none = the API is still 0.0.2's: step 5) |
| admin deep link | `200` (our admin's build sends a board's `/club/...` on to klub in the page) |
| `--list` | one backup in `klubbackups`: step 4's deploy, saved by step 5's (the empty docroot of step 4 was none) |
| the two `grep -o` | `naterenu-console:klub` in klub's docroot only, `naterenu-console:staff` in admin's only |
| the site's `grep -c` | one file with a count of 1 or more: the site's "Prijava za upravu kluba" points at klub.dev |
| `check/health`, `health` | `{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}`; `"config":"dev"`, `"version"` = `APPVERSION.txt`, `"db":true`, `"schema":34` |

Then in a browser: `https://klub.dev.naterenu.app` -- a president signs in and lands on Pregled; `https://admin.dev.naterenu.app`
-- our admin signs in; a president who signs in there is sent to klub. `https://dev.naterenu.app` -- "Prijava za upravu kluba" in
the header and the footer opens klub.dev.

**7. Last, the phone** (the dev app's "Otvori konzolu" opens klub since task 75): the update over the air, `../../PUBLISHNEWdev.md`
B (`../../ORDERTODO.md` §7).

---

## 5. The first deploy, dev first (the laptop, then the box)

**The laptop** (checks, then build and ship the five archives to `~/naTerenu_dev/exports`):

```bash
cd ~/_mycode/naTerenu/api && bash bin/CheckErrorCodes.sh && bash bin/CheckS3UrlColumns.sh && bash bin/CheckEraseCoverage.sh \
    && bash ../app/bin/CheckI18nKeys.sh --all && bash ../app/bin/CheckLegalVersions.sh && pnpm test --silent \
    && npm run build && npm run test:platform && bash bin/exportVersionToAWSgen.sh
```

**The box** — the bootstrap, the secrets, the schema, the procedures, pm2 (the newest archive of
each kind is picked by `ls -t`, so nothing is retyped):

```bash
cd ~/naTerenu_dev/exports && A=$(ls -t api_dev_*.tar.bz2 | head -1) && echo "API archive: $A" \
  && tar xvfj "$A" bin/getPrepareScript.sh && mv bin/getPrepareScript.sh . && rmdir bin \
  && printf 'YES\n' | bash getPrepareScript.sh "$A" && rm -f getPrepareScript.sh
cd ~/naTerenu_dev && bash bin/prepareThatVersion.sh "$(ls -t exports/api_dev_*.tar.bz2 | head -1)" \
  && bash bin/ensureSecrets.sh \
  && printf 'YES\n' | bash bin/createTablesInDB.sh \
  && bash bin/saveProceduresInDB.sh \
  && bash bin/runWorkingToRunning.sh
cd ~/naTerenu_dev && bash bin/deploySrvVersion.sh "$(ls -t exports/srv_dev_*.tar.bz2 | head -1)" \
  && bash bin/deploySrvVersion.sh --klub "$(ls -t exports/klub_dev_*.tar.bz2 | head -1)" \
  && bash bin/deployWebVersion.sh "$(ls -t exports/web_dev_*.tar.bz2 | head -1)" \
  && bash bin/deployAppWebVersion.sh "$(ls -t exports/appweb_dev_*.tar.bz2 | head -1)"
```

(`createTablesInDB.sh` builds the schema at its final state, DB version 20 at 0.0.1, 26 since task 74 (21-25: tasks 69-73), and the default data;
**no demo data on a server** — `bin/seedDemo.sh` refuses.)

**The first admin.** A fresh database has no users. Sign up at `https://dev.naterenu.app` (or in
the app), verify the e-mail, then promote yourself (there is no endpoint for it). While SES is
still in its sandbox (2b not granted yet) the verification mail only reaches a VERIFIED address:
SES console → Identities → Create identity → Email address → your own, first.

```bash
echo "UPDATE Users SET Role = 0 WHERE Email = '<your e-mail>'; SELECT UserID, Email, Role FROM Users WHERE Role = 0;" | bash ~/naTerenu_dev/bin/connectToDB.sh
```

Round 5's check (the box, read-only; for prod the same with `prod`, `api.naterenu.app` and 5192):

```bash
curl -s https://api.dev.naterenu.app/api/v1/check; echo; curl -s https://api.dev.naterenu.app/api/v1/check/health; echo
curl -s https://api.dev.naterenu.app/api/v1/health; echo
curl -s -o /dev/null -w 'docs %{http_code}\n' https://api.dev.naterenu.app/api/v1/docs
pm2 ls | grep -E 'naTerenuApi(Dev|Prod)'; bash ~/naTerenu_dev/bin/CheckDbTimezones.sh 2>&1 | tail -1
grep -h "mail transport\|jobs:\|field encryption" ~/naTerenu_dev/logs/$(date +%Y%m)/*.log | tail -3; bash ~/naTerenu_dev/bin/ensureSecrets.sh --check | grep FIELD
for h in dev.naterenu.app admin.dev.naterenu.app klub.dev.naterenu.app app.dev.naterenu.app; do printf '%-24s %s\n' $h "$(curl -s -o /dev/null -w '%{http_code}' https://$h/)"; done
curl -s -o /dev/null -w 'claim link %{http_code}\n' https://app.dev.naterenu.app/p/ABCDEFGH; free -m | sed -n 2p
```

| line | should show |
|---|---|
| `check`, `check/health` | `{"api":"ok","ok":true,"db":"ok","jobs":"ok","daily":"ok","lastDailyStep":…,"failingSteps":[]}` (`lastDailyStep` is `null` until the first daily step has run -- 03:00 -- and `daily` stays `ok` for the API's first 26 hours), then `{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}` |
| `health` (task 30) | `{"ok":true,"config":"dev","version":"<APPVERSION.txt>","db":true,"schema":26,"time":"…Z"}` (the schema = `mysql/currentDBversion.txt`: 26 since task 74; prod: `"config":"prod"`), no token; `"db":false` = the database or a procedure missing |
| docs | `401` on dev (`DOCS_USER` / `DOCS_PASSWORD`); on prod `404` (Swagger off) |
| `pm2 ls` | `naTerenuApiDev` online (prod: `naTerenuApiProd`) |
| `CheckDbTimezones` | OK |
| the log lines | `mail transport OK: … authenticated`, `jobs: … minute job(s): reminders`, `field encryption: key #1 loaded`, then `FIELD_ENCRYPTION_KEY: kept` |
| the four hosts | `200` |
| claim link | `200` (the SPA answers every route; the app shows "unknown code") |
| `free -m` | "available" still ≥ ~300 MB |

### The daily job (nothing to install: it runs inside the API)

Every scheduled piece of work runs in the API process itself, in **the jobs worker** (`src/common/jobs/`; nothing in
cron, no `@Cron`): minute jobs (the reminder queue, the invitations, the slips', reminders' and announcements' mails,
the chat roster's notices, a club's export) and **daily steps** from an hour in Zagreb -- `s3-sweep` 03:00,
`mail-log-prune` / `chat-roster` / `chat-kept-purge` 04:00, `charge-run` 05:00, `obligations` 06:00, `medical`,
`background` and `ladder` (task 73: the ladder's deadlines; its 48 hours also hourly, `ladder-confirm`) 07:00, the hourly
`tournament-confirm` (task 74: a tournament result's 48 hours), `dunning` 09:00, `import-files-prune`, `guardians-age18` -- each locked in the database (`JobRuns`,
`JobLocks`), so with two processes each runs once. What it needs from you:

- **`JOBS` must not be `0` in a home's `.env`** (that switches the timer off: no slip, reminder or invitation would go
  out). `GET /api/v1/check` says `"jobs":"off"` and the health check answers 503 if it is.
- **Where to see it:** srv › Sustav › Poslovi (each step's last runs and counts, "Pokreni sada"), and
  `GET /api/v1/check`'s `lastDailyStep` (which step finished last, when, how long ago) and `failingSteps`.
- **When a step fails** it is tried again after 30 minutes; one that still fails turns the health check's `daily` into
  `failing` and the uptime script mails (section 7). Read why: srv › Sustav › Poslovi, or the API's log of that day.
- After a release that changed procedures, **`saveProceduresInDB.sh` before `runWorkingToRunning.sh`**: a missing
  procedure makes `daily` `unknown` (a 503), not a silent gap.

**Then the same in `~/naTerenu_prod`**: on the laptop `printf 'prod\n' | TARGET=prod bash
bin/exportVersionToAWSgen.sh` (it asks you to type `prod`); on the box the two blocks above with
`naTerenu_prod`, `api_prod_`, `srv_prod_`, `klub_prod_`, `web_prod_`, `appweb_prod_`, and — **prod's
`createTablesInDB.sh` wants the database name typed, not YES**: `printf 'naTerenu_prod\n' | bash
bin/createTablesInDB.sh`. Then the first admin at `https://naterenu.app` and
`bash ~/naTerenu_prod/bin/connectToDB.sh`.

**Now copy prod's `FIELD_ENCRYPTION_KEY` into the password manager** ("The field-encryption key"
in §3). From our admin's console (`admin.naterenu.app`, PLAN §3.1 step 3): the first club (its OIB, the
president's e-mail) and its contract record with the signed data processing agreement.

---

## 6. Cron: backups and logs (the box)

The hourly dump of each database stays on the box (24 hours, 3 days of dailies, 8 weeks, 12 months
— `bin/backupDatabase.sh`), and once a day the daily dumps go **off the box** to
`s3://staronaut-backups/naTerenu-<env>/daily/` (kept 365 days; the instance's role may add, never
delete — `bin/backupToS3.sh`, as myMails). The minutes avoid the box's other apps. The block adds
the lines once:

```bash
crontab -l 2>/dev/null | grep -q 'naTerenu_prod/bin/backupDatabase' && echo "already in the crontab" || {
( crontab -l 2>/dev/null | grep -q '^PATH=' || echo 'PATH=/usr/local/bin:/usr/bin:/bin'; crontab -l 2>/dev/null; cat <<'EOF'
# Na Terenu (api/docs/RUNBOOK-environments.md section 6)
27 * * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/backupDatabase.sh >> /home/ec2-user/naTerenu_prod/logs/backup.log 2>&1
57 * * * * /bin/bash /home/ec2-user/naTerenu_dev/bin/backupDatabase.sh  >> /home/ec2-user/naTerenu_dev/logs/backup.log  2>&1
41 3 * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/cleanLogs.sh      >> /home/ec2-user/naTerenu_prod/logs/cleanLogs.log 2>&1
46 3 * * * /bin/bash /home/ec2-user/naTerenu_dev/bin/cleanLogs.sh       >> /home/ec2-user/naTerenu_dev/logs/cleanLogs.log  2>&1
47 4 * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/backupToS3.sh     >> /home/ec2-user/naTerenu_prod/logs/s3backup.log 2>&1
52 4 * * * /bin/bash /home/ec2-user/naTerenu_dev/bin/backupToS3.sh      >> /home/ec2-user/naTerenu_dev/logs/s3backup.log  2>&1
EOF
) | crontab - ; }
```

Run each once by hand (it proves the dump restores, and that the bucket takes it):

```bash
for H in prod dev; do bash ~/naTerenu_$H/bin/backupDatabase.sh --verify | tail -4; bash ~/naTerenu_$H/bin/cleanLogs.sh --dry-run | tail -2; bash ~/naTerenu_$H/bin/backupToS3.sh | tail -2; done
```

Round 6's check (the box, read-only; the next morning):

```bash
crontab -l | grep -c naTerenu_; crontab -l | grep -c '^PATH='
for H in prod dev; do echo "$H: $(bash ~/naTerenu_$H/bin/backupDatabase.sh --list | tr '\n' ' ')"; tail -2 ~/naTerenu_$H/logs/s3backup.log; done
aws s3 ls s3://staronaut-backups/naTerenu-prod/daily/ | tail -2
```

| line | should show |
|---|---|
| the counts | `6`, then `1` |
| `--list` | hourly ~24 files, daily up to 3 … |
| `s3backup.log` | `… daily dump(s) on the box; the bucket now has: N` and `==> done` |
| `aws s3 ls` | yesterday's and today's `naTerenu_prod-…sql.gz` |

The dumps hold personal data (accounts, children, the clubs' members and payments; OIBs and
chat texts only encrypted): an erased account stays in
them until they age out (box: 12 months for the monthly tier; the bucket: 365 days). A restore
never runs into a live schema: into `<db>_restoretest` first (`backupDatabase.sh --verify`), then
`bin/importInDBFromFile.sh`.

**Secret votes and MySQL's own logs (task 81, PLAN §4.26 "The limits").** A dump holds no link between a voter and a secret choice
(the box's rows carry a random key, no member and no time). MySQL's own logs can: **the binary log** (on by default in MySQL 8,
kept `binlog_expire_logs_seconds`, 30 days by default) and **the general log** (off by default) keep every insert in its order and
transaction, and a cast writes the voter's `VoteCasts` row and the box's rows in one transaction. Read what the box has (read-only):

```bash
mysql -u root -p -e "SELECT @@log_bin, @@binlog_expire_logs_seconds, @@general_log, @@slow_query_log, @@log_output"
```

Whether to switch the binary log off or shorten it is **the owner's decision** (the MySQL is the box's, shared with the other
apps, and the binary log also serves a recovery to a point in time): `ORDERTODO.md` › *Waiting for you*, task 81. Keep the
general log off. Until then PLAN §4.26 says what a person with root on the box could still read.

### Restoring one (by hand, deliberately; for dev the same with `dev`)

**1. Pick the dump** (the box, read-only): the newest hourly is at most an hour old; an older day is in `daily/`,
`weekly/`, `monthly/`, or off the box in the bucket.

```bash
bash ~/naTerenu_prod/bin/backupDatabase.sh --list | tail -15
bash ~/naTerenu_prod/bin/backupToS3.sh --list | tail -5           # the bucket's copies (only when the box lost its own)
```

**2. Prove it in the scratch schema first** (nothing live is touched). Write the dump's full path from step 1 in
place of `<DUMP>` (a dump from the bucket is copied down first: `aws s3 cp s3://staronaut-backups/naTerenu-prod/daily/<NAME>.sql.gz /tmp/`):

```bash
cd ~/naTerenu_prod && gunzip -c <DUMP>.sql.gz > /tmp/restore.sql && ls -la /tmp/restore.sql
printf 'naTerenu_prod_restoretest\n' | DB_NAME=naTerenu_prod_restoretest bash bin/importInDBFromFile.sh -f /tmp/restore.sql
echo "SELECT (SELECT ConfigValue FROM AppConfig WHERE ConfigKey='db_version') AS db_version, (SELECT COUNT(*) FROM Clubs) AS clubs, (SELECT COUNT(*) FROM ClubMembers) AS members, (SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema=DATABASE()) AS procs;" | DB_NAME=naTerenu_prod_restoretest bash bin/connectToDB.sh
```

| line | should show |
|---|---|
| `ls` | the dump, not empty |
| the `SELECT` | `db_version` the release's (20), the clubs and members you expect, `procs` > 500 (the dump carries the procedures: `--routines`) |

(`backupDatabase.sh --verify` does steps 1-2 for a fresh dump by itself; this is the same for an older one.)

**3. Only then, into the live schema** -- the API stopped, a dump of NOW taken first; everything after the restored
dump's time is lost (payments matched and cash documents numbered since: see "Rollback" below -- prefer fixing forward):

```bash
cd ~/naTerenu_prod && pm2 stop naTerenuApiProd && bash bin/backupDatabase.sh \
  && printf 'naTerenu_prod\n' | bash bin/importInDBFromFile.sh -f /tmp/restore.sql \
  && bash bin/saveProceduresInDB.sh && pm2 start naTerenuApiProd && rm -f /tmp/restore.sql
```

Check: section 5's round check (`check/health` 200) and srv › Klubovi. **The field-encryption key is not in the dump**:
a dump restored on another box needs that environment's `.env` (section 3), or its OIBs and chat texts stay unreadable.

---

## 7. The uptime check that alerts us (CloudShell)

One box runs every club (PLAN §1.1): pm2 restarts a crashed API, and this tells
us when the box, Apache, the API, its database or its jobs worker is down. **Route 53 health
checks** ask from three regions every 30 seconds; three misses in a row turn the check red, and a
**CloudWatch alarm** (which must be in us-east-1, where Route 53's metrics are) mails us through
SNS. Two checks: the prod API's `GET /api/v1/check/health` (200 only when the database answers and
the jobs worker — reminders, the charge run, dunning — ticked in the last 5 minutes; 503
otherwise) and the app host (where the sign-up form and the claim letters point). About $1.50 a month per check (HTTPS),
the alarms $0.10 each. Replace `<your e-mail>`, then **confirm the subscription in the mail SNS
sends**:

```bash
TOPIC=$(aws sns create-topic --region us-east-1 --name naterenu-uptime --query TopicArn --output text)
aws sns subscribe --region us-east-1 --topic-arn "$TOPIC" --protocol email --notification-endpoint '<your e-mail>'
check() { HC=$(aws route53 create-health-check --caller-reference "naterenu-$1-$(date +%s)" --health-check-config \
    "{\"Type\":\"HTTPS\",\"FullyQualifiedDomainName\":\"$2\",\"Port\":443,\"ResourcePath\":\"$3\",\"RequestInterval\":30,\"FailureThreshold\":3,\"EnableSNI\":true,\"Regions\":[\"eu-west-1\",\"us-east-1\",\"ap-southeast-1\"]}" \
    --query HealthCheck.Id --output text)
  aws route53 change-tags-for-resource --resource-type healthcheck --resource-id "$HC" --add-tags Key=Name,Value=naterenu-$1
  aws cloudwatch put-metric-alarm --region us-east-1 --alarm-name naterenu-$1-down --alarm-description "Na Terenu: $2$3 is not answering (RUNBOOK section 7)" \
    --namespace AWS/Route53 --metric-name HealthCheckStatus --dimensions Name=HealthCheckId,Value=$HC --statistic Minimum --period 60 \
    --evaluation-periods 2 --threshold 1 --comparison-operator LessThanThreshold --treat-missing-data breaching --alarm-actions "$TOPIC" --ok-actions "$TOPIC"; }
check api-prod api.naterenu.app /api/v1/check/health
check app-prod app.naterenu.app /
```

Prove the mail arrives (it goes back to OK by itself within two minutes):

```bash
aws cloudwatch set-alarm-state --region us-east-1 --alarm-name naterenu-api-prod-down --state-value ALARM --state-reason "a test of the alarm mail"
```

Round 7's check (CloudShell, read-only):

```bash
aws sns list-subscriptions-by-topic --region us-east-1 --topic-arn "$(aws sns list-topics --region us-east-1 --query "Topics[?ends_with(TopicArn,':naterenu-uptime')].TopicArn" --output text)" --query 'Subscriptions[].SubscriptionArn' --output text
for HC in $(aws route53 list-health-checks --query "HealthChecks[?contains(HealthCheckConfig.FullyQualifiedDomainName,'naterenu')].Id" --output text); do aws route53 get-health-check-status --health-check-id $HC --query 'HealthCheckObservations[].StatusReport.Status' --output text | head -c 120; echo; done
aws cloudwatch describe-alarms --region us-east-1 --alarm-name-prefix naterenu- --query 'MetricAlarms[].[AlarmName,StateValue]' --output text
```

| line | should show |
|---|---|
| subscription | an `arn:aws:sns:us-east-1:…:naterenu-uptime:…` (`PendingConfirmation` = the mail is not confirmed yet) |
| health checks | `Success: HTTP Status Code 200 …` from each region, for both |
| alarms | `naterenu-api-prod-down OK`, `naterenu-app-prod-down OK` |

### The script on the box that mails (`bin/uptimeCheck.sh`; written in task 27, not installed)

Route 53 sees the box from outside; it does not say **why**. `bin/uptimeCheck.sh` runs on the box every 5 minutes per
home, asks the home's `GET /api/v1/check/health` and its app host, and **mails `UPTIME_MAIL_TO` (section 3) once when one
has failed twice in a row, and once when it is back** -- with the health answer, which names the part: `db`, `jobs`
(`stalled` / `off`) or `daily` (`late`: no daily step finished for 26 hours; `failing`: one keeps failing). It mails
through SES's SMTP with the home's own `SMTP_USER` / `SMTP_PASS` (curl; the password in a temporary netrc, never on a
command line; the box's libcurl must speak smtps: §0, swapped 2026-12-18). It cannot see the box itself go down: that stays Route 53's.

First a dry run (prints the mail it would send, sends nothing), then the cron lines (once):

```bash
for H in prod dev; do bash ~/naTerenu_$H/bin/uptimeCheck.sh --dry-run; echo "exit $?"; done
crontab -l 2>/dev/null | grep -q 'naTerenu_prod/bin/uptimeCheck' && echo "already in the crontab" || {
( crontab -l 2>/dev/null; cat <<'EOF'
*/5 * * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/uptimeCheck.sh >> /home/ec2-user/naTerenu_prod/logs/uptime.log 2>&1
2-59/5 * * * * /bin/bash /home/ec2-user/naTerenu_dev/bin/uptimeCheck.sh  >> /home/ec2-user/naTerenu_dev/logs/uptime.log  2>&1
EOF
) | crontab - ; }
```

Prove the mail arrives (a 404 address, the state in /tmp: one "DOWN: test" mail):

```bash
CHECKS="test=https://api.naterenu.app/api/v1/nothing-here" UPTIME_STATE=/tmp/uptime-test.state FAILS_BEFORE_MAIL=1 bash ~/naTerenu_prod/bin/uptimeCheck.sh; rm -f /tmp/uptime-test.state
```

Round 7's check, the box's part (read-only):

```bash
crontab -l | grep -c uptimeCheck; for H in prod dev; do tail -2 ~/naTerenu_$H/logs/uptime.log 2>/dev/null; cat ~/naTerenu_$H/logs/uptime.state 2>/dev/null; done
```

| line | should show |
|---|---|
| the count | `2` |
| `uptime.log` | nothing new while all is well (it writes only a DOWN or an "up again") |
| `uptime.state` | `api up 0 0 0` and `app up 0 0 0` for each home |

The rest of the watching is inside the API: srv's Sustav page shows the jobs (each daily step's
last run and its counts) and the mail log; `GET /api/v1/check` names the last daily step.

---

## Every later release

`../ORDERTODO.md` (it travels in every API archive): stop pm2 only if a transform or a proc
signature changes, `backupDatabase.sh` first, `prepareThatVersion.sh`, each missing transform in
order (start above `SELECT MAX(Version) FROM VersionDB`; each `importInDBFromFile.sh` then ends
"database version now N", task 41), `saveProceduresInDB.sh`, `runWorkingToRunning.sh`, then the
front ends (our admin's console, the clubs' console with `--klub`, the site, the web app) — dev first, prod after the same
checks.

## Rollback

- **The API:** the previous archive is still in `exports/`. Procedures are not versioned with it —
  re-import them from the same archive:
  ```bash
  cd ~/naTerenu_prod && P=$(ls -t exports/api_prod_*.tar.bz2 | sed -n 2p) && echo "back to $P" \
    && bash bin/prepareThatVersion.sh "$P" && bash bin/saveProceduresInDB.sh && bash bin/runWorkingToRunning.sh
  ```
- **A front end:** `bash bin/deploySrvVersion.sh --rollback` (the clubs' console: `bash bin/deploySrvVersion.sh --klub
  --rollback`, its own backups in `klubbackups/`; also `deployWebVersion.sh`, `deployAppWebVersion.sh`; each asks `[y/N]`:
  `printf 'y\n' | bash bin/deploySrvVersion.sh --rollback`, `printf 'y\n' | bash bin/deploySrvVersion.sh --klub --rollback`).
- **A schema change (a transform):** transforms go forward only. Take the API back as above AND
  the database to the dump `backupDatabase.sh` made just before the release: stop pm2, restore it
  into `<db>_restoretest` and check it, then `printf 'naTerenu_prod\n' | bash bin/importInDBFromFile.sh
  -f <dump.sql>` (gunzip it first), `saveProceduresInDB.sh`, start. **Payments matched and cash
  entries numbered after that dump would be lost** — never restore over a day the clubs worked;
  fix forward instead.
- **A bad schema build before anyone uses it:** `createTablesInDB.sh` and `saveProceduresInDB.sh`
  again.
- **The whole box:** the daily EBS snapshots (DLM policy, 7 kept) and the dumps in
  `staronaut-backups`.

## Never

- copy one home's `.env` to the other without changing `NODE_ENV`, `DB_*`, the three secrets,
  the field-encryption key, the bucket and the IAM key;
- lose, replace by hand or "regenerate" `FIELD_ENCRYPTION_KEY` (every OIB and chat text of that
  environment becomes unreadable), or restore a prod dump into dev;
- load the demo data on a server (`bin/seedDemo.sh` refuses), or run `bin/e2eTask02.sh` there
  (it refuses too);
- point a dev app build (`.dev` bundle) at the production API, or the other way round;
- print claim-code letters before the domain is registered and the app host is live, or from
  dev: the app host is printed on them (PLAN §1.5);
- set `JOBS=0` in a home's `.env` (no slip, reminder or invitation would ever go out), or run `bin/rehearsal.sh` on the
  box (it is for the laptop and refuses).
