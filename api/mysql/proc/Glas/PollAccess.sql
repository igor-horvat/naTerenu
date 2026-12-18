USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PollAccess`;
DELIMITER $$
CREATE PROCEDURE `PollAccess`(
    IN  _UserID      INT UNSIGNED,
    IN  _PollID      INT UNSIGNED,
    OUT _ClubID      INT UNSIGNED,      -- 0 = no such poll
    OUT _IsRecipient TINYINT UNSIGNED,  -- it was asked of the caller (a PollRecipients row)
    OUT _IsManager   TINYINT UNSIGNED,  -- its author who still asks in the club (president / secretary / coach / team manager),
                                        -- or the club's president or secretary
    OUT _IsClosed    TINYINT UNSIGNED   -- closed by hand, or its closing time has passed
)
MyProc:BEGIN
    -- WHO SEES A POLL (task 24; pollRules.ts pollAccess is the twin): a RECIPIENT reads it, answers it once and sees the counts when
    -- the poll says so (after answering / after closing); a MANAGER -- the author while still holding a role that asks, the
    -- president, the secretary -- sees the counts all along and, FOR A NAMED POLL ONLY, who chose what; closes it; exports it.
    -- Anybody else: the callers answer 117966 (a 403): nobody learns a poll exists. Internal: INTO only, no transaction.
    DECLARE myauthor INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ClubID = 0, _IsRecipient = 0, _IsManager = 0, _IsClosed = 0;
    SELECT p.`ClubID`, IFNULL(p.`AuthorUserID`, 0), IF(p.`ClosedAt` IS NOT NULL OR p.`ClosesAt` <= UTC_TIMESTAMP(), 1, 0)
        INTO _ClubID, myauthor, _IsClosed
        FROM `Polls` p WHERE p.`PollID` = _PollID LIMIT 1;
    SET _ClubID = IFNULL(_ClubID, 0);
    IF _ClubID = 0 OR IFNULL(_UserID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SET _IsRecipient = IF(EXISTS (SELECT 1 FROM `PollRecipients` r WHERE r.`PollID` = _PollID AND r.`UserID` = _UserID), 1, 0);
    -- task 26: a CLOSED club is lost to its members and parents (PLAN §3.1): being asked no longer opens its poll
    IF EXISTS (SELECT 1 FROM `Clubs` cl WHERE cl.`ClubID` = _ClubID AND cl.`Status` = 'closed') THEN
        SET _IsRecipient = 0;
    END IF;
    SET _IsManager = IF(EXISTS (SELECT 1 FROM `ClubRoles` cr WHERE cr.`ClubID` = _ClubID AND cr.`UserID` = _UserID AND cr.`Active` = 1
                                  AND (cr.`Role` IN ('president', 'secretary')
                                       OR (myauthor = _UserID AND cr.`Role` IN ('coach', 'team_manager')))), 1, 0);
END $$

DELIMITER ;
