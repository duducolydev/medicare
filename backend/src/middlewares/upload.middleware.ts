import multer, { FileFilterCallback } from 'multer';
import path from 'path';
import fs from 'fs';
import { Request } from 'express';

// ── Dossiers de destination ───────────────────────────────────────────────────

const UPLOAD_ROOT = path.join(process.cwd(), 'uploads');
const AVATAR_DIR  = path.join(UPLOAD_ROOT, 'avatars');

[UPLOAD_ROOT, AVATAR_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ── Storage avatar ────────────────────────────────────────────────────────────

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, AVATAR_DIR),
  filename: (req, file, cb) => {
    const userId = (req as Request & { user?: { id: string } }).user?.id ?? 'unknown';
    const ext    = path.extname(file.originalname).toLowerCase();
    cb(null, `${userId}${ext}`);
  },
});

const imageFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
  if (allowed.includes(path.extname(file.originalname).toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error('Seuls les fichiers image (JPG, PNG, WebP) sont acceptés.'));
  }
};

export const uploadAvatar = multer({
  storage: avatarStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 4 * 1024 * 1024 }, // 4 MB
}).single('avatar');

// ── Storage documents patients ────────────────────────────────────────────────

const DOC_DIR = path.join(UPLOAD_ROOT, 'documents');
if (!fs.existsSync(DOC_DIR)) fs.mkdirSync(DOC_DIR, { recursive: true });

const documentStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, DOC_DIR),
  filename: (_req, file, cb) => {
    const uid  = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext  = path.extname(file.originalname).toLowerCase();
    cb(null, `doc-${uid}${ext}`);
  },
});

const documentFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx', '.xls', '.xlsx', '.txt'];
  if (allowed.includes(path.extname(file.originalname).toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error('Format non accepte. Utilisez PDF, image, Word ou Excel.'));
  }
};

export const uploadDocument = multer({
  storage: documentStorage,
  fileFilter: documentFilter,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
}).single('file');

export { DOC_DIR };
