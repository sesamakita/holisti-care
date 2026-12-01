import { Router } from 'express';
import { listProviders, getProviderDetail } from '../controllers/directoryController.js';

const router = Router();

router.get('/providers', listProviders);
router.get('/providers/:id', getProviderDetail);

export default router;
