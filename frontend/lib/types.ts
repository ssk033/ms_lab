export type Role = 'ADMIN' | 'FACULTY' | 'STUDENT';

export type SessionUser = {
  id: string;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  name: string;
  phone?: string | null;
  department?: string | null;
  designation?: string | null;
  cabin?: string | null;
};

export type AttendanceSummary = {
  available?: boolean;
  status?: string;
  message?: string;
  percentage?: number;
  present?: number;
  absent?: number;
  late?: number;
  total?: number;
  lowAttendance?: boolean;
  subjects?: Array<{ subjectId: string; code: string; name: string; present: number; absent: number; late: number; total: number; percentage: number; lowAttendance: boolean }>;
  monthly?: Array<{ month: string; percentage: number }>;
  recent?: Array<{ id: string; date: string; subject: string; code: string; status: string; facultyName: string }>;
};
