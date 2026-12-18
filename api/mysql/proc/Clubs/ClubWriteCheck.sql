USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubWriteCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubWriteCheck`(
    IN  _ClubID INT UNSIGNED,
    OUT _Code   INT
)
MyProc:BEGIN
    -- THE CLUB-STATUS GUARD (PLAN §1.4, §5.3; mojaRunda's venue-mode guard): MAY THIS CLUB'S
    -- DATA BE WRITTEN? The one place the rule lives. EVERY proc that writes club data calls
    -- this after its own authorisation check and answers _Code when it is not 0. Reads never
    -- call it. A user's own account (password, profile, settings, deletion) and a guardian's
    -- own persons never touch it. Our admin's procs (AdminClub*, AdminContract*) do not call
    -- it either: the status switch and the contract record are how a paused club gets going.
    --   0       requested / setup / active: data may change
    --   117001  no such club
    --   117003  closed: the club left, nothing changes any more (reads still work)
    --   117004  paused: read-only until our admin resumes it
    -- Sending to parents needs more than this: ClubSendCheck. Internal; selects nothing.
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    SET _Code = 0;
    SELECT `Status` INTO mystatus FROM `Clubs` WHERE `ClubID` = _ClubID LIMIT 1;
    IF mystatus IS NULL THEN
        SET _Code = 117001;
    ELSEIF mystatus = 'closed' THEN
        SET _Code = 117003;
    ELSEIF mystatus = 'paused' THEN
        SET _Code = 117004;
    END IF;
END $$

DELIMITER ;
