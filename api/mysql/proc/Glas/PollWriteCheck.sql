USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PollWriteCheck`;
DELIMITER $$
CREATE PROCEDURE `PollWriteCheck`(
    IN  _UserID     INT UNSIGNED,
    IN  _ClubID     INT UNSIGNED,
    IN  _Scope      VARCHAR(10),       -- club | sections | groups
    IN  _SectionIDs JSON,
    IN  _GroupIDs   JSON,
    IN  _ToBoard    TINYINT UNSIGNED,
    IN  _Send       TINYINT UNSIGNED,  -- 1 = it is about to be ASKED: the status checks too (0 = the picker / the preview)
    OUT _Code       INT,
    OUT _Role       VARCHAR(12)        -- what the asker asks as: president | secretary | coach | team_manager
)
MyProc:BEGIN
    -- WHO MAY ASK WHOM (PLAN §4.15 "Polls" step 1: "staff in their groups and conversations; the president and the secretary to
    -- the club"; §2.1; task 24). IT IS THE ANNOUNCEMENTS' RULE -- ClubAnnouncementWriteCheck, called here, so the two can never
    -- drift apart (its twin: announcementRules.ts mayWrite; pollRules.ts pollMayAsk maps it): the president and the secretary
    -- anyone; a coach / team manager scope 'groups', every group theirs, never the board; with _Send 1 also ClubWriteCheck and
    -- ClubSendCheck 'parents' (NOTHING IN SETUP: 117009). Only the codes are the polls' own:
    --   117851 -> 117961 (the treasurer alone asks nobody), 117852 -> 117962 (a coach: own groups only), 117853 -> 117963.
    -- Internal: INTO only, no transaction.
    CALL `ClubAnnouncementWriteCheck`(_UserID, _ClubID, _Scope, _SectionIDs, _GroupIDs, _ToBoard, _Send, _Code, _Role);
    SET _Code = CASE _Code WHEN 117851 THEN 117961 WHEN 117852 THEN 117962 WHEN 117853 THEN 117963 ELSE _Code END;
END $$

DELIMITER ;
