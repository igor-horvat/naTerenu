USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyAttend`;
DELIMITER $$
CREATE PROCEDURE `AssemblyAttend`(
    IN _UserID   INT UNSIGNED,
    IN _VoteID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Way      VARCHAR(6),          -- card (the API checked the card's code) | hand | self (the member's own app, online)
    IN _Via      VARCHAR(8),          -- room | online
    IN _Paper    TINYINT UNSIGNED,    -- 1 = votes on paper (no phone; the room only)
    IN _In       TINYINT UNSIGNED     -- 1 = in, 0 = out
)
MyProc:BEGIN
    -- WHO IS PRESENT (task 82; PLAN §4.27 step 1). At the desk (AssemblyAccess _Desk: 118266) by the member's card or by hand; or
    -- by the member (or a full guardian, as the roll says: VoteMineFill) joining online in the app (`self`: 118267 for anybody else)
    -- -- online only where the session allows it (Assemblies.Remote: 118271). The member must be on the session's roll (118272); from
    -- an hour before the start (118268 earlier), until the session ends (118270 after, or cancelled / postponed); self only once the
    -- chair has opened it (118268). In: the row made or taken back (OutAt cleared; room / online, paper, the way); out: OutAt. ClubWriteCheck. Every in
    -- and out is an `attendance` event of the session's chain. Coming in during a round gives no vote in it (its voters were frozen
    -- at its opening). Sets: attendance { MemberID, Via, Paper, Method, InAt, OutAt }, live { Present, Room, Online, Proxies }.
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk, myremote TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mystarts, myopened, myfinished DATETIME DEFAULT NULL;
    DECLARE myvia VARCHAR(8) DEFAULT 'room';
    DECLARE mypaper TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyAttend: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    IF IFNULL(_Way, '') = 'self' THEN
        SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Mode` = 'session' LIMIT 1;
        CALL `VoteMineFill`(_UserID, _VoteID);
        IF IFNULL(myclub, 0) = 0 OR NOT EXISTS (SELECT 1 FROM `tmpVoteMine` x WHERE x.`MemberID` = _MemberID) THEN
            SELECT 118267 AS exit_code; LEAVE MyProc;
        END IF;
        SET myvia = 'online'; SET mypaper = 0;
    ELSE
        CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        IF mydesk = 0 OR IFNULL(_Way, '') NOT IN ('card', 'hand') THEN
            SELECT 118266 AS exit_code; LEAVE MyProc;
        END IF;
        SET myvia = IF(_Via = 'online', 'online', 'room');
        SET mypaper = IF(myvia = 'room' AND IFNULL(_Paper, 0) = 1, 1, 0);
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _MemberID) THEN
        SELECT 118272 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT a.`Remote` INTO myremote FROM `Assemblies` a WHERE a.`VoteID` = _VoteID;
    IF myvia = 'online' AND IFNULL(_In, 1) = 1 AND myremote = 0 THEN
        SELECT 118271 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`Status`, v.`StartsAt`, v.`OpenedAt`, v.`FinishedAt` INTO mystatus, mystarts, myopened, myfinished
        FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF mystatus <> 'called' OR myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystarts > UTC_TIMESTAMP() + INTERVAL 60 MINUTE OR (_Way = 'self' AND myopened IS NULL) THEN
        ROLLBACK;
        SELECT 118268 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_In, 1) = 1 THEN
        INSERT INTO `AssemblyAttendance` (`VoteID`, `MemberID`, `Via`, `Paper`, `Method`, `InAt`, `OutAt`, `ByUserID`, `ByName`)
            VALUES (_VoteID, _MemberID, myvia, mypaper, _Way, UTC_TIMESTAMP(), NULL, _UserID, IFNULL(myname, ''))
            ON DUPLICATE KEY UPDATE `Via` = VALUES(`Via`), `Paper` = VALUES(`Paper`), `Method` = VALUES(`Method`),
                                    `InAt` = IF(`OutAt` IS NULL, `InAt`, VALUES(`InAt`)), `OutAt` = NULL,
                                    `ByUserID` = VALUES(`ByUserID`), `ByName` = VALUES(`ByName`);
    ELSE
        UPDATE `AssemblyAttendance` a SET a.`OutAt` = UTC_TIMESTAMP() WHERE a.`VoteID` = _VoteID AND a.`MemberID` = _MemberID AND a.`OutAt` IS NULL;
    END IF;
    CALL `VoteChainAdd`(_VoteID, 'attendance',
        CAST(JSON_OBJECT('MemberID', _MemberID, 'In', IF(IFNULL(_In, 1) = 1, 1, 0), 'Via', myvia, 'Paper', mypaper, 'Method', _Way) AS CHAR CHARACTER SET utf8mb4),
        myseq, myhash);
    COMMIT;
    CALL `AssemblyLiveFill`(_VoteID);
    SELECT 'attendance' AS _set, a.`MemberID`, a.`Via`, a.`Paper`, a.`Method`, DATE_FORMAT(a.`InAt`, '%Y-%m-%dT%H:%i:%sZ') AS `InAt`,
           DATE_FORMAT(a.`OutAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OutAt`
        FROM `AssemblyAttendance` a WHERE a.`VoteID` = _VoteID AND a.`MemberID` = _MemberID;
    SELECT 'live' AS _set, COUNT(*) AS `Present`, CAST(IFNULL(SUM(t.`Via` = 'room'), 0) AS UNSIGNED) AS `Room`,
           CAST(IFNULL(SUM(t.`Via` = 'online'), 0) AS UNSIGNED) AS `Online`, CAST(IFNULL(SUM(t.`Via` = 'proxy'), 0) AS UNSIGNED) AS `Proxies`
        FROM `tmpAsmVoters` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmVoters`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
