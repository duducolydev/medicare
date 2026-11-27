import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import app from './app';
import { connectDatabase } from './config/database';
import { startReminderScheduler, startMonthlyReportScheduler } from './services/scheduler.service';
import { scheduleBackups } from './services/backup.service';
import { setupMessagingSocket } from './socket/messaging.socket';
import { syncRolePermissions } from './models/role.model';

const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',').map(o => o.trim());

const io = new SocketIOServer(httpServer, {
  cors: { origin: allowedOrigins, credentials: true },
  transports: ['websocket', 'polling'],
});

setupMessagingSocket(io);

connectDatabase()
  .then(async () => {
    // Ajoute aux rôles existants les modules nouvellement soumis aux permissions
    await syncRolePermissions().catch(err => console.error('⚠️  Sync permissions:', err));

    httpServer.listen(PORT, () => {
      console.log(`🚀 MediCare API → http://localhost:${PORT}`);
      console.log(`🔌 Socket.IO actif`);
      console.log(`📦 Environnement : ${process.env.NODE_ENV}`);
    });
    startReminderScheduler();
    startMonthlyReportScheduler();
    scheduleBackups();
  })
  .catch((err) => {
    console.error('❌ Échec connexion DB :', err);
    process.exit(1);
  });
