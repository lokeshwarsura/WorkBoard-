const express = require('express');
const compression = require('compression');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');

const env = require('./config/env');
const AppError = require('./utils/AppError');
const apiRoutes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimit.middleware');
const {
  notFoundHandler,
  globalErrorHandler,
} = require('./middleware/error.middleware');

const app = express();

// Trust first proxy header (needed for accurate rate-limiting behind reverse proxies)
app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet());

// Strict CORS configuration allowing configured frontend origins and non-browser API clients (Postman/cURL)
const allowedOrigins = env.CLIENT_URL.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      const normalizedOrigin = origin ? origin.trim().replace(/\/+$/, '') : '';
      if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(
        new AppError(`Origin ${origin} is not allowed by CORS`, 403, 'CORS_ERROR')
      );
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  })
);

// Compress JSON/text API responses above 1 KB cleanly
app.use(compression({ threshold: 1024 }));

// Request logging in non-test environments
if (!env.isTest) {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

// Body parsers with payload size cap and HTTP-only cookie parser
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Strip MongoDB query operators ($ / .) from user input to mitigate NoSQL injection
app.use(mongoSanitize());

// General API rate limit
app.use('/api', apiLimiter);

// Mount modular API routes
app.use('/api', apiRoutes);

// 404 & Centralized Error Handler
app.use(notFoundHandler);
app.use(globalErrorHandler);

module.exports = app;
