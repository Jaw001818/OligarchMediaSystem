import { Employee, Attendance, DayOfWeek, DaySchedule, WeeklySchedule, ScheduleOverride, EffectiveSchedule, SalaryRateRecord, ShiftGroup, PayrollPeriod, AppSettings } from "./types";
import { OFFICIAL_JOEMARIE_PANGAN, OFFICIAL_STAFF_ROSTER } from "@/officialStaffBackup";

export const generateMockEmployees = (): Employee[] => {
  return OFFICIAL_STAFF_ROSTER;
};

export function formatTimeForDB(timeStr: string | null) {
  if (typeof timeStr !== 'string') return "";
  if (!timeStr) return "";
  const parts = timeStr.split(":");
  const h = parts[0].padStart(2, "0");
  const m = parts[1].padStart(2, "0");
  let s = "00";
  if (parts.length > 2) {
    s = parts[2].split(" ")[0].padStart(2, "0");
  }
  return `${h}:${m}:${s}`;
}

export function formatTo12Hour(timeStr: string | null | undefined): string {
  if (typeof timeStr !== 'string') return "—";
  if (!timeStr || !timeStr.trim()) return "—";
  const clean = timeStr.trim();
  if (clean === "—" || clean === "--" || clean === "null" || clean === "undefined") return "—";
  if (!/^\d{1,2}:\d{2}/.test(clean)) {
    return "—";
  }
  const parts = clean.split(":");
  let h = parseInt(parts[0], 10);
  if (isNaN(h)) return "—";
  const m = parts[1] || "00";
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  const hStr = String(h);
  const mStr = String(m).padStart(2, "0");
  if (parts[2]) {
    const s = parseInt(parts[2], 10);
    if (!isNaN(s)) {
      const sStrPart = String(s).padStart(2, "0");
      return `${hStr}:${mStr}:${sStrPart} ${ampm}`;
    }
  }
  return `${hStr}:${mStr} ${ampm}`;
}

export function getLiveTimerSeconds(
  currentTimeStr: string,
  timeIn: string | null,
  breakStart: string | null,
  breakEnd: string | null,
  scheduledIn: string = "22:00",
  scheduledOut: string = "07:00",
  accumulatedBreakSeconds: number = 0,
  currentBreakStart: string | null = null,
  earlyInApproved: boolean = false,
  approvedEarlyTime?: string
): number {
  if (!timeIn) return 0;
  
  const parseTimeToMinutes = (tStr: string) => {
    if (typeof tStr !== 'string') return 0;
    const parts = tStr.split(":").map(Number);
    const h = parts[0] || 0;
    const m = parts[1] || 0;
    const s = parts[2] || 0;
    return h * 60 + m + s / 60;
  };

  const schedInMins = parseTimeToMinutes(scheduledIn);
  const schedOutMins = parseTimeToMinutes(scheduledOut);
  const rawTimeInMins = parseTimeToMinutes(timeIn);
  let timeInMins = rawTimeInMins;
  if (schedOutMins < schedInMins && rawTimeInMins <= schedOutMins) {
    timeInMins += 1440;
  }
  const dayOffset = timeInMins - rawTimeInMins;
  const getAdjustedMins = (tStr: string) => {
    let mins = parseTimeToMinutes(tStr);
    if (mins < rawTimeInMins) {
      mins += 1440;
    }
    return mins + dayOffset;
  };

  // timeInMins is already initialized properly
  let effectiveTimeInMins = timeInMins;
  if (timeInMins < schedInMins) {
    if (earlyInApproved) {
      if (approvedEarlyTime) {
         effectiveTimeInMins = getAdjustedMins(approvedEarlyTime);
      } else {
         effectiveTimeInMins = timeInMins;
      }
    } else {
      effectiveTimeInMins = schedInMins;
    }
  }

  const currentMins = getAdjustedMins(currentTimeStr);
  if (currentMins < effectiveTimeInMins) return 0;

  let breakMins = 0;
  if (accumulatedBreakSeconds > 0 || currentBreakStart) {
    breakMins = accumulatedBreakSeconds / 60;
    if (currentBreakStart) {
      breakMins += Math.max(0, currentMins - getAdjustedMins(currentBreakStart));
    }
  } else if (breakStart && breakEnd) {
    const bsMins = getAdjustedMins(breakStart);
    const beMins = getAdjustedMins(breakEnd);
    if (currentMins >= bsMins) {
      breakMins = Math.min(currentMins, beMins) - bsMins;
    }
  }

  // Dynamic meal break calculation: 5 hours in for overnight/evening shifts, 4 hours in for day shifts
  const shiftHoursOffset = schedInMins >= 720 ? 5 : 4;
  const defaultMealBreakStartMinutes = (schedInMins + shiftHoursOffset * 60) % 1440;
  const defaultMealBreakEndMinutes = (defaultMealBreakStartMinutes + 60) % 1440;
  
  const autoBreakStartStr = `${String(Math.floor(defaultMealBreakStartMinutes / 60)).padStart(2, "0")}:${String(defaultMealBreakStartMinutes % 60).padStart(2, "0")}:00`;
  const autoBreakEndStr = `${String(Math.floor(defaultMealBreakEndMinutes / 60)).padStart(2, "0")}:${String(defaultMealBreakEndMinutes % 60).padStart(2, "0")}:00`;

  const autoBreakStart = getAdjustedMins(autoBreakStartStr);
  const autoBreakEnd = getAdjustedMins(autoBreakEndStr);

  let autoBreakTracked = false;
  if (breakMins >= 60 || accumulatedBreakSeconds >= 3600) {
      autoBreakTracked = true;
  } else if (breakStart && (breakStart.startsWith(autoBreakStartStr.substring(0, 5)) || breakStart === autoBreakStartStr)) {
      autoBreakTracked = true;
  }

  if (!autoBreakTracked && breakMins === 0 && effectiveTimeInMins <= autoBreakStart && currentMins > autoBreakStart) {
      const expectedAutoBreak = Math.min(currentMins, autoBreakEnd) - autoBreakStart;
      breakMins += expectedAutoBreak;
  }

  const netMins = currentMins - effectiveTimeInMins - breakMins;
  return Math.max(0, Math.floor(netMins * 60));
}

export function calculateLateMinutes(
  timeIn: string | null | undefined,
  scheduledIn: string = "22:00",
  scheduledOut: string = "07:00",
  gracePeriodMinutes: number = 0,
  isLateExcused: boolean = false,
  status?: string
): number {
  if (!timeIn || isLateExcused) return 0;
  if (status && (status === "Paid Leave" || status === "Birthday Leave" || status.toLowerCase().includes("leave") || status === "Absent")) {
    return 0;
  }
  if (typeof timeIn !== 'string') return 0;
  const cleanStr = timeIn.trim();
  // Reject non-time strings e.g. "Birthday Leave", "Paid Leave", "Absent", "—"
  if (!/^\d{1,2}:\d{2}/.test(cleanStr)) {
    return 0;
  }

  const parseTimeToMinutes = (tStr: string) => {
    if (typeof tStr !== 'string') return 0;
    const cleanStr = tStr.trim();
    let isPM = /pm/i.test(cleanStr);
    let isAM = /am/i.test(cleanStr);
    const timeOnly = cleanStr.replace(/[^\d:]/g, '');
    if (!timeOnly || !timeOnly.includes(':')) return 0;
    const parts = timeOnly.split(":").map(Number);
    let h = parts[0] || 0;
    const m = parts[1] || 0;
    const s = parts[2] || 0;
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;
    return h * 60 + m + s / 60;
  };

  const schedInMins = parseTimeToMinutes(scheduledIn);
  const schedOutMins = parseTimeToMinutes(scheduledOut);
  const rawTimeInMins = parseTimeToMinutes(timeIn);

  let timeInMins = rawTimeInMins;
  // If overnight shift (e.g. 21:00 to 06:00) and clock in is morning past midnight
  if (schedOutMins < schedInMins && rawTimeInMins <= 720) {
    timeInMins += 1440;
  }

  // Punctuality rule:
  // - Clocking in between 10:00:00 and 10:00:59 is On Time (0 late minutes). Late timer does not trigger at 10:00 PM.
  // - Clocking in at exactly 10:01 (22:01:00 or later) is strictly LATE.
  let calculatedLateMinutes = 0;
  if (timeInMins >= schedInMins + 1.0) {
    calculatedLateMinutes = Math.floor(timeInMins - schedInMins);
  }
  if (calculatedLateMinutes <= gracePeriodMinutes) calculatedLateMinutes = 0;
  return calculatedLateMinutes;
}

export async function sanitizeLeaveAttendanceRecords() {
  try {
    const { collection, getDocs, updateDoc, doc, db } = await import("./firebase");
    
    // 1. Fetch approved leave requests to know all approved leave dates per employee
    const reqSnap = await getDocs(collection(db, "leave_requests"));
    const approvedLeaveDates = new Map<string, string>(); // key: `${employeeId}_${date}` or `${empNum}_${date}` -> leave type
    reqSnap.forEach(d => {
      const r = d.data();
      if (r.status === "Approved" && r.startDate) {
        const startD = new Date(r.startDate);
        const endD = new Date(r.endDate || r.startDate);
        for (let cur = new Date(startD); cur <= endD; cur.setDate(cur.getDate() + 1)) {
          const curStr = cur.toISOString().split("T")[0];
          if (r.employeeId) approvedLeaveDates.set(`${r.employeeId}_${curStr}`, r.type);
          if (r.employeeNumber) approvedLeaveDates.set(`${r.employeeNumber}_${curStr}`, r.type);
          if (r.employeeName) approvedLeaveDates.set(`${r.employeeName.trim().toLowerCase()}_${curStr}`, r.type);
        }
      }
    });

    const snap = await getDocs(collection(db, "attendance"));
    const updates: Promise<any>[] = [];
    snap.forEach(d => {
      const data = d.data();
      const empIdKey = data.employeeId ? `${data.employeeId}_${data.date}` : "";
      const empNumKey = data.employeeNumber ? `${data.employeeNumber}_${data.date}` : "";
      const empNameKey = data.employeeName ? `${data.employeeName.trim().toLowerCase()}_${data.date}` : "";
      
      const approvedLeaveType = approvedLeaveDates.get(empIdKey) || approvedLeaveDates.get(empNumKey) || approvedLeaveDates.get(empNameKey);
      const isLeaveStatus = data.status === "Birthday Leave" || data.status === "Paid Leave" || (typeof data.status === "string" && data.status.toLowerCase().includes("leave"));

      if (approvedLeaveType || isLeaveStatus) {
        const targetStatus = approvedLeaveType || data.status;
        const targetHours = targetStatus === "Absent Notice" ? 0 : 8;
        const needsFix = (data.lateMinutes && data.lateMinutes > 0) || 
                         !data.isLateExcused ||
                         data.timeIn !== null ||
                         data.timeOut !== null ||
                         data.status !== targetStatus ||
                         data.hoursWorked !== targetHours;
        if (needsFix) {
          updates.push(updateDoc(doc(db, "attendance", d.id), {
            status: targetStatus,
            timeIn: null,
            timeOut: null,
            breakStart: null,
            breakEnd: null,
            hoursWorked: targetHours,
            otHours: 0,
            lateMinutes: 0,
            isLateExcused: true
          }));
        }
      }
    });
    if (updates.length > 0) {
      await Promise.all(updates);
      console.log(`Cleaned up and excused ${updates.length} leave attendance records.`);
    }
  } catch (err) {
    console.error("Error sanitizing leave attendance records:", err);
  }
}

export interface BirthdayWeekInfo {
  birthdayFormatted: string; // e.g., "September 1"
  birthdayDateThisYearStr: string; // e.g., "2026-09-01"
  weekStartMondayStr: string; // e.g., "2026-09-01" (YYYY-MM-DD)
  weekEndFridayStr: string; // e.g., "2026-09-05" (YYYY-MM-DD)
  weekEndSundayStr: string; // e.g., "2026-09-07" (YYYY-MM-DD)
  isValid: boolean;
  isInBirthdayWeek: (dateStr: string) => boolean;
  explanation: string;
}

