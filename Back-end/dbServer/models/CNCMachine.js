import mongoose from 'mongoose';

const CNCMachineSchema = new mongoose.Schema({
    machineType: {
        type: String,
        required: true,
        enum: ['CNC Machine'],
        default: 'CNC Machine'
    },
    machineId: {
        type: String, 
        required: true
    },
    machineName: {
        type: String,
        required: true
    },
    userId: {
        type: String,
        required: true
    },
    machineNumber: {
        type: Number,
        required: true
    },
    topic: {  // ← THÊM FIELD TOPIC
        type: String,
        required: false // Optional for backward compatibility
    },
    duration: {
        type: Number 
    },
    status: {
        type: String,
        enum: ['monitoring', 'active', 'paused', 'complete', 'incomplete', 'disconnected_active', 'disconnected_idle', 'disconnected_unknown'],
        default: 'monitoring'
    },
    
    // ========================================
    // REAL-TIME MONITORING DATA FROM HMI
    // ========================================
    currentData: {
        timeStamp: {
            type: String,
            required: true
        },
        status: {
            type: Number,
            enum: [0, 1, 2], // 0: red light (inactive), 1: yellow light (active no load), 2: green light (active with load)
            default: 0
        },
        workingCurrent: {
            type: Number,
            required: true,
            min: 0,
            default: 0.000
        },
        totalCurrent: {
            type: Number,
            required: true,
            min: 0,
            default: 0.000
        }
    },

    // ========================================
    // TIME TRACKING
    // ========================================
    timeTracking: {
        firstSeenTime: {
            type: Date,
            default: Date.now
        },
        lastSeenTime: {
            type: Date,
            default: Date.now
        },
        lastDisconnectedTime: {
            type: Date,
            default: null
        },
        lastReconnectedTime: {
            type: Date,
            default: null
        }
    },

    // ========================================
    // CONFIGURATION
    // ========================================
    config: {
        dataRetentionDays: {
            type: Number,
            default: 30
        },
        alertThresholds: {
            maxWorkingCurrent: {
                type: Number,
                default: 10.0
            },
            maxTotalCurrent: {
                type: Number,
                default: 20.0
            }
        },
        publishInterval: {
            type: Number,
            default: 5000
        }
    },

    // ========================================
    // STATISTICS
    // ========================================
    statistics: {
        totalOperatingHours: {
            type: Number,
            default: 0
        },
        totalWorkingHours: {
            type: Number,
            default: 0
        },
        averageWorkingCurrent: {
            type: Number,
            default: 0
        },
        averageTotalCurrent: {
            type: Number,
            default: 0
        },
        efficiency: {
            type: Number,
            default: 0
        },
        uptime: {
            type: Number,
            default: 0
        },
        totalDataPoints: {
            type: Number,
            default: 0
        }
    },

    // ========================================
    // HISTORICAL DATA STORAGE
    // ========================================
    dataHistory: [{
        timeStamp: String,
        status: {
            type: Number,
            enum: [-2, -1, 0, 1, 2] // -2: reconnection, -1: disconnection, 0-2: normal status
        },
        workingCurrent: Number,
        totalCurrent: Number,
        recordedAt: {
            type: Date,
            default: Date.now
        },
        note: String // For special events like disconnection/reconnection
    }],

    // ========================================
    // ALERTS
    // ========================================
    alerts: [{
        type: String,
        message: String,
        timestamp: {
            type: Date,
            default: Date.now
        },
        resolved: {
            type: Boolean,
            default: false
        }
    }],

    // ========================================
    // CALCULATED METRICS
    // ========================================
    pausedHistory: [{
        startTime: { type: Date, default: null },
        endTime: { type: Date, default: null },
        durationMinutes: { type: Number, default: 0 }
    }],

    // ========================================
    // BACKUP FIELDS
    // ========================================
    isFromBackup: {
        type: Boolean,
        default: false
    },
    backupIndex: {
        type: Number,
        default: null
    }

}, {
    timestamps: true // Add createdAt and updatedAt automatically
});

// ========================================
// INDEXES - Performance optimization
// ========================================
CNCMachineSchema.index({ status: 1 });
CNCMachineSchema.index({ userId: 1 });
CNCMachineSchema.index({ machineId: 1 });
CNCMachineSchema.index({ topic: 1 }); 
CNCMachineSchema.index({ duration: -1 });
CNCMachineSchema.index({ 'currentData.status': 1 });
CNCMachineSchema.index({ 'dataHistory.recordedAt': -1 });
CNCMachineSchema.index({ 'timeTracking.lastSeenTime': -1 });

const CNCMachine = mongoose.model('CNCMachine', CNCMachineSchema);
export default CNCMachine;