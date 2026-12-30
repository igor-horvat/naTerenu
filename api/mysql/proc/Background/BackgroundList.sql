USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundList`;
DELIMITER $$
CREATE PROCEDURE `BackgroundList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _Session CHAR(36)            -- the token's jti (the log's app)
)
MyProc:BEGIN
    -- UPRAVA › POSEBNA UVJERENJA (PLAN §4.13, §2.5; task 21): THE PRESIDENT, THE SECRETARY ONLY BY THE CLUB'S SWITCH
    -- (BackgroundAccess: 117891 "not found" to anybody else; 117401 the plan). Who needs a check (the coaches and team
    -- managers of the groups with minors, the president's list) and where each stands, and the child-work bans with their
    -- steps. EVERY OPENING IS ONE ROW IN THE SENSITIVE-DATA LOG ('background' / 'list' / 'list'), its subjects every person
    -- on it -- written BEFORE the answer (SensitiveAccessLogAdd drops the caller's own record).
    -- Sets: my { Role, IsPresident, CanWrite, CanBan, Months, SecretarySees }, counts { Total, Valid, Due, Expired, Pending,
    -- Missing, Banned, StepsOpen }, people [...tmpBgStatus with the names], bans [...].
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BackgroundList: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    CALL `BackgroundAccess`(_UserID, _ClubID, mycode, myrole, mypres, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `BackgroundStatusFill`(_ClubID, mytoday);
    CALL `SensitiveSubjectsReset`();
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) SELECT t.`PersonID` FROM `tmpBgStatus` t WHERE t.`PersonID` IS NOT NULL;
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`)
        SELECT p.`PersonID` FROM `ChildWorkBans` w INNER JOIN `Persons` p ON p.`UserID` = w.`UserID` WHERE w.`ClubID` = _ClubID;
    CALL `SensitiveAccessLogAdd`(_ClubID, _UserID, myrole, 'background', 'list', 'list', NULL, NULL, NULL, _Session);
    SELECT 'my' AS _set, myrole AS `Role`, mypres AS `IsPresident`, IF(mywc = 0, 1, 0) AS `CanWrite`, IF(mypres = 1 AND mywc IN (0, 117401), 1, 0) AS `CanBan`,
        c.`BackgroundMonths` AS `Months`, c.`SecretarySeesBackground` AS `SecretarySees`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'counts' AS _set,
        CAST(IFNULL(SUM(t.`Why` <> 'former'), 0) AS UNSIGNED) AS `Total`,
        CAST(IFNULL(SUM(t.`Why` <> 'former' AND t.`Status` = 'valid'), 0) AS UNSIGNED) AS `Valid`,
        CAST(IFNULL(SUM(t.`Why` <> 'former' AND t.`Status` = 'due'), 0) AS UNSIGNED) AS `Due`,
        CAST(IFNULL(SUM(t.`Why` <> 'former' AND t.`Status` = 'expired'), 0) AS UNSIGNED) AS `Expired`,
        CAST(IFNULL(SUM(t.`Why` <> 'former' AND t.`Status` = 'pending'), 0) AS UNSIGNED) AS `Pending`,
        CAST(IFNULL(SUM(t.`Why` <> 'former' AND t.`Status` = 'missing'), 0) AS UNSIGNED) AS `Missing`,
        (SELECT COUNT(*) FROM `ChildWorkBans` w WHERE w.`ClubID` = _ClubID AND w.`LiftedAt` IS NULL) AS `Banned`,
        (SELECT CAST(IFNULL(SUM((w.`ContractStep` = 'open') + (w.`OfficeStep` = 'open')), 0) AS UNSIGNED) FROM `ChildWorkBans` w
          WHERE w.`ClubID` = _ClubID AND w.`LiftedAt` IS NULL AND w.`Kind` = 'conviction') AS `StepsOpen`
        FROM `tmpBgStatus` t;
    SELECT 'people' AS _set, t.`UserID`, u.`Name`, u.`Surname`,
        IFNULL((SELECT GROUP_CONCAT(DISTINCT r.`Role` ORDER BY r.`Role` SEPARATOR ',') FROM `ClubRoles` r
                WHERE r.`ClubID` = _ClubID AND r.`UserID` = t.`UserID` AND r.`Active` = 1), '') AS `Roles`,
        t.`Why`, t.`Groups`, t.`AddedKind`, t.`BgPersonID`, t.`Status`, t.`Icon`, t.`IssuedOn`, t.`NextCheckOn`, t.`DaysLeft`,
        t.`ConsentOn`, t.`RequestedOn`, t.`BanID`, t.`BanKind`
        FROM `tmpBgStatus` t INNER JOIN `Users` u ON u.`UserID` = t.`UserID`
        ORDER BY t.`Why` = 'former', t.`BanID` IS NULL, FIELD(t.`Status`, 'expired', 'missing', 'due', 'pending', 'valid'), u.`Surname`, u.`Name`;
    SELECT 'bans' AS _set, w.`BanID`, w.`UserID`, IFNULL(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), w.`PersonName`) AS `PersonName`, w.`Kind`, w.`FromDate`,
        w.`RemovedOn`, w.`RemovedGroups`, w.`ConvictionOn`, w.`RemovedBy`, w.`ContractBy`, w.`ContractStep`, w.`ContractDoneOn`, w.`OfficeBy`,
        w.`OfficeStep`, w.`OfficeDoneOn`, w.`CreatedByName`, w.`CreatedAt`, w.`LiftedAt`, w.`LiftedByName`, w.`LiftReason`,
        IF(w.`LiftedAt` IS NULL, 1, 0) AS `Active`
        FROM `ChildWorkBans` w LEFT JOIN `Users` u ON u.`UserID` = w.`UserID`
        WHERE w.`ClubID` = _ClubID
        ORDER BY w.`LiftedAt` IS NULL DESC, w.`BanID` DESC;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
