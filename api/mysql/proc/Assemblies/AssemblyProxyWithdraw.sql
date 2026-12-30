USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyProxyWithdraw`;
DELIMITER $$
CREATE PROCEDURE `AssemblyProxyWithdraw`(
    IN _UserID  INT UNSIGNED,
    IN _ProxyID INT UNSIGNED
)
MyProc:BEGIN
    -- A PROXY WITHDRAWN (task 82; PLAN §4.27 step 4): BY THE MEMBER WHO GAVE IT (their own account: MemberAccessCheck own) in the
    -- app, or by the desk (a paper brought to the room) after ClubWriteCheck. Anybody else, and no such proxy: 118287 (a 403). Only an
    -- active one (118286), before the session ended (118270). It counts for every round opened after it: a round already open keeps
    -- its voters (they were frozen at its opening). The row stays (Status withdrawn, Live NULL, WithdrawnHow member | board) and the
    -- chain gets its `proxy` event. Sets: proxy { ProxyID, Status, WithdrawnHow }.
    DECLARE mysession, myprincipal, myclub, mymemberclub, myseq INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myhow VARCHAR(10) DEFAULT '';
    DECLARE mystatus, mystate VARCHAR(10) DEFAULT '';
    DECLARE myfinished DATETIME DEFAULT NULL;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyProxyWithdraw: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    SELECT x.`VoteID`, x.`PrincipalMemberID` INTO mysession, myprincipal FROM `AssemblyProxies` x WHERE x.`ProxyID` = _ProxyID LIMIT 1;
    IF IFNULL(mysession, 0) = 0 THEN
        SELECT 118287 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberAccessCheck`(_UserID, myprincipal, mylevel, mymemberclub);
    IF IFNULL(mylevel, '') = 'own' THEN
        SET myhow = 'member';
    ELSE
        CALL `AssemblyAccess`(_UserID, mysession, myclub, mycode, myboard, myenter, mydesk, myrole);
        IF mycode <> 0 OR mydesk = 0 THEN
            SELECT 118287 AS exit_code; LEAVE MyProc;
        END IF;
        -- plan-open: called: a session already called runs to its end
        CALL `ClubWriteCheck`(myclub, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        SET myhow = 'board';
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`Status`, v.`FinishedAt` INTO mystatus, myfinished FROM `Votes` v WHERE v.`VoteID` = mysession FOR UPDATE;
    SELECT x.`Status` INTO mystate FROM `AssemblyProxies` x WHERE x.`ProxyID` = _ProxyID FOR UPDATE;
    IF mystatus <> 'called' OR myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystate <> 'active' THEN
        ROLLBACK;
        SELECT 118286 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `AssemblyProxies` x SET x.`Status` = 'withdrawn', x.`Live` = NULL, x.`WithdrawnByUserID` = _UserID, x.`WithdrawnByName` = IFNULL(myname, ''),
                                   x.`WithdrawnAt` = UTC_TIMESTAMP(), x.`WithdrawnHow` = myhow
        WHERE x.`ProxyID` = _ProxyID;
    CALL `VoteChainAdd`(mysession, 'proxy',
        CAST(JSON_OBJECT('ProxyID', _ProxyID, 'Action', 'withdrawn', 'How', myhow) AS CHAR CHARACTER SET utf8mb4), myseq, myhash);
    COMMIT;
    SELECT 'proxy' AS _set, _ProxyID AS `ProxyID`, 'withdrawn' AS `Status`, myhow AS `WithdrawnHow`, mysession AS `SessionVoteID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
