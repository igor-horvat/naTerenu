/** GET /health's answer. Nothing about users, clubs, sessions or secrets. */
export class HealthEntity {
    /** The process answers. Always true: a dead API does not answer at all. */
    ok!: boolean;
    /** Config profile: code, dev or prod. */
    config!: string;
    /** API version (package.json = APPVERSION.txt). */
    version!: string;
    /** The database answers and has the tables and procs (CALL VersionDBGet() within 3 s). */
    db!: boolean;
    /** Schema version in VersionDB (mysql/currentDBversion.txt); null when db is false. */
    schema!: number | null;
    /** Server time, ISO (UTC). */
    time!: string;
}
