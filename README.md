# CAMPUS360

CAMPUS360 is a smart campus management system for students, faculty, and administrators. It is built as independent microservices, each with its own PostgreSQL database, container, and deployment. The browser talks only to an API Gateway. The gateway checks JWTs before any campus data is returned.

Detailed documentation:

- [Run the project](docs/RUN.md) — stop the stack, start everything, or start each service alone
- [Documentation index](docs/README.md)
- [User guide](docs/USER_GUIDE.md) — screens, seed figures, and what each role can do
- [Demonstration script](docs/DEMONSTRATION.md) — the five evaluation criteria, with commands
- [API reference](docs/API_REFERENCE.md) — routes, bodies, and status codes
- [Architecture](architecture/ARCHITECTURE.md), [databases](architecture/DATABASE_DESIGN.md), [communication](architecture/SERVICE_COMMUNICATION.md), [security](architecture/SECURITY.md), [deployment](architecture/DEPLOYMENT.md)

## 1. Project introduction

Students see attendance, courses, a weekly timetable, fees, complaints, and notifications. Faculty mark attendance and review complaints. Administrators manage people, courses, fees, announcements, and a live system-health board.

Demo accounts are seeded on first boot, so the dashboards are populated as soon as the stack is healthy.

## 2. Problem statement

A campus ERP has to keep working when one academic service fails, and it has to keep student data, attendance, fees, and notifications in separate ownership boundaries. A single shared database would hide those boundaries. CAMPUS360 splits the work so that:

- authentication is decided once, at the gateway
- student profile data can load even when attendance is down
- a fee payment is recorded even when the notification service is down
- the payment still produces an in-app notification once that service recovers

## 3. Project objectives

- Give ADMIN, FACULTY, and STUDENT distinct dashboards and permissions.
- Run seven backend services plus a gateway, each in its own container.
- Give every service its own database and Prisma schema.
- Make one synchronous REST call (student to attendance) and one asynchronous event (`PaymentSuccessful`).
- Show that stopping attendance does not take down login, profile, courses, fees, or complaints.
- Check authentication at the API Gateway.

## 4. Technologies used

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS, Recharts, Lucide, Axios
- Backend: Node.js, Express, TypeScript, Prisma
- Data: PostgreSQL 16, one instance per service
- Messaging: RabbitMQ, durable queues, persistent messages, publisher confirms
- Security: JWT, bcrypt, role checks, HttpOnly cookies
- Delivery: Docker Compose for local use, Kubernetes manifests for Minikube

## 5. Microservices architecture

```mermaid
flowchart LR
  UI[Next.js] --> GW[API Gateway]
  GW --> U[User]
  GW --> S[Student]
  GW --> A[Attendance]
  GW --> C[Course]
  GW --> F[Fee]
  GW --> N[Notification]
  GW --> P[Complaint]
  S -->|REST| A
  F -->|PaymentSuccessful| Q[(RabbitMQ)]
  Q --> N
```

Details and the database diagram are in [architecture/ARCHITECTURE.md](architecture/ARCHITECTURE.md).

## 6. Description of each service

| Service | Responsibility |
| --- | --- |
| API Gateway | Single entry point, JWT and role checks, routing, timeouts, request logs, rate limits, health aggregation |
| User | Register, login, bcrypt passwords, JWT issue, profiles, activity log. Database `user_db` |
| Student | Profiles, departments, enrollments, dashboard. Calls attendance for the percentage. Database `student_db` |
| Attendance | Mark and report attendance. Percentage is present / conducted × 100. Database `attendance_db` |
| Course | Courses, faculty assignment, enrollments, weekly timetable. Database `course_db` |
| Fee | Fee structures, balances, simulated payments, transactional outbox. Database `fee_db` |
| Notification | In-app notifications and announcements. Consumes `PaymentSuccessful`. Database `notification_db` |
| Complaint | Submit, track, assign, and update complaints. Database `complaint_db` |

Business rules live in each service's `src/services` layer. Route handlers only parse the request and send the response.

## 7. Database isolation

