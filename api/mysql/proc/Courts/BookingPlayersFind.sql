USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingPlayersFind`;
DELIMITER $$
CREATE PROCEDURE `BookingPlayersFind`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Q      VARCHAR(60)
)
MyProc:BEGIN
    -- ANOTHER PLAYER OF THE CLUB (PLAN §4.18 step 5; task 70): the names a booking may pick, no number, no date, no contact.
    -- Staff (president, treasurer, secretary, coach): any current member. A member (own or full in this club): only what the
    -- members' list shows members (task 08: Clubs.MembersSeeList on, adults only); with the list closed 118073 and the app
    -- asks for a typed name. At most 20, from 2 typed letters.
    -- Codes: 117001 | 118062 | 118073.
    -- Sets: players { MemberID, Name, Surname }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myopen TINYINT UNSIGNED DEFAULT 0;
    DECLARE myq VARCHAR(62) DEFAULT CONCAT('%', REPLACE(REPLACE(LEFT(TRIM(IFNULL(_Q, '')), 60), '%', ''), '_', ''), '%');
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR mycoach = 1, 1, 0);
    IF mystaff = 0 THEN
        CALL `BookingMyMembersFill`(_UserID, _ClubID);
        IF NOT EXISTS (SELECT 1 FROM `tmpBookMine` tm WHERE tm.`Level` IN ('own', 'full')) THEN
            SELECT 118062 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT c.`MembersSeeList` INTO myopen FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
        IF myopen = 0 THEN
            SELECT 118073 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT 'players' AS _set, m.`MemberID`, m.`Name`, m.`Surname`
        FROM `ClubMembers` m
        WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
          AND CHAR_LENGTH(myq) >= 4 AND (CONCAT(m.`Name`, ' ', m.`Surname`) LIKE myq OR CONCAT(m.`Surname`, ' ', m.`Name`) LIKE myq)
          AND (mystaff = 1 OR (m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) >= 18))
        ORDER BY m.`Surname`, m.`Name`
        LIMIT 20;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
