USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSendCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubSendCheck`(
    IN  _ClubID   INT UNSIGNED,
    IN  _Audience VARCHAR(10),      -- 'staff' | 'parents'
    OUT _Code     INT
)
MyProc:BEGIN
    -- "MAY THIS CLUB SEND?" -- the one place (PLAN §1.4, §3.1 steps 5-6 and 10, §4.0): every
    -- proc and job step that makes a mail, a push or an alert in a club's name calls it.
    --   staff    invitations to a club role (the board, and the coaches the secretary invites
    --            while building the structure): go out in SETUP and ACTIVE
    --   parents  everything a parent or a member gets -- claim invitations, slips, reminders,
    --            announcements, RSVP reminders: ONLY IN ACTIVE. In setup the board sees what
    --            would go out and nothing is sent.
    --   0 | 117001 no such club | 117003 closed | 117004 paused | 117009 the club is in setup
    --   (or only requested) and sends nothing to parents yet.
    -- An unknown audience is treated as 'parents' (the stricter one). Internal; selects nothing.
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    SET _Code = 0;
    SELECT `Status` INTO mystatus FROM `Clubs` WHERE `ClubID` = _ClubID LIMIT 1;
    IF mystatus IS NULL THEN
        SET _Code = 117001;
    ELSEIF mystatus = 'closed' THEN
        SET _Code = 117003;
    ELSEIF mystatus = 'paused' THEN
        SET _Code = 117004;
    ELSEIF mystatus = 'active' THEN
        SET _Code = 0;
    ELSEIF mystatus = 'setup' AND IFNULL(_Audience, '') = 'staff' THEN
        SET _Code = 0;
    ELSE
        SET _Code = 117009;
    END IF;
END $$

DELIMITER ;
