CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY, email text UNIQUE NOT NULL,
  phone_e164 text UNIQUE,
  role text NOT NULL DEFAULT 'user' CHECK(role IN ('user','responder','admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS animal_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_id uuid NOT NULL REFERENCES profiles(id),
  animal_type text NOT NULL, description text NOT NULL,
  severity text NOT NULL CHECK(severity IN ('low','medium','high','critical')),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','verified','resolved','rejected')),
  location geography(Point,4326) NOT NULL, accuracy_meters real,
  occurred_at timestamptz NOT NULL, ml_prediction jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS animal_reports_location_idx ON animal_reports USING gist(location);
CREATE INDEX IF NOT EXISTS animal_reports_status_idx ON animal_reports(status,created_at DESC);
CREATE TABLE IF NOT EXISTS report_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), report_id uuid NOT NULL REFERENCES animal_reports(id) ON DELETE CASCADE,
  storage_path text NOT NULL, media_type text NOT NULL CHECK(media_type IN ('image','video')), created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS report_updates (
  id bigserial PRIMARY KEY, report_id uuid NOT NULL REFERENCES animal_reports(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id), status text NOT NULL, note text, created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS device_tokens (
  id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  token text UNIQUE NOT NULL, platform text NOT NULL, updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS alert_preferences (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE, location geography(Point,4326) NOT NULL,
  radius_km real NOT NULL DEFAULT 10 CHECK(radius_km BETWEEN .1 AND 100), animal_types text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true, sms_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alert_preferences_location_idx ON alert_preferences USING gist(location);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id bigserial PRIMARY KEY, report_id uuid NOT NULL REFERENCES animal_reports(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK(channel IN ('fcm','sms')), provider_message_id text,
  status text NOT NULL CHECK(status IN ('sent','failed','skipped')),
  error text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_deliveries_report_idx ON notification_deliveries(report_id,created_at DESC);

-- Safe upgrades for databases created with an older version of this file.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone_e164 text UNIQUE;
ALTER TABLE alert_preferences ADD COLUMN IF NOT EXISTS sms_enabled boolean NOT NULL DEFAULT false;
