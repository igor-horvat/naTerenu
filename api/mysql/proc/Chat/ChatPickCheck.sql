USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatPickCheck`;
DELIMITER $$
CREATE PROCEDURE `ChatPickCheck`(
    IN  _ClubID  INT UNSIGNED,
    IN  _UserIDs TEXT,            -- a JSON array of the UserIDs a person picked for a conversation
    OUT _Code    INT              -- 0 = all of them may be put in
)
MyProc:BEGIN
    -- WHO MAY BE PICKED INTO A CONVERSATION PEOPLE MAKE (custom; task 18; chatRules.ts pickDecision is its twin): every one
    -- must have STANDING in the club's chat (a club role, their own active record from 16, a full guardian of an active
    -- member) -- 117825 otherwise (a helper never: helpers are in no conversation) --, and a MINOR may be picked only when
    -- at least one of their FULL guardians has an account (117842; RULE 1: their guardians come in with them -- rule 2,
    -- ChatRosterSync -- so an adult and a minor are never alone). Leaves tmpChatPick (UserID, Standing) for the caller.
    -- Internal, OUT only.
    DECLARE myuser INT UNSIGNED DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mys, myb, myp, myq, mym TINYINT UNSIGNED DEFAULT 0;
    DECLARE myguards INT DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT t.`UserID` FROM tmpChatPickIDs t;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _Code = 0;
    DROP TEMPORARY TABLE IF EXISTS tmpChatPick;
    CREATE TEMPORARY TABLE tmpChatPick (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `Standing` VARCHAR(10) NOT NULL) ENGINE=MEMORY;
    DROP TEMPORARY TABLE IF EXISTS tmpChatPickIDs;
    CREATE TEMPORARY TABLE tmpChatPickIDs (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    IF _UserIDs IS NULL OR JSON_VALID(_UserIDs) = 0 THEN
        SET _Code = 117825; LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO tmpChatPickIDs (`UserID`)
        SELECT j.`u` FROM JSON_TABLE(_UserIDs, '$[*]' COLUMNS (`u` INT UNSIGNED PATH '$')) j WHERE IFNULL(j.`u`, 0) > 0;
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myuser;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `ChatStandingGet`(_ClubID, myuser, mys, myb, myq, myp, mym);
        IF (mys + myq + myp) = 0 THEN
            SET _Code = 117825; LEAVE myloop;
        END IF;
        IF mym = 1 THEN
            SELECT COUNT(*) INTO myguards FROM `Persons` p
                INNER JOIN `Guardians` gd ON gd.`ChildPersonID` = p.`PersonID` AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full'
                INNER JOIN `Users` u ON u.`UserID` = gd.`AdultUserID` AND u.`DeletedAt` IS NULL
                WHERE p.`UserID` = myuser;
            IF myguards = 0 THEN
                SET _Code = 117842; LEAVE myloop;
            END IF;
        END IF;
        INSERT INTO tmpChatPick (`UserID`, `Standing`) VALUES (myuser, IF(mys = 1, 'staff', IF(myq = 1, 'player', 'parent')));
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    DROP TEMPORARY TABLE IF EXISTS tmpChatPickIDs;
END $$

DELIMITER ;
