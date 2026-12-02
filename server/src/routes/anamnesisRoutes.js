import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import {
  startSession,
  handleMessage,
  concludeSession,
  getHistory,
  getSession
} from '../controllers/anamnesisController.js';

const router = Router();
router.use(requireAuth, requireRole('clinic', 'homecare'));

router.post('/start', startSession);
router.post('/message', handleMessage);
router.post('/conclude', concludeSession);
router.get('/history', getHistory);
router.get('/session/:sessionId', getSession);

export default router;
