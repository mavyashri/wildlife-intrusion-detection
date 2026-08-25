# Animal Alert — complete setup and deployment guide

Animal Alert is a Kotlin Android application backed by a Node.js/Express API. Supabase provides authentication, PostgreSQL/PostGIS and private media storage; Firebase Cloud Messaging (FCM) provides normal app notifications; Amazon SNS provides opted-in emergency SMS; Render hosts the API.

This is the main setup document. Follow the sections in order for a first deployment.

> Safety and cost: a user-submitted sighting must not directly trigger emergency SMS. The backend sends SNS SMS only after a trusted responder/admin verifies a `high` or `critical` report. FCM should remain the normal notification channel. ML results are advisory and require human review.

## 1. System architecture

```text
Android app (Kotlin)
   │ HTTPS + JSON + Supabase access token
   ▼
Render: Node.js/Express API
   ├── Supabase Auth: registration/login/JWT
   ├── Supabase PostgreSQL + PostGIS: reports and nearby searches
   ├── Supabase Storage: private images/videos
   ├── Firebase Admin/FCM: free app push notifications
   ├── Amazon SNS: verified emergency SMS
   └── Optional FastAPI/PyTorch service: animal prediction
```

Notification workflow:

```text
User creates report → nearby users receive FCM push
                         │
Trusted responder verifies high/critical report
                         └── opted-in nearby users receive SNS SMS
```

## 2. Repository contents

| Path | Purpose |
|---|---|
| `src/` | Express API, authentication, notifications and validation |
| `db/001_init.sql` | PostgreSQL/PostGIS schema and upgrade statements |
| `supabase/storage.sql` | Private media bucket configuration |
| `android/` | Kotlin Retrofit, token interceptor and FCM examples |
| `ml/` | Optional FastAPI inference and MobileNet training pipeline |
| `render.yaml` | Render Blueprint configuration |
| `docker-compose.yml` | Operating-system-independent local stack |
| `.env.example` | Complete environment-variable template |

## 3. Accounts and software required

Create GitHub, Supabase, Firebase, AWS and Render accounts. For local development install Git, Node.js 22+, Docker Desktop, Android Studio and optionally Python 3.12 for ML.

## 4. Prepare this repository locally

```bash
cd "Animal Alert"
cp .env.example .env
npm install
npm test
```

Never commit `.env`; it is already ignored. `.env.example` contains names only and may be committed.

### Local Docker mode

In `.env` keep:

```dotenv
DATABASE_URL=postgresql://animal:animal@db:5432/animal_alert
DB_SSL=false
AUTH_MODE=development
DEV_JWT_SECRET=replace-with-at-least-32-characters
SNS_ENABLED=false
```

Run:

```bash
docker compose up --build
```

Local addresses:

- API: `http://localhost:8080/api/v1`
- API health: `http://localhost:8080/api/v1/health`
- ML health: `http://localhost:8000/health`
- Android emulator base URL: `http://10.0.2.2:8080/`

Stop with `Ctrl+C`, then `docker compose down`. Do not use `docker compose down -v` unless you intentionally want to delete the local database volume.

## 5. Configure Supabase

### 5.1 Create the project

1. Create a project in the region nearest your users and Render service.
2. Generate and securely store a strong database password.
3. Wait for provisioning to finish.

### 5.2 Create the database and storage

1. Open **SQL Editor**.
2. Copy and run all of `db/001_init.sql`.
3. Copy and run all of `supabase/storage.sql`.
4. Confirm the `report-media` bucket is private under **Storage**.

The database script enables PostGIS and creates profiles, reports, media, status history, FCM device tokens, alert preferences, notification delivery logs and geographic indexes. The Storage script creates a private bucket with a 10 MB object limit and approved MIME types.

The SQL includes safe column upgrades for this version. Back up production data before future migrations.

### 5.3 Obtain backend values

From Supabase settings copy:

- Project URL → `SUPABASE_URL`
- Service-role key → `SUPABASE_SERVICE_ROLE_KEY`
- Transaction-pooler URI → `DATABASE_URL`

Replace the URI password placeholder with the URL-encoded database password. Use the transaction pooler on Render and `DB_SSL=true`. Do not use the public `anon` key as the service-role key.

The service-role key and database URI are server secrets. Never place them in Kotlin, `BuildConfig`, screenshots or Git.

### 5.4 Configure authentication

1. Open **Authentication → Providers**.
2. Enable Email/Password initially.
3. Configure site/redirect URLs if email confirmation or OAuth is enabled.
4. Create a normal test account from Android.

Production uses `AUTH_MODE=supabase`. The API validates the Android session token against Supabase and creates the user's `profiles` record on the first authenticated API request.

