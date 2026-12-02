import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import {
  getPatients,
  getPatient,
  savePatient,
  deletePatient
} from '../controllers/patientController.js';

const router = Router();
router.use(requireAuth, requireRole('clinic', 'homecare'));

router.get('/', getPatients);
router.get('/:id', getPatient);
router.post('/', savePatient);
router.delete('/:id', deletePatient);

export default router;
