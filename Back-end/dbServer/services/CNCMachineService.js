import CNCMachine from "../models/CNCMachine.js";
import { mainServerSyncService } from "./mainServerSyncService.js";

class CNCMachineService {
    constructor() {
        this.lastMachinesStatus = new Map(); 
        this.machineCache = new Map(); 
    }

    // ========================================
    // MQTT MESSAGE HANDLERS 
    // ========================================
    async handleMQTTData(data, machineId, topic) {
        try {
            if (!this.validateCNCData(data)) {
                console.warn('⚠️ Invalid CNC data format:', data);
                return;
            }

            console.log(`🔧 Processing CNC data for machine: ${machineId}`, data);

            // ✅ CHANGE: Chỉ tìm machine đã tồn tại, KHÔNG tạo mới
            const existingMachine = await this.findExistingMachine(machineId);
            
            if (!existingMachine) {
                console.warn(`🚫 Machine ${machineId} not found in database. Skipping data processing.`);
                console.warn(`💡 Please create machine ${machineId} in the system first before sending data.`);
                return; // ✅ Skip processing if machine doesn't exist
            }

            // Process data using existing tracking logic
            await this.handleTracking(existingMachine, data);

            console.log(`✅ Data processed for existing machine: ${machineId}`);

        } catch (error) {
            console.error('❌ Error processing CNC data:', error.message);
        }
    }

    async handleMQTTStatus(data, machineId, topic) {
        try {
            console.log(`📊 Processing CNC status for machine: ${machineId}`, data);
            
            // ✅ CHANGE: Chỉ xử lý status cho machine đã tồn tại
            const existingMachine = await this.findExistingMachine(machineId);
            
            if (!existingMachine) {
                console.warn(`🚫 Machine ${machineId} not found. Skipping status update.`);
                return;
            }

            // Additional status processing logic can be added here
            console.log(`✅ Status processed for existing machine: ${machineId}`);

        } catch (error) {
            console.error('❌ Error processing CNC status:', error.message);
        }
    }

    async handleMQTTHeartbeat(data, machineId, topic) {
        try {
            console.log(`💓 Processing CNC heartbeat for machine: ${machineId}`, data);
            
            // ✅ CHANGE: Chỉ xử lý heartbeat cho machine đã tồn tại
            const existingMachine = await this.findExistingMachine(machineId);
            
            if (!existingMachine) {
                console.warn(`🚫 Machine ${machineId} not found. Skipping heartbeat update.`);
                return;
            }

            // Additional heartbeat processing logic can be added here
            console.log(`✅ Heartbeat processed for existing machine: ${machineId}`);

        } catch (error) {
            console.error('❌ Error processing CNC heartbeat:', error.message);
        }
    }

    // ========================================
    // MACHINE MANAGEMENT 
    // ========================================
    async findExistingMachine(machineId) {
        try {
            if (this.machineCache.has(machineId)) {
                const cachedMachine = this.machineCache.get(machineId);
                // Verify cache is still valid
                const dbMachine = await CNCMachine.findOne({ machineId });
                if (dbMachine) {
                    return cachedMachine;
                } else {
                    // Remove from cache if not in DB
                    this.machineCache.delete(machineId);
                }
            }

            const existingMachine = await CNCMachine.findOne({ 
                machineId: machineId
            }).sort({ 'timeTracking.firstSeenTime': -1 });

            if (existingMachine) {
                console.log(`✅ Found existing CNC machine: ${machineId}`);
                this.machineCache.set(machineId, existingMachine);
                return existingMachine;
            } else {
                console.log(`❌ CNC machine ${machineId} not found in database`);
                return null;
            }

        } catch (error) {
            console.error(`❌ Error finding machine ${machineId}:`, error.message);
            return null;
        }
    }

    async isMachineRegistered(machineId) {
        try {
            const machine = await CNCMachine.findOne({ machineId });
            return !!machine;
        } catch (error) {
            console.error(`❌ Error checking machine registration for ${machineId}:`, error.message);
            return false;
        }
    }

