USE `naTerenu`;
DROP procedure IF EXISTS `UserTokenClaimsGet`;
DELIMITER $$
CREATE PROCEDURE `UserTokenClaimsGet`( IN _UserID INT UNSIGNED, IN _Jti VARCHAR(36) )
MyProc:BEGIN
    -- The authorisation claims of one account AS THEY ARE NOW, for
    -- GET /refresh/token (2026-10-06).
    --
    -- A token carries role, perm and passUuid, and until now /refresh/token
    -- re-signed whatever the presented token said. The app renews its token while
    -- it is in use, so a session had no end, and neither did the claims frozen into
    -- it at sign-in: somebody whose Role was taken away kept it, and a password
    -- change (which rotates PassUuid) signed nobody else out. The refresh re-reads
    -- them here, so a change takes effect at the next renewal instead of never: within
    -- 8 hours on the console; on the phone and its web build (30-day tokens, renewed at
    -- every open) at its next open. (Users.Role is the platform's role -- our admin --,
    -- and our admin's procs check Users.Role themselves; A CLUB ROLE IS NEVER IN THE
    -- TOKEN: every proc reads it through ClubAccessGet, so a role the board takes away
    -- ends at once whatever the token's age.)
    --
    -- Activity is returned, not filtered: the API refuses to renew for an account
    -- that is not active (sign-in refuses it with 100202), and an account that does
    -- not exist returns an empty set, which the API reads the same way.
    --
    -- SessionLive (task 38, eventDrawMe's 23): 1 when the presented token's session
    -- (_Jti) is this account's, not revoked and not expired. A password change revokes
    -- every OTHER session in its own transaction (UserUpdatePassword's _KeepJti; a reset
    -- revokes all), so a live session whose token still carries the old PassUuid is the
    -- one that made the change -- it stays, and renews with the new PassUuid. Without it
    -- the phone that changed its password was signed out at its next renewal.
    --
    -- Read-only, no exit code other than 0: there is nothing here to refuse.
    SELECT u.`UserID`, u.`Activity`, u.`Role`, u.`Perm`, u.`PassUuid`,
           EXISTS (SELECT 1 FROM `UserSessions` s
                    WHERE s.`Jti` = _Jti AND s.`UserID` = u.`UserID`
                      AND s.`RevokedAt` IS NULL AND s.`ExpiresAt` > NOW()) AS `SessionLive`
        FROM Users u
        WHERE u.`UserID` = _UserID
        LIMIT 1;

    SELECT 0 AS exit_code;
END $$
DELIMITER ;
