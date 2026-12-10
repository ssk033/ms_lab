# API reference

Base URL for direct calls: `http://localhost:8080`.

The UI does not call that host from the browser. Pages call `/api/...` on `http://localhost:3010`, and the Next.js route `app/api/[...path]/route.ts` forwards the request, including the cookie, to the gateway.

## Conventions

- Send `Content-Type: application/json`.
- Send the session as the cookie `token`, or as `Authorization: Bearer <jwt>`.
- The login JSON does not contain the JWT. The gateway sets the cookie.
- Protected routes without a token return `401 {"message":"Unauthorized"}`. An expired token returns `401 {"message":"Session expired"}`. The wrong role returns `403 {"message":"Forbidden"}`.
- A down or slow upstream service returns `503` or `504` from the gateway. The student dashboard is the exception for attendance: student service answers `200` and sets `attendance.available` to `false`.
- Validation errors from a service use `400` and a `message`.
- Gateway rate limits: 300 requests per minute per client, and 20 login attempts per minute.
- Upstream timeout is 8 seconds. Health probes time out at 2.5 seconds.

The gateway strips any client `x-user-*` and `x-internal-key` headers, then sets:

| Header | Value |
| --- | --- |
| x-internal-key | shared service key |
| x-user-id | JWT `sub`, for example `STU001` |
| x-user-role | `ADMIN`, `FACULTY`, or `STUDENT` |
| x-user-email | email |
| x-user-name | URI-encoded display name |

Services reject requests that arrive without `x-internal-key`, except `/health`, `/health/live`, and `/health/ready`.

## Health

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| GET | `/api/health` | public | `{ "status": "UP", "service": "api-gateway" }` |
| GET | `/health/live` | public, on each process | process is up |
| GET | `/health/ready` | public, on each process | database accepts a query |
| GET | `/api/admin/health` | ADMIN | live cards for the gateway, seven services, and RabbitMQ |

Admin health shape:

```json
{
  "checkedAt": "2026-12-10T02:44:00.000Z",
  "attendanceAvailable": true,
  "services": [
    {
      "key": "attendance-service",
      "name": "Attendance Service",
      "status": "UP",
      "latencyMs": 10,
      "checkedAt": "2026-12-10T02:44:00.000Z",
      "details": "Health endpoint responded",
      "endpoint": "/health"
    }
  ]
}
```

`status` is `UP`, `DOWN`, or `DEGRADED`. Notification service reports `DEGRADED` with HTTP 200 when its database is up and RabbitMQ is not, so the pod stays ready. The RabbitMQ card includes `extra.queue`, `extra.messages`, and `extra.consumers` for `payment.successful`.

## Authentication

### POST `/api/auth/login`

Public.

```json
{ "email": "student@campus360.com", "password": "Campus@123", "rememberMe": true }
```

`200`:

```json
{
  "user": {
    "id": "STU001",
    "email": "student@campus360.com",
    "role": "STUDENT",
    "firstName": "Sanidhya",
    "lastName": "Singh",
    "name": "Sanidhya Singh"
  }
}
```

Also sets `Set-Cookie: token=...; HttpOnly; SameSite=Lax; Path=/`. Remember me uses 7 days. Otherwise 12 hours. Unknown email, wrong password: `401 {"message":"Invalid email or password"}`. A disabled account: `403`.

### POST `/api/auth/register`

Public. Creates a user. The gateway also creates the student profile when the role is student, and compensates by deactivating the user if that second call fails.

```json
{
  "email": "new.student@campus360.com",
  "password": "Campus@123",
  "firstName": "New",
  "lastName": "Student",
  "phone": "9876501999",
  "department": "CSE",
  "usn": "1MS24CS099",
  "semester": 1,
  "section": "A"
}
```

Password rules: 8 or more characters, one uppercase letter, one number, one special character.

### POST `/api/auth/logout`

Any role. Clears the cookie and deletes that user's session rows when the user service is reachable.

### GET `/api/auth/me`

Any role. Returns the current user. If the user service is down, the gateway falls back to the claims already in the JWT so the session can keep using the other services.

