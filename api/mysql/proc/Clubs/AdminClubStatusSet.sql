USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubStatusSet`;
DELIMITER $$
CREATE PROCEDURE `AdminClubStatusSet`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _Status      VARCHAR(10)
)
MyProc:BEGIN
    -- OUR ADMIN switches a club's status (PLAN §1.4, §3.1; audited by the API, 'club.status'):
    --   requested -> (nothing here)   a requested club is APPROVED or REFUSED
    --                                 (AdminClubRequestApprove / AdminClubRequestRefuse): the
    --                                 approval needs the signed DPA and gives the asker the role
    --   setup     -> active           "go active": from now on parents get mail. ONLY WHEN THE
    --                                 CHECKLIST's ● LINES ARE GREEN (ClubChecklistState; 117025),
    --                                 as for the president's ClubGoActive; a paused club that
    --                                 resumes as active is asked the same
    --   setup / active -> paused      read-only (e.g. the DPA withdrawn)
    --   paused    -> setup / active   resumed
    --   any       -> closed           the club left. FINAL: a closed club never opens again
    --                                 (a returning club is a new request).
    -- Closing is ClubCloseApply (task 26): the pending invitations revoked, nothing more sent, "Klub" mode cleared; the club's
    -- closing export is queued for its president when none is made. The usual way is the president's request (ClubCloseAsk) that
    -- our admin confirms once the export is ready (AdminClubCloseConfirm); this switch is our admin's for a club that never asks.
    -- Codes: 115203 | 117001 no such club | 117008 that switch is not allowed | 117025 the
    --        checklist is not green | 117010.
    -- Sets: club { ClubID, Status, OldStatus }, staff (UserID: the people whose sockets hear it).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myold VARCHAR(10) DEFAULT NULL;
    DECLARE myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylines JSON DEFAULT NULL;
    DECLARE myblocking INT DEFAULT 0;
    DECLARE mypresident, myexport INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminClubStatusSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`Status` INTO myold FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    IF myold IS NULL THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET myok = CASE
        WHEN myold = 'closed' OR IFNULL(_Status, '') = myold THEN 0
        WHEN myold = 'requested' THEN 0
        WHEN _Status = 'closed' THEN 1
        WHEN myold = 'setup' AND _Status IN ('active', 'paused') THEN 1
        WHEN myold = 'active' AND _Status = 'paused' THEN 1
        WHEN myold = 'paused' AND _Status IN ('setup', 'active') THEN 1
        ELSE 0 END;
    IF myok = 0 THEN
        SELECT 117008 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Status = 'active' THEN
        CALL `ClubChecklistState`(_ClubID, mylines, myblocking);
        IF myblocking > 0 THEN
            SELECT 117025 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    IF _Status = 'closed' THEN
        -- task 26: THE ONE PLACE a club closes (ClubCloseApply: nothing more is sent, "Klub" mode cleared, parents lose the club);
        -- an open closing request is marked closed, and THE CLUB STILL GETS ITS EXPORT (PLAN §3.1): a closing export for its first
        -- president unless one is queued, running or ready.
        CALL `ClubCloseApply`(_ClubID);
        IF NOT EXISTS (SELECT 1 FROM `ClubExports` x WHERE x.`ClubID` = _ClubID AND x.`Kind` = 'closing' AND x.`Status` IN ('queued', 'running', 'ready')) THEN
            SET mypresident = IFNULL((SELECT r.`UserID` FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Role` = 'president' AND r.`Active` = 1
                                      ORDER BY r.`ClubRoleID` LIMIT 1), 0);
            IF mypresident > 0 THEN
                CALL `ClubExportQueue`(_ClubID, mypresident, 'closing', 0, myexport);
            END IF;
        END IF;
        UPDATE `ClubClosures` SET `Status` = 'closed', `ClosedByUserID` = _AdminUserID, `ClosedAt` = NOW()
            WHERE `ClubID` = _ClubID AND `Status` = 'asked';
    ELSE
        UPDATE `Clubs` SET `Status` = _Status, `StatusAt` = NOW() WHERE `ClubID` = _ClubID;
        IF _Status = 'active' THEN
            CALL `SubscriptionStart`(_ClubID, NULL);   -- the free days begin, once per club (task 84)
        END IF;
    END IF;
    COMMIT;
    SELECT 'club' AS _set, _ClubID AS `ClubID`, _Status AS `Status`, myold AS `OldStatus`;
    SELECT DISTINCT 'staff' AS _set, r.`UserID` FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Active` = 1;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
