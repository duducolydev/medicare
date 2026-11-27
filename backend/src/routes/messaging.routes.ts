import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware';
import {
  getConversations, getOrCreateDirect, createGroup,
  getMessages, getUnreadCount, getAvailableUsers,
} from '../controllers/messaging.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  directConversationSchema, groupConversationSchema,
} from '../validators/platform.validators';

const router = Router();

router.use(authenticate);

router.get('/conversations',              getConversations);
router.post('/conversations',             validate({ body: directConversationSchema }), getOrCreateDirect);
router.post('/conversations/group',       validate({ body: groupConversationSchema }), createGroup);
router.get('/conversations/:id/messages', getMessages);
router.get('/unread-count',               getUnreadCount);
router.get('/users',                      getAvailableUsers);

export default router;
