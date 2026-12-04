export type EmployeePresenceStatus = "active" | "meeting" | "break" | "focus";

export type ShiftGroup = "morning" | "evening" | "custom";
export type PaymentBasis = "prorated_hours" | "daily_rate" | "fixed_cutoff";

export type TraineePayoutOption = "full" | "half" | "advanced";

export interface Employee {
  id?: string;
  employeeNumber: string;
  fullName: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  birthday: string;
  salary: number;
  dailyRate: number;
  allowance: number;
  otRate: number;
  status: "Active" | "Inactive" | "Resigned";
  profilePicture: string;
  employmentType: "Full-time" | "Part-time" | "Contract" | "Intern" | "Training";
  isTraining?: boolean;
  trainingMonths?: 1 | 2;
  trainingStartDate?: string;
  trainingEndDate?: string;
  trainingExtended?: boolean;
  trainingExtensionReason?: string;
  trainingGraduatedDate?: string;
  traineePayoutOption?: TraineePayoutOption;
  traineeAdvancedAmount?: number;
  traineeAdvanceNote?: string;
  dateHired: string;
  isAdmin?: boolean;
  pin?: string;
  presenceStatus?: EmployeePresenceStatus;
  presenceNote?: string;
  presenceUpdatedAt?: number;
  updatedAt?: string | number;
  // Individual Work Schedule & Payment Basis fields
  shiftGroup?: ShiftGroup;
  workingDaysPerMonth?: number; // e.g. 20 or 22 for Morning (Mon-Fri), 26 for Evening (Mon-Sat)
  respectExplicitHours?: boolean; // Prevents silent auto-DST rewriting of explicitly configured 9PM-6AM / 10PM-7AM shifts
  paymentBasis?: PaymentBasis; // Optional per-employee override
  scheduleType?: "default" | "custom" | "weekly";
  workHourStart?: string; // e.g. "06:00", "09:00", "21:00", "22:00"
  workHourEnd?: string;   // e.g. "15:00", "18:00", "06:00", "07:00"
  requiredHours?: number; // default 8
  scheduleNotes?: string; // e.g. "Morning Shift (6AM-3PM)" or "Evening Shift (10PM-7AM)"
  // Per-Day Weekly Schedule & Real-time Override
  weeklySchedule?: Partial<Record<DayOfWeek, DaySchedule>>;
  scheduleOverride?: ScheduleOverride | null;
  // Salary rate history & designated cutoff transitions
  salaryHistory?: SalaryRateRecord[];
}

export type DayOfWeek = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

export interface DaySchedule {
  day: DayOfWeek;
  workHourStart: string; // e.g. "21:00"
  workHourEnd: string;   // e.g. "06:00"
  breakDurationMinutes: number; // default 60
  requiredHours: number; // default 8
  isRestDay: boolean;    // true if rest/off day
  notes?: string;        // optional label or notes
}

export type WeeklySchedule = Record<DayOfWeek, DaySchedule>;

export interface ScheduleOverride {
  date: string; // YYYY-MM-DD
  workHourStart: string;
  workHourEnd: string;
  breakDurationMinutes?: number;
  requiredHours: number;
  isRestDay?: boolean;
  notes?: string;
  reason?: string;
  updatedAt?: string | number;
  updatedBy?: string;
}

export interface EffectiveSchedule {
  workHourStart: string;
  workHourEnd: string;
  requiredHours: number;
  breakDurationMinutes: number;
  isRestDay: boolean;
  isCustom: boolean;
  isOverride: boolean;
  source: "override" | "weekly" | "custom" | "default";
  label: string;
  notes: string;
  date: string;
  dayOfWeek: DayOfWeek;
}

export interface Attendance {
  id?: string;
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  timeIn: string | null; // ISO string or format e.g. "09:04:12"
  breakStart: string | null;
  breakEnd: string | null;
  currentBreakStart?: string | null;
  accumulatedBreakSeconds?: number;
  timeOut: string | null;
  hoursWorked: number;
  lateMinutes: number;
  otHours: number;
  status: "Present" | "Late" | "Absent" | "On Break" | "Timed Out" | "Paid Leave" | "Birthday Leave" | "Absent Notice";
  earlyInApproved?: boolean;
  shiftStart?: string;
  shiftEnd?: string;
  requiredHours?: number;
  isNightShiftAssignment?: boolean; // Explicit flag when a morning-shift employee is sent to work night shift
  companyNightShiftHours?: number; // Company Night-Shift Credit (up to 8h for full night shift, proportional for incomplete)
  statutoryNightDiffHours?: number; // Statutory Art. 86 hours (strictly 10 PM - 6 AM)
  effectiveWorkStart?: string;
  approvedEarlyTime?: string;
  earlyApprovedBy?: string;
  isLateExcused?: boolean;
  lateExcusedBy?: string;
  lateExcuseReason?: string;
  lateExcuseNotes?: string;
  deviceRecordedTime?: string;
  timezone?: string;
  syncStatus?: "SYNCED" | "PENDING_SYNC";
  updatedAt?: number | string;
}

