/**
 * The clubs' console's release (task 76; PLAN §1.5, §2.5): the `klub_` archive, its deploy, the bundle's check, and the site's
 * "Prijava za upravu kluba". Task 75 built the console twice (klub for a club's board, admin for us: `consoleBuilds.test.ts`);
 * this holds the server's side to the same hosts, read as text (the scripts are bash, the console and the site are Vite), against
 * the API's `hosts.ts` (one truth, imported):
 * - `naTerenuSrv/bin/checkSrvBundle.sh` (run by the export AND the deploy) names each environment's API and hosts exactly as the
 *   console's `configEnv.{dev,prod}.ts` and `hosts.ts` do, and looks for the two build marks `console.ts` makes;
 * - the build mark: `CONSOLE_MARK` is one literal per build (`IS_KLUB ? … : …`, folded by the bundler), and `main.tsx` puts it on
 *   the page; nothing else in the console's sources writes the words;
 * - `app/bin/exportSrvToAWSgen.sh`: `--klub` builds `build:klub:<target>` into dist-klub/ and packs `klub_<target>_<stamp>`, the
 *   bundle checked BEFORE it is packed, `TARGET` and `CONSOLE` in the archive with the three server scripts;
 * - `api/bin/exportVersionToAWSgen.sh`: the klub archive between our admin's console and the site, `SKIP_KLUB` (and `API_ONLY`), the
 *   three console scripts in the API archive (the API deploy refills bin/ from it);
 * - `naTerenuSrv/bin/deploySrvVersion.sh` + `basicSrvExports.sh`: `--klub` deploys into klub's docroot only, checks the archive's
 *   `CONSOLE` and the staged bundle before the backup, keeps klub's backups apart; the hosts = `hosts.ts`;
 * - the site: `klubUrl` = `https://<hosts.klub>` per profile (the code profile: klub's local ports), the header and the footer link
 *   through `klubLink()`, the text in HR and EN, and **no public link to our admin's console** in the site's sources or texts.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { HOSTS_DEV, HOSTS_PROD, LOCAL, type IPublicHosts } from '../../../../api/src/configs/hosts';

const REPO = join(__dirname, '..', '..', '..', '..');
const read = (rel: string) => readFileSync(join(REPO, rel), 'utf8');

const CHECKER = read('app/src/naTerenuSrv/bin/checkSrvBundle.sh');
const EXPORT = read('app/bin/exportSrvToAWSgen.sh');
const API_EXPORT = read('api/bin/exportVersionToAWSgen.sh');
const DEPLOY = read('app/src/naTerenuSrv/bin/deploySrvVersion.sh');
const SRV_EXPORTS = read('app/src/naTerenuSrv/bin/basicSrvExports.sh');

const PROFILES: ReadonlyArray<readonly ['dev' | 'prod', IPublicHosts]> = [['dev', HOSTS_DEV], ['prod', HOSTS_PROD]];
const https = (host: string) => `https://${host}`;

/** `NAME="value"` in a bash script. */
const shVar = (src: string, name: string): string => {
    const m = src.match(new RegExp(`^${name}="([^"]+)"$`, 'm'));
    assert.ok(m, `${name}="…" in the script`);
    return m[1];
};
/** `NAME=("a" "b" …)` in a bash script, `${VAR}` replaced from `vars`. */
const shArray = (src: string, name: string, vars: Record<string, string>): string[] => {
    const m = src.match(new RegExp(`^${name}=\\(([^)]*)\\)$`, 'm'));
    assert.ok(m, `${name}=(…) in the script`);
    return [...m[1].matchAll(/"([^"]*)"/g)].map((q) => q[1].replace(/\$\{(\w+)\}/g, (_, v: string) => {
        assert.ok(v in vars, `\${${v}} is known`);
        return vars[v];
    }));
};
/** `key: 'value'` in a configEnv file. */
const tsValue = (src: string, key: string, file: string): string => {
    const all = [...src.matchAll(new RegExp(`\\b${key}: '([^']+)'`, 'g'))].map((m) => m[1]);
    assert.equal(all.length, 1, `one ${key} in ${file}`);
    return all[0];
};
/** The index of `needle` in `src`, which must be there. */
const at = (src: string, needle: string, what: string): number => {
    const i = src.indexOf(needle);
    assert.ok(i >= 0, `${what}: ${needle}`);
    return i;
};
const filesUnder = (dir: string, ext: RegExp): string[] => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full, ext) : ext.test(name) ? [full] : [];
});

