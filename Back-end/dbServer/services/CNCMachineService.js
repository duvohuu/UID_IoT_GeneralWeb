import CNCMachine from "../models/CNCMachine.js";
import { mainServerSyncService } from "./mainServerSyncService.js";

class CNCMachineService {
    constructor() {
        this.lastMachinesStatus = new Map(); 
    }

    // ========================================
    // MQTT MESSAGE HANDLERS - Entry points from MQTT
    // ========================================
    async handleMQTTData(data) {
        try {
            if (!this.validateCNCData(data)) {
                console.warn('⚠️ Invalid CNC data format:', data);
                return;
            }

            console.log('🔧 Processing CNC data:', data);

            // Find or create machine
            let activeCNCMachine = await this.findOrCreateMachine(data);
            
            // Process data using existing tracking logic
            await this.handleTracking(activeCNCMachine, data);

        } catch (error) {
            console.error('❌ Error processing CNC data:', error.message);
        }
    }

    async handleMQTTStatus(data) {
        try {
            console.log('📊 Processing CNC status:', data);
            // Additional status processing logic can be added here

        } catch (error) {
            console.error('❌ Error processing CNC status:', error.message);
        }
    }

    async handleMQTTHeartbeat(data) {
        try {
            console.log('💓 Processing CNC heartbeat:', data);
            // Additional heartbeat processing logic can be added here

        } catch (error) {
            console.error('❌ Error processing CNC heartbeat:', error.message);
        }
    }

    // ========================================
    // MACHINE MANAGEMENT
    // ========================================
    async findOrCreateMachine(data, machineId = null, topic = null) {
        // Try to find existing CNC machine by machineId
        const targetMachineId = machineId || data.machineId || 'CNC001';
        
        let activeCNCMachine = await CNCMachine.findOne({ 
            machineId: targetMachineId,
            status: 'monitoring'
        }).sort({ 'timeTracking.firstSeenTime': -1 });

        if (!activeCNCMachine) {
            console.log(`🔄 No active CNC machine found for ${targetMachineId}, creating default...`);
            
            // Try to get machine info from Machine collection by topic
            let machineInfo = null;
            if (topic) {
                machineInfo = await Machine.findOne({ topic: topic });
            }
            
            activeCNCMachine = new CNCMachine({
                machineType: 'CNC Machine',
                machineId: targetMachineId,
                machineName: machineInfo?.name || `CNC Machine ${targetMachineId}`,
                userId: machineInfo?.userId || 'auto_created',
                operatorName: 'Auto Operator',
                machineNumber: this.extractMachineNumber(targetMachineId),
                status: 'monitoring',
                topic: topic, // ← Store topic in CNC machine record
                currentData: {
                    timeStamp: data.timeStamp,
                    status: data.status,
                    workingCurrent: data.workingCurrent,
                    totalCurrent: data.totalCurrent
                },
                timeTracking: {
                    firstSeenTime: new Date(),
                    lastSeenTime: new Date()
                },
                config: {
                    dataRetentionDays: 30,
                    alertThresholds: {
                        maxWorkingCurrent: 10.0,
                        maxTotalCurrent: 20.0
                    },
                    publishInterval: 5000
                },
                statistics: {
                    totalOperatingHours: 0,
                    totalWorkingHours: 0,
                    averageWorkingCurrent: 0,
                    averageTotalCurrent: 0,
                    efficiency: 0,
                    uptime: 0,
                    totalDataPoints: 0
                },
                dataHistory: [],
                alerts: []
            });

            await activeCNCMachine.save();
            console.log(`✅ Auto-created CNC machine: ${activeCNCMachine.machineName} (Topic: ${topic})`);
        }

        return activeCNCMachine;
    }

    extractMachineNumber(machineId) {
        // Extract number from machineId like CNC001_001 → 1
        const match = machineId.match(/(\d+)$/);
        return match ? parseInt(match[1]) : 1;
    }

    validateCNCData(data) {
        return (
            data &&
            typeof data.timeStamp === 'string' &&
            typeof data.status === 'number' &&
            [0, 1, 2].includes(data.status) &&
            typeof data.workingCurrent === 'number' &&
            typeof data.totalCurrent === 'number' &&
            data.workingCurrent >= 0 &&
            data.totalCurrent >= 0
        );
    }

