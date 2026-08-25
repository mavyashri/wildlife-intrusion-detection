import { z } from 'zod';

export const reportSchema = z.object({
  animalType: z.string().trim().min(2).max(80),
  description: z.string().trim().min(3).max(2000),
  latitude: z.number().gte(-90).lte(90),
  longitude: z.number().gte(-180).lte(180),
  accuracyMeters: z.number().nonnegative().max(10000).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  occurredAt: z.iso.datetime().optional()
});

export const updateReportSchema = z.object({
  status: z.enum(['open', 'verified', 'resolved', 'rejected']),
  note: z.string().max(1000).optional()
});

export const nearbySchema = z.object({
  lat: z.coerce.number().gte(-90).lte(90),
  lng: z.coerce.number().gte(-180).lte(180),
  radius: z.coerce.number().positive().max(100).default(10),
  limit: z.coerce.number().int().positive().max(100).default(50)
});