describe('the bundle check (naTerenuSrv/bin/checkSrvBundle.sh)', () => {
    it("names each environment's API as the console's configEnv and the API's hosts.ts do", () => {
        const api = { dev: shVar(CHECKER, 'API_DEV'), prod: shVar(CHECKER, 'API_PROD') };
        for (const [env, hosts] of PROFILES) {
            const file = `app/src/naTerenuSrv/src/environment/configEnv.${env}.ts`;
            const cfg = read(file);
            assert.equal(api[env], https(hosts.api), `${env}: the checker's API = hosts.ts`);
            assert.equal(tsValue(cfg, 'baseUrl', file), api[env], `${env}: the checker's API = the console's api.baseUrl`);
            assert.equal(tsValue(cfg, 'staff', file), https(hosts.admin), `${env}: our admin's console = hosts.admin`);
            assert.equal(tsValue(cfg, 'klub', file), https(hosts.klub), `${env}: the clubs' console = hosts.klub`);
        }
    });

    it("refuses the other environment's hosts: every console, the API and the app of each", () => {
        const vars = { API_DEV: shVar(CHECKER, 'API_DEV'), API_PROD: shVar(CHECKER, 'API_PROD') };
        for (const [env, hosts] of PROFILES) {
            const list = shArray(CHECKER, env === 'dev' ? 'DEV_HOSTS' : 'PROD_HOSTS', vars);
            assert.deepEqual(list.slice().sort(), [hosts.api, hosts.admin, hosts.klub, hosts.app].map(https).sort(), `${env}'s hosts`);
        }
        assert.match(CHECKER, /if \[ "\$\{TARGET\}" = "prod" \]; then\n\s+OWN_API="\$\{API_PROD\}"; FOREIGN=\("\$\{DEV_HOSTS\[@\]\}"\)/,
            'a prod bundle may name none of dev\'s hosts');
        assert.match(CHECKER, /else\n\s+OWN_API="\$\{API_DEV\}"; FOREIGN=\("\$\{PROD_HOSTS\[@\]\}"\)/, "a dev bundle none of prod's");
    });

    it("looks for the build's own mark, refuses the other's, and our admin's routes in klub's", () => {
        assert.match(CHECKER, /if ! has "naterenu-console:\$\{KIND\}"; then/);
        assert.match(CHECKER, /elif has "naterenu-console:\$\{OTHER_KIND\}"; then/);
        assert.match(CHECKER, /if \[ "\$\{KIND\}" = "klub" \] && has "\/api\/v1\/admin\/"; then/);
        assert.match(CHECKER, /for f in "\$\{DIR\}"\/assets\/\*\.js; do/, 'only assets/*.js (the source maps carry every profile)');
        assert.ok(CHECKER.includes('for f in index.html .htaccess; do'), 'index.html and the SPA rewrite');
        assert.match(CHECKER, /exit 1\nfi\necho "==> bundle  : /, 'a refusal exits 1 before the line that says it passed');
    });
});

describe('the build mark (naTerenuSrv/src)', () => {
    it('is one literal per build in console.ts, put on the page by main.tsx', () => {
        const consoleTs = read('app/src/naTerenuSrv/src/environment/console.ts');
        assert.match(consoleTs, /^export const CONSOLE_MARK: string = IS_KLUB \? 'naterenu-console:klub' : 'naterenu-console:staff';$/m);
        const main = read('app/src/naTerenuSrv/src/main.tsx');
        assert.match(main, /^import \{ CONSOLE_MARK \} from '@\/environment\/console';$/m);
        assert.match(main, /^document\.documentElement\.dataset\.console = CONSOLE_MARK;$/m);
    });

    it('is written nowhere else in the console', () => {
        const srvSrc = join(REPO, 'app/src/naTerenuSrv/src');
        const writers = filesUnder(srvSrc, /\.(ts|tsx)$/).filter((f) => readFileSync(f, 'utf8').includes("'naterenu-console:"));
        assert.deepEqual(writers.map((f) => f.slice(srvSrc.length + 1)), ['environment/console.ts']);
    });
});

describe('the export (app/bin/exportSrvToAWSgen.sh)', () => {
    it('--klub builds klub into dist-klub/ for its host; no flag is our admin\'s', () => {
        assert.match(EXPORT, /^ {4}--klub\) {8}CONSOLE="klub" ;;$/m);
        assert.match(EXPORT, /PREFIX="klub"; OUTDIR="dist-klub";/);
        assert.match(EXPORT, /PREFIX="srv"; OUTDIR="dist";/);
        for (const [env, hosts] of PROFILES) {
            assert.ok(EXPORT.includes(`BUILDSCRIPT="build:klub:${env}"; HOST="${hosts.klub}"`), `klub ${env}`);
            assert.ok(EXPORT.includes(`BUILDSCRIPT="build:${env}"; HOST="${hosts.admin}"`), `admin ${env}`);
        }
        const scripts = (JSON.parse(read('app/src/naTerenuSrv/package.json')) as { scripts: Record<string, string> }).scripts;
        for (const [env, appEnv] of [['dev', 'development'], ['prod', 'production']] as const) {
            assert.match(scripts[`build:klub:${env}`], new RegExp(`VITE_CONSOLE=klub VITE_APP_ENV=${appEnv} vite build --outDir dist-klub$`));
            assert.match(scripts[`build:${env}`], new RegExp(`VITE_APP_ENV=${appEnv} vite build$`), `build:${env} has no VITE_CONSOLE`);
        }
    });

    it('checks the bundle before it packs, and packs TARGET, CONSOLE and the three server scripts', () => {
        const check = at(EXPORT, 'bash bin/checkSrvBundle.sh "${OUTDIR}" "${TARGET}" "${CONSOLE}"', 'the check');
        assert.ok(check > at(EXPORT, 'npm run ${BUILDSCRIPT}', 'the build'), 'after the build');
        assert.ok(check < at(EXPORT, 'tar cvfj', 'the packing'), 'before the packing');
        assert.ok(EXPORT.includes('NAME="export/${PREFIX}_${TARGET}_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2"'));
        assert.ok(EXPORT.includes('cp bin/deploySrvVersion.sh bin/basicSrvExports.sh bin/checkSrvBundle.sh "${STAGE}/bin/"'));
        assert.ok(EXPORT.includes('echo "${TARGET}" > "${STAGE}/TARGET"'));
        assert.ok(EXPORT.includes('echo "${CONSOLE}" > "${STAGE}/CONSOLE"'));
        assert.ok(EXPORT.includes('-C "${STAGE}" web bin TARGET CONSOLE'));
    });
});

