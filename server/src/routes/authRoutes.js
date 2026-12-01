import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { register, login, getMe, updateMe } from '../controllers/authController.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', requireAuth, getMe);
router.put('/me', requireAuth, updateMe);

export default router;
