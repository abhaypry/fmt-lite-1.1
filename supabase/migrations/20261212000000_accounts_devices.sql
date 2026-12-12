-- New accounts (sign-up) and the devices that use Sodabook.
-- A sign-up makes a USER_MAST row with STATUS 'P' (pending): it can log in only
-- once an administrator approves it (Utility → Users & Devices). Every login
-- records the device it came from; an administrator can sign a device out.
ALTER TABLE USER_MAST ADD COLUMN IF NOT EXISTS EMAIL TEXT;
ALTER TABLE USER_MAST ADD COLUMN IF NOT EXISTS MOBILE TEXT;
ALTER TABLE USER_MAST ADD COLUMN IF NOT EXISTS FIRM_NAME TEXT;
ALTER TABLE USER_MAST ADD COLUMN IF NOT EXISTS CREATED_AT TEXT;

CREATE TABLE IF NOT EXISTS USER_DEVC (
  DEVICE_ID TEXT, US_CODE TEXT, DEVICE_NAME TEXT, PLATFORM TEXT, USER_AGENT TEXT, IP_ADDR TEXT,
  FIRST_SEEN TEXT, LAST_SEEN TEXT, LOGINS INTEGER DEFAULT 0, REVOKED TEXT DEFAULT 'N',
  PRIMARY KEY (DEVICE_ID, US_CODE)
);

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