    async getRegisteredMachines() {
        try {
            const machines = await CNCMachine.find({}).select('machineId machineName status');
            console.log(`📋 Found ${machines.length} registered CNC machines:`, 
                machines.map(m => `${m.machineId} (${m.status})`));
            return machines;
        } catch (error) {
            console.error('❌ Error getting registered machines:', error.message);
            return [];
        }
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
            // ✅ CHANGE: Sử dụng machine đã tìm thấy để update
            await this.updateContinuousRecord(machine, data);
            
        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Error processing continuous data:`, error.message);
        }
        
        console.log(`[CNC-${machine.machineId}] === END CONTINUOUS PROCESSING ===\n`);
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

            // ✅ Update cache
            this.machineCache.set(record.machineId, record);

            console.log(`✅ Updated existing machine record: ${record.machineId}`);

        } catch (error) {
            console.error(`❌ Error updating record for ${record.machineId}:`, error.message);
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
            const startTime = record.timeTracking?.firstSeenTime || record.createdAt;
            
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

            const existingMachine = await this.findExistingMachine(machine.machineId);
            if (!existingMachine) {
                console.log(`[CNC-${machine.machineId}] Machine not found, skipping connection loss handling`);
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

            // Update existing machine status
            existingMachine.status = newStatus;
            existingMachine.timeTracking.lastDisconnectedTime = currentTime;
            
            // Add disconnection info to history
            if (existingMachine.dataHistory) {
                existingMachine.dataHistory.push({
                    timeStamp: new Date().toISOString(),
                    status: -1, // Special status for disconnection
                    workingCurrent: 0,
                    totalCurrent: 0,
                    recordedAt: currentTime,
                    note: 'Connection lost'
                });
            }

            await existingMachine.save();
            console.log(`[CNC-${machine.machineId}] Updated existing machine status to: ${newStatus}`);

        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Error handling connection loss:`, error.message);
        }
    }

    async handleConnectionRestored(machine) {
        try {
            console.log(`[CNC-${machine.machineId}] Handling connection restoration...`);
            
            // ✅ CHANGE: Chỉ update machine đã tồn tại
            const existingMachine = await this.findExistingMachine(machine.machineId);
            if (!existingMachine) {
                console.log(`[CNC-${machine.machineId}] Machine not found, skipping connection restoration handling`);
                return;
            }

            existingMachine.status = 'monitoring';
            existingMachine.timeTracking.lastReconnectedTime = new Date();
            
            // Add reconnection info to history
            if (existingMachine.dataHistory) {
                existingMachine.dataHistory.push({
                    timeStamp: new Date().toISOString(),
                    status: -2, // Special status for reconnection
                    workingCurrent: 0,
                    totalCurrent: 0,
                    recordedAt: new Date(),
                    note: 'Connection restored'
                });
            }

            await existingMachine.save();
            console.log(`[CNC-${machine.machineId}] Connection restored, status updated to: monitoring`);

        } catch (error) {
            console.error(`[CNC-${machine.machineId}] Error handling connection restoration:`, error.message);
        }
    }

    // ========================================
    // GET CONTINUOUS MONITORING STATS
    // ========================================
    async getContinuousStats(machineId) {
        try {
            const record = await this.findExistingMachine(machineId);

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
        return await this.findExistingMachine(machineId);
    }

    async deleteMachine(machineId) {
        try {
            const result = await CNCMachine.deleteOne({ machineId: machineId });
            // ✅ Remove from cache
            this.machineCache.delete(machineId);
            console.log(`🗑️ Deleted machine ${machineId}`);
            return result.deletedCount > 0;
        } catch (error) {
            console.error(`Error deleting machine ${machineId}:`, error.message);
            return false;
        }
    }

    getServiceStats() {
        return {
            cachedMachines: this.machineCache.size,
            cacheKeys: Array.from(this.machineCache.keys()),
            registeredMachinesCount: this.lastMachinesStatus.size
        };
    }
}

export const cncMachineService = new CNCMachineService();