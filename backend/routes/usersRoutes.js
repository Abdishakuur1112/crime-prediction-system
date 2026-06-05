const router = require('express').Router();
const {
  listUsers, getUser, createUser, updateUser, deleteUser,
  updateProfile, changePassword,
} = require('../controllers/usersController');
const { authenticate, adminOnly } = require('../middleware/auth');

router.use(authenticate);

// Self-service routes (any authenticated user) — must come BEFORE /:id
router.put('/me', updateProfile);
router.put('/me/password', changePassword);

// Admin-only routes
router.get('/', adminOnly, listUsers);
router.get('/:id', adminOnly, getUser);
router.post('/', adminOnly, createUser);
router.put('/:id', adminOnly, updateUser);
router.delete('/:id', adminOnly, deleteUser);

module.exports = router;
