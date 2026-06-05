const router = require('express').Router();
const {
  sendOrder, listOrders, getOrder, markRead, replyToOrder,
} = require('../controllers/ordersController');
const { authenticate, adminOnly } = require('../middleware/auth');

router.use(authenticate);

router.get('/', listOrders);
router.get('/:id', getOrder);
router.post('/', adminOnly, sendOrder);
router.post('/:id/read', markRead);
router.post('/:id/reply', replyToOrder);

module.exports = router;
