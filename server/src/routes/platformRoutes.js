import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../middleware/authMiddleware.js';
import {
  getCreditPricing,
  createReport,
  getMyReports,
  getAdminOverview,
  verifyProvider,
  toggleSuspendProvider,
  processCreditOrder,
  updateCreditPricing,
  resolveReport
} from '../controllers/platformController.js';

const router = Router();

router.get('/pricing', optionalAuth, getCreditPricing);

router.post('/reports', requireAuth, createReport);
router.get('/reports/mine', requireAuth, getMyReports);

router.get('/admin/overview', requireAuth, requireRole('admin'), getAdminOverview);
router.patch('/admin/providers/:id/verify', requireAuth, requireRole('admin'), verifyProvider);
router.patch('/admin/providers/:id/suspend', requireAuth, requireRole('admin'), toggleSuspendProvider);
router.patch('/admin/credit-orders/:id', requireAuth, requireRole('admin'), processCreditOrder);
router.put('/admin/pricing', requireAuth, requireRole('admin'), updateCreditPricing);
router.patch('/admin/reports/:id', requireAuth, requireRole('admin'), resolveReport);

export default router;
