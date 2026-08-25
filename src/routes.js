import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { authenticate, createDevelopmentToken, requireRole } from './auth.js';
import { config } from './config.js';
import { query } from './db.js';
import { ApiError } from './errors.js';
import { notifyNearby, sendVerifiedEmergencySms } from './notifications.js';
import { nearbySchema, reportSchema, updateReportSchema } from './validation.js';
import { createClient } from '@supabase/supabase-js';

export const routes = Router();

routes.get('/health', async (_req, res) => {
  await query('SELECT 1');
  res.json({ status: 'ok', service: 'animal-alert-api' });
});

routes.post('/auth/dev-token', async (req, res, next) => {
  try {
    if (config.AUTH_MODE !== 'development') throw new ApiError(404, 'Not found');
    const id = req.body.id || randomUUID();
    const token = await createDevelopmentToken({ id, email: req.body.email || 'developer@example.com', role: req.body.role });
    await query(`INSERT INTO profiles(id,email,role) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email`, [id, req.body.email || 'developer@example.com', req.body.role || 'user']);
    res.json({ token, userId: id });
  } catch (e) { next(e); }
});

routes.use(authenticate);
routes.use(async (req, _res, next) => {
  try {
    await query(`INSERT INTO profiles(id,email,role) VALUES($1,$2,$3)
      ON CONFLICT(id) DO UPDATE SET email=COALESCE(EXCLUDED.email,profiles.email)`,
      [req.user.id, req.user.email || `${req.user.id}@unknown.local`, ['user','responder','admin'].includes(req.user.role) ? req.user.role : 'user']);
    next();
  } catch (e) { next(e); }
});

routes.post('/media/upload-url', async (req, res, next) => {
  try {
    if (!config.SUPABASE_URL || !config.SUPABASE_SERVICE_ROLE_KEY) throw new ApiError(503, 'Supabase Storage is not configured');
    const extension = String(req.body.extension || '').toLowerCase();
    if (!['jpg','jpeg','png','webp','mp4'].includes(extension)) throw new ApiError(400, 'Unsupported extension');
    const path = `${req.user.id}/${randomUUID()}.${extension}`;
    const supabase = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const { data, error } = await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).createSignedUploadUrl(path);
    if (error) throw new ApiError(502, 'Could not create upload URL');
    res.json({ path, token: data.token, signedUrl: data.signedUrl });
  } catch (e) { next(e); }
});

routes.post('/reports/:id/media', async (req, res, next) => {
  try {
    if (!req.body.storagePath || !['image','video'].includes(req.body.mediaType)) throw new ApiError(400, 'storagePath and valid mediaType required');
    const ownership = await query('SELECT 1 FROM animal_reports WHERE id=$1 AND (reporter_id=$2 OR $3 IN (\'responder\',\'admin\'))', [req.params.id, req.user.id, req.user.role]);
    if (!ownership.rowCount) throw new ApiError(404, 'Report not found');
    const result = await query('INSERT INTO report_media(report_id,storage_path,media_type) VALUES($1,$2,$3) RETURNING *', [req.params.id, req.body.storagePath, req.body.mediaType]);
    res.status(201).json(result.rows[0]);
  } catch (e) { next(e); }
});

routes.post('/reports', async (req, res, next) => {
  try {
    const data = reportSchema.parse(req.body);
    const { rows } = await query(`
      INSERT INTO animal_reports(reporter_id,animal_type,description,severity,occurred_at,location,accuracy_meters)
      VALUES($1,$2,$3,$4,COALESCE($5::timestamptz,now()),ST_SetSRID(ST_MakePoint($6,$7),4326)::geography,$8)
      RETURNING id,reporter_id,animal_type,description,severity,status,occurred_at,created_at,
        ST_Y(location::geometry) latitude,ST_X(location::geometry) longitude
    `, [req.user.id, data.animalType, data.description, data.severity, data.occurredAt, data.longitude, data.latitude, data.accuracyMeters]);
    const report = rows[0];
    notifyNearby(report).catch(error => console.error('Notification error', error));
    res.status(201).json(report);
  } catch (e) { next(e); }
});

