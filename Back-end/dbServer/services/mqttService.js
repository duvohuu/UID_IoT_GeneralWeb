import mqtt from 'mqtt';
import CNCMachine from "../models/CNCMachine.js";
import Machine from "../models/Machine.js"; 
import { MQTT_CONFIG, POLLING_CONFIG, MQTT_HELPERS } from "../config/mqtt.js"; 
import { cncMachineService } from './CNCMachineService.js';

class MQTTService {
    constructor() {
        this.client = null;
        this.isConnected = false;
        this.machineLastHeartbeat = new Map();
        this.machineConnectionStates = new Map();
        this.subscribedTopics = new Set(); 
        this.heartbeatCheckInterval = null;
        this.keepAliveInterval = null;
        this.reconnectAttempts = 0; 
        this.maxReconnectAttempts = 10; 
    }

    async startService() {
        console.log('🚀 Starting MQTT service for CNC machines...');
        
        try {
            await this.connectToBroker();
            await this.setupSubscriptions();
            this.startHeartbeatMonitoring();
            this.startKeepAlive();
            console.log('✅ MQTT service started successfully');
        } catch (error) {
            console.error('❌ Failed to start MQTT service:', error.message);
            throw error;
        }
    }

    async connectToBroker() {
        return new Promise((resolve, reject) => {
            const brokerUrl = `mqtt://${MQTT_CONFIG.broker.host}:${MQTT_CONFIG.broker.port}`;
            
            console.log(`🔄 Connecting to MQTT broker: ${brokerUrl} (Attempt: ${this.reconnectAttempts + 1})`);

            const options = {
                clientId: MQTT_CONFIG.broker.clientId,
                keepalive: 30,
                reconnectPeriod: 5000,
                connectTimeout: 30000,
                clean: true,
                username: MQTT_CONFIG.broker.username || undefined,
                password: MQTT_CONFIG.broker.password || undefined,
                rejectUnauthorized: false,
                protocolVersion: 4,
                reconnectPeriod: 0
            };

            this.client = mqtt.connect(brokerUrl, options);

            const connectionTimeout = setTimeout(() => {
                console.error('❌ MQTT connection timeout');
                this.handleConnectionFailure();
                reject(new Error('Connection timeout'));
            }, 35000);

            this.client.on('connect', () => {
                clearTimeout(connectionTimeout);
                console.log(`✅ Connected to MQTT broker: ${MQTT_CONFIG.broker.host}:${MQTT_CONFIG.broker.port}`);
                this.isConnected = true;
                this.reconnectAttempts = 0;
                resolve();
            });

            this.client.on('error', (error) => {
                clearTimeout(connectionTimeout);
                console.error('❌ MQTT connection error:', error.message);
                this.isConnected = false;
                this.handleConnectionFailure();
                reject(error);
            });

            this.client.on('offline', () => {
                console.warn('⚠️ MQTT client went offline');
                this.isConnected = false;
                this.handleDisconnection();
            });

            this.client.on('close', () => {
                console.log('🔌 MQTT connection closed');
                this.isConnected = false;
                this.handleDisconnection();
            });

            this.client.on('packetsend', (packet) => {
                if (packet.cmd === 'pingreq') {
                    console.log('💓 MQTT ping sent');
                }
            });

            this.client.on('packetreceive', (packet) => {
                if (packet.cmd === 'pingresp') {
                    console.log('💓 MQTT ping response received');
                }
            });
        });
    }

