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

export default router;
