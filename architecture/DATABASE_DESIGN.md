# Database design

Each microservice owns one PostgreSQL 16 database. The service process is the only client of that database. There is no shared instance with seven logical databases, and there is no query that joins tables across services.

Identifiers such as `STU001`, `FAC001`, and `CRS501` are copied as strings when another service needs to remember who or what a row is about. Those strings are not foreign keys.

| Database | Container | Host port | Service port | Prisma schema |
| --- | --- | --- | --- | --- |
| user_db | campus360-user-db | 54321 | user-service:4001 | services/user-service/prisma |
| student_db | campus360-student-db | 54322 | student-service:4002 | services/student-service/prisma |
| attendance_db | campus360-attendance-db | 54323 | attendance-service:4003 | services/attendance-service/prisma |
| course_db | campus360-course-db | 54324 | course-service:4004 | services/course-service/prisma |
| fee_db | campus360-fee-db | 54325 | fee-service:4005 | services/fee-service/prisma |
| notification_db | campus360-notification-db | 54326 | notification-service:4006 | services/notification-service/prisma |
| complaint_db | campus360-complaint-db | 54327 | complaint-service:4007 | services/complaint-service/prisma |

Connection user is `campus360`. The lab password is `campus360_db_pass`. Inside Compose and Kubernetes the hostname is the database Service name (`user-db`, `student-db`, and so on) on port 5432.

Each service ships `prisma/migrations/20251210000000_init`. The container entrypoint runs `prisma migrate deploy`, then `node dist/seed.js` when `SEED_ON_START=true`. A seed returns immediately if its main table already has rows, so a restart does not duplicate people or payments.

Money is stored as integer rupees. Dates for attendance sessions and dates of birth are PostgreSQL `date` values.

## user_db

### users

| Column | Type | Notes |
| --- | --- | --- |
| id | text, primary key | `ADM001`, `FAC001`, `STU001` |
| email | text, unique | stored lowercase |
| password_hash | text | bcrypt, cost 10 |
| role | enum | `ADMIN`, `FACULTY`, `STUDENT` |
| first_name, last_name | text | |
| phone, department, designation, cabin | text, nullable | |
| is_active | boolean | default true. Disabled accounts cannot log in |
| created_at, updated_at | timestamptz | |

### user_sessions

| Column | Type | Notes |
| --- | --- | --- |
| id | text | cuid |
| user_id | text | foreign key to users, cascade delete |
| jti | text, unique | JWT id |
| expires_at | timestamptz | 12 hours, or 7 days when remember me is set |
| created_at | timestamptz | |

The gateway does not look this table up on every request. It verifies the JWT signature. Logout deletes the user's session rows.

### activity_logs

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| user_id | text, nullable | set null if the user is removed |
| action | text | `LOGIN`, `LOGOUT`, `REGISTER`, and similar |
| details | text, nullable | |
| created_at | timestamptz | shown on the admin Activity page |

## student_db

### departments

| Column | Type | Notes |
| --- | --- | --- |
| id | text | department code, such as `CSE` |
| code | text, unique | |
| name | text | Computer Science and Engineering, and the other schools |

### students

| Column | Type | Notes |
| --- | --- | --- |
| id | text | same id as the user, `STU001` |
| user_id | text, unique | copy of the user id. Not a foreign key into user_db |
| usn | text, unique | `1MS22CS001` |
| first_name, last_name, email | text | email unique |
| phone, address | text, nullable | |
| department_id | text | foreign key to departments inside this database |
| semester | int | |
| section | text | `A` or `B` |
| batch | text | `2022-26` |
| cgpa | float | |
| admission_year | int | |
| date_of_birth | date, nullable | |
| status | text | default `ACTIVE` |
| created_at, updated_at | timestamptz | |

### enrollments

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| student_id | text | foreign key to students |
| course_id, course_code, course_name | text | copied from the course catalog. course_id is not a foreign key into course_db |
| credits, semester | int | |
| academic_year | text | |
| faculty_name | text, nullable | |

Unique on `(student_id, course_id)`. Sanidhya (`STU001`) has six rows here. That count is what the dashboard card uses. The attendance percentage is not a column in this database.

## attendance_db

### attendance_subjects

| Column | Type | Notes |
| --- | --- | --- |
| id | text | subject id |
| code, name | text | |
| course_id, course_code | text | copies, not foreign keys into course_db |

### attendance_sessions

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| subject_id | text | foreign key to attendance_subjects |
| course_id, section | text | |
| faculty_id, faculty_name | text | copies of the faculty user |
| date | date | |
| topic | text, nullable | |
| created_at | timestamptz | |

### attendance_records

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| session_id | text | cascade delete with the session |
| student_id, student_name, usn | text | |
| status | enum | `PRESENT`, `ABSENT`, `LATE` |
| marked_by | text | faculty or admin id |
| marked_at | timestamptz | |

Unique on `(session_id, student_id)`.

Percentage = present records / all records for that student × 100. `LATE` stays in the history and is not added to the present count. The seed for `STU001` is exactly 87 present and 100 conducted.

## course_db

### courses

