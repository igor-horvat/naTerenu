USE `naTerenu`;
DROP PROCEDURE IF EXISTS `OibCheck`;
DELIMITER $$
CREATE PROCEDURE `OibCheck`(
    IN  _Oib   VARCHAR(20),
    OUT _Valid TINYINT UNSIGNED
)
MyProc:BEGIN
    -- The OIB checksum (ISO 7064, MOD 11,10), THE SAME ALGORITHM as common/validation/oib.ts
    -- (jest checks both sides against the same examples): 11 digits; carry 10; for each of the
    -- first ten digits: carry = (carry + digit) mod 10, 0 -> 10, then carry = (carry * 2) mod 11;
    -- the control digit is (11 - carry) mod 10. Used by AdminClubCreate now, by the club
    -- request (task 07) and the members' import (tasks 08-09) later. Internal: selects nothing.
    DECLARE myi INT DEFAULT 1;
    DECLARE mycarry INT DEFAULT 10;
    SET _Valid = 0;
    IF IFNULL(_Oib, '') NOT REGEXP '^[0-9]{11}$' THEN
        LEAVE MyProc;
    END IF;
    WHILE myi <= 10 DO
        SET mycarry = (mycarry + CAST(SUBSTRING(_Oib, myi, 1) AS UNSIGNED)) MOD 10;
        IF mycarry = 0 THEN
            SET mycarry = 10;
        END IF;
        SET mycarry = (mycarry * 2) MOD 11;
        SET myi = myi + 1;
    END WHILE;
    IF (11 - mycarry) MOD 10 = CAST(SUBSTRING(_Oib, 11, 1) AS UNSIGNED) THEN
        SET _Valid = 1;
    END IF;
END $$

DELIMITER ;
