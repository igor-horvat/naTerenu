USE `naTerenu`;

-- One row per acceptance of a legal document (BUILD-STEPS 13.1, DB 22; ported from
-- busLine without its company 'dpa'). APPEND-ONLY: never updated, never deleted. A
-- user's current state is the newest row per DocType; the question an audit asks is
-- "WHAT did they agree to", and only a log answers it once a policy is re-published.
--
-- NO ACTION, not CASCADE: an erasure anonymises Users in place, and this table is the
-- evidence the account agreed to the terms it was used under. Kept on erase.
CREATE TABLE IF NOT EXISTS `UserConsents` (
    `ConsentID`  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserID`     INT UNSIGNED NOT NULL,
    -- 'privacy' = read the Privacy Policy (Art. 13 acknowledgement)
    -- 'terms'   = agreed to the Terms of Service (the contract)
    `DocType`    VARCHAR(20) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- The document's own last-updated date, e.g. '2026-08-21'. Stamped by the API
    -- from LEGAL_VERSIONS, NEVER sent by the client: a client cannot be allowed to
    -- claim acceptance of a document it did not show.
    `DocVersion` VARCHAR(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AcceptedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- 'signup' | 'app' (re-accepted after a change)
    `Source`     VARCHAR(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AppName`    VARCHAR(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- Which translation was on screen when they ticked it.
    `Locale`     VARCHAR(5)  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ConsentID`),
    -- Re-accepting the same version is a no-op (double tap, retry, second device).
    UNIQUE KEY `UK_UserConsents_UserDocVer` (`UserID`, `DocType`, `DocVersion`),
    KEY `IX_UserConsents_User` (`UserID`, `DocType`, `ConsentID`),
    CONSTRAINT `FK_UserConsents_Users` FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
