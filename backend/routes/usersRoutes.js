const router = require('express').Router();
const { listUsers, getUser, createUser, updateUser, deleteUser } = require('../controllers/usersController');
const { authenticate, adminOnly } = require('../middleware/auth');

router.use(authenticate);
router.use(adminOnly);

router.get('/', listUsers);
router.get('/:id', getUser);
router.post('/', createUser);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);

module.exports = router;