    // ========================================
    // MAIN TRACKING HANDLER (Simplified for continuous monitoring)
    // ========================================
    async handleTracking(machine, data) {
        try {
            // Store current machine status for connection loss handling
            this.lastMachinesStatus.set(machine.machineId, data.status);
            
            // Simple continuous data processing (no shift logic)
            await this.processContinuousData(machine, data);
        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Continuous data tracking error:`, error.message);
        }
    }

    // ========================================
    // PROCESS CONTINUOUS DATA (No shift management)
    // ========================================
    async processContinuousData(machine, data) {
        console.log(`\n[CNC-${machine.machineId}] === CONTINUOUS DATA PROCESSING ===`);
        console.log(`Time: ${data.timeStamp}`);
        console.log(`Machine Status: ${data.status}`);
        console.log(`Working Current: ${data.workingCurrent}A`);
        console.log(`Total Current: ${data.totalCurrent}A`);

        try {
            // Find or create a single continuous monitoring record
            let continuousRecord = await CNCMachine.findOne({ 
                machineId: machine.machineId,
                status: 'monitoring' // Special status for continuous monitoring
            });

            if (continuousRecord) {
                await this.updateContinuousRecord(continuousRecord, data);
            } else {
                console.log(`[CNC-${machine.machineId}] CREATING new continuous record`);
                await this.createContinuousRecord(machine, data);
            }
            
        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Error processing continuous data:`, error.message);
        }
        
