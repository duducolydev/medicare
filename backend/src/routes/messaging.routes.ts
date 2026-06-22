import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware';
import {
  getConversations, getOrCreateDirect, createGroup,
  getMessages, getUnreadCount, getAvailableUsers,
} from '../controllers/messaging.controller';

const router = Router();

router.use(authenticate);

router.get('/conversations',              getConversations);
router.post('/conversations',             getOrCreateDirect);
router.post('/conversations/group',       createGroup);
router.get('/conversations/:id/messages', getMessages);
router.get('/unread-count',               getUnreadCount);
router.get('/users',                      getAvailableUsers);

export default router;