export function getBirthdayWeekInfo(
  birthdayStr: string | null | undefined,
  targetDateOrYear?: string | number
): BirthdayWeekInfo {
  if (!birthdayStr || typeof birthdayStr !== "string" || !birthdayStr.trim()) {
    return {
      birthdayFormatted: "Not Set",
      birthdayDateThisYearStr: "",
      weekStartMondayStr: "",
      weekEndFridayStr: "",
      weekEndSundayStr: "",
      isValid: false,
      isInBirthdayWeek: () => false,
      explanation: "No birthday configured for employee."
    };
  }

  const cleanBday = birthdayStr.trim();
  let bMonth = 0;
  let bDay = 0;
  let bYear = 0;

  if (cleanBday.includes("-")) {
    const parts = cleanBday.split("-").map(Number);
    if (parts.length >= 2) {
      if (parts[0] > 1000) {
        bYear = parts[0];
        bMonth = parts[1];
        bDay = parts[2] || 1;
      } else {
        bMonth = parts[0];
        bDay = parts[1];
        bYear = parts[2] || 0;
      }
    }
  } else if (cleanBday.includes("/")) {
    const parts = cleanBday.split("/").map(Number);
    if (parts.length >= 2) {
      if (parts[2] > 1000) {
        bMonth = parts[0];
        bDay = parts[1];
        bYear = parts[2];
      } else if (parts[0] > 1000) {
        bYear = parts[0];
        bMonth = parts[1];
        bDay = parts[2];
      } else {
        bMonth = parts[0];
        bDay = parts[1];
      }
    }
  }

  if (!bMonth || !bDay || bMonth < 1 || bMonth > 12 || bDay < 1 || bDay > 31) {
    return {
      birthdayFormatted: cleanBday,
      birthdayDateThisYearStr: "",
      weekStartMondayStr: "",
      weekEndFridayStr: "",
      weekEndSundayStr: "",
      isValid: false,
      isInBirthdayWeek: () => false,
      explanation: `Invalid birthday format (${cleanBday}). Please update to YYYY-MM-DD.`
    };
  }

  // Determine target reference year
  let targetYear = new Date().getFullYear();
  if (typeof targetDateOrYear === "number") {
    targetYear = targetDateOrYear;
  } else if (typeof targetDateOrYear === "string" && targetDateOrYear.includes("-")) {
    const yPart = parseInt(targetDateOrYear.split("-")[0], 10);
    if (!isNaN(yPart) && yPart > 1900) targetYear = yPart;
  }

  const pad2 = (n: number) => String(n).padStart(2, "0");
  const bdayThisYear = new Date(targetYear, bMonth - 1, bDay);
  const birthdayDateThisYearStr = `${targetYear}-${pad2(bMonth)}-${pad2(bDay)}`;

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const birthdayFormatted = `${monthNames[bMonth - 1]} ${bDay}${bYear ? `, ${bYear}` : ""}`;

  // Find Monday of the birthday week
  // 0 = Sunday, 1 = Monday, 2 = Tuesday, ..., 6 = Saturday
  const dayOfWeek = bdayThisYear.getDay();
  const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

  const mondayDate = new Date(bdayThisYear);
  mondayDate.setDate(bdayThisYear.getDate() - daysFromMonday);

  const fridayDate = new Date(mondayDate);
  fridayDate.setDate(mondayDate.getDate() + 4);

  const sundayDate = new Date(mondayDate);
  sundayDate.setDate(mondayDate.getDate() + 6);

  const weekStartMondayStr = `${mondayDate.getFullYear()}-${pad2(mondayDate.getMonth() + 1)}-${pad2(mondayDate.getDate())}`;
  const weekEndFridayStr = `${fridayDate.getFullYear()}-${pad2(fridayDate.getMonth() + 1)}-${pad2(fridayDate.getDate())}`;
  const weekEndSundayStr = `${sundayDate.getFullYear()}-${pad2(sundayDate.getMonth() + 1)}-${pad2(sundayDate.getDate())}`;

  return {
    birthdayFormatted,
    birthdayDateThisYearStr,
    weekStartMondayStr,
    weekEndFridayStr,
    weekEndSundayStr,
    isValid: true,
    isInBirthdayWeek: (dateStr: string) => {
      if (!dateStr) return false;
      return dateStr >= weekStartMondayStr && dateStr <= weekEndSundayStr;
    },
    explanation: `Birthday Week: Monday ${weekStartMondayStr} to Friday ${weekEndFridayStr}`
  };
}

export function calculateAttendanceHours(
  timeIn: string,
  breakStart: string | null,
  breakEnd: string | null,
  timeOut: string | null,
  scheduledIn: string = "22:00",
  scheduledOut: string = "07:00",
  dstOffsetMinutes: number = 0,
  accumulatedBreakSeconds: number = 0,
  currentBreakStart: string | null = null,
  earlyInApproved: boolean = false,
  gracePeriodMinutes: number = 0,
  isLateExcused: boolean = false,
  approvedEarlyTime?: string,
  requiredRegularHours: number = 8,
  status?: string
) {
  // If record is a Leave or Absent, late minutes is ALWAYS 0 and never counted as late
  const isLeave = status === "Paid Leave" || status === "Birthday Leave" || (typeof status === "string" && status.toLowerCase().includes("leave")) || status === "Absent";
  if (isLeave || isLateExcused) {
    if (!timeIn || !/^\d{1,2}:\d{2}/.test(String(timeIn).trim())) {
      const isPaid = status === "Paid Leave" || status === "Birthday Leave";
      return {
        hoursWorked: isPaid ? 8 : 0,
        lateMinutes: 0,
        otHours: 0,
        breakMinutes: 0,
        effectiveWorkStartMins: 0,
        computedBreakStart: null,
        computedBreakEnd: null
      };
    }
  }

  // If timeIn is missing or not a valid time string, it can NEVER be late
  if (!timeIn || typeof timeIn !== 'string' || !/^\d{1,2}:\d{2}/.test(timeIn.trim())) {
    return {
      hoursWorked: 0,
      lateMinutes: 0,
      otHours: 0,
      breakMinutes: 0,
      effectiveWorkStartMins: 0,
      computedBreakStart: null,
      computedBreakEnd: null
    };
  }

  const parseTimeToMinutes = (tStr: string) => {
    if (typeof tStr !== 'string') return 0;
    const cleanStr = tStr.trim();
    let isPM = /pm/i.test(cleanStr);
    let isAM = /am/i.test(cleanStr);
    const parts = cleanStr.replace(/[^\d:]/g, '').split(":").map(Number);
    let h = parts[0] || 0;
    const m = parts[1] || 0;
    const s = parts[2] || 0;
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;
    return h * 60 + m + s / 60;
  };

  const schedInMins = parseTimeToMinutes(scheduledIn);
  const schedOutMins = parseTimeToMinutes(scheduledOut);
  const rawTimeInMins = parseTimeToMinutes(timeIn);
  let timeInMins = rawTimeInMins;
  if (schedOutMins < schedInMins && rawTimeInMins <= 720) {
    timeInMins += 1440;
  }
  const dayOffset = timeInMins - rawTimeInMins;
  const getAdjustedMins = (tStr: string) => {
    let mins = parseTimeToMinutes(tStr);
    if (mins < rawTimeInMins) {
      mins += 1440;
    }
    return mins + dayOffset;
  };

  // timeInMins is already initialized properly
  let effectiveTimeInMins = timeInMins;

  if (timeInMins < schedInMins) {
    if (earlyInApproved) {
      if (approvedEarlyTime) {
         effectiveTimeInMins = getAdjustedMins(approvedEarlyTime);
      } else {
         effectiveTimeInMins = timeInMins;
      }
    } else {
      effectiveTimeInMins = schedInMins;
    }
  }

  // Punctuality rule:
  // - Clocking in between 10:00:00 and 10:00:59 is On Time (0 late minutes). Late timer does not trigger at 10:00 PM.
  // - Clocking in at exactly 10:01 (22:01:00 or later) is strictly LATE.
  let calculatedLateMinutes = 0;
  if (timeInMins >= schedInMins + 1.0) {
    calculatedLateMinutes = Math.floor(timeInMins - schedInMins);
  }
  if (calculatedLateMinutes <= gracePeriodMinutes) calculatedLateMinutes = 0;
  if (isLateExcused) calculatedLateMinutes = 0;

  if (!timeOut) {
    return { hoursWorked: 0, lateMinutes: calculatedLateMinutes, otHours: 0, breakMinutes: 0, effectiveWorkStartMins: effectiveTimeInMins, computedBreakStart: null, computedBreakEnd: null };
  }

  const timeOutMins = getAdjustedMins(timeOut);
  let breakMins = 0;

  if (accumulatedBreakSeconds > 0 || currentBreakStart) {
    breakMins = accumulatedBreakSeconds / 60;
    if (currentBreakStart) {
      breakMins += Math.max(0, timeOutMins - getAdjustedMins(currentBreakStart));
    }
  } else if (breakStart && breakEnd) {
    const bsMins = getAdjustedMins(breakStart);
    const beMins = getAdjustedMins(breakEnd);
    if (timeOutMins >= bsMins) {
      breakMins = Math.min(timeOutMins, beMins) - bsMins;
    }
  }

  // Dynamic meal break calculation: 5 hours in for overnight/evening shifts, 4 hours in for day shifts
  const shiftHoursOffset = schedInMins >= 720 ? 5 : 4;
  const defaultMealBreakStartMinutes = (schedInMins + shiftHoursOffset * 60) % 1440;
  const defaultMealBreakEndMinutes = (defaultMealBreakStartMinutes + 60) % 1440;
  
  const autoBreakStartStr = `${String(Math.floor(defaultMealBreakStartMinutes / 60)).padStart(2, "0")}:${String(defaultMealBreakStartMinutes % 60).padStart(2, "0")}:00`;
  const autoBreakEndStr = `${String(Math.floor(defaultMealBreakEndMinutes / 60)).padStart(2, "0")}:${String(defaultMealBreakEndMinutes % 60).padStart(2, "0")}:00`;

  const autoBreakStart = getAdjustedMins(autoBreakStartStr);
  const autoBreakEnd = getAdjustedMins(autoBreakEndStr);
  let computedBreakStart = null;
  let computedBreakEnd = null;

  let autoBreakTracked = false;
  if (breakMins >= 60 || accumulatedBreakSeconds >= 3600) {
      autoBreakTracked = true;
  } else if (breakStart && (breakStart.startsWith(autoBreakStartStr.substring(0, 5)) || breakStart === autoBreakStartStr)) {
      autoBreakTracked = true;
  }

  if (!autoBreakTracked && breakMins === 0 && effectiveTimeInMins <= autoBreakStart && timeOutMins > autoBreakStart) {
      const expectedAutoBreak = Math.min(timeOutMins, autoBreakEnd) - autoBreakStart;
      breakMins += expectedAutoBreak;
      if (!breakStart && expectedAutoBreak > 0) {
          computedBreakStart = autoBreakStartStr;
          computedBreakEnd = expectedAutoBreak === 60 ? autoBreakEndStr : null;
      }
  }

  // Actual elapsed worked minutes between effective work start and timeout (net of break)
  const totalShiftMins = timeOutMins - effectiveTimeInMins;
  const netWorkMins = Math.max(0, totalShiftMins - breakMins);
  
  const standardWorkMins = (requiredRegularHours || 8) * 60;

  let otMins = netWorkMins > standardWorkMins ? netWorkMins - standardWorkMins : 0;
  
  // Cap regular hours worked to standardWorkMins so it doesn't double count OT
  const regularWorkMins = Math.min(netWorkMins, standardWorkMins);
  const hoursWorked = isNaN(regularWorkMins) ? 0 : parseFloat(((regularWorkMins || 0) / 60).toFixed(2));
  const otHours = isNaN(otMins) ? 0 : parseFloat(((otMins || 0) / 60).toFixed(2));

  const isNight = isQualifyingNightShift(scheduledIn, scheduledOut, timeIn);
  const companyNightShiftHours = isNight ? parseFloat(Math.min(8.0, hoursWorked).toFixed(2)) : 0;

  return {
    hoursWorked,
    lateMinutes: calculatedLateMinutes,
    otHours,
    breakMinutes: Math.round(breakMins),
    effectiveWorkStartMins: effectiveTimeInMins,
    computedBreakStart: computedBreakStart || breakStart,
    computedBreakEnd: computedBreakEnd || breakEnd,
    companyNightShiftHours
  };
}

export async function ensureEmployee002Exists() {
  const { doc, getDoc, setDoc, db } = await import("./firebase");
  try {
    const canonicalDocRef = doc(db, "employees", "Y5fCWLfZk5lfg2Ocp1f9");
    const canonicalSnap = await getDoc(canonicalDocRef);

    if (!canonicalSnap.exists()) {
      console.log("Self-healing: Restoring official profile for PANGAN, JOEMARIE G (002)...");
      await setDoc(canonicalDocRef, {
        ...OFFICIAL_JOEMARIE_PANGAN,
        id: "Y5fCWLfZk5lfg2Ocp1f9",
        status: "Active",
        updatedAt: Date.now()
      }, { merge: true });
    }
  } catch (error) {
    // Non-fatal permission or quota limitation, safe fallback
    console.warn("Notice checking employee 002:", error);
  }
}

// Direct Brevo REST API dispatcher (300 free emails/day, zero Google passwords or OAuth)
export async function sendEmailViaBrevo({
  apiKey,
  senderName = "Oligarch Media Graphic Design Studio",
  senderEmail = "hr.oligarchmedia@gmail.com",
  to,
  subject,
  html
}: {
  apiKey: string;
  senderName?: string;
  senderEmail?: string;
  to: string;
  subject: string;
  html: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "api-key": apiKey.trim(),
        "content-type": "application/json"
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to.trim() }],
        subject,
        htmlContent: html
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data?.message || `Brevo API HTTP ${res.status}` };
    }
    return { success: true, messageId: data?.messageId };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to communicate with Brevo service" };
  }
}

// Direct Resend REST API dispatcher (3,000 free emails/mo)
export async function sendEmailViaResend({
  apiKey,
  senderName = "Oligarch Media Graphic Design Studio",
  senderEmail = "onboarding@resend.dev",
  to,
  subject,
  html
}: {
  apiKey: string;
  senderName?: string;
  senderEmail?: string;
  to: string;
  subject: string;
  html: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: `${senderName} <${senderEmail}>`,
        to: [to.trim()],
        subject,
        html
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data?.message || `Resend API HTTP ${res.status}` };
    }
    return { success: true, messageId: data?.id };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to communicate with Resend service" };
  }
}

