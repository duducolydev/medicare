import multer, { FileFilterCallback } from 'multer';
import path from 'path';
import fs from 'fs';
import { Request, Response, NextFunction } from 'express';

// ── Dossiers de destination ───────────────────────────────────────────────────

const UPLOAD_ROOT = path.join(process.cwd(), 'uploads');
const AVATAR_DIR  = path.join(UPLOAD_ROOT, 'avatars');

[UPLOAD_ROOT, AVATAR_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ── Magic bytes des formats image autorisés ───────────────────────────────────

const IMAGE_MAGIC: Array<{ mime: string; bytes: number[]; offset?: number }> = [
  { mime: 'image/jpeg', bytes: [0xFF, 0xD8, 0xFF] },
  { mime: 'image/png',  bytes: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] },
  { mime: 'image/gif',  bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF header
];

function checkMagicBytes(filePath: string): boolean {
  try {
    const fd  = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    return IMAGE_MAGIC.some(m =>
      m.bytes.every((b, i) => buf[i] === b)
    );
  } catch {
    return false;
  }
}

// ── Middleware post-upload : valide les magic bytes ───────────────────────────

export function validateImageFile(req: Request, res: Response, next: NextFunction): void {
  if (!req.file) return next();
  if (!checkMagicBytes(req.file.path)) {
    fs.unlinkSync(req.file.path);
    res.status(400).json({ message: 'Fichier invalide. Le contenu ne correspond pas à une image reconnue.' });
    return;
  }
  next();
}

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
  const allowedExts  = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const ext  = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;
  if (allowedExts.includes(ext) && allowedMimes.includes(mime)) {
    cb(null, true);
  } else {
    cb(new Error('Seuls les fichiers image (JPG, PNG, WebP, GIF) sont acceptés.'));
  }
};

export const uploadAvatar = multer({
  storage: avatarStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 4 * 1024 * 1024 },
}).single('avatar');

// ── Storage documents patients ────────────────────────────────────────────────

const DOC_DIR = path.join(UPLOAD_ROOT, 'documents');
if (!fs.existsSync(DOC_DIR)) fs.mkdirSync(DOC_DIR, { recursive: true });

const documentStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, DOC_DIR),
  filename: (_req, file, cb) => {
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `doc-${uid}${ext}`);
  },
});

const documentFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx', '.xls', '.xlsx', '.txt'];
  if (allowed.includes(path.extname(file.originalname).toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error('Format non accepté. Utilisez PDF, image, Word ou Excel.'));
  }
};

export const uploadDocument = multer({
  storage: documentStorage,
  fileFilter: documentFilter,
  limits: { fileSize: 20 * 1024 * 1024 },
}).single('file');

export { DOC_DIR };

// ── Storage images d'imagerie médicale ────────────────────────────────────────

const IMAGING_DIR = path.join(UPLOAD_ROOT, 'imaging');
if (!fs.existsSync(IMAGING_DIR)) fs.mkdirSync(IMAGING_DIR, { recursive: true });

const imagingStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, IMAGING_DIR),
  filename: (_req, file, cb) => {
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `img-${uid}${ext}`);
  },
});

const imagingFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const allowedExts  = ['.jpg', '.jpeg', '.png', '.webp'];
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  const ext  = path.extname(file.originalname).toLowerCase();
  if (allowedExts.includes(ext) && allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Seuls les fichiers image (JPG, PNG, WebP) sont acceptés pour l\'imagerie.'));
  }
};

export const uploadImagingImage = multer({
  storage: imagingStorage,
  fileFilter: imagingFilter,
  limits: { fileSize: 20 * 1024 * 1024 },
}).single('image');

export { IMAGING_DIR };