| Column | Type | Notes |
| --- | --- | --- |
| id | text | `CRS501` |
| code | text, unique | `CS501` |
| name | text | |
| credits, semester | int | |
| department | text | |
| description | text, nullable | |
| created_at, updated_at | timestamptz | |

### subjects

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| course_id | text | foreign key to courses |
| code, name | text | |
| credits | int | |

### course_assignments

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| course_id | text | |
| subject_id, faculty_id, faculty_name, section | text | faculty_id is a copy |
| academic_year | text | |

Unique on `(course_id, faculty_id, section)`.

### timetable

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| course_id | text | |
| subject_id, subject_name, course_code | text | |
| faculty_id, faculty_name | text | |
| day_of_week | text | Monday through Saturday |
| start_time, end_time | text | `08:30`, `09:30` |
| room, section | text | |
| semester | int | |

### course_enrollments

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| course_id | text | |
| student_id, student_name, usn, section | text | |
| semester | int | |
| academic_year | text | |

Unique on `(course_id, student_id)`. This is the course service's own copy of who sits in a class. Student service keeps a separate copy in `student_db.enrollments`. The admin enroll action writes both through the gateway. There is no cross-database constraint keeping them aligned.

## fee_db

### fee_structures

| Column | Type | Notes |
| --- | --- | --- |
| id | text | `FEE-CSE-5` |
| name, department | text | |
| semester | int | |
| academic_year | text | |
| tuition, library_fee, lab_fee, exam_fee, other_fee, total_amount | int | rupees |

`FEE-CSE-5` totals 75000.

### student_fees

| Column | Type | Notes |
| --- | --- | --- |
| id | text | cuid. This is the `studentFeeId` sent to pay |
| student_id, student_name, usn | text | |
| fee_structure_id | text | foreign key inside fee_db |
| academic_year | text | |
| semester | int | |
| total_amount, paid_amount, pending_amount | int | |
| status | text | `PENDING`, `PARTIAL`, or `PAID` |

Unique on `(student_id, academic_year, semester)`.

On a fresh seed, `STU001` has paid 70000 and pending 5000. The integration test pays the rest, so a machine that has run the tests shows pending 0. That is recorded data, not a second source of truth.

### payments

| Column | Type | Notes |
| --- | --- | --- |
| id | text | `PAY001` or `PAY` plus a time suffix |
| student_id, student_fee_id | text | |
| amount | int | |
| method | text | `UPI`, `CARD`, `NET_BANKING` |
| status | enum | `PENDING`, `SUCCESS`, `FAILED` |
| transaction_ref | text | simulated |
| receipt_number | text, unique | `RCP-2026-...` |
| paid_at | timestamptz, nullable | |
| created_at | timestamptz | |

A simulated pay call inserts `SUCCESS` only. The seed also contains one failed payment for Sanidhya (`PAY003`, ₹5,000) so the history is not only successes.

### outbox_events

| Column | Type | Notes |
| --- | --- | --- |
| id | text | same value as the event id |
| event_type | text | `PaymentSuccessful` |
| payload | jsonb | the event body |
| published | boolean | false until the broker confirms |
| attempts | int | |
| last_error | text, nullable | |
| created_at, published_at | timestamptz | |

The payment, the balance update, and this row commit together. A later failure to reach RabbitMQ leaves `published` false. A timer every 5 seconds retries unpublished rows. The payment API does not wait for notification service.

## notification_db

### notifications

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| event_id | text, unique, nullable | the payment event id. A second delivery of the same id does not insert another row |
| recipient_id | text | `STU001` or a faculty or admin id |
| title, message, type | text | types include `PAYMENT`, attendance alerts, and announcements |
| is_read | boolean | default false |
| metadata | jsonb, nullable | original event |
| created_at | timestamptz | |

### announcements

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| title, message, audience | text | |
| event_date | timestamptz, nullable | |
| created_by | text | admin id |
| created_at | timestamptz | |

Creating an announcement also inserts notification rows for the chosen audience. Those inserts happen in notification service. They are not a join to user_db.

## complaint_db

### complaints

| Column | Type | Notes |
| --- | --- | --- |
| id | text | `CMP001` |
| student_id, student_name, usn | text | |
| category, subject, description | text | |
| status | enum | `SUBMITTED`, `UNDER_REVIEW`, `RESOLVED`, `REJECTED` |
| priority | text | `LOW`, `MEDIUM`, `HIGH`. Default `MEDIUM` |
| assigned_to, assignee_name | text, nullable | |
| created_at, updated_at | timestamptz | |

The seed's active complaint for Sanidhya is `CMP001` in `UNDER_REVIEW`. `CMP006` is `RESOLVED`, so a fresh database shows one active complaint on his card. Extra complaints appear after the integration test.

### complaint_comments

| Column | Type | Notes |
| --- | --- | --- |
| id | text | |
| complaint_id | text | cascade delete |
| author_id, author_name, author_role | text | copied from the JWT at write time |
| message | text | |
| created_at | timestamptz | |

## Why a column is copied instead of joined

Attendance needs a student name on a register even if student service is down. Fees need a USN on a receipt even if student service is down. The copy is taken when the row is written. Later renames in student service do not rewrite history in the other databases. That is the isolation the lab asks for.
