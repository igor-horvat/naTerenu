import { mkdtempSync } from 'fs';

/**
 * JEST'S globalSetup (task 33; package.json "jest"): the run's directory for the throwaway MySQL (NT_TEST_RUN_DIR, which the
 * workers inherit). Nothing is started here -- a run of unit specs only costs a directory: the first spec that needs a
 * server builds the run's template in it (throwawayMysql.helperspec.ts, templateOf), and each spec clones it.
 * throwawayMysql.teardown.helperspec.ts deletes it. /tmp, not os.tmpdir(): the sockets' paths stay short.
 */
export default function setup(): void {
    process.env.NT_TEST_RUN_DIR = mkdtempSync('/tmp/ntdb-run-');
}
