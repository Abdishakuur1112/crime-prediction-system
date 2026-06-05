const router = require('express').Router();
const { listMessages, sendMessage } = require('../controllers/chatController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/messages', listMessages);
router.post('/messages', sendMessage);

module.exports = router;
