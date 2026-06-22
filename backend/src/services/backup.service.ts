import { exec } from 'child_process';
import path from 'path';
import fs from 'fs';
import cron from 'node-cron';

const BACKUP_DIR = path.join(process.cwd(), 'backups');
const KEEP_DAYS  = 7;

function runBackup(): void {
  const date       = new Date().toISOString().slice(0, 10);
  const backupPath = path.join(BACKUP_DIR, `backup-${date}`);
  fs.mkdirSync(backupPath, { recursive: true });

  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medicare';
  exec(`mongodump --uri="${uri}" --out="${backupPath}"`, (err, _stdout, stderr) => {
    if (err) {
      console.error('❌ Backup DB échoué :', stderr || err.message);
      fs.rmSync(backupPath, { recursive: true, force: true });
      return;
    }
    console.log(`✅ Backup DB créé : backup-${date}`);
    pruneOldBackups();
  });
}

function pruneOldBackups(): void {
  if (!fs.existsSync(BACKUP_DIR)) return;
  const entries = fs.readdirSync(BACKUP_DIR)
    .filter(d => d.startsWith('backup-'))
    .sort()
    .reverse();
  entries.slice(KEEP_DAYS).forEach(d => {
    fs.rmSync(path.join(BACKUP_DIR, d), { recursive: true, force: true });
    console.log(`🗑️  Ancien backup supprimé : ${d}`);
  });
}

export function scheduleBackups(): void {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  // Tous les jours à 02h00
  cron.schedule('0 2 * * *', runBackup, { timezone: 'Africa/Dakar' });
  console.log('📦 Backup automatique DB programmé (quotidien à 02h00 Dakar)');
}
