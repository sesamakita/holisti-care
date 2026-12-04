import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import {
  getMyProvider,
  updateMyProvider,
  upsertService,
  deleteService,
  getProviderBookings,
  addWalkinBooking,
  updateBookingStatus,
  callBookingPatient,
  replyBookingReview,
  getProviderInvoices,
  createInvoice,
  markInvoicePaid
} from '../controllers/providerController.js';
import {
  getMyCredits,
  createCreditOrder,
  redeemCreditVoucher,
  getMyCredentialAssistRequests,
  createCredentialAssistRequest,
  cancelMyCredentialAssistRequest
} from '../controllers/platformController.js';

const router = Router();

router.use(requireAuth, requireRole('clinic', 'homecare'));

router.get('/mine', getMyProvider);
router.put('/mine', updateMyProvider);
router.post('/services', upsertService);
router.delete('/services/:id', deleteService);
router.get('/bookings', getProviderBookings);
router.post('/bookings/walkin', addWalkinBooking);
router.patch('/bookings/:id/status', updateBookingStatus);
router.post('/bookings/:id/call', callBookingPatient);
router.post('/bookings/:id/reply', replyBookingReview);
router.get('/invoices', getProviderInvoices);
router.post('/invoices', createInvoice);
router.patch('/invoices/:id/pay', markInvoicePaid);
router.get('/credits', getMyCredits);
router.post('/credits/order', createCreditOrder);
router.post('/credits/redeem-voucher', redeemCreditVoucher);
router.get('/credential-assist', getMyCredentialAssistRequests);
router.post('/credential-assist', createCredentialAssistRequest);
router.patch('/credential-assist/:id/cancel', cancelMyCredentialAssistRequest);

export default router;
