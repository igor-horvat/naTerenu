# mysql/transform/

One file per database version step: `ver<N>_to_ver<N+1>.sql`. naTerenu started at
**version 1** (`../currentDBversion.txt`), which is what `../tables/` builds. The 54 transforms of the source
were not brought over (the platform was ported from weAndMe): none of their history applies to this database.

The rules for writing the next one, as the platform has always written them:

- **A header** naming the step and what it adds (`-- naTerenu DB v1 -> v2  <what>`), the tables it touches, any S3
  prefix, and how to run it (`bash bin/importInDBFromFile.sh -f mysql/transform/ver1_to_ver2.sql`, then
  `bash bin/saveProceduresInDB.sh`).
- **Idempotent**: safe to run twice. `CREATE TABLE IF NOT EXISTS`; every `ADD COLUMN` / index guarded through
  `information_schema`; seed rows with `INSERT ... WHERE NOT EXISTS` or `ON DUPLICATE KEY UPDATE`; an enum is
  widened with `MODIFY COLUMN`, **appending** values so every existing one keeps its position.
- **The version row is guarded**:
  `INSERT INTO VersionDB (Version) SELECT 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM VersionDB WHERE Version = 2);`
- **Folded back**: the same change goes into `../tables/` (seeds into the table file or
  `../defaultData/exportDefaultData.sql`) in the same commit, so a database built from `tables/` and one migrated
  by the transforms end up identical. A table or column that exists only in a transform is one a fresh database
  will not have (the platform lost a table that way once).
- **Bump both** `../currentDBversion.txt` and the `VersionDB` seed in `../defaultData/exportDefaultData.sql`: one row per
  version, `VALUES (1), (2), …, (N)` -- add the new number, so a fresh database holds the same rows as a migrated one
  (task 31, eventDrawMe's form; `../../../bin/tagVersion.sh` and `import.spec.ts` refuse another form).
- **One transform per task / phase.**
- A new table that holds a `UserID`, an e-mail, a phone or a name goes into `UserDataExportGet` and
  `AdminUserErase` in the same change (`bin/CheckEraseCoverage.sh`); a column with an S3 key goes into
  `S3ReferencedKeysGet` (`bin/CheckS3UrlColumns.sh`).
- `USE` lines are stripped by the import scripts: the schema comes from `.env` (`naTerenu_code` locally,
  `naTerenu_dev` / `naTerenu_prod` on the server).
