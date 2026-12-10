const gateway = process.env.GATEWAY_URL || 'http://localhost:8080';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function login(email, password = 'Campus@123') {
  const response = await fetch(`${gateway}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, rememberMe: true }),
  });
  const data = await response.json();
  const setCookie = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  const cookie = setCookie.map((value) => value.split(';')[0]).join('; ');
  return { status: response.status, data, cookie };
}

async function api(path, { cookie, method = 'GET', body, raw = false } = {}) {
  const response = await fetch(`${gateway}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) return response;
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: response.status, data };
}

async function main() {
  const results = [];
  function pass(name) { results.push(`PASS ${name}`); console.log(`PASS ${name}`); }
  function fail(name, error) { results.push(`FAIL ${name}: ${error.message}`); console.error(`FAIL ${name}: ${error.message}`); }

  try {
    const bad = await login('student@campus360.com', 'wrong-password');
    assert(bad.status === 401, `expected 401, got ${bad.status}`);
    pass('invalid login');
  } catch (error) { fail('invalid login', error); }

  let student;
  let faculty;
  let admin;
  try {
    student = await login('student@campus360.com');
    faculty = await login('faculty@campus360.com');
    admin = await login('admin@campus360.com');
    assert(student.status === 200 && student.data.user.role === 'STUDENT', 'student login failed');
    assert(faculty.status === 200 && faculty.data.user.role === 'FACULTY', 'faculty login failed');
    assert(admin.status === 200 && admin.data.user.role === 'ADMIN', 'admin login failed');
    assert(!student.data.token, 'login response must not expose the JWT');
    pass('demo logins');
  } catch (error) { fail('demo logins', error); return summarize(results); }

  try {
    const anonymous = await api('/api/students/me');
    assert(anonymous.status === 401, `expected 401, got ${anonymous.status}`);
    pass('gateway rejects missing token');
  } catch (error) { fail('gateway rejects missing token', error); }

  try {
    const forbidden = await api('/api/admin/overview', { cookie: student.cookie });
    const feeWrite = await api('/api/fees/structures', { cookie: faculty.cookie, method: 'POST', body: { name: 'Nope', department: 'CSE', semester: 1, tuition: 1, libraryFee: 0, labFee: 0, examFee: 0, otherFee: 0 } });
    assert(forbidden.status === 403, `student admin access returned ${forbidden.status}`);
    assert(feeWrite.status === 403, `faculty fee write returned ${feeWrite.status}`);
    pass('role based access');
  } catch (error) { fail('role based access', error); }

  try {
    const profile = await api('/api/students/me', { cookie: student.cookie });
    const dashboard = await api('/api/students/me/dashboard', { cookie: student.cookie });
    assert(profile.status === 200 && profile.data.usn === '1MS22CS001', 'profile mismatch');
    assert(dashboard.status === 200, 'dashboard failed');
    assert(dashboard.data.enrolledCourses === 6, `expected 6 courses, got ${dashboard.data.enrolledCourses}`);
    assert(dashboard.data.attendance.available === true, 'attendance summary unavailable');
    assert(dashboard.data.attendance.percentage === 87, `expected 87% attendance, got ${dashboard.data.attendance.percentage}`);
    pass('student profile and synchronous attendance');
  } catch (error) { fail('student profile and synchronous attendance', error); }

  try {
    const attendance = await api('/api/attendance/me', { cookie: student.cookie });
    const courses = await api('/api/courses/me', { cookie: student.cookie });
    const timetable = await api('/api/timetable/me', { cookie: student.cookie });
    assert(attendance.status === 200 && attendance.data.percentage === 87, 'attendance page data mismatch');
    assert(courses.status === 200 && courses.data.length === 6, 'course count mismatch');
    assert(timetable.status === 200 && timetable.data.entries.length > 0, 'timetable empty');
    pass('attendance, courses, timetable');
  } catch (error) { fail('attendance, courses, timetable', error); }

  try {
    const fees = await api('/api/fees/me/summary', { cookie: student.cookie });
    assert(fees.status === 200, 'fee summary failed');
    if (fees.data.pendingAmount > 0) {
      const fee = fees.data.fees.find((item) => item.pendingAmount > 0);
      const amount = Math.min(5000, fee.pendingAmount);
      const payment = await api('/api/fees/pay', { cookie: student.cookie, method: 'POST', body: { studentFeeId: fee.id, amount, method: 'UPI' } });
      assert(payment.status === 201 && payment.data.payment.status === 'SUCCESS', 'payment did not succeed');
      const needle = amount.toLocaleString('en-IN');
      let found = false;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const notes = await api('/api/notifications?limit=20', { cookie: student.cookie });
        const items = Array.isArray(notes.data) ? notes.data : [];
        found = items.some((note) => note.type === 'PAYMENT' && String(note.message).includes(needle));
        if (found) break;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      assert(found, 'PaymentSuccessful notification was not created');
    } else {
      const notes = await api('/api/notifications?limit=20', { cookie: student.cookie });
      const items = Array.isArray(notes.data) ? notes.data : [];
      assert(items.some((note) => note.type === 'PAYMENT'), 'settled account is missing its payment notification');
    }
    pass('simulated payment and RabbitMQ notification');
  } catch (error) { fail('simulated payment and RabbitMQ notification', error); }

  try {
    const { execSync } = await import('node:child_process');
    const payer = await login('aisha.khan@campus360.com');
    assert(payer.status === 200, 'second student login failed');
    const fees = await api('/api/fees/me/summary', { cookie: payer.cookie });
    const fee = (fees.data.fees || []).find((item) => item.pendingAmount >= 100);
    assert(fee, 'no pending fee available for the outage payment');
    execSync('docker stop campus360-notification-service', { stdio: 'inherit' });
    const payment = await api('/api/fees/pay', { cookie: payer.cookie, method: 'POST', body: { studentFeeId: fee.id, amount: 100, method: 'UPI' } });
    assert(payment.status === 201 && payment.data.payment.status === 'SUCCESS', 'payment failed while notification service was down');
    execSync('docker start campus360-notification-service', { stdio: 'inherit' });
    let found = false;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const notes = await api('/api/notifications?limit=20', { cookie: payer.cookie });
      const items = Array.isArray(notes.data) ? notes.data : [];
      found = items.some((note) => note.type === 'PAYMENT' && String(note.message).includes('₹100'));
      if (found) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    assert(found, 'notification was not created after notification service recovered');
    pass('payment succeeds while notification service is down');
  } catch (error) {
    fail('payment succeeds while notification service is down', error);
    try {
      const { execSync } = await import('node:child_process');
      execSync('docker start campus360-notification-service', { stdio: 'inherit' });
    } catch { /* already running */ }
  }

  try {
    const created = await api('/api/complaints', {
      cookie: student.cookie,
      method: 'POST',
      body: { studentName: 'Sanidhya Singh', usn: '1MS22CS001', category: 'Library', subject: 'Integration test complaint', description: 'This complaint was created by the automated integration test.', priority: 'LOW' },
    });
    assert(created.status === 201, `complaint status ${created.status}`);
    const health = await api('/api/admin/health', { cookie: admin.cookie });
    assert(health.status === 200 && health.data.services.some((service) => service.key === 'rabbitmq' && service.status === 'UP'), 'rabbitmq health failed');
    pass('complaint submission and health');
  } catch (error) { fail('complaint submission and health', error); }

  if (process.env.RUN_RESILIENCE === 'true') {
    try {
      const { execSync } = await import('node:child_process');
      execSync('docker stop campus360-attendance-service', { stdio: 'inherit' });
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const dashboard = await api('/api/students/me/dashboard', { cookie: student.cookie });
      const fees = await api('/api/fees/me/summary', { cookie: student.cookie });
      const courses = await api('/api/courses/me', { cookie: student.cookie });
      assert(dashboard.status === 200 && dashboard.data.student.usn === '1MS22CS001', 'profile failed while attendance was down');
      assert(dashboard.data.attendance.available === false, 'attendance fallback was not used');
      assert(fees.status === 200, 'fees failed while attendance was down');
      assert(courses.status === 200, 'courses failed while attendance was down');
      pass('attendance outage fallback');
    } catch (error) {
      fail('attendance outage fallback', error);
    } finally {
      const { execSync } = await import('node:child_process');
      execSync('docker start campus360-attendance-service', { stdio: 'inherit' });
    }
  }

  summarize(results);
}

function summarize(results) {
  const failed = results.filter((line) => line.startsWith('FAIL'));
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
