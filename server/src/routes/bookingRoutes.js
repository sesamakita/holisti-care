import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  createBooking,
  getMyBookings,
  cancelMyBooking,
  rescheduleMyBooking,
  reviewMyBooking
} from '../controllers/bookingController.js';

const router = Router();

router.use(requireAuth);

router.post('/', createBooking);
router.get('/my', getMyBookings);
router.patch('/:id/cancel', cancelMyBooking);
router.patch('/:id/reschedule', rescheduleMyBooking);
router.post('/:id/review', reviewMyBooking);

export default router;