## Students and faculty

| Method | Path | Roles | Notes |
| --- | --- | --- | --- |
| GET | `/api/students/me/dashboard` | STUDENT | Profile, enrollment count, attendance summary |
| GET | `/api/students/me` | STUDENT | Profile and enrollments |
| GET | `/api/students` | ADMIN, FACULTY | Directory |
| GET | `/api/students/:id` | any | One student. Students are limited to their own id inside the service |
| PATCH | `/api/students/:id` | ADMIN, STUDENT | Update profile fields |
| GET | `/api/departments` | any | Department list |
| POST | `/api/admin/students` | ADMIN | Creates the user and the student row |
| POST | `/api/admin/faculty` | ADMIN | Creates a faculty user |
| GET | `/api/faculty` | ADMIN, FACULTY | User list filtered to faculty by the caller |
| PATCH | `/api/faculty/:id` | ADMIN | Updates that user |
| PATCH | `/api/users/:id` | any | Non-admins may update only themselves, and cannot change `role` or `isActive` |
| GET | `/api/users/:id` | ADMIN, FACULTY | One user |

Dashboard attendance when the attendance service answers:

```json
{
  "student": { "id": "STU001", "usn": "1MS22CS001", "semester": 5 },
  "enrolledCourses": 6,
  "attendance": { "available": true, "percentage": 87, "present": 87, "total": 100 }
}
```

When it does not answer within 3 seconds, or the process is stopped:

```json
{
  "attendance": {
    "available": false,
    "status": "temporarily_unavailable",
    "message": "Attendance is temporarily unavailable"
  }
}
```

The HTTP status stays 200.

## Attendance

| Method | Path | Roles | Notes |
| --- | --- | --- | --- |
| GET | `/api/attendance/me` | STUDENT | Own summary, subjects, and history |
| GET | `/api/attendance/students/:studentId` | any | Students are rejected by the service unless the id is their own |
| GET | `/api/attendance/analytics` | ADMIN, FACULTY | Campus attendance stats |
| GET | `/api/attendance/faculty/summary` | FACULTY, ADMIN | Sessions marked by the caller |
| GET | `/api/attendance/sessions` | FACULTY, ADMIN | Session list |
| POST | `/api/attendance/sessions` | FACULTY, ADMIN | Mark a class |
| PATCH | `/api/attendance/records/:id` | FACULTY, ADMIN | Change one record |

Mark body:

```json
{
  "courseId": "CRS501",
  "subjectId": "SUB501",
  "subjectCode": "CS501",
  "subjectName": "Database Management Systems",
  "courseCode": "CS501",
  "section": "A",
  "date": "2026-12-10",
  "topic": "Normalisation",
  "records": [
    { "studentId": "STU001", "studentName": "Sanidhya Singh", "usn": "1MS22CS001", "status": "PRESENT" }
  ]
}
```

`status` is `PRESENT`, `ABSENT`, or `LATE`. Saving the same course, subject, section, and date updates the existing session.

Internal, not exposed by the gateway:

`GET /internal/attendance/:studentId/summary` on the attendance service. Student service calls it with the internal key. Percentage is `present / conducted * 100`. Late is not present.

## Courses and timetable

| Method | Path | Roles |
| --- | --- | --- |
| GET | `/api/courses` | any |
| GET | `/api/courses/me` | any. Students get enrollments. Faculty get assignments |
| GET | `/api/courses/:id` | any |
| GET | `/api/courses/:id/students` | ADMIN, FACULTY |
| POST | `/api/courses` | ADMIN |
| PATCH | `/api/courses/:id` | ADMIN |
| DELETE | `/api/courses/:id` | ADMIN |
| POST | `/api/courses/:id/assignments` | ADMIN. Body includes faculty id, name, section |
| POST | `/api/admin/enrollments` | ADMIN. Writes the course enrollment and the student enrollment |
| GET | `/api/timetable/me` | any |
| GET | `/api/timetable` | ADMIN, FACULTY |
| POST | `/api/timetable` | ADMIN |
| DELETE | `/api/timetable/:id` | ADMIN |