export async function sendNotificationEmail(to: string, subject: string, content: string, customSmtpConfig?: any) {
  try {
    // 1. Check Brevo API Key
    const brevoKey = customSmtpConfig?.brevoApiKey || "";
    if (brevoKey) {
      const bRes = await sendEmailViaBrevo({
        apiKey: brevoKey,
        senderName: customSmtpConfig?.senderName || "Oligarch Media Graphic Design Studio",
        senderEmail: customSmtpConfig?.user || "hr.oligarchmedia@gmail.com",
        to,
        subject,
        html: content
      });
      if (bRes.success) {
        return { success: true, status: "Delivered", provider: "brevo", messageId: bRes.messageId };
      }
      console.warn("Brevo direct dispatch note:", bRes.error);
    }

    // 2. Check Resend API Key
    const resendKey = customSmtpConfig?.resendApiKey || "";
    if (resendKey) {
      const rRes = await sendEmailViaResend({
        apiKey: resendKey,
        senderName: customSmtpConfig?.senderName || "Oligarch Media Graphic Design Studio",
        senderEmail: customSmtpConfig?.user || "onboarding@resend.dev",
        to,
        subject,
        html: content
      });
      if (rRes.success) {
        return { success: true, status: "Delivered", provider: "resend", messageId: rRes.messageId };
      }
      console.warn("Resend direct dispatch note:", rRes.error);
    }

    // 3. Check Google OAuth Access Token
    let googleToken: string | null = null;
    try {
      const { getAccessToken, sendEmailViaGmailApi } = await import("./services/googleAuth");
      googleToken = await getAccessToken();
      if (googleToken) {
        // Direct browser-to-Gmail API dispatch! 100% serverless, works everywhere
        const directRes = await sendEmailViaGmailApi({
          to,
          subject,
          html: content,
          fromName: customSmtpConfig?.senderName || "Oligarch Media Graphic Design Studio",
          fromEmail: customSmtpConfig?.user || "hr.oligarchmedia@gmail.com"
        });
        if (directRes.success) {
          return { success: true, status: "Delivered", provider: "gmail", messageId: directRes.messageId };
        }
        console.warn("Direct Gmail API failed, checking backend:", directRes.error);
      }
    } catch (e) {
      // ignore
    }

    // 4. Retrieve settings from database if not passed
    let smtpConfig: any = customSmtpConfig || null;
    if (!smtpConfig && !googleToken) {
      try {
        const { doc, getDoc, db } = await import("./firebase");
        const settingsSnap = await getDoc(doc(db, "settings", "general"));
        if (settingsSnap.exists()) {
          const settingsData = settingsSnap.data();

          // Check if Brevo or Resend key is stored in general settings!
          if (settingsData.brevoApiKey) {
            const bRes = await sendEmailViaBrevo({
              apiKey: settingsData.brevoApiKey,
              senderName: settingsData.smtpSenderName || settingsData.companyName || "Oligarch Media Graphic Design Studio",
              senderEmail: settingsData.smtpUser || settingsData.adminEmail || "hr.oligarchmedia@gmail.com",
              to,
              subject,
              html: content
            });
            if (bRes.success) {
              return { success: true, status: "Delivered", provider: "brevo", messageId: bRes.messageId };
            }
          }

          if (settingsData.resendApiKey) {
            const rRes = await sendEmailViaResend({
              apiKey: settingsData.resendApiKey,
              senderName: settingsData.smtpSenderName || settingsData.companyName || "Oligarch Media Graphic Design Studio",
              senderEmail: settingsData.smtpUser || "onboarding@resend.dev",
              to,
              subject,
              html: content
            });
            if (rRes.success) {
              return { success: true, status: "Delivered", provider: "resend", messageId: rRes.messageId };
            }
          }

          smtpConfig = {
            host: settingsData.smtpHost || "smtp.gmail.com",
            port: settingsData.smtpPort || "587",
            user: settingsData.smtpUser || settingsData.adminEmail || "hr.oligarchmedia@gmail.com",
            pass: settingsData.smtpPass || "",
            senderName: settingsData.smtpSenderName || settingsData.companyName || "Oligarch Media Graphic Design Studio",
            secure: settingsData.smtpPort === "465",
            brevoApiKey: settingsData.brevoApiKey || "",
            resendApiKey: settingsData.resendApiKey || ""
          };
        }
      } catch (dbErr) {
        console.warn("Failed to retrieve SMTP credentials from database:", dbErr);
      }
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (googleToken) {
      headers["Authorization"] = `Bearer ${googleToken}`;
    }

    const response = await fetch("/api/send-email", {
      method: "POST",
      headers,
      body: JSON.stringify({ to, subject, content, smtpConfig, googleAccessToken: googleToken })
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return { success: false, error: errData.error || `HTTP ${response.status}: ${response.statusText}`, simulated: false };
    }
    return await response.json();
  } catch (error: any) {
    console.error("Email dispatch API error:", error);
    return { success: false, error: error?.message || "Email dispatch failed", simulated: true };
  }
}

export async function sendBulkPayrollEmails(
  items: Array<{
    to: string;
    subject: string;
    content: string;
    employeeId: string;
    fullName: string;
    employeeNumber: string;
  }>,
  customSmtpConfig?: any
) {
  try {
    let effectiveBrevoKey = customSmtpConfig?.brevoApiKey || "";
    let effectiveResendKey = customSmtpConfig?.resendApiKey || "";
    let effectiveSenderName = customSmtpConfig?.senderName || "Oligarch Media Graphic Design Studio";
    let effectiveSenderEmail = customSmtpConfig?.user || "hr.oligarchmedia@gmail.com";

    if (!effectiveBrevoKey && !effectiveResendKey) {
      try {
        const { doc, getDoc, db } = await import("./firebase");
        const settingsSnap = await getDoc(doc(db, "settings", "general"));
        if (settingsSnap.exists()) {
          const s = settingsSnap.data();
          if (s.brevoApiKey) effectiveBrevoKey = s.brevoApiKey;
          if (s.resendApiKey) effectiveResendKey = s.resendApiKey;
          if (s.smtpSenderName) effectiveSenderName = s.smtpSenderName;
          if (s.smtpUser) effectiveSenderEmail = s.smtpUser;
        }
      } catch (e) {
        // ignore
      }
    }

    // 1. Batch via Brevo API if configured
    if (effectiveBrevoKey) {
      const results: Array<{
        employeeId: string;
        fullName: string;
        employeeNumber: string;
        email: string;
        status: "Delivered" | "Simulated" | "Failed";
        messageId?: string;
        error?: string;
      }> = [];
      let deliveredCount = 0;
      let failedCount = 0;

      for (const item of items) {
        const to = String(item.to || "").trim();
        if (!to) {
          results.push({
            employeeId: item.employeeId,
            fullName: item.fullName,
            employeeNumber: item.employeeNumber,
            email: "",
            status: "Failed",
            error: "Missing employee email address."
          });
          failedCount++;
          continue;
        }

        const res = await sendEmailViaBrevo({
          apiKey: effectiveBrevoKey,
          senderName: effectiveSenderName,
          senderEmail: effectiveSenderEmail,
          to,
          subject: item.subject,
          html: item.content
        });

        if (res.success) {
          results.push({
            employeeId: item.employeeId,
            fullName: item.fullName,
            employeeNumber: item.employeeNumber,
            email: to,
            status: "Delivered",
            messageId: res.messageId
          });
          deliveredCount++;
        } else {
          results.push({
            employeeId: item.employeeId,
            fullName: item.fullName,
            employeeNumber: item.employeeNumber,
            email: to,
            status: "Failed",
            error: res.error || "Brevo delivery error"
          });
          failedCount++;
        }
        await new Promise(r => setTimeout(r, 120));
      }

      return {
        success: deliveredCount > 0,
        provider: "brevo",
        total: items.length,
        delivered: deliveredCount,
        simulated: 0,
        failed: failedCount,
        results
      };
    }

    // 2. Batch via Google OAuth if connected
    let googleToken: string | null = null;
    try {
      const { getAccessToken, sendEmailViaGmailApi } = await import("./services/googleAuth");
      googleToken = await getAccessToken();
      if (googleToken) {
        // Direct client-side batch sending via official Gmail REST API
        const results: Array<{
          employeeId: string;
          fullName: string;
          employeeNumber: string;
          email: string;
          status: "Delivered" | "Simulated" | "Failed";
          messageId?: string;
          error?: string;
        }> = [];
        let deliveredCount = 0;
        let failedCount = 0;

        for (const item of items) {
          const to = String(item.to || "").trim();
          if (!to) {
            results.push({
              employeeId: item.employeeId,
              fullName: item.fullName,
              employeeNumber: item.employeeNumber,
              email: "",
              status: "Failed",
              error: "Missing employee email address."
            });
            failedCount++;
            continue;
          }
          const res = await sendEmailViaGmailApi({
            to,
            subject: item.subject,
            html: item.content,
            fromName: customSmtpConfig?.senderName || "Oligarch Media Graphic Design Studio",
            fromEmail: customSmtpConfig?.user || "hr.oligarchmedia@gmail.com"
          });
          if (res.success) {
            results.push({
              employeeId: item.employeeId,
              fullName: item.fullName,
              employeeNumber: item.employeeNumber,
              email: to,
              status: "Delivered",
              messageId: res.messageId
            });
            deliveredCount++;
          } else {
            results.push({
              employeeId: item.employeeId,
              fullName: item.fullName,
              employeeNumber: item.employeeNumber,
              email: to,
              status: "Failed",
              error: res.error || "Gmail API error"
            });
            failedCount++;
          }
          await new Promise(r => setTimeout(r, 120));
        }

        return {
          success: deliveredCount > 0,
          provider: "gmail",
          total: items.length,
          delivered: deliveredCount,
          simulated: 0,
          failed: failedCount,
          results
        };
      }
    } catch (e) {
      // ignore
    }

    let smtpConfig: any = customSmtpConfig || null;
    if (!smtpConfig && !googleToken) {
      try {
        const { doc, getDoc, db } = await import("./firebase");
        const settingsSnap = await getDoc(doc(db, "settings", "general"));
        if (settingsSnap.exists()) {
          const settingsData = settingsSnap.data();
          smtpConfig = {
            host: settingsData.smtpHost || "smtp.gmail.com",
            port: settingsData.smtpPort || "587",
            user: settingsData.smtpUser || settingsData.adminEmail || "hr.oligarchmedia@gmail.com",
            pass: settingsData.smtpPass || "",
            senderName: settingsData.smtpSenderName || settingsData.companyName || "Oligarch Media Graphic Design Studio",
            secure: settingsData.smtpPort === "465"
          };
        }
      } catch (dbErr) {
        console.warn("Failed to retrieve SMTP credentials for bulk email:", dbErr);
      }
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (googleToken) {
      headers["Authorization"] = `Bearer ${googleToken}`;
    }

    const response = await fetch("/api/send-bulk-payroll-emails", {
      method: "POST",
      headers,
      body: JSON.stringify({ items, smtpConfig, googleAccessToken: googleToken })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errData.error || `HTTP ${response.status}: ${response.statusText}`,
        total: items.length,
        delivered: 0,
        failed: items.length,
        simulated: 0,
        results: items.map(it => ({
          employeeId: it.employeeId,
          fullName: it.fullName,
          employeeNumber: it.employeeNumber,
          email: it.to,
          status: "Failed" as const,
          error: errData.error || "Server error"
        }))
      };
    }

    return await response.json();
  } catch (error: any) {
    console.error("Bulk email API error:", error);
    return {
      success: false,
      error: error?.message || "Bulk email dispatch failed",
      total: items.length,
      delivered: 0,
      failed: items.length,
      simulated: 0,
      results: items.map(it => ({
        employeeId: it.employeeId,
        fullName: it.fullName,
        employeeNumber: it.employeeNumber,
        email: it.to,
        status: "Failed" as const,
        error: error?.message || "Network error"
      }))
    };
  }
}

export async function seedInitialDataIfEmpty() {
  const { collection, getDocs, addDoc, db } = await import("./firebase");
  try {
    const snap = await getDocs(collection(db, "employees"));
    if (snap.empty) {
      const { doc, setDoc } = await import("./firebase");
      const mockData = generateMockEmployees();
      for (const emp of mockData) {
        const effectiveId = emp.id || `emp-${emp.employeeNumber}`;
        await setDoc(doc(db, "employees", effectiveId), emp, { merge: true });
      }
    }

    // Seed default devotion schedules if empty
    const devotionSnap = await getDocs(collection(db, "devotion_schedules"));
    if (devotionSnap.empty) {
      const today = new Date();
      const sampleTopics = [
        { scripture: "Philippians 4:6-7", topic: "Peace in the Midst of Deadlines", notes: "Opening prayer focused on team focus and creativity" },
        { scripture: "Romans 12:1-2", topic: "Renewing Our Minds in Design & Excellence", notes: "Fellowship after shift handover" },
        { scripture: "Colossians 3:23-24", topic: "Working with All Our Heart for the Lord", notes: "Prayers for clients and creative campaigns" },
        { scripture: "Proverbs 3:5-6", topic: "Trusting God with Direction & Plans", notes: "Sharing personal praises" },
        { scripture: "Joshua 1:9", topic: "Strength & Courage in Complex Projects", notes: "Prayer for stamina during late shifts" },
        { scripture: "Galatians 6:9", topic: "Perseverance and Doing Good", notes: "Special prayer for team well-being" },
        { scripture: "Psalm 23:1-3", topic: "Rest, Renewal, and Quiet Waters", notes: "Closing prayer for families and loved ones" }
      ];

      for (let i = 0; i < 7; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() + i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        const dateStr = `${y}-${m}-${day}`;

        const sample = sampleTopics[i % sampleTopics.length];
        const isJoemarie = i % 2 === 0;

        await addDoc(collection(db, "devotion_schedules"), {
          date: dateStr,
          devotionLeaderName: isJoemarie ? "Joemarie G. Pangan" : "Gideon Balboa",
          prayerLeaderName: isJoemarie ? "Gideon Balboa" : "Joemarie G. Pangan",
          topic: sample.topic,
          scripture: sample.scripture,
          notes: sample.notes,
          isAbsent: false,
          isPrayerAbsent: false,
          updatedAt: new Date().toISOString(),
          updatedBy: "System Setup"
        });
      }
      console.log("Seeded initial devotion & prayer schedules.");
    }
  } catch (error) {
    console.error("Error seeding initial data:", error);
  }
}


export async function recomputeAllAttendance(settings: any) {
  const { collection, getDocs, updateDoc, doc, db } = await import("./firebase");
  try {
    const snap = await getDocs(collection(db, "attendance"));
    const batchUpdates = [];
    snap.forEach(d => {
      const att = { id: d.id, ...d.data() } as any;
      const isLeave = att.status === "Paid Leave" || att.status === "Birthday Leave" || (typeof att.status === "string" && att.status.toLowerCase().includes("leave")) || att.status === "Absent";
      if (isLeave) {
        if ((att.lateMinutes && att.lateMinutes > 0) || !att.isLateExcused) {
          batchUpdates.push(updateDoc(doc(db, "attendance", att.id), {
            lateMinutes: 0,
            isLateExcused: true
          }));
        }
        return;
      }
      if (att.timeIn && att.timeOut) {
         const schedTimes = getScheduleTimesForLog(att, null, settings);
         const math = calculateAttendanceHours(
            att.timeIn, att.breakStart || schedTimes.breakStart, att.breakEnd || schedTimes.breakEnd, att.timeOut,
            schedTimes.shiftStart,
            schedTimes.shiftEnd,
            settings?.dstOffset || 0,
            att.accumulatedBreakSeconds || 0,
            att.currentBreakStart || null,
            att.earlyInApproved || false,
            settings?.gracePeriodMinutes || 0,
            att.isLateExcused || false,
            att.approvedEarlyTime,
            8,
            att.status
         );
         if (Math.abs(math.hoursWorked - (att.hoursWorked || 0)) > 0.01 || Math.abs(math.otHours - (att.otHours || 0)) > 0.01 || (math.computedBreakStart && !att.breakStart)) {
            console.log(`Fixing attendance for ${att.employeeName} on ${att.date}: ${att.hoursWorked} -> ${math.hoursWorked}`);
            const updates: any = {
               hoursWorked: math.hoursWorked,
               otHours: math.otHours,
               lateMinutes: math.lateMinutes
            };
            if (math.computedBreakStart && !att.breakStart) {
               updates.breakStart = math.computedBreakStart;
               updates.breakEnd = math.computedBreakEnd;
            }
            batchUpdates.push(updateDoc(doc(db, "attendance", att.id), updates));
         }
      }
    });
    if (batchUpdates.length > 0) {
      await Promise.all(batchUpdates);
      console.log(`Fixed ${batchUpdates.length} attendance records.`);
    }
  } catch (error) {
    console.error("Error recomputing attendance:", error);
  }
}

export function getManilaDate(dateObj: Date = new Date()): Date {
  const manilaDateStr = dateObj.toLocaleString("en-US", { timeZone: "Asia/Manila" });
  return new Date(manilaDateStr);
}

export function getManilaTimeString(dateObj: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(dateObj);
}

export function getManilaDateString(dateObj: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(dateObj);
}

export function parseScheduleTimeToMinutes(tStr?: string | null): number | null {
  if (!tStr || typeof tStr !== "string" || !tStr.trim()) return null;
  const cleanStr = tStr.trim();
  const isPM = /pm/i.test(cleanStr);
  const isAM = /am/i.test(cleanStr);
  const timeOnly = cleanStr.replace(/[^\d:]/g, "");
  if (!timeOnly || !timeOnly.includes(":")) return null;
  const parts = timeOnly.split(":").map(Number);
  let h = parts[0] || 0;
  const m = parts[1] || 0;
  if (h === 24) h = 0;
  if (isPM && h < 12) h += 12;
  if (isAM && h === 12) h = 0;
  return h * 60 + m;
}

export function isOvernightShift(shiftStart?: string | null, shiftEnd?: string | null): boolean {
  const startMins = parseScheduleTimeToMinutes(shiftStart);
  const endMins = parseScheduleTimeToMinutes(shiftEnd);
  if (startMins !== null && endMins !== null) {
    if (endMins <= startMins) return true;
  }
  if (startMins !== null) {
    if (startMins >= 19 * 60 || startMins <= 2 * 60) return true;
  }
  return false;
}

export function isMorningShift(shiftStart?: string | null, shiftEnd?: string | null): boolean {
  if (isOvernightShift(shiftStart, shiftEnd)) return false;
  const startMins = parseScheduleTimeToMinutes(shiftStart);
  if (startMins === null) return false;
  return startMins >= 4 * 60 && startMins < 16 * 60;
}

export function getSafeMorningShiftDefaults(settings?: any | null): { start: string; end: string } {
  const s = settings?.morningWorkHourStart;
  const e = settings?.morningWorkHourEnd;
  if (s && e && isMorningShift(s, e)) {
    return { start: s, end: e };
  }
  return { start: "06:00", end: "15:00" };
}

export function cleanMorningWeeklySchedule(
  weekly?: Partial<Record<DayOfWeek, DaySchedule>> | null,
  fallbackStart?: string,
  fallbackEnd?: string,
  requiredHours = 8,
  breakDuration = 60,
  settings?: any | null
): WeeklySchedule {
  const safeDefs = getSafeMorningShiftDefaults(settings);
  const resolvedStart = fallbackStart && isMorningShift(fallbackStart, fallbackEnd) ? fallbackStart : safeDefs.start;
  const resolvedEnd = fallbackEnd && isMorningShift(fallbackStart, fallbackEnd) ? fallbackEnd : safeDefs.end;
  const base = createMorningWeeklySchedule(
    resolvedStart,
    resolvedEnd,
    `Morning Shift (${formatTo12Hour(resolvedStart)}–${formatTo12Hour(resolvedEnd)} · Mon–Fri)`,
    requiredHours,
    breakDuration
  );
  if (!weekly) return base;

  const dayKeys: DayOfWeek[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  for (const dk of dayKeys) {
    const cur = weekly[dk];
    if (!cur) continue;
    const isNightOrOvernight = isOvernightShift(cur.workHourStart, cur.workHourEnd) || !isMorningShift(cur.workHourStart, cur.workHourEnd);
    const isWeekend = dk === "saturday" || dk === "sunday";
    if (isNightOrOvernight) {
      base[dk] = {
        day: dk,
        workHourStart: resolvedStart,
        workHourEnd: resolvedEnd,
        breakDurationMinutes: cur.breakDurationMinutes ?? breakDuration,
        requiredHours: cur.requiredHours ?? requiredHours,
        isRestDay: isWeekend ? true : !!cur.isRestDay,
        notes: isWeekend ? "Rest Day" : `Morning Shift (${formatTo12Hour(resolvedStart)}–${formatTo12Hour(resolvedEnd)})`
      };
    } else {
      base[dk] = {
        ...cur,
        day: dk,
        workHourStart: cur.workHourStart,
        workHourEnd: cur.workHourEnd,
        breakDurationMinutes: cur.breakDurationMinutes ?? breakDuration,
        requiredHours: cur.requiredHours ?? requiredHours,
        isRestDay: !!cur.isRestDay
      };
    }
  }
  return base;
}

export function hasLeftoverNightShiftSchedule(
  emp?: Partial<Employee> | null,
  settings?: any | null,
  todayStr?: string
): boolean {
  if (!emp) return false;
  const isMorningGroup = emp.shiftGroup === "morning" || getEmployeeShiftGroup(emp, settings) === "morning";
  if (!isMorningGroup) return false;

  if (emp.workHourStart && emp.workHourEnd && isOvernightShift(emp.workHourStart, emp.workHourEnd)) {
    return true;
  }
  if (emp.weeklySchedule) {
    for (const dayKey of Object.keys(emp.weeklySchedule) as DayOfWeek[]) {
      const ds = emp.weeklySchedule[dayKey];
      if (ds && !ds.isRestDay && isOvernightShift(ds.workHourStart, ds.workHourEnd)) {
        return true;
      }
      if ((dayKey === "saturday" || dayKey === "sunday") && ds && isOvernightShift(ds.workHourStart, ds.workHourEnd)) {
        return true;
      }
    }
  }
  if (emp.scheduleOverride && isOvernightShift(emp.scheduleOverride.workHourStart, emp.scheduleOverride.workHourEnd)) {
    const refToday = todayStr || getManilaDateString(new Date());
    if (!emp.scheduleOverride.date || emp.scheduleOverride.date < refToday) {
      return true;
    }
  }
  return false;
}

export function getDefaultBreakWindow(
  shiftStart: string = "22:00",
  shiftEnd: string = "07:00"
): { breakStart: string; breakEnd: string } {
  const startMins = parseScheduleTimeToMinutes(shiftStart) ?? 1320;
  const overnight = isOvernightShift(shiftStart, shiftEnd);
  const offsetHours = overnight || startMins >= 12 * 60 ? 5 : 4;
  const breakStartMins = (startMins + offsetHours * 60) % 1440;
  const breakEndMins = (breakStartMins + 60) % 1440;
  const fmt = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  return {
    breakStart: fmt(breakStartMins),
    breakEnd: fmt(breakEndMins),
  };
}

export function getEmployeeShiftGroup(
  emp?: Partial<Employee> | null,
  settings?: any | null
): ShiftGroup {
  if (emp?.shiftGroup === "morning" || emp?.shiftGroup === "evening") {
    return emp.shiftGroup;
  }
  // Infer from weekly schedule first (first active working day)
  if (emp?.weeklySchedule) {
    const orderedDays: DayOfWeek[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
    for (const d of orderedDays) {
      const ds = emp.weeklySchedule[d];
      if (ds && !ds.isRestDay && ds.workHourStart) {
        return isMorningShift(ds.workHourStart, ds.workHourEnd) ? "morning" : "evening";
      }
    }
  }
  const refStart = emp?.workHourStart || settings?.workHourStart || "22:00";
  const refEnd = emp?.workHourEnd || settings?.workHourEnd || "07:00";
  return isMorningShift(refStart, refEnd) ? "morning" : "evening";
}

export function getBusinessDate(
  dateObj: Date = new Date(),
  empOrShift?: Partial<Employee> | { workHourStart?: string; workHourEnd?: string } | null,
  settings?: any | null
): string {
  const m = getManilaDate(dateObj);
  const manilaHour = m.getHours();
  const formatDate = (dt: Date) =>
    [
      dt.getFullYear(),
      String(dt.getMonth() + 1).padStart(2, "0"),
      String(dt.getDate()).padStart(2, "0"),
    ].join("-");

  const todayCalendarStr = formatDate(m);

  // If no specific employee/shift was provided, evaluate against company settings (night shift default rolls back <12:00 PM)
  if (!empOrShift) {
    const companyMorningOnly =
      settings?.workHourStart &&
      settings?.workHourEnd &&
      isMorningShift(settings.workHourStart, settings.workHourEnd);
    if (!companyMorningOnly && manilaHour < 12) {
      m.setDate(m.getDate() - 1);
    }
    return formatDate(m);
  }

  // If a plain shift window { workHourStart, workHourEnd } is passed
  if (!("employeeNumber" in empOrShift) && !("weeklySchedule" in empOrShift) && !("shiftGroup" in empOrShift)) {
    const overnight = isOvernightShift(empOrShift.workHourStart, empOrShift.workHourEnd);
    if (overnight && manilaHour < 12) {
      m.setDate(m.getDate() - 1);
    }
    return formatDate(m);
  }

  const emp = empOrShift as Employee;
  if (manilaHour < 12) {
    const prevDateObj = new Date(m);
    prevDateObj.setDate(prevDateObj.getDate() - 1);
    const yesterdayCalendarStr = formatDate(prevDateObj);

    const yesterdaySched = getEmployeeSchedule(emp, settings, yesterdayCalendarStr);
    const todaySched = getEmployeeSchedule(emp, settings, todayCalendarStr);

    // Example: Dec 1 10:00 PM -> Dec 2 7:00 AM belongs to Dec 1 if yesterday was a working overnight shift
    if (!yesterdaySched.isRestDay && isOvernightShift(yesterdaySched.workHourStart, yesterdaySched.workHourEnd)) {
      return yesterdayCalendarStr;
    }

    // Morning shift employees (e.g. 6:00 AM - 3:00 PM or 9:00 AM - 6:00 PM) NEVER roll back before noon
    if (isMorningShift(todaySched.workHourStart, todaySched.workHourEnd) || getEmployeeShiftGroup(emp, settings) === "morning") {
      return todayCalendarStr;
    }

    // Overnight shift fallback
    if (isOvernightShift(todaySched.workHourStart, todaySched.workHourEnd)) {
      return yesterdayCalendarStr;
    }
  }

  return todayCalendarStr;
}

export function getBusinessDateForEmployee(
  emp?: Employee | null,
  settings?: any | null,
  dateObj: Date = new Date()
): string {
  return getBusinessDate(dateObj, emp || undefined, settings);
}

export const DAYS_OF_WEEK: { key: DayOfWeek; label: string; short: string }[] = [
  { key: "monday", label: "Monday", short: "Mon" },
  { key: "tuesday", label: "Tuesday", short: "Tue" },
  { key: "wednesday", label: "Wednesday", short: "Wed" },
  { key: "thursday", label: "Thursday", short: "Thu" },
  { key: "friday", label: "Friday", short: "Fri" },
  { key: "saturday", label: "Saturday", short: "Sat" },
  { key: "sunday", label: "Sunday", short: "Sun" },
];

export function getDayOfWeekKey(dateInput: string | Date = new Date()): DayOfWeek {
  let d: Date;
  if (typeof dateInput === "string") {
    if (dateInput.includes("T")) {
      d = new Date(dateInput);
    } else {
      const parts = dateInput.split("-").map(Number);
      if (parts.length === 3) {
        d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
      } else {
        d = new Date(dateInput);
      }
    }
  } else {
    d = dateInput;
  }
  const dayNum = d.getDay();
  const map: Record<number, DayOfWeek> = {
    0: "sunday",
    1: "monday",
    2: "tuesday",
    3: "wednesday",
    4: "thursday",
    5: "friday",
    6: "saturday",
  };
  return map[dayNum] || "monday";
}

export function createMorningWeeklySchedule(
  baseStart = "06:00",
  baseEnd = "15:00",
  notes = "Morning Shift (Mon–Fri)",
  baseRequired = 8,
  breakDuration = 60
): WeeklySchedule {
  return {
    monday: { day: "monday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    tuesday: { day: "tuesday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    wednesday: { day: "wednesday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    thursday: { day: "thursday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    friday: { day: "friday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    saturday: { day: "saturday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: true, notes: "Rest Day" },
    sunday: { day: "sunday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: true, notes: "Rest Day" },
  };
}

export function createEveningWeeklySchedule(
  baseStart = "22:00",
  baseEnd = "07:00",
  notes = "Evening Shift (Mon–Sat)",
  baseRequired = 8,
  breakDuration = 60
): WeeklySchedule {
  return {
    monday: { day: "monday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    tuesday: { day: "tuesday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    wednesday: { day: "wednesday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    thursday: { day: "thursday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    friday: { day: "friday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    saturday: { day: "saturday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: false, notes },
    sunday: { day: "sunday", workHourStart: baseStart, workHourEnd: baseEnd, requiredHours: baseRequired, breakDurationMinutes: breakDuration, isRestDay: true, notes: "Rest Day" },
  };
}

export function createDefaultWeeklySchedule(
  baseStart = "21:00",
  baseEnd = "06:00",
  baseRequired = 8,
  breakDuration = 60
): WeeklySchedule {
  if (isMorningShift(baseStart, baseEnd)) {
    return createMorningWeeklySchedule(baseStart, baseEnd, "Morning Shift (Mon–Fri)", baseRequired, breakDuration);
  }
  return createEveningWeeklySchedule(baseStart, baseEnd, "Regular Shift", baseRequired, breakDuration);
}

export function getEmployeeSchedule(
  emp?: Employee | null,
  settings?: any | null,
  targetDate?: string | Date
): EffectiveSchedule {
  // Determine target date string (YYYY-MM-DD)
  let dateStr: string;
  if (!targetDate) {
    // Avoid infinite recursion: resolve raw Manila date/time for shift check if needed
    const m = getManilaDate(new Date());
    const fmt = (dt: Date) =>
      [dt.getFullYear(), String(dt.getMonth() + 1).padStart(2, "0"), String(dt.getDate()).padStart(2, "0")].join("-");
    const todayCal = fmt(m);
    if (emp && m.getHours() < 12) {
      const shiftGrp = emp.shiftGroup;
      if (shiftGrp === "morning") {
        dateStr = todayCal;
      } else {
        // Check employee's own configured start/end without calling getEmployeeSchedule recursively
        const rawStart = emp.workHourStart || emp.weeklySchedule?.[getDayOfWeekKey(todayCal)]?.workHourStart || settings?.workHourStart || "22:00";
        const rawEnd = emp.workHourEnd || emp.weeklySchedule?.[getDayOfWeekKey(todayCal)]?.workHourEnd || settings?.workHourEnd || "07:00";
        if (isMorningShift(rawStart, rawEnd)) {
          dateStr = todayCal;
        } else {
          m.setDate(m.getDate() - 1);
          dateStr = fmt(m);
        }
      }
    } else {
      dateStr = getBusinessDate(new Date(), undefined, settings);
    }
  } else if (typeof targetDate === "string") {
    dateStr = targetDate.includes("T") ? targetDate.split("T")[0] : targetDate;
  } else {
    dateStr = getManilaDateString(targetDate);
  }

  const dayOfWeek = getDayOfWeekKey(dateStr);
  
  // Date-aware Daylight Saving Time seasonal shift resolution:
  // - Effective Nov 1, 2026 onwards: Standard winter shift is 10:00 PM – 7:00 AM (22:00 – 07:00).
  // - Pre-Nov 1, 2026: Standard summer shift was 9:00 PM – 6:00 AM (21:00 – 06:00).
  const isWinterDST = dateStr >= "2026-11-01";
  const defaultSeasonalStart = isWinterDST ? "22:00" : "21:00";
  const defaultSeasonalEnd = isWinterDST ? "07:00" : "06:00";

  const companyStart = settings?.workHourStart || defaultSeasonalStart;
  const companyEnd = settings?.workHourEnd || defaultSeasonalEnd;

  // PRIORITY 1: Current-Day Shift Change (Override)
  if (emp?.scheduleOverride && emp.scheduleOverride.date === dateStr) {
    const ov = emp.scheduleOverride;
    const workHourStart = ov.workHourStart || companyStart;
    const workHourEnd = ov.workHourEnd || companyEnd;
    const requiredHours = ov.requiredHours !== undefined ? ov.requiredHours : 8;
    const breakDurationMinutes = ov.breakDurationMinutes !== undefined ? ov.breakDurationMinutes : 60;
    const isRestDay = !!ov.isRestDay;
    const label = isRestDay
      ? "Rest Day (Override)"
      : `${formatTo12Hour(workHourStart)} – ${formatTo12Hour(workHourEnd)}`;
    return {
      workHourStart,
      workHourEnd,
      requiredHours,
      breakDurationMinutes,
      isRestDay,
      isCustom: true,
      isOverride: true,
      source: "override",
      label,
      notes: ov.notes || ov.reason || "Current-Day Shift Override",
      date: dateStr,
      dayOfWeek,
    };
  }

  // PRIORITY 2: Weekly Work Schedule for that day
  if (emp?.weeklySchedule && emp.weeklySchedule[dayOfWeek]) {
    const daySched = emp.weeklySchedule[dayOfWeek]!;
    const safeMorning = getSafeMorningShiftDefaults(settings);
    const empMorningStart = emp.workHourStart && emp.workHourEnd && isMorningShift(emp.workHourStart, emp.workHourEnd)
      ? emp.workHourStart
      : safeMorning.start;
    const empMorningEnd = emp.workHourStart && emp.workHourEnd && isMorningShift(emp.workHourStart, emp.workHourEnd)
      ? emp.workHourEnd
      : safeMorning.end;

    let workHourStart = daySched.workHourStart || (emp.shiftGroup === "morning" ? empMorningStart : companyStart);
    let workHourEnd = daySched.workHourEnd || (emp.shiftGroup === "morning" ? empMorningEnd : companyEnd);
    let isRestDay = !!daySched.isRestDay;

    // Morning Shift protection: strip leftover night shift from weekly schedule unless active override applies (Priority 1)
    if (emp.shiftGroup === "morning" && isOvernightShift(workHourStart, workHourEnd)) {
      workHourStart = empMorningStart;
      workHourEnd = empMorningEnd;
      if (dayOfWeek === "saturday" || dayOfWeek === "sunday") {
        isRestDay = true;
      }
    }

    // Only auto-apply legacy DST rewrite when employee did NOT opt into explicit/locked shift hours
    const allowAutoDstRewrite = !emp.respectExplicitHours && emp.shiftGroup !== "morning";
    if (allowAutoDstRewrite) {
      if (isWinterDST && workHourStart === "21:00" && workHourEnd === "06:00") {
        workHourStart = "22:00";
        workHourEnd = "07:00";
      } else if (!isWinterDST && workHourStart === "22:00" && workHourEnd === "07:00") {
        workHourStart = "21:00";
        workHourEnd = "06:00";
      }
    }

    const requiredHours = daySched.requiredHours !== undefined ? daySched.requiredHours : 8;
    const breakDurationMinutes = daySched.breakDurationMinutes !== undefined ? daySched.breakDurationMinutes : 60;
    const dayNameCapitalized = dayOfWeek ? dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1) : "";
    const label = isRestDay
      ? `${dayNameCapitalized}: Rest Day`
      : `${formatTo12Hour(workHourStart)} – ${formatTo12Hour(workHourEnd)}`;
    return {
      workHourStart,
      workHourEnd,
      requiredHours,
      breakDurationMinutes,
      isRestDay,
      isCustom: true,
      isOverride: false,
      source: "weekly",
      label,
      notes: isRestDay ? "Rest Day" : (daySched.notes || `${dayNameCapitalized} Schedule`),
      date: dateStr,
      dayOfWeek,
    };
  }

  // PRIORITY 3: Legacy custom schedule configured on employee
  const isLegacyCustom =
    emp?.scheduleType === "custom" ||
    (!!emp?.workHourStart &&
      !!emp?.workHourEnd &&
      (emp.workHourStart !== companyStart || emp.workHourEnd !== companyEnd));

  if (isLegacyCustom && emp?.workHourStart && emp?.workHourEnd) {
    let workHourStart = emp.workHourStart;
    let workHourEnd = emp.workHourEnd;

    // Morning Shift protection: never fall back to overnight/night hours in regular profile
    if (emp.shiftGroup === "morning" && isOvernightShift(workHourStart, workHourEnd)) {
      const safeMorning = getSafeMorningShiftDefaults(settings);
      workHourStart = safeMorning.start;
      workHourEnd = safeMorning.end;
    }

    const allowAutoDstRewrite = !emp.respectExplicitHours && emp.shiftGroup !== "morning";
    if (allowAutoDstRewrite) {
      if (isWinterDST && workHourStart === "21:00" && workHourEnd === "06:00") {
        workHourStart = "22:00";
        workHourEnd = "07:00";
      } else if (!isWinterDST && workHourStart === "22:00" && workHourEnd === "07:00") {
        workHourStart = "21:00";
        workHourEnd = "06:00";
      }
    }

    const requiredHours = emp.requiredHours !== undefined ? emp.requiredHours : 8;
    const isMorning = emp.shiftGroup === "morning" || isMorningShift(workHourStart, workHourEnd);
    const isRestDay = isMorning
      ? (dayOfWeek === "saturday" || dayOfWeek === "sunday")
      : dayOfWeek === "sunday";
    const label = isRestDay
      ? `${dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1)}: Rest Day`
      : `${formatTo12Hour(workHourStart)} – ${formatTo12Hour(workHourEnd)}`;
    return {
      workHourStart,
      workHourEnd,
      requiredHours,
      breakDurationMinutes: 60,
      isRestDay,
      isCustom: true,
      isOverride: false,
      source: "custom",
      label,
      notes: emp.scheduleNotes || (isMorning ? "Morning Shift (Mon–Fri)" : "Evening Shift (Mon–Sat)"),
      date: dateStr,
      dayOfWeek,
    };
  }

  // PRIORITY 4: Company / Shift Group Default Schedule
  if (emp?.shiftGroup === "morning") {
    const safeMorning = getSafeMorningShiftDefaults(settings);
    const isRest = dayOfWeek === "saturday" || dayOfWeek === "sunday";
    const label = isRest
      ? `${dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1)}: Rest Day`
      : `${formatTo12Hour(safeMorning.start)} – ${formatTo12Hour(safeMorning.end)}`;
    return {
      workHourStart: safeMorning.start,
      workHourEnd: safeMorning.end,
      requiredHours: 8,
      breakDurationMinutes: 60,
      isRestDay: isRest,
      isCustom: false,
      isOverride: false,
      source: "default",
      label,
      notes: "Morning Shift (Mon–Fri)",
      date: dateStr,
      dayOfWeek,
    };
  }

  const effectiveCompanyStart = isWinterDST && companyStart === "21:00" ? "22:00" : (!isWinterDST && companyStart === "22:00" ? "21:00" : companyStart);
  const effectiveCompanyEnd = isWinterDST && companyEnd === "06:00" ? "07:00" : (!isWinterDST && companyEnd === "07:00" ? "06:00" : companyEnd);
  const isDefaultMorning = isMorningShift(effectiveCompanyStart, effectiveCompanyEnd);
  const isDefaultRest = isDefaultMorning
    ? (dayOfWeek === "saturday" || dayOfWeek === "sunday")
    : dayOfWeek === "sunday";
  const label = isDefaultRest
    ? `${dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1)}: Rest Day`
    : `${formatTo12Hour(effectiveCompanyStart)} – ${formatTo12Hour(effectiveCompanyEnd)}`;
  return {
    workHourStart: effectiveCompanyStart,
    workHourEnd: effectiveCompanyEnd,
    requiredHours: 8,
    breakDurationMinutes: 60,
    isRestDay: isDefaultRest,
    isCustom: false,
    isOverride: false,
    source: "default",
    label,
    notes: isWinterDST ? "Company Default (Nov 1 DST Shift: 10PM–7AM)" : "Company Default",
    date: dateStr,
    dayOfWeek,
  };
}

export function isEmployeeScheduledWorkingDay(
  emp: Employee | null | undefined,
  dateStr: string,
  settings?: any | null
): boolean {
  const sched = getEmployeeSchedule(emp, settings, dateStr);
  return !sched.isRestDay;
}

export function getEmployeeExpectedWorkingDates(
  emp: Employee | null | undefined,
  startDateStr: string,
  endDateStr: string,
  noWorkDateSet: Set<string> = new Set(),
  settings?: any | null
): string[] {
  if (!startDateStr || !endDateStr) return [];
  const start = new Date(startDateStr + "T12:00:00");
  const end = new Date(endDateStr + "T12:00:00");
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return [];

  const dates: string[] = [];
  const cur = new Date(start);
  let safety = 0;
  while (cur <= end && safety < 400) {
    safety++;
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    const dStr = `${y}-${m}-${d}`;
    if (!noWorkDateSet.has(dStr) && isEmployeeScheduledWorkingDay(emp, dStr, settings)) {
      dates.push(dStr);
    }
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

/**
 * Resolves the authoritative expected working days for a cutoff period:
 * - Honors explicit period.workingDaysPerCutoff (or settings.standardWorkingDaysPerCutoff, defaulting to 10 days/cutoff for standard <= 18-day cutoffs; 0 = auto from shift calendar).
 * - Excludes Company No Work Days and scheduled Rest Days.
 * - Tracks elapsed scheduled days up to today (or max logged date) so future unelapsed shifts are NEVER falsely counted as Absent.
 */
export function getCutoffExpectedWorkingDays(params: {
  emp?: Employee | null;
  startDate: string;
  endDate: string;
  noWorkDateSet?: Set<string>;
  settings?: Partial<AppSettings> | null;
  period?: Partial<PayrollPeriod> | null;
  todayStr?: string;
  maxLoggedDateStr?: string;
}): {
  scheduledDates: string[];
  elapsedScheduledDates: string[];
  expectedDays: number;
  elapsedExpectedDays: number;
  targetDaysPerCutoff: number | null;
  capDate: string;
} {
  const {
    emp,
    startDate,
    endDate,
    noWorkDateSet = new Set<string>(),
    settings,
    period,
    todayStr,
    maxLoggedDateStr
  } = params;

  const scheduledDates = getEmployeeExpectedWorkingDates(emp, startDate, endDate, noWorkDateSet, settings);
  if (!startDate || !endDate) {
    return {
      scheduledDates,
      elapsedScheduledDates: scheduledDates,
      expectedDays: scheduledDates.length,
      elapsedExpectedDays: scheduledDates.length,
      targetDaysPerCutoff: null,
      capDate: endDate || ""
    };
  }

  const startObj = new Date(startDate + "T12:00:00");
  const endObj = new Date(endDate + "T12:00:00");
  const spanDays =
    !isNaN(startObj.getTime()) && !isNaN(endObj.getTime()) && endObj >= startObj
      ? Math.round((endObj.getTime() - startObj.getTime()) / 86400000) + 1
      : 15;

  let targetDaysPerCutoff: number | null = null;
  if (typeof period?.workingDaysPerCutoff === "number") {
    targetDaysPerCutoff = period.workingDaysPerCutoff > 0 ? period.workingDaysPerCutoff : null;
  } else if (typeof settings?.standardWorkingDaysPerCutoff === "number") {
    if (settings.standardWorkingDaysPerCutoff > 0) {
      targetDaysPerCutoff = spanDays <= 18 ? settings.standardWorkingDaysPerCutoff : null;
    } else {
      targetDaysPerCutoff = null;
    }
  } else {
    // Company default: 10 working days per standard semi-monthly/biweekly cutoff (<= 18 calendar days)
    targetDaysPerCutoff = spanDays <= 18 ? 10 : null;
  }

  const expectedDays =
    targetDaysPerCutoff !== null
      ? Math.min(targetDaysPerCutoff, scheduledDates.length)
      : scheduledDates.length;

  const resolvedToday = todayStr || getBusinessDate(new Date(), emp || undefined, settings);
  let capDate = endDate;
  if (endDate > resolvedToday) {
    capDate =
      maxLoggedDateStr && maxLoggedDateStr > resolvedToday
        ? (maxLoggedDateStr < endDate ? maxLoggedDateStr : endDate)
        : resolvedToday;
  }

  const elapsedScheduledDates = scheduledDates.filter((d) => d <= capDate);
  const elapsedExpectedDays =
    targetDaysPerCutoff !== null
      ? Math.min(expectedDays, elapsedScheduledDates.length)
      : elapsedScheduledDates.length;

  return {
    scheduledDates,
    elapsedScheduledDates,
    expectedDays,
    elapsedExpectedDays,
    targetDaysPerCutoff,
    capDate
  };
}

/**
 * Reconciles Present days, Paid/Birthday leaves, explicit Absent logs, and Unlogged days
 * against a cutoff's elapsed expected working days so:
 * - Rest-day or No-Work-day "Absent" stubs are ignored.
 * - Future unelapsed days are not marked as Absent.
 * - When a cutoff working-days cap (e.g. 10 working days/cutoff) applies,
 *   Present + Leaves + Actual Absent never inflates past expected working days.
 */
export function computeCutoffAbsenceSummary(params: {
  emp?: Employee | null;
  empLogs: Partial<Attendance>[];
  approvedLeaveDates: Set<string>;
  paidLeavesCount: number;
  bdayLeavesCount: number;
  startDate: string;
  endDate: string;
  noWorkDateSet?: Set<string>;
  settings?: Partial<AppSettings> | null;
  period?: Partial<PayrollPeriod> | null;
  todayStr?: string;
}): {
  presentLogs: Partial<Attendance>[];
  expectedDays: number;
  elapsedExpectedDays: number;
  targetDaysPerCutoff: number | null;
  absentLogsCount: number;
  unloggedDays: number;
  actualAbsences: number;
  capDate: string;
} {
  const {
    emp,
    empLogs,
    approvedLeaveDates,
    paidLeavesCount,
    bdayLeavesCount,
    startDate,
    endDate,
    noWorkDateSet = new Set<string>(),
    settings,
    period,
    todayStr
  } = params;

  const presentLogs = empLogs.filter(
    (a) => a.status !== "Absent" && a.status !== "Absent Notice"
  );

  // Determine latest logged/leave date in this cutoff so manually entered future-dated logs still evaluate cleanly
  let maxLoggedDateStr = "";
  empLogs.forEach((a) => {
    if (a.date && a.date > maxLoggedDateStr) maxLoggedDateStr = a.date;
  });
  approvedLeaveDates.forEach((d) => {
    if (d > maxLoggedDateStr) maxLoggedDateStr = d;
  });

  const cutoffInfo = getCutoffExpectedWorkingDays({
    emp,
    startDate,
    endDate,
    noWorkDateSet,
    settings,
    period,
    todayStr,
    maxLoggedDateStr: maxLoggedDateStr || undefined
  });

  // Only count explicit Absent rows that fall on actual elapsed scheduled working days (never Rest Days / No Work Days / Leaves / Future)
  const rawValidAbsentLogsCount = empLogs.filter((a) => {
    if (a.status !== "Absent" && a.status !== "Absent Notice") return false;
    if (!a.date) return false;
    if (approvedLeaveDates.has(a.date) || noWorkDateSet.has(a.date)) return false;
    if (a.date > cutoffInfo.capDate) return false;
    return isEmployeeScheduledWorkingDay(emp, a.date, settings);
  }).length;

  const totalEffectiveDays = presentLogs.length + paidLeavesCount + bdayLeavesCount;
  const maxPossibleAbsences = Math.max(0, cutoffInfo.elapsedExpectedDays - totalEffectiveDays);

  const effectiveAbsentLogsCount =
    cutoffInfo.targetDaysPerCutoff !== null
      ? Math.min(rawValidAbsentLogsCount, maxPossibleAbsences)
      : rawValidAbsentLogsCount;

  const unloggedDays = Math.max(
    0,
    cutoffInfo.elapsedExpectedDays - totalEffectiveDays - effectiveAbsentLogsCount
  );
  const actualAbsences = effectiveAbsentLogsCount + unloggedDays;

  return {
    presentLogs,
    expectedDays: cutoffInfo.expectedDays,
    elapsedExpectedDays: cutoffInfo.elapsedExpectedDays,
    targetDaysPerCutoff: cutoffInfo.targetDaysPerCutoff,
    absentLogsCount: effectiveAbsentLogsCount,
    unloggedDays,
    actualAbsences,
    capDate: cutoffInfo.capDate
  };
}

export function getEmployeeShiftSummaryLabel(
  emp?: Employee | null,
  settings?: any | null,
  referenceDate?: string
): {
  group: ShiftGroup;
  title: string;
  daysPattern: string;
  timeRange: string;
  defaultDivisor: number;
} {
  const group = getEmployeeShiftGroup(emp, settings);
  const sampleDate = referenceDate || getBusinessDateForEmployee(emp || undefined, settings);
  // Find a working day sample from weeklySchedule if sampleDate is rest day
  let workStart = emp?.workHourStart || settings?.workHourStart || "22:00";
  let workEnd = emp?.workHourEnd || settings?.workHourEnd || "07:00";
  const sched = getEmployeeSchedule(emp, settings, sampleDate);
  if (!sched.isRestDay) {
    workStart = sched.workHourStart;
    workEnd = sched.workHourEnd;
  } else if (emp?.weeklySchedule) {
    const firstActive = DAYS_OF_WEEK.map(d => emp.weeklySchedule?.[d.key]).find(d => d && !d.isRestDay);
    if (firstActive) {
      workStart = firstActive.workHourStart;
      workEnd = firstActive.workHourEnd;
    }
  }
  const timeRange = `${formatTo12Hour(workStart)} – ${formatTo12Hour(workEnd)}`;
  const daysPattern = group === "morning" ? "Mon–Fri" : "Mon–Sat";
  const defaultDivisor = emp?.workingDaysPerMonth && emp.workingDaysPerMonth > 0
    ? emp.workingDaysPerMonth
    : group === "morning"
    ? (settings?.morningDefaultDivisor || 20)
    : (settings?.eveningDefaultDivisor || 22);

  return {
    group,
    title: group === "morning" ? `Morning Shift (${daysPattern})` : `Evening Shift (${daysPattern})`,
    daysPattern,
    timeRange,
    defaultDivisor
  };
}

export function getScheduleTimesForLog(
  log: {
    date?: string;
    timeIn?: string | null;
    timeOut?: string | null;
    shiftStart?: string | null;
    shiftEnd?: string | null;
    breakStart?: string | null;
    breakEnd?: string | null;
    isNightShiftAssignment?: boolean;
  },
  emp?: Employee | null,
  settings?: any
): { shiftStart: string; shiftEnd: string; breakStart: string; breakEnd: string } {
  const dateStr = log?.date || "";
  const isWinter = dateStr >= "2026-11-01";
  const isMorningEmp = emp ? getEmployeeShiftGroup(emp, settings) === "morning" : false;
  const safeMorning = getSafeMorningShiftDefaults(settings);
  const defaultSeasonalStart = isMorningEmp ? safeMorning.start : (isWinter ? "22:00" : "21:00");
  const defaultSeasonalEnd = isMorningEmp ? safeMorning.end : (isWinter ? "07:00" : "06:00");

  let shiftStart = log?.shiftStart;
  let shiftEnd = log?.shiftEnd;

  // If employee is a Morning Shift staff, ignore stale night-shift tags on normal morning punches
  // UNLESS there is an active night override on this date, explicit isNightShiftAssignment flag, or evening/night punches.
  if (isMorningEmp && shiftStart && isOvernightShift(shiftStart, shiftEnd)) {
    const sentToNight = isLogSentToNightShift(log as Partial<Attendance>, emp, settings);
    if (!sentToNight) {
      shiftStart = undefined;
      shiftEnd = undefined;
    }
  }

  if (!shiftStart || !shiftEnd) {
    if (emp) {
      const sched = getEmployeeSchedule(emp, settings, dateStr);
      shiftStart = shiftStart || sched.workHourStart;
      shiftEnd = shiftEnd || sched.workHourEnd;
    }
  }

  const resolvedStart = shiftStart || defaultSeasonalStart;
  const resolvedEnd = shiftEnd || defaultSeasonalEnd;
  const dynamicBreak = getDefaultBreakWindow(resolvedStart, resolvedEnd);

  return {
    shiftStart: resolvedStart,
    shiftEnd: resolvedEnd,
    breakStart: log?.breakStart || dynamicBreak.breakStart,
    breakEnd: log?.breakEnd || dynamicBreak.breakEnd
  };
}

export interface EffectiveEmployeeRate {
  salary: number;
  dailyRate: number;
  allowance: number;
  otRate: number;
  effectiveDate?: string;
  reason?: string;
  isHistorical: boolean;
  rateRecord?: SalaryRateRecord;
}

/**
 * Calculates rate increase amount and percentage
 */
export function calculateSalaryIncrease(newSalary: number, previousSalary: number): {
  increaseAmount: number;
  increasePercentage: number;
} {
  const increaseAmount = Math.max(0, newSalary - previousSalary);
  const increasePercentage = previousSalary > 0 
    ? parseFloat((((newSalary - previousSalary) / previousSalary) * 100).toFixed(2)) 
    : 0;
  return { increaseAmount, increasePercentage };
}

/**
 * Checks whether an employee is currently in Training mode.
 */
export function isEmployeeInTraining(emp?: Partial<Employee> | null): boolean {
  if (!emp) return false;
  return emp.employmentType === "Training" || Boolean(emp.isTraining);
}

/**
 * Computes inclusive Training End Date from start date and months.
 * - "workdays" (default): 1 month = 4 Mon–Fri work weeks (20 working days, e.g. Oct 26 -> Nov 20),
 *   2 months = 8 Mon–Fri work weeks (40 working days).
 * - "calendar": 1 month = 28 calendar days, 2 months = 56 calendar days.
 */
export function computeTrainingEndDate(
  startDateStr: string,
  months: 1 | 2 = 1,
  mode: "workdays" | "calendar" = "workdays"
): string {
  const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(startDateStr || "")
    ? startDateStr
    : new Date().toISOString().split("T")[0];
  const [y, m, d] = safeStart.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const pad2 = (n: number) => String(n).padStart(2, "0");

  if (mode === "calendar") {
    const totalDays = (months === 2 ? 2 : 1) * 28;
    dt.setDate(dt.getDate() + (totalDays - 1));
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  // Workdays mode: 20 working days (4 Mon-Fri weeks) per 1 month, 40 working days per 2 months
  const targetWorkdays = (months === 2 ? 2 : 1) * 20;
  let counted = 0;
  let safety = 0;
  while (counted < targetWorkdays && safety < 120) {
    const dayOfWeek = dt.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      counted++;
      if (counted >= targetWorkdays) break;
    }
    dt.setDate(dt.getDate() + 1);
    safety++;
  }
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export interface TrainingProgressInfo {
  isTraining: boolean;
  months: 1 | 2;
  totalWeeks: 4 | 8;
  totalDays: number;
  currentWeek: number;
  currentDay: number;
  daysElapsed: number;
  daysRemaining: number;
  startDate: string;
  endDate: string;
  progressPct: number;
  isCompleted: boolean;
  isFinishingThisWeek: boolean;
  weekStartDate: string;
  weekEndDate: string;
  isExtended: boolean;
}

/**
 * Returns live 4-week / 8-week training progress details (1 month = 4 weeks in total),
 * honoring custom start & end dates (e.g., Oct 26 -> Nov 20) and detecting trainees finishing this week.
 */
export function getTrainingProgress(
  emp?: Partial<Employee> | null,
  referenceDateStr?: string
): TrainingProgressInfo {
  const inTraining = isEmployeeInTraining(emp);
  const months: 1 | 2 = emp?.trainingMonths === 2 || emp?.trainingExtended ? 2 : 1;
  const totalWeeks: 4 | 8 = months === 2 ? 8 : 4;
  const startDate =
    (emp?.trainingStartDate && /^\d{4}-\d{2}-\d{2}$/.test(emp.trainingStartDate)
      ? emp.trainingStartDate
      : emp?.dateHired && /^\d{4}-\d{2}-\d{2}$/.test(emp.dateHired)
      ? emp.dateHired
      : new Date().toISOString().split("T")[0]);
  const endDate =
    emp?.trainingEndDate && /^\d{4}-\d{2}-\d{2}$/.test(emp.trainingEndDate)
      ? emp.trainingEndDate
      : computeTrainingEndDate(startDate, months, "workdays");

  const todayRef =
    referenceDateStr && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateStr)
      ? referenceDateStr
      : new Date().toISOString().split("T")[0];

  const toMidnight = (s: string) => {
    const [yy, mm, dd] = s.split("-").map(Number);
    return new Date(yy, (mm || 1) - 1, dd || 1).getTime();
  };
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const fmtDate = (dObj: Date) =>
    `${dObj.getFullYear()}-${pad2(dObj.getMonth() + 1)}-${pad2(dObj.getDate())}`;

  const spanDays = Math.max(1, Math.floor((toMidnight(endDate) - toMidnight(startDate)) / 86400000) + 1);
  const diffDays = Math.floor((toMidnight(todayRef) - toMidnight(startDate)) / 86400000);
  const daysElapsed = Math.max(0, Math.min(spanDays, diffDays + 1));
  const currentDay = Math.max(1, Math.min(spanDays, diffDays + 1));
  const computedWeek = diffDays < 0 ? 1 : Math.ceil((daysElapsed / spanDays) * totalWeeks);
  const currentWeek = Math.max(1, Math.min(totalWeeks, computedWeek));
  const daysRemaining = todayRef > endDate ? 0 : Math.max(0, Math.floor((toMidnight(endDate) - toMidnight(todayRef)) / 86400000) + 1);
  const progressPct = todayRef > endDate ? 100 : Math.max(0, Math.min(100, Math.round((daysElapsed / spanDays) * 100)));
  const isCompleted = todayRef > endDate;

  // Compute Mon–Sun window for referenceDateStr to detect "Finishing Training This Week"
  const [ry, rm, rd] = todayRef.split("-").map(Number);
  const refObj = new Date(ry, (rm || 1) - 1, rd || 1);
  const dow = refObj.getDay(); // 0=Sun..6=Sat
  const offsetToMon = dow === 0 ? -6 : 1 - dow;
  const monObj = new Date(refObj);
  monObj.setDate(refObj.getDate() + offsetToMon);
  const sunObj = new Date(monObj);
  sunObj.setDate(monObj.getDate() + 6);
  const weekStartDate = fmtDate(monObj);
  const weekEndDate = fmtDate(sunObj);
  const isFinishingThisWeek = endDate >= weekStartDate && endDate <= weekEndDate;

  return {
    isTraining: inTraining,
    months,
    totalWeeks,
    totalDays: spanDays,
    currentWeek,
    currentDay,
    daysElapsed,
    daysRemaining,
    startDate,
    endDate,
    progressPct,
    isCompleted,
    isFinishingThisWeek,
    weekStartDate,
    weekEndDate,
    isExtended: months === 2 || Boolean(emp?.trainingExtended)
  };
}

/**
 * Resolves the precise employee salary, daily rate, allowance, and OT rate active
 * for any given date or cutoff period, honoring historical salary transitions so that
 * prior cutoffs and past 13th month computations are NEVER retroactively altered.
 */
export function getEmployeeRateForDate(
  emp: Employee,
  targetDate: string
): EffectiveEmployeeRate {
  const inTraining = isEmployeeInTraining(emp);
  const fixedTraineeAllowance = emp.allowance && emp.allowance > 0 ? emp.allowance : 5000;
  const shiftGroup = getEmployeeShiftGroup(emp);
  const divisor = emp.workingDaysPerMonth && emp.workingDaysPerMonth > 0
    ? emp.workingDaysPerMonth
    : shiftGroup === "morning"
    ? 20
    : 22;
  const currentSalary = inTraining ? 0 : (emp.salary || 0);
  const currentDailyRate = inTraining
    ? 0
    : (emp.dailyRate || (currentSalary > 0 ? parseFloat((currentSalary / divisor).toFixed(2)) : 0));
  const currentAllowance = inTraining ? fixedTraineeAllowance : (emp.allowance || 0);
  const currentOtRate = inTraining ? 0 : (emp.otRate || (currentDailyRate > 0 ? parseFloat((currentDailyRate / 8).toFixed(2)) : 0));

  const fallback: EffectiveEmployeeRate = {
    salary: currentSalary,
    dailyRate: currentDailyRate,
    allowance: currentAllowance,
    otRate: currentOtRate,
    reason: inTraining ? "Training Period (Fixed ₱5,000/mo Allowance Only · No OT)" : undefined,
    isHistorical: false
  };

  if (inTraining || !emp.salaryHistory || emp.salaryHistory.length === 0) {
    return fallback;
  }

  // Normalize targetDate to YYYY-MM-DD
  let dateCompare = targetDate;
  if (/^\d{4}-\d{2}$/.test(targetDate)) {
    dateCompare = `${targetDate}-01`;
  }

  // Sort history ascending by effectiveDate
  const sorted = [...emp.salaryHistory].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  // Find the latest record where effectiveDate <= dateCompare
  let activeRecord: SalaryRateRecord | null = null;
  for (const rec of sorted) {
    if (rec.effectiveDate <= dateCompare) {
      activeRecord = rec;
    } else {
      break;
    }
  }

  if (activeRecord) {
    const isTrainingRec = activeRecord.salary === 0 && (activeRecord.reason?.toLowerCase().includes("training") ?? false);
    const s = isTrainingRec ? 0 : (activeRecord.salary || 0);
    const d = isTrainingRec
      ? 0
      : (activeRecord.dailyRate !== undefined ? activeRecord.dailyRate : (s > 0 ? parseFloat((s / 22).toFixed(2)) : 0));
    const a = activeRecord.allowance !== undefined ? activeRecord.allowance : currentAllowance;
    const ot = isTrainingRec
      ? 0
      : (activeRecord.otRate !== undefined ? activeRecord.otRate : (d > 0 ? parseFloat((d / 8).toFixed(2)) : 0));
    return {
      salary: s,
      dailyRate: d,
      allowance: a,
      otRate: ot,
      effectiveDate: activeRecord.effectiveDate,
      reason: activeRecord.reason,
      isHistorical: true,
      rateRecord: activeRecord
    };
  }

  // If dateCompare is strictly before all entries in salaryHistory:
  // Check if earliest entry documented a previousSalary
  const earliest = sorted[0];
  if (earliest && earliest.previousSalary !== undefined && earliest.previousSalary > 0) {
    const prevSalary = earliest.previousSalary;
    const prevDaily = parseFloat((prevSalary / 22).toFixed(2));
    const prevOt = parseFloat((prevDaily / 8).toFixed(2));
    return {
      salary: prevSalary,
      dailyRate: prevDaily,
      allowance: currentAllowance,
      otRate: prevOt,
      effectiveDate: `Before ${earliest.effectiveDate}`,
      reason: `Prior to ${earliest.reason || earliest.effectiveDate}`,
      isHistorical: true
    };
  }

  // If earlier than all entries, use the earliest historical entry
  if (earliest) {
    const isTrainingEarliest = earliest.salary === 0 && (earliest.reason?.toLowerCase().includes("training") ?? false);
    return {
      salary: isTrainingEarliest ? 0 : earliest.salary,
      dailyRate: isTrainingEarliest ? 0 : earliest.dailyRate,
      allowance: earliest.allowance ?? currentAllowance,
      otRate: isTrainingEarliest ? 0 : (earliest.otRate ?? currentOtRate),
      effectiveDate: earliest.effectiveDate,
      reason: earliest.reason,
      isHistorical: true,
      rateRecord: earliest
    };
  }

  return fallback;
}

/**
 * Computes hours worked between 10:00 PM (22:00) and 6:00 AM (06:00)
 * pursuant to Article 86 of the Labor Code of the Philippines (Night Shift Differential).
 *
 * @param log Attendance record containing timeIn, timeOut, breakStart, breakEnd, or fallback to scheduled hours
 * @param defaultShiftStart e.g. "21:00"
 * @param defaultShiftEnd e.g. "06:00"
 * @param defaultBreakStart e.g. "02:00"
 * @param defaultBreakEnd e.g. "03:00"
 * @returns Night differential hours worked (capped at log.hoursWorked)
 */
/**
 * Determines whether an attendance log or schedule qualifies as a company night shift.
 * Qualifying shifts include standard overnight operations such as:
 * - 9:00 PM – 6:00 AM (21:00 – 06:00)
 * - 10:00 PM – 7:00 AM (22:00 – 07:00)
 * - 11:00 PM – 8:00 AM (23:00 – 08:00)
 * - 12:00 AM – 9:00 AM (00:00 – 09:00)
 * Or any shift whose scheduled or actual start is between 19:00 (7:00 PM) and 02:00 (2:00 AM),
 * or crosses midnight into morning (05:00 - 10:00).
 */
export function isQualifyingNightShift(
  shiftStart?: string | null,
  shiftEnd?: string | null,
  timeIn?: string | null
): boolean {
  const parseMin = (tStr?: string | null): number | null => {
    if (!tStr || typeof tStr !== "string" || !tStr.trim()) return null;
    const cleanStr = tStr.trim();
    const isPM = /pm/i.test(cleanStr);
    const isAM = /am/i.test(cleanStr);
    const parts = cleanStr.replace(/[^\d:]/g, "").split(":").map(Number);
    let h = parts[0] || 0;
    const m = parts[1] || 0;
    if (h === 24) h = 0;
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;
    return h * 60 + m;
  };

  const startMins = parseMin(shiftStart) ?? parseMin(timeIn);
  const endMins = parseMin(shiftEnd);

  if (startMins !== null) {
    // Starts at or after 19:00 (7:00 PM) or at or before 02:00 (2:00 AM)
    if (startMins >= 1140 || startMins <= 120) return true;
  }

  // Crosses midnight: start in evening/night, end in morning
  if (startMins !== null && endMins !== null) {
    if (endMins <= startMins) return true;
  }

  return false;
}

/**
 * Calculates Company Night-Shift Policy credit hours.
 * The company policy credits up to 8 night-shift hours for a completed qualifying full shift,
 * regardless of the employee's shift start time (e.g., 9pm-6am, 10pm-7am, 11pm-8am, 12am-9am).
 *
 * For incomplete shifts, calculates the credit proportionally to actual paid regular working hours.
 * Does not award 8 hours when an employee has worked fewer hours.
 * Overtime hours beyond 8 are counted as overtime, not regular shift credit.
 */
export function calculateCompanyNightShiftHours(
  log: Partial<Attendance>,
  defaultShiftStart: string = "21:00",
  defaultShiftEnd: string = "06:00"
): number {
  if (log.status === "Absent") return 0;
  const hoursWorked = log.hoursWorked || 0;
  if (hoursWorked <= 0) return 0;

  const sStart = log.shiftStart || defaultShiftStart;
  const sEnd = log.shiftEnd || defaultShiftEnd;

  if (!isQualifyingNightShift(sStart, sEnd, log.timeIn)) {
    return 0;
  }

  // Under company policy, actual paid regular working hours (up to 8.0) on qualifying night shifts
  // are credited as company night shift credit hours:
  // - Completed full shift (8 paid hours worked) = 8.0 hours credit
  // - Incomplete shift (e.g. 7 paid hours worked, like 11pm-7am) = 7.0 hours credit
  // - Overtime shifts (e.g. 9 or 10 paid hours worked) = 8.0 regular hours credit (extra 1-2 hours are OT)
  return parseFloat(Math.min(8.0, hoursWorked).toFixed(2));
}

/**
 * Computes hours worked strictly between 10:00 PM (22:00) and 6:00 AM (06:00)
 * pursuant to Article 86 of the Labor Code of the Philippines (Statutory Night Shift Differential).
 */
/**
 * Determines whether a specific attendance log represents a genuine Night Shift work assignment
 * (used both to protect Morning-shift staff from leftover night-shift labels on daytime punches,
 * and to ensure Morning-shift staff who ARE sent to Night Shift receive Night Shift Differential pay).
 */
export function isLogSentToNightShift(
  log: Partial<Attendance> | null | undefined,
  emp?: Partial<Employee> | null,
  settings?: any | null
): boolean {
  if (!log) return false;
  if (log.status === "Absent" || log.status === "Paid Leave" || log.status === "Birthday Leave" || log.status === "Absent Notice") {
    return false;
  }

  const parseMin = parseScheduleTimeToMinutes;
  const inMins = parseMin(log.timeIn);
  const outMins = parseMin(log.timeOut);

  // 1. Explicit assignment flag on the attendance record
  if (log.isNightShiftAssignment === true) {
    return true;
  }

  // 2. Active date-specific scheduleOverride on employee sending them to night shift
  if (emp?.scheduleOverride && log.date && emp.scheduleOverride.date === log.date && !emp.scheduleOverride.isRestDay) {
    if (isQualifyingNightShift(emp.scheduleOverride.workHourStart, emp.scheduleOverride.workHourEnd)) {
      return true;
    }
  }

  // 3. Actual punch-in / punch-out occurred in evening/night or crossed midnight
  if (inMins !== null) {
    // Clocked in from 6:00 PM (18:00) through 3:00 AM (03:00)
    if (inMins >= 18 * 60 || inMins <= 3 * 60) {
      return true;
    }
    // Clocked in during afternoon (e.g. 16:00–17:59) and worked overnight / past 10:00 PM
    if (inMins >= 16 * 60 && outMins !== null && (outMins <= inMins || outMins >= 22 * 60)) {
      return true;
    }
    // Clocked in during daytime morning (04:00–15:59) and timed out before 10:00 PM same day -> definitely daytime shift
    if (inMins >= 4 * 60 && inMins < 16 * 60 && (outMins === null || (outMins >= inMins && outMins < 22 * 60))) {
      return false;
    }
  }

  // 4. Explicit night shift window recorded directly on the attendance log
  if (log.shiftStart && log.shiftEnd && isQualifyingNightShift(log.shiftStart, log.shiftEnd, log.timeIn)) {
    return true;
  }

  // 5. Fallback for non-morning employees
  if (emp && getEmployeeShiftGroup(emp, settings) !== "morning") {
    const sched = log.date ? getEmployeeSchedule(emp as Employee, settings, log.date) : null;
    if (sched && !sched.isRestDay && isQualifyingNightShift(sched.workHourStart, sched.workHourEnd, log.timeIn)) {
      return true;
    }
  }

  return false;
}

export function calculateNightDifferentialHours(
  log: Partial<Attendance>,
  defaultShiftStart: string = "21:00",
  defaultShiftEnd: string = "06:00",
  defaultBreakStart: string = "02:00",
  defaultBreakEnd: string = "03:00"
): number {
  if (log.status === "Absent") return 0;
  const hoursWorked = log.hoursWorked || 0;
  if (hoursWorked <= 0) return 0;

  const parseMinutes = (tStr?: string | null): number | null => {
    if (!tStr || typeof tStr !== "string" || !tStr.trim()) return null;
    const cleanStr = tStr.trim();
    const isPM = /pm/i.test(cleanStr);
    const isAM = /am/i.test(cleanStr);
    const timeOnly = cleanStr.replace(/[^\d:]/g, "");
    if (!timeOnly || !timeOnly.includes(":")) return null;
    const parts = timeOnly.split(":").map(Number);
    let h = parts[0] || 0;
    const m = parts[1] || 0;
    if (h === 24) h = 0; // Normalize 24:00 to 00:00 (midnight)
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;
    return h * 60 + m;
  };

  const schedShiftStart = log.shiftStart || defaultShiftStart;
  const schedShiftEnd = log.shiftEnd || defaultShiftEnd;
  const schedInMins = parseMinutes(schedShiftStart);
  const isNightSched = isQualifyingNightShift(schedShiftStart, schedShiftEnd, log.timeIn);

  // Resolve start and end times, falling back to schedule or defaults
  let inMins = parseMinutes(log.timeIn) ?? schedInMins ?? 1260;
  let outMins = parseMinutes(log.timeOut) ?? parseMinutes(schedShiftEnd) ?? 360;

  // On regular daytime/morning shifts (e.g. 6:00 AM - 3:00 PM), unapproved early arrival
  // before 6:00 AM (e.g. 5:45 AM) must NOT trigger phantom night shift differential.
  if (!isNightSched && schedInMins !== null && schedInMins >= 360 && inMins < schedInMins && !log.earlyInApproved) {
    inMins = schedInMins;
  }

  // Handle shift timeline crossing midnight (e.g. 21:00 to 06:00, 22:00 to 07:00, 23:00 to 08:00)
  if (outMins <= inMins) {
    outMins += 1440; // crosses midnight into next day
  }

  // Determine meal break interval
  let bStart = parseMinutes(log.breakStart);
  let bEnd = parseMinutes(log.breakEnd);

  if (bStart === null || bEnd === null) {
    // If accumulatedBreakSeconds is explicitly 0 and employee worked uninterrupted, no break was taken
    if (log.accumulatedBreakSeconds === 0 && log.breakStart === null) {
      bStart = null;
      bEnd = null;
    } else {
      // Position default meal break: 5 hours in for evening/night shifts (or fallback defaultBreakStart)
      const shiftOffset = inMins >= 720 ? 5 : 4;
      const autoBreakMins = (inMins + shiftOffset * 60);
      bStart = parseMinutes(defaultBreakStart) !== null ? parseMinutes(defaultBreakStart)! : (autoBreakMins % 1440);
      bEnd = parseMinutes(defaultBreakEnd) !== null ? parseMinutes(defaultBreakEnd)! : ((bStart + 60) % 1440);
    }
  }

  if (bStart !== null && bEnd !== null) {
    if (bEnd <= bStart) bEnd += 1440;
    // Align break with shift window if shift crosses midnight
    if (bStart < inMins && outMins > 1440 && (bStart + 1440) <= outMins) {
      bStart += 1440;
      bEnd += 1440;
    }
  }

  let nightMinutes = 0;
  // Step through each minute of the worked shift
  for (let m = inMins; m < outMins; m++) {
    // Check if minute falls within break interval
    if (bStart !== null && bEnd !== null && m >= bStart && m < bEnd) {
      continue;
    }
    // Time of day in 24-hour cycle (0 to 1439)
    const tod = m % 1440;
    // Philippine Labor Code Article 86: 10:00 PM (1320 mins) to 6:00 AM (360 mins)
    if (tod >= 1320 || tod < 360) {
      nightMinutes++;
    }
  }

  const rawNightHours = Math.round((nightMinutes / 60) * 100) / 100;
  // Statutory rule: Night differential cannot exceed actual hours worked for the shift
  return Math.min(rawNightHours, hoursWorked);
}

/**
 * Calculates payable Night Shift Differential hours for a single attendance log across both shifts:
 * - Regular Morning Shift days -> strictly 0h (no phantom night diff).
 * - Morning Shift employees temporarily sent to Night Shift -> ALWAYS pays Art. 86 Night Diff (10%),
 *   even if the cutoff's general enableNightDiff flag is false.
 * - Evening/Night Shift employees -> pays when cutoffEnableNightDiff is active.
 */
export function calculatePayableNightDiffHoursForLog(
  log: Partial<Attendance>,
  emp?: Employee | null,
  settings?: any | null,
  cutoffEnableNightDiff: boolean = true
): number {
  if (!log || log.status === "Absent" || (log.hoursWorked || 0) <= 0) return 0;
  const isLeave =
    log.status === "Paid Leave" ||
    log.status === "Birthday Leave" ||
    log.status === "Absent Notice" ||
    (typeof log.status === "string" && log.status.toLowerCase().includes("leave"));
  if (isLeave) return 0;

  const isMorningEmp = emp
    ? getEmployeeShiftGroup(emp, settings) === "morning"
    : isMorningShift(log.shiftStart, log.shiftEnd);
  const sentToNight = isLogSentToNightShift(log, emp, settings);

  if (isMorningEmp) {
    if (!sentToNight) return 0;
    // Resolve the night shift schedule applied to this log
    const ov = emp?.scheduleOverride && log.date && emp.scheduleOverride.date === log.date && !emp.scheduleOverride.isRestDay
      ? emp.scheduleOverride
      : null;
    const nightStart =
      (log.shiftStart && isQualifyingNightShift(log.shiftStart, log.shiftEnd, log.timeIn) ? log.shiftStart : null) ||
      (ov && isQualifyingNightShift(ov.workHourStart, ov.workHourEnd) ? ov.workHourStart : null) ||
      (log.timeIn && isQualifyingNightShift(null, null, log.timeIn) ? log.timeIn.slice(0, 5) : null) ||
      "22:00";
    const nightEnd =
      (log.shiftEnd && isQualifyingNightShift(log.shiftStart, log.shiftEnd, log.timeIn) ? log.shiftEnd : null) ||
      (ov && isQualifyingNightShift(ov.workHourStart, ov.workHourEnd) ? ov.workHourEnd : null) ||
      "07:00";
    const dynBreak = getDefaultBreakWindow(nightStart, nightEnd);
    return calculateNightDifferentialHours(
      { ...log, shiftStart: nightStart, shiftEnd: nightEnd },
      nightStart,
      nightEnd,
      log.breakStart || dynBreak.breakStart,
      log.breakEnd || dynBreak.breakEnd
    );
  }

  if (!cutoffEnableNightDiff) return 0;

  const schedTimes = getScheduleTimesForLog(log, emp, settings);
  return calculateNightDifferentialHours(
    log,
    schedTimes.shiftStart,
    schedTimes.shiftEnd,
    schedTimes.breakStart,
    schedTimes.breakEnd
  );
}

/**
 * Calculates Statutory Night Shift Differential hours strictly pursuant to Article 86
 * of the Labor Code of the Philippines (work performed between 10:00 PM and 6:00 AM, net of breaks).
 */
export function calculateStatutoryNightDiffHours(
  log: Partial<Attendance>,
  defaultShiftStart: string = "21:00",
  defaultShiftEnd: string = "06:00",
  defaultBreakStart: string = "02:00",
  defaultBreakEnd: string = "03:00"
): number {
  return calculateNightDifferentialHours(
    log,
    defaultShiftStart,
    defaultShiftEnd,
    defaultBreakStart,
    defaultBreakEnd
  );
}

/**
 * Resolves both Company Night-Shift Credit and Statutory Night Shift Differential hours
 * according to the designated payroll cutoff policy.
 */
export function calculateEffectiveNightDiffHours(
  log: Partial<Attendance>,
  policy: "company_full_shift" | "statutory_only" = "company_full_shift",
  defaultShiftStart: string = "21:00",
  defaultShiftEnd: string = "06:00",
  defaultBreakStart: string = "02:00",
  defaultBreakEnd: string = "03:00"
): {
  effectiveHours: number;
  companyNightShiftHours: number;
  statutoryNightDiffHours: number;
} {
  const companyHours = calculateCompanyNightShiftHours(log, defaultShiftStart, defaultShiftEnd);
  const statutoryHours = calculateStatutoryNightDiffHours(log, defaultShiftStart, defaultShiftEnd, defaultBreakStart, defaultBreakEnd);

  const effectiveHours = policy === "statutory_only" ? statutoryHours : companyHours;

  return {
    effectiveHours,
    companyNightShiftHours: companyHours,
    statutoryNightDiffHours: statutoryHours
  };
}

