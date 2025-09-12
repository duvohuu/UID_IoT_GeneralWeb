import express from 'express';
import { 
    getNotifications, 
    deleteNotification,
    createMachineErrorNotification,
    createIncompleteShiftNotification
} from '../controllers/internalNotificationController.js';

const router = express.Router();

router.get('/', getNotifications);                           
router.delete('/:id', deleteNotification);                  
router.post('/machine-error', createMachineErrorNotification);      
router.post('/incomplete-shift', createIncompleteShiftNotification); 

export default router;