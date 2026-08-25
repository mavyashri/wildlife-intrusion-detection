import test from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_URL ||= 'postgresql://unused:unused@localhost/unused';
process.env.DEV_JWT_SECRET ||= 'development-secret-must-be-32-characters-long';
const { reportSchema, nearbySchema } = await import('../src/validation.js');

test('accepts a valid animal report', () => {
  const value = reportSchema.parse({ animalType: 'leopard', description: 'Seen near the road', latitude: 12.9, longitude: 77.5 });
  assert.equal(value.severity, 'medium');
});
test('rejects invalid coordinates', () => {
  assert.throws(() => reportSchema.parse({ animalType: 'tiger', description: 'Test report', latitude: 120, longitude: 20 }));
});
test('limits nearby radius', () => {
  assert.throws(() => nearbySchema.parse({ lat: 10, lng: 20, radius: 101 }));
});

