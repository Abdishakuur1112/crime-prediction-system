const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure upload directory exists
const uploadDir = path.join(__dirname, '..', 'uploads', 'civilian');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safe = `civ-${Date.now()}-${Math.random().toString(36).substring(2, 8)}${ext}`;
    cb(null, safe);
  },
});

// Allowed evidence types: images, video, audio, documents
const ALLOWED_MIMES = [
  // images
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
  // video
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo',
  // audio
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/x-m4a',
  // documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Allowed: images (JPG/PNG/WebP), video (MP4/WebM/MOV), audio (MP3/WAV/OGG/M4A), or documents (PDF/Word).'));
  }
};

// Accepts the legacy single "photo" field AND up to 6 "evidence" files
const evidenceUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max per file (videos)
}).fields([
  { name: 'photo', maxCount: 1 },
  { name: 'evidence', maxCount: 6 },
]);

// Wrapper to handle multer errors gracefully
const handleUpload = (req, res, next) => {
  evidenceUpload(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: 'File too large. Max 25MB per file.' });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ success: false, message: 'Too many files. Max 6 evidence files.' });
      }
      return res.status(400).json({ success: false, message: err.message });
    }
    next();
  });
};

/** All uploaded files (photo + evidence), flattened. */
function getUploadedFiles(req) {
  const files = [];
  if (req.files?.photo?.length) files.push(...req.files.photo);
  if (req.files?.evidence?.length) files.push(...req.files.evidence);
  return files;
}

/** Classify a multer file into image|video|audio|document. */
function classifyFile(file) {
  const m = file.mimetype || '';
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  return 'document';
}

module.exports = { handleUpload, getUploadedFiles, classifyFile };