export type RequestType = "Paid Leave" | "Birthday Leave" | "Absent Notice";

export interface LeaveRequest {
  id?: string;
  requestId: string;
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  type: RequestType;
  startDate: string;
  endDate: string;
  reason: string;
  attachment?: string;
  status: "Pending" | "Approved" | "Rejected";
  adminNotes: string;
  submittedAt: string;
  trackingNumber: string;
}

export type PayrollStatus = "Draft" | "Released" | "Paid";

export interface Payroll {
  id?: string;
  payrollId: string;
  employeeId: string;
  employeeNumber: string;
  fullName: string;
  department?: string;
  cutoffPeriodId: string;
  basicSalary: number;
  dailyRate: number;
  allowance: number;
  otPay: number;
  nightDiffHours?: number; // Active night diff hours (company credit or statutory based on policy)
  nightDiffPay?: number; // Night diff compensation
  companyNightShiftHours?: number; // Company Night-Shift Policy credit hours (up to 8h)
  companyNightShiftPay?: number; // Company Night-Shift Policy pay
  statutoryNightDiffHours?: number; // Statutory Art. 86 hours (10 PM - 6 AM)
  statutoryNightDiffPay?: number; // Statutory Art. 86 premium pay
  extraDaysPay?: number;
  paidLeavePay: number;
  birthdayLeavePay: number;
  deductions: number;
  absentDeduction: number;
  lateDeduction: number;
  cashAdvanceDeduction: number;
  convertedAbsentDeduction: number;
  convertedAbsences: number;
  remainingLates: number;
  lateCount?: number;
  presentDays?: number;
  actualAbsences?: number;
  workedHours?: number;
  otHours?: number;
  breakHours?: number;
  additionalCashPay?: number; // Boss Debt / Additional Cash addition (+)
  additionalCashNotes?: string;
  allowanceDailyDeduction?: number;
  allowanceAdjustmentMethod?: "Full" | "Removed";
  thirteenthMonthPay?: number;
  finalSalary: number;
  shiftGroup?: ShiftGroup;
  shiftScheduleLabel?: string;
  paymentBasis?: PaymentBasis;
  scheduledWorkingDays?: number;
  isTrainingPayroll?: boolean;
  traineePayoutOption?: TraineePayoutOption;
  traineeAlreadyAdvanced?: number;
  traineeAdvanceNote?: string;
  status: PayrollStatus;
  generatedAt: string;
}

export type CashAdvanceStatus = "Pending" | "Active" | "Fully Paid" | "Cancelled";
export type DeductionMethod = "Full" | "Split" | "Manual";

export interface CashAdvance {
  id?: string;
  referenceId: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  remainingBalance: number;
  dateGranted: string;
  status: CashAdvanceStatus;
  deductionMethod: DeductionMethod;
  splitCount?: number | null;
  deductedInPeriodId?: string;
  notes: string;
  history: {
    date: string;
    amount: number;
    periodId: string;
  }[];
  isDeferred?: boolean;
  deferReason?: string;
}

export type BossDebtStatus = "Pending" | "Active" | "Fully Paid" | "Cancelled";
export type BossDebtPayoutMethod = "Full" | "Split" | "Manual";

export interface BossDebt {
  id?: string;
  referenceId: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  remainingBalance: number;
  dateGranted: string;
  status: BossDebtStatus;
  payoutMethod: BossDebtPayoutMethod;
  splitCount?: number | null;
  paidInPeriodId?: string;
  notes: string;
  history: {
    date: string;
    amount: number;
    periodId: string;
    note?: string;
  }[];
  isDeferred?: boolean;
  deferReason?: string;
}

