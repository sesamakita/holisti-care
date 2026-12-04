import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  getMyWallet,
  createWalletTopupOrder,
  cancelMyTopupOrder
} from '../controllers/walletController.js';

const router = Router();

router.use(requireAuth);

router.get('/me', getMyWallet);
router.post('/topup', createWalletTopupOrder);
router.patch('/topup/:id/cancel', cancelMyTopupOrder);

export default router;
