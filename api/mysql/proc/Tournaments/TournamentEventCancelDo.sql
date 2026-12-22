USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentEventCancelDo`;
DELIMITER $$
CREATE PROCEDURE `TournamentEventCancelDo`(
    IN _EventID  INT UNSIGNED,
    IN _ByUserID INT UNSIGNED,
    IN _ByName   VARCHAR(101)
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21 step 1): AN EVENT IS CANCELLED, inside the caller's transaction (TournamentEventStatusSet, TournamentSave
    -- 'cancelled'): the event 'cancelled', every entry fee taken back (CourtChargeDrop: what was paid is the member's credit), the courts its
    -- matches held freed (their blocks removed). The entries, the draw and its matches stay as they were (the record). Selects nothing.
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE mycharge, mypartnercharge INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    UPDATE `TournamentEvents` SET `Status` = 'cancelled', `UpdatedByUserID` = _ByUserID
        WHERE `TournamentEventID` = _EventID AND `Status` <> 'finished';
    SET myid = IFNULL((SELECT MIN(e.`EntryID`) FROM `TournamentEntries` e
                       WHERE e.`TournamentEventID` = _EventID AND (e.`ChargeID` IS NOT NULL OR e.`PartnerChargeID` IS NOT NULL)), 0);
    WHILE myid > 0 DO
        SELECT IFNULL(e.`ChargeID`, 0), IFNULL(e.`PartnerChargeID`, 0) INTO mycharge, mypartnercharge FROM `TournamentEntries` e WHERE e.`EntryID` = myid;
        IF mycharge > 0 THEN
            CALL `CourtChargeDrop`(mycharge, 'Disciplina turnira je otkazana.', _ByUserID, _ByName);
        END IF;
        IF mypartnercharge > 0 THEN
            CALL `CourtChargeDrop`(mypartnercharge, 'Disciplina turnira je otkazana.', _ByUserID, _ByName);
        END IF;
        SET myid = IFNULL((SELECT MIN(e.`EntryID`) FROM `TournamentEntries` e
                           WHERE e.`TournamentEventID` = _EventID AND e.`EntryID` > myid
                             AND (e.`ChargeID` IS NOT NULL OR e.`PartnerChargeID` IS NOT NULL)), 0);
    END WHILE;
    UPDATE `CourtBlocks` b INNER JOIN `TournamentMatches` m ON m.`MatchID` = b.`TournamentMatchID`
        SET b.`RemovedAt` = UTC_TIMESTAMP(), b.`RemovedByUserID` = _ByUserID
        WHERE m.`TournamentEventID` = _EventID AND b.`RemovedAt` IS NULL;
END $$

DELIMITER ;
