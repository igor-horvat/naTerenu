USE `naTerenu`;

-- Append-only audit trail of what staff did through the console (DB 23, BUILD-STEPS
-- 13.10; ported from busLine). Written by AdminService.runAudited around every admin
-- route that changes data or reads a person's data: who, what, on which target, the
-- outcome (1 applied / 0 refused or failed) and the request id that ties it to the log.
--
-- NO foreign keys on purpose: the record of what an account did must outlive the
-- account (ActorRole keeps "who was this at the time"), and the point of auditing an
-- erase is that the row stays after the target is gone. Nothing DELETEs from it.
CREATE TABLE IF NOT EXISTS `AdminActions` (
    `AdminActionID` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ActorUserID`   int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ActorRole`     tinyint(3) UNSIGNED NOT NULL DEFAULT '255',
    -- 'user.erase', 'user.export', 'contract.status', ...
    `Action`        varchar(60)  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- 'user' | 'deletion_request' | 'system' | 'club' | 'contract' | 'invite' | 'guardian' | ''
    `TargetType`    varchar(20)  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TargetID`      bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    -- One readable English sentence. Never a password, a token or a request body.
    `Summary`       varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Details`       json DEFAULT NULL,
    `RequestID`     char(36)     COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Result`        tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `DateLC`        timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`AdminActionID`),
    KEY `IX_AdminActions_Actor` (`ActorUserID`, `AdminActionID`),
    KEY `IX_AdminActions_Target` (`TargetType`, `TargetID`, `AdminActionID`),
    KEY `IX_AdminActions_Date` (`DateLC`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