        console.log(`[CNC-${machine.machineId}] === END CONTINUOUS PROCESSING ===\n`);
    }

    // ========================================
    // CREATE CONTINUOUS MONITORING RECORD
    // ========================================
    async createContinuousRecord(machine, data) {
        try {
            // Generate unique monitoring ID
            const timestamp = Date.now();
            const monitoringId = `CNC${machine.machineNumber || '001'}_MONITOR_${timestamp}`;

            const newRecord = new CNCMachine({
                machineType: 'CNC Machine',
                machineId: machine.machineId,
                machineName: machine.machineName || `CNC Machine ${machine.machineNumber || '001'}`,
                userId: machine.userId || 'auto_created',
                operatorName: 'Continuous Monitor',
                machineNumber: machine.machineNumber || 1,
                status: 'monitoring', // Special status for continuous monitoring
                currentData: {
                    timeStamp: data.timeStamp,
                    status: data.status,
                    workingCurrent: data.workingCurrent,
                    totalCurrent: data.totalCurrent
                },
                timeTracking: {
                    firstSeenTime: new Date(),
                    lastSeenTime: new Date()
                },
                config: {
                    dataRetentionDays: 30,
                    alertThresholds: {
                        maxWorkingCurrent: 10.0,
                        maxTotalCurrent: 20.0
                    },
                    publishInterval: 5000
                },
                statistics: {
                    totalOperatingHours: 0,
                    totalWorkingHours: 0,
                    averageWorkingCurrent: 0,
                    averageTotalCurrent: 0,
                    efficiency: 0,
                    uptime: 0,
                    totalDataPoints: 1
                },
                dataHistory: [],
                alerts: []
            });

            await newRecord.save();
            console.log(`[CNC-${machine.machineId}] ✅ Created continuous monitoring record: ${monitoringId}`);

            return newRecord;
        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Error creating continuous record:`, error.message);
            throw error;
        }
    }

    // ========================================
    // UPDATE CONTINUOUS MONITORING RECORD
    // ========================================
    async updateContinuousRecord(record, data) {
        try {
            const currentTime = new Date();

            // Store previous data in history
            if (record.currentData && record.currentData.timeStamp) {
                record.dataHistory.push({
                    timeStamp: record.currentData.timeStamp,
                    status: record.currentData.status,
                    workingCurrent: record.currentData.workingCurrent,
                    totalCurrent: record.currentData.totalCurrent,
                    recordedAt: new Date()
                });
            }

            // Update current data
            record.currentData = {
                timeStamp: data.timeStamp,
                status: data.status,
                workingCurrent: data.workingCurrent,
                totalCurrent: data.totalCurrent
            };

            record.timeTracking.lastSeenTime = currentTime;

            // Update statistics
            await this.updateContinuousStatistics(record, data);

            // Clean up old history data (keep last 1000 records)
            if (record.dataHistory.length > 1000) {
                record.dataHistory = record.dataHistory.slice(-1000);
            }

            await record.save();

        } catch (error) {
            throw error;
        }
    }

    // ========================================
    // UPDATE CONTINUOUS STATISTICS
    // ========================================
    async updateContinuousStatistics(record, data) {
        try {
            // Ensure statistics object exists
            if (!record.statistics) {
                record.statistics = {
                    totalOperatingHours: 0,
                    totalWorkingHours: 0,
                    averageWorkingCurrent: 0,
                    averageTotalCurrent: 0,
                    efficiency: 0,
                    uptime: 0,
                    totalDataPoints: 0
                };
            }

            const currentTime = new Date();
            const startTime = record.timeTracking?.firstSeenTime || record.createdAt; // FIX: Use firstSeenTime or createdAt
            
            // Increment data points counter
            record.statistics.totalDataPoints = (record.statistics.totalDataPoints || 0) + 1;
            
            if (startTime) {
                // Calculate total operating hours
                const operatingHours = (currentTime - startTime) / (1000 * 60 * 60);
                record.statistics.totalOperatingHours = parseFloat(operatingHours.toFixed(2));
                
                // Calculate working hours (when status > 0)
                if (data.status > 0) {
                    const workingHours = record.statistics.totalWorkingHours || 0;
                    record.statistics.totalWorkingHours = workingHours + (5 / 3600); // 5 seconds interval assumption
                }
                
                // Calculate efficiency
                if (record.statistics.totalOperatingHours > 0) {
                    record.statistics.efficiency = parseFloat(
                        ((record.statistics.totalWorkingHours / record.statistics.totalOperatingHours) * 100).toFixed(2)
                    );
                }

                // Calculate uptime (assuming 5-second intervals)
                const expectedDataPoints = operatingHours * 720; // 720 = 3600/5 (data points per hour)
                if (expectedDataPoints > 0) {
                    record.statistics.uptime = parseFloat(
                        ((record.statistics.totalDataPoints / expectedDataPoints) * 100).toFixed(2)
                    );
                }
            }
            
            // Update average currents from recent data
            if (record.dataHistory && record.dataHistory.length > 0) {
                const recentData = record.dataHistory.slice(-100); // Last 100 records
                const avgWorking = recentData.reduce((sum, item) => sum + (item.workingCurrent || 0), 0) / recentData.length;
                const avgTotal = recentData.reduce((sum, item) => sum + (item.totalCurrent || 0), 0) / recentData.length;
                
                record.statistics.averageWorkingCurrent = parseFloat(avgWorking.toFixed(3));
                record.statistics.averageTotalCurrent = parseFloat(avgTotal.toFixed(3));
            } else {
                // Use current values if no history yet
                record.statistics.averageWorkingCurrent = data.workingCurrent;
                record.statistics.averageTotalCurrent = data.totalCurrent;
            }
            
        } catch (error) {
            console.error(`❌ Error updating continuous statistics:`, error.message);
        }
    }

    // ========================================
    // CONNECTION LOSS HANDLING - Called by MQTTService
    // ========================================
    async handleConnectionLoss(machine) {
        try {
            console.log(`[CNC-${machine.machineId}] Handling connection loss...`);
            
            let lastMachineStatus = this.lastMachinesStatus.get(machine.machineId);
            if (lastMachineStatus === undefined) {
                lastMachineStatus = this.lastMachinesStatus.get(machine._id?.toString());
            }

            // Find monitoring record to update
            const monitoringRecord = await CNCMachine.findOne({
                machineId: machine.machineId,
                status: 'monitoring'
            });

            if (!monitoringRecord) {
                console.log(`[CNC-${machine.machineId}] No monitoring record found to update`);
                return;
            }

            const currentTime = new Date();
            let newStatus = 'disconnected_unknown'; // Default status

            // Determine disconnection status based on last known state
            if (lastMachineStatus !== undefined) {
                switch (lastMachineStatus) {
                    case 0:
                        newStatus = 'disconnected_idle';
                        break;
                    case 1:
                        newStatus = 'disconnected_active';
                        break;
                    case 2:
                        newStatus = 'disconnected_error';
                        break;
                    default:
                        newStatus = 'disconnected_unknown';
                }
            }

            // Update monitoring record status
            monitoringRecord.status = newStatus;
            monitoringRecord.timeTracking.lastDisconnectedTime = currentTime;
            
            // Add disconnection info to history
            if (monitoringRecord.dataHistory) {
                monitoringRecord.dataHistory.push({
                    timeStamp: new Date().toISOString(),
                    status: -1, // Special status for disconnection
                    workingCurrent: 0,
                    totalCurrent: 0,
                    recordedAt: currentTime,
                    note: 'Connection lost'
                });
            }

            await monitoringRecord.save();
            console.log(`[CNC-${machine.machineId}] Updated monitoring record status to: ${newStatus}`);

        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Error handling connection loss:`, error.message);
        }
    }

    async handleConnectionRestored(machine) {
        try {
            console.log(`[CNC-${machine.machineId}] Handling connection restoration...`);
            
            // Find monitoring record to update
            const monitoringRecord = await CNCMachine.findOne({
                machineId: machine.machineId,
                status: { $in: ['disconnected_active', 'disconnected_idle', 'disconnected_unknown'] }
            });

            if (monitoringRecord) {
                monitoringRecord.status = 'monitoring';
                monitoringRecord.timeTracking.lastReconnectedTime = new Date();
                
                // Add reconnection info to history
                if (monitoringRecord.dataHistory) {
                    monitoringRecord.dataHistory.push({
                        timeStamp: new Date().toISOString(),
                        status: -2, // Special status for reconnection
                        workingCurrent: 0,
                        totalCurrent: 0,
                        recordedAt: new Date(),
                        note: 'Connection restored'
                    });
                }

                await monitoringRecord.save();
                console.log(`[CNC-${machine.machineId}] Connection restored, status updated to: monitoring`);
            }

        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Error handling connection restoration:`, error.message);
        }
    }

    // ========================================
    // GET CONTINUOUS MONITORING STATS
    // ========================================
    async getContinuousStats(machineId) {
        try {
            const record = await CNCMachine.findOne({
                machineId: machineId,
                status: { $in: ['monitoring', 'disconnected_active', 'disconnected_idle', 'disconnected_unknown'] }
            });

            if (!record) {
                return null;
            }

            return {
                machineId: record.machineId,
                machineName: record.machineName,
                status: record.status,
                currentData: record.currentData,
                statistics: record.statistics,
                historyCount: record.dataHistory?.length || 0
            };
        } catch (error) {
            console.error(`Error getting continuous stats for ${machineId}:`, error.message);
            return null;
        }
    }

    // ========================================
    // ADDITIONAL CNC MACHINE METHODS
    // ========================================
    async getAllMachines() {
        try {
            return await CNCMachine.find({
                status: { $in: ['monitoring', 'disconnected_active', 'disconnected_idle', 'disconnected_unknown'] }
            }).sort({ 'timeTracking.firstSeenTime': -1 });
        } catch (error) {
            console.error('Error getting all machines:', error.message);
            return [];
        }
    }

    async getMachineById(machineId) {
        try {
            return await CNCMachine.findOne({ machineId: machineId });
        } catch (error) {
            console.error(`Error getting machine ${machineId}:`, error.message);
            return null;
        }
    }

    async deleteMachine(machineId) {
        try {
            const result = await CNCMachine.deleteOne({ machineId: machineId });
            console.log(`🗑️ Deleted machine ${machineId}`);
            return result.deletedCount > 0;
        } catch (error) {
            console.error(`Error deleting machine ${machineId}:`, error.message);
            return false;
        }
    }
}

export const cncMachineService = new CNCMachineService();