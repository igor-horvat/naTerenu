USE `naTerenu`;
DROP PROCEDURE IF EXISTS `S3ReferencedKeysGet`;
DELIMITER $$
CREATE PROCEDURE `S3ReferencedKeysGet`()
MyProc:BEGIN
    -- EVERY S3 object the database still points at, for the orphan sweep
    -- (s3Sweep.service.ts): whatever is in the bucket and NOT in this list, past
    -- the grace period, is deleted. So this list is the whole safety of the sweep --
    -- a column left out of it is a column whose files get deleted while in use.
    --
    -- bin/CheckS3UrlColumns.sh fails the build when a table under mysql/tables/ has
    -- a URL / photo / S3 key column that is not named here. Add the column here in
    -- the same commit that adds it to a table.
    --
    -- RefKind 'url' holds a public URL (the sweep takes the KEY out of it -- buckets
    -- get renamed, keys do not); 'key' holds the key itself. Soft-deleted rows are
    -- INCLUDED: a row that can be restored brings its file back with it. A data: URI
    -- (the avatar fallback when S3 was down) is not an object and is left out.
    -- Avatars, persons' photos, club logos, the contracts' PDFs and the uploaded members
    -- files (task 09) live in S3 today.
    --
    -- No actor and no 115202: the nightly sweep calls it with no user, and it returns
    -- keys, never a person. The endpoint in front of it is @Roles('admin').
    DECLARE mycode INT DEFAULT 0;

    SELECT `Ref`, `RefKind`, `Source` FROM (
        SELECT u.`ProfilePicture` AS `Ref`, 'url' AS `RefKind`, 'Users.ProfilePicture' AS `Source`
            FROM `Users` u
            WHERE u.`ProfilePicture` IS NOT NULL AND u.`ProfilePicture` LIKE 'http%'
        UNION ALL
        -- Since 2026-10-12 an avatar is a private KEY (avatars/<uuid>.<ext>), not a URL.
        SELECT u.`ProfilePicture`, 'key', 'Users.ProfilePicture'
            FROM `Users` u
            WHERE u.`ProfilePicture` LIKE 'avatars/%'
        UNION ALL
        -- A person's photo: persons/<uuid>.<ext> (120_Persons.sql).
        SELECT p.`PhotoS3Key`, 'key', 'Persons.PhotoS3Key'
            FROM `Persons` p WHERE p.`PhotoS3Key` IS NOT NULL AND p.`PhotoS3Key` <> ''
        UNION ALL
        -- A club's logo: clubs/<ClubID>/logo-<uuid>.<ext> (PLAN §6).
        SELECT c.`LogoS3Key`, 'key', 'Clubs.LogoS3Key'
            FROM `Clubs` c WHERE c.`LogoS3Key` IS NOT NULL AND c.`LogoS3Key` <> ''
        UNION ALL
        -- A contract's signed PDF: contracts/<ContractID>/<uuid>.pdf (our admin).
        SELECT k.`FileS3Key`, 'key', 'ClubContracts.FileS3Key'
            FROM `ClubContracts` k WHERE k.`FileS3Key` IS NOT NULL AND k.`FileS3Key` <> ''
        UNION ALL
        -- An uploaded members file, kept until ImportFilesPrune clears the key: imports/<ClubID>/<uuid>.<xlsx|csv> (task 09).
        SELECT ib.`FileS3Key`, 'key', 'ImportBatches.FileS3Key'
            FROM `ImportBatches` ib WHERE ib.`FileS3Key` IS NOT NULL AND ib.`FileS3Key` <> ''
        UNION ALL
        -- A club's rules as a PDF on its sign-up form: clubs/<ClubID>/rules-<uuid>.pdf (task 11).
        SELECT sf.`RulesFileS3Key`, 'key', 'SignupForms.RulesFileS3Key'
            FROM `SignupForms` sf WHERE sf.`RulesFileS3Key` IS NOT NULL AND sf.`RulesFileS3Key` <> ''
        UNION ALL
        -- An imported bank statement, kept as the bank's proof: statements/<ClubID>/<uuid>.<xml|csv|xlsx> (task 14;
        -- its prefix is in s3Sweep.ts KEPT_PREFIXES too: never swept).
        SELECT bs.`FileS3Key`, 'key', 'BankStatements.FileS3Key'
            FROM `BankStatements` bs WHERE bs.`FileS3Key` IS NOT NULL AND bs.`FileS3Key` <> ''
        UNION ALL
        -- A chat picture, chat/<ClubID>/<uuid>.<ext> (task 18) -- also a deleted message's, while its rows stay for the
        -- 90-day copy or a report (ChatKeptPurge removes them after).
        SELECT mp.`S3Key`, 'key', 'MessagePhotos.S3Key'
            FROM `MessagePhotos` mp WHERE mp.`S3Key` IS NOT NULL AND mp.`S3Key` <> ''
        UNION ALL
        -- An announcement's attachment, announcements/<ClubID>/<uuid>.<ext> (task 19): kept as long as the announcement (never deleted).
        SELECT af.`S3Key`, 'key', 'ClubAnnouncementFiles.S3Key'
            FROM `ClubAnnouncementFiles` af WHERE af.`S3Key` IS NOT NULL AND af.`S3Key` <> ''
        UNION ALL
        -- A treasury entry's attachment -- the bill's photo or PDF --, treasury/<ClubID>/<uuid>.<ext> (task 22): kept while its row is
        -- (a row goes only while its month is open); an upload whose entry was refused is an orphan and swept.
        SELECT tf.`S3Key`, 'key', 'TreasuryFiles.S3Key'
            FROM `TreasuryFiles` tf WHERE tf.`S3Key` IS NOT NULL AND tf.`S3Key` <> ''
        UNION ALL
        -- A decision's scan (the signed minutes), decisions/<ClubID>/<uuid>.<ext> (task 24): kept for ever (the register is never
        -- edited, a file never removed); an upload whose entry was refused is an orphan and swept.
        SELECT df.`S3Key`, 'key', 'DecisionFiles.S3Key'
            FROM `DecisionFiles` df WHERE df.`S3Key` IS NOT NULL AND df.`S3Key` <> ''
        UNION ALL
        -- A club's export (the ZIP), club-exports/<ClubID>/<uuid>.zip (task 26): kept while its row says ready (ClubExportSweep clears
        -- the key when it expires and the API deletes the file); a ZIP whose row was never finished (the worker stopped) is swept.
        SELECT x.`FileS3Key`, 'key', 'ClubExports.FileS3Key'
            FROM `ClubExports` x WHERE x.`FileS3Key` IS NOT NULL AND x.`FileS3Key` <> ''
        UNION ALL
        -- A vote's attachment, votes/<ClubID>/<uuid>.<ext> (task 81): kept for ever (its SHA-256 is in the vote's chain, the file
        -- never removed); an upload whose VoteFileAdd was refused is an orphan and swept.
        SELECT vf.`S3Key`, 'key', 'VoteFiles.S3Key'
            FROM `VoteFiles` vf WHERE vf.`S3Key` IS NOT NULL AND vf.`S3Key` <> ''
        UNION ALL
        -- A session's signed proxy and the signed minutes' scan, assemblies/<ClubID>/<uuid>.<ext> (task 82): kept for ever (each
        -- SHA-256 is in the session's chain); an upload whose AssemblyProxyAdd / AssemblyMinutesScan was refused, or a scan the next
        -- one replaced before the lock, is an orphan and swept.
        SELECT ap.`S3Key`, 'key', 'AssemblyProxies.S3Key'
            FROM `AssemblyProxies` ap WHERE ap.`S3Key` IS NOT NULL AND ap.`S3Key` <> ''
        UNION ALL
        SELECT am.`ScanS3Key`, 'key', 'AssemblyMinutes.ScanS3Key'
            FROM `AssemblyMinutes` am WHERE am.`ScanS3Key` IS NOT NULL AND am.`ScanS3Key` <> ''
        UNION ALL
        -- A volunteer's signed contract, volunteer-contracts/<ClubID>/<uuid>.<ext> (task 83): kept with the sign-up (the club's record);
        -- an upload whose ClubVolunteerContractSave was refused, or a scan a newer one replaced, is an orphan and swept.
        SELECT vs.`ContractS3Key`, 'key', 'VolunteerSignups.ContractS3Key'
            FROM `VolunteerSignups` vs WHERE vs.`ContractS3Key` IS NOT NULL AND vs.`ContractS3Key` <> ''
    ) AS refs;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
