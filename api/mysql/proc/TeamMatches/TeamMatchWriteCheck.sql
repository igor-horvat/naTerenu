USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchWriteCheck`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchWriteCheck`(
    IN  _UserID     INT UNSIGNED,
    IN  _EventID    INT UNSIGNED,
    IN  _OccurDate  DATE,
    IN  _Need       VARCHAR(8),      -- picker | scorer
    OUT _Code       INT,             -- 0 | TeamMatchAccessGet's | 118193 (403) not a picker / scorer | ClubWriteCheck's | 118204 cancelled
    OUT _ClubID     INT UNSIGNED,
    OUT _SportCode  VARCHAR(30)
)
MyProc:BEGIN
    -- INTERNAL (task 79): THE CHECKS EVERY WRITE OF A TEAM MATCH MAKES, in this order: who sees it (TeamMatchAccessGet), the role the
    -- write needs (a picker: the president, the secretary, a coach of the event's groups; a scorer: a picker or a team manager of
    -- them), the club may write (ClubWriteCheck, after the role check as every writer), the occurrence not cancelled.
    DECLARE mystaff, mypicker, myscorer TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycancel TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `TeamMatchAccessGet`(_UserID, _EventID, _OccurDate, _Code, _ClubID, _SportCode, mystaff, mypicker, myscorer);
    IF _Code <> 0 THEN
        LEAVE MyProc;
    END IF;
    IF (_Need = 'scorer' AND myscorer = 0) OR (_Need <> 'scorer' AND mypicker = 0) THEN
        SET _Code = 118193; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, _Code);
    IF _Code <> 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT o.`Cancelled` INTO mycancel FROM `tmpEventOcc` o LIMIT 1;
    IF mycancel = 1 THEN
        SET _Code = 118204;
    END IF;
END $$

DELIMITER ;
