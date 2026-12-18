USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationGet`;
DELIMITER $$
CREATE PROCEDURE `ConversationGet`(
    IN _ConversationID INT UNSIGNED,
    IN _UserID         INT UNSIGNED
)
MyProc:BEGIN
    -- ONE CONVERSATION'S HEADER AND MEMBERS (task 18), through ConversationAccessCheck. RULE 5, CONTACT DETAILS STAY HIDDEN:
    -- a member is a NAME AND WHY THEY ARE IN -- the club roles, "mama / tata" of which child, a player -- never an e-mail,
    -- a phone or an address (chat.spec.ts holds the columns). A guardian added by rule 2 is marked (Source 'auto': not
    -- removable). Sets:
    --   conversation { ConversationID, ClubID, ClubName, Kind, Title, DisplayName, GroupID, ForMemberID, HasMinors, Closed,
    --                  ClosedReason, CreatedByUserID }
    --   my { Standing, Source, IsMuted, Code, WriteCode, CanLeave, CanManage, PhotosAllowed, ClubAllowsPhotos }
    --   members [{ UserID, Name, Standing, Source, Roles, Relation, Children, IsMe, JoinedAt }]
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT '';
    DECLARE myminors, myallow TINYINT UNSIGNED DEFAULT 0;
    DECLARE mygroup INT UNSIGNED DEFAULT NULL;
    DECLARE mystanding, mysource VARCHAR(10) DEFAULT '';
    DECLARE mymuted TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ConversationAccessCheck`(_ConversationID, _UserID, myclub, mykind, myminors, mycode, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`PhotosInMinorsChats` INTO myallow FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    SELECT cv.`GroupID` INTO mygroup FROM `Conversations` cv WHERE cv.`ConversationID` = _ConversationID LIMIT 1;
    SELECT cm.`Standing`, cm.`Source`, cm.`IsMuted` INTO mystanding, mysource, mymuted
        FROM `ConversationMembers` cm WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID LIMIT 1;

    SELECT 'conversation' AS _set, c.`ConversationID`, c.`ClubID`, cl.`ShortName` AS `ClubName`, c.`Kind`, c.`Title`,
        CASE c.`Kind`
            WHEN 'direct' THEN IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `ConversationMembers` o
                                         INNER JOIN `Users` u ON u.`UserID` = o.`UserID`
                                        WHERE o.`ConversationID` = c.`ConversationID` AND o.`UserID` <> _UserID
                                        ORDER BY o.`LeftAt` IS NULL DESC LIMIT 1), '')
            WHEN 'player' THEN IFNULL((SELECT TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) FROM `ClubMembers` m WHERE m.`MemberID` = c.`ForMemberID`), '')
            ELSE c.`Title`
        END AS `DisplayName`,
        c.`GroupID`, c.`ForMemberID`, c.`HasMinors`, IF(c.`ClosedAt` IS NULL, 0, 1) AS `Closed`, c.`ClosedReason`, c.`CreatedByUserID`
    FROM `Conversations` c INNER JOIN `Clubs` cl ON cl.`ClubID` = c.`ClubID`
    WHERE c.`ConversationID` = _ConversationID;

    SELECT 'my' AS _set, mystanding AS `Standing`, mysource AS `Source`, mymuted AS `IsMuted`, mycode AS `Code`, mywc AS `WriteCode`,
        IF(mykind IN ('custom', 'player') AND mysource <> 'auto', 1, 0) AS `CanLeave`,
        IF(mykind = 'custom' AND mystanding = 'staff' AND mywc = 0, 1, 0) AS `CanManage`,
        IF(myminors = 0 OR IFNULL(myallow, 0) = 1, 1, 0) AS `PhotosAllowed`, IFNULL(myallow, 0) AS `ClubAllowsPhotos`;

    SELECT 'members' AS _set, cm.`UserID`, LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) AS `Name`, cm.`Standing`, cm.`Source`,
        (SELECT GROUP_CONCAT(DISTINCT r.`Role` ORDER BY r.`Role`) FROM `ClubRoles` r
          WHERE r.`ClubID` = myclub AND r.`UserID` = cm.`UserID` AND r.`Active` = 1) AS `Roles`,
        (SELECT gd.`Relation` FROM `ClubMembers` fm INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = fm.`PersonID`
            AND gd.`AdultUserID` = cm.`UserID` AND gd.`EndedAt` IS NULL
          WHERE fm.`MemberID` = cm.`ForMemberID` LIMIT 1) AS `Relation`,
        IF(mykind IN ('group', 'parents') AND cm.`Standing` = 'guardian',
            (SELECT GROUP_CONCAT(DISTINCT km.`Name` ORDER BY km.`Name` SEPARATOR ', ')
               FROM `MemberGroups` kg
               INNER JOIN `ClubMembers` km ON km.`MemberID` = kg.`MemberID` AND (km.`LeftDate` IS NULL OR km.`LeftDate` > CURDATE())
               INNER JOIN `Guardians` kgd ON kgd.`ChildPersonID` = km.`PersonID` AND kgd.`AdultUserID` = cm.`UserID`
                   AND kgd.`EndedAt` IS NULL AND kgd.`Level` = 'full'
              WHERE kg.`GroupID` = mygroup AND kg.`ToDate` IS NULL),
            (SELECT fm2.`Name` FROM `ClubMembers` fm2 WHERE fm2.`MemberID` = cm.`ForMemberID`)) AS `Children`,
        IF(cm.`UserID` = _UserID, 1, 0) AS `IsMe`, cm.`JoinedAt`
    FROM `ConversationMembers` cm
    INNER JOIN `Users` u ON u.`UserID` = cm.`UserID`
    WHERE cm.`ConversationID` = _ConversationID AND cm.`LeftAt` IS NULL
    ORDER BY FIELD(cm.`Standing`, 'staff', 'player', 'guardian', 'parent'), u.`Surname`, u.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
