require('dotenv').config();
const express = require('express');
const path = require('path');
const http = require('http');

const accountRoutes = require('./src/routes/account');
const positionsRoutes = require('./src/routes/positions');
const ordersRoutes = require('./src/routes/orders');
const marketRoutes = require('./src/routes/market');
const portfolioRoutes = require('./src/routes/portfolio');
const assetsRoutes = require('./src/routes/assets');
const activitiesRoutes = require('./src/routes/activities');
const websocket = require('./src/websocket');
const alpaca = require('./src/alpaca');

const app = express();
const DEFAULT_PORT = Number.parseInt(process.env.PORT, 10) || 3000;
const MAX_PORT_ATTEMPTS = 25;

const startupWarnings = alpaca.getConfigWarnings();
if (startupWarnings.length) {
  console.warn('[Startup] Alpaca configuration warnings:');
  startupWarnings.forEach((warning) => console.warn(`[Startup] ${warning}`));
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/account', accountRoutes);
app.use('/api/positions', positionsRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/assets', assetsRoutes);
app.use('/api/activities', activitiesRoutes);

const server = http.createServer(app);

websocket.initWebSocketServer(server);

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Not found' });
});

const listenOnPort = (port) => {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };

    const onListening = () => {
      server.off('error', onError);
      const address = server.address();
      resolve(address && typeof address === 'object' ? address.port : port);
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
};

const printStartupBanner = (port) => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║    ALPACA TRADING DASHBOARD                            ║
║    Running on http://localhost:${port}                  ║
║    Paper Trading Mode                                ║
╚═══════════════════════════════════════════════════════════╝
  `);
};

const startServer = async () => {
  let port = DEFAULT_PORT;

  for (let attempt = 0; attempt < MAX_PORT_ATTEMPTS; attempt += 1) {
    try {
      const boundPort = await listenOnPort(port);
      printStartupBanner(boundPort);
      return boundPort;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') {
        throw error;
      }

      console.warn(`[Startup] Port ${port} is already in use, trying ${port + 1}...`);
      port += 1;
    }
  }

  throw new Error(`Unable to find an open port after ${MAX_PORT_ATTEMPTS} attempts starting from ${DEFAULT_PORT}`);
};

startServer().catch((error) => {
  console.error('[Startup] Failed to start server:', error.message);
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log('\nShutting down...');
  websocket.closeWebSocket();
  server.close(() => {
    process.exit(0);
  });
});

module.exports = app;
