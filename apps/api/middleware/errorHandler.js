const { applyCorsHeaders } = require('../config/cors');

const errorHandler = (err, req, res, next) => {
  console.error('Express Error Handler:', err);

  applyCorsHeaders(req, res);

  let statusCode = err.statusCode || res.statusCode;
  if (err.message === 'Not allowed by CORS') {
    statusCode = 403;
  } else if (statusCode === 200) {
    statusCode = 500;
  }
  
  const responseBody = {
    success: false,
    message: err.message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  };
  console.log('[ErrorHandler sending]:', JSON.stringify(responseBody));
  res.status(statusCode).json(responseBody);
};

module.exports = { errorHandler };
