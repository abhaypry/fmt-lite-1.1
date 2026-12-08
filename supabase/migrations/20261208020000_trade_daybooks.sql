-- Future transactions work as in FMT Pro:
--  * every exchange has its own day book per transaction kind (1321 NCDEX CLIENT TRANSACTION,
--    1322 MCX CLIENT TRANSACTION, 1332 MCX EXCHANGE TRANSACTION ...) — DYBK_PARM.EXCN_CODE
--  * a client / exchange transaction line has a Seller and a Buyer; it is stored as one
--    DTRN_DATA row per party, PT_CODE1 = the other party, SR_NO = the line number of the day.
ALTER TABLE DYBK_PARM ADD COLUMN IF NOT EXISTS EXCN_CODE TEXT;
ALTER TABLE DTRN_DATA ADD COLUMN IF NOT EXISTS PT_CODE1 TEXT;
ALTER TABLE DTRN_DATA ADD COLUMN IF NOT EXISTS SR_NO INTEGER;
