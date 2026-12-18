USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubImportContextGet`;
DELIMITER $$
CREATE PROCEDURE `ClubImportContextGet`(
    IN _UserID      INT UNSIGNED,
    IN _BatchID     INT UNSIGNED,
    IN _WithMembers TINYINT UNSIGNED   -- 1 = also what the dry run compares the file with
)
MyProc:BEGIN
    -- A BATCH, AND WHAT ITS DRY RUN IS COMPARED WITH (task 09): THE PRESIDENT OR THE SECRETARY of
    -- the batch's club (the club comes FROM THE ROW, never from the request). With _WithMembers:
    -- every member record of the club with the fields the import can set, the OIB only as its
    -- KEYED HASH (the API hashes the file's OIBs the same way; no ciphertext leaves here), the
    -- contacts, the open group rows and the active groups of the current season.
    -- THE API KEEPS THESE SETS TO ITSELF: only the dry run's result goes to the console.
    -- Codes: 117525 no such import of a club of yours | 117002.
    -- Sets: batch { BatchID, ClubID, Status, FileName, FileS3Key, Format, Encoding, RowsTotal, Mapping, Refused, Fingerprint },
    --       [members, contacts, memberGroups, groups, mapping].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SELECT b.`ClubID` INTO myclub FROM `ImportBatches` b WHERE b.`BatchID` = _BatchID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117525 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117525 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'batch' AS _set, b.`BatchID`, b.`ClubID`, b.`Status`, b.`FileName`, b.`FileS3Key`, b.`Format`, b.`Encoding`, b.`RowsTotal`,
           b.`Mapping`, b.`Refused`, b.`Fingerprint`
        FROM `ImportBatches` b WHERE b.`BatchID` = _BatchID;
    IF IFNULL(_WithMembers, 0) = 1 THEN
        SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`OibHash`, m.`BirthDate`, m.`Sex`, m.`Address`,
               m.`PostalCode`, m.`City`, m.`JoinedDate`, m.`Category`, m.`Note`, m.`LeftDate`
            FROM `ClubMembers` m WHERE m.`ClubID` = myclub ORDER BY m.`MemberID`;
        SELECT 'contacts' AS _set, k.`ContactID`, k.`MemberID`, k.`Name`, k.`Relation`, k.`Email`, k.`Phone`, k.`IsPayer`
            FROM `MemberContacts` k INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID`
            WHERE m.`ClubID` = myclub ORDER BY k.`MemberID`, k.`Ord`, k.`ContactID`;
        SELECT 'memberGroups' AS _set, mg.`MemberID`, mg.`GroupID`
            FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
            WHERE m.`ClubID` = myclub AND mg.`ToDate` IS NULL;
        SELECT 'groups' AS _set, g.`GroupID`, g.`Name`
            FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
            WHERE g.`ClubID` = myclub AND g.`Active` = 1 AND s.`IsCurrent` = 1 ORDER BY g.`Name`;
        SELECT 'mapping' AS _set, im.`Header`, im.`Field` FROM `ImportMappings` im WHERE im.`ClubID` = myclub;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