    handleConnectionFailure() {
        this.reconnectAttempts++;
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            console.log(`🔄 Scheduling reconnect attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in 10s...`);
            setTimeout(() => {
                this.attemptReconnect();
            }, 10000);
        } else {
            console.error(`❌ Max reconnect attempts (${this.maxReconnectAttempts}) reached. Stopping reconnection.`);
        }
    }

    handleDisconnection() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            console.log(`🔄 Connection lost. Attempting to reconnect in 5s... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
            setTimeout(() => {
                this.attemptReconnect();
            }, 5000);
        }
    }

    async attemptReconnect() {
        try {
            if (this.client) {
                this.client.end(true);
                this.client = null;
            }
            
            await this.connectToBroker();
            await this.setupSubscriptions();
            console.log('✅ MQTT reconnected successfully');
            
        } catch (error) {
            console.error('❌ Reconnection failed:', error.message);
            this.handleConnectionFailure();
        }
    }

    async setupSubscriptions() {
        try {
            const cncTopics = [
                MQTT_CONFIG.topics.cncMachines,  
            ];

            // Static topics from config
            const staticTopics = [
                MQTT_CONFIG.topics.cncData,
                MQTT_CONFIG.topics.cncStatus,
                MQTT_CONFIG.topics.heartbeat
            ];

            // Dynamic topics from Machine database
            const dynamicTopics = await this.loadMachineTopics();

            const allTopics = [...cncTopics, ...staticTopics, ...dynamicTopics];

            // Subscribe to all topics
            allTopics.forEach(topic => {
                this.subscribeToTopic(topic);
            });

            this.client.on('message', (topic, message) => {
                this.handleMessage(topic, message).catch(error => {
                    console.error('❌ Error in message handler:', error.message);
                });
            });

        } catch (error) {
            console.error('❌ Error in setupSubscriptions:', error.message);
        }
    }

    async loadMachineTopics() {
        try {
            // Load all machine topics from database
            const machines = await Machine.find({ 
                status: { $in: ['online', 'offline'] },
                topic: { $exists: true, $ne: null, $ne: '' }
            }).select('topic machineId');

            const topics = machines.map(machine => {
                console.log(`📋 Found machine topic: ${machine.topic} (${machine.machineId})`);
                return machine.topic;
            });

            if (topics.length === 0) {
                console.log('📝 No machine topics found in database');
            }

            return topics;
        } catch (error) {
            console.error('❌ Error loading machine topics:', error.message);
            return [];
        }
    }

    subscribeToTopic(topic) {
        if (!topic) {
            console.warn('⚠️ Empty topic provided to subscribeToTopic');
            return;
        }

        if (this.subscribedTopics.has(topic)) {
            console.log(`⚠️ Already subscribed to: ${topic}`);
            return;
        }

        this.client.subscribe(topic, { qos: MQTT_CONFIG.qos }, (err) => {
            if (err) {
                console.error(`❌ Failed to subscribe to ${topic}:`, err.message);
            } else {
                console.log(`📡 Subscribed to topic: ${topic}`);
                this.subscribedTopics.add(topic);
            }
        });
    }

    async handleMessage(topic, message) {
        try {
            const data = JSON.parse(message.toString());
            
            console.log(`📨 MQTT Message received on ${topic}:`, data);

            if (MQTT_HELPERS.isCNCMachineTopic(topic)) {
                const machineId = MQTT_HELPERS.getMachineIdFromTopic(topic);
                console.log(`🏭 Processing CNC message for machine: ${machineId}`);
                
                // Ensure data has machineId
                if (!data.machineId) {
                    data.machineId = machineId;
                }

                // Validate machineId consistency
                if (data.machineId !== machineId) {
                    console.warn(`⚠️ MachineId mismatch: topic=${machineId}, data=${data.machineId}. Using topic machineId.`);
                    data.machineId = machineId; 
                }

                // Route to CNC service
                setImmediate(async () => {
                    try {
                        await cncMachineService.handleMQTTData(data, machineId, topic);
                        this.updateMachineHeartbeat(machineId);
                        console.log(`✅ CNC data processed for machine: ${machineId}`);
                    } catch (error) {
                        console.error(`❌ Error processing CNC data for ${machineId}:`, error.message);
                    }
                });
                return;
            }

            const machineId = this.extractMachineIdFromTopic(topic, data);

            // Route messages to CNCMachineService based on topic
            setImmediate(async () => {
                try {
                    if (topic === MQTT_CONFIG.topics.cncData || topic.includes('/data')) {
                        await cncMachineService.handleMQTTData(data, machineId, topic);
                        this.updateMachineHeartbeat(machineId);
                    } else if (topic === MQTT_CONFIG.topics.cncStatus || topic.includes('/status')) {
                        await cncMachineService.handleMQTTStatus(data, machineId, topic);
                        this.updateMachineHeartbeat(machineId);
                    } else if (topic === MQTT_CONFIG.topics.heartbeat || topic.includes('/heartbeat')) {
                        await cncMachineService.handleMQTTHeartbeat(data, machineId, topic);
                        this.updateMachineHeartbeat(machineId);
                    } else {
                        // Handle dynamic machine topics
                        await cncMachineService.handleMQTTData(data, machineId, topic);
                        this.updateMachineHeartbeat(machineId);
                    }
                } catch (error) {
                    console.error('❌ Error processing message:', error.message);
                }
            });

        } catch (error) {
            console.error('❌ Error parsing MQTT message:', error.message);
            console.error('📄 Raw message:', message.toString());
        }
    }

    extractMachineIdFromTopic(topic, data) {
        // Try to get machineId from data first
        if (data.machineId) {
            return data.machineId;
        }

        // Extract from topic: UID/CNC/CNC001_001 → CNC001_001
        const topicParts = topic.split('/');
        if (topicParts.length >= 3) {
            return topicParts[topicParts.length - 1]; // Last part of topic
        }

        // Fallback
        return 'CNC001';
    }

    // ========================================
    // HEARTBEAT MANAGEMENT
    // ========================================
    updateMachineHeartbeat(machineId) {
        if (machineId) {
            this.machineLastHeartbeat.set(machineId, new Date());
            console.log(`💓 Updated heartbeat for machine: ${machineId}`);
        }
    }

    startHeartbeatMonitoring() {
        this.heartbeatCheckInterval = setInterval(async () => {
            await this.checkCNCHeartbeats();
        }, POLLING_CONFIG.statusCheckInterval);

        console.log(`🔄 Started CNC heartbeat monitoring (interval: ${POLLING_CONFIG.statusCheckInterval/1000}s)`);
    }

    async checkCNCHeartbeats() {
        try {
            const activeCNCMachines = await CNCMachine.find({ 
                status: { $in: ['monitoring', 'disconnected_active', 'disconnected_idle', 'disconnected_unknown'] }
            });
            const currentTime = new Date();
            let onlineCount = 0;
            let offlineCount = 0;

            for (const machine of activeCNCMachines) {
                const lastHeartbeat = this.machineLastHeartbeat.get(machine.machineId);
                const wasConnected = this.machineConnectionStates.get(machine.machineId) || false;
                
                let isConnected = false;
                if (lastHeartbeat) {
                    const timeSinceHeartbeat = currentTime - lastHeartbeat;
                    isConnected = timeSinceHeartbeat < POLLING_CONFIG.heartbeatTimeout;
                } else {
                    const lastSeenTime = machine.timeTracking?.lastSeenTime;
                    if (lastSeenTime) {
                        const timeSinceLastSeen = currentTime - lastSeenTime;
                        isConnected = timeSinceLastSeen < POLLING_CONFIG.heartbeatTimeout;
                    }
                }

                if (isConnected) {
                    onlineCount++;
                } else {
                    offlineCount++;
                }

                this.machineConnectionStates.set(machine.machineId, isConnected);

                // Handle connection loss by calling CNCMachineService
                if (wasConnected && !isConnected) {
                    console.warn(`[CNC-${machine.machineId}] Connection lost - last seen: ${machine.timeTracking?.lastSeenTime}`);
                    await cncMachineService.handleConnectionLoss(machine);
                } else if (!wasConnected && isConnected) {
                    console.log(`[CNC-${machine.machineId}] Connection restored`);
                    await cncMachineService.handleConnectionRestored(machine);
                }
            }

            if (activeCNCMachines.length > 0) {
                console.log(`📊 CNC Heartbeat check: ${onlineCount} online, ${offlineCount} offline (Total: ${activeCNCMachines.length})`);
            }

        } catch (error) {
            console.error('❌ Error in CNC heartbeat monitoring:', error.message);
        }
    }

    stopHeartbeatMonitoring() {
        if (this.heartbeatCheckInterval) {
            clearInterval(this.heartbeatCheckInterval);
            this.heartbeatCheckInterval = null;
            console.log('🛑 Stopped CNC heartbeat monitoring');
        }
    }

    // ========================================
    // MQTT KEEP-ALIVE
    // ========================================
    startKeepAlive() {
        this.keepAliveInterval = setInterval(() => {
            if (this.client && this.client.connected) {
                this.client.publish('testTopic/system/keepalive', JSON.stringify({
                    clientId: MQTT_CONFIG.broker.clientId,
                    timestamp: new Date().toISOString(),
                    uptime: process.uptime()
                }), { qos: 0 }, (err) => {
                    if (err) {
                        console.error('❌ Keep-alive publish error:', err.message);
                    } else {
                        console.log('💓 Keep-alive sent successfully');
                    }
                });
            } else {
                console.warn('⚠️ MQTT not connected, skipping keep-alive');
            }
        }, 30000);

        console.log('💓 Started MQTT keep-alive mechanism (30s interval)');
    }

    // ========================================
    // MQTT UTILITIES
    // ========================================
    publishCommand(command, data = {}, targetTopic = null) {
        if (!this.client || !this.isConnected) {
            console.error('❌ MQTT client not connected, cannot publish command');
            return false;
        }

        const message = {
            command,
            data,
            timestamp: new Date().toISOString(),
            from: 'dbServer',
            messageId: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        };

        // Use target topic or default command topic
        const publishTopic = targetTopic || MQTT_CONFIG.topics.cncCommand;

        this.client.publish(
            publishTopic, 
            JSON.stringify(message),
            { qos: MQTT_CONFIG.qos },
            (err) => {
                if (err) {
                    console.error('❌ Error publishing command:', err.message);
                } else {
                    console.log(`📤 Published command: ${command} to ${publishTopic} (ID: ${message.messageId})`);
                }
            }
        );

        return true;
    }

    getConnectionStats() {
        return {
            isConnected: this.isConnected,
            broker: MQTT_CONFIG.broker.host,
            port: MQTT_CONFIG.broker.port,
            reconnectAttempts: this.reconnectAttempts,
            subscribedTopics: Array.from(this.subscribedTopics),
            activeHeartbeats: this.machineLastHeartbeat.size,
            connectedMachines: Array.from(this.machineConnectionStates.entries())
                .filter(([_, connected]) => connected).length,
            machineHeartbeats: Array.from(this.machineLastHeartbeat.entries()).map(([id, time]) => ({
                machineId: id,
                lastHeartbeat: time,
                isOnline: this.machineConnectionStates.get(id) || false
            }))
        };
    }

    async stop() {
        console.log('🛑 Stopping MQTT service...');

        this.stopHeartbeatMonitoring();

        if (this.keepAliveInterval) {
            clearInterval(this.keepAliveInterval);
            this.keepAliveInterval = null;
        }

        if (this.client) {
            this.client.end(true);
            this.client = null;
        }

        this.isConnected = false;
        this.machineLastHeartbeat.clear();
        this.machineConnectionStates.clear();
        this.subscribedTopics.clear();

        console.log('✅ MQTT service stopped successfully');
    }
}

export const mqttService = new MQTTService();