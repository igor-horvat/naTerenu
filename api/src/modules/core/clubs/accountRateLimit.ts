/**
 * A LIMIT PER ACCOUNT, in memory (one API instance, as the invitation routes' throttle): at most `limit` calls in
 * `windowMs` for one user id. The club request's lookup by OIB uses it (PLAN §5.3: "the lookup is rate-limited per
 * account"), so nobody walks the register through us. The clock is passed in for the spec.
 */
export class AccountRateLimit {
    private readonly hits = new Map<number, number[]>();

    constructor(private readonly limit: number, private readonly windowMs: number) { }

    /** true = this call is allowed (and counted); false = over the limit (not counted). */
    public take(userID: number, now: number = Date.now()): boolean {
        const from = now - this.windowMs;
        const recent = (this.hits.get(userID) ?? []).filter((t) => t > from);
        if (recent.length >= this.limit) { this.hits.set(userID, recent); return false; }
        recent.push(now);
        this.hits.set(userID, recent);
        // Old accounts' entries go, so the map does not grow for ever.
        if (this.hits.size > 5000) for (const [id, ts] of this.hits) if (ts.every((t) => t <= from)) this.hits.delete(id);
        return true;
    }
}