There are seven PostgreSQL containers: `user_db`, `student_db`, `attendance_db`, `course_db`, `fee_db`, `notification_db`, and `complaint_db`. Each service has its own `DATABASE_URL`, Prisma schema, and migration. Services copy shared identifiers such as `STU001` as strings. They do not join across databases. See [architecture/DATABASE_DESIGN.md](architecture/DATABASE_DESIGN.md).

## 8. Synchronous communication

Opening the student dashboard runs this path:

1. The UI calls `GET /api/students/me/dashboard` on the gateway.
2. The gateway verifies the cookie and forwards the call to student service.
3. Student service calls `GET /internal/attendance/:studentId/summary` with a 3 second timeout.
4. Attendance service returns the percentage. For the demo student that is 87.
5. Student service merges the profile and the percentage.

If attendance does not answer, the profile is still returned and attendance is marked `temporarily_unavailable`. See [architecture/SERVICE_COMMUNICATION.md](architecture/SERVICE_COMMUNICATION.md).

## 9. Asynchronous communication

1. A student submits a simulated payment.
2. Fee service writes the `SUCCESS` payment and an outbox row in one transaction, then returns 201.
3. A publisher confirm sends `PaymentSuccessful` to RabbitMQ. If the broker is down, the outbox row is retried every 5 seconds.
4. Notification service consumes the durable queue, inserts one notification, and acks.
5. The UI shows the payment notification.

The payment API does not call notification service. Stopping notification service leaves the payment successful and the message waiting in `payment.successful`.

## 10. RabbitMQ event

```json
{
  "eventId": "unique-event-id",
  "eventType": "PaymentSuccessful",
  "studentId": "STU001",
  "paymentId": "PAY001",
  "amount": 25000,
  "timestamp": "ISO_DATE"
}
```

Topology: durable topic exchange `campus360.events`, durable queue `payment.successful`, dead-letter exchange `campus360.dlx`, queue `payment.successful.dlq`. Messages are persistent. `eventId` is unique in `notification_db`, so a redelivery does not create a second notification. A handler error is retried up to 5 times and then dead-lettered.

## 11. API Gateway security

Public routes are login, registration, and the health endpoints. Every other `/api` route requires a valid JWT. The gateway reads the HttpOnly `token` cookie or an `Authorization: Bearer` header, checks the signature and expiry, then sets `x-user-id`, `x-user-role`, `x-user-email`, and `x-user-name`. It also sets `x-internal-key`. Client-supplied copies of those headers are removed first.

Role rules reject students on admin routes and reject faculty writes to fee structures. Upstream calls time out after 8 seconds. Login is limited to 20 requests a minute. Other traffic is limited to 300 a minute.

## 12. JWT authentication

Passwords are stored as bcrypt hashes. User service signs the JWT. The gateway stores it in an HttpOnly cookie and does not return the token in the login JSON. `Secure` is off for local HTTP and on when `COOKIE_SECURE=true`. Invalid or missing tokens receive 401. The wrong role receives 403. Secrets stay in environment variables and the Kubernetes Secret `campus360-secrets`. See [architecture/SECURITY.md](architecture/SECURITY.md).

## 13. Docker setup

Step-by-step PowerShell commands for stopping the stack, starting every container, and starting each service in its own terminal are in [docs/RUN.md](docs/RUN.md).

```bash
docker compose up --build -d
```

- UI: http://localhost:3010
- Gateway: http://localhost:8080
- RabbitMQ management: http://localhost:15672 (`campus360` / `campus360_mq_pass`)

Host port 3010 is used so the UI does not collide with another app already bound to port 3000. The container itself still listens on 3000.

```bash
docker compose ps
docker compose logs -f
node tests/integration.mjs
docker compose down
```

The first boot migrates and seeds. Later boots keep the existing data. `docker compose down -v` deletes that data.

## 14. Minikube deployment

Manifests are in `infrastructure/kubernetes` (namespace `campus360`, Deployments, Services, ConfigMap, Secret, PVCs, probes). Apply them with:

