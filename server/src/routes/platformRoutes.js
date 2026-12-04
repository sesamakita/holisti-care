import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../middleware/authMiddleware.js';
import {
  getCreditPricing,
  getBookingFeeConfig,
  createReport,
  getMyReports,
  getAdminOverview,
  verifyProvider,
  toggleSuspendProvider,
  processCreditOrder,
  updateCreditPricing,
  generateCreditVouchers,
  deleteCreditVoucher,
  updateBookingFeeConfig,
  processPaymentTransaction,
  handlePaymentWebhook,
  processCredentialAssistRequest,
  resolveReport
} from '../controllers/platformController.js';
import {
  adminProcessWalletTopup,
  adminAdjustWallet
} from '../controllers/walletController.js';

const router = Router();

router.get('/pricing', optionalAuth, getCreditPricing);
router.get('/booking-fee-config', optionalAuth, getBookingFeeConfig);
router.post('/payments/webhook/:gateway', handlePaymentWebhook);

router.post('/reports', requireAuth, createReport);
router.get('/reports/mine', requireAuth, getMyReports);

router.get('/admin/overview', requireAuth, requireRole('admin'), getAdminOverview);
router.patch('/admin/providers/:id/verify', requireAuth, requireRole('admin'), verifyProvider);
router.patch('/admin/providers/:id/suspend', requireAuth, requireRole('admin'), toggleSuspendProvider);
router.patch('/admin/credit-orders/:id', requireAuth, requireRole('admin'), processCreditOrder);
router.put('/admin/pricing', requireAuth, requireRole('admin'), updateCreditPricing);
router.post('/admin/credit-vouchers', requireAuth, requireRole('admin'), generateCreditVouchers);
router.delete('/admin/credit-vouchers/:id', requireAuth, requireRole('admin'), deleteCreditVoucher);
router.put('/admin/booking-fee', requireAuth, requireRole('admin'), updateBookingFeeConfig);
router.patch('/admin/payment-transactions/:id', requireAuth, requireRole('admin'), processPaymentTransaction);
router.patch('/admin/wallet-topups/:id', requireAuth, requireRole('admin'), adminProcessWalletTopup);
router.post('/admin/wallet-adjust', requireAuth, requireRole('admin'), adminAdjustWallet);
router.patch('/admin/credential-assist/:id', requireAuth, requireRole('admin'), processCredentialAssistRequest);
router.patch('/admin/reports/:id', requireAuth, requireRole('admin'), resolveReport);

export default router;