export interface PayrollPeriod {
  id?: string;
  periodId: string;
  name: string;
  startDate: string;
  endDate: string;
  releaseDate: string;
  status: "Open" | "Processing" | "Completed";
  enableNightDiff?: boolean; // Philippine Night Differential / Company Night-Shift Policy
  enableOT125?: boolean; // Philippine 125% Overtime Rate (1.25x hourly rate)
  nightShiftPolicy?: "company_full_shift" | "statutory_only"; // default "company_full_shift" (up to 8h credit for qualifying night shifts)
  nightDiffRate?: number; // default 0.10 (10%)
  otRateMultiplier?: number; // default 1.25 (125%)
  cutoffScope?: "all" | "trainees_only" | "custom";
  shiftFilter?: "all" | "morning" | "evening";
  paymentBasis?: PaymentBasis;
  targetEmployeeIds?: string[];
  isAdvancePayroll?: boolean;
  traineeAllowanceMode?: "cutoff_half" | "full_monthly" | "advanced";
  traineeDefaultAdvanceAmount?: number;
  traineeCustomPayouts?: Record<string, { option: TraineePayoutOption; amount: number; alreadyAdvanced?: number; note?: string }>;
  workingDaysPerCutoff?: number; // Standard working days per cutoff (e.g. 10; 0 = auto from shift calendar)
  hiddenEmployeeIds?: string[]; // Employees hidden/excluded from this cutoff (not paid this cutoff & excluded from exports)
  payrollNotes?: string;
}

export interface SystemNotification {
  id?: string;
  title: string;
  message: string;
  type: "Request" | "Attendance" | "System" | "Success" | "Alert";
  read: boolean;
  createdAt: string;
  employeeId?: string;
  leaveRequestId?: string;
  attendanceCopyRequestId?: string;
  downloaded?: boolean;
}

export interface AppSettings {
  companyName: string;
  adminEmail: string;
  workHourStart: string; // e.g. "09:00"
  workHourEnd: string; // e.g. "18:00"
  breakStart?: string; // e.g. "02:00"
  breakEnd?: string; // e.g. "03:00"
  currency: string; // e.g. "$" or "₱"
  smtpHost?: string;
  smtpPort?: string;
  smtpUser?: string;
  smtpPass?: string;
  smtpSenderName?: string;
  dstOffset?: number; // e.g. 0, 60 (Spring forward), -60 (Fall back)
  lateToAbsentCount?: number;
  gracePeriodMinutes?: number;
  autoRecalculatePayroll?: boolean;
  enableAutoConvertLate?: boolean;
  enableLateDeduction?: boolean;
  resetLateEveryPayrollCutoff?: boolean;
  defaultAllowancePolicy?: "Full" | "Removed";
  emailProvider?: "brevo" | "smtp" | "google_oauth" | "resend";
  brevoApiKey?: string;
  resendApiKey?: string;
  morningWorkHourStart?: string; // e.g. "06:00" or "09:00"
  morningWorkHourEnd?: string; // e.g. "15:00" or "18:00"
  morningDefaultDivisor?: number; // default 20 (Mon-Fri)
  eveningDefaultDivisor?: number; // default 26 (Mon-Sat) or 22
  standardWorkingDaysPerCutoff?: number; // default 10 working days per cutoff (0 = auto from shift calendar)
  defaultPaymentBasis?: PaymentBasis;
}

export interface AuditLog {
  id?: string;
  user: string;
  action: string;
  details: string;
  timestamp: string;
}

export interface Announcement {
  id?: string;
  title: string;
  message: string;
  createdAt: string;
  sender: string;
  publicationDate?: string;
  mentionedEmployeeIds?: string[];
  mentionedEmployeeNames?: string[];
  isArchived?: boolean;
  reactions?: Record<string, { employeeName: string; emoji: string }>;
}

export interface AttendanceCopyRequest {
  id?: string;
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  reason: string;
  purpose?: string;
  status: "Pending" | "Approved" | "Rejected";
  adminNotes?: string;
  submittedAt: string;
  approvedAt?: string;
  trackingNumber: string;
}

export interface NoWorkDay {
  id?: string;
  date: string; // YYYY-MM-DD
  label: string; // e.g. "Typhoon Suspension", "Office Power Interruption", "Company Non-Working Day"
  notes?: string;
  createdAt?: string;
  createdBy?: string;
}

