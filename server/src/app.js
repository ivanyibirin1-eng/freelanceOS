import express from 'express';
import cors from 'cors';

import clientsRouter from './routes/clients.js';
import projectsRouter from './routes/projects.js';
import timeEntriesRouter, { projectTimeEntriesRouter } from './routes/timeEntries.js';
import invoicesRouter, { clientInvoicesRouter } from './routes/invoices.js';
import dashboardRouter from './routes/dashboard.js';
import settingsRouter from './routes/settings.js';
import sessionsRouter from './routes/sessions.js';
import trackingRouter from './routes/tracking.js';
import { requireAccount } from './lib/auth.js';
import { sweepStaleSessions } from './lib/sessions.js';
import { AppError } from './lib/errors.js';

const app = express();
app.use(express.json());

// /api/track lo llaman las webs de terceros donde el freelance incrusta el
// rastreo (dominio desconocido de antemano) → CORS abierto ahí, protegido por
// la API key. El resto del panel se restringe, si se configura ALLOWED_ORIGIN,
// al dominio del frontend (Vercel).
app.use('/api/track', cors(), trackingRouter);

const allowedOrigins = process.env.ALLOWED_ORIGIN?.split(',').map((s) => s.trim());
app.use(cors(allowedOrigins ? { origin: allowedOrigins } : undefined));

// Rutas del panel del freelance: todas requieren una cuenta resuelta.
app.use('/api', requireAccount);
app.use('/api/projects/:projectId/time-entries', projectTimeEntriesRouter);
app.use('/api/clients/:clientId/invoices', clientInvoicesRouter);
app.use('/api/clients', clientsRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/time-entries', timeEntriesRouter);
app.use('/api/invoices', invoicesRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/sessions', sessionsRouter);
app.use('/api/settings', settingsRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'La solicitud enviada no tiene un formato válido.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Ocurrió un error inesperado en el servidor.' });
});

// Cierre periódico de sesiones inactivas (convierte su uso en horas facturables).
setInterval(() => {
  sweepStaleSessions().catch((err) => console.error('Error en el barrido de sesiones:', err));
}, 60 * 1000).unref();

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`FreelanceOS API escuchando en http://localhost:${PORT}`);
});
