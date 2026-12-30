USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteRollChangeApply`;
DELIMITER $$
CREATE PROCEDURE `VoteRollChangeApply`(
    IN  _VoteID      INT UNSIGNED,
    IN  _MemberID    INT UNSIGNED,
    IN  _Eligible    TINYINT UNSIGNED,   -- what the roll says after: 1 = has the right to vote, 0 = has not
    IN  _Note        VARCHAR(300),       -- THE BOARD'S REASON (required): the member and the board read it
    IN  _ObjectionID INT UNSIGNED,       -- the objection this answers, or NULL
    IN  _ByUserID    INT UNSIGNED,
    IN  _ByName      VARCHAR(101),
    IN  _ByRole      VARCHAR(12),
    OUT _Code        INT                 -- 0 | 118234 not a member of the vote's club on the roll's day | 118235 the roll already says so
)
MyProc:BEGIN
    -- ONE CHANGE OF A FROZEN ROLL, AND ITS LOG ROW (task 80; PLAN §4.25 step 4 "the board can correct it with a reason, in the log") --
    -- THE ONE WRITER of VoteRoll after the call and THE ONLY WRITER of VoteRollChanges (append-only: an INSERT, never an UPDATE or a
    -- DELETE; votes.spec.ts reads every proc). Called by VoteRollCorrect and VoteObjectionDecide INSIDE THEIR TRANSACTION, after
    -- their checks (who, the vote still open). A member on the roll: Eligible flips (Reason '' with the right, 'corrected' without);
    -- the frozen values stay beside it. A member NOT on the roll is added (AddedLater 1) only when they were a member of the vote's
    -- club on the roll's day -- joined by then (or no joining date), not left by then: A NEW MEMBER NEVER JOINS A FROZEN ROLL (118234).
    -- Internal: no transaction, selects nothing.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE mynow TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myreason VARCHAR(20) DEFAULT '';
    DECLARE mychange, myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0;
    SELECT v.`ClubID`, v.`RollDate` INTO myclub, myday FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    SELECT r.`Eligible`, r.`Reason` INTO mynow, myreason FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _MemberID LIMIT 1;
    IF mynow IS NULL THEN
        IF NOT EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID AND m.`ClubID` = myclub
                           AND (m.`JoinedDate` IS NULL OR m.`JoinedDate` <= myday) AND (m.`LeftDate` IS NULL OR m.`LeftDate` > myday)) THEN
            SET _Code = 118234; LEAVE MyProc;
        END IF;
        INSERT INTO `VoteRoll` (`VoteID`, `MemberID`, `MemberNo`, `Name`, `Surname`, `Category`, `Age`, `Eligible`, `Reason`, `Casts`,
                                `FrozenEligible`, `FrozenReason`, `AddedLater`, `CorrectedAt`)
            SELECT _VoteID, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`Category`,
                   IF(m.`BirthDate` IS NULL, NULL, GREATEST(0, LEAST(120, TIMESTAMPDIFF(YEAR, m.`BirthDate`, myday)))),
                   IF(IFNULL(_Eligible, 0) = 1, 1, 0), IF(IFNULL(_Eligible, 0) = 1, '', 'corrected'), 'self', 0, '', 1, UTC_TIMESTAMP()
            FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
    ELSE
        IF mynow = IF(IFNULL(_Eligible, 0) = 1, 1, 0) THEN
            SET _Code = 118235; LEAVE MyProc;
        END IF;
        UPDATE `VoteRoll` r
            SET r.`Eligible` = IF(IFNULL(_Eligible, 0) = 1, 1, 0), r.`Reason` = IF(IFNULL(_Eligible, 0) = 1, '', 'corrected'),
                r.`CorrectedAt` = UTC_TIMESTAMP()
            WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _MemberID;
    END IF;
    INSERT INTO `VoteRollChanges` (`VoteID`, `MemberID`, `FromEligible`, `FromReason`, `ToEligible`, `ToReason`, `Note`, `ObjectionID`,
                                   `ByUserID`, `ByName`, `ByRole`, `At`)
        VALUES (_VoteID, _MemberID, mynow, IFNULL(myreason, ''), IF(IFNULL(_Eligible, 0) = 1, 1, 0),
                IF(IFNULL(_Eligible, 0) = 1, '', 'corrected'), LEFT(TRIM(IFNULL(_Note, '')), 300), _ObjectionID,
                _ByUserID, IFNULL(_ByName, ''), IFNULL(_ByRole, ''), UTC_TIMESTAMP());
    -- task 81: a vote with a chain (called under v31) gets the change as its `roll_changed` event (the caller holds the vote's row)
    IF EXISTS (SELECT 1 FROM `VoteChain` c WHERE c.`VoteID` = _VoteID) THEN
        SET mychange = LAST_INSERT_ID();
        CALL `VoteChainAdd`(_VoteID, 'roll_changed',
                            CAST(JSON_OBJECT('ChangeID', mychange, 'MemberID', _MemberID, 'Eligible', IF(IFNULL(_Eligible, 0) = 1, 1, 0),
                                             'Reason', IF(IFNULL(_Eligible, 0) = 1, '', 'corrected'), 'AddedLater', IF(mynow IS NULL, 1, 0))
                                 AS CHAR CHARACTER SET utf8mb4), myseq, myhash);
    END IF;
END $$

DELIMITER ;
