USE `naTerenu`;

-- One row per sign-in that can still authenticate (BUILD-STEPS 13.7, DB 21; ported
-- from busLine's UserSessions). Table stakes for an app people sign in to on more
-- than one device: you can see where you are signed in and sign one device out.
--
-- WHY IT COSTS NOTHING PER REQUEST. A revoked token only has to be refused until it
-- would have expired anyway (tokens.tokenExpiresIn 8 h for the console,
-- tokens.appTokenExpiresIn 30 days for the phone app and its web build: api/CLAUDE.md
-- "Sessions", task 38), so the
-- API does not ask "is this session live?" -- it holds the small list "revoked and not
-- yet expired" (SessionDenylistGet) in memory behind a 10-second TTL
-- (common/auth/sessionDenylist.service.ts). With nothing revoked an authenticated
-- request still runs no query. It fails OPEN: an unreadable list must not lock
-- everybody out (sessionDenylist.service.ts says why that is acceptable).
--
-- JTI IS THE JOIN TO THE TOKEN. Login mints a UUID into the payload and writes it
-- here; /refresh/token re-signs the same claims, jti included, so a refreshed token
-- is the same session and a revoke follows it. A token minted before DB 21 has no
-- jti: accepted until it expires, and refused at renewal (sign in once more).
--
-- NO LastSeenAt: it would be a write per request, the cost this design avoids.
-- UserDevices / UserLogins already say when a device last signed in.
--
-- RETENTION. UserSessionStart prunes rows expired more than 7 days ago, 500 at a
-- time. REVOKED, NEVER DELETED while live: deleting a live revoked row would take it
-- OFF the denylist.
CREATE TABLE IF NOT EXISTS `UserSessions` (
    `SessionID`       INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserID`          INT UNSIGNED NOT NULL,
    -- The client's own device id, as sent on POST /login and stored on UserDevices.
    -- Not a FK: the session is identified by what the token carries.
    `DeviceID`        CHAR(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The token's `jti` claim. UNIQUE: two live tokens cannot share an identity.
    `Jti`             CHAR(36) COLLATE utf8mb4_unicode_ci NOT NULL,
    `IssuedAt`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- The token's own expiry, COPIED at issue (and moved by a refresh), so the
    -- denylist and the prune never decode anything.
    `ExpiresAt`       DATETIME     NOT NULL,
    -- NULL = live. Non-NULL = refused by AuthGuard until ExpiresAt.
    `RevokedAt`       DATETIME     NULL DEFAULT NULL,
    -- Who signed it out: the account itself (logout, "sign out that phone", a
    -- password change) or staff. No FK.
    `RevokedByUserID` INT UNSIGNED NULL DEFAULT NULL,
    -- 'naterenu' | 'srv' | 'web' (the normalised AppName; the token's `app` claim is the
-- same value and picks its lifetime), so a console session and a phone are told apart.
    `AppName`         VARCHAR(10) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `AppVersion`      VARCHAR(20) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `DateLC`          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SessionID`),
    UNIQUE KEY `UK_UserSessions_Jti` (`Jti`),
    KEY `IX_UserSessions_User` (`UserID`, `IssuedAt`),
    -- The denylist read, the only query near the hot path: revoked, not yet expired.
    KEY `IX_UserSessions_Denylist` (`RevokedAt`, `ExpiresAt`),
    KEY `IX_UserSessions_Expiry` (`ExpiresAt`),
    CONSTRAINT `FK_UserSessions_User`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