describe("the API's export (api/bin/exportVersionToAWSgen.sh)", () => {
    it('ships klub between our admin\'s console and the site, unless SKIP_KLUB or API_ONLY', () => {
        assert.match(API_EXPORT, /^SKIP_KLUB="\$\{SKIP_KLUB:-0\}"$/m);
        assert.match(API_EXPORT, /SKIP_SRV=1\n\s+SKIP_KLUB=1\n/, 'API_ONLY sets SKIP_KLUB');
        const srv = at(API_EXPORT, 'if [ "${SKIP_SRV}" != "1" ]; then', "our admin's block");
        const klub = at(API_EXPORT, 'if [ "${SKIP_KLUB}" != "1" ]; then', "klub's block");
        const web = at(API_EXPORT, 'if [ "${SKIP_WEB}" != "1" ]; then', "the site's block");
        assert.ok(srv < klub && klub < web, 'admin, klub, the site');
        assert.ok(API_EXPORT.includes('runFrontendExport "naTerenuSrv, the clubs\' console (klub)" "bin/exportSrvToAWSgen.sh" --klub'));
        assert.ok(API_EXPORT.includes('KLUB_ARCHIVE=$(newestArchive naTerenuSrv klub)'));
        assert.ok(API_EXPORT.includes('bash bin/deploySrvVersion.sh --klub exports/${KLUB_ARCHIVE}'), 'the closing lines name it');
    });

    it("carries the console's three scripts for the box (the API deploy refills bin/ from its archive)", () => {
        assert.ok(API_EXPORT.includes('bin/deploySrvVersion.sh bin/basicSrvExports.sh bin/checkSrvBundle.sh )'));
    });
});

