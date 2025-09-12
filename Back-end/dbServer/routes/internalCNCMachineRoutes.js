import express from "express";
import { 
    getWorkShifts,
    getCNCRealtimeData,
    getCNCHistoryData
} from "../controllers/internalCNCMachineController.js";

const router = express.Router();

// Routes
router.get('/', getWorkShifts);
router.get('/realtime/:machineId', getCNCRealtimeData);
router.get('/history/:machineId', getCNCHistoryData);

export default router;