USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberConsentCheck`;
DELIMITER $$
CREATE PROCEDURE `MemberConsentCheck`(
    IN  _MemberID INT UNSIGNED,
    IN  _Purpose  VARCHAR(30),      -- photos_internal | public_web | social_media | live_stream | recording_archive | results_names (| notice | rules)
    OUT _Has      TINYINT UNSIGNED  -- 1 = yes, now
)
MyProc:BEGIN
    -- "HAS THIS MEMBER CONSENT X NOW?" -- THE ONE PLACE (PLAN §3.3 step 3; task 11). The current
    -- state of a purpose is ITS NEWEST ROW (MemberConsents is append-only: a revocation is a newer
    -- row with Given 0). No row = never asked = NO.
    -- TASK 18 CALLS THIS with 'photos_internal' before a photo of a minor goes into a group's chat
    -- or an announcement; Phases 4-6 with the other purposes. Nothing else reads the table to decide.
    -- Internal: INTO only, selects nothing to the client, so any proc can call it.
    SET _Has = 0;
    SELECT c.`Given` INTO _Has FROM `MemberConsents` c
        WHERE c.`MemberID` = _MemberID AND c.`Purpose` = _Purpose
        ORDER BY c.`ConsentID` DESC LIMIT 1;
    SET _Has = IFNULL(_Has, 0);
END $$

DELIMITER ;
