export const MQTT_CONFIG = {
    broker: {
        host: process.env.MQTT_BROKER_HOST || 'broker.hivemq.com',
        port: process.env.MQTT_BROKER_PORT || 1883,
        username: process.env.MQTT_USERNAME || '',
        password: process.env.MQTT_PASSWORD || '',
        clientId: process.env.MQTT_CLIENT_ID || 'dbServer_CNC_' + Math.random().toString(16).substr(2, 8)
    },
    topics: {
        cncMachines: 'UID/CNC/+',  // Subscribe to UID/CNC/* (all machines)
        
        // Legacy topics (kept for backward compatibility)
        cncData: 'testTopic/HMIPublish',
        cncCommand: 'testTopic/HMICommand', 
        cncStatus: 'testTopic/Status',
        heartbeat: 'testTopic/heartbeat',
        
        // Other machine topics
        machineData: 'factory/machines/+/data',
        machineStatus: 'factory/machines/+/status'
    },
    qos: 1,
    retained: false,
    keepalive: 60,
    reconnectPeriod: 5000
};

export const POLLING_CONFIG = {
    heartbeatTimeout: 120000, // 2 minutes
    statusCheckInterval: 30000 // 30 seconds
};

export const MQTT_HELPERS = {
    // Parse machineID từ topic UID/CNC/machineID
    getMachineIdFromTopic: (topic) => {
        const parts = topic.split('/');
        if (parts.length === 3 && parts[0] === 'UID' && parts[1] === 'CNC') {
            return parts[2]; // Return machineID
        }
        return null;
    },
    
    // Check if topic is CNC machine topic
    isCNCMachineTopic: (topic) => {
        return topic.startsWith('UID/CNC/') && topic.split('/').length === 3;
    },
    
    // Generate topic for specific machine
    getCNCTopic: (machineId) => `UID/CNC/${machineId}`
};