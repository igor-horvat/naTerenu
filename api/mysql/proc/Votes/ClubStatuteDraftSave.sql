USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatuteDraftSave`;
DELIMITER $$
CREATE PROCEDURE `ClubStatuteDraftSave`(
    IN _UserID             INT UNSIGNED,
    IN _ClubID             INT UNSIGNED,
    IN _AdoptedOn          DATE,              -- the day the assembly adopted the statute (or its last change); NULL = not given
    IN _Reference          VARCHAR(120),      -- which document: "Statut NK Primjer od 12. 3. 2024."
    IN _VoterCategories    VARCHAR(60),       -- 'active,executive': the categories that vote in the assembly (at least one)
    IN _VotersArticle      VARCHAR(30),
    IN _FeeRule            VARCHAR(12),       -- none | membership | any
    IN _FeeArticle         VARCHAR(30),
    IN _MinorsVote         TINYINT UNSIGNED,
    IN _MinorsArticle      VARCHAR(30),
    IN _ParentVotes        TINYINT UNSIGNED,
    IN _ParentVotesArticle VARCHAR(30),
    IN _ProxiesAllowed     TINYINT UNSIGNED,
    IN _ProxyLimit         TINYINT UNSIGNED,
    IN _ProxiesArticle     VARCHAR(30),
    IN _SecretAllowed      TINYINT UNSIGNED,
    IN _SecretArticle      VARCHAR(30),
    IN _Bodies             JSON,              -- [{ Body, Article, Quorum, QuorumArticle, EVote, EVoteArticle, NoticeDays, NoticeArticle (task 81), Remote, RemoteArticle,
                                              --   TieRule, TieArticle, WaitMinutes, WaitQuorum, WaitArticle (task 82; an older app sends none: the defaults) }]: the assembly always
    IN _Types              JSON               -- [{ TypeCode, Body, Majority, Secret, Article }]: all six kinds, once each
)
MyProc:BEGIN
    -- THE PRESIDENT TYPES THE CLUB'S VOTING RULES FROM ITS STATUTE (task 80; PLAN §4.25 steps 1 and 3): saves THE DRAFT -- the club's
    -- one draft is changed, or a new one is made as the next version. A CONFIRMED VERSION IS NEVER CHANGED HERE (every UPDATE names the
    -- draft); its change is this draft confirmed by another board member (ClubStatuteConfirm). Saving clears a return's note: the
    -- draft waits for a confirmation again. The API checked every field and that a rule which allows something names its article
    -- (voteRules.ts statuteRefusal, 42255 / 42256); here: who (VoteBoardAccess, then the president only: 118222), ClubWriteCheck, the
    -- assembly is among the bodies and every kind's body is a body of the statute (118228), a secret kind needs secret ballots allowed
    -- (118243), the six kinds once each (118221).
    -- Sets: statute { StatuteID, Version, Status }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mydraft INT UNSIGNED DEFAULT 0;
    DECLARE myversion SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myn, mybad INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubStatuteDraftSave: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `VoteBoardAccess`(_UserID, _ClubID, mycode, mystatus, mypres, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 118222 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'votes', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _Bodies IS NULL OR JSON_TYPE(_Bodies) <> 'ARRAY' OR _Types IS NULL OR JSON_TYPE(_Types) <> 'ARRAY'
       OR IFNULL(_FeeRule, '') NOT IN ('none', 'membership', 'any') OR CHAR_LENGTH(IFNULL(_VoterCategories, '')) = 0 THEN
        SELECT 118221 AS exit_code; LEAVE MyProc;
    END IF;
    -- the bodies: known, once each, the assembly among them
    SELECT COUNT(*), COUNT(DISTINCT j.`Body`), IFNULL(SUM(j.`Body` NOT IN ('assembly', 'board', 'supervisory')
                     OR IFNULL(j.`Quorum`, '') NOT IN ('none', 'third', 'half', 'two_thirds')), 0)
        INTO myn, mycode, mybad
        FROM JSON_TABLE(_Bodies, '$[*]' COLUMNS (`Body` VARCHAR(20) PATH '$.Body', `Quorum` VARCHAR(20) PATH '$.Quorum')) j;
    IF myn = 0 OR myn > 3 OR mycode <> myn OR mybad > 0 THEN
        SELECT 118221 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM JSON_TABLE(_Bodies, '$[*]' COLUMNS (`Body` VARCHAR(20) PATH '$.Body')) j WHERE j.`Body` = 'assembly') THEN
        SELECT 118228 AS exit_code; LEAVE MyProc;
    END IF;
    -- the six kinds, once each, a known majority
    SELECT COUNT(*), COUNT(DISTINCT j.`TypeCode`), IFNULL(SUM(j.`TypeCode` NOT IN ('annual_report', 'financial_report', 'election',
                     'statute_change', 'fee', 'other') OR IFNULL(j.`Majority`, '') NOT IN ('votes_cast', 'present_half', 'all_half',
                     'present_two_thirds', 'all_two_thirds')), 0)
        INTO myn, mycode, mybad
        FROM JSON_TABLE(_Types, '$[*]' COLUMNS (`TypeCode` VARCHAR(20) PATH '$.TypeCode', `Majority` VARCHAR(20) PATH '$.Majority')) j;
    SET mycode = IF(myn = 6 AND mycode = 6 AND mybad = 0, 0, 118221);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM JSON_TABLE(_Types, '$[*]' COLUMNS (`Body` VARCHAR(20) PATH '$.Body')) t
               WHERE NOT EXISTS (SELECT 1 FROM JSON_TABLE(_Bodies, '$[*]' COLUMNS (`Body` VARCHAR(20) PATH '$.Body')) b
                                 WHERE b.`Body` = t.`Body`)) THEN
        SELECT 118228 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_SecretAllowed, 0) = 0 AND EXISTS (SELECT 1 FROM JSON_TABLE(_Types, '$[*]' COLUMNS (`Secret` INT PATH '$.Secret')) t
                                                 WHERE IFNULL(t.`Secret`, 0) = 1) THEN
        SELECT 118243 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    -- the club's row first: two presidents' tabs saving at once make one draft, never two
    SELECT c.`ClubID` INTO mycode FROM `Clubs` c WHERE c.`ClubID` = _ClubID FOR UPDATE;
    SET mycode = 0;
    SELECT IFNULL(MAX(s.`StatuteID`), 0) INTO mydraft FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID AND s.`Status` = 'draft';
    IF mydraft = 0 THEN
        SELECT IFNULL(MAX(s.`Version`), 0) + 1 INTO myversion FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID;
        INSERT INTO `ClubStatutes` (`ClubID`, `Version`, `Status`, `TypedByUserID`, `TypedByName`, `TypedAt`)
            VALUES (_ClubID, myversion, 'draft', _UserID, IFNULL(myname, ''), UTC_TIMESTAMP());
        SET mydraft = LAST_INSERT_ID();
    END IF;
    UPDATE `ClubStatutes` s
        SET s.`AdoptedOn` = _AdoptedOn, s.`Reference` = LEFT(TRIM(IFNULL(_Reference, '')), 120),
            s.`VoterCategories` = _VoterCategories, s.`VotersArticle` = LEFT(TRIM(IFNULL(_VotersArticle, '')), 30),
            s.`FeeRule` = _FeeRule, s.`FeeArticle` = LEFT(TRIM(IFNULL(_FeeArticle, '')), 30),
            s.`MinorsVote` = IF(IFNULL(_MinorsVote, 0) = 1, 1, 0), s.`MinorsArticle` = LEFT(TRIM(IFNULL(_MinorsArticle, '')), 30),
            s.`ParentVotes` = IF(IFNULL(_ParentVotes, 0) = 1, 1, 0), s.`ParentVotesArticle` = LEFT(TRIM(IFNULL(_ParentVotesArticle, '')), 30),
            s.`ProxiesAllowed` = IF(IFNULL(_ProxiesAllowed, 0) = 1, 1, 0),
            s.`ProxyLimit` = IF(IFNULL(_ProxiesAllowed, 0) = 1, LEAST(IFNULL(_ProxyLimit, 0), 20), 0),
            s.`ProxiesArticle` = LEFT(TRIM(IFNULL(_ProxiesArticle, '')), 30),
            s.`SecretAllowed` = IF(IFNULL(_SecretAllowed, 0) = 1, 1, 0), s.`SecretArticle` = LEFT(TRIM(IFNULL(_SecretArticle, '')), 30),
            s.`TypedByUserID` = _UserID, s.`TypedByName` = IFNULL(myname, ''), s.`UpdatedAt` = UTC_TIMESTAMP(),
            s.`ReturnedByUserID` = NULL, s.`ReturnedByName` = '', s.`ReturnedAt` = NULL, s.`ReturnNote` = ''
        WHERE s.`StatuteID` = mydraft AND s.`Status` = 'draft';
    DELETE FROM `StatuteBodies` WHERE `StatuteID` = mydraft
        AND EXISTS (SELECT 1 FROM `ClubStatutes` s WHERE s.`StatuteID` = mydraft AND s.`Status` = 'draft');
    DELETE FROM `StatuteDecisionTypes` WHERE `StatuteID` = mydraft
        AND EXISTS (SELECT 1 FROM `ClubStatutes` s WHERE s.`StatuteID` = mydraft AND s.`Status` = 'draft');
    INSERT INTO `StatuteBodies` (`StatuteID`, `Body`, `Article`, `Quorum`, `QuorumArticle`, `EVote`, `EVoteArticle`, `NoticeDays`, `NoticeArticle`,
                                 `Remote`, `RemoteArticle`, `TieRule`, `TieArticle`, `WaitMinutes`, `WaitQuorum`, `WaitArticle`)
        SELECT mydraft, j.`Body`, LEFT(TRIM(IFNULL(j.`Article`, '')), 30), j.`Quorum`, LEFT(TRIM(IFNULL(j.`QuorumArticle`, '')), 30),
               IF(IFNULL(j.`EVote`, 0) = 1, 1, 0), LEFT(TRIM(IFNULL(j.`EVoteArticle`, '')), 30),
               LEAST(90, GREATEST(0, IFNULL(j.`NoticeDays`, 0))), LEFT(TRIM(IFNULL(j.`NoticeArticle`, '')), 30),
               IF(IFNULL(j.`Remote`, 0) = 1, 1, 0), LEFT(TRIM(IFNULL(j.`RemoteArticle`, '')), 30),
               IF(j.`TieRule` IN ('repeat', 'chair'), j.`TieRule`, 'not_adopted'), LEFT(TRIM(IFNULL(j.`TieArticle`, '')), 30),
               LEAST(240, GREATEST(0, IFNULL(j.`WaitMinutes`, 0))), IF(j.`WaitQuorum` IN ('third', 'half'), j.`WaitQuorum`, 'none'),
               LEFT(TRIM(IFNULL(j.`WaitArticle`, '')), 30)
        FROM JSON_TABLE(_Bodies, '$[*]' COLUMNS (
            `Body` VARCHAR(20) PATH '$.Body', `Article` VARCHAR(60) PATH '$.Article', `Quorum` VARCHAR(20) PATH '$.Quorum',
            `QuorumArticle` VARCHAR(60) PATH '$.QuorumArticle', `EVote` INT PATH '$.EVote', `EVoteArticle` VARCHAR(60) PATH '$.EVoteArticle',
            `NoticeDays` INT PATH '$.NoticeDays', `NoticeArticle` VARCHAR(60) PATH '$.NoticeArticle',
            `Remote` INT PATH '$.Remote', `RemoteArticle` VARCHAR(60) PATH '$.RemoteArticle', `TieRule` VARCHAR(20) PATH '$.TieRule',
            `TieArticle` VARCHAR(60) PATH '$.TieArticle', `WaitMinutes` INT PATH '$.WaitMinutes', `WaitQuorum` VARCHAR(20) PATH '$.WaitQuorum',
            `WaitArticle` VARCHAR(60) PATH '$.WaitArticle')) j;
    INSERT INTO `StatuteDecisionTypes` (`StatuteID`, `TypeCode`, `Body`, `Majority`, `Secret`, `Article`)
        SELECT mydraft, j.`TypeCode`, j.`Body`, j.`Majority`, IF(IFNULL(j.`Secret`, 0) = 1, 1, 0), LEFT(TRIM(IFNULL(j.`Article`, '')), 30)
        FROM JSON_TABLE(_Types, '$[*]' COLUMNS (
            `TypeCode` VARCHAR(20) PATH '$.TypeCode', `Body` VARCHAR(20) PATH '$.Body', `Majority` VARCHAR(20) PATH '$.Majority',
            `Secret` INT PATH '$.Secret', `Article` VARCHAR(60) PATH '$.Article')) j;
    COMMIT;
    SELECT 'statute' AS _set, s.`StatuteID`, s.`Version`, s.`Status` FROM `ClubStatutes` s WHERE s.`StatuteID` = mydraft;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