```bash
minikube start --cpus=4 --memory=6144 --driver=docker
eval "$(minikube -p minikube docker-env)"
# build campus360/<service>:1.0.0 inside that Docker daemon — see architecture/DEPLOYMENT.md
kubectl apply -k infrastructure/kubernetes
kubectl get pods -n campus360
minikube service frontend -n campus360 --url
```

Or run `infrastructure/scripts/deploy-minikube.ps1` (Windows) or `infrastructure/scripts/deploy-minikube.sh`.

Frontend NodePort is 30030. Gateway NodePort is 30080. Pods apply migrations and seed on startup.

Minikube 1.39 is installed and the `campus360` namespace has been applied. Open the UI with `kubectl port-forward -n campus360 svc/frontend 3010:3000`. From Git Bash, run `powershell.exe -File infrastructure/scripts/deploy-minikube.ps1` with forward slashes.

## 15. Demo login credentials

Password for every demo account: `Campus@123`

| Role | Email | Person |
| --- | --- | --- |
| ADMIN | admin@campus360.com | Aditi Menon |
| FACULTY | faculty@campus360.com | Dr. Anita Sharma |
| STUDENT | student@campus360.com | Sanidhya Singh, USN 1MS22CS001 |

The seed also includes 22 students, 6 faculty members, 11 courses, attendance, fees, complaints, notifications, and a Monday–Saturday timetable. Other seeded users use the same password.

## 16. API endpoint documentation

The full list, with request bodies and status codes, is in [docs/API_REFERENCE.md](docs/API_REFERENCE.md). All paths below are on the gateway. Protected routes need the session cookie.

| Method | Path | Who |
| --- | --- | --- |
| POST | /api/auth/login, /api/auth/register | public |
| POST | /api/auth/logout | any role |
| GET | /api/auth/me | any role |
| GET | /api/students/me, /api/students/me/dashboard | student |
| GET | /api/students | faculty, admin |
| POST | /api/admin/students, /api/admin/faculty | admin |
| GET | /api/attendance/me | student |
| POST | /api/attendance/sessions | faculty, admin |
| GET | /api/courses, /api/courses/me, /api/timetable/me | signed in |
| POST | /api/courses, /api/timetable, /api/admin/enrollments | admin |
| GET | /api/fees/me/summary | student |
| POST | /api/fees/pay | student |
| GET/POST | /api/fees/structures | admin |
| GET/POST | /api/complaints | read: signed in, create: student |
| PATCH | /api/complaints/:id | faculty, admin |
| GET | /api/notifications | signed in |
| POST | /api/announcements | admin |
| GET | /api/admin/overview, /api/admin/health, /api/admin/activity | admin |
| GET | /api/faculty/overview | faculty |
| GET | /api/health | public |

`GET /api/students/profile` is not a route. The profile endpoint is `GET /api/students/me`. Calling it without a cookie returns 401.

## 17. Resilience demonstration

Compose (verified in this project):

```bash
docker stop campus360-attendance-service
```

Then sign in as the student and open the dashboard. The name, USN, department, and semester still load. The attendance card says the figure is temporarily unavailable. Courses, fees, and complaints still respond. Restore the service:

```bash
docker start campus360-attendance-service
```

Minikube:

```bash
kubectl scale deployment attendance-service -n campus360 --replicas=0
kubectl scale deployment attendance-service -n campus360 --replicas=1
```

The admin **System Health** page polls `GET /api/admin/health`. Cards show API Gateway, the seven services, and RabbitMQ with UP or DOWN and the last check time. Attendance is flagged when it is down. Those values come from live `/health` calls, not from a fixed list of statuses.

Payment resilience: stop `notification-service`, pay a pending fee, and the payment still returns SUCCESS. Start the service again and the `PaymentSuccessful` message already sitting in the queue is consumed.

`node tests/integration.mjs` covers login, a bad password, a missing token, role rejection, the 87% attendance summary, courses, timetable, payment notification, complaints, health, and the notification-service outage. `RUN_RESILIENCE=true node tests/integration.mjs` also stops attendance and checks the fallback.

