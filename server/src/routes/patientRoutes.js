import { Router } from 'express';
import { optionalAuth } from '../middleware/authMiddleware.js';
import { 
  getPatients, 
  getPatient, 
  savePatient, 
  deletePatient 
} from '../controllers/patientController.js';

const router = Router();
router.use(optionalAuth);

router.get('/', getPatients);
router.get('/:id', getPatient);
router.post('/', savePatient);
router.delete('/:id', deletePatient);

export default router;
