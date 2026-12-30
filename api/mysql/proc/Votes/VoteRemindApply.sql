USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteRemindApply`;
DELIMITER $$
CREATE PROCEDURE `VoteRemindApply`(
    IN  _VoteID   INT UNSIGNED,
    IN  _ByUserID INT UNSIGNED,      -- the board member who asked, or 0 (the job's one reminder)
    OUT _People   INT
)
MyProc:BEGIN
    -- A REMINDER TO THOSE WHO HAVE NOT VOTED (task 81; PLAN §4.26 step 7): an alert `vote_reminder` to each account that may still
    -- vote for a member with the right to vote (VoteTellFill _NotCast 1), in its language, with the vote's number, title and end
    -- ONLY -- NOTHING ABOUT HOW MANY OR WHO VOTED, NOR HOW. The chain gets a `reminder` event (the number reminded: read only after
    -- the end). Votes.RemindedAt (the board's) or AutoRemindedAt (the job's) is stamped. The alerts go into tmpVoteTickAlerts.
    -- MUST BE CALLED INSIDE THE CALLER'S TRANSACTION WITH THE VOTE'S ROW LOCKED, while the vote is open. Internal: selects nothing.
    DECLARE myclub, mylastnotif, myno INT UNSIGNED DEFAULT 0;
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mybinding TINYINT UNSIGNED DEFAULT 0;
    DECLARE myends DATETIME DEFAULT NULL;
    DECLARE mytitle VARCHAR(200) DEFAULT '';
    DECLARE myclubname VARCHAR(101) DEFAULT '';
    DECLARE mywhen VARCHAR(20) DEFAULT '';
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _People = 0;
    SELECT v.`ClubID`, v.`No`, v.`Year`, v.`Binding`, v.`EndsAt`, v.`Title` INTO myclub, myno, myyear, mybinding, myends, mytitle
        FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    CALL `VoteTellFill`(_VoteID, 1, IFNULL(_ByUserID, 0));
    SELECT COUNT(*) INTO _People FROM `tmpVoteTell`;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    SET mywhen = DATE_FORMAT(CONVERT_TZ(myends, 'UTC', 'Europe/Zagreb'), '%e. %c. %Y. %H:%i');
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT t.`UserID`, NULLIF(IFNULL(_ByUserID, 0), 0), 'vote_reminder', _VoteID,
               LEFT(CONCAT(IF(t.`LangID` = 1, 'Reminder: ', 'Podsjetnik: '),
                           IF(mybinding = 1, IF(t.`LangID` = 1, 'vote', 'glasanje'),
                              IF(t.`LangID` = 1, 'consultation, not a decision of the club,', 'savjetovanje, nije odluka kluba,')),
                           ' ', myno, '/', myyear, ' · ', IFNULL(myclubname, ''), ': ', mytitle,
                           IF(t.`LangID` = 1, ' -- the vote is not in yet; it closes ', ' -- glas još nije predan; zatvara se '), mywhen), 255)
        FROM `tmpVoteTell` t;
    INSERT INTO `tmpVoteTickAlerts` (`NotificationID`, `UserID`, `Type`, `RefID`, `Message`, `Push`)
        SELECT n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, IFNULL(t.`Push`, 0)
        FROM `Notifications` n LEFT JOIN `tmpVoteTell` t ON t.`UserID` = n.`UserID`
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'vote_reminder' AND n.`RefID` = _VoteID;
    CALL `VoteChainAdd`(_VoteID, 'reminder', CAST(JSON_OBJECT('People', _People, 'Auto', IF(IFNULL(_ByUserID, 0) = 0, 1, 0)) AS CHAR CHARACTER SET utf8mb4),
                        myseq, myhash);
    IF IFNULL(_ByUserID, 0) = 0 THEN
        UPDATE `Votes` v SET v.`AutoRemindedAt` = UTC_TIMESTAMP() WHERE v.`VoteID` = _VoteID;
    ELSE
        UPDATE `Votes` v SET v.`RemindedAt` = UTC_TIMESTAMP() WHERE v.`VoteID` = _VoteID;
    END IF;
END $$

DELIMITER ;
