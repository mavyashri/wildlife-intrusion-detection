import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { routes } from './routes.js';
import { errorHandler } from './errors.js';

export const app = express();
app.use(helmet());
app.use(cors({ origin: false }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('combined'));
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8' }));
app.use('/api/v1', routes);
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

