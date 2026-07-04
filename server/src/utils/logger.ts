import winston from 'winston';

const { combine, timestamp, colorize, printf, json } = winston.format;

const devFormat = printf(({ level, message, timestamp: ts, ...meta }) => {
  const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `${ts} [${level}]: ${message}${extra}`;
});

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), json()),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
  ],
});

// Console output on every environment — container orchestrators (Docker,
// Kubernetes, most PaaS log drivers) capture stdout/stderr, not files inside
// the container filesystem. Without this, `docker logs` would show nothing
// in production even though logs/*.log has everything. Dev gets a
// human-readable colorized format; production gets structured JSON so log
// aggregators (CloudWatch, Datadog, etc.) can parse it.
logger.add(
  new winston.transports.Console({
    format:
      process.env.NODE_ENV !== 'production'
        ? combine(colorize(), timestamp({ format: 'HH:mm:ss' }), devFormat)
        : combine(timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), json()),
  })
);

export default logger;
