USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MatchScoreCheck`;
DELIMITER $$
CREATE PROCEDURE `MatchScoreCheck`(
    IN  _Kind        VARCHAR(10),       -- 'sets' | 'walkover' | 'retired'
    IN  _Sets        JSON,              -- [[6,4],[3,6],[10,8]] from side 1's view; NULL / [] for a walkover
    IN  _WinnerSide  TINYINT UNSIGNED,  -- a walkover's winner (1 | 2); otherwise read from the sets
    IN  _RetiredSide TINYINT UNSIGNED,  -- 'retired': who gave up (1 | 2)
    OUT _Winner      TINYINT UNSIGNED,  -- 1 | 2
    OUT _Text        VARCHAR(60),       -- the line shown: "6:4 3:6 10:8", "w.o.", "6:4 2:1 pred."
    OUT _Code        INT                -- 0 | 118119 not a tennis score
)
MyProc:BEGIN
    -- INTERNAL (task 73; PLAN §4.20 step 4, §6 MatchResult): IS THIS A RESULT AS TENNIS WRITES IT, WHO WON, AND ITS LINE. The twin of
    -- matchResultRules.ts scoreCheck (ladder.db.spec.ts runs both on random scores); KEPT APART FROM THE LADDER (task 74's tournaments
    -- call it too). Best of three: a set 6:0-6:4, 7:5 or 7:6; the third a set or a SUPER TIE-BREAK (to 10, two clear: max > 7 reads
    -- as one); two sets end the match, 1:1 needs the third. A walkover has no sets and names its winner; retired: the sets so far
    -- (only the last unfinished, a set's games at most 7), the match not won yet, the side that gave up -- the other wins.
    -- Every number 0..30. Selects nothing.
    DECLARE myn, myi INT DEFAULT 0;
    DECLARE mya, myb, myw, myl INT DEFAULT 0;
    DECLARE mywon1, mywon2, mysw INT DEFAULT 0;
    DECLARE mystb TINYINT DEFAULT 0;
    DECLARE myline VARCHAR(60) DEFAULT '';
    SET _Winner = 0, _Text = '', _Code = 118119;
    IF IFNULL(_Kind, '') NOT IN ('sets', 'walkover', 'retired') THEN
        LEAVE MyProc;
    END IF;
    IF _Sets IS NOT NULL AND JSON_TYPE(_Sets) <> 'ARRAY' THEN
        LEAVE MyProc;
    END IF;
    SET myn = IF(_Sets IS NULL, 0, JSON_LENGTH(_Sets));
    IF myn > 3 THEN
        LEAVE MyProc;
    END IF;
    -- every set: two whole numbers 0..30
    SET myi = 0;
    WHILE myi < myn DO
        IF JSON_TYPE(JSON_EXTRACT(_Sets, CONCAT('$[', myi, ']'))) <> 'ARRAY' OR JSON_LENGTH(JSON_EXTRACT(_Sets, CONCAT('$[', myi, ']'))) <> 2
           OR JSON_TYPE(JSON_EXTRACT(_Sets, CONCAT('$[', myi, '][0]'))) <> 'INTEGER' OR JSON_TYPE(JSON_EXTRACT(_Sets, CONCAT('$[', myi, '][1]'))) <> 'INTEGER' THEN
            LEAVE MyProc;
        END IF;
        SET mya = JSON_EXTRACT(_Sets, CONCAT('$[', myi, '][0]'));
        SET myb = JSON_EXTRACT(_Sets, CONCAT('$[', myi, '][1]'));
        IF mya < 0 OR myb < 0 OR mya > 30 OR myb > 30 THEN
            LEAVE MyProc;
        END IF;
        SET myline = CONCAT(myline, IF(myline = '', '', ' '), mya, ':', myb);
        SET myi = myi + 1;
    END WHILE;
    IF _Kind = 'walkover' THEN
        IF myn > 0 OR IFNULL(_WinnerSide, 0) NOT IN (1, 2) THEN
            LEAVE MyProc;
        END IF;
        SET _Winner = _WinnerSide, _Text = 'w.o.', _Code = 0;
        LEAVE MyProc;
    END IF;
    IF _Kind = 'sets' AND myn < 2 THEN
        LEAVE MyProc;
    END IF;
    IF _Kind = 'retired' AND IFNULL(_RetiredSide, 0) NOT IN (1, 2) THEN
        LEAVE MyProc;
    END IF;
    SET myi = 0;
    WHILE myi < myn DO
        IF mywon1 = 2 OR mywon2 = 2 THEN
            LEAVE MyProc;                                                  -- a set after the match was won
        END IF;
        SET mya = JSON_EXTRACT(_Sets, CONCAT('$[', myi, '][0]'));
        SET myb = JSON_EXTRACT(_Sets, CONCAT('$[', myi, '][1]'));
        SET myw = GREATEST(mya, myb), myl = LEAST(mya, myb);
        SET mystb = IF(myi = 2 AND myw > 7, 1, 0);
        IF mystb = 1 THEN
            SET mysw = IF(myw >= 10 AND myw - myl >= 2 AND (myw = 10 OR myw - myl = 2), IF(mya > myb, 1, 2), 0);
        ELSE
            SET mysw = IF((myw = 6 AND myl <= 4) OR (myw = 7 AND (myl = 5 OR myl = 6)), IF(mya > myb, 1, 2), 0);
        END IF;
        IF mysw = 0 THEN
            IF _Kind = 'sets' OR myi < myn - 1 THEN
                LEAVE MyProc;                                              -- an unfinished set (retired: only the last)
            END IF;
            IF mystb = 0 AND (mya > 7 OR myb > 7) THEN
                LEAVE MyProc;
            END IF;
        ELSEIF mysw = 1 THEN
            SET mywon1 = mywon1 + 1;
        ELSE
            SET mywon2 = mywon2 + 1;
        END IF;
        SET myi = myi + 1;
    END WHILE;
    IF _Kind = 'sets' THEN
        IF mywon1 <> 2 AND mywon2 <> 2 THEN
            LEAVE MyProc;                                                  -- 1:1 needs the third
        END IF;
        SET _Winner = IF(mywon1 = 2, 1, 2), _Text = myline, _Code = 0;
        LEAVE MyProc;
    END IF;
    -- retired: the match was not over yet
    IF mywon1 = 2 OR mywon2 = 2 THEN
        LEAVE MyProc;
    END IF;
    SET _Winner = IF(_RetiredSide = 1, 2, 1), _Text = CONCAT(myline, IF(myline = '', '', ' '), 'pred.'), _Code = 0;
END $$

DELIMITER ;
