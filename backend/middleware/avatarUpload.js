// ============================================================
// avatarUpload.js (v63) — multer middleware for civilian profile photos
// Images only, single file field "avatar", saved to uploads/avatars/
// ============================================================

const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '..', 'uploads', 'avatars');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const id = req.civilian?.id || 'x';
    const safe = `avatar-${id}-${Date.now()}${ext}`;
    cb(null, safe);
  },
});

const ALLOWED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const fileFilter = (req, file, cb) => {
  if (ALLOWED.includes(file.mimetype)) cb(null, true);
  else cb(new Error('Sawirka waa inuu noqdaa JPG, PNG ama WebP.'));
};

const avatarUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
}).single('avatar');

// Wrap so multer errors return clean JSON instead of crashing
module.exports = function handleAvatarUpload(req, res, next) {
  avatarUpload(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Sawirka lama soo gelin.' });
    }
    next();
  });
};
