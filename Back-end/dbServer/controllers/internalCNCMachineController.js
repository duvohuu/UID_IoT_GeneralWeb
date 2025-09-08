import CNCMachine from "../models/CNCMachine.js";
import mongoose from "mongoose";

export const getWorkShifts = async (req, res) => {
    try {
        const { page = 1, limit = 20, machineId, status, userId, sortBy = 'shiftId', sortOrder = 'asc' } = req.query;
        
        let query = {};
        if (machineId) query.machineId = machineId; 
        if (status) query.status = status;
        if (userId) query.userId = userId;

        console.log(`📊 MongoDB query:`, query);

        let sortQuery = {};
        if (sortBy == 'shiftId') {
            sortQuery = { 
                machineNumber: sortOrder === 'asc' ? 1 : -1,
                shiftNumber: sortOrder === 'asc' ? 1 : -1
            };
        } else if (sortBy == 'startTime') {
            sortQuery = { startTime: sortOrder === 'asc' ? 1 : -1 };
        } else {
            sortQuery = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };
        }
        
        const shifts = await CNCMachine.find(query)
            .populate({
                path: 'machineId',
                select: 'name type location ip machineId',
                match: { machineId: { $exists: true } }
            })
            .sort(sortQuery) 
            .limit(limit * 1)
            .skip((page - 1) * limit)
            .lean();
        
        console.log(`Found ${shifts.length} shifts`);
        
        const total = await CNCMachine.countDocuments(query);
        
        const response = {
            shifts,
            totalPages: Math.ceil(total / limit),
            currentPage: parseInt(page),
            totalShifts: total
        };

        res.json(response);
        
    } catch (error) {
        console.error('Internal get work shifts error:', error);
        res.status(500).json({ message: error.message });
    }
};
