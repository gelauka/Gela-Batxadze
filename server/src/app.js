import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { getDb } from './db.js';
import { attachUser, requireCsrfHeader } from './auth.js';
import { idempotency } from './idempotency.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import warehouseRoutes from './routes/warehouses.js';
import stockRoutes from './routes/stock.js';
import supplierRoutes from './routes/suppliers.js';
import purchaseRoutes from './routes/purchases.js';
import userRoutes from './routes/users.js';
import dashboardRoutes from './routes/dashboard.js';
import reportRoutes from './routes/reports.js';
import auditRoutes from './routes/audit.js';
import settingsRoutes from './routes/settings.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(attachUser);
  app.use(requireCsrfHeader);
  app.use(idempotency);

  app.get('/api/health', (req, res) => {
    try {
      getDb().prepare('SELECT 1 AS ok').get();
      res.json({ ok: true, uptime: Math.round(process.uptime()) });
    } catch (err) {
      res.status(503).json({ ok: false, error: 'database unavailable' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/warehouses', warehouseRoutes);
  app.use('/api/stock', stockRoutes);
  app.use('/api/suppliers', supplierRoutes);
  app.use('/api/purchases', purchaseRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'მოთხოვნილი რესურსი ვერ მოიძებნა' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON არასწორია' });
    }
    const status = Number(err?.status) || 500;
    if (status >= 500) console.error('[api]', err);
    const body = { error: status >= 500 ? 'შიდა შეცდომა. სცადეთ თავიდან.' : err.message };
    if (err?.details) body.fields = err.details;
    res.status(status).json(body);
  });

  return app;
}
