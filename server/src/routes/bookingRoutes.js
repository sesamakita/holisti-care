import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  createBooking,
  getMyBookings,
  getBookingPayment,
  confirmBookingPayment,
  cancelMyBooking,
  rescheduleMyBooking,
  reviewMyBooking
} from '../controllers/bookingController.js';

const router = Router();

router.use(requireAuth);

router.post('/', createBooking);
router.get('/my', getMyBookings);
router.get('/:id/payment', getBookingPayment);
router.post('/:id/confirm-payment', confirmBookingPayment);
router.patch('/:id/cancel', cancelMyBooking);
router.patch('/:id/reschedule', rescheduleMyBooking);
router.post('/:id/review', reviewMyBooking);

export default router;
