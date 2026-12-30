USE `naTerenu`;
-- Na Terenu DEMO DATA, task 82 -- ONE SESSION OF NK PRIMJER'S ASSEMBLY (the code profile only; loaded by bin/seedDemo.sh after
-- demoVotes.sql, whose statute it needs). PLAN §4.27. THROUGH THE REAL PROC (AssemblyCreate), called by the president:
--   2/<year> "Sjednica Skupštine: izbor zamjenika predsjednika", in the club's room in 10 days at 16:00 UTC (the assembly's notice
--   period is 8 days, čl. 19 of the MADE-UP statute), not the regular one, with three items: the president's report (no vote), the
--   election of the vice-president (secret by the statute's kind, one seat, two made-up candidates; a person authorised to
--   represent: a filing within 60 days once elected) and next season's fee (za / protiv / suzdržan). The roll frozen on the call day,
--   the invitations in the inbox. Nobody is present yet: the desk opens it on the day (the console's Glasanja › the session).
-- Runs once: only when NK Primjer has its confirmed statute and no session yet. All @naterenu.test.
SET @da_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @da_ok   = (@da_club IS NOT NULL
                AND EXISTS (SELECT 1 FROM `ClubStatutes` WHERE `ClubID` = @da_club AND `Status` = 'confirmed')
                AND NOT EXISTS (SELECT 1 FROM `Votes` WHERE `ClubID` = @da_club AND `Mode` = 'session'));
SET @da_pres = IF(@da_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test'), 0);
SET @da_vote = 0;

DROP PROCEDURE IF EXISTS `DemoAssembliesSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoAssembliesSeed`()
MyProc:BEGIN
    DECLARE mystart DATETIME DEFAULT NULL;
    IF NOT @da_ok OR IFNULL(@da_pres, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SET mystart = TIMESTAMP(UTC_DATE() + INTERVAL 10 DAY, '16:00:00');
    CALL `AssemblyCreate`(@da_pres, @da_club, 'assembly', 'Sjednica Skupštine: izbor zamjenika predsjednika', 0,
        'Klupske prostorije, stadion NK Primjer', mystart, 0, '',
        JSON_ARRAY(
            JSON_OBJECT('Title', 'Izvješće predsjednika o radu kluba', 'Text', '', 'Decides', 0, 'TypeCode', '', 'Kind', 'yes_no',
                        'Seats', 1, 'Options', JSON_ARRAY(), 'Represents', 0),
            JSON_OBJECT('Title', 'Izbor zamjenika predsjednika', 'Text', 'Zamjenik predsjednika zastupa klub kad je predsjednik spriječen.',
                        'Decides', 1, 'TypeCode', 'election', 'Kind', 'election', 'Seats', 1,
                        'Options', JSON_ARRAY('Ivana Primjer', 'Marko Primjer'), 'Represents', 1),
            JSON_OBJECT('Title', 'Članarina za iduću sezonu', 'Text', 'Članarina ostaje 30 eura mjesečno.', 'Decides', 1, 'TypeCode', 'fee',
                        'Kind', 'yes_no', 'Seats', 1, 'Options', JSON_ARRAY(), 'Represents', 0)),
        0, 1);
    SET @da_vote = (SELECT IFNULL(MAX(`VoteID`), 0) FROM `Votes` WHERE `ClubID` = @da_club AND `Mode` = 'session');
END $$
DELIMITER ;
CALL `DemoAssembliesSeed`();
DROP PROCEDURE IF EXISTS `DemoAssembliesSeed`;

SELECT IF(@da_ok AND (SELECT COUNT(*) FROM `AssemblyItems` WHERE `VoteID` = @da_vote) = 3
          AND (SELECT `RollSize` FROM `Votes` WHERE `VoteID` = @da_vote) > 0,
          'demo sessions loaded', 'demo sessions NOT loaded: NK Primjer has no confirmed statute or has a session already') AS `Result`;
