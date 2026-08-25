import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1),
  DB_SSL: z.string().default('false').transform(v => v === 'true'),
  AUTH_MODE: z.enum(['development', 'supabase']).default('development'),
  DEV_JWT_SECRET: z.string().min(32),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_JWT_AUDIENCE: z.string().default('authenticated'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default('report-media'),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  AWS_REGION: z.string().default('ap-south-1'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  SNS_ENABLED: z.string().default('false').transform(v => v === 'true'),
  SNS_SENDER_ID: z.string().max(11).optional(),
  SNS_SMS_TYPE: z.enum(['Transactional', 'Promotional']).default('Transactional'),
  SNS_MAX_PRICE_USD: z.coerce.number().positive().default(0.05),
  SNS_INDIA_ENTITY_ID: z.string().optional(),
  SNS_INDIA_TEMPLATE_ID: z.string().optional(),
  ML_API_URL: z.string().url().default('http://localhost:8000'),
  ALERT_RADIUS_KM: z.coerce.number().positive().default(10)
});

export const config = schema.parse(process.env);
