import admin from 'firebase-admin';
import { config } from './config.js';
import { query } from './db.js';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';

let messaging;
const sns = config.SNS_ENABLED ? new SNSClient({ region: config.AWS_REGION }) : null;
if (config.FIREBASE_SERVICE_ACCOUNT_JSON) {
  const credential = admin.credential.cert(JSON.parse(config.FIREBASE_SERVICE_ACCOUNT_JSON));
  const app = admin.apps[0] || admin.initializeApp({ credential });
  messaging = admin.messaging(app);
}

export async function notifyNearby(report) {
  const { rows } = await query(`
    SELECT DISTINCT d.token
    FROM device_tokens d
    JOIN alert_preferences p ON p.user_id = d.user_id
    WHERE d.user_id <> $1
      AND p.enabled = true
      AND (cardinality(p.animal_types) = 0 OR $2 = ANY(p.animal_types))
      AND ST_DWithin(p.location, ST_SetSRID(ST_MakePoint($3,$4),4326)::geography, p.radius_km * 1000)
  `, [report.reporter_id, report.animal_type, report.longitude, report.latitude]);
  if (!messaging || rows.length === 0) return { sent: 0, configured: Boolean(messaging) };
  const result = await messaging.sendEachForMulticast({
    tokens: rows.map(row => row.token),
    notification: { title: `${report.severity.toUpperCase()} animal alert`, body: `${report.animal_type} reported nearby` },
    data: { reportId: report.id }
  });
  return { sent: result.successCount, failed: result.failureCount, configured: true };
}

export async function sendVerifiedEmergencySms(report) {
  if (!sns || !['high', 'critical'].includes(report.severity) || report.status !== 'verified') {
    return { sent: 0, configured: Boolean(sns) };
  }
  const { rows } = await query(`
    SELECT p.user_id,pf.phone_e164
    FROM alert_preferences p JOIN profiles pf ON pf.id=p.user_id
    WHERE p.enabled=true AND p.sms_enabled=true AND pf.phone_e164 IS NOT NULL
      AND p.user_id <> $1
      AND (cardinality(p.animal_types)=0 OR $2=ANY(p.animal_types))
      AND ST_DWithin(p.location,ST_SetSRID(ST_MakePoint($3,$4),4326)::geography,p.radius_km*1000)
  `, [report.reporter_id, report.animal_type, report.longitude, report.latitude]);
  const attributes = {
    'AWS.SNS.SMS.SMSType': { DataType: 'String', StringValue: config.SNS_SMS_TYPE },
    'AWS.SNS.SMS.MaxPrice': { DataType: 'Number', StringValue: String(config.SNS_MAX_PRICE_USD) }
  };
  if (config.SNS_SENDER_ID) attributes['AWS.SNS.SMS.SenderID'] = { DataType: 'String', StringValue: config.SNS_SENDER_ID };
  if (config.SNS_INDIA_ENTITY_ID) attributes['AWS.MM.SMS.EntityId'] = { DataType: 'String', StringValue: config.SNS_INDIA_ENTITY_ID };
  if (config.SNS_INDIA_TEMPLATE_ID) attributes['AWS.MM.SMS.TemplateId'] = { DataType: 'String', StringValue: config.SNS_INDIA_TEMPLATE_ID };
  const message = `VERIFIED ANIMAL ALERT: ${report.animal_type} reported nearby. Severity: ${report.severity}. Open Animal Alert for location and safety instructions.`;
  let sent = 0, failed = 0;
  for (const recipient of rows) {
    try {
      const result = await sns.send(new PublishCommand({ PhoneNumber: recipient.phone_e164, Message: message, MessageAttributes: attributes }));
      await query(`INSERT INTO notification_deliveries(report_id,user_id,channel,provider_message_id,status) VALUES($1,$2,'sms',$3,'sent')`, [report.id, recipient.user_id, result.MessageId]);
      sent++;
    } catch (error) {
      await query(`INSERT INTO notification_deliveries(report_id,user_id,channel,status,error) VALUES($1,$2,'sms','failed',$3)`, [report.id, recipient.user_id, String(error.message).slice(0,500)]);
      failed++;
    }
  }
  return { sent, failed, configured: true };
}
