USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyOfficersSet`;
DELIMITER $$
CREATE PROCEDURE `AssemblyOfficersSet`(
    IN _UserID     INT UNSIGNED,
    IN _VoteID     INT UNSIGNED,
    IN _Officers   JSON            -- { Chair: { MemberID | Name }, Recorder: {...}, Verifier1: {...}, Verifier2: {...} }
)
MyProc:BEGIN
    -- THE SESSION'S OFFICERS (task 82; PLAN §4.27 step 6): the chair (predsjedavajući), the recorder (zapisničar) and two verifiers
    -- of the minutes (ovjerovitelji), as the body elects them at the start. The president or the secretary (AssemblyAccess _Enter:
    -- 118266), ClubWriteCheck, before the session has ended (118270). Each is a member of the session's roll (MemberID: the name from
    -- the roll) or a guest by name (2..101 characters); the chair and the recorder are needed, the verifiers may wait, and the four
    -- are different people (118292). The chair's and the recorder's own accounts then work the desk (AssemblyAccess). An `officers`
    -- event of the session's chain. Sets: officers { ChairName, RecorderName, Verifier1Name, Verifier2Name }.
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mybad INT DEFAULT 0;
    DECLARE mychairid, myrecid, myv1id, myv2id INT UNSIGNED DEFAULT NULL;
    DECLARE mychair, myrec, myv1, myv2 VARCHAR(101) DEFAULT '';
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyOfficersSet: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Officers IS NULL OR JSON_TYPE(_Officers) <> 'OBJECT' THEN
        SELECT 118292 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmOfficers`;
    CREATE TEMPORARY TABLE `tmpAsmOfficers` (
        `Role`     varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL PRIMARY KEY,
        `MemberID` int(11) UNSIGNED NULL,
        `Name`     varchar(400) COLLATE utf8mb4_unicode_ci NULL,
        `Good`     int NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;
    INSERT INTO `tmpAsmOfficers` (`Role`, `MemberID`, `Name`)
        SELECT 'Chair', JSON_EXTRACT(_Officers, '$.Chair.MemberID'), JSON_UNQUOTE(JSON_EXTRACT(_Officers, '$.Chair.Name'))
        UNION ALL SELECT 'Recorder', JSON_EXTRACT(_Officers, '$.Recorder.MemberID'), JSON_UNQUOTE(JSON_EXTRACT(_Officers, '$.Recorder.Name'))
        UNION ALL SELECT 'Verifier1', JSON_EXTRACT(_Officers, '$.Verifier1.MemberID'), JSON_UNQUOTE(JSON_EXTRACT(_Officers, '$.Verifier1.Name'))
        UNION ALL SELECT 'Verifier2', JSON_EXTRACT(_Officers, '$.Verifier2.MemberID'), JSON_UNQUOTE(JSON_EXTRACT(_Officers, '$.Verifier2.Name'));
    UPDATE `tmpAsmOfficers` t SET t.`MemberID` = NULL WHERE IFNULL(t.`MemberID`, 0) = 0;
    UPDATE `tmpAsmOfficers` t INNER JOIN `VoteRoll` r ON r.`VoteID` = _VoteID AND r.`MemberID` = t.`MemberID`
        SET t.`Name` = TRIM(CONCAT(r.`Name`, ' ', r.`Surname`)), t.`Good` = 1;
    UPDATE `tmpAsmOfficers` t SET t.`Name` = TRIM(IFNULL(t.`Name`, '')), t.`Good` = IF(CHAR_LENGTH(TRIM(IFNULL(t.`Name`, ''))) BETWEEN 2 AND 101, 1, 0)
        WHERE t.`MemberID` IS NULL;
    SELECT COUNT(*) INTO mybad FROM `tmpAsmOfficers` t WHERE t.`Good` = 0 AND (t.`Role` IN ('Chair', 'Recorder') OR t.`MemberID` IS NOT NULL OR t.`Name` <> '');
    SELECT t.`MemberID`, LEFT(t.`Name`, 101) INTO mychairid, mychair FROM `tmpAsmOfficers` t WHERE t.`Role` = 'Chair';
    SELECT t.`MemberID`, LEFT(t.`Name`, 101) INTO myrecid, myrec FROM `tmpAsmOfficers` t WHERE t.`Role` = 'Recorder';
    SELECT t.`MemberID`, LEFT(IFNULL(t.`Name`, ''), 101) INTO myv1id, myv1 FROM `tmpAsmOfficers` t WHERE t.`Role` = 'Verifier1';
    SELECT t.`MemberID`, LEFT(IFNULL(t.`Name`, ''), 101) INTO myv2id, myv2 FROM `tmpAsmOfficers` t WHERE t.`Role` = 'Verifier2';
    -- FOUR DIFFERENT PEOPLE: no two of the chair, the recorder and the verifiers given are the same (two members of the roll by
    -- their MemberID, else by the name, whatever its case)
    IF mybad = 0 AND (
            IF(mychairid IS NOT NULL AND myrecid IS NOT NULL, mychairid = myrecid, LOWER(mychair) = LOWER(myrec))
         OR (myv1 <> '' AND IF(myv1id IS NOT NULL AND mychairid IS NOT NULL, myv1id = mychairid, LOWER(myv1) = LOWER(mychair)))
         OR (myv1 <> '' AND IF(myv1id IS NOT NULL AND myrecid IS NOT NULL, myv1id = myrecid, LOWER(myv1) = LOWER(myrec)))
         OR (myv2 <> '' AND IF(myv2id IS NOT NULL AND mychairid IS NOT NULL, myv2id = mychairid, LOWER(myv2) = LOWER(mychair)))
         OR (myv2 <> '' AND IF(myv2id IS NOT NULL AND myrecid IS NOT NULL, myv2id = myrecid, LOWER(myv2) = LOWER(myrec)))
         OR (myv1 <> '' AND myv2 <> '' AND IF(myv1id IS NOT NULL AND myv2id IS NOT NULL, myv1id = myv2id, LOWER(myv1) = LOWER(myv2)))) THEN
        SET mybad = 1;
    END IF;
    IF mybad > 0 THEN
        SELECT 118292 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT v.`VoteID` INTO mylock FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF NOT EXISTS (SELECT 1 FROM `Votes` v WHERE v.`VoteID` = _VoteID AND v.`Status` = 'called' AND v.`FinishedAt` IS NULL) THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Assemblies` a
        SET a.`ChairMemberID` = mychairid, a.`ChairName` = mychair, a.`RecorderMemberID` = myrecid, a.`RecorderName` = myrec,
            a.`Verifier1MemberID` = myv1id, a.`Verifier1Name` = myv1, a.`Verifier2MemberID` = myv2id, a.`Verifier2Name` = myv2,
            a.`OfficersAt` = UTC_TIMESTAMP()
        WHERE a.`VoteID` = _VoteID;
    CALL `VoteChainAdd`(_VoteID, 'officers',
        (SELECT CAST(JSON_OBJECT('Chair', a.`ChairName`, 'ChairMemberID', a.`ChairMemberID`, 'Recorder', a.`RecorderName`,
                                 'RecorderMemberID', a.`RecorderMemberID`, 'Verifier1', a.`Verifier1Name`, 'Verifier2', a.`Verifier2Name`) AS CHAR CHARACTER SET utf8mb4)
         FROM `Assemblies` a WHERE a.`VoteID` = _VoteID),
        myseq, myhash);
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmOfficers`;
    SELECT 'officers' AS _set, a.`ChairName`, a.`RecorderName`, a.`Verifier1Name`, a.`Verifier2Name` FROM `Assemblies` a WHERE a.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
