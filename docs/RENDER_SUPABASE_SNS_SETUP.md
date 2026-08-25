# Render + Supabase + Amazon SNS setup

## 1. Supabase

1. Create a Supabase project in the nearest region.
2. In SQL Editor run `db/001_init.sql`, then `supabase/storage.sql`.
3. In **Project Settings → Database**, copy the transaction-pooler URI. Replace `[YOUR-PASSWORD]` and use it as `DATABASE_URL`.
4. Copy the project URL and service-role key from **Project Settings → API**. The service-role key is backend-only.
5. Enable the desired sign-in provider under **Authentication → Providers**. Email/password is sufficient initially.

Use the pooler URI on Render. Direct IPv6 database connections may not work from every hosting network. Keep `DB_SSL=true`.

## 2. Firebase push notifications

1. Add the Android app in Firebase and place `google-services.json` in the Android app module.
2. Enable the Google Services Gradle plugin and add Firebase Messaging.
3. Generate a Firebase Admin service-account JSON.
4. Minify the whole JSON to one line and save it in Render as `FIREBASE_SERVICE_ACCOUNT_JSON`.

FCM should be the default alert channel. It is not replaced by SNS SMS.

## 3. Amazon SNS SMS

1. In AWS IAM create a user/role restricted to `sns:Publish`. For Render, create an access key for that restricted IAM user.
2. In AWS End User Messaging/SNS, leave the SMS sandbox or verify destination numbers while testing.
3. Set an account monthly SMS spending limit and delivery-status logging.
4. For India, complete DLT/TRAI registration and obtain the Entity ID, approved Template ID, and Sender ID. The exact SMS text must match the approved template.
5. Configure the Render variables listed below, test with one opted-in phone, then set `SNS_ENABLED=true`.

Minimal IAM policy (restrict further using AWS conditions supported by your account):

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "sns:Publish",
    "Resource": "*"
  }]
}
```

The API sends SMS only when a responder/admin changes a `high` or `critical` report to `verified`, and only to nearby users who explicitly enabled SMS and stored an E.164 number.

## 4. Render deployment

1. Push this repository to a private GitHub repository.
2. In Render choose **New → Blueprint** and select the repository. Render reads `render.yaml`.
3. Enter all secret variables when prompted.
4. Deploy and verify `https://YOUR-SERVICE.onrender.com/api/v1/health` returns `status: ok`.
5. Initially leave `SNS_ENABLED=false`. Turn it on only after AWS SMS is production-ready.

Required Render secrets:

```text
DATABASE_URL=Supabase transaction pooler URI
SUPABASE_URL=https://PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=server-only secret
FIREBASE_SERVICE_ACCOUNT_JSON=one-line JSON
AWS_ACCESS_KEY_ID=restricted IAM access key
AWS_SECRET_ACCESS_KEY=restricted IAM secret
SNS_SENDER_ID=approved sender ID
SNS_INDIA_ENTITY_ID=DLT entity ID
SNS_INDIA_TEMPLATE_ID=DLT template ID
```

Never prefix `DATABASE_URL` with quotes in Render. Never add `.env`, AWS credentials, the service-role key, or Firebase service JSON to Git or the Android APK.

## 5. Android wiring

Set the release base URL to `https://YOUR-SERVICE.onrender.com/`. Supabase Auth runs in the Android app and its current access token is returned by the callback passed to `NetworkModule.api`.

Typical flow:

1. Sign in with Supabase Auth.
2. Create `AnimalAlertApi` with the current session access token.
3. Request location and notification runtime permissions.
4. Save alert preferences; request explicit consent before setting `smsEnabled=true`.
5. Obtain the FCM token and call `/devices/token` after login and whenever it refreshes.
6. Create a report.
7. Request a signed upload URL, upload the image directly to Supabase, and attach its storage path to the report.

For release builds do not enable cleartext HTTP. Add the Render hostname to the Android configuration rather than hard-coding secrets. Amazon credentials and Supabase service-role credentials never belong in the mobile app.

## 6. Role setup and test

New accounts are ordinary users. Promote only trusted authority accounts using Supabase SQL Editor:

```sql
UPDATE public.profiles SET role='responder' WHERE email='authority@example.com';
```

Test in this order: Supabase login, API health, create report, nearby search, FCM push, responder verification, then a single SNS SMS. Check `notification_deliveries` and AWS delivery logs after each SMS test.
