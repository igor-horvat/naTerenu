USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyProxyAdd`;
DELIMITER $$
CREATE PROCEDURE `AssemblyProxyAdd`(
    IN _UserID    INT UNSIGNED,
    IN _VoteID    INT UNSIGNED,          -- the session
    IN _Principal INT UNSIGNED,          -- the member who gives the proxy
    IN _Holder    INT UNSIGNED,          -- the member who holds it
    IN _S3Key     VARCHAR(255),          -- the signed paper, stored by the API (_Apply 1)
    IN _FileName  VARCHAR(160),
    IN _MimeType  VARCHAR(80),
    IN _Size      INT UNSIGNED,
    IN _Sha256    CHAR(64),
    IN _Apply     TINYINT UNSIGNED       -- 0 = ONLY ASK (before the file is stored), 1 = add it
)
MyProc:BEGIN
    -- A PROXY (punomoć; task 82; PLAN §4.27 step 4), ONLY WHERE THE STATUTE ALLOWS IT (Assemblies.ProxiesAllowed: 118283). The desk
    -- (AssemblyAccess _Desk: 118266), ClubWriteCheck, the session not ended, cancelled or postponed (118270). Who for whom (118285):
    -- both on the session's roll with the right to vote, each voting themself (Casts self: a child's vote is its parent's, never a
    -- proxy), not the same member, the principal giving no other proxy and holding none, the holder giving none. THE HOLDER'S LIMIT is
    -- the statute's ProxyLimit (at least 1: 118284). THE SIGNED PAPER IS REQUIRED (118286): its key and SHA-256. _Apply 0 answers
    -- that and writes nothing (the API asks before it stores the file); _Apply 1 checks again with the session's row locked, adds the
    -- proxy and the chain's `proxy` event (who for whom, the paper's SHA-256). It counts from the next round opened.
    -- Sets: _Apply 0 check { ClubID }; _Apply 1 proxy { ProxyID, PrincipalMemberID, HolderMemberID }.
    DECLARE myclub, mylock, myproxy, myseq INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk, myallowed, mylimit TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfinished DATETIME DEFAULT NULL;
    DECLARE myheld INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyProxyAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mydesk = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT a.`ProxiesAllowed`, GREATEST(a.`ProxyLimit`, 1) INTO myallowed, mylimit FROM `Assemblies` a WHERE a.`VoteID` = _VoteID;
    IF myallowed = 0 THEN
        SELECT 118283 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 1 AND (IFNULL(_S3Key, '') = '' OR IFNULL(_Sha256, '') NOT REGEXP '^[0-9a-fA-F]{64}$') THEN
        SELECT 118286 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`Status`, v.`FinishedAt` INTO mystatus, myfinished FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF mystatus <> 'called' OR myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Principal, 0) = IFNULL(_Holder, 0)
       OR NOT EXISTS (SELECT 1 FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _Principal AND r.`Eligible` = 1 AND r.`Casts` = 'self')
       OR NOT EXISTS (SELECT 1 FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _Holder AND r.`Eligible` = 1 AND r.`Casts` = 'self')
       OR EXISTS (SELECT 1 FROM `AssemblyProxies` x WHERE x.`VoteID` = _VoteID AND x.`Status` = 'active'
                  AND (x.`PrincipalMemberID` IN (_Principal, _Holder) OR x.`HolderMemberID` = _Principal)) THEN
        ROLLBACK;
        SELECT 118285 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO myheld FROM `AssemblyProxies` x WHERE x.`VoteID` = _VoteID AND x.`HolderMemberID` = _Holder AND x.`Status` = 'active';
    IF myheld >= mylimit THEN
        ROLLBACK;
        SELECT 118284 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Apply, 0) = 0 THEN
        ROLLBACK;
        SELECT 'check' AS _set, myclub AS `ClubID`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `AssemblyProxies` (`VoteID`, `PrincipalMemberID`, `HolderMemberID`, `S3Key`, `FileName`, `MimeType`, `SizeBytes`, `Sha256`,
                                   `Status`, `Live`, `AddedByUserID`, `AddedByName`, `AddedAt`)
        VALUES (_VoteID, _Principal, _Holder, _S3Key, LEFT(IFNULL(_FileName, ''), 160), LEFT(IFNULL(_MimeType, 'application/octet-stream'), 80),
                IFNULL(_Size, 0), LOWER(_Sha256), 'active', 1, _UserID, IFNULL(myname, ''), UTC_TIMESTAMP());
    SET myproxy = LAST_INSERT_ID();
    CALL `VoteChainAdd`(_VoteID, 'proxy',
        CAST(JSON_OBJECT('ProxyID', myproxy, 'Action', 'added', 'Principal', _Principal, 'Holder', _Holder, 'Sha256', LOWER(_Sha256))
             AS CHAR CHARACTER SET utf8mb4), myseq, myhash);
    COMMIT;
    SELECT 'proxy' AS _set, myproxy AS `ProxyID`, _Principal AS `PrincipalMemberID`, _Holder AS `HolderMemberID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
