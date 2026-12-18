/**
 * Metro's cache keyed by the EXPO_PUBLIC_* values (task 36, as weAndMe's task 35 and myTasks 0.10.1): an export writes
 * them into the code, so an export with other values must not get the old code from the cache. metro.config.js puts a
 * hash of them into `cacheVersion`. Loaded in a child Node per set of values (it reads process.env once, at load).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const app = join(__dirname, '..');

/**
 * Loads metro.config.js once per set of variables (in ONE child Node, afresh each time: it reads process.env at
 * load) with exactly those EXPO_PUBLIC_* values -- every other one taken away -- and returns each cacheVersion.
 */
function cacheVersions(sets: Record<string, string>[]): string[] {
    const env = { ...process.env };
    for (const name of Object.keys(env)) if (name.startsWith('EXPO_PUBLIC_')) delete env[name];
    const script = `
        const sets = JSON.parse(process.argv[1]);
        const base = { ...process.env };
        const path = require.resolve('./metro.config.js');
        const out = sets.map((set) => {
            for (const name of Object.keys(process.env)) if (!(name in base)) delete process.env[name];
            Object.assign(process.env, set);
            delete require.cache[path];
            return require(path).cacheVersion;
        });
        process.stdout.write(JSON.stringify(out));`;
    const run = spawnSync(process.execPath, ['-e', script, JSON.stringify(sets)], { cwd: app, env, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout) as string[];
}

describe('metro.config.js: the cache key', () => {
    const [coding, codingAgain, development, production, none, extra, withRoot, withOther, withSecret] = cacheVersions([
        { EXPO_PUBLIC_APP_ENV: 'coding' },
        { EXPO_PUBLIC_APP_ENV: 'coding' },
        { EXPO_PUBLIC_APP_ENV: 'development' },
        { EXPO_PUBLIC_APP_ENV: 'production' },
        {},
        { EXPO_PUBLIC_APP_ENV: 'coding', EXPO_PUBLIC_EXTRA: '1' },
        { EXPO_PUBLIC_APP_ENV: 'coding', EXPO_PUBLIC_PROJECT_ROOT: app },
        { EXPO_PUBLIC_APP_ENV: 'coding', NOT_PUBLIC_TASK36: 'x' },
        { EXPO_PUBLIC_APP_ENV: 'coding', EXPO_PUBLIC_TOKEN_TASK36: 'plainvalue123' },
    ]);

    it('the same values: the same key (a repeat export still comes from the cache)', () => {
        assert.match(coding, /-env-[0-9a-f]{16}$/);
        assert.equal(codingAgain, coding);
    });

    it('another profile, or any other EXPO_PUBLIC_ value: another key', () => {
        assert.equal(new Set([coding, development, production, none, extra]).size, 5);
    });

    it('Expo\'s own EXPO_PUBLIC_PROJECT_ROOT and the rest of the environment do not count; no value is ever in it', () => {
        assert.equal(withRoot, coding);
        assert.equal(withOther, coding);
        assert.notEqual(withSecret, coding);
        assert.ok(!withSecret.includes('plainvalue123') && !withSecret.includes('coding'));
    });
});
