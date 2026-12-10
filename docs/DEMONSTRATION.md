# Demonstration script

Use this order in a lab evaluation. The stack must already be up (`docker compose ps` shows healthy services). The UI is http://localhost:3010.

## 1. Minikube deployment — 5 marks

Minikube is installed and the `campus360` namespace is deployed. Every pod should be `Running` and `1/1`.

Show:

- `infrastructure/kubernetes/namespace.yaml` creates namespace `campus360`.
- `databases/postgres.yaml` is seven PostgreSQL Deployments, each with its own PVC and database name.
- `rabbitmq/rabbitmq.yaml` is a separate broker with a PVC.
- `deployments/*.yaml` is one Deployment per service, with a liveness probe on `/health/live` and a readiness probe on `/health/ready`.
- `secrets/secrets.yaml` and `configmaps/configmap.yaml` hold the JWT secret, internal key, and `SEED_ON_START`.
- `services/frontend.yaml` is NodePort 30030. `services/api-gateway.yaml` is NodePort 30080.

On a Minikube machine:

From Git Bash, use forward slashes. A backslash is an escape character there, so `infrastructure\scripts\...` is read as a single broken filename.

```bash
powershell.exe -File infrastructure/scripts/deploy-minikube.ps1
kubectl get pods -n campus360
minikube service frontend -n campus360 --url
```

Images must be built inside the Minikube Docker daemon as `campus360/<name>:1.0.0`. Compose tags (`campus360-<name>:latest`) are a different name and will not be pulled.

## 2. A database per service — 4 marks

```bash
docker compose ps
```

Point at the seven database containers and their host ports:

| Container | Database | Host port |
| --- | --- | --- |
| campus360-user-db | user_db | 54321 |
| campus360-student-db | student_db | 54322 |
| campus360-attendance-db | attendance_db | 54323 |
| campus360-course-db | course_db | 54324 |
| campus360-fee-db | fee_db | 54325 |
| campus360-notification-db | notification_db | 54326 |
| campus360-complaint-db | complaint_db | 54327 |

Each service directory has its own `prisma/schema.prisma` and `prisma/migrations`. There is no shared schema and no SQL that joins two of these databases. The student id `STU001` is copied as a string into the other databases.

```bash
docker exec campus360-user-db psql -U campus360 -d user_db -c "\dt"
docker exec campus360-fee-db psql -U campus360 -d fee_db -c "\dt"
```

## 3. One synchronous call and one asynchronous event — 4 marks

### Synchronous

Sign in as `student@campus360.com` and open the dashboard. The attendance card shows 87%. That number is not stored in `student_db`.

```bash
docker compose logs student-service --tail 20
```

Look for:

```text
Synchronous call: student-service -> attendance-service summary for STU001
```

The call is `GET http://attendance-service:4003/internal/attendance/STU001/summary`, with a 3 second timeout.

### Asynchronous

On a fresh database, open Fees and pay the ₹5,000 balance with UPI. The page returns success before the notification exists. Then open Notifications. The new item says the payment was received.

```bash
docker compose logs fee-service --tail 20
docker compose logs notification-service --tail 20
```

Look for `Published PaymentSuccessful <uuid>` and `Consumed PaymentSuccessful <uuid>` with the same id.

If this machine has already run `tests/integration.mjs`, Sanidhya's balance is already ₹0. Sign in as `aisha.khan@campus360.com` (same password) and pay ₹100 instead. Her fee record still has a pending balance.

## 4. Resilience — 4 marks

Leave the student dashboard and the admin System Health page ready.

```bash
docker stop campus360-attendance-service
```

Reload the student dashboard. Name, USN, department, and semester stay. The attendance card says it is temporarily unavailable. Open Courses and Fees. Both still load. Login still works if you sign out and back in.

On System Health, refresh. Attendance Service is DOWN. The other cards stay UP. The page shows a warning for attendance.

```bash
docker compose logs student-service --tail 10
```

Look for `Attendance service unavailable for STU001. Returning fallback.`

```bash
docker start campus360-attendance-service
```

Wait until the container is healthy, refresh the dashboard, and the percentage returns.

The Minikube form of the same demo:

```bash
kubectl scale deployment attendance-service -n campus360 --replicas=0
kubectl scale deployment attendance-service -n campus360 --replicas=1
```

Second resilience case, for the event:

```bash
docker stop campus360-notification-service
```

Pay a pending amount. The payment API still returns success. The message sits in the durable queue `payment.successful`.

```bash
docker start campus360-notification-service
```

The consumer acks the message and the notification appears. The payment was never rolled back.

## 5. Authentication at the gateway — 3 marks

With no cookie:

```bash
curl -i http://localhost:8080/api/students/me
```

The response is `401` and `{"message":"Unauthorized"}`.

Sign in and show that the JSON body has `user` and does not have `token`. The browser stored an HttpOnly cookie named `token`.

As the student, open `http://localhost:8080/api/admin/overview` in a tool that sends the cookie, or run:

```bash
node tests/integration.mjs
```

A student receives 403 on the admin overview. A faculty POST to `/api/fees/structures` receives 403. A wrong password receives 401.

Calling a service port directly, for example `http://localhost:4002/students/me`, fails the internal-key check. The gateway is the component that accepts the user JWT and adds `x-internal-key`.

## Automated check

```bash
node tests/integration.mjs
```

This covers invalid login, the three demo logins, a missing token, role rejection, the 87% summary, courses, timetable, the payment event, complaints, health, and a payment made while notification service is stopped.

```bash
set RUN_RESILIENCE=true
node tests/integration.mjs
```

On bash, use `RUN_RESILIENCE=true node tests/integration.mjs`. That extra step stops and starts the attendance container.