Timetable days are Monday through Saturday. "Today" is computed in Asia/Kolkata.

## Fees

| Method | Path | Roles |
| --- | --- | --- |
| GET | `/api/fees/me/summary` | STUDENT |
| GET | `/api/fees/me` | STUDENT |
| POST | `/api/fees/pay` | STUDENT |
| GET | `/api/fees/payments/:id` | STUDENT, ADMIN. Students can read only their own receipt |
| GET | `/api/fees` | ADMIN. All student fee rows |
| GET | `/api/fees/structures` | ADMIN |
| POST | `/api/fees/structures` | ADMIN |
| PATCH | `/api/fees/structures/:id` | ADMIN |
| GET | `/api/fees/analytics` | ADMIN. Monthly collections |

Pay body:

```json
{ "studentFeeId": "<student fee id>", "amount": 5000, "method": "UPI" }
```

`method` is `UPI`, `CARD`, or `NET_BANKING`. `amount` must be a positive integer no greater than `pendingAmount`. The student id is taken from the JWT, not from the body.

`201` returns the payment (`status: "SUCCESS"`), a receipt number, and the event id. The handler writes the payment, the new balance, and an outbox row in one transaction, then tries to publish. A RabbitMQ failure does not change the `201`. Amounts are integer rupees.

## Notifications and announcements

| Method | Path | Roles |
| --- | --- | --- |
| GET | `/api/notifications?limit=20` | any. Only the caller's rows |
| GET | `/api/notifications/unread-count` | any. `{ "unread": 3 }` |
| PATCH | `/api/notifications/:id/read` | any. Own row only |
| POST | `/api/notifications/read-all` | any |
| GET | `/api/announcements` | any |
| GET | `/api/announcements/upcoming` | any |
| POST | `/api/announcements` | ADMIN. Also creates notification rows for the audience |
| DELETE | `/api/announcements/:id` | ADMIN |

A payment notification has `type: "PAYMENT"`, title `Payment successful`, and a message such as `Payment of ₹5,000 was received. Receipt RCP-2026-575865.`

## Complaints

| Method | Path | Roles |
| --- | --- | --- |
| GET | `/api/complaints` | any. Students see only their own |
| GET | `/api/complaints/summary` | any |
| POST | `/api/complaints` | STUDENT |
| GET | `/api/complaints/:id` | any. A student who does not own it receives 403 |
| PATCH | `/api/complaints/:id` | ADMIN, FACULTY. Status, assignee |
| POST | `/api/complaints/:id/comments` | any. Students can comment on their own complaint |

Create body:

```json
{
  "studentName": "Sanidhya Singh",
  "usn": "1MS22CS001",
  "category": "Library",
  "subject": "Wi-Fi in the reading room",
  "description": "The reading room Wi-Fi drops every afternoon.",
  "priority": "LOW"
}
```

`priority` is `LOW`, `MEDIUM`, or `HIGH`. Status becomes `SUBMITTED`. Later values are `UNDER_REVIEW`, `RESOLVED`, and `REJECTED`. Ids look like `CMP007`.

## Aggregates

| Method | Path | Roles | Notes |
| --- | --- | --- | --- |
| GET | `/api/admin/overview` | ADMIN | Parallel calls. One failed service does not blank the others |
| GET | `/api/admin/activity` | ADMIN | User-service activity log |
| GET | `/api/faculty/overview` | FACULTY | Assigned courses, today's classes, complaint count |
| GET | `/api/search?q=sanidhya` | any | Students, courses, and faculty the role may see |

## Errors you should expect in a demo

| Action | Result |
| --- | --- |
| `GET /api/students/me` with no cookie | 401 |
| Student calls `GET /api/admin/overview` | 403 |
| Faculty calls `POST /api/fees/structures` | 403 |
| Pay more than the pending balance | 400 |
| Attendance container stopped, then `GET /api/students/me/dashboard` | 200, `attendance.available: false` |
| Attendance container stopped, then `GET /api/attendance/me` | 503 or 504 |
| Notification container stopped, then `POST /api/fees/pay` | 201, event stays in the queue |
