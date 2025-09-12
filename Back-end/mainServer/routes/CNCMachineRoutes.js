import express from "express";
import { authenticateToken } from "../middleware/auth.js";
import { 
    getWorkShifts,
    getCNCRealtimeData,
    getCNCHistoryData
} from "../controllers/CNCMachineController.js";

const router = express.Router();

router.get("/", authenticateToken, getWorkShifts);
router.get("/realtime/:machineId", authenticateToken, getCNCRealtimeData);
router.get("/history/:machineId", authenticateToken, getCNCHistoryData);

export default router;