import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { createBooking, getMyBookings, cancelMyBooking } from '../controllers/bookingController.js';

const router = Router();

router.use(requireAuth);

router.post('/', createBooking);
router.get('/my', getMyBookings);
router.patch('/:id/cancel', cancelMyBooking);

export default router;
