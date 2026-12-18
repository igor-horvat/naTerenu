USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AttendanceMarkApply`;
DELIMITER $$
CREATE PROCEDURE `AttendanceMarkApply`(
    IN  _ClubID       INT UNSIGNED,
    IN  _EventID      INT UNSIGNED,
    IN  _OccurDate    DATE,
    IN  _Kind         VARCHAR(10),      -- member | coach
    IN  _MemberID     INT UNSIGNED,     -- Kind member
    IN  _GroupID      INT UNSIGNED,     -- Kind member: the group that put them on the list (a guest's own)
    IN  _Guest        TINYINT UNSIGNED, -- Kind member: from another group (only when the row is new)
    IN  _CoachUserID  INT UNSIGNED,     -- Kind coach
    IN  _CoachName    VARCHAR(101),
    IN  _Status       VARCHAR(10),      -- present | absent | excused | late (a coach: present | absent)
    IN  _Reason       VARCHAR(300),
    IN  _FromRsvp     TINYINT UNSIGNED, -- the excused came from "Ne dolazim"
    IN  _TappedAt     DATETIME(3),      -- the tap's instant, UTC (already clamped to the server's now by the caller)
    IN  _ByUserID     INT UNSIGNED,
    IN  _ByName       VARCHAR(101),
    IN  _AfterDays    SMALLINT,         -- the occurrence's day -> today (Zagreb's), for the change log
    OUT _Result       VARCHAR(10)       -- new | changed | same | stale
)
MyProc:BEGIN
    -- ONE MARK ON THE SHEET (PLAN §4.8 steps 1-3; task 17) -- THE ONE PLACE an Attendance row is written and a change is
    -- logged (attendanceRules.ts markOutcome is its twin; attendance.db.spec.ts runs both):
    --   no row yet                          -> INSERT                                    'new'
    --   the mark was tapped BEFORE the row's MarkedAt (a phone that was offline sends an older tap after a newer one
    --   from another phone was saved)        -> nothing                                   'stale'
    --   the same status and reason          -> nothing (A RESEND CHANGES NOTHING; a newer   'same'
    --                                          tap that agrees only moves MarkedAt on)
    --   else                                -> an AttendanceChanges row (old -> new, who, the tap, the server's time)
    --                                          and the row updated                         'changed'
    -- NO TRANSACTION AND NO CHECKS HERE: AttendanceSave holds the occurrence's lock, has asked AttendanceAccessCheck and
    -- validated the mark (who may be on this sheet), and commits. A row is never deleted; Guest and GroupID are the first
    -- save's. Internal: OUT only.
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE myold VARCHAR(10) DEFAULT '';
    DECLARE myoldreason VARCHAR(300) DEFAULT '';
    DECLARE mymarked DATETIME(3) DEFAULT NULL;
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Result = '';
    IF _Kind = 'coach' THEN
        SELECT a.`AttendanceID`, a.`Status`, a.`Reason`, a.`MarkedAt` INTO myid, myold, myoldreason, mymarked
            FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`CoachUserID` = _CoachUserID LIMIT 1 FOR UPDATE;
    ELSE
        SELECT a.`AttendanceID`, a.`Status`, a.`Reason`, a.`MarkedAt` INTO myid, myold, myoldreason, mymarked
            FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`MemberID` = _MemberID LIMIT 1 FOR UPDATE;
    END IF;
    IF IFNULL(myid, 0) = 0 THEN
        INSERT INTO `Attendance` (`ClubID`, `EventID`, `OccurDate`, `Kind`, `MemberID`, `GroupID`, `Guest`, `CoachUserID`, `CoachName`, `Status`,
                `Reason`, `FromRsvp`, `MarkedAt`, `ByUserID`, `ByName`, `CreatedAt`)
            VALUES (_ClubID, _EventID, _OccurDate, IF(_Kind = 'coach', 'coach', 'member'), IF(_Kind = 'coach', NULL, _MemberID),
                IF(_Kind = 'coach', NULL, NULLIF(_GroupID, 0)), IF(_Kind = 'coach', 0, IFNULL(_Guest, 0)), IF(_Kind = 'coach', _CoachUserID, NULL),
                IF(_Kind = 'coach', LEFT(IFNULL(_CoachName, ''), 101), ''), _Status, myreason, IFNULL(_FromRsvp, 0), _TappedAt,
                NULLIF(_ByUserID, 0), LEFT(IFNULL(_ByName, ''), 101), NOW());
        SET _Result = 'new';
    ELSEIF _TappedAt < mymarked THEN
        SET _Result = 'stale';
    ELSEIF myold = _Status AND myoldreason = myreason THEN
        -- nothing changes and nothing is logged; a NEWER tap that agrees moves MarkedAt on, so an older tap still on its
        -- way from an offline phone stays older than what the coach last meant (and the same tap again moves nothing)
        UPDATE `Attendance` SET `MarkedAt` = _TappedAt WHERE `AttendanceID` = myid AND `MarkedAt` < _TappedAt;
        SET _Result = 'same';
    ELSE
        INSERT INTO `AttendanceChanges` (`AttendanceID`, `ClubID`, `OldStatus`, `NewStatus`, `OldReason`, `NewReason`, `TappedAt`, `AfterDays`, `ByUserID`, `ByName`, `ChangedAt`)
            VALUES (myid, _ClubID, myold, _Status, myoldreason, myreason, _TappedAt, IFNULL(_AfterDays, 0), NULLIF(_ByUserID, 0), LEFT(IFNULL(_ByName, ''), 101), NOW());
        UPDATE `Attendance`
            SET `Status` = _Status, `Reason` = myreason, `FromRsvp` = IFNULL(_FromRsvp, 0),
                `MarkedAt` = _TappedAt, `ByUserID` = NULLIF(_ByUserID, 0), `ByName` = LEFT(IFNULL(_ByName, ''), 101), `UpdatedAt` = NOW()
            WHERE `AttendanceID` = myid;
        SET _Result = 'changed';
    END IF;
END $$

DELIMITER ;