## 6. Configure Firebase Cloud Messaging

### 6.1 Android Firebase setup

1. Create/reuse a Firebase project.
2. Add an Android app with the exact package/application ID.
3. Download `google-services.json` into `app/google-services.json`.
4. Enable the Google Services Gradle plugin.
5. Add Firebase Messaging, Retrofit, Gson and OkHttp using current stable versions.

Example dependencies:

```kotlin
implementation(platform("com.google.firebase:firebase-bom:CURRENT_VERSION"))
implementation("com.google.firebase:firebase-messaging")
implementation("com.squareup.retrofit2:retrofit:CURRENT_VERSION")
implementation("com.squareup.retrofit2:converter-gson:CURRENT_VERSION")
implementation("com.squareup.okhttp3:okhttp:CURRENT_VERSION")
```

Replace `CURRENT_VERSION` using Android Studio/Firebase recommendations.

### 6.2 Firebase Admin for Render

1. Open **Firebase Project Settings → Service accounts**.
2. Generate a new private key.
3. Securely store the downloaded JSON.
4. Convert the complete JSON into one line.
5. Save it in Render as `FIREBASE_SERVICE_ACCOUNT_JSON`.

Never place the Admin JSON in Android. `google-services.json` is not the Admin private key.

## 7. Configure Amazon SNS SMS

SMS is paid. Keep it disabled until AWS and regulatory setup is complete.

### 7.1 IAM permission

Create a dedicated IAM user for Render with only SNS publishing permission. Never use AWS root or administrator keys.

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

Create one access key for this user and store it only in Render.

### 7.2 SMS account setup

1. Select the SNS region, normally `ap-south-1` here.
2. Check whether the account is in the SMS sandbox.
3. Verify one test destination while sandboxed.
4. Configure a low monthly SMS spending limit and CloudWatch delivery logs.
5. Use `Transactional` messages for verified safety alerts.
6. Request production access only after compliance and application testing.

### 7.3 India DLT/TRAI setup

For Indian recipients, complete the required DLT registration and obtain:

- Entity/Principal Entity ID
- Approved Sender ID
- Approved Template ID
- Exact approved SMS content

The message text in `src/notifications.js` must match the approved template. Update it before enabling SMS. Phone numbers must use E.164 format such as `+919876543210`.

```dotenv
SNS_SENDER_ID=approved-sender-id
SNS_INDIA_ENTITY_ID=approved-entity-id
SNS_INDIA_TEMPLATE_ID=approved-template-id
```

## 8. Push the repository to GitHub

```bash
git status
git add .
git status
git commit -m "Configure Animal Alert backend"
git push
```

Before committing, ensure `.env`, Firebase Admin JSON, AWS credential files and database passwords are not staged. Keep the repository private during development.

## 9. Deploy on Render

### 9.1 Create the service

1. Select **New → Blueprint** in Render.
2. Connect GitHub and select this repository.
3. Render reads `render.yaml` and creates `animal-alert-api`.
4. Enter all secret variables when requested.
5. Deploy and inspect the logs.

The Docker startup runs the database migration before starting the API.

### 9.2 Render variables

```dotenv
NODE_ENV=production
PORT=8080
DB_SSL=true
AUTH_MODE=supabase
DATABASE_URL=Supabase-transaction-pooler-URI
DEV_JWT_SECRET=random-secret-at-least-32-characters
SUPABASE_URL=https://PROJECT.supabase.co
SUPABASE_JWT_AUDIENCE=authenticated
SUPABASE_SERVICE_ROLE_KEY=server-only-service-role-key
SUPABASE_STORAGE_BUCKET=report-media
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=restricted-IAM-access-key
AWS_SECRET_ACCESS_KEY=restricted-IAM-secret
SNS_ENABLED=false
SNS_SMS_TYPE=Transactional
SNS_MAX_PRICE_USD=0.05
SNS_SENDER_ID=
SNS_INDIA_ENTITY_ID=
SNS_INDIA_TEMPLATE_ID=
ML_API_URL=https://YOUR-OPTIONAL-ML-SERVICE
```

Do not wrap Render values in extra quotes. `DEV_JWT_SECRET` is still required by configuration validation even though production authentication uses Supabase.

If ML is not deployed, the main API continues to work; only the prediction endpoint fails.

### 9.3 Verify Render

Open:

```text
https://YOUR-RENDER-SERVICE.onrender.com/api/v1/health
```

Expected:

```json
{"status":"ok","service":"animal-alert-api"}
```

If it fails, inspect Render logs and check the database URI/password, `DB_SSL=true`, one-line Firebase JSON and required variables. Free Render services sleep while idle, so the first request may be slow. Use always-on hosting before treating this as an emergency system.

