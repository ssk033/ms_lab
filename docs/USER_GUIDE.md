# User guide

Open **http://localhost:3010**. The API is **http://localhost:8080**. RabbitMQ management is **http://localhost:15672** with user `campus360` and password `campus360_mq_pass`.

Every demo account uses the password `Campus@123`.

| Role | Email | Who | Lands on |
| --- | --- | --- | --- |
| Student | student@campus360.com | Sanidhya Singh, USN 1MS22CS001, CSE semester 5 section A | Student dashboard |
| Faculty | faculty@campus360.com | Dr. Anita Sharma, Professor, CSE | Faculty dashboard |
| Admin | admin@campus360.com | Aditi Menon | Admin dashboard |

The login page has a button for each account. It fills the email and password. Remember me is on by default and keeps the session for 7 days. Without it, the session lasts 12 hours.

A new student can register from the same page. The password needs at least 8 characters, one uppercase letter, one number, and one special character. Registration creates the user account and the student profile. It does not invent courses, fees, or attendance for that new person.

## What every signed-in user sees

The left sidebar changes with the role. The top bar has search, a notification bell with the unread count, and the signed-in name. Search looks up students, courses, and faculty through the gateway and only returns results the role is allowed to see.

Sign out clears the HttpOnly session cookie.

## Student

Sanidhya's seeded record is the one to show.

| Screen | Route | What it shows |
| --- | --- | --- |
| Overview | `/dashboard` | Greeting, 87% attendance, 6 enrolled courses, pending fees, active complaints, charts, today's classes, recent notifications |
| Profile | `/profile` | USN, department, semester, section, batch, CGPA, contact details |
| Attendance | `/attendance` | Overall percentage, a card per subject, a low-attendance warning under 75%, history and a monthly chart |
| Courses | `/courses` | The six enrolled courses with code, faculty, credits, and semester |
| Timetable | `/timetable` | Monday to Saturday. Today's column is highlighted. Times use Asia/Kolkata |
| Fees | `/fees` | Semester total, paid, pending, history, Pay now, and a printable receipt |
| Complaints | `/complaints` | A form and the student's own complaints |
| Notifications | `/notifications` | Payment, attendance, and announcement messages. Mark one or all as read |

Subject attendance for Sanidhya on a fresh database:

| Code | Subject | Present | Conducted | Percentage |
| --- | --- | --- | --- | --- |
| CS501 | Database Management Systems | 18 | 20 | 90% |
| CS502 | Computer Networks | 17 | 20 | 85% |
| CS503 | Software Engineering | 14 | 16 | 87.5% |
| CS504 | Machine Learning | 11 | 16 | 68.8% |
| CS505 | Web Technologies | 13 | 14 | 92.9% |
| CS506 | Operating Systems | 14 | 14 | 100% |

Overall is 87 present out of 100 conducted classes. Late is stored and shown, and it is not counted as present. Machine Learning is the low-attendance warning.

The fee structure `FEE-CSE-5` is ₹75,000 for CSE semester 5: tuition 60,000, library 3,000, lab 7,000, exam 3,000, other 2,000. On a fresh database Sanidhya has paid ₹70,000 and still owes ₹5,000. Pay now opens a simulated checkout. Methods are UPI, card, and net banking. Nothing is sent to a real payment gateway.

A successful payment writes the receipt immediately and asks the notification service, through RabbitMQ, to add a "Payment successful" item. Refresh Notifications if it is not there in the first second.

Students see only their own attendance, fees, and complaints. They cannot open admin pages.

## Faculty

Dr. Anita Sharma is assigned CS501 (sections A and B) and CS601 Cloud Computing (sections A and B).

| Screen | Route | What it shows |
| --- | --- | --- |
| Overview | `/dashboard` | Students in her courses, assigned courses, today's classes, open complaints, and a mark-attendance shortcut |
| Attendance | `/attendance` | Pick a course, subject, and date, set each student to Present, Absent, or Late, then save |
| Courses | `/courses` | Assigned courses and the students in them |
| Timetable | `/timetable` | Her weekly classes |
| Complaints | `/complaints` | Campus complaints she may comment on or move through review |
| Notifications | `/notifications` | Her own messages |

Saving attendance creates or updates one session for that course, subject, section, and date, then upserts a record per student. A student cannot call this API.

Faculty cannot create fee structures or edit another person's account.

## Admin

| Screen | Route | What it shows |
| --- | --- | --- |
| Overview | `/dashboard` | Students, faculty, courses, fees collected, pending payments, active complaints, department chart, monthly collections, attendance average |
| Students | `/admin/students` | The student directory and a form to add a student |
| Faculty | `/admin/faculty` | Faculty accounts |
| Course studio | `/admin/courses` | Create a course, assign a faculty member, enroll a student |
| Fee desk | `/admin/fees` | Structures, student balances, and payments. Admins do not pay a student's fee from here |
| Complaint desk | `/admin/complaints` | Assign a complaint and set SUBMITTED, UNDER_REVIEW, RESOLVED, or REJECTED |
| Announcements | `/admin/announcements` | Create an announcement. It is stored and fanned out as notifications |
| Activity | `/admin/activity` | Login and other actions recorded by the user service |
| System health | `/admin/health` | A live card per service plus RabbitMQ. Refresh runs the checks again |
| Timetable | `/timetable` | Campus timetable |

The overview numbers come from the student, user, course, fee, complaint, and attendance services. If one of those calls fails, the rest of the overview still renders.

System Health is the page to leave open during the resilience demo. Each card shows UP, DOWN, or DEGRADED, the endpoint that was called, the latency, and the time of the check. Attendance DOWN shows a warning on the page. The other cards stay UP.

## Fresh data versus a machine that has already run the tests

`node tests/integration.mjs` pays Sanidhya's remaining balance and files extra complaints. After that run his pending fee is ₹0 and the active-complaint count is higher than the seed. The attendance percentage does not change.

To put the seed back:

```bash
docker compose down -v
docker compose up --build -d
```

Wait until `docker compose ps` shows the gateway and the seven services as healthy, then open the UI again.
