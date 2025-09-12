import express from "express";
import dotenv from "dotenv";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";

// Import configurations
import connectDB from "./config/db.js";

// Import middleware
import { corsMiddleware, loggingMiddleware, ipWhitelistMiddleware } from "./middleware/security.js";

// Import routes
import internalUserRoutes from "./routes/internalUserRoutes.js";
import internalMachineRoutes from "./routes/internalMachineRoutes.js";
import internalNotificationRoutes from "./routes/internalNotificationRoutes.js";
import internalCNCMachineRoutes from "./routes/internalCNCMachineRoutes.js";

// Import services - CHANGED FROM MODBUS TO MQTT
import { mqttService } from "./services/mqttService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize
dotenv.config({ path: path.join(__dirname, "../.env") });
connectDB();

const app = express();
const server = http.createServer(app);

// =================================================================
// MIDDLEWARE SETUP
// =================================================================
app.use(express.json());
app.use(corsMiddleware);
app.use(loggingMiddleware);

// Security for internal APIs
app.use('/db/internal/*', ipWhitelistMiddleware);

// =================================================================
// ROUTES SETUP  
// =================================================================
app.use('/db/internal/users', internalUserRoutes);
app.use('/db/internal/machines', internalMachineRoutes);
app.use('/db/internal/notifications', internalNotificationRoutes);
app.use('/db/internal/cnc-machine', internalCNCMachineRoutes);

// Health check
app.get('/', (req, res) => {
    res.json({ 
        status: 'DB Server running',
        services: {
            database: 'Connected',
            mqtt: mqttService.isConnected ? 'Connected' : 'Disconnected',
            monitoring: 'Running'
        },
        timestamp: new Date().toISOString() 
    });
});

// =================================================================
// START SERVER & SERVICES
// =================================================================
const PORT = process.env.DB_PORT || 5001;
server.listen(PORT, async () => {
    console.log(`✅ DB Server running on port ${PORT}`);
    console.log(`🔄 MQTT monitoring active`);
    console.log(`📢 Notification system active`);

    // Start MQTT service instead of Modbus
    try {
        await mqttService.startService();
    } catch (error) {
        console.error('❌ Failed to start MQTT service:', error.message);
        process.exit(1);
    }
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down server...');
    await mqttService.stop();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('\n🛑 Shutting down server...');
    await mqttService.stop();
    process.exit(0);
});