export interface SalaryRateRecord {
  id?: string;
  effectiveDate: string; // YYYY-MM-DD or cutoff start date
  effectiveCutoffPeriodId?: string; // Optional cutoff ID reference
  salary: number; // Monthly basic salary (₱)
  dailyRate: number; // Daily rate (₱)
  allowance: number; // Monthly allowance (₱)
  otRate: number; // Hourly overtime rate (₱)
  previousSalary?: number; // Pre-increase salary (₱)
  increaseAmount?: number; // salary - previousSalary (₱)
  increasePercentage?: number; // % increase
  reason?: string; // e.g. "2026 Merit Increase", "2025 Baseline Rate", "Promotion"
  notes?: string;
  createdAt?: string;
  createdBy?: string;
}
export interface DevotionSchedule {
  id?: string;
  date: string; // YYYY-MM-DD
  devotionLeaderId?: string;
  devotionLeaderName: string;
  prayerLeaderId?: string;
  prayerLeaderName: string;
  closingPrayerLeaderId?: string;
  closingPrayerLeaderName?: string;
  topic?: string;
  scripture?: string;
  notes?: string;
  imageUrl?: string; // Optional uploaded graphic / schedule flyer
  isAbsent?: boolean; // If main devotion leader is absent
  isPrayerAbsent?: boolean; // If prayer leader is absent
  substituteDevotionLeaderId?: string;
  substituteDevotionLeaderName?: string;
  substitutePrayerLeaderId?: string;
  substitutePrayerLeaderName?: string;
  acknowledgedBy?: string[]; // IDs of employees who acknowledged notification
  status?: "upcoming" | "completed" | "archived";
  cycleDevotionNumber?: number;
  cyclePrayerNumber?: number;
  cycleDevotionCohort?: string[];
  cyclePrayerCohort?: string[];
  completedAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface DevotionRotationState {
  id?: string;
  devotionCycleNumber: number;
  devotionCohort: string[];      // Employee names locked into current devotion cycle
  devotionAssigned: string[];    // Employee names who served in this devotion cycle
  prayerCycleNumber: number;
  prayerCohort: string[];        // Employee names locked into current prayer cycle
  prayerAssigned: string[];      // Employee names who served in this prayer cycle
  queuedNewEmployees?: string[]; // Newly added employees awaiting next cycle
  lastMaintainedAt?: string;
  updatedAt?: string;
}

export interface DevotionSettings {
  id?: string;
  scheduleImageUrl?: string;
  scheduleImageTitle?: string;
  uploadedAt?: string;
  uploadedBy?: string;
  meetingTime?: string;
  notes?: string;
}

export interface DeletedRecord {
  id: string;
  originalCollection: string;
  originalId: string;
  title: string;
  subtitle?: string;
  data: any;
  deletedAt: string;
  deletedBy?: string;
}

export interface ChatChannel {
  id: string;
  name: string;
  description?: string;
  type: "channel" | "direct";
  isPrivate?: boolean;
  memberIds?: string[];
  memberNames?: string[];
  createdAt: string | number;
  createdBy: string;
  lastMessage?: string;
  lastMessageAt?: string | number;
  lastMessageSender?: string;
  unreadCount?: number;
}

export interface BoundingBox {
  x: number;      // percentage (0 - 100)
  y: number;      // percentage (0 - 100)
  width: number;  // percentage (0 - 100)
  height: number; // percentage (0 - 100)
}

export interface DesignReviewComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  authorRole?: string;
  text: string;
  createdAt: string | number;
  pinX?: number; // percentage (0 - 100) on the design canvas
  pinY?: number; // percentage (0 - 100) on the design canvas
  pinNumber?: number;
  box?: BoundingBox; // Google Drive / Figma style bounding box selection
  videoTimestamp?: number; // in seconds (e.g. 14.5s) for video review
  videoTimestampFormatted?: string; // e.g. "00:14"
  status?: "feedback" | "change_requested" | "approved" | "resolved";
  resolved?: boolean;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  senderRole?: "admin" | "artist" | "employee";
  text: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: string;
  isDesignReview?: boolean;
  isVideoReview?: boolean;
  designTitle?: string;
  designStatus?: "Draft" | "Under Review" | "Needs Revision" | "Approved";
  designComments?: DesignReviewComment[];
  reactions?: Record<string, string[]>; // emoji -> array of employee/admin names
  isPinned?: boolean;
  isCallInvite?: boolean;
  callId?: string;
  callType?: "video" | "audio";
  createdAt: string | number;
}

export interface StudioCall {
  id: string;
  channelId: string;
  channelName: string;
  isGroupMeeting?: boolean;
  callType: "video" | "audio";
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  calleeId?: string;
  calleeName?: string;
  targetIds?: string[];
  participants: string[];
  participantNames?: Record<string, string>;
  participantAvatars?: Record<string, string>;
  participantMedia?: Record<string, { micMuted?: boolean; camOff?: boolean }>;
  status: "ringing" | "active" | "ended" | "declined" | "missed";
  createdAt: number;
  updatedAt: number;
  endedAt?: number;
}

export interface StudioCallSignal {
  id?: string;
  callId: string;
  fromId: string;
  toId: string;
  kind: "offer" | "answer" | "candidate";
  payload: any;
  createdAt: number;
}