routes.get('/reports', async (req, res, next) => {
  try {
    const data = nearbySchema.parse(req.query);
    const { rows } = await query(`
      SELECT id,animal_type,description,severity,status,occurred_at,created_at,
        ST_Y(location::geometry) latitude,ST_X(location::geometry) longitude,
        ROUND((ST_Distance(location,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography)/1000)::numeric,2) distance_km
      FROM animal_reports
      WHERE status <> 'rejected' AND ST_DWithin(location,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,$3*1000)
      ORDER BY distance_km,created_at DESC LIMIT $4
    `, [data.lng, data.lat, data.radius, data.limit]);
    res.json({ items: rows });
  } catch (e) { next(e); }
});

routes.get('/reports/:id', async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT r.*,ST_Y(location::geometry) latitude,ST_X(location::geometry) longitude,
      COALESCE(json_agg(m.*) FILTER (WHERE m.id IS NOT NULL),'[]') media
      FROM animal_reports r LEFT JOIN report_media m ON m.report_id=r.id WHERE r.id=$1 GROUP BY r.id`, [req.params.id]);
    if (!rows[0]) throw new ApiError(404, 'Report not found');
    res.json(rows[0]);
  } catch (e) { next(e); }
});

routes.patch('/reports/:id', requireRole('responder', 'admin'), async (req, res, next) => {
  try {
    const data = updateReportSchema.parse(req.body);
    const client = await (await import('./db.js')).pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`UPDATE animal_reports SET status=$1,updated_at=now() WHERE id=$2 RETURNING *,
        ST_Y(location::geometry) latitude,ST_X(location::geometry) longitude`, [data.status, req.params.id]);
      if (!result.rows[0]) throw new ApiError(404, 'Report not found');
      await client.query('INSERT INTO report_updates(report_id,user_id,status,note) VALUES($1,$2,$3,$4)', [req.params.id, req.user.id, data.status, data.note]);
      await client.query('COMMIT');
      const updated = result.rows[0];
      const sms = data.status === 'verified' ? await sendVerifiedEmergencySms(updated) : { sent: 0 };
      res.json({ report: updated, sms });
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  } catch (e) { next(e); }
});

routes.post('/devices/token', async (req, res, next) => {
  try {
    if (typeof req.body.token !== 'string' || req.body.token.length < 20) throw new ApiError(400, 'Valid FCM token required');
    await query(`INSERT INTO device_tokens(user_id,token,platform) VALUES($1,$2,'android')
      ON CONFLICT(token) DO UPDATE SET user_id=EXCLUDED.user_id,updated_at=now()`, [req.user.id, req.body.token]);
    res.status(204).end();
  } catch (e) { next(e); }
});

routes.put('/alert-preferences', async (req, res, next) => {
  try {
    const { latitude, longitude, radiusKm = 10, animalTypes = [], enabled = true, smsEnabled = false, phoneE164 } = req.body;
    if (![latitude, longitude].every(Number.isFinite) || radiusKm < 0.1 || radiusKm > 100) throw new ApiError(400, 'Invalid preferences');
    if (smsEnabled && !/^\+[1-9]\d{7,14}$/.test(phoneE164 || '')) throw new ApiError(400, 'SMS requires an E.164 phone number such as +919876543210');
    if (phoneE164) await query('UPDATE profiles SET phone_e164=$1 WHERE id=$2', [phoneE164, req.user.id]);
    await query(`INSERT INTO alert_preferences(user_id,location,radius_km,animal_types,enabled)
      VALUES($1,ST_SetSRID(ST_MakePoint($2,$3),4326)::geography,$4,$5,$6)
      ON CONFLICT(user_id) DO UPDATE SET location=EXCLUDED.location,radius_km=EXCLUDED.radius_km,animal_types=EXCLUDED.animal_types,enabled=EXCLUDED.enabled,sms_enabled=$7,updated_at=now()`,
      [req.user.id, longitude, latitude, radiusKm, animalTypes, enabled, smsEnabled]);
    await query('UPDATE alert_preferences SET sms_enabled=$1 WHERE user_id=$2', [smsEnabled, req.user.id]);
    res.status(204).end();
  } catch (e) { next(e); }
});

routes.post('/reports/:id/predict', async (req, res, next) => {
  try {
    if (!req.body.imageUrl) throw new ApiError(400, 'imageUrl required');
    const response = await fetch(`${config.ML_API_URL}/predict-url`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image_url: req.body.imageUrl }) });
    if (!response.ok) throw new ApiError(502, 'Prediction service failed');
    const prediction = await response.json();
    await query('UPDATE animal_reports SET ml_prediction=$1 WHERE id=$2', [prediction, req.params.id]);
    res.json(prediction);
  } catch (e) { next(e); }
});
