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

export const getCNCRealtimeData = async (req, res) => {
    try {
        const { machineId } = req.params;
        console.log(`🔍 Getting CNC realtime data for machineId: ${machineId}`);
        
        // Tìm record monitoring hiện tại
        const monitoringRecord = await CNCMachine.findOne({
            machineId: machineId,
            status: { $in: ['monitoring', 'disconnected_active', 'disconnected_idle', 'disconnected_unknown'] }
        }).sort({ 'timeTracking.lastSeenTime': -1 });

        if (!monitoringRecord) {
            return res.status(404).json({ 
                message: `Không tìm thấy dữ liệu monitoring cho máy CNC ${machineId}` 
            });
        }

        const realtimeData = {
            machineId: monitoringRecord.machineId,
            machineName: monitoringRecord.machineName,
            status: monitoringRecord.status,
            currentData: monitoringRecord.currentData,
            statistics: monitoringRecord.statistics,
            timeTracking: monitoringRecord.timeTracking,
            // Lấy 50 điểm dữ liệu gần nhất từ history
            recentHistory: monitoringRecord.dataHistory?.slice(-50) || []
        };

        console.log(`✅ Found CNC realtime data: ${monitoringRecord.machineName}`);
        res.json(realtimeData);
    } catch (error) {
        console.error('❌ Error getting CNC realtime data:', error);
        res.status(500).json({ 
            message: 'Lỗi khi lấy dữ liệu realtime CNC',
            error: error.message 
        });
    }
};

export const getCNCHistoryData = async (req, res) => {
    try {
        const { machineId } = req.params;
        const { timeRange = '1h', limit = 100 } = req.query;
        
        console.log(`📊 Getting CNC history data for ${machineId}, range: ${timeRange}`);
        
        // Tính toán thời gian bắt đầu dựa trên timeRange
        const now = new Date();
        let startTime;
        
        switch (timeRange) {
            case '5m':
                startTime = new Date(now.getTime() - 5 * 60 * 1000);
                break;
            case '15m':
                startTime = new Date(now.getTime() - 15 * 60 * 1000);
                break;
            case '30m':
                startTime = new Date(now.getTime() - 30 * 60 * 1000);
                break;
            case '1h':
                startTime = new Date(now.getTime() - 60 * 60 * 1000);
                break;
            default:
                startTime = new Date(now.getTime() - 60 * 60 * 1000); // Default 1h
        }

        const monitoringRecord = await CNCMachine.findOne({
            machineId: machineId,
            status: { $in: ['monitoring', 'disconnected_active', 'disconnected_idle', 'disconnected_unknown'] }
        });

        if (!monitoringRecord) {
            return res.status(404).json({ 
                message: `Không tìm thấy dữ liệu cho máy CNC ${machineId}` 
            });
        }

        // Filter history data theo thời gian
        const filteredHistory = (monitoringRecord.dataHistory || []).filter(item => {
            const itemTime = new Date(item.recordedAt);
            return itemTime >= startTime;
        }).slice(-limit);

        res.json({
            machineId: monitoringRecord.machineId,
            machineName: monitoringRecord.machineName,
            timeRange,
            startTime: startTime.toISOString(),
            endTime: now.toISOString(),
            dataCount: filteredHistory.length,
            historyData: filteredHistory
        });

    } catch (error) {
        console.error('❌ Error getting CNC history data:', error);
        res.status(500).json({ 
            message: 'Lỗi khi lấy lịch sử dữ liệu CNC',
            error: error.message 
        });
    }
};