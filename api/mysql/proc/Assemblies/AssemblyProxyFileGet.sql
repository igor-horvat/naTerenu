USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyProxyFileGet`;
DELIMITER $$
CREATE PROCEDURE `AssemblyProxyFileGet`(
    IN _UserID  INT UNSIGNED,
    IN _ProxyID INT UNSIGNED
)
MyProc:BEGIN
    -- A PROXY'S SIGNED PAPER TO READ (task 82): the board of the session's club and its desk (AssemblyAccess), or the principal or
    -- the holder themself (MemberAccessCheck own). Anybody else and no such proxy: 118287 (a 403). The API streams the file.
    -- Sets: file { ProxyID, S3Key, FileName, MimeType, SizeBytes, Sha256 }.
    DECLARE mysession, myprincipal, myholder, myclub, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mylevel, mylevel2 VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT x.`VoteID`, x.`PrincipalMemberID`, x.`HolderMemberID` INTO mysession, myprincipal, myholder
        FROM `AssemblyProxies` x WHERE x.`ProxyID` = _ProxyID LIMIT 1;
    IF IFNULL(mysession, 0) = 0 THEN
        SELECT 118287 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyAccess`(_UserID, mysession, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 OR (myboard = 0 AND mydesk = 0) THEN
        CALL `MemberAccessCheck`(_UserID, myprincipal, mylevel, mymemberclub);
        CALL `MemberAccessCheck`(_UserID, myholder, mylevel2, mymemberclub);
        IF IFNULL(mylevel, '') <> 'own' AND IFNULL(mylevel2, '') <> 'own' THEN
            SELECT 118287 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT 'file' AS _set, x.`ProxyID`, x.`S3Key`, x.`FileName`, x.`MimeType`, x.`SizeBytes`, x.`Sha256`
        FROM `AssemblyProxies` x WHERE x.`ProxyID` = _ProxyID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
