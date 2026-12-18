import * as fs from 'fs';
import * as path from 'path';

/**
 * Reads the API's own request log off disk (busLineApi's logReader.ts, unchanged: the
 * two APIs write the same winston format into the same layout).
 *
 * Winston writes one JSON object per line into `logs/YYYYMM/YYYY-MM-DD.log`, with a
 * separate `.error.log` for the error level. The useful thing about those lines is
 * the `request` field: it is the same zero-padded counter the API returns in every
 * response and every AdminActions row, so a request id off a user's screenshot can
 * be traced to what the server actually did.
 *
 * Sizes (measured on busLine's install, the same format): the largest daily file is
 * 11 MB, typical is 1-3 MB. Small enough to read whole for one day, far too big to read
 * a month — so a date is
 * required rather than optional, and there is a hard line cap with honest reporting
 * when it bites. A browser that silently showed the first N of a truncated file would
 * be worse than one that refused.
 */

const MAX_LINES = 400_000;

export interface LogLine {
    timestamp: string;
    level: string;
    /** The request counter — joins to a response's requestID and to AdminActions. */
    request: string;
    context: string;
    message: string;
}

export interface LogQuery {
    /** YYYY-MM-DD. Required: a month of logs is far too much to read. */
    date: string;
    /** Free text over context and message. */
    q?: string;
    /** Exact request id. Zero-padded or not — both are accepted. */
    requestID?: string;
    /** 'error' reads the .error.log instead of the combined file. */
    level?: string;
    limit: number;
    offset: number;
}

export interface LogResult {
    ok: boolean;
    error: string | null;
    file: string;
    /** Dates that have a log file, newest first — what the date picker offers. */
    availableDates: string[];
    rows: LogLine[];
    total: number;
    /** true when the file exceeded MAX_LINES and only the tail was read. */
    truncated: boolean;
    linesRead: number;
}

const repoRoot = (logsDir: string): string => logsDir.replace(/\/+$/, '');

/** logs/202608/2026-08-25.log — the month directory is derived from the date. */
const fileFor = (logsDir: string, date: string, level?: string): string => {
    const month = date.slice(0, 7).replace('-', '');
    const suffix = level === 'error' ? '.error.log' : '.log';
    return path.join(repoRoot(logsDir), month, `${date}${suffix}`);
};

const listDates = (logsDir: string): string[] => {
    const root = repoRoot(logsDir);
    const dates = new Set<string>();
    try {
        for (const month of fs.readdirSync(root)) {
            // Only YYYYMM directories; the same folder also holds requestsApi,
            // responsesApi and allCalcLines, which are not daily logs.
            if (!/^\d{6}$/.test(month)) continue;
            for (const file of fs.readdirSync(path.join(root, month))) {
                const match = /^(\d{4}-\d{2}-\d{2})\.log$/.exec(file);
                if (match) dates.add(match[1]);
            }
        }
    } catch {
        // An unreadable log root is reported by the caller, not thrown from here.
    }
    return [...dates].sort().reverse();
};

export const readLog = (logsDir: string, query: LogQuery): LogResult => {
    const file = fileFor(logsDir, query.date, query.level);
    const result: LogResult = {
        ok: false, error: null, file,
        availableDates: listDates(logsDir),
        rows: [], total: 0, truncated: false, linesRead: 0,
    };

    if (!/^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
        result.error = 'A date in the form YYYY-MM-DD is required.';
        return result;
    }

    try {
        if (!fs.existsSync(file)) {
            // Not an error: most days simply have no error file, and asking for a day
            // before the install existed is a normal thing to do.
            result.ok = true;
            return result;
        }

        let lines = fs.readFileSync(file, 'utf8').split('\n');
        result.linesRead = lines.length;
        if (lines.length > MAX_LINES) {
            // Keep the TAIL: the end of a log is the part anybody wants.
            lines = lines.slice(-MAX_LINES);
            result.truncated = true;
        }

        const needle = (query.q ?? '').trim().toLowerCase();
        // The counter is zero-padded in the file; accept either form so somebody can
        // paste "7" or "0000007".
        const wantedRequest = (query.requestID ?? '').trim().replace(/^0+/, '');

        const matched: LogLine[] = [];
        for (const raw of lines) {
            if (!raw.trim()) continue;
            let parsed: LogLine;
            try {
                parsed = JSON.parse(raw) as LogLine;
            } catch {
                // A torn last line while the file is being written, or a stack trace
                // that broke the format. Keep it as a raw message rather than dropping
                // it — a line that will not parse is sometimes the interesting one.
                parsed = { timestamp: '', level: '', request: '', context: '', message: raw };
            }

            if (wantedRequest) {
                if (String(parsed.request ?? '').replace(/^0+/, '') !== wantedRequest) continue;
            }
            if (query.level && query.level !== 'error' && String(parsed.level) !== query.level) continue;
            if (needle) {
                const haystack = `${parsed.context ?? ''} ${parsed.message ?? ''}`.toLowerCase();
                if (!haystack.includes(needle)) continue;
            }
            matched.push(parsed);
        }

        result.total = matched.length;
        // Newest first, which is the reading order for a log.
        matched.reverse();
        result.rows = matched.slice(query.offset, query.offset + query.limit);
        result.ok = true;
    } catch (error) {
        result.error = error instanceof Error ? error.message : String(error);
    }

    return result;
};
