import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import path from 'path';
import { errorMiddleware } from './middlewares/error.middleware';
import routes from './routes';

const app = express();

// Derrière un reverse proxy (nginx en Docker) : nombre de proxys à faire confiance,
// pour que req.ip / le rate-limit utilisent l'IP réelle du client (X-Forwarded-For)
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isNaN(hops) ? process.env.TRUST_PROXY : hops);
}

// CORS : accepte une liste d'origines séparées par des virgules
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',').map(o => o.trim());

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) cb(null, true);
    else cb(new Error(`CORS bloqué pour : ${origin}`));
  },
  credentials: true,
}));
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
// Journal des requêtes, sauf en test où il noierait la sortie de Jest
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

// Fichiers statiques (avatars, documents)
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

app.get('/health', (_, res) => res.json({ status: 'ok', service: 'MediCare API', version: '1.0.0' }));
app.use('/api/v1', routes);
app.use(errorMiddleware);

export default app;