## 18. Troubleshooting

- UI will not open on port 3000. Use http://localhost:3010.
- A service stays unhealthy. Read `docker compose logs <service>`. The usual cause is its database not ready yet. The entrypoint retries migration.
- Login returns 401 for the demo password. The password is `Campus@123`, including the capital C and the `@`.
- Dashboard attendance stays unavailable. Check `docker compose ps attendance-service`. After a stop/start, wait until the container is healthy.
- A payment has no notification yet. Check `docker compose logs fee-service` for `Published PaymentSuccessful` and `notification-service` for `Consumed PaymentSuccessful`. If the consumer was down, the message remains in `payment.successful` until it starts.
- Seed data looks stale. Seeds do not reset existing rows. Recreate volumes with `docker compose down -v` and start again.
- Kubernetes image pull errors. Compose tags are `campus360-<name>:latest`. The cluster expects `campus360/<name>:1.0.0` built inside `minikube docker-env`.
- Gateway restarts on a bad login. That was an unhandled async error and is caught by the gateway error handler. Rebuild the gateway image if you are on an older build.

## 19. Screenshots

The running UI is http://localhost:3010/login. Capture these views while demonstrating:

1. Split-screen login with the three demo accounts.
2. Student dashboard for Sanidhya: attendance, six courses, pending fees, complaints, charts, upcoming classes.
3. Attendance page with subject bars and the history table.
4. Weekly timetable with the current day highlighted.
5. Fees page, the simulated Pay Now dialog, and a receipt.
6. Complaints and notifications.
7. Faculty dashboard and the mark-attendance form.
8. Admin overview charts and the System Health board, including attendance scaled to zero replicas.

No screenshot files are stored in the repository. Take them from the running app.

## 20. Mapping to the 20-mark rubric

| Criterion | Marks | Where it is satisfied |
| --- | --- | --- |
| Deployment on Minikube | 5 | `infrastructure/kubernetes`, namespace `campus360`, probes, PVCs, ConfigMap, Secret, `deploy-minikube.ps1`. Cluster start was not possible here because `minikube` is not installed. Compose deployment was built and run. |
| Each microservice has its own database | 4 | Seven PostgreSQL instances and seven Prisma schemas. No shared database and no cross-database joins. |
| One synchronous call and one asynchronous event | 4 | Student service `GET /internal/attendance/:id/summary`. Fee service publishes `PaymentSuccessful`; notification service consumes it. |
| Resilience when one service is down | 4 | Attendance timeout and fallback. Other modules keep serving. Admin health page reports live status. `docker stop campus360-attendance-service` was exercised. |
| Authentication checked at the API Gateway | 3 | JWT cookie verified before proxying. 401 without a token, 403 for the wrong role. Services additionally require the internal key. |

## Layout

```
frontend/                 Next.js app
api-gateway/              JWT gateway
services/                 seven microservices
infrastructure/docker/    Dockerfiles and entrypoint
infrastructure/kubernetes Kubernetes manifests
infrastructure/scripts/   Minikube deploy scripts
infrastructure/seed-data/ catalog.json
architecture/             design notes
tests/integration.mjs     API checks against the gateway
docker-compose.yml
```

## Verification already run

Against the Compose stack on this machine:

- Student, faculty, and admin login succeed, and the login JSON does not contain the JWT.
- A wrong password returns 401. A request with no cookie returns 401. A student calling the admin overview returns 403. A faculty fee-structure write returns 403.
- `STU001` dashboard reports USN `1MS22CS001`, 6 courses, and 87% attendance from the live attendance service.
- A simulated payment publishes `PaymentSuccessful` and the notification service consumes it.
- Stopping notification service still returns a successful payment. After the service starts, it consumes the queued event.
- Stopping attendance service still returns the student profile, fees, and courses, with `attendance.available` false.
- Admin health reports RabbitMQ up.

Minikube was started on this machine. `kubectl get pods -n campus360` showed every deployment running, and a student login through the forwarded gateway returned USN `1MS22CS001`, 6 courses, and 87% attendance.
