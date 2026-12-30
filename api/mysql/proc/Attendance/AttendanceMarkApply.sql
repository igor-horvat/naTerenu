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
    IN  _Via          VARCHAR(10),      -- tap | all | scan (task 78: how the mark was made)
    IN  _ScanMark     VARCHAR(10),      -- '' | offline (a scanned card shown with no connection)
    OUT _Result       VARCHAR(10)       -- new | changed | same | stale
)
MyProc:BEGIN
    -- ONE MARK ON THE SHEET (PLAN §4.8 steps 1-3; task 17) -- THE ONE PLACE an Attendance row is written and a change is
    -- logged (attendanceRules.ts markOutcome is its twin; attendance.db.spec.ts runs both):
    --   no row yet                          -> INSERT                                    'new'
    --   the mark was tapped BEFORE the row's MarkedAt (a phone that was offline sends an older tap after a newer one
    --   from another phone was saved)        -> THE LATER TAP WINS: the row stays          'stale'
    --                                          (task 78) and, when it SAID SOMETHING ELSE, an AttendanceChanges row
    --                                          Outcome 'lost' names both (who tapped it and when; who holds the row and
    --                                          since when) -- ONCE: a mark the log already knows writes nothing
    --   the same status and reason          -> nothing (A RESEND CHANGES NOTHING; a newer   'same'
    --                                          tap that agrees only moves MarkedAt on)
    --   else                                -> an AttendanceChanges row (old -> new, who, the tap, the server's time,
    --                                          the replaced mark's who and when) and the row   'changed'
    --                                          updated
    -- NO TRANSACTION AND NO CHECKS HERE: AttendanceSave holds the occurrence's lock, has asked AttendanceAccessCheck and
    -- validated the mark (who may be on this sheet), and commits. A row is never deleted; Guest and GroupID are the first
    -- save's; Via / ScanMark the last status-setting mark's. Internal: OUT only.
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE myold VARCHAR(10) DEFAULT '';
    DECLARE myoldreason VARCHAR(300) DEFAULT '';
    DECLARE mymarked DATETIME(3) DEFAULT NULL;
    DECLARE myoldby VARCHAR(101) DEFAULT '';
    DECLARE myoldbyid INT UNSIGNED DEFAULT NULL;
    DECLARE myvia VARCHAR(10) DEFAULT IF(IFNULL(_Via, '') IN ('tap', 'all', 'scan'), _Via, 'tap');
    DECLARE myscan VARCHAR(10) DEFAULT IF(IFNULL(_ScanMark, '') = 'offline' AND IFNULL(_Via, '') = 'scan', 'offline', '');
    DECLARE myreason VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 300);
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Result = '';
    IF _Kind = 'coach' THEN
        SELECT a.`AttendanceID`, a.`Status`, a.`Reason`, a.`MarkedAt`, a.`ByName`, a.`ByUserID` INTO myid, myold, myoldreason, mymarked, myoldby, myoldbyid
            FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`CoachUserID` = _CoachUserID LIMIT 1 FOR UPDATE;
    ELSE
        SELECT a.`AttendanceID`, a.`Status`, a.`Reason`, a.`MarkedAt`, a.`ByName`, a.`ByUserID` INTO myid, myold, myoldreason, mymarked, myoldby, myoldbyid
            FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`MemberID` = _MemberID LIMIT 1 FOR UPDATE;
    END IF;
    IF IFNULL(myid, 0) = 0 THEN
        INSERT INTO `Attendance` (`ClubID`, `EventID`, `OccurDate`, `Kind`, `MemberID`, `GroupID`, `Guest`, `CoachUserID`, `CoachName`, `Status`,
                `Reason`, `FromRsvp`, `Via`, `ScanMark`, `MarkedAt`, `ByUserID`, `ByName`, `CreatedAt`)
            VALUES (_ClubID, _EventID, _OccurDate, IF(_Kind = 'coach', 'coach', 'member'), IF(_Kind = 'coach', NULL, _MemberID),
                IF(_Kind = 'coach', NULL, NULLIF(_GroupID, 0)), IF(_Kind = 'coach', 0, IFNULL(_Guest, 0)), IF(_Kind = 'coach', _CoachUserID, NULL),
                IF(_Kind = 'coach', LEFT(IFNULL(_CoachName, ''), 101), ''), _Status, myreason, IFNULL(_FromRsvp, 0), myvia, myscan, _TappedAt,
                NULLIF(_ByUserID, 0), LEFT(IFNULL(_ByName, ''), 101), NOW());
        SET _Result = 'new';
    ELSEIF _TappedAt < mymarked THEN
        -- the later tap wins; an earlier one that said something else is logged as lost, ONCE: not when the log already
        -- knows this mark -- logged before (lost, or applied as a change: its TappedAt and new values) or the row's state
        -- when a change replaced it (applied as new or same: PrevMarkedAt and the old values) -- so a resend adds nothing
        IF NOT (myold = _Status AND myoldreason = myreason) AND NOT EXISTS (
            SELECT 1 FROM `AttendanceChanges` x WHERE x.`AttendanceID` = myid
              AND ((x.`TappedAt` = _TappedAt AND x.`NewStatus` = _Status AND x.`NewReason` = myreason)
                OR (x.`PrevMarkedAt` = _TappedAt AND x.`OldStatus` = _Status AND x.`OldReason` = myreason))) THEN
            INSERT INTO `AttendanceChanges` (`AttendanceID`, `ClubID`, `OldStatus`, `NewStatus`, `OldReason`, `NewReason`, `Outcome`, `Via`, `PrevByUserID`,
                    `PrevByName`, `PrevMarkedAt`, `TappedAt`, `AfterDays`, `ByUserID`, `ByName`, `ChangedAt`)
                VALUES (myid, _ClubID, myold, _Status, myoldreason, myreason, 'lost', myvia, myoldbyid, LEFT(IFNULL(myoldby, ''), 101),
                    mymarked, _TappedAt, IFNULL(_AfterDays, 0), NULLIF(_ByUserID, 0), LEFT(IFNULL(_ByName, ''), 101), NOW());
        END IF;
        SET _Result = 'stale';
    ELSEIF myold = _Status AND myoldreason = myreason THEN
        -- nothing changes and nothing is logged; a NEWER tap that agrees moves MarkedAt on, so an older tap still on its
        -- way from an offline phone stays older than what the coach last meant (and the same tap again moves nothing)
        UPDATE `Attendance` SET `MarkedAt` = _TappedAt WHERE `AttendanceID` = myid AND `MarkedAt` < _TappedAt;
        SET _Result = 'same';
    ELSE
        INSERT INTO `AttendanceChanges` (`AttendanceID`, `ClubID`, `OldStatus`, `NewStatus`, `OldReason`, `NewReason`, `Outcome`, `Via`, `PrevByUserID`,
                `PrevByName`, `PrevMarkedAt`, `TappedAt`, `AfterDays`, `ByUserID`, `ByName`, `ChangedAt`)
            VALUES (myid, _ClubID, myold, _Status, myoldreason, myreason, 'changed', myvia, myoldbyid, LEFT(IFNULL(myoldby, ''), 101),
                mymarked, _TappedAt, IFNULL(_AfterDays, 0), NULLIF(_ByUserID, 0), LEFT(IFNULL(_ByName, ''), 101), NOW());
        UPDATE `Attendance`
            SET `Status` = _Status, `Reason` = myreason, `FromRsvp` = IFNULL(_FromRsvp, 0), `Via` = myvia, `ScanMark` = myscan,
                `MarkedAt` = _TappedAt, `ByUserID` = NULLIF(_ByUserID, 0), `ByName` = LEFT(IFNULL(_ByName, ''), 101), `UpdatedAt` = NOW()
            WHERE `AttendanceID` = myid;
        SET _Result = 'changed';
    END IF;
END $$

DELIMITER ;
