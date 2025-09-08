import express from "express";
import { 
    getAllMachines, 
    createMachine, 
    updateMachine, 
    getMachineByMachineId,
    deleteMachine, 
} from "../controllers/internalMachineController.js";

const router = express.Router();

// router.use((req, res, next) => {
//     console.log(`🔗 Internal Machine Route: ${req.method} ${req.path}`);
//     next();
// });

router.get('/', getAllMachines);
router.post('/', createMachine);
router.put('/:id', updateMachine);
router.get('/machineId/:machineId', getMachineByMachineId);
router.delete('/:id', deleteMachine);

export default router;