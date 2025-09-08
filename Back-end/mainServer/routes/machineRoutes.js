import express from "express";
import { authenticateToken } from "../middleware/auth.js";
import { 
    getMachines, 
    getMachineStatus, 
    getMachineByMachineId,
    createMachine,    
    updateMachine,    
    deleteMachine 
} from "../controllers/machineController.js";

const router = express.Router();

// router.use((req, res, next) => {
//     console.log(`🛣️ Machine Route: ${req.method} ${req.path}`);
//     next();
// });

router.get("/", authenticateToken, getMachines);
router.post("/", authenticateToken, createMachine);       
router.get("/status", getMachineStatus);
router.get('/machineId/:machineId', getMachineByMachineId); 
router.put("/:id", authenticateToken, updateMachine);     
router.delete("/:id", authenticateToken, deleteMachine);

export default router;