## 10. Connect the Android application

The `android/` directory contains integration examples, not a complete UI project. Copy/adapt:

- `AnimalAlertApi.kt`
- `AuthInterceptor.kt`
- `NetworkModule.kt`
- `AnimalAlertMessagingService.kt`
- `AndroidManifest.snippet.xml`

### 10.1 Base URL and authentication

```text
Local emulator: http://10.0.2.2:8080/
Release: https://YOUR-RENDER-SERVICE.onrender.com/
```

Release builds must use HTTPS. Sign in with the Supabase Android client, retrieve the current session access token, and provide it to `NetworkModule.api`:

```kotlin
val api = NetworkModule.api(BuildConfig.API_BASE_URL) {
    currentSupabaseAccessToken()
}
```

The backend URL is not secret. The service-role key, database URI, Firebase Admin JSON and AWS keys must never enter the APK.

### 10.2 Permissions and FCM

Merge `AndroidManifest.snippet.xml` into the real manifest. Request location and notification permissions at runtime. Request camera/media permission only if required.

After login:

1. Obtain the FCM registration token.
2. POST it to `/api/v1/devices/token`.
3. Send replacements from `FirebaseMessagingService.onNewToken`.
4. Create Android notification channels.
5. Deep-link the notification `reportId` to report details.

Replace the example `ApiHolder` with Hilt/Koin or the app's dependency container in production.

### 10.3 Preferences and SMS consent

Call `PUT /api/v1/alert-preferences`:

```json
{
  "latitude": 12.9716,
  "longitude": 77.5946,
  "radiusKm": 10,
  "animalTypes": ["leopard", "elephant"],
  "enabled": true,
  "smsEnabled": true,
  "phoneE164": "+919876543210"
}
```

Never preselect SMS consent. Provide a clear disable option. The phone number may be omitted when SMS is disabled.

### 10.4 Report and media flow

1. Create a report with `POST /api/v1/reports`.
2. Request a signed upload from `POST /api/v1/media/upload-url`.
3. Upload the image directly to the returned Supabase URL/token.
4. Attach the returned storage path with `POST /api/v1/reports/:id/media`.
5. Store the stable path, not an expiring signed URL.

Compress large images, remove unnecessary EXIF location metadata and show upload progress.

## 11. Create responder/admin accounts

New users have the `user` role. After a trusted user makes one authenticated API request, promote the account in Supabase SQL Editor:

```sql
UPDATE public.profiles
SET role='responder'
WHERE email='authority@example.com';
```

Use `admin` sparingly. Android may hide verification controls from normal users, but backend authorization is the security boundary.

## 12. Enable and test SNS safely

Keep `SNS_ENABLED=false` through earlier tests. Then:

1. Verify one phone in the AWS sandbox.
2. Opt that account into SMS.
3. Create a nearby `high` report from another account.
4. Sign in as the responder.
5. `PATCH /api/v1/reports/:id` to status `verified`.
6. Confirm exactly one SMS arrives.
7. Check `notification_deliveries` in Supabase and AWS delivery logs.
8. Check actual cost and template compliance.
9. Obtain production access, then set Render `SNS_ENABLED=true`.

Only the backend contacts AWS.

## 13. API reference

All routes except health and the local development-token endpoint require a bearer token.

| Method and endpoint | Permission | Purpose |
|---|---|---|
| `GET /api/v1/health` | Public | API/database health |
| `POST /api/v1/auth/dev-token` | Local only | Development token |
| `POST /api/v1/reports` | User | Create report and initiate FCM |
| `GET /api/v1/reports?lat=&lng=&radius=` | User | Nearby reports in km |
| `GET /api/v1/reports/:id` | User | Report and media |
| `PATCH /api/v1/reports/:id` | Responder/admin | Status update; verified emergencies may send SMS |
| `POST /api/v1/media/upload-url` | User | Signed private upload |
| `POST /api/v1/reports/:id/media` | Owner/responder/admin | Attach media |
| `POST /api/v1/devices/token` | User | Register FCM token |
| `PUT /api/v1/alert-preferences` | User | Radius/species/channel preferences |
| `POST /api/v1/reports/:id/predict` | User | Optional ML prediction |

## 14. End-to-end acceptance checklist

- [ ] Render health returns HTTP 200.
- [ ] Android registration/login works through Supabase.
- [ ] Invalid or expired bearer tokens receive 401.
- [ ] A user can create and retrieve a nearby report.
- [ ] A user can upload and attach a private image.
- [ ] A second nearby user receives FCM.
- [ ] A normal user cannot verify a report.
- [ ] A responder can verify and resolve reports.
- [ ] Low/medium or unverified reports do not send SMS.
- [ ] Opted-out/out-of-radius users do not receive SMS.
- [ ] One opted-in nearby test user receives verified emergency SMS.
- [ ] SMS result appears in `notification_deliveries`.
- [ ] No server secrets exist in the APK or Git history.

