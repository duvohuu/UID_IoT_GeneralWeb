export const MQTT_CONFIG = {
    broker: {
        host: process.env.MQTT_BROKER_HOST || 'broker.hivemq.com',
        port: process.env.MQTT_BROKER_PORT || 1883,
        username: process.env.MQTT_USERNAME || '',
        password: process.env.MQTT_PASSWORD || '',
        clientId: process.env.MQTT_CLIENT_ID || 'dbServer_CNC_' + Math.random().toString(16).substr(2, 8)
    },
    topics: {
        // CNC Machine specific topics
        cncData: 'testTopic/HMIPublish',
        cncCommand: 'testTopic/HMICommand',
        cncStatus: 'testTopic/Status',
        heartbeat: 'testTopic/heartbeat',
        
        // Legacy topics for other machines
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