describe('the deploy (naTerenuSrv/bin/deploySrvVersion.sh, basicSrvExports.sh)', () => {
    it('--klub is the clubs\' console: its host per environment = hosts.ts, its own backups and live copy', () => {
        assert.match(DEPLOY, /^SRV_CONSOLE="staff"$/m);
        assert.match(DEPLOY, /^ {4}SRV_CONSOLE="klub"$/m);
        for (const [env, hosts] of PROFILES) {
            assert.ok(SRV_EXPORTS.includes(`export SRV_HOST="${hosts.klub}"`), `klub ${env}`);
            assert.ok(SRV_EXPORTS.includes(`export SRV_HOST="${hosts.admin}"`), `admin ${env}`);
        }
        assert.ok(SRV_EXPORTS.includes('export SRVBACKUPS="${HOMEDIR}klubbackups"'));
        assert.ok(SRV_EXPORTS.includes('export SRVBACKUPS="${HOMEDIR}srvbackups"'), "our admin's backups keep their place");
        assert.ok(SRV_EXPORTS.includes('export KLUB_DOCROOT_ONLY="/var/www/${SRV_HOST}"'));
    });

    it("refuses another docroot, the other console's archive and a bundle the checker refuses, before the backup", () => {
        const guard = at(DEPLOY, '[ "${DOCROOT}" != "${KLUB_DOCROOT_ONLY}" ]', "klub's docroot only");
        assert.match(DEPLOY, /case "\$\(basename "\$\{DOCROOT\}"\)" in\n\s+klub\.\*\)/, "our admin's deploy never into klub's docroot");
        const consoleCheck = at(DEPLOY, 'if [ "${ARCHIVE_CONSOLE}" != "${SRV_CONSOLE}" ]; then', "the archive's CONSOLE");
        const bundleCheck = at(DEPLOY, '"${CHECKER}" "${STAGE}" "${DEPLOY_ENV}" "${SRV_CONSOLE}"', 'the staged bundle');
        const backup = at(DEPLOY, 'BACKUP="${SRVBACKUPS}/docroot_', 'the backup');
        assert.ok(guard < consoleCheck && consoleCheck < bundleCheck && bundleCheck < backup, 'every refusal before the docroot is touched');
        assert.ok(DEPLOY.includes('CHECKER="${SELF_DIR}/checkSrvBundle.sh"'));
    });
});

describe('the site (naTerenuWeb): "Prijava za upravu kluba"', () => {
    const WEB = 'app/src/naTerenuWeb';

    it("links each profile's clubs' console", () => {
        for (const [env, hosts] of PROFILES) {
            const file = `${WEB}/src/environment/configEnv.${env}.ts`;
            assert.equal(tsValue(read(file), 'klubUrl', file), https(hosts.klub), env);
        }
        const code = read(`${WEB}/src/environment/configEnv.code.ts`);
        const port = (url: string) => url.split(':').pop();
        assert.ok(code.includes(`const KLUB_PORTS = { vite: ${port(LOCAL.klub)}, preview: ${port(LOCAL.klubPreview)} } as const;`),
            "the code profile: klub's Vite and preview ports (hosts.ts LOCAL)");
        assert.ok(code.includes(`const SITE_PREVIEW_PORT = '${port(LOCAL.webPreview)}';`), "the site's preview links klub's preview");
        assert.match(code, /^ {4}klubUrl: sameHost\(klubPort\(\)\),$/m);
    });

    it('is in the header and the footer, through klubLink(), in HR and EN', () => {
        assert.match(read(`${WEB}/src/links.ts`), /^export const klubLink = \(\): string => config\.klubUrl;$/m);
        for (const [file, testID] of [['SiteHeader', 'site-klub-login'], ['SiteFooter', 'site-footer-klub-login']] as const) {
            const src = read(`${WEB}/src/components/${file}.tsx`);
            assert.match(src, /^import \{ klubLink \} from '@\/links';$/m, file);
            assert.match(src, new RegExp(`href=\\{klubLink\\(\\)\\}[^>]*data-testid="${testID}"`), file);
            assert.ok(src.includes("{t('web.nav.klubLogin')}"), file);
        }
        const nav = (lang: string) => (JSON.parse(read(`${WEB}/src/locales/${lang}.json`)) as { web: { nav: Record<string, string> } }).web.nav;
        assert.equal(nav('hr').klubLogin, 'Prijava za upravu kluba');
        assert.equal(nav('en').klubLogin, 'Club board sign-in');
    });

    it("never names our admin's console", () => {
        const files = [...filesUnder(join(REPO, WEB, 'src'), /\.(ts|tsx|json|css|html)$/), join(REPO, WEB, 'index.html')];
        const admin = /admin\.(dev\.)?naterenu|localhost:(5973|4973)\b|\b(5973|4973)\b/;
        const hits = files.filter((f) => admin.test(readFileSync(f, 'utf8'))).map((f) => f.slice(REPO.length + 1));
        assert.deepEqual(hits, [], "the site links no admin host or port");
    });
});