## 15. Environment reference

| Variable | Required | Purpose |
|---|---:|---|
| `NODE_ENV` | Yes | Runtime environment |
| `PORT` | Yes | API port |
| `DATABASE_URL` | Yes | PostgreSQL URI |
| `DB_SSL` | Yes | `true` for Supabase |
| `AUTH_MODE` | Yes | Local `development`, Render `supabase` |
| `DEV_JWT_SECRET` | Yes | At least 32 characters |
| `SUPABASE_URL` | Production | Project/JWKS URL |
| `SUPABASE_JWT_AUDIENCE` | Production | Normally `authenticated` |
| `SUPABASE_SERVICE_ROLE_KEY` | Media | Server-only Storage access |
| `SUPABASE_STORAGE_BUCKET` | Yes | `report-media` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | FCM | One-line Admin JSON |
| `AWS_REGION` | SNS | SNS region |
| `AWS_ACCESS_KEY_ID` | SNS | Restricted IAM key |
| `AWS_SECRET_ACCESS_KEY` | SNS | Restricted IAM secret |
| `SNS_ENABLED` | Yes | SMS kill switch |
| `SNS_SENDER_ID` | Conditional | Approved sender ID |
| `SNS_SMS_TYPE` | SNS | Transactional/Promotional |
| `SNS_MAX_PRICE_USD` | SNS | Per-message maximum |
| `SNS_INDIA_ENTITY_ID` | India | DLT entity ID |
| `SNS_INDIA_TEMPLATE_ID` | India | DLT template ID |
| `ML_API_URL` | Optional | Prediction service URL |

## 16. Optional ML

A dataset is training input; `animal_classifier.pt` is the trained model. Follow `ml/data/README.md`, collect licensed regional images and record source/license metadata.

```bash
cd ml
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python train.py --data data --epochs 15
```

This generates the model, labels and validation metrics under `ml/models/`. Evaluate per-class accuracy, unknown/non-animal images, night scenes, blur, occlusion and regional variation. Never trigger SNS directly from ML output.

## 17. Production operations

- Upgrade from sleeping hosting before relying on emergency delivery.
- Configure/test database backups and restore.
- Rotate secrets immediately if exposed.
- Enable AWS budgets, SNS limits and delivery logging.
- Monitor API errors, latency, FCM failures, SMS outcomes and costs.
- Add moderation, duplicate detection and abuse reporting.
- Remove invalid FCM tokens based on provider responses.
- Queue large notification fan-outs rather than sending them in one request.
- Restrict the ML URL downloader to approved Storage hosts.
- Minimize precise-location retention and publish a privacy policy.
- Provide notification/SMS opt-out and account/data deletion.
- Establish verification/escalation policy with wildlife authorities.
- Perform security, load and poor-network tests.

## 18. Troubleshooting

### Render health returns 500

Verify the pooler `DATABASE_URL`, URL-encoded password, `DB_SSL=true` and database migration. Read the first relevant Render log error.

### Android receives 401

Send the current Supabase access token, use `AUTH_MODE=supabase`, the correct project URL/audience and refresh expired sessions.

### Upload fails

Run `supabase/storage.sql`, confirm the private bucket name and service-role key, and check MIME type, extension and 10 MB limit.

### FCM fails

Check the Android package, `google-services.json`, notification permission, stored device token and Firebase Admin JSON.

### SNS fails

Check `SNS_ENABLED`, credentials/region, sandbox verification, spend limits, E.164 number, opt-in, report distance/species/severity/status and DLT fields. Inspect `notification_deliveries`, Render logs and AWS logs.

### First Render request is slow

This is expected when a free service wakes after inactivity. Use suitable always-on hosting for production alerts.

## 19. Security rules

- Never commit `.env` or private credential JSON.
- Never put server credentials in Android.
- Never use AWS root credentials.
- Never allow normal users to verify reports or trigger SMS.
- Never publish sensitive wildlife locations without policy approval.
- Never treat ML output as verified identification.
- Never mass-test SMS without consent and spending limits.

## 20. Commands

```bash
npm install
npm test
npm run db:migrate
npm run dev
docker compose up --build
npm audit --omit=dev
```

## License and data ownership

The project owner must choose a code license. Third-party datasets, pretrained weights, maps and images retain their own terms. Record source, license, region and reviewer for every training item and confirm redistribution/commercial-use rights before release.
