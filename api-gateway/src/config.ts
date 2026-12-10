import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: Number(process.env.PORT || 8080),
  jwtSecret: process.env.JWT_SECRET || 'campus360-demo-jwt-secret',
  internalKey: process.env.INTERNAL_API_KEY || 'campus360-internal-demo-key',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map((origin) => origin.trim()),
  upstreamTimeoutMs: Number(process.env.UPSTREAM_TIMEOUT_MS || 8000),
  healthTimeoutMs: Number(process.env.HEALTH_TIMEOUT_MS || 2500),
  urls: {
    user: process.env.USER_SERVICE_URL || 'http://user-service:4001',
    student: process.env.STUDENT_SERVICE_URL || 'http://student-service:4002',
    attendance: process.env.ATTENDANCE_SERVICE_URL || 'http://attendance-service:4003',
    course: process.env.COURSE_SERVICE_URL || 'http://course-service:4004',
    fee: process.env.FEE_SERVICE_URL || 'http://fee-service:4005',
    notification: process.env.NOTIFICATION_SERVICE_URL || 'http://notification-service:4006',
    complaint: process.env.COMPLAINT_SERVICE_URL || 'http://complaint-service:4007',
  },
  rabbit: {
    managementUrl: process.env.RABBITMQ_MANAGEMENT_URL || 'http://rabbitmq:15672',
    user: process.env.RABBITMQ_USER || 'campus360',
    password: process.env.RABBITMQ_PASSWORD || 'campus360_mq_pass',
  },
};
