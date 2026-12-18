import { spawnSync } from 'child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';

/**
 * JEST'S globalTeardown (task 33): the run's directory goes, the template in it too. A spec stops its own server; one that
 * crashed before its afterAll would leave a mysqld behind, so every mysqld whose pid file is still in the directory is
 * killed first. Nothing outside NT_TEST_RUN_DIR is touched.
 */
export default function teardown(): void {
    const dir = process.env.NT_TEST_RUN_DIR;
    if (!dir || !dir.startsWith('/tmp/ntdb-run-') || !existsSync(dir)) return;
    for (const sub of readdirSync(dir)) {
        const pidFile = join(dir, sub, 'p.pid');
        if (!existsSync(pidFile)) continue;
        const pid = Number(readFileSync(pidFile, 'utf8').trim());
        // Only a mysqld of this directory: a pid file of a server that died may name another process by now.
        const command = pid > 0 ? spawnSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).stdout : '';
        if (command.includes('mysqld') && command.includes(join(dir, sub))) { try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } }
    }
    rmSync(dir, { recursive: true, force: true });
}
