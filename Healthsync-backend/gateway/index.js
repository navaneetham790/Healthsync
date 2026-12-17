const express = require('express');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 8081;

const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:8082';
const HEALTH_SERVICE_URL = process.env.HEALTH_SERVICE_URL || 'http://localhost:8083';
const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8084';

app.use(cors());

// Log requests
app.use((req, res, next) => {
  console.log(`[Gateway] ${req.method} ${req.path}`);
  next();
});

const PROXY_TIMEOUT_MS = Number(process.env.PROXY_TIMEOUT_MS || 15000);

function createServiceProxy(target, extraOptions = {}) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    proxyTimeout: PROXY_TIMEOUT_MS,
    timeout: PROXY_TIMEOUT_MS,
    onError(err, req, res) {
      console.error(`[Gateway] Proxy error for ${req.method} ${req.originalUrl} -> ${target}: ${err.message}`);
      if (!res.headersSent) {
        const status = err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT' ? 504 : 502;
        res.status(status).json({
          message: 'Upstream HealthSync service is unavailable or timed out.',
          error: err.code || err.message,
        });
      }
    },
    ...extraOptions,
  });
}

// Routing Rules
// 1. Auth and Admin always go to User Service
app.use('/api/auth', createServiceProxy(USER_SERVICE_URL));
app.use('/api/admin', createServiceProxy(USER_SERVICE_URL));
app.use('/api/doctor-applications', createServiceProxy(USER_SERVICE_URL));

// 2. Doctor specific routes routing:
// Profile, Workers, Settings, Health Records, and Prescriptions go to User Service
app.use('/api/doctor/profile', createServiceProxy(USER_SERVICE_URL));
app.use('/api/doctor/settings', createServiceProxy(USER_SERVICE_URL));
app.use('/api/doctor/health-records', createServiceProxy(USER_SERVICE_URL));
app.use('/api/doctor/prescriptions', createServiceProxy(USER_SERVICE_URL));
const doctorWorkersHealthProxy = createServiceProxy(HEALTH_SERVICE_URL);
const doctorWorkersUserProxy = createServiceProxy(USER_SERVICE_URL);
app.use('/api/doctor/workers', (req, res, next) => {
  // If the path is workers/:workerId/qr, it should go to Health Service
  if (req.path.includes('/qr')) {
    return doctorWorkersHealthProxy(req, res, next);
  }
  return doctorWorkersUserProxy(req, res, next);
});
// Other Doctor routes (appointments, risk-prediction) go to Health Service
app.use('/api/doctor', createServiceProxy(HEALTH_SERVICE_URL));

// 3. Worker specific routes routing:
// Profiles, Settings, Health Records, and Prescriptions go to User Service
app.use('/api/worker/profile', createServiceProxy(USER_SERVICE_URL));
app.use('/api/worker/settings', createServiceProxy(USER_SERVICE_URL));
app.use('/api/worker/healthrecords', createServiceProxy(USER_SERVICE_URL));
app.use('/api/worker/prescriptions', createServiceProxy(USER_SERVICE_URL));
// Other Worker routes (appointments, riskprediction, qr) go to Health Service
app.use('/api/worker', createServiceProxy(HEALTH_SERVICE_URL));

// 4. Public API routes (e.g., QR profile view)
app.use('/api/public/workers', createServiceProxy(USER_SERVICE_URL));
app.use('/api/internal', createServiceProxy(USER_SERVICE_URL));
app.use('/api/public', createServiceProxy(HEALTH_SERVICE_URL));

// 5. ML Service routes (AI Risk Prediction)
app.use('/api/ml', createServiceProxy(ML_SERVICE_URL, {
  pathRewrite: { '^/api/ml': '' }
}));

// Default health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'UP', gateway: true });
});

app.listen(PORT, () => {
  console.log(`[Gateway] API Gateway running on port ${PORT}`);
  console.log(`[Gateway] Routing /api/auth, /api/admin, /api/doctor/profile, /api/doctor/workers (except /qr), /api/worker/profile -> ${USER_SERVICE_URL}`);
  console.log(`[Gateway] Routing /api/doctor (clinical), /api/worker (clinical) -> ${HEALTH_SERVICE_URL}`);
  console.log(`[Gateway] Routing /api/ml -> ${ML_SERVICE_URL}`);
});
