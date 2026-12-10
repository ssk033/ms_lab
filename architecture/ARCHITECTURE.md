# CAMPUS360 architecture

Related pages: [user guide](../docs/USER_GUIDE.md), [API reference](../docs/API_REFERENCE.md), [database design](DATABASE_DESIGN.md), [communication](SERVICE_COMMUNICATION.md), [security](SECURITY.md), [deployment](DEPLOYMENT.md).

CAMPUS360 is a set of independently deployable services. The browser never calls a service port. Every user request enters the API Gateway, which checks the JWT and forwards the call with an internal key.

```mermaid
flowchart LR
  Browser[Next.js UI] --> Gateway[API Gateway]
  Gateway --> User[User Service]
  Gateway --> Student[Student Service]
  Gateway --> Attendance[Attendance Service]
  Gateway --> Course[Course Service]
  Gateway --> Fee[Fee Service]
  Gateway --> Notify[Notification Service]
  Gateway --> Complaint[Complaint Service]
  Student -->|REST summary| Attendance
  Fee -->|PaymentSuccessful| MQ[(RabbitMQ)]
  MQ --> Notify
  User --> UserDb[(user_db)]
  Student --> StudentDb[(student_db)]
  Attendance --> AttendanceDb[(attendance_db)]
  Course --> CourseDb[(course_db)]
  Fee --> FeeDb[(fee_db)]
  Notify --> NotifyDb[(notification_db)]
  Complaint --> ComplaintDb[(complaint_db)]
```

## Components

| Component | Port | Database | Owns |
| --- | --- | --- | --- |
| API Gateway | 8080 | none | JWT, RBAC, routing, rate limits, health aggregation |
| User Service | 4001 | user_db | accounts, passwords, JWT issue, activity |
| Student Service | 4002 | student_db | profiles, departments, enrollments, dashboard |
| Attendance Service | 4003 | attendance_db | sessions, records, percentage |
| Course Service | 4004 | course_db | courses, assignments, timetable |
| Fee Service | 4005 | fee_db | fee structures, balances, simulated payments, outbox |
| Notification Service | 4006 | notification_db | in-app notifications, announcements, RabbitMQ consumer |
| Complaint Service | 4007 | complaint_db | complaints and comments |
| Frontend | 3000 | none | role dashboards; proxies `/api` to the gateway |

Services share identifiers such as `STU001` as plain strings. There are no foreign keys across databases.

## Runtime boundaries

- Each service process has its own Prisma schema and its own PostgreSQL instance.
- A request is rejected by a service unless it carries `x-internal-key`. Only the gateway knows that key and the user JWT.
- Liveness probes hit `/health/live` and only prove the process is up. Readiness probes hit `/health/ready` and require the database.
- The notification service reports `DEGRADED` with HTTP 200 when its database is up and RabbitMQ is not, so a broker outage does not kill the pod while payments can still be recorded.

## What the gateway does that a service does not

Login, registration, student creation, faculty creation, enrollment, and announcements touch more than one service. Those sagas live in the gateway. A failed registration compensates by deactivating the user it just created. Dashboard summaries use `Promise.allSettled`, so one down service does not blank the admin or faculty overview.
