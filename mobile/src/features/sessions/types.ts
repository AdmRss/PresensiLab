export type SessionStatus = 'scheduled' | 'open' | 'closed';

export type PolicySnapshot = {
  startAt: Date;
  endAt: Date;
  latitude: number;
  longitude: number;
  radiusM: number;
  gracePeriodMin: number;
  fineAmountIdr: number;
  labName: string;
  labCode: string;
  locationLabel: string;
  courseName: string;
};

export type Session = {
  id: string;
  courseId: string;
  labId: string;
  title: string;
  classLabel: string;
  pertemuan: number | null;
  startAt: Date;
  endAt: Date;
  localDate: string;
  status: SessionStatus;
  archived: boolean;
  firstOpenedAt: Date | null;
  policySnapshot: PolicySnapshot | null;
};

export type AttendanceStatus = 'on_time' | 'late' | 'excused';

export type AttendanceRecord = {
  id: string;
  sessionId: string;
  labId: string;
  courseId: string;
  uid: string;
  name: string;
  nim: string;
  status: AttendanceStatus;
  checkedInAt: Date | null;
  distanceM: number | null;
  accuracyM: number | null;
  fineId: string | null;
  sessionTitle: string;
  sessionStartAt: Date | null;
};

export type Fine = {
  id: string;
  sessionId: string;
  courseId: string;
  labId: string;
  name: string; // snapshot at creation (Aslab Keuangan reads it without a join)
  nim: string;
  amountIdr: number;
  status: 'unpaid' | 'paid';
  activeAttemptId: string | null;
  paidAt: Date | null;
  sessionTitle: string;
  sessionStartAt: Date | null;
  createdAt: Date | null;
};

// What the UI shows for a session at a given moment (DESIGN §3 session chips).
export type SessionPhase = 'scheduled' | 'open' | 'overdue' | 'closed';

export const sessionPhase = (s: Pick<Session, 'status' | 'endAt'>, now: Date): SessionPhase =>
  s.status === 'open' ? (now.getTime() >= s.endAt.getTime() ? 'overdue' : 'open') : s.status;

// TicketCard seat slot: "P8" when the meeting number is set, otherwise the class label.
export const seatLabel = (s: Pick<Session, 'pertemuan' | 'classLabel'>) =>
  s.pertemuan ? `P${s.pertemuan}` : s.classLabel;
