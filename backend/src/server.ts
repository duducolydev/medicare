import dotenv from 'dotenv';
dotenv.config();

import app from './app';
import { connectDatabase } from './config/database';
import { startReminderScheduler } from './services/scheduler.service';

const PORT = process.env.PORT || 5000;

connectDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 MediCare API → http://localhost:${PORT}`);
      console.log(`📦 Environnement : ${process.env.NODE_ENV}`);
    });
    startReminderScheduler();
  })
  .catch((err) => {
    console.error('❌ Échec connexion DB :', err);
    process.exit(1);
  });
