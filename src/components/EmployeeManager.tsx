import React, { useState } from "react";
import { db, handleFirestoreError, OperationType, collection, addDoc, doc, updateDoc, deleteDoc, query, where, getDocs, setDoc } from "../firebase";
import { Employee, WeeklySchedule, DaySchedule, DayOfWeek, ScheduleOverride, Attendance, SalaryRateRecord, TraineePayoutOption, ShiftGroup } from "../types";
import { formatTo12Hour, getEmployeeSchedule, getBusinessDate, DAYS_OF_WEEK, createDefaultWeeklySchedule, createMorningWeeklySchedule, createEveningWeeklySchedule, getEmployeeShiftGroup, getEmployeeShiftSummaryLabel, isMorningShift, isOvernightShift, isQualifyingNightShift, cleanMorningWeeklySchedule, hasLeftoverNightShiftSchedule, getSafeMorningShiftDefaults, calculateAttendanceHours, getBirthdayWeekInfo, calculateSalaryIncrease, getEmployeeRateForDate, computeTrainingEndDate, getTrainingProgress, isEmployeeInTraining, parseScheduleTimeToMinutes } from "../utils";
import { OFFICIAL_JOEMARIE_PANGAN } from "@/officialStaffBackup";
import { 
  Plus, 
  Search, 
  Filter, 
  Edit, 
  Archive, 
  Check, 
  UserPlus, 
  Download, 
  X,
  CreditCard,
  Briefcase,
  AlertTriangle,
  UserCheck,
  Trash2,
  Camera,
  Clock,
  Zap,
  Calendar,
  RotateCcw,
  Sparkles,
  Info,
  CheckCircle2,
  Copy,
  TrendingUp,
  History,
  ArrowUpRight,
  GraduationCap
} from "lucide-react";

interface EmployeeManagerProps {
  employees: Employee[];
  onRefresh: () => void;
  isSuperAdmin: boolean;
  settings?: any;
}

export default function EmployeeManager({ employees, onRefresh, isSuperAdmin, settings }: EmployeeManagerProps) {
  // Lists queries filters
  const [search, setSearch] = useState("");
  const [filterDept, setFilterDept] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");

  // Add/Edit modal dialog states
  const [isOpen, setIsOpen] = useState(false);
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null);

  // Form Fields
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("Graphic Design");
  const [position, setPosition] = useState("Graphic Designer");
  const [employmentType, setEmploymentType] = useState<"Full-time" | "Part-time" | "Contract" | "Intern" | "Training">("Full-time");
  const [trainingMonths, setTrainingMonths] = useState<1 | 2>(1);
  const [trainingStartDate, setTrainingStartDate] = useState(() => getBusinessDate());
  const [trainingEndDate, setTrainingEndDate] = useState(() => computeTrainingEndDate(getBusinessDate(), 1));
  const [trainingExtensionReason, setTrainingExtensionReason] = useState("");
  const [traineePayoutOption, setTraineePayoutOption] = useState<TraineePayoutOption>("half");
  const [traineeAdvancedAmount, setTraineeAdvancedAmount] = useState<number>(0);
  const [traineeAdvanceNote, setTraineeAdvanceNote] = useState("");
  const [dateHired, setDateHired] = useState("");
  const [birthday, setBirthday] = useState("");
  const [quickBdayEmp, setQuickBdayEmp] = useState<Employee | null>(null);
  const [quickBdayVal, setQuickBdayVal] = useState("");
  const [isSavingQuickBday, setIsSavingQuickBday] = useState(false);
  const [salary, setSalary] = useState(0);
  const [allowance, setAllowance] = useState(0);
  const [otRate, setOtRate] = useState(0);
  const [profilePicture, setProfilePicture] = useState("");
  const [status, setStatus] = useState<"Active" | "Inactive" | "Resigned">("Active");
  const [isAdmin, setIsAdmin] = useState(false);
  const [pin, setPin] = useState("");

  // Training Quick Action Modals (Extend to 2 Months / Graduate to Employee)
  const [extendModalEmployee, setExtendModalEmployee] = useState<Employee | null>(null);
  const [extendReasonInput, setExtendReasonInput] = useState("Needs additional 1-month (4-week) training before becoming a regular employee");
  const [savingTrainingAction, setSavingTrainingAction] = useState(false);

  const [graduateModalEmployee, setGraduateModalEmployee] = useState<Employee | null>(null);
  const [gradEmploymentType, setGradEmploymentType] = useState<"Full-time" | "Part-time" | "Contract">("Full-time");
  const [gradEffectiveDate, setGradEffectiveDate] = useState(() => getBusinessDate());
  const [gradSalary, setGradSalary] = useState(18000);
  const [gradAllowance, setGradAllowance] = useState(1500);
  const [gradOtRate, setGradOtRate] = useState(112.5);
  const [gradNotes, setGradNotes] = useState("Completed training and promoted to regular employee");

  // Salary rate history & designated cutoff transitions
  const [salaryHistory, setSalaryHistory] = useState<SalaryRateRecord[]>([]);
  const [showAddRateForm, setShowAddRateForm] = useState(false);
  const [newRateSalary, setNewRateSalary] = useState(0);
  const [newRateAllowance, setNewRateAllowance] = useState(0);
  const [newRateEffectiveDate, setNewRateEffectiveDate] = useState(() => getBusinessDate());
  const [newRateCutoffName, setNewRateCutoffName] = useState("");
  const [newRateReason, setNewRateReason] = useState("Designated Cutoff Salary Adjustment");

  // Individual Work Schedule & Shift Group states
  const [shiftGroup, setShiftGroup] = useState<ShiftGroup>("evening");
  const [workingDaysPerMonth, setWorkingDaysPerMonth] = useState<number>(22);
  const [respectExplicitHours, setRespectExplicitHours] = useState<boolean>(true);
  const [scheduleType, setScheduleType] = useState<"default" | "custom" | "weekly">("weekly");
  const [workHourStart, setWorkHourStart] = useState("22:00");
  const [workHourEnd, setWorkHourEnd] = useState("07:00");
  const [requiredHours, setRequiredHours] = useState(8);
  const [scheduleNotes, setScheduleNotes] = useState("");
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule>(createDefaultWeeklySchedule());

  // Real-Time Shift Override Modal states
  const [shiftChangeModalEmployee, setShiftChangeModalEmployee] = useState<Employee | null>(null);
  const [overrideDate, setOverrideDate] = useState(getBusinessDate());
  const [overrideStart, setOverrideStart] = useState("21:00");
  const [overrideEnd, setOverrideEnd] = useState("06:00");
  const [overrideBreakDuration, setOverrideBreakDuration] = useState(60);
  const [overrideRequiredHours, setOverrideRequiredHours] = useState(8);
  const [overrideIsRestDay, setOverrideIsRestDay] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  const [saving, setSaving] = useState(false);

  // Custom iframe-safe confirmation/alert/prompt modal state
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    requireCode?: string;
    codeValue?: string;
    placeholder?: string;
    onConfirm: (codeVal?: string) => void | Promise<void>;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  const triggerConfirm = (title: string, message: string, onConfirm: () => void | Promise<void>) => {
    setConfirmModal({
      isOpen: true,
      title,
      message,
      onConfirm: async () => {
        await onConfirm();
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const triggerPromptConfirm = (title: string, message: string, requireCode: string, onConfirm: () => void | Promise<void>) => {
    setConfirmModal({
      isOpen: true,
      title,
      message,
      requireCode,
      codeValue: "",
      onConfirm: async (val) => {
        if (val?.trim() === requireCode) {
          await onConfirm();
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        } else {
          triggerToast("Incorrect confirmation code. State purge aborted.");
        }
      },
    });
  };

  // Auto calculated Daily Rate helper (Monthly salary / workingDaysPerMonth: 20/22 Mon-Fri Morning vs 26/22 Mon-Sat Evening)
  const effectiveDivisor = workingDaysPerMonth > 0 ? workingDaysPerMonth : (shiftGroup === "morning" ? 20 : 22);
  const calculatedDailyRate = salary > 0 ? parseFloat((salary / effectiveDivisor).toFixed(2)) : 0;

  const handleAddSalaryTransition = (isOldYear2025 = false) => {
    const targetDate = isOldYear2025 ? "2025-01-01" : newRateEffectiveDate;
    const targetSalary = isOldYear2025 ? (newRateSalary || 18000) : newRateSalary;
    if (!targetDate) {
      triggerToast("Please enter an effective date for this salary rate.");
      return;
    }
    if (!targetSalary || targetSalary <= 0) {
      triggerToast("Please enter a valid salary amount.");
      return;
    }

    const calculatedDaily = parseFloat((targetSalary / 20).toFixed(2));
    const calculatedOt = parseFloat(((targetSalary / 20) / 8).toFixed(2));

    const previousRates = salaryHistory.filter(r => r.effectiveDate < targetDate);
    const prev = previousRates.length > 0 ? previousRates[previousRates.length - 1].salary : salary;
    
    const { increaseAmount, increasePercentage } = calculateSalaryIncrease(targetSalary, prev);

    const newRecord: SalaryRateRecord = {
      id: `rate-${Date.now()}`,
      effectiveDate: targetDate,
      effectiveCutoffPeriodId: newRateCutoffName.trim() || undefined,
      salary: targetSalary,
      dailyRate: calculatedDaily,
      allowance: newRateAllowance !== undefined && newRateAllowance > 0 ? newRateAllowance : allowance,
      otRate: calculatedOt,
      previousSalary: prev,
      increaseAmount,
      increasePercentage,
      reason: isOldYear2025 
        ? (newRateReason.trim() || "2025 Baseline Rate (For 2025 13th Month)")
        : (newRateReason.trim() || "Designated Cutoff Rate Transition"),
      createdAt: new Date().toISOString()
    };

    const updatedHistory = [...salaryHistory.filter(r => r.effectiveDate !== targetDate), newRecord].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
    setSalaryHistory(updatedHistory);

    const todayStr = getBusinessDate();
    if (targetDate <= todayStr && !isOldYear2025) {
      setSalary(targetSalary);
      if (newRateAllowance > 0) setAllowance(newRateAllowance);
      setOtRate(calculatedOt);
    }

    setShowAddRateForm(false);
    triggerToast(isOldYear2025 
      ? "2025 Old Salary recorded! 2025 13th month will calculate using this rate." 
      : `Salary transition recorded (+₱${(increaseAmount || 0).toLocaleString()} / +${increasePercentage || 0}%)! Save employee profile to persist.`
    );
  };

  const handleRemoveSalaryRecord = (recordId?: string) => {
    setSalaryHistory(prev => prev.filter(r => r.id !== recordId));
    triggerToast("Salary rate record removed from draft.");
  };

  const getNextEmployeeNumber = () => {
    let seq = 3; // start from 3 (003) as requested
    while (true) {
      const formattedNum = String(seq).padStart(3, '0');
      const exists = employees.some(
        (emp) => emp?.employeeNumber && String(emp.employeeNumber).trim().toUpperCase() === formattedNum
      );
      if (!exists) {
        return formattedNum;
      }
      seq++;
    }
  };

  const openAddModal = (presetAsTrainee: boolean = false) => {
    const todayStr = getBusinessDate();
    setEditEmployee(null);
    setEmployeeNumber(getNextEmployeeNumber());
    setLastName("");
    setFirstName("");
    setMiddleName("");
    setFullName("");
    setEmail("");
    setPhone("");
    setDepartment("Graphic Design");
    setPosition(presetAsTrainee ? "Trainee Graphic Designer" : "Graphic Designer");
    setEmploymentType(presetAsTrainee ? "Training" : "Full-time");
    setTrainingMonths(1);
    setTrainingStartDate(todayStr);
    setTrainingEndDate(computeTrainingEndDate(todayStr, 1));
    setTrainingExtensionReason("");
    setTraineePayoutOption("half");
    setTraineeAdvancedAmount(0);
    setTraineeAdvanceNote("");
    setDateHired(todayStr);
    setBirthday("1995-01-01");
    setSalary(presetAsTrainee ? 0 : 18000);
    setAllowance(presetAsTrainee ? 5000 : 1500);
    setOtRate(presetAsTrainee ? 0 : 112.5);
    setProfilePicture("");
    setStatus("Active");
    setIsAdmin(false);
    setPin("1234");
    const defStart = settings?.workHourStart || "22:00";
    const defEnd = settings?.workHourEnd || "07:00";
    const defGroup: ShiftGroup = isMorningShift(defStart, defEnd) ? "morning" : "evening";
    const defDivisor = defGroup === "morning" ? (settings?.morningDefaultDivisor || 20) : (settings?.eveningDefaultDivisor || 22);
    setShiftGroup(defGroup);
    setWorkingDaysPerMonth(defDivisor);
    setRespectExplicitHours(true);
    setScheduleType("weekly");
    setWeeklySchedule(createDefaultWeeklySchedule(defStart, defEnd, 8, 60));
    setWorkHourStart(defStart);
    setWorkHourEnd(defEnd);
    setRequiredHours(8);
    setScheduleNotes("");
    setSalaryHistory([]);
    setShowAddRateForm(false);
    setNewRateSalary(presetAsTrainee ? 0 : 18000);
    setNewRateAllowance(presetAsTrainee ? 5000 : 1500);
    setNewRateEffectiveDate(todayStr);
    setNewRateCutoffName("");
    setNewRateReason("Designated Cutoff Salary Adjustment");
    setIsOpen(true);
  };

  // Quick Add Historical / Name-Only Profile State
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickSalary, setQuickSalary] = useState("15000");
  const [quickYear, setQuickYear] = useState("2025");
  const [quickStatus, setQuickStatus] = useState<"Resigned" | "Active">("Resigned");
  const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) return;

    setIsSubmittingQuick(true);
    try {
      const yr = parseInt(quickYear, 10) || 2025;
      const salaryNum = parseFloat(quickSalary) || 15000;
      const dailyRate = Math.round((salaryNum / 26) * 100) / 100;
      const otRate = Math.round(((dailyRate / 8) * 1.25) * 100) / 100;
      const randSuffix = Math.floor(100 + Math.random() * 900);
      const generatedEmpNumber = `OM-${yr}-${randSuffix}`;

      await addDoc(collection(db, "employees"), {
        fullName: quickName.trim(),
        employeeNumber: generatedEmpNumber,
        email: `${quickName.toLowerCase().replace(/[^a-z0-9]/g, "")}@oligarchmedia.internal`,
        phone: "09000000000",
        department: "Graphic Design",
        position: quickStatus === "Resigned" ? `Former Artist (Historical ${yr})` : "Graphic Designer",
        birthday: "2000-01-01",
        salary: salaryNum,
        dailyRate,
        allowance: 0,
        otRate,
        status: quickStatus, // "Resigned" hides them from daily punch cards!
        profilePicture: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=120",
        employmentType: "Full-time",
        dateHired: `${yr}-01-01`,
        salaryHistory: [
          {
            id: `rate-${yr}-base`,
            effectiveFrom: `${yr}-01-01`,
            monthlySalary: salaryNum,
            dailyRate,
            hourlyRate: Math.round((dailyRate / 8) * 100) / 100,
            note: `${yr} Base Historical Salary for 13th Month Pay`
          }
        ]
      });

      setQuickName("");
      setIsQuickAddOpen(false);
      onRefresh();
    } catch (err) {
      console.error("Error creating quick profile:", err);
    } finally {
      setIsSubmittingQuick(false);
    }
  };

  const openEditModal = (emp: any) => {
    setEditEmployee(emp);
    setEmployeeNumber(emp.employeeNumber);
    
    // Parse name structured details
    if (emp.lastName && emp.firstName) {
      setLastName(emp.lastName);
      setFirstName(emp.firstName);
      setMiddleName(emp.middleName || "");
    } else {
      const commaIndex = emp.fullName.indexOf(",");
      if (commaIndex > -1) {
        const last = emp.fullName.substring(0, commaIndex).trim();
        const rest = emp.fullName.substring(commaIndex + 1).trim();
        const parts = rest.split(/\s+/);
        const first = parts[0] || "";
        const middle = parts.slice(1).join(" ") || "";
        setLastName(last);
        setFirstName(first);
        setMiddleName(middle);
      } else {
        const parts = emp.fullName.trim().split(/\s+/);
        if (parts.length >= 3) {
          setLastName(parts[parts.length - 1]);
          setFirstName(parts[0]);
          setMiddleName(parts.slice(1, parts.length - 1).join(" "));
        } else if (parts.length === 2) {
          setLastName(parts[1]);
          setFirstName(parts[0]);
          setMiddleName("");
        } else {
          setLastName(emp.fullName);
          setFirstName("");
          setMiddleName("");
        }
      }
    }

    setFullName(emp.fullName);
    setEmail(emp.email);
    setPhone(emp.phone);
    setDepartment(emp.department || "Graphic Design");
    setPosition(emp.position || "Graphic Designer");
    const isTrainee = isEmployeeInTraining(emp);
    setEmploymentType(isTrainee ? "Training" : emp.employmentType);
    const tMonths: 1 | 2 = emp.trainingMonths === 2 || emp.trainingExtended ? 2 : 1;
    const tStart = emp.trainingStartDate || emp.dateHired || getBusinessDate();
    setTrainingMonths(tMonths);
    setTrainingStartDate(tStart);
    setTrainingEndDate(emp.trainingEndDate || computeTrainingEndDate(tStart, tMonths));
    setTrainingExtensionReason(emp.trainingExtensionReason || "");
    setTraineePayoutOption(emp.traineePayoutOption || "half");
    setTraineeAdvancedAmount(emp.traineeAdvancedAmount || 0);
    setTraineeAdvanceNote(emp.traineeAdvanceNote || "");
    setDateHired(emp.dateHired);
    setBirthday(emp.birthday);
    setSalary(isTrainee ? 0 : emp.salary);
    setAllowance(isTrainee ? (emp.allowance || 5000) : emp.allowance);
    setOtRate(isTrainee ? 0 : emp.otRate);
    setProfilePicture(emp.profilePicture || "");
    setStatus(emp.status);
    setIsAdmin(emp.isAdmin || false);
    setPin(emp.pin || "1234");
    setSalaryHistory(emp.salaryHistory ? [...emp.salaryHistory] : []);
    setShowAddRateForm(false);
    setNewRateSalary(emp.salary || 0);
    setNewRateAllowance(emp.allowance || 0);
    setNewRateEffectiveDate(getBusinessDate());
    setNewRateCutoffName("");
    setNewRateReason("Designated Cutoff Salary Adjustment");

    // Initialize individual work schedule
    const resolvedGroup = getEmployeeShiftGroup(emp, settings);
    setShiftGroup(resolvedGroup);
    const resolvedDivisor = emp.workingDaysPerMonth && emp.workingDaysPerMonth > 0
      ? emp.workingDaysPerMonth
      : resolvedGroup === "morning"
      ? (settings?.morningDefaultDivisor || 20)
      : (emp.dailyRate && emp.salary ? Math.max(15, Math.min(31, Math.round(emp.salary / emp.dailyRate))) : 20);
    setWorkingDaysPerMonth(resolvedDivisor);
    setRespectExplicitHours(emp.respectExplicitHours ?? true);

    const safeMorning = getSafeMorningShiftDefaults(settings);
    const hasWeekly = !!emp.weeklySchedule && Object.keys(emp.weeklySchedule).length > 0;
    const rawStart = emp.workHourStart || (resolvedGroup === "morning" ? safeMorning.start : (settings?.workHourStart || "21:00"));
    const rawEnd = emp.workHourEnd || (resolvedGroup === "morning" ? safeMorning.end : (settings?.workHourEnd || "06:00"));
    const resolvedStart = resolvedGroup === "morning" && isOvernightShift(rawStart, rawEnd) ? safeMorning.start : rawStart;
    const resolvedEnd = resolvedGroup === "morning" && isOvernightShift(rawStart, rawEnd) ? safeMorning.end : rawEnd;
    const isCustom = emp.scheduleType === "custom" || (!!emp.workHourStart && !!emp.workHourEnd && (resolvedStart !== (settings?.workHourStart || "21:00") || resolvedEnd !== (settings?.workHourEnd || "06:00")));

    if (hasWeekly) {
      setScheduleType("weekly");
      const mergedWeekly = {
        ...createDefaultWeeklySchedule(resolvedStart, resolvedEnd, emp.requiredHours || 8),
        ...emp.weeklySchedule
      };
      setWeeklySchedule(
        resolvedGroup === "morning"
          ? cleanMorningWeeklySchedule(mergedWeekly, resolvedStart, resolvedEnd, emp.requiredHours || 8, 60, settings)
          : mergedWeekly
      );
    } else if (isCustom) {
      setScheduleType("custom");
      setWeeklySchedule(
        resolvedGroup === "morning"
          ? createMorningWeeklySchedule(resolvedStart, resolvedEnd, "Morning Shift (Mon–Fri)", emp.requiredHours || 8, 60)
          : createDefaultWeeklySchedule(resolvedStart, resolvedEnd, emp.requiredHours || 8)
      );
    } else {
      setScheduleType(emp.scheduleType || "weekly");
      setWeeklySchedule(
        resolvedGroup === "morning"
          ? createMorningWeeklySchedule(safeMorning.start, safeMorning.end, "Morning Shift (Mon–Fri)", 8, 60)
          : createDefaultWeeklySchedule(settings?.workHourStart || "21:00", settings?.workHourEnd || "06:00", 8)
      );
    }

    setWorkHourStart(resolvedStart);
    setWorkHourEnd(resolvedEnd);
    setRequiredHours(emp.requiredHours || 8);
    setScheduleNotes(emp.scheduleNotes || "");

    setIsOpen(true);
  };

  const openShiftChangeModal = (emp: Employee) => {
    setShiftChangeModalEmployee(emp);
    const todayDate = getBusinessDate();
    setOverrideDate(todayDate);
    const currentSched = getEmployeeSchedule(emp, settings, todayDate);
    setOverrideStart(currentSched.workHourStart);
    setOverrideEnd(currentSched.workHourEnd);
    setOverrideBreakDuration(currentSched.breakDurationMinutes || 60);
    setOverrideRequiredHours(currentSched.requiredHours || 8);
    setOverrideIsRestDay(currentSched.isRestDay || false);
    setOverrideReason(emp.scheduleOverride?.date === todayDate ? (emp.scheduleOverride.reason || emp.scheduleOverride.notes || "") : "");
  };

  const handleOverrideDateChange = (newDate: string) => {
    setOverrideDate(newDate);
    if (shiftChangeModalEmployee) {
      const currentSched = getEmployeeSchedule(shiftChangeModalEmployee, settings, newDate);
      setOverrideStart(currentSched.workHourStart);
      setOverrideEnd(currentSched.workHourEnd);
      setOverrideBreakDuration(currentSched.breakDurationMinutes || 60);
      setOverrideRequiredHours(currentSched.requiredHours || 8);
      setOverrideIsRestDay(currentSched.isRestDay || false);
      setOverrideReason(shiftChangeModalEmployee.scheduleOverride?.date === newDate ? (shiftChangeModalEmployee.scheduleOverride.reason || shiftChangeModalEmployee.scheduleOverride.notes || "") : "");
    }
  };

  const applyPresetToWeekly = (
    type: "morning6to3" | "morning9to6" | "morning8to5" | "dstNight" | "standardNight" | "example" | "copyMonday"
  ) => {
    if (type === "morning6to3") {
      setShiftGroup("morning");
      setScheduleType("weekly");
      setRespectExplicitHours(true);
      setWeeklySchedule(createMorningWeeklySchedule("06:00", "15:00", "Morning Shift (6AM–3PM · Mon–Fri)", 8, 60));
      setWorkHourStart("06:00");
      setWorkHourEnd("15:00");
      setScheduleNotes("Morning Shift (6AM–3PM · Mon–Fri)");
      if (workingDaysPerMonth === 26) {
        setWorkingDaysPerMonth(20);
        if (salary > 0) setOtRate(parseFloat(((salary / 20) / 8).toFixed(2)));
      }
      triggerToast("Applied Morning Shift: Mon–Fri 6:00 AM – 3:00 PM (Night shift removed)");
    } else if (type === "morning9to6") {
      setShiftGroup("morning");
      setScheduleType("weekly");
      setRespectExplicitHours(true);
      setWeeklySchedule(createMorningWeeklySchedule("09:00", "18:00", "Morning Shift (9AM–6PM · Mon–Fri)", 8, 60));
      setWorkHourStart("09:00");
      setWorkHourEnd("18:00");
      setScheduleNotes("Morning Shift (9AM–6PM · Mon–Fri)");
      if (workingDaysPerMonth === 26) {
        setWorkingDaysPerMonth(20);
        if (salary > 0) setOtRate(parseFloat(((salary / 20) / 8).toFixed(2)));
      }
      triggerToast("Applied Morning Shift: Mon–Fri 9:00 AM – 6:00 PM (Night shift removed)");
    } else if (type === "morning8to5") {
      setShiftGroup("morning");
      setScheduleType("weekly");
      setRespectExplicitHours(true);
      setWeeklySchedule(createMorningWeeklySchedule("08:00", "17:00", "Morning Shift (8AM–5PM · Mon–Fri)", 8, 60));
      setWorkHourStart("08:00");
      setWorkHourEnd("17:00");
      setScheduleNotes("Morning Shift (8AM–5PM · Mon–Fri)");
      if (workingDaysPerMonth === 26) {
        setWorkingDaysPerMonth(20);
        if (salary > 0) setOtRate(parseFloat(((salary / 20) / 8).toFixed(2)));
      }
      triggerToast("Applied Morning Shift: Mon–Fri 8:00 AM – 5:00 PM (Night shift removed)");
    } else if (type === "dstNight") {
      setShiftGroup("evening");
      setScheduleType("weekly");
      setRespectExplicitHours(true);
      setWeeklySchedule(createEveningWeeklySchedule("22:00", "07:00", "Evening DST Shift (10PM–7AM · Mon–Sat)", 8, 60));
      setWorkHourStart("22:00");
      setWorkHourEnd("07:00");
      setScheduleNotes("Evening DST Shift (10PM–7AM · Mon–Sat)");
      triggerToast("Applied Evening DST Shift: Mon–Sat 10:00 PM – 7:00 AM (Break 3AM), Sun Off");
    } else if (type === "standardNight") {
      setShiftGroup("evening");
      setScheduleType("weekly");
      setRespectExplicitHours(true);
      setWeeklySchedule(createEveningWeeklySchedule("21:00", "06:00", "Evening Shift (9PM–6AM · Mon–Sat)", 8, 60));
      setWorkHourStart("21:00");
      setWorkHourEnd("06:00");
      setScheduleNotes("Evening Shift (9PM–6AM · Mon–Sat)");
      triggerToast("Applied Evening Shift: Mon–Sat 9:00 PM – 6:00 AM (Break 2AM), Sun Off");
    } else if (type === "example") {
      setShiftGroup("evening");
      setScheduleType("weekly");
      setRespectExplicitHours(true);
      setWeeklySchedule({
        monday: { day: "monday", workHourStart: "23:00", workHourEnd: "08:00", breakDurationMinutes: 60, requiredHours: 8, isRestDay: false, notes: "Night Shift (11PM–8AM)" },
        tuesday: { day: "tuesday", workHourStart: "23:00", workHourEnd: "08:00", breakDurationMinutes: 60, requiredHours: 8, isRestDay: false, notes: "Night Shift (11PM–8AM)" },
        wednesday: { day: "wednesday", workHourStart: "21:00", workHourEnd: "06:00", breakDurationMinutes: 60, requiredHours: 8, isRestDay: false, notes: "Night Shift (9PM–6AM)" },
        thursday: { day: "thursday", workHourStart: "21:00", workHourEnd: "06:00", breakDurationMinutes: 60, requiredHours: 8, isRestDay: false, notes: "Night Shift (9PM–6AM)" },
        friday: { day: "friday", workHourStart: "21:00", workHourEnd: "06:00", breakDurationMinutes: 60, requiredHours: 8, isRestDay: false, notes: "Night Shift (9PM–6AM)" },
        saturday: { day: "saturday", workHourStart: "21:00", workHourEnd: "06:00", breakDurationMinutes: 60, requiredHours: 8, isRestDay: false, notes: "Night Shift (9PM–6AM)" },
        sunday: { day: "sunday", workHourStart: "21:00", workHourEnd: "06:00", breakDurationMinutes: 60, requiredHours: 8, isRestDay: true, notes: "Rest Day" },
      });
      triggerToast("Applied Mixed Evening Schedule: Mon-Tue 11PM–8AM, Wed-Sat 9PM–6AM, Sun Off");
    } else if (type === "copyMonday") {
      const mon = weeklySchedule.monday;
      setWeeklySchedule(prev => ({
        ...prev,
        tuesday: { ...prev.tuesday, workHourStart: mon.workHourStart, workHourEnd: mon.workHourEnd, breakDurationMinutes: mon.breakDurationMinutes, requiredHours: mon.requiredHours, isRestDay: mon.isRestDay, notes: mon.notes },
        wednesday: { ...prev.wednesday, workHourStart: mon.workHourStart, workHourEnd: mon.workHourEnd, breakDurationMinutes: mon.breakDurationMinutes, requiredHours: mon.requiredHours, isRestDay: mon.isRestDay, notes: mon.notes },
        thursday: { ...prev.thursday, workHourStart: mon.workHourStart, workHourEnd: mon.workHourEnd, breakDurationMinutes: mon.breakDurationMinutes, requiredHours: mon.requiredHours, isRestDay: mon.isRestDay, notes: mon.notes },
        friday: { ...prev.friday, workHourStart: mon.workHourStart, workHourEnd: mon.workHourEnd, breakDurationMinutes: mon.breakDurationMinutes, requiredHours: mon.requiredHours, isRestDay: mon.isRestDay, notes: mon.notes },
        saturday: { ...prev.saturday, workHourStart: mon.workHourStart, workHourEnd: mon.workHourEnd, breakDurationMinutes: mon.breakDurationMinutes, requiredHours: mon.requiredHours, isRestDay: shiftGroup === "morning" ? true : mon.isRestDay, notes: shiftGroup === "morning" ? "Rest Day" : mon.notes },
      }));
      triggerToast(shiftGroup === "morning" ? "Copied Monday schedule to Tue–Fri (Sat–Sun Off)!" : "Copied Monday schedule to Tuesday through Saturday!");
    }
  };

  const updateDaySchedule = (day: DayOfWeek, field: keyof DaySchedule, value: any) => {
    setWeeklySchedule(prev => ({
      ...prev,
      [day]: {
        ...prev[day],
        [field]: value
      }
    }));
  };

  const handleApplyShiftOverride = async () => {
    if (!shiftChangeModalEmployee || !shiftChangeModalEmployee.id) return;
    setSavingOverride(true);
    try {
      const emp = shiftChangeModalEmployee;
      const targetDate = overrideDate || getBusinessDate();
      const overrideData: ScheduleOverride = {
        date: targetDate,
        workHourStart: overrideStart,
        workHourEnd: overrideEnd,
        breakDurationMinutes: overrideBreakDuration || 60,
        requiredHours: overrideRequiredHours || 8,
        isRestDay: overrideIsRestDay,
        reason: overrideReason.trim(),
        notes: overrideReason.trim() || `Shift Override: ${formatTo12Hour(overrideStart)} – ${formatTo12Hour(overrideEnd)}`,
        updatedAt: Date.now(),
        updatedBy: "Admin"
      };

      // 1. Update employee doc in Firestore
      const empDocRef = doc(db, "employees", emp.id);
      await updateDoc(empDocRef, {
        scheduleOverride: overrideData
      });

      // 2. Real-time update live attendance if record exists for this date
      try {
        const attendanceRef = collection(db, "attendance");
        const q = query(
          attendanceRef,
          where("date", "==", targetDate)
        );
        const snap = await getDocs(q);
        for (const docSnap of snap.docs) {
          const att = docSnap.data() as Attendance;
          if (
            att.employeeId === emp.id ||
            att.employeeNumber === emp.employeeNumber
          ) {
            // NEVER destroy original punch timeIn / timeOut!
            const dstOffset = settings?.dstOffset || 0;
            const gracePeriod = settings?.gracePeriodMinutes || 0;
            
            let math = { hoursWorked: att.hoursWorked || 0, lateMinutes: att.lateMinutes || 0, otHours: att.otHours || 0 };
            if (att.timeIn) {
              math = calculateAttendanceHours(
                att.timeIn,
                att.breakStart,
                att.breakEnd,
                att.timeOut,
                overrideStart,
                overrideEnd,
                dstOffset,
                att.accumulatedBreakSeconds || 0,
                att.currentBreakStart || null,
                att.earlyInApproved || false,
                gracePeriod,
                att.isLateExcused || false,
                att.approvedEarlyTime,
                overrideRequiredHours
              );
            }

            const updates: any = {
              shiftStart: overrideStart,
              shiftEnd: overrideEnd,
              requiredHours: overrideRequiredHours,
              lateMinutes: math.lateMinutes,
              hoursWorked: math.hoursWorked,
              otHours: math.otHours,
              isNightShiftAssignment: !overrideIsRestDay && isQualifyingNightShift(overrideStart, overrideEnd)
            };
            if (att.status === "Late" || att.status === "Present") {
              updates.status = math.lateMinutes > 0 ? "Late" : "Present";
            }

            await updateDoc(doc(db, "attendance", docSnap.id), updates);
          }
        }
      } catch (attErr) {
        console.error("Error updating live attendance record on override:", attErr);
      }

      // 3. Add audit log
      try {
        await addDoc(collection(db, "audit_logs"), {
          user: "Admin",
          action: "Applied Real-Time Shift Override",
          details: `Changed shift for ${emp.fullName} on ${targetDate} to ${overrideIsRestDay ? "Rest Day" : `${formatTo12Hour(overrideStart)} – ${formatTo12Hour(overrideEnd)}`}. Reason: ${overrideReason || "N/A"}`,
          timestamp: new Date().toISOString()
        });
      } catch (logErr) {
        console.warn("Audit log notice:", logErr);
      }

      triggerToast(`Real-time shift change applied for ${emp.fullName}!`);
      setShiftChangeModalEmployee(null);
      onRefresh();
    } catch (err) {
      console.error("Error saving shift override:", err);
      triggerToast("Failed to apply shift override.");
    } finally {
      setSavingOverride(false);
    }
  };

  const handleClearShiftOverride = async () => {
    if (!shiftChangeModalEmployee || !shiftChangeModalEmployee.id) return;
    setSavingOverride(true);
    try {
      const emp = shiftChangeModalEmployee;
      const targetDate = overrideDate || getBusinessDate();

      // 1. Remove scheduleOverride from employee doc
      const empDocRef = doc(db, "employees", emp.id);
      await updateDoc(empDocRef, {
        scheduleOverride: null
      });

      // 2. Recompute today's attendance record using normal weekly schedule
      try {
        const normalSched = getEmployeeSchedule(
          { ...emp, scheduleOverride: null },
          settings,
          targetDate
        );
        const attendanceRef = collection(db, "attendance");
        const q = query(
          attendanceRef,
          where("date", "==", targetDate)
        );
        const snap = await getDocs(q);
        for (const docSnap of snap.docs) {
          const att = docSnap.data() as Attendance;
          if (
            att.employeeId === emp.id ||
            att.employeeNumber === emp.employeeNumber
          ) {
            const dstOffset = settings?.dstOffset || 0;
            const gracePeriod = settings?.gracePeriodMinutes || 0;

            let math = { hoursWorked: att.hoursWorked || 0, lateMinutes: att.lateMinutes || 0, otHours: att.otHours || 0 };
            if (att.timeIn) {
              math = calculateAttendanceHours(
                att.timeIn,
                att.breakStart,
                att.breakEnd,
                att.timeOut,
                normalSched.workHourStart,
                normalSched.workHourEnd,
                dstOffset,
                att.accumulatedBreakSeconds || 0,
                att.currentBreakStart || null,
                att.earlyInApproved || false,
                gracePeriod,
                att.isLateExcused || false,
                att.approvedEarlyTime,
                normalSched.requiredHours
              );
            }

            const updates: any = {
              shiftStart: normalSched.workHourStart,
              shiftEnd: normalSched.workHourEnd,
              requiredHours: normalSched.requiredHours,
              lateMinutes: math.lateMinutes,
              hoursWorked: math.hoursWorked,
              otHours: math.otHours,
              isNightShiftAssignment: !normalSched.isRestDay && isQualifyingNightShift(normalSched.workHourStart, normalSched.workHourEnd)
            };
            if (att.status === "Late" || att.status === "Present") {
              updates.status = math.lateMinutes > 0 ? "Late" : "Present";
            }
            await updateDoc(doc(db, "attendance", docSnap.id), updates);
          }
        }
      } catch (attErr) {
        console.error("Error recomputing normal attendance after clearing override:", attErr);
      }

      // 3. Audit log
      try {
        await addDoc(collection(db, "audit_logs"), {
          user: "Admin",
          action: "Reverted Shift Override",
          details: `Reverted shift for ${emp.fullName} on ${targetDate} to normal schedule.`,
          timestamp: new Date().toISOString()
        });
      } catch (logErr) {
        console.warn("Audit log notice:", logErr);
      }

      triggerToast(`Shift override cleared. Normal weekly schedule restored for ${emp.fullName}.`);
      setShiftChangeModalEmployee(null);
      onRefresh();
    } catch (err) {
      console.error("Error clearing shift override:", err);
      triggerToast("Failed to clear shift override.");
    } finally {
      setSavingOverride(false);
    }
  };

  const compressAndResizeImage = (
    base64Str: string,
    maxWidth = 180,
    maxHeight = 180,
    quality = 0.75
  ): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const resultBase64 = canvas.toDataURL("image/jpeg", quality);
          resolve(resultBase64);
        } else {
          resolve(base64Str);
        }
      };
      img.onerror = () => {
        resolve(base64Str);
      };
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        triggerToast("Image file is too large. Image must be under 10MB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = async () => {
        if (typeof reader.result === "string") {
          try {
            const compressed = await compressAndResizeImage(reader.result, 180, 180, 0.75);
            setProfilePicture(compressed);
            triggerToast("Employee photo loaded and compressed successfully!");
          } catch (err) {
            console.error("Compression failed, using fallback raw image:", err);
            setProfilePicture(reader.result);
            triggerToast("Employee photo loaded successfully!");
          }
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDirectPhotoUpload = async (empId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      triggerToast("Image file is too large. Image must be under 10MB.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      if (typeof reader.result === "string") {
        try {
          const compressed = await compressAndResizeImage(reader.result, 180, 180, 0.75);
          await updateDoc(doc(db, "employees", empId), {
            profilePicture: compressed
          });
          onRefresh();
          triggerToast("Employee profile picture updated and compressed successfully!");
        } catch (err) {
          console.error("Error updating profile photo:", err);
          triggerToast("Could not update profile photo.");
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmpNum = employeeNumber.trim().toUpperCase();
    if (!trimmedEmpNum) {
      triggerToast("Employee number is required.");
      return;
    }
    if (!lastName.trim() || !firstName.trim()) {
       triggerToast("Last Name and First Name are required.");
       return;
    }

    const finalFullName = `${lastName.trim()}, ${firstName.trim()}${middleName.trim() ? " " + middleName.trim() : ""}`;
    const isTrainingMode = employmentType === "Training";
    const defaultPosition = isTrainingMode ? "Trainee Graphic Designer" : "Graphic Designer";
    const defaultDepartment = "Graphic Design";

    // Check for employeeNumber uniqueness (excluding the current editing employee)
    const duplicate = employees.find(
      (emp) =>
        emp?.employeeNumber &&
        String(emp.employeeNumber).toUpperCase() === trimmedEmpNum &&
        emp.id !== editEmployee?.id
    );
    if (duplicate) {
      triggerToast(`Employee number "${trimmedEmpNum}" is already assigned to ${duplicate.fullName}.`);
      return;
    }

    const trimmedPin = pin.trim();
    if (trimmedPin && !/^\d{4}$/.test(trimmedPin)) {
      triggerToast("Employee Portal PIN must be exactly 4 digits.");
      return;
    }

    const effectiveTrainingStart = trainingStartDate || dateHired || getBusinessDate();
    const effectiveTrainingMonths: 1 | 2 = trainingMonths === 2 ? 2 : 1;
    const effectiveTrainingEnd =
      trainingEndDate && /^\d{4}-\d{2}-\d{2}$/.test(trainingEndDate)
        ? trainingEndDate
        : computeTrainingEndDate(effectiveTrainingStart, effectiveTrainingMonths, "workdays");
    const traineeFixedAllowance = (parseFloat(allowance.toString()) || 0) > 0 ? parseFloat(allowance.toString()) : 5000;

    const safeMorning = getSafeMorningShiftDefaults(settings);
    const resolvedFinalGroup: ShiftGroup =
      scheduleType === "custom" && isMorningShift(workHourStart, workHourEnd)
        ? "morning"
        : shiftGroup;

    let finalWeeklySchedule = scheduleType === "weekly" ? weeklySchedule : (editEmployee?.weeklySchedule || weeklySchedule);
    let finalWorkHourStart =
      scheduleType === "weekly"
        ? (weeklySchedule.monday?.workHourStart || workHourStart || "22:00")
        : scheduleType === "custom"
        ? (workHourStart || "22:00")
        : (resolvedFinalGroup === "morning" ? safeMorning.start : (settings?.workHourStart || "22:00"));
    let finalWorkHourEnd =
      scheduleType === "weekly"
        ? (weeklySchedule.monday?.workHourEnd || workHourEnd || "07:00")
        : scheduleType === "custom"
        ? (workHourEnd || "07:00")
        : (resolvedFinalGroup === "morning" ? safeMorning.end : (settings?.workHourEnd || "07:00"));
    const finalRequiredHours =
      scheduleType === "weekly"
        ? (weeklySchedule.monday?.requiredHours || 8)
        : (parseFloat(requiredHours.toString()) || 8);

    // Strip any leftover night shift entries if the employee belongs to Morning Shift
    if (resolvedFinalGroup === "morning") {
      if (isOvernightShift(finalWorkHourStart, finalWorkHourEnd) || !isMorningShift(finalWorkHourStart, finalWorkHourEnd)) {
        finalWorkHourStart = safeMorning.start;
        finalWorkHourEnd = safeMorning.end;
      }
      finalWeeklySchedule = cleanMorningWeeklySchedule(
        finalWeeklySchedule,
        finalWorkHourStart,
        finalWorkHourEnd,
        finalRequiredHours,
        60,
        settings
      );
    }

    const todayBizStr = getBusinessDate();
    const shouldClearNightOverride =
      resolvedFinalGroup === "morning" &&
      editEmployee?.scheduleOverride &&
      isOvernightShift(editEmployee.scheduleOverride.workHourStart, editEmployee.scheduleOverride.workHourEnd) &&
      (editEmployee.shiftGroup !== "morning" || !editEmployee.scheduleOverride.date || editEmployee.scheduleOverride.date < todayBizStr);

    setSaving(true);
    const payload: any = {
      employeeNumber: trimmedEmpNum,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      middleName: middleName.trim(),
      fullName: finalFullName,
      email: email.trim(),
      phone: phone.trim(),
      department: defaultDepartment,
      position: defaultPosition,
      employmentType,
      isTraining: isTrainingMode,
      trainingMonths: isTrainingMode ? effectiveTrainingMonths : null,
      trainingStartDate: isTrainingMode ? effectiveTrainingStart : (editEmployee?.trainingStartDate || null),
      trainingEndDate: isTrainingMode ? effectiveTrainingEnd : (editEmployee?.trainingEndDate || null),
      trainingExtended: isTrainingMode ? effectiveTrainingMonths === 2 : (editEmployee?.trainingExtended || false),
      trainingExtensionReason: isTrainingMode && effectiveTrainingMonths === 2 ? trainingExtensionReason.trim() : (editEmployee?.trainingExtensionReason || ""),
      traineePayoutOption: isTrainingMode ? traineePayoutOption : (editEmployee?.traineePayoutOption || null),
      traineeAdvancedAmount: isTrainingMode && traineePayoutOption === "advanced" ? (parseFloat(String(traineeAdvancedAmount)) || 0) : 0,
      traineeAdvanceNote: isTrainingMode && traineePayoutOption === "advanced" ? traineeAdvanceNote.trim() : "",
      dateHired,
      birthday,
      salary: isTrainingMode ? 0 : (parseFloat(salary.toString()) || 0),
      dailyRate: isTrainingMode ? 0 : calculatedDailyRate,
      allowance: isTrainingMode ? traineeFixedAllowance : (parseFloat(allowance.toString()) || 0),
      otRate: isTrainingMode ? 0 : (parseFloat(otRate.toString()) || 0),
      salaryHistory: salaryHistory || [],
      profilePicture: (profilePicture || "").trim() || `https://ui-avatars.com/api/?name=${encodeURIComponent(finalFullName)}&background=3B82F6&color=fff`,
      status,
      isAdmin: isSuperAdmin ? isAdmin : (editEmployee?.isAdmin || false),
      pin: isSuperAdmin ? (trimmedPin || "1234") : (editEmployee?.pin || "1234"),
      // Individual Work Schedule & Shift Group
      shiftGroup: resolvedFinalGroup,
      workingDaysPerMonth: effectiveDivisor,
      respectExplicitHours,
      scheduleType,
      weeklySchedule: finalWeeklySchedule,
      workHourStart: finalWorkHourStart,
      workHourEnd: finalWorkHourEnd,
      requiredHours: finalRequiredHours,
      scheduleNotes: scheduleNotes.trim() || (resolvedFinalGroup === "morning" ? "Morning Shift (Mon–Fri)" : "Evening Shift (Mon–Sat)"),
      ...(shouldClearNightOverride ? { scheduleOverride: null } : {}),
      updatedAt: Date.now()
    };

    try {
      if (editEmployee?.id) {
        // Update
        const docRef = doc(db, "employees", editEmployee.id);
        await updateDoc(docRef, payload);

        // Update references cascade if the employeeNumber was changed
        if (editEmployee.employeeNumber && String(editEmployee.employeeNumber).trim().toUpperCase() !== trimmedEmpNum) {
          // Update attendance logs
          try {
            const attendanceRef = collection(db, "attendance");
            const qAttend = query(attendanceRef, where("employeeId", "==", editEmployee.id));
            const attendSnap = await getDocs(qAttend);
            for (const docSnap of attendSnap.docs) {
              await updateDoc(doc(db, "attendance", docSnap.id), {
                employeeNumber: trimmedEmpNum
              });
            }
          } catch (err) {
            console.error("Failed to update cascade attendance numbers:", err);
          }

          // Update leave requests
          try {
            const requestsRef = collection(db, "leave_requests");
            const qReq = query(requestsRef, where("employeeId", "==", editEmployee.id));
            const reqSnap = await getDocs(qReq);
            for (const docSnap of reqSnap.docs) {
              await updateDoc(doc(db, "leave_requests", docSnap.id), {
                employeeNumber: trimmedEmpNum
              });
            }
          } catch (err) {
            console.error("Failed to update cascade leave request numbers:", err);
          }

          // Update payrolls
          try {
            const payrollRef = collection(db, "payroll");
            const qPay = query(payrollRef, where("employeeId", "==", editEmployee.id));
            const paySnap = await getDocs(qPay);
            for (const docSnap of paySnap.docs) {
              await updateDoc(doc(db, "payroll", docSnap.id), {
                employeeNumber: trimmedEmpNum
              });
            }
          } catch (err) {
            console.error("Failed to update cascade payroll numbers:", err);
          }
        }
      } else {
        // Create
        await addDoc(collection(db, "employees"), payload);
      }
      setIsOpen(false);
      onRefresh();
      triggerToast(editEmployee?.id ? "Employee updated successfully!" : "Employee registered successfully!");
    } catch (err) {
      console.error(err);
      triggerToast("Error saving employee.");
    } finally {
      setSaving(false);
    }
  };

  // Permanent Deletion handlers
  const handleDeleteEmployee = async (emp: Employee) => {
    if (!emp.id) return;
    if (emp.employeeNumber === "002" || emp.id === "Y5fCWLfZk5lfg2Ocp1f9" || (emp.fullName && emp.fullName.toLowerCase().includes("pangan"))) {
      triggerToast("Protected Profile: Super Admin (Employee 002: Joemarie G. Pangan) cannot be deleted.");
      return;
    }
    triggerConfirm(
      "Confirm Employee Deletion",
      `Are you sure you want to permanently delete employee "${emp.fullName}"? This will remove their profile record from the system completely.`,
      async () => {
        try {
          await deleteDoc(doc(db, "employees", emp.id));
          triggerToast(`Employee "${emp.fullName}" deleted successfully.`);
          onRefresh();
        } catch (err) {
          console.error(err);
          handleFirestoreError(err, OperationType.DELETE, `employees/${emp.id}`);
        }
      }
    );
  };

  const handlePurgeAllEmployees = async () => {
    if (employees.length === 0) {
      triggerToast("No active employee profiles found to delete.");
      return;
    }

    triggerPromptConfirm(
      "🚨 COMPLETE SYSTEM ROSTER PURGE",
      "You are initiating a complete system purge of ALL employee profiles! This action is non-reversible and will permanently erase all employee records from the database. Type DELETE ALL to confirm.",
      "DELETE ALL",
      async () => {
        try {
          setSaving(true);
          for (const emp of employees) {
            if (emp.id) {
              if (emp.employeeNumber === "002" || emp.id === "Y5fCWLfZk5lfg2Ocp1f9" || (emp.fullName && emp.fullName.toLowerCase().includes("pangan"))) {
                continue; // Protected Super Admin
              }
              try {
                await deleteDoc(doc(db, "employees", emp.id));
              } catch (err) {
                handleFirestoreError(err, OperationType.DELETE, `employees/${emp.id}`);
              }
            }
          }
          triggerToast("Success! Employee records have been purged (Protected Super Admin retained).");
          onRefresh();
        } catch (err) {
          console.error(err);
          triggerToast("Failed to complete full directory purge.");
        } finally {
          setSaving(false);
        }
      }
    );
  };

  // Archive Quick toggle Status
  const toggleArchiveStatus = async (emp: Employee) => {
    if (!emp.id) return;
    const nextStatus = emp.status === "Active" ? "Inactive" : "Active";
    triggerConfirm(
      "Update Employee Status",
      `Are you sure you want to set status of ${emp.fullName} to [${nextStatus}]?`,
      async () => {
        try {
          const docRef = doc(db, "employees", emp.id!);
          await updateDoc(docRef, { status: nextStatus });
          onRefresh();
          triggerToast(`${emp.fullName} is now ${nextStatus}.`);
        } catch (err) {
          console.error(err);
          triggerToast("Failed to update employee status.");
        }
      }
    );
  };

  // Extend Trainee to 2 Months (8 Weeks / 56 Days total)
  const handleConfirmExtendTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendModalEmployee?.id) return;
    try {
      setSavingTrainingAction(true);
      const startStr = extendModalEmployee.trainingStartDate || extendModalEmployee.dateHired || getBusinessDate();
      const newEndDate = computeTrainingEndDate(startStr, 2);
      await updateDoc(doc(db, "employees", extendModalEmployee.id), {
        employmentType: "Training",
        isTraining: true,
        trainingMonths: 2,
        trainingStartDate: startStr,
        trainingEndDate: newEndDate,
        trainingExtended: true,
        trainingExtensionReason: extendReasonInput.trim() || "Extended to 2 months (8 weeks) for additional training",
        salary: 0,
        dailyRate: 0,
        otRate: 0,
        allowance: extendModalEmployee.allowance && extendModalEmployee.allowance > 0 ? extendModalEmployee.allowance : 5000,
        updatedAt: Date.now()
      });
      await addDoc(collection(db, "audit_logs"), {
        user: "Admin",
        action: "Training Extended to 2 Months (8 Weeks)",
        details: `Extended ${extendModalEmployee.fullName} (#${extendModalEmployee.employeeNumber}) training from 4 weeks to 8 weeks (ends ${newEndDate}). Reason: ${extendReasonInput.trim() || "Needs more training"}`,
        timestamp: new Date().toISOString()
      });
      triggerToast(`${extendModalEmployee.fullName} extended to 2 Months (8 Weeks · Ends ${newEndDate}).`);
      setExtendModalEmployee(null);
      onRefresh();
    } catch (err) {
      console.error(err);
      triggerToast("Failed to extend training duration.");
    } finally {
      setSavingTrainingAction(false);
    }
  };

  // Open Graduate Trainee Modal
  const openGraduateModal = (emp: Employee) => {
    setGraduateModalEmployee(emp);
    setGradEmploymentType("Full-time");
    setGradEffectiveDate(getBusinessDate());
    setGradSalary(18000);
    setGradAllowance(1500);
    setGradOtRate(112.5);
    setGradNotes(`Completed ${emp.trainingMonths === 2 ? "2-month (8-week)" : "1-month (4-week)"} training and promoted to New Employee`);
  };

  // Graduate Trainee to Regular Employee (preserves training cutoff rates in salaryHistory)
  const handleConfirmGraduateTrainee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!graduateModalEmployee?.id) return;
    if (!gradSalary || gradSalary <= 0) {
      triggerToast("Please enter a valid Monthly Basic Salary for the new employee.");
      return;
    }
    try {
      setSavingTrainingAction(true);
      const tStart = graduateModalEmployee.trainingStartDate || graduateModalEmployee.dateHired || getBusinessDate();
      const traineeAllowance = graduateModalEmployee.allowance && graduateModalEmployee.allowance > 0 ? graduateModalEmployee.allowance : 5000;
      const existingHistory: SalaryRateRecord[] = Array.isArray(graduateModalEmployee.salaryHistory) ? [...graduateModalEmployee.salaryHistory] : [];

      const hasTrainingBaseline = existingHistory.some(
        (r) => r.salary === 0 && (r.reason?.toLowerCase().includes("training") ?? false)
      );
      if (!hasTrainingBaseline) {
        existingHistory.push({
          id: `rate-training-${Date.now() - 1}`,
          effectiveDate: tStart < gradEffectiveDate ? tStart : "2025-01-01",
          salary: 0,
          dailyRate: 0,
          allowance: traineeAllowance,
          otRate: 0,
          reason: `Training Period (${graduateModalEmployee.trainingMonths === 2 ? "2 Months / 8 Wks" : "1 Month / 4 Wks"} · Fixed ₱${traineeAllowance.toLocaleString()}/mo Allowance · No OT)`,
          createdAt: new Date().toISOString()
        });
      }

      const newDaily = parseFloat((gradSalary / 20).toFixed(2));
      const newOt = gradOtRate > 0 ? gradOtRate : parseFloat(((gradSalary / 20) / 8).toFixed(2));
      existingHistory.push({
        id: `rate-graduated-${Date.now()}`,
        effectiveDate: gradEffectiveDate,
        salary: gradSalary,
        dailyRate: newDaily,
        allowance: gradAllowance,
        otRate: newOt,
        previousSalary: 0,
        increaseAmount: gradSalary,
        increasePercentage: 100,
        reason: gradNotes.trim() || "Graduated from Training to Regular Employee",
        createdAt: new Date().toISOString()
      });

      const sortedHistory = existingHistory.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

      await updateDoc(doc(db, "employees", graduateModalEmployee.id), {
        employmentType: gradEmploymentType,
        position: "Graphic Designer",
        isTraining: false,
        trainingGraduatedDate: gradEffectiveDate,
        salary: gradSalary,
        dailyRate: newDaily,
        allowance: gradAllowance,
        otRate: newOt,
        salaryHistory: sortedHistory,
        updatedAt: Date.now()
      });

      await addDoc(collection(db, "audit_logs"), {
        user: "Admin",
        action: "Trainee Promoted to New Employee",
        details: `${graduateModalEmployee.fullName} (#${graduateModalEmployee.employeeNumber}) graduated from Training to ${gradEmploymentType} effective ${gradEffectiveDate} (Salary: ₱${gradSalary.toLocaleString()}/mo, Allowance: ₱${gradAllowance.toLocaleString()}/mo).`,
        timestamp: new Date().toISOString()
      });

      triggerToast(`${graduateModalEmployee.fullName} is now a regular ${gradEmploymentType} employee!`);
      setGraduateModalEmployee(null);
      onRefresh();
    } catch (err) {
      console.error(err);
      triggerToast("Failed to graduate trainee.");
    } finally {
      setSavingTrainingAction(false);
    }
  };

  // Check if Joemarie Pangan (#002) is present in directory
  const isJoemarieMissing = !employees.some(
    (e) => e.id === "Y5fCWLfZk5lfg2Ocp1f9" || e.employeeNumber === "002"
  );

  const handleRestoreJoemarie = async () => {
    try {
      setSaving(true);
      await setDoc(doc(db, "employees", "Y5fCWLfZk5lfg2Ocp1f9"), {
        ...OFFICIAL_JOEMARIE_PANGAN,
        updatedAt: Date.now()
      }, { merge: true });
      triggerToast("PANGAN, JOEMARIE G (#002) restored successfully with full history!");
      onRefresh();
    } catch (err) {
      console.error(err);
      triggerToast("Failed to restore Joemarie Pangan.");
    } finally {
      setSaving(false);
    }
  };

  // Filter staff criteria
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch = 
      (emp.fullName || "").toLowerCase().includes(search.toLowerCase()) ||
      (emp.employeeNumber || "").toLowerCase().includes(search.toLowerCase()) ||
      (emp.position || "").toLowerCase().includes(search.toLowerCase());
    
    const matchesDept =
      filterDept === "All" ||
      (filterDept === "TrainingOnly" ? isEmployeeInTraining(emp) : emp.department === filterDept);
    const matchesStatus = filterStatus === "All" || emp.status === filterStatus;

    return matchesSearch && matchesDept && matchesStatus;
  });

  const activeTraineeCount = employees.filter((e) => isEmployeeInTraining(e) && e.status === "Active").length;
  const uniqueDepts = Array.from(new Set(employees.map(e => e.department)));

  const morningStaffWithNightLeak = employees.filter((e) =>
    hasLeftoverNightShiftSchedule(e, settings, getBusinessDate())
  );

  const [isCleaningMorningShifts, setIsCleaningMorningShifts] = useState(false);

  const handleCleanMorningStaffNightShifts = async () => {
    if (morningStaffWithNightLeak.length === 0) return;
    setIsCleaningMorningShifts(true);
    try {
      const safeMorning = getSafeMorningShiftDefaults(settings);
      const affectedIds = new Set<string>();
      const affectedNums = new Set<string>();

      for (const emp of morningStaffWithNightLeak) {
        if (!emp.id) continue;
        affectedIds.add(emp.id);
        if (emp.employeeNumber) affectedNums.add(emp.employeeNumber);

        const targetStart =
          emp.workHourStart && emp.workHourEnd && isMorningShift(emp.workHourStart, emp.workHourEnd)
            ? emp.workHourStart
            : safeMorning.start;
        const targetEnd =
          emp.workHourStart && emp.workHourEnd && isMorningShift(emp.workHourStart, emp.workHourEnd)
            ? emp.workHourEnd
            : safeMorning.end;

        const cleanedWeekly = cleanMorningWeeklySchedule(
          emp.weeklySchedule,
          targetStart,
          targetEnd,
          emp.requiredHours || 8,
          60,
          settings
        );

        const updates: any = {
          shiftGroup: "morning",
          workHourStart: targetStart,
          workHourEnd: targetEnd,
          weeklySchedule: cleanedWeekly,
          scheduleNotes: emp.scheduleNotes && !emp.scheduleNotes.toLowerCase().includes("evening")
            ? emp.scheduleNotes
            : `Morning Shift (${formatTo12Hour(targetStart)}–${formatTo12Hour(targetEnd)} · Mon–Fri)`,
          updatedAt: Date.now()
        };

        if (emp.scheduleOverride && isOvernightShift(emp.scheduleOverride.workHourStart, emp.scheduleOverride.workHourEnd)) {
          updates.scheduleOverride = null;
        }

        await updateDoc(doc(db, "employees", emp.id), updates);
      }

      // Also fix any attendance logs for these morning employees that falsely kept night shiftStart/shiftEnd on daytime punches
      try {
        const attSnap = await getDocs(collection(db, "attendance"));
        for (const d of attSnap.docs) {
          const log = d.data() as Attendance;
          if (!affectedIds.has(log.employeeId) && !affectedNums.has(log.employeeNumber)) continue;
          if (!log.shiftStart || !isOvernightShift(log.shiftStart, log.shiftEnd)) continue;
          if (log.isNightShiftAssignment) continue;
          const inM = parseScheduleTimeToMinutes(log.timeIn);
          const outM = parseScheduleTimeToMinutes(log.timeOut);
          const isDaytimePunch =
            inM !== null && inM >= 4 * 60 && inM < 16 * 60 && (outM === null || (outM >= inM && outM < 22 * 60));
          if (isDaytimePunch) {
            const empObj = morningStaffWithNightLeak.find(
              (e) => e.id === log.employeeId || e.employeeNumber === log.employeeNumber
            );
            const tStart =
              empObj?.workHourStart && isMorningShift(empObj.workHourStart, empObj.workHourEnd)
                ? empObj.workHourStart
                : safeMorning.start;
            const tEnd =
              empObj?.workHourEnd && isMorningShift(empObj.workHourStart, empObj.workHourEnd)
                ? empObj.workHourEnd
                : safeMorning.end;
            await updateDoc(doc(db, "attendance", d.id), {
              shiftStart: tStart,
              shiftEnd: tEnd,
              companyNightShiftHours: 0,
              statutoryNightDiffHours: 0,
              isNightShiftAssignment: false
            });
          }
        }
      } catch (attErr) {
        console.warn("Notice normalizing morning attendance logs:", attErr);
      }

      await addDoc(collection(db, "audit_logs"), {
        user: "Admin",
        action: "Cleaned Night Shift from Morning Employees",
        details: `Removed leftover night shift schedules from ${morningStaffWithNightLeak.length} Morning Shift employee(s).`,
        timestamp: new Date().toISOString()
      });

      triggerToast(`Removed leftover Night Shift from ${morningStaffWithNightLeak.length} Morning Shift employee(s)!`);
      onRefresh();
    } catch (err) {
      console.error("Failed cleaning morning shifts:", err);
      triggerToast("Failed to clean morning shift schedules.");
    } finally {
      setIsCleaningMorningShifts(false);
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-white tracking-tight">Staff Listing Directory</h2>
            {activeTraineeCount > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800/60 flex items-center gap-1">
                <GraduationCap className="w-3 h-3" /> {activeTraineeCount} In Training
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 mt-1 font-mono">Total tracked: {filteredEmployees.length} profiles matched</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {isJoemarieMissing && (
            <button
              type="button"
              onClick={handleRestoreJoemarie}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-3.5 rounded-xl text-xs transition-all shadow-sm flex items-center gap-1.5 cursor-pointer animate-pulse"
              title="Restore PANGAN, JOEMARIE G (#002) original profile and reconnect to historical logs"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore PANGAN, JOEMARIE G (#002)
            </button>
          )}
          {employees.length > 0 && (
            <button
              onClick={handlePurgeAllEmployees}
              className="border border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/20 text-red-650 dark:text-red-400 font-bold py-2.5 px-4 rounded-xl text-xs transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
              title="Delete All Employees"
            >
              <Trash2 className="w-3.5 h-3.5" /> Purge Directory
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsQuickAddOpen(true)}
            className="bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 font-bold py-2.5 px-3.5 rounded-xl text-xs transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            title="Quickly add 2025 former employees by name only for attendance & 13th month tracking"
          >
            <UserPlus className="w-3.5 h-3.5" /> Quick Add (Name Only / 2025 Staff)
          </button>
          <button
            type="button"
            onClick={() => openAddModal(true)}
            className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold py-2.5 px-3.5 rounded-xl text-xs transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            title="Create a new 1-Month (4 Weeks) Trainee with Fixed ₱5,000/month Allowance Only & No OT"
          >
            <GraduationCap className="w-4 h-4" /> Add Trainee (1-Mo / 4 Wks)
          </button>
          <button
            onClick={() => openAddModal(false)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-all shadow-sm flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Employee Profile
          </button>
        </div>
      </div>

      {/* Cleanup banner when Morning Shift employees still have leftover Night Shift schedules */}
      {morningStaffWithNightLeak.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {morningStaffWithNightLeak.length} Morning Shift employee{morningStaffWithNightLeak.length > 1 ? "s still have" : " still has"} a leftover Night Shift schedule
              </p>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                {morningStaffWithNightLeak.map(e => e.fullName).join(", ")} — remove their night shift schedule cleanly (only single-date Quick Shift Changes to Night Shift will pay 10% Night Diff).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isCleaningMorningShifts}
            onClick={handleCleanMorningStaffNightShifts}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-xs shrink-0 cursor-pointer transition-all shadow-xs"
          >
            {isCleaningMorningShifts ? "Fixing..." : "Remove Night Shift from Morning Staff"}
          </button>
        </div>
      )}

      {/* Filter and Search Action Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3.5" />
          <input
            type="text"
            placeholder="Search name, position, or number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-xs pl-9 pr-4 py-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-100"
          />
        </div>

        <div>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="w-full text-xs px-3 py-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none dark:text-zinc-100"
          >
            <option value="All">All Roles & Programs</option>
            <option value="TrainingOnly">🎓 Trainees Only (1–2 Mos)</option>
            {uniqueDepts.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full text-xs px-3 py-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none dark:text-zinc-100"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active Only</option>
            <option value="Inactive">Inactive Only</option>
            <option value="Resigned">Resigned Only</option>
          </select>
        </div>
      </div>

      {/* Main Employee Table */}
      <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto w-full">
          {filteredEmployees.length === 0 ? (
            <div className="p-12 text-center text-zinc-400">
              <AlertTriangle className="w-12 h-12 mx-auto mb-2 text-zinc-300" />
              <p className="text-sm font-semibold">No employee profiles matched filters.</p>
              <p className="text-xs mt-1">Clear searches or add fresh profiles to seed listing.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-150 dark:border-zinc-800 text-[10px] tracking-wider uppercase font-mono font-bold text-zinc-600 dark:text-zinc-400">
                  <th className="py-3 px-4">EMPLOYEE</th>
                  <th className="py-3 px-4">EMPLOYMENT TYPE</th>
                  <th className="py-3 px-4 text-center">WORK SCHEDULE</th>
                  <th className="py-3 px-4 text-right">MONTHLY SALARY</th>
                  <th className="py-3 px-4 text-center">STATUS</th>
                  <th className="py-3 px-4 text-center">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                {filteredEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-zinc-50/55 dark:hover:bg-zinc-900/30 transition-colors">
                    {/* Employee Profile columns */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="relative group/avatar w-10 h-10 shrink-0 rounded-full overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900">
                          <img 
                            src={emp.profilePicture || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=120"} 
                            className="w-full h-full object-cover transition-transform duration-350 group-hover/avatar:scale-105"
                            alt="avatar" 
                            referrerPolicy="no-referrer"
                          />
                          {/* Direct profile photo instant edit overlay */}
                          <label className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity duration-200 cursor-pointer" title="Update Profile Picture">
                            <Camera className="w-4.5 h-4.5 text-white/90 hover:scale-110 active:scale-95 transition-transform" />
                            <input 
                              type="file" 
                              accept="image/*" 
                              className="hidden" 
                              onChange={(e) => handleDirectPhotoUpload(emp.id, e)}
                            />
                          </label>
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-zinc-850 dark:text-zinc-50">{emp.fullName}</p>
                            {emp.isAdmin && (
                              <span className="px-1.5 py-0.2 bg-sky-100 dark:bg-sky-950/80 text-[9px] font-extrabold text-sky-700 dark:text-sky-400 rounded-md tracking-wider uppercase font-mono border border-sky-200/50 dark:border-sky-900/60 shrink-0">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-zinc-400 font-mono mt-0.5">{emp.employeeNumber} • {emp.email}</p>
                          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                            {emp.birthday ? (
                              <span className="text-[10px] font-mono font-medium text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/20 px-2 py-0.5 rounded border border-pink-200/50 dark:border-pink-800/40 flex items-center gap-1">
                                🎂 {getBirthdayWeekInfo(emp.birthday).birthdayFormatted}
                              </span>
                            ) : (
                              <span className="text-[9px] font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 px-2 py-0.5 rounded border border-amber-200/60 dark:border-amber-800/50 flex items-center gap-1">
                                ⚠️ No Birthday Set
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setQuickBdayEmp(emp);
                                setQuickBdayVal(emp.birthday || "");
                              }}
                              className="text-[9px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {emp.birthday ? "Edit Birthday" : "+ Set Birthday"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono">
                      {isEmployeeInTraining(emp) ? (() => {
                        const tp = getTrainingProgress(emp, getBusinessDate());
                        return (
                          <div className="space-y-1">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                              tp.isExtended
                                ? "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-800/60"
                                : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800/60"
                            }`}>
                              <GraduationCap className="w-3 h-3 shrink-0" />
                              {tp.isExtended ? "Training · 2 Mos (8 Wks)" : "Training · 1 Mo (4 Wks)"}
                            </span>
                            <div className="text-[9px] text-zinc-500 dark:text-zinc-400">
                              Wk {tp.currentWeek}/{tp.totalWeeks} · {tp.isCompleted ? "Training Done" : `${tp.daysRemaining}d left`} (Ends {tp.endDate})
                            </div>
                            {(tp.isFinishingThisWeek || tp.isCompleted) && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/50">
                                ✓ {tp.isCompleted ? "Ready for Graduation / Final Cutoff" : "Done Training This Week"}
                              </span>
                            )}
                          </div>
                        );
                      })() : (
                        <span className="px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 rounded text-[10px] font-bold text-zinc-750 dark:text-zinc-300">
                          {emp.employmentType}
                        </span>
                      )}
                    </td>

                    {/* Assigned Work Schedule */}
                    <td className="py-3.5 px-4 font-mono text-center">
                      {(() => {
                        const sched = getEmployeeSchedule(emp, settings);
                        const shiftInfo = getEmployeeShiftSummaryLabel(emp, settings);
                        const isMorning = shiftInfo.group === "morning";
                        return (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border uppercase tracking-wider ${
                              isMorning
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/50"
                                : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-400/50"
                            }`}>
                              {isMorning ? "☀️ Morning · Mon–Fri" : "🌙 Evening · Mon–Sat"}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 ${
                              sched.isOverride
                                ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                                : sched.isRestDay
                                ? "bg-zinc-100 dark:bg-zinc-850 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
                                : sched.source === "weekly"
                                ? "bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800"
                                : sched.isCustom
                                ? "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
                            }`}>
                              {sched.isOverride ? <Zap className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" /> : <Clock className="w-2.5 h-2.5 shrink-0" />}
                              {sched.isRestDay ? `Rest Day (${shiftInfo.timeRange})` : sched.label}
                            </span>
                            <span className="text-[9px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                              {sched.isOverride ? (
                                <strong className="text-amber-600 dark:text-amber-400 font-semibold">Today's Override • {sched.requiredHours}h</strong>
                              ) : sched.source === "weekly" ? (
                                <span>{(sched.dayOfWeek || "").slice(0,3).toUpperCase()} • {sched.requiredHours}h • ÷{shiftInfo.defaultDivisor}d/mo</span>
                              ) : (
                                <span>{sched.requiredHours}h • ÷{shiftInfo.defaultDivisor}d/mo</span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => openShiftChangeModal(emp)}
                              className="mt-1 text-[9px] font-sans font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                              title="Change Today's Shift"
                            >
                              <Zap className="w-2.5 h-2.5" /> Shift Change
                            </button>
                          </div>
                        );
                      })()}
                    </td>

                    {/* Basic rate */}
                    <td className="py-3.5 px-4 font-mono text-right font-bold text-zinc-800 dark:text-zinc-200">
                      {isEmployeeInTraining(emp) ? (() => {
                        const monthlyAllow = emp.allowance || 5000;
                        const opt = emp.traineePayoutOption || "half";
                        const advTaken = emp.traineeAdvancedAmount || 0;
                        const remainingAfterAdv = Math.max(0, monthlyAllow - advTaken);
                        return (
                        <div>
                          <div className="text-amber-600 dark:text-amber-400">
                            ₱{monthlyAllow.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                          <span className="block text-[10px] font-normal text-zinc-500 dark:text-zinc-400">
                            Fixed Allowance/mo · No OT
                          </span>
                          <span className="block text-[9px] font-normal text-zinc-400">
                            {opt === "full"
                              ? `Full ₱${monthlyAllow.toLocaleString()}/cutoff · Basic ₱0`
                              : opt === "advanced"
                              ? `He Advanced ₱${advTaken.toLocaleString()} · Due ₱${remainingAfterAdv.toLocaleString()}`
                              : `Half ₱${(monthlyAllow / 2).toLocaleString()}/cutoff · Basic ₱0`}
                          </span>
                        </div>
                        );
                      })() : (
                        <>
                          <div>₱{(emp.salary ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                          <span className="block text-[10px] font-normal text-zinc-450 dark:text-zinc-500 font-mono">₱{emp.dailyRate || 0}/day</span>
                          {emp.salaryHistory && emp.salaryHistory.length > 0 && (
                            <div className="mt-1 flex items-center justify-end gap-1">
                              <span 
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/40"
                                title={`Has ${emp.salaryHistory.length} designated salary transition records`}
                              >
                                <TrendingUp className="w-2.5 h-2.5" />
                                {emp.salaryHistory.length} rate tier{emp.salaryHistory.length > 1 ? "s" : ""}
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </td>

                    {/* Status badges */}
                    <td className="py-3.5 px-4 text-center">
                      <span className={`px-2 py-0.5 text-[9px] font-bold font-mono tracking-wider rounded-full uppercase ${
                        emp.status === "Active"
                          ? "bg-green-50 dark:bg-green-950/20 text-green-600 dark:text-green-400"
                          : emp.status === "Inactive"
                          ? "bg-yellow-50 dark:bg-yellow-950/20 text-yellow-600 dark:text-yellow-400"
                          : "bg-red-50 dark:bg-red-950/20 text-red-650 dark:text-red-400"
                      }`}>
                        {emp.status}
                      </span>
                    </td>

                    {/* Action buttons list */}
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex flex-col items-center gap-1.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => openShiftChangeModal(emp)}
                            className="p-1 px-1.5 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/20 border border-amber-300 dark:border-amber-800/40 rounded-lg transition-colors cursor-pointer"
                            title="Real-Time Shift Change / Override Today"
                          >
                            <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                          </button>
                          <button
                            onClick={() => openEditModal(emp)}
                            className="p-1 px-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-450 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                            title="Edit Profile & Schedule"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => toggleArchiveStatus(emp)}
                            className={`p-1 px-1.5 rounded-lg border transition-colors cursor-pointer ${
                              emp.status === "Active"
                                ? "text-yellow-600 border-yellow-250 hover:bg-yellow-50 dark:border-yellow-900/30"
                                : "text-green-600 border-green-250 hover:bg-green-50 dark:border-green-900/30"
                            }`}
                            title={emp.status === "Active" ? "Set Inactive" : "Set Active"}
                          >
                            {emp.status === "Active" ? <Archive className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => handleDeleteEmployee(emp)}
                            className="p-1 px-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20 border border-red-250 dark:border-red-900/30 rounded-lg transition-colors cursor-pointer"
                            title="Delete Employee Permanently"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {isEmployeeInTraining(emp) && (
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            {emp.trainingMonths !== 2 && !emp.trainingExtended && (
                              <button
                                type="button"
                                onClick={() => {
                                  setExtendModalEmployee(emp);
                                  setExtendReasonInput("Needs 1 extra month (8 weeks total) to learn before becoming regular employee");
                                }}
                                className="px-2 py-0.5 text-[9px] font-mono font-bold rounded-md bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/40 dark:hover:bg-orange-900/50 text-orange-700 dark:text-orange-300 border border-orange-300 dark:border-orange-800 cursor-pointer transition-colors"
                                title="Extend training to 2 Months (8 Weeks total) if trainee needs more time to learn"
                              >
                                +1 Mo (8 Wks)
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openGraduateModal(emp)}
                              className="px-2 py-0.5 text-[9px] font-mono font-bold rounded-md bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 cursor-pointer transition-colors flex items-center gap-0.5"
                              title="Graduate trainee to regular employee"
                            >
                              <GraduationCap className="w-2.5 h-2.5" /> Graduate
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ADD / EDIT MODAL DRAWER */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 overflow-y-auto flex justify-center p-4 z-55 backdrop-blur-xs transition-colors">
          <div className="my-auto bg-white dark:bg-zinc-950 border border-zinc-250 dark:border-zinc-800 w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            
            {/* Header */}
            <div className="px-6 py-4 bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-150 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-zinc-850 dark:text-zinc-50 uppercase tracking-wide">
                  {editEmployee ? `Modify profile: ${editEmployee.fullName}` : "Add New Employee"}
                </h3>
                <p className="text-[10px] text-zinc-400 mt-0.5 font-mono">Fill out core coordinates below</p>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Employee ID */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">EMPLOYEE NUMBER / ID CODE</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 003"
                    value={employeeNumber}
                    onChange={(e) => setEmployeeNumber(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50 font-mono font-semibold"
                  />
                </div>

                {/* Last Name */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">LAST NAME</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Vance"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50 font-semibold"
                  />
                </div>

                {/* First Name */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">FIRST NAME</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Eleanor"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50 font-semibold"
                  />
                </div>

                {/* Middle Name */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">MIDDLE NAME (OPTIONAL)</label>
                  <input
                    type="text"
                    placeholder="e.g. Hope"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50 font-semibold"
                  />
                </div>

                {/* Email Address */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">EMAIL ADDRESS</label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. eleanor@nova.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50 font-mono"
                  />
                </div>

                {/* Mobile number */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider font-medium">MOBILE NUMBER</label>
                  <input
                    type="text"
                    placeholder="+63 917 555 1234"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">EMPLOYMENT TYPE</label>
                  <select
                    value={employmentType}
                    onChange={(e) => {
                      const nextType = e.target.value as any;
                      setEmploymentType(nextType);
                      if (nextType === "Training") {
                        const startStr = trainingStartDate || dateHired || getBusinessDate();
                        setTrainingStartDate(startStr);
                        setTrainingEndDate(computeTrainingEndDate(startStr, trainingMonths));
                        setSalary(0);
                        setOtRate(0);
                        setAllowance(5000);
                      } else if (employmentType === "Training" && salary === 0) {
                        setSalary(18000);
                        setOtRate(112.5);
                        setAllowance(1500);
                      }
                    }}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg outline-none dark:text-zinc-100 font-mono"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Intern">Intern</option>
                    <option value="Training">Training (1–2 Mos · ₱5k Fixed Allowance Only · No OT)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">DATE HIRED</label>
                  <input
                    type="date"
                    required
                    value={dateHired}
                    onChange={(e) => {
                      const nextD = e.target.value;
                      setDateHired(nextD);
                      if (employmentType === "Training") {
                        setTrainingStartDate(nextD);
                        setTrainingEndDate(computeTrainingEndDate(nextD, trainingMonths));
                      }
                    }}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider flex items-center justify-between">
                    <span>DATE OF BIRTH / BIRTHDAY</span>
                    <span className="text-pink-600 dark:text-pink-400 font-semibold normal-case">🎂 Required for Birthday Week Leave</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50"
                  />
                  {birthday && (() => {
                    const bInfo = getBirthdayWeekInfo(birthday);
                    return bInfo.isValid ? (
                      <p className="text-[10px] text-pink-600 dark:text-pink-400 font-mono">
                        🎂 Birthday Week: Monday {bInfo.weekStartMondayStr} to Friday {bInfo.weekEndFridayStr}
                      </p>
                    ) : null;
                  })()}
                </div>

                <div className="space-y-1 font-medium">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">STATUS</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg outline-none dark:text-zinc-100 font-semibold"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Resigned">Resigned</option>
                  </select>
                  <p className="text-[10px] font-mono leading-tight mt-1 text-zinc-500 dark:text-zinc-400">
                    {status === "Active" && "✓ Active: Employee has full portal, clocking, and account access (including Trainees)."}
                    {status === "Inactive" && "🔒 Inactive: Account access locked. Employee cannot log in or clock in."}
                    {status === "Resigned" && "🚫 Resigned: Account permanently revoked and hidden from daily punch cards."}
                  </p>
                </div>
              </div>

              {/* Training Program Panel (Visible when Training Mode is selected) */}
              {employmentType === "Training" && (
                <div className="bg-amber-50/80 dark:bg-amber-950/20 border border-amber-300/80 dark:border-amber-800/60 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <div>
                        <h4 className="text-[11px] font-extrabold text-amber-900 dark:text-amber-300 font-mono uppercase tracking-wider">
                          Training Program Schedule (1 Month = 4 Weeks Total)
                        </h4>
                        <p className="text-[10px] text-amber-800/80 dark:text-amber-300/80 font-sans">
                          Fixed ₱5,000/month allowance only · No Overtime (OT) · Can log in to Portal & Time In/Out
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black bg-amber-500 text-slate-950 uppercase self-start sm:self-auto">
                      {trainingMonths === 2 ? "2 Months · 8 Weeks" : "1 Month · 4 Weeks"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTrainingMonths(1);
                        setTrainingEndDate(computeTrainingEndDate(trainingStartDate || dateHired || getBusinessDate(), 1, "workdays"));
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        trainingMonths === 1
                          ? "bg-white dark:bg-zinc-900 border-amber-500 shadow-xs ring-1 ring-amber-500/40"
                          : "bg-white/50 dark:bg-zinc-950/50 border-amber-200 dark:border-amber-900/40 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <div className="text-xs font-bold text-zinc-900 dark:text-white flex items-center justify-between">
                        <span>1 Month Training Only</span>
                        <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">4 Work Wks</span>
                      </div>
                      <p className="text-[10px] text-zinc-500 mt-0.5">4 Mon–Fri weeks (20 workdays, e.g. Oct 26 → Nov 20)</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTrainingMonths(2);
                        setTrainingEndDate(computeTrainingEndDate(trainingStartDate || dateHired || getBusinessDate(), 2, "workdays"));
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        trainingMonths === 2
                          ? "bg-white dark:bg-zinc-900 border-orange-500 shadow-xs ring-1 ring-orange-500/40"
                          : "bg-white/50 dark:bg-zinc-950/50 border-amber-200 dark:border-amber-900/40 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <div className="text-xs font-bold text-zinc-900 dark:text-white flex items-center justify-between">
                        <span>Extend to 2 Months</span>
                        <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400">8 Work Wks</span>
                      </div>
                      <p className="text-[10px] text-zinc-500 mt-0.5">8 Mon–Fri weeks (40 workdays) if trainee needs more time</p>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-amber-900 dark:text-amber-300 font-mono">
                        TRAINING START DATE
                      </label>
                      <input
                        type="date"
                        value={trainingStartDate}
                        onChange={(e) => {
                          const s = e.target.value;
                          setTrainingStartDate(s);
                          setTrainingEndDate(computeTrainingEndDate(s, trainingMonths, "workdays"));
                        }}
                        className="w-full text-xs px-3 py-1.5 bg-white dark:bg-zinc-950 border border-amber-200 dark:border-amber-800 rounded-lg font-mono font-bold text-zinc-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-[10px] font-bold text-amber-900 dark:text-amber-300 font-mono">
                          TRAINING END DATE (EDITABLE)
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setTrainingEndDate(computeTrainingEndDate(trainingStartDate || dateHired || getBusinessDate(), trainingMonths, "workdays"))}
                            className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-200/80 hover:bg-amber-300 dark:bg-amber-900/50 dark:hover:bg-amber-800 text-amber-900 dark:text-amber-200 cursor-pointer"
                            title="Calculate 4 Mon–Fri work weeks (e.g. Oct 26 → Nov 20)"
                          >
                            {trainingMonths * 4} Work Wks
                          </button>
                          <button
                            type="button"
                            onClick={() => setTrainingEndDate(computeTrainingEndDate(trainingStartDate || dateHired || getBusinessDate(), trainingMonths, "calendar"))}
                            className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                            title="Calculate 28 calendar days per month"
                          >
                            {trainingMonths * 28} Cal Days
                          </button>
                        </div>
                      </div>
                      <input
                        type="date"
                        value={trainingEndDate}
                        onChange={(e) => setTrainingEndDate(e.target.value)}
                        className="w-full text-xs px-3 py-1.5 bg-white dark:bg-zinc-950 border border-amber-300 dark:border-amber-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  {trainingMonths === 2 && (
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-orange-800 dark:text-orange-300 font-mono">
                        EXTENSION REASON / NOTES (OPTIONAL)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Needs extra 4 weeks to master workflow before regularization"
                        value={trainingExtensionReason}
                        onChange={(e) => setTrainingExtensionReason(e.target.value)}
                        className="w-full text-xs px-3 py-1.5 bg-white dark:bg-zinc-950 border border-orange-200 dark:border-orange-800 rounded-lg text-zinc-900 dark:text-white placeholder:text-zinc-400"
                      />
                    </div>
                  )}

                  {/* Trainee Cutoff Release Option: Full / Half / He Advanced */}
                  <div className="pt-2 border-t border-amber-200/70 dark:border-amber-800/50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold text-amber-900 dark:text-amber-300 font-mono uppercase">
                        TRAINEE ALLOWANCE PAYOUT OPTION
                      </label>
                      <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                        Monthly Base: ₱{(allowance || 5000).toLocaleString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setTraineePayoutOption("full")}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          traineePayoutOption === "full"
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-white dark:bg-zinc-950 border-amber-200 dark:border-amber-900/50 text-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        <div className="text-[11px] font-extrabold">Full</div>
                        <div className={`text-[9px] font-mono ${traineePayoutOption === "full" ? "text-emerald-100" : "text-zinc-500"}`}>
                          ₱{(allowance || 5000).toLocaleString()} release
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTraineePayoutOption("half")}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          traineePayoutOption === "half"
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-white dark:bg-zinc-950 border-amber-200 dark:border-amber-900/50 text-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        <div className="text-[11px] font-extrabold">Half</div>
                        <div className={`text-[9px] font-mono ${traineePayoutOption === "half" ? "text-blue-100" : "text-zinc-500"}`}>
                          ₱{((allowance || 5000) / 2).toLocaleString()} / cutoff
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTraineePayoutOption("advanced");
                          if (!traineeAdvancedAmount) setTraineeAdvancedAmount(allowance || 5000);
                        }}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          traineePayoutOption === "advanced"
                            ? "bg-amber-500 text-slate-950 border-amber-500 shadow-xs"
                            : "bg-white dark:bg-zinc-950 border-amber-200 dark:border-amber-900/50 text-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        <div className="text-[11px] font-extrabold">He Advanced</div>
                        <div className={`text-[9px] font-mono ${traineePayoutOption === "advanced" ? "text-slate-900 font-bold" : "text-zinc-500"}`}>
                          Took advance
                        </div>
                      </button>
                    </div>

                    {traineePayoutOption === "advanced" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-amber-300 dark:border-amber-800">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-amber-900 dark:text-amber-300 font-mono">
                            AMOUNT HE ALREADY ADVANCED (₱)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100"
                            value={traineeAdvancedAmount}
                            onChange={(e) => setTraineeAdvancedAmount(parseFloat(e.target.value) || 0)}
                            className="w-full text-xs px-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold text-right dark:text-white"
                          />
                          <p className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                            Remaining Due: ₱{Math.max(0, (allowance || 5000) - (traineeAdvancedAmount || 0)).toLocaleString()}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-zinc-500 font-mono">
                            ADVANCE NOTE (FOR BOSS SHEET)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Already advanced ₱2,500 on Nov 10"
                            value={traineeAdvanceNote}
                            onChange={(e) => setTraineeAdvanceNote(e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg dark:text-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Financial inputs section */}
              <div className="bg-zinc-50 dark:bg-zinc-900/40 p-4 rounded-xl border border-zinc-150 dark:border-zinc-900 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-[11px] font-bold text-zinc-650 dark:text-zinc-400 font-mono flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-blue-500" /> COMPENSATION SCALA & RATES
                  </h4>
                  {employmentType === "Training" && (
                    <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                      Training Mode: Fixed ₱5,000/mo Allowance Only · No OT
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">MONTHLY SALARY Basic (₱)</label>
                    <input
                      type="number"
                      required
                      disabled={employmentType === "Training"}
                      value={employmentType === "Training" ? 0 : salary}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setSalary(val);
                        const autoOt = parseFloat(((val / effectiveDivisor) / 8).toFixed(2));
                        setOtRate(autoOt);
                      }}
                      className="w-full text-xs px-3 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none font-semibold dark:text-zinc-100 font-mono text-right disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">
                        {employmentType === "Training" ? "TRAINING ALLOWANCE / MO (₱)" : "ALLOWANCE PAY (₱)"}
                      </label>
                      {employmentType === "Training" && allowance !== 5000 && (
                        <button
                          type="button"
                          onClick={() => setAllowance(5000)}
                          className="text-[9px] font-mono font-bold text-amber-600 hover:underline cursor-pointer"
                        >
                          Reset ₱5,000
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      value={allowance}
                      onChange={(e) => setAllowance(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs px-3 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none font-semibold dark:text-zinc-100 font-mono text-right"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">Hourly OT rate (₱)</label>
                    <input
                      type="number"
                      disabled={employmentType === "Training"}
                      value={employmentType === "Training" ? 0 : otRate}
                      onChange={(e) => setOtRate(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs px-3 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none font-semibold dark:text-zinc-100 font-mono text-right disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                {employmentType !== "Training" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/50 dark:border-zinc-800">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold font-mono text-zinc-500 uppercase">Working Days / Month Divisor:</span>
                      {[
                        { val: 20, label: "20d (Mon–Fri)" },
                        { val: 22, label: "22d (Std Mo)" },
                        { val: 26, label: "26d (Mon–Sat)" },
                      ].map(opt => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => {
                            setWorkingDaysPerMonth(opt.val);
                            if (salary > 0) setOtRate(parseFloat(((salary / opt.val) / 8).toFixed(2)));
                          }}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border cursor-pointer transition-colors ${
                            effectiveDivisor === opt.val
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-blue-400"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-zinc-200/50 dark:border-zinc-800">
                  <span className="text-zinc-500 font-mono font-medium">
                    {employmentType === "Training" ? "Training Payroll Summary:" : `Calculated Daily Rate (÷ ${effectiveDivisor} days):`}
                  </span>
                  <span className="font-bold text-blue-600 font-mono text-xs">
                    {employmentType === "Training"
                      ? `₱${((allowance || 5000) / 2).toLocaleString(undefined, { minimumFractionDigits: 2 })} / cutoff (Fixed ₱${(allowance || 5000).toLocaleString()}/mo · No OT)`
                      : `₱${(calculatedDailyRate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} / day (₱${(calculatedDailyRate / 8).toFixed(2)}/hr)`}
                  </span>
                </div>

                {/* Designated Cutoff Salary Transitions & Rate History */}
                <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 font-mono">
                          DESIGNATED CUTOFF SALARY TRANSITIONS & RATE HISTORY
                        </span>
                        {salaryHistory.length > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded font-mono font-bold">
                            {salaryHistory.length} Record{salaryHistory.length > 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5 font-sans">
                        Schedule new salary increases starting from a designated cutoff or date. Prior cutoffs and historical months will NOT be changed.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setNewRateSalary(18000);
                          setNewRateAllowance(allowance);
                          setNewRateEffectiveDate("2025-01-01");
                          setNewRateCutoffName("2025-ANNUAL-BASELINE");
                          setNewRateReason("2025 Baseline Rate (For 2025 13th Month)");
                          setShowAddRateForm(true);
                        }}
                        className="px-2.5 py-1 text-[11px] bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                        title="Add old 2025 salary record so 2025 13th month calculates with accurate past rate"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>+ Set 2025 Old Salary</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNewRateSalary(salary);
                          setNewRateAllowance(allowance);
                          setNewRateEffectiveDate(getBusinessDate());
                          setNewRateCutoffName("");
                          setNewRateReason("Designated Cutoff Salary Adjustment");
                          setShowAddRateForm(!showAddRateForm);
                        }}
                        className="px-2.5 py-1 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{showAddRateForm ? "Close Form" : "New Rate Transition"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Add Rate Transition Sub-form */}
                  {showAddRateForm && (
                    <div className="p-3.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 rounded-xl space-y-3 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300 font-mono flex items-center gap-1.5">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Record Designated Cutoff Salary Rate Change
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono">
                          Past cutoffs will remain protected
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                            NEW BASIC SALARY (₱)
                          </label>
                          <input
                            type="number"
                            value={newRateSalary}
                            onChange={(e) => setNewRateSalary(parseFloat(e.target.value) || 0)}
                            className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold text-right"
                            placeholder="e.g. 22000"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                            EFFECTIVE DATE (YYYY-MM-DD)
                          </label>
                          <input
                            type="date"
                            value={newRateEffectiveDate}
                            onChange={(e) => setNewRateEffectiveDate(e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                            DESIGNATED CUTOFF / REF
                          </label>
                          <input
                            type="text"
                            value={newRateCutoffName}
                            onChange={(e) => setNewRateCutoffName(e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono"
                            placeholder="e.g. 2026-04-1ST-CUTOFF"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="space-y-1 sm:col-span-2">
                          <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                            REASON / PURPOSE
                          </label>
                          <input
                            type="text"
                            value={newRateReason}
                            onChange={(e) => setNewRateReason(e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono"
                            placeholder="e.g. Annual Merit Increase, Promotion, 2025 Baseline"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                            MONTHLY ALLOWANCE (₱)
                          </label>
                          <input
                            type="number"
                            value={newRateAllowance}
                            onChange={(e) => setNewRateAllowance(parseFloat(e.target.value) || 0)}
                            className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono text-right"
                          />
                        </div>
                      </div>

                      {/* Live Calculation preview */}
                      {(() => {
                        const previousRates = salaryHistory.filter(r => r.effectiveDate < newRateEffectiveDate);
                        const prev = previousRates.length > 0 ? previousRates[previousRates.length - 1].salary : salary;
                        const { increaseAmount, increasePercentage } = calculateSalaryIncrease(newRateSalary, prev);
                        const newDaily = parseFloat((newRateSalary / effectiveDivisor).toFixed(2));
                        return (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-white dark:bg-zinc-900 rounded-lg border border-emerald-100 dark:border-emerald-900/40 text-[11px] font-mono">
                            <div className="flex items-center gap-3">
                              <span>Daily: <strong className="text-zinc-800 dark:text-zinc-200">₱{(newDaily || 0).toLocaleString()}</strong></span>
                              <span>Baseline: <span className="text-zinc-500">₱{(prev || 0).toLocaleString()}</span></span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                Increase: +₱{(increaseAmount || 0).toLocaleString()} (+{increasePercentage || 0}%)
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                handleAddSalaryTransition(newRateEffectiveDate === "2025-01-01" && newRateReason.includes("2025"));
                              }}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-md shadow-xs cursor-pointer flex items-center gap-1 text-xs"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Apply Rate Transition
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Salary History Table / Ledger */}
                  {salaryHistory.length === 0 ? (
                    <div className="p-3 bg-zinc-100/70 dark:bg-zinc-900/60 rounded-xl text-center border border-dashed border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 font-mono">
                      No designated transition records yet. Current baseline ₱{(salary || 0).toLocaleString()} is active for all dates.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 font-mono text-[10px] uppercase">
                          <tr>
                            <th className="px-3 py-2">Effective Date / Cutoff</th>
                            <th className="px-3 py-2 text-right">Monthly Basic</th>
                            <th className="px-3 py-2 text-right">Daily Rate</th>
                            <th className="px-3 py-2">Salary Increase</th>
                            <th className="px-3 py-2">Reason / Details</th>
                            <th className="px-2 py-2 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-mono text-[11px]">
                          {salaryHistory.map((rec) => (
                            <tr key={rec.id || rec.effectiveDate} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                              <td className="px-3 py-2 font-bold text-zinc-900 dark:text-zinc-100">
                                <div>{rec.effectiveDate}</div>
                                {rec.effectiveCutoffPeriodId && (
                                  <div className="text-[9px] text-zinc-500 uppercase">{rec.effectiveCutoffPeriodId}</div>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-blue-600 dark:text-blue-400">
                                ₱{(rec.salary || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="px-3 py-2 text-right text-zinc-600 dark:text-zinc-300">
                                ₱{(rec.dailyRate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="px-3 py-2">
                                {(rec.increaseAmount || 0) > 0 ? (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-bold font-mono text-[10px]">
                                    +₱{(rec.increaseAmount || 0).toLocaleString()} (+{rec.increasePercentage || 0}%)
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-zinc-400">Baseline Rate</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-zinc-700 dark:text-zinc-300 font-sans text-xs">
                                {rec.reason || "Scheduled Rate Transition"}
                              </td>
                              <td className="px-2 py-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSalaryRecord(rec.id)}
                                  className="p-1 hover:bg-red-50 dark:hover:bg-red-950/40 text-zinc-400 hover:text-red-500 rounded transition-colors cursor-pointer"
                                  title="Remove rate record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Regular Work Schedule & Shift Timing Panel */}
              <div className="bg-purple-50/50 dark:bg-purple-950/15 p-4 rounded-xl border border-purple-200/70 dark:border-purple-900/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-[11px] font-bold text-purple-900 dark:text-purple-300 tracking-wide font-mono flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                      WORK SCHEDULE (MORNING MON–FRI vs EVENING MON–SAT)
                    </span>
                    <span className="text-[10px] text-zinc-500 font-sans mt-0.5">
                      Morning shifts anchor to their calendar date (Mon–Fri); Evening overnight shifts anchor to shift start date (Mon–Sat).
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-1 bg-white dark:bg-zinc-950 p-1 rounded-lg border border-purple-200 dark:border-purple-900/50 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setScheduleType("weekly")}
                      className={`px-2.5 py-1 text-[10px] font-mono font-bold rounded cursor-pointer transition-all ${
                        scheduleType === "weekly"
                          ? "bg-purple-600 text-white shadow-xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                      }`}
                    >
                      Weekly (Mon–Sun)
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleType("custom")}
                      className={`px-2.5 py-1 text-[10px] font-mono font-bold rounded cursor-pointer transition-all ${
                        scheduleType === "custom"
                          ? "bg-purple-600 text-white shadow-xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                      }`}
                    >
                      Fixed Shift
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleType("default");
                        const safeMorning = getSafeMorningShiftDefaults(settings);
                        if (shiftGroup === "morning") {
                          setWorkHourStart(safeMorning.start);
                          setWorkHourEnd(safeMorning.end);
                        } else {
                          setWorkHourStart(settings?.workHourStart || "22:00");
                          setWorkHourEnd(settings?.workHourEnd || "07:00");
                        }
                        setRequiredHours(8);
                      }}
                      className={`px-2.5 py-1 text-[10px] font-mono font-bold rounded cursor-pointer transition-all ${
                        scheduleType === "default"
                          ? "bg-purple-600 text-white shadow-xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                      }`}
                    >
                      Default
                    </button>
                  </div>
                </div>

                {editEmployee?.scheduleOverride && isQualifyingNightShift(editEmployee.scheduleOverride.workHourStart, editEmployee.scheduleOverride.workHourEnd) && (
                  <div className="p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-indigo-900 dark:text-indigo-200">
                      🌙 Active Night Shift Override on <strong>{editEmployee.scheduleOverride.date}</strong> ({formatTo12Hour(editEmployee.scheduleOverride.workHourStart)} – {formatTo12Hour(editEmployee.scheduleOverride.workHourEnd)})
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!editEmployee?.id) return;
                        await updateDoc(doc(db, "employees", editEmployee.id), { scheduleOverride: null });
                        setEditEmployee({ ...editEmployee, scheduleOverride: null });
                        triggerToast(`Removed Night Shift override for ${editEmployee.fullName}`);
                        onRefresh();
                      }}
                      className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] shrink-0 cursor-pointer"
                    >
                      Remove Night Override
                    </button>
                  </div>
                )}

                {/* Shift Group Switcher */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => applyPresetToWeekly("morning6to3")}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      shiftGroup === "morning"
                        ? "bg-amber-500/15 border-amber-500 text-amber-900 dark:text-amber-200 ring-1 ring-amber-400/40"
                        : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    <div className="text-[11px] font-extrabold font-mono flex items-center justify-between">
                      <span>☀️ MORNING SHIFT</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200">MON–FRI</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Same-day clock-in/out (e.g. 6AM–3PM or 9AM–6PM) · Sat–Sun Rest
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetToWeekly("dstNight")}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      shiftGroup === "evening"
                        ? "bg-indigo-500/15 border-indigo-500 text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-400/40"
                        : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    <div className="text-[11px] font-extrabold font-mono flex items-center justify-between">
                      <span>🌙 EVENING SHIFT</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-700 dark:text-indigo-300">MON–SAT</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Overnight (e.g. Dec 1 10PM → Dec 2 7AM or 9PM–6AM) · Sun Rest
                    </div>
                  </button>
                </div>

                {scheduleType === "weekly" ? (
                  <div className="space-y-3 pt-2 border-t border-dashed border-purple-200 dark:border-purple-900/40">
                    {/* Presets Toolbar */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[10px] font-bold text-purple-900 dark:text-purple-300 font-mono tracking-wider flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-purple-500" />
                          QUICK SHIFT TEMPLATES
                        </label>
                        <button
                          type="button"
                          onClick={() => applyPresetToWeekly("copyMonday")}
                          className="text-[9px] font-mono text-purple-700 dark:text-purple-300 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-2.5 h-2.5" /> Copy Mon to Workdays
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyPresetToWeekly("morning6to3")}
                          className="px-2.5 py-2 text-[10px] font-mono rounded-lg border text-left transition-all cursor-pointer bg-amber-500/10 border-amber-400/50 hover:bg-amber-500/20 text-amber-900 dark:text-amber-200"
                        >
                          <div className="font-bold">☀️ Morning 6:00 AM – 3:00 PM</div>
                          <div className="text-[9px] text-zinc-500 dark:text-zinc-400">Mon–Fri • Break 10AM • Sat-Sun Off</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetToWeekly("morning9to6")}
                          className="px-2.5 py-2 text-[10px] font-mono rounded-lg border text-left transition-all cursor-pointer bg-amber-500/10 border-amber-400/50 hover:bg-amber-500/20 text-amber-900 dark:text-amber-200"
                        >
                          <div className="font-bold">☀️ Morning 9:00 AM – 6:00 PM</div>
                          <div className="text-[9px] text-zinc-500 dark:text-zinc-400">Mon–Fri • Break 1PM • Sat-Sun Off</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetToWeekly("morning8to5")}
                          className="px-2.5 py-2 text-[10px] font-mono rounded-lg border text-left transition-all cursor-pointer bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-amber-400 text-zinc-700 dark:text-zinc-300"
                        >
                          <div className="font-bold">☀️ Morning 8:00 AM – 5:00 PM</div>
                          <div className="text-[9px] text-zinc-500 dark:text-zinc-400">Mon–Fri • Break 12PM • Sat-Sun Off</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetToWeekly("dstNight")}
                          className="px-2.5 py-2 text-[10px] font-mono rounded-lg border text-left transition-all cursor-pointer bg-indigo-500/10 border-indigo-400/50 hover:bg-indigo-500/20 text-indigo-900 dark:text-indigo-200"
                        >
                          <div className="font-bold">🌙 Evening 10:00 PM – 7:00 AM</div>
                          <div className="text-[9px] text-zinc-500 dark:text-zinc-400">Mon–Sat • Break 3AM • Sun Off</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetToWeekly("standardNight")}
                          className="px-2.5 py-2 text-[10px] font-mono rounded-lg border text-left transition-all cursor-pointer bg-indigo-500/10 border-indigo-400/50 hover:bg-indigo-500/20 text-indigo-900 dark:text-indigo-200"
                        >
                          <div className="font-bold">🌙 Evening 9:00 PM – 6:00 AM</div>
                          <div className="text-[9px] text-zinc-500 dark:text-zinc-400">Mon–Sat • Break 2AM • Sun Off</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetToWeekly("example")}
                          className="px-2.5 py-2 text-[10px] font-mono rounded-lg border text-left transition-all cursor-pointer bg-white dark:bg-zinc-950 border-purple-250 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-950/30 text-purple-900 dark:text-purple-200"
                        >
                          <div className="font-bold">Mixed Night Shifts</div>
                          <div className="text-[9px] text-zinc-500 dark:text-zinc-400 truncate">Mon-Tue 11PM • Wed-Sat 9PM</div>
                        </button>
                      </div>
                    </div>

                    {/* 7-Day Table Matrix */}
                    <div className="border border-purple-200 dark:border-purple-900/60 rounded-xl overflow-hidden bg-white dark:bg-zinc-950">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-purple-100/50 dark:bg-purple-950/40 text-[10px] font-mono uppercase text-purple-900 dark:text-purple-300 border-b border-purple-200 dark:border-purple-900/50">
                              <th className="py-2 px-3 font-bold">Day of Week</th>
                              <th className="py-2 px-3 font-bold text-center">Status</th>
                              <th className="py-2 px-3 font-bold">Time In</th>
                              <th className="py-2 px-3 font-bold">Time Out</th>
                              <th className="py-2 px-3 font-bold text-center">Break</th>
                              <th className="py-2 px-3 font-bold text-center">Req Hrs</th>
                              <th className="py-2 px-3 font-bold">Shift Label</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-150 dark:divide-zinc-900">
                            {DAYS_OF_WEEK.map(({ key: dayKey, label: dayLabel }) => {
                              const daySched = weeklySchedule[dayKey] || {
                                day: dayKey,
                                workHourStart: "21:00",
                                workHourEnd: "06:00",
                                breakDurationMinutes: 60,
                                requiredHours: 8,
                                isRestDay: dayKey === "sunday",
                                notes: ""
                              };
                              const isOvernight = (daySched.workHourStart || "21:00") > (daySched.workHourEnd || "06:00");

                              return (
                                <tr key={dayKey} className={`hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors ${daySched.isRestDay ? "bg-zinc-50/60 dark:bg-zinc-900/20" : ""}`}>
                                  <td className="py-2.5 px-3 font-mono font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                    <div className="flex items-center gap-1.5">
                                      <span>{dayLabel}</span>
                                      {isOvernight && !daySched.isRestDay && (
                                        <span className="text-[8px] bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-1 py-0.2 rounded font-sans uppercase font-bold" title="Crosses Midnight">
                                          Overnight
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => updateDaySchedule(dayKey, "isRestDay", !daySched.isRestDay)}
                                      className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase transition-all cursor-pointer border ${
                                        daySched.isRestDay
                                          ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700"
                                          : "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-250 dark:border-emerald-800"
                                      }`}
                                    >
                                      {daySched.isRestDay ? "Rest Day" : "Working"}
                                    </button>
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <input
                                      type="time"
                                      disabled={daySched.isRestDay}
                                      value={daySched.workHourStart || "21:00"}
                                      onChange={(e) => updateDaySchedule(dayKey, "workHourStart", e.target.value)}
                                      className="text-xs px-2 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded font-mono font-bold disabled:opacity-30 disabled:bg-transparent"
                                    />
                                    <span className="block text-[9px] font-mono text-purple-600 dark:text-purple-400">
                                      {daySched.isRestDay ? "—" : formatTo12Hour(daySched.workHourStart || "21:00")}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <input
                                      type="time"
                                      disabled={daySched.isRestDay}
                                      value={daySched.workHourEnd || "06:00"}
                                      onChange={(e) => updateDaySchedule(dayKey, "workHourEnd", e.target.value)}
                                      className="text-xs px-2 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded font-mono font-bold disabled:opacity-30 disabled:bg-transparent"
                                    />
                                    <span className="block text-[9px] font-mono text-purple-600 dark:text-purple-400">
                                      {daySched.isRestDay ? "—" : formatTo12Hour(daySched.workHourEnd || "06:00")}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-center whitespace-nowrap">
                                    <input
                                      type="number"
                                      min="0"
                                      max="180"
                                      step="15"
                                      disabled={daySched.isRestDay}
                                      value={daySched.breakDurationMinutes ?? 60}
                                      onChange={(e) => updateDaySchedule(dayKey, "breakDurationMinutes", parseInt(e.target.value) || 0)}
                                      className="w-14 text-xs px-1.5 py-1 text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded font-mono font-bold disabled:opacity-30"
                                    />
                                    <span className="block text-[8px] text-zinc-400 font-mono">mins</span>
                                  </td>
                                  <td className="py-2 px-3 text-center whitespace-nowrap">
                                    <input
                                      type="number"
                                      min="1"
                                      max="24"
                                      step="0.5"
                                      disabled={daySched.isRestDay}
                                      value={daySched.requiredHours ?? 8}
                                      onChange={(e) => updateDaySchedule(dayKey, "requiredHours", parseFloat(e.target.value) || 8)}
                                      className="w-14 text-xs px-1.5 py-1 text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded font-mono font-bold disabled:opacity-30"
                                    />
                                    <span className="block text-[8px] text-zinc-400 font-mono">hrs</span>
                                  </td>
                                  <td className="py-2 px-3">
                                    <input
                                      type="text"
                                      disabled={daySched.isRestDay}
                                      placeholder="e.g. Night Shift B"
                                      value={daySched.notes || ""}
                                      onChange={(e) => updateDaySchedule(dayKey, "notes", e.target.value)}
                                      className="w-full min-w-[120px] text-xs px-2 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 disabled:opacity-30 placeholder:text-zinc-400"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="p-2.5 bg-purple-100/60 dark:bg-purple-950/40 rounded-lg border border-purple-200/70 dark:border-purple-900/50 text-[10px] text-purple-900 dark:text-purple-200 leading-relaxed font-sans">
                      <p className="font-semibold">
                        ✓ Midnight Crossings & Day Isolation: Each day evaluates its own schedule independently. Overtime and lateness will dynamically track the assigned shift for each specific calendar day without spilling into adjacent days.
                      </p>
                    </div>
                  </div>
                ) : scheduleType === "custom" ? (
                  <div className="space-y-3 pt-2 border-t border-dashed border-purple-200 dark:border-purple-900/40">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                          SCHEDULED TIME IN (START)
                        </label>
                        <input
                          type="time"
                          required
                          value={workHourStart}
                          onChange={(e) => {
                            const nextStart = e.target.value;
                            setWorkHourStart(nextStart);
                            if (isMorningShift(nextStart, workHourEnd)) {
                              setShiftGroup("morning");
                            } else if (isOvernightShift(nextStart, workHourEnd)) {
                              setShiftGroup("evening");
                            }
                          }}
                          className="w-full text-xs px-3 py-2 bg-white dark:bg-zinc-950 border border-purple-200 dark:border-purple-900 rounded-lg focus:outline-none font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <span className="text-[9px] font-mono text-purple-600 dark:text-purple-400 block font-semibold">
                          Shift In: {formatTo12Hour(workHourStart)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                          SCHEDULED TIME OUT (END)
                        </label>
                        <input
                          type="time"
                          required
                          value={workHourEnd}
                          onChange={(e) => {
                            const nextEnd = e.target.value;
                            setWorkHourEnd(nextEnd);
                            if (isMorningShift(workHourStart, nextEnd)) {
                              setShiftGroup("morning");
                            } else if (isOvernightShift(workHourStart, nextEnd)) {
                              setShiftGroup("evening");
                            }
                          }}
                          className="w-full text-xs px-3 py-2 bg-white dark:bg-zinc-950 border border-purple-200 dark:border-purple-900 rounded-lg focus:outline-none font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <span className="text-[9px] font-mono text-purple-600 dark:text-purple-400 block font-semibold">
                          Shift Out: {formatTo12Hour(workHourEnd)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                          REQUIRED REGULAR HOURS
                        </label>
                        <input
                          type="number"
                          required
                          step="0.5"
                          min="1"
                          max="24"
                          value={requiredHours}
                          onChange={(e) => setRequiredHours(parseFloat(e.target.value) || 8)}
                          className="w-full text-xs px-3 py-2 bg-white dark:bg-zinc-950 border border-purple-200 dark:border-purple-900 rounded-lg focus:outline-none font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <span className="text-[9px] font-mono text-zinc-500 block font-semibold">
                          Standard: 8 hours
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                        SHIFT LABEL / REMARKS (OPTIONAL)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Fixed Night Shift"
                        value={scheduleNotes}
                        onChange={(e) => setScheduleNotes(e.target.value)}
                        className="w-full text-xs px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 bg-zinc-100/70 dark:bg-zinc-900/50 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-400 font-sans flex items-center justify-between">
                    <span>Using default company schedule: <strong>{formatTo12Hour(settings?.workHourStart || "21:00")} – {formatTo12Hour(settings?.workHourEnd || "06:00")} (8 hrs)</strong></span>
                    <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold">Default Shift</span>
                  </div>
                )}
              </div>

              {/* Administrative Access Panel */}
              <div className="bg-sky-50/50 dark:bg-sky-950/10 p-4 rounded-xl border border-sky-100 dark:border-sky-900/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[11px] font-bold text-sky-800 dark:text-sky-400 tracking-wide font-mono flex items-center gap-1.5">
                      ADMINISTRATOR POWER GRANT
                      {!isSuperAdmin && (
                        <span className="px-1 text-[8px] tracking-normal font-mono font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 rounded border border-amber-200 dark:border-amber-900">
                          SUPER ADMIN ONLY
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-zinc-500 font-sans mt-0.5">Toggle to allow this employee to log into the Admin Console</span>
                  </div>
                  <label className={`relative inline-flex items-center select-none ${isSuperAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}>
                    <input 
                      type="checkbox" 
                      className="sr-only peer" 
                      checked={isAdmin}
                      onChange={(e) => {
                        if (isSuperAdmin) {
                          setIsAdmin(e.target.checked);
                        }
                      }}
                      disabled={!isSuperAdmin}
                    />
                    <div className="relative w-9 h-5 bg-zinc-300 dark:bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-500"></div>
                  </label>
                </div>

                <div className="space-y-1.5 animate-fadeIn pt-1 border-t border-dashed border-sky-100 dark:border-sky-900/30">
                  <label className="text-[10px] font-bold text-sky-850 dark:text-sky-400 font-mono tracking-wider">EMPLOYEE PORTAL & ADMIN LOGIN PIN</label>
                  <input
                    type={isSuperAdmin ? "text" : "password"}
                    required
                    maxLength={4}
                    disabled={!isSuperAdmin}
                    placeholder={isSuperAdmin ? "Enter 4-digit PIN (default 1234)" : "••••"}
                    value={isSuperAdmin ? pin : (pin ? "••••" : "")}
                    onChange={(e) => {
                      if (isSuperAdmin) {
                        const digits = e.target.value.replace(/\D/g, "");
                        setPin(digits);
                      }
                    }}
                    className={`w-full text-xs px-3 py-2 bg-white dark:bg-zinc-950 border border-sky-200 dark:border-sky-900 rounded-lg focus:outline-none font-mono text-center tracking-widest font-bold text-zinc-900 dark:text-white ${!isSuperAdmin ? 'opacity-70 bg-zinc-50 dark:bg-zinc-900 animate-pulse' : ''}`}
                  />
                  <p className="text-[9px] text-zinc-500 mt-1 font-mono">
                    {isSuperAdmin 
                      ? "Set exactly a 4-digit numeric PIN. New employees default to 1234." 
                      : "Only the Super Admin is authorized to edit or view PIN codes."}
                  </p>
                </div>
              </div>

              {/* Profile Photo upload and URL selection */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider">EMPLOYEE PROFILE PHOTO</label>
                <div className="flex items-center gap-4 p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-xl shadow-xs">
                  {profilePicture ? (
                    <div className="relative shrink-0">
                      <img 
                        src={profilePicture} 
                        alt="Employee Photo Preview" 
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shadow-sm"
                      />
                      <button 
                        type="button" 
                        onClick={() => setProfilePicture("")}
                        className="absolute -top-1.5 -right-1.5 bg-red-500 hover:bg-red-650 text-white rounded-full p-1 leading-none text-[8px] cursor-pointer shadow-sm transition-transform hover:scale-105"
                        title="Remove photo"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-zinc-100 dark:bg-zinc-950 shrink-0 flex items-center justify-center border border-dashed border-zinc-300 dark:border-zinc-800 text-zinc-400 font-bold text-[10px] font-mono">
                      initials
                    </div>
                  )}
                  <div className="flex-1">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-90 w-auto text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-bold cursor-pointer border border-zinc-200 dark:border-zinc-800 shadow-3xs transition-colors">
                      <span className="shrink-0 font-sans">Upload File</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handlePhotoUpload}
                      />
                    </label>
                    <p className="text-[9px] text-zinc-500 font-sans mt-1 leading-normal">
                      Click to upload a direct PNG/JPG photo file or paste image URL below. Max size 1.5MB.
                    </p>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Or paste direct image URL (e.g. https://images.unsplash.com/...)"
                  value={(profilePicture || "").startsWith("data:image/") ? "" : (profilePicture || "")}
                  onChange={(e) => setProfilePicture(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-808 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-550 dark:text-zinc-50"
                />
              </div>

              {/* Save actions */}
              <div className="pt-4 flex items-center justify-end gap-2 border-t border-zinc-100 dark:border-zinc-900">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2 border border-zinc-250 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 font-semibold rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                >
                  Discard Changes
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-blue-650 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl text-xs shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {saving ? "Saving Record..." : "Confirm Save Information"}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* Real-Time Shift Override Modal */}
      {shiftChangeModalEmployee && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-4 animate-in zoom-in-95 duration-200 text-zinc-900 dark:text-white">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3 border-b border-zinc-100 dark:border-zinc-900">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
                  <Zap className="w-5 h-5 fill-amber-500" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold uppercase font-mono tracking-wider flex items-center gap-2">
                    Real-Time Shift Change / Override
                  </h3>
                  <p className="text-xs text-zinc-500 font-sans mt-0.5">
                    For <span className="font-bold text-zinc-900 dark:text-zinc-100">{shiftChangeModalEmployee.fullName}</span> ({shiftChangeModalEmployee.employeeNumber})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShiftChangeModalEmployee(null)}
                className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Date Selector & Status */}
            <div className="bg-zinc-50 dark:bg-zinc-900/60 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> TARGET DATE FOR OVERRIDE
                  </label>
                  <input
                    type="date"
                    value={overrideDate}
                    onChange={(e) => handleOverrideDateChange(e.target.value)}
                    className="text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold text-zinc-900 dark:text-white"
                  />
                </div>

                <div className="text-right">
                  <span className="text-[9px] font-mono text-zinc-400 uppercase block">Active Rule For This Date</span>
                  {shiftChangeModalEmployee.scheduleOverride?.date === overrideDate ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                      <Zap className="w-2.5 h-2.5 fill-amber-500" /> Active Override ({shiftChangeModalEmployee.scheduleOverride.workHourStart} – {shiftChangeModalEmployee.scheduleOverride.workHourEnd})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-medium text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800">
                      <Clock className="w-2.5 h-2.5" /> Normal Weekly Shift
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Shift Form Fields */}
            <div className="space-y-3">
              {/* Working or Rest Day */}
              <div className="flex items-center justify-between p-3 bg-zinc-50 dark:bg-zinc-900/40 rounded-xl border border-zinc-200 dark:border-zinc-800">
                <div>
                  <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block font-mono">
                    Shift Mode
                  </span>
                  <span className="text-[10px] text-zinc-500 font-sans">
                    {overrideIsRestDay ? "Employee is assigned as OFF / Rest Day for this date" : "Employee has active work shift"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setOverrideIsRestDay(!overrideIsRestDay)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all border cursor-pointer ${
                    overrideIsRestDay
                      ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700"
                      : "bg-emerald-600 text-white border-emerald-600"
                  }`}
                >
                  {overrideIsRestDay ? "Rest Day" : "Working Day"}
                </button>
              </div>

              {!overrideIsRestDay && (
                <>
                  {/* Quick Shift Presets */}
                  <div>
                    <label className="text-[10px] font-bold text-zinc-500 font-mono tracking-wider block mb-1">
                      QUICK SHIFT PRESETS (SEND TO NIGHT SHIFT OR MORNING)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideStart("22:00");
                          setOverrideEnd("07:00");
                          setOverrideRequiredHours(8);
                          setOverrideBreakDuration(60);
                          setOverrideReason("Sent to Night Shift (10:00 PM – 7:00 AM · +10% Night Diff)");
                        }}
                        className={`px-2 py-1.5 text-[10px] font-mono rounded-lg border text-center transition-all cursor-pointer ${
                          overrideStart === "22:00" && overrideEnd === "07:00"
                            ? "bg-indigo-600 text-white border-indigo-600 font-bold"
                            : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-400"
                        }`}
                      >
                        🌙 10:00 PM – 7:00 AM
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideStart("21:00");
                          setOverrideEnd("06:00");
                          setOverrideRequiredHours(8);
                          setOverrideBreakDuration(60);
                          setOverrideReason("Sent to Night Shift (9:00 PM – 6:00 AM · +10% Night Diff)");
                        }}
                        className={`px-2 py-1.5 text-[10px] font-mono rounded-lg border text-center transition-all cursor-pointer ${
                          overrideStart === "21:00" && overrideEnd === "06:00"
                            ? "bg-indigo-600 text-white border-indigo-600 font-bold"
                            : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-400"
                        }`}
                      >
                        🌙 9:00 PM – 6:00 AM
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideStart("06:00");
                          setOverrideEnd("15:00");
                          setOverrideRequiredHours(8);
                          setOverrideBreakDuration(60);
                          setOverrideReason("Morning Shift (6:00 AM – 3:00 PM)");
                        }}
                        className={`px-2 py-1.5 text-[10px] font-mono rounded-lg border text-center transition-all cursor-pointer ${
                          overrideStart === "06:00" && overrideEnd === "15:00"
                            ? "bg-amber-500 text-slate-950 border-amber-500 font-bold"
                            : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-amber-400"
                        }`}
                      >
                        ☀️ 6:00 AM – 3:00 PM
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideStart("09:00");
                          setOverrideEnd("18:00");
                          setOverrideRequiredHours(8);
                          setOverrideBreakDuration(60);
                          setOverrideReason("Morning Shift (9:00 AM – 6:00 PM)");
                        }}
                        className={`px-2 py-1.5 text-[10px] font-mono rounded-lg border text-center transition-all cursor-pointer ${
                          overrideStart === "09:00" && overrideEnd === "18:00"
                            ? "bg-amber-500 text-slate-950 border-amber-500 font-bold"
                            : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-amber-400"
                        }`}
                      >
                        ☀️ 9:00 AM – 6:00 PM
                      </button>
                    </div>
                  </div>
                  {getEmployeeShiftGroup(shiftChangeModalEmployee, settings) === "morning" && isQualifyingNightShift(overrideStart, overrideEnd) && (
                    <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-[11px] text-indigo-900 dark:text-indigo-200 font-semibold">
                      🌙 This Morning Shift employee will automatically receive <strong>10% Night Shift Differential pay</strong> for hours worked on this Night Shift date ({overrideDate}) without changing their Mon–Fri Morning schedule.
                    </div>
                  )}

                  {/* Shift Timing Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                        TIME IN (START)
                      </label>
                      <input
                        type="time"
                        required
                        value={overrideStart}
                        onChange={(e) => setOverrideStart(e.target.value)}
                        className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold text-zinc-900 dark:text-white"
                      />
                      <span className="text-[9px] font-mono text-amber-600 dark:text-amber-400 block font-semibold">
                        {formatTo12Hour(overrideStart)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                        TIME OUT (END)
                      </label>
                      <input
                        type="time"
                        required
                        value={overrideEnd}
                        onChange={(e) => setOverrideEnd(e.target.value)}
                        className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold text-zinc-900 dark:text-white"
                      />
                      <span className="text-[9px] font-mono text-amber-600 dark:text-amber-400 block font-semibold">
                        {formatTo12Hour(overrideEnd)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                        BREAK DURATION
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="180"
                          step="15"
                          value={overrideBreakDuration}
                          onChange={(e) => setOverrideBreakDuration(parseInt(e.target.value) || 0)}
                          className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <span className="text-[10px] text-zinc-400 font-mono">min</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                        REQ HOURS
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          max="24"
                          step="0.5"
                          value={overrideRequiredHours}
                          onChange={(e) => setOverrideRequiredHours(parseFloat(e.target.value) || 8)}
                          className="w-full text-xs px-2.5 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <span className="text-[10px] text-zinc-400 font-mono">hrs</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Override Note/Reason */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400 font-mono">
                  REASON / REMARKS FOR SHIFT CHANGE
                </label>
                <input
                  type="text"
                  placeholder="e.g. Client requested 11 PM start, emergency coverage, swap shift"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none text-zinc-900 dark:text-white placeholder:text-zinc-400"
                />
              </div>

              {/* Informative banner */}
              <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/40 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed font-sans space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                  Real-Time Application Guarantee
                </div>
                <p>
                  Applying this change immediately recomputes attendance, live portal displays, late penalties, regular hours, and overtime for this day. <strong>The weekly work schedule remains untouched</strong>, and original punch logs are preserved.
                </p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-3 flex items-center justify-between border-t border-zinc-100 dark:border-zinc-900">
              {shiftChangeModalEmployee.scheduleOverride?.date === overrideDate ? (
                <button
                  type="button"
                  onClick={handleClearShiftOverride}
                  disabled={savingOverride}
                  className="px-3 py-2 border border-red-250 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 text-xs font-mono font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Revert to Weekly Schedule
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShiftChangeModalEmployee(null)}
                  className="px-4 py-2 border border-zinc-250 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 font-semibold rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyShiftOverride}
                  disabled={savingOverride}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400 text-white font-bold rounded-xl text-xs shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 fill-white" />
                  {savingOverride ? "Applying Shift..." : "Apply Shift Change"}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Custom Confirmation Dialog */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-55 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-6 space-y-4 animate-in zoom-in-95 duration-200 text-zinc-900 dark:text-white">
            <h3 className="text-sm font-extrabold text-amber-500 uppercase tracking-wider font-mono flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500 animate-pulse" /> {confirmModal.title}
            </h3>
            <p className="text-xs text-zinc-650 dark:text-zinc-350 leading-relaxed font-sans">
              {confirmModal.message}
            </p>
            {confirmModal.requireCode && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-zinc-500 font-mono block">CONFIRMATION CODE REQUIRED</label>
                <input
                  type="text"
                  placeholder={confirmModal.placeholder}
                  value={confirmModal.codeValue || ""}
                  onChange={(e) => setConfirmModal(prev => ({ ...prev, codeValue: e.target.value }))}
                  className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none font-mono uppercase tracking-wider text-zinc-900 dark:text-white"
                />
              </div>
            )}
            <div className="flex justify-end gap-3 pt-2 font-mono">
              <button
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-zinc-900 dark:text-white rounded-lg text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => confirmModal.onConfirm(confirmModal.codeValue)}
                className="px-4 py-2 bg-red-650 hover:bg-red-700 text-white text-xs font-black uppercase rounded-xl transition-all cursor-pointer shadow-md shadow-red-500/15"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating System Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-55 max-w-sm bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 px-4 py-3.5 rounded-xl shadow-lg border border-zinc-850 dark:border-zinc-200 flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-5 duration-200">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold font-mono tracking-tight">{toastMessage}</span>
        </div>
      )}

      {/* Quick Birthday Modal for Employee Manager */}
      {quickBdayEmp && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-55">
          <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              🎂 Set Birthday: {quickBdayEmp.fullName}
            </h3>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Enter employee's date of birth. This will determine their official <strong>Birthday Week (Monday–Friday)</strong> for Birthday Leave approval.
            </p>
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold font-mono text-zinc-500 uppercase">DATE OF BIRTH (YYYY-MM-DD)</label>
              <input
                type="date"
                required
                value={quickBdayVal}
                onChange={(e) => setQuickBdayVal(e.target.value)}
                className="w-full text-sm px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500 text-zinc-900 dark:text-white"
              />
            </div>
            {quickBdayVal && (() => {
              const bInfo = getBirthdayWeekInfo(quickBdayVal);
              return bInfo.isValid ? (
                <div className="p-3 rounded-xl bg-pink-50 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-800/60 text-[11px] text-pink-700 dark:text-pink-300 font-mono space-y-0.5">
                  <p><strong>Birthday:</strong> {bInfo.birthdayFormatted}</p>
                  <p><strong>Birthday Week:</strong> Monday {bInfo.weekStartMondayStr} to Friday {bInfo.weekEndFridayStr}</p>
                </div>
              ) : null;
            })()}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setQuickBdayEmp(null);
                  setQuickBdayVal("");
                }}
                className="px-4 py-2 text-xs font-bold text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!quickBdayVal || isSavingQuickBday}
                onClick={async () => {
                  if (!quickBdayEmp?.id || !quickBdayVal) return;
                  setIsSavingQuickBday(true);
                  try {
                    await updateDoc(doc(db, "employees", quickBdayEmp.id), { birthday: quickBdayVal });
                    await addDoc(collection(db, "audit_logs"), {
                      user: "Admin",
                      action: "Updated Employee Birthday",
                      details: `Updated birthday for ${quickBdayEmp.fullName} (${quickBdayEmp.employeeNumber}) to ${quickBdayVal}.`,
                      timestamp: new Date().toISOString()
                    });
                    setQuickBdayEmp(null);
                    setQuickBdayVal("");
                    triggerToast(`Birthday saved for ${quickBdayEmp.fullName}`);
                    onRefresh();
                  } catch (err: any) {
                    alert("Failed to save birthday: " + err.message);
                  } finally {
                    setIsSavingQuickBday(false);
                  }
                }}
                className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white shadow-md cursor-pointer"
              >
                {isSavingQuickBday ? "Saving..." : "Save Birthday"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK ADD NAME-ONLY / FORMER STAFF MODAL */}
      {isQuickAddOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-zinc-900 dark:text-zinc-50">
                    Quick Add Staff (Name Only)
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Fast profile creation for 2025 historical attendance tracking
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickAddSubmit} className="p-6 space-y-4">
              <div>
                <label className="text-[10px] uppercase font-bold text-zinc-500 font-mono block mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder="e.g. Osborn B. Llanes"
                  className="w-full text-xs font-bold px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase font-bold text-zinc-500 font-mono block mb-1">
                    Historical Year
                  </label>
                  <select
                    value={quickYear}
                    onChange={(e) => setQuickYear(e.target.value)}
                    className="w-full text-xs font-semibold px-3 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none dark:text-zinc-100 font-mono"
                  >
                    <option value="2024">2024</option>
                    <option value="2025">2025</option>
                    <option value="2026">2026</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold text-zinc-500 font-mono block mb-1">
                    Monthly Salary (₱)
                  </label>
                  <input
                    type="number"
                    value={quickSalary}
                    onChange={(e) => setQuickSalary(e.target.value)}
                    className="w-full text-xs font-bold px-3 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none dark:text-zinc-100 font-mono text-emerald-600"
                    placeholder="15000"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-zinc-500 font-mono block mb-1">
                  Employment Status
                </label>
                <select
                  value={quickStatus}
                  onChange={(e) => setQuickStatus(e.target.value as any)}
                  className="w-full text-xs font-bold px-3 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none dark:text-zinc-100"
                >
                  <option value="Resigned">Former Employee (Resigned) - Hides from daily punch cards</option>
                  <option value="Active">Active Employee - Appears on daily punch cards</option>
                </select>
                <p className="text-[10px] text-zinc-400 mt-1">
                  {quickStatus === "Resigned" 
                    ? "✓ Won't appear on current 2026 daily check-in cards, but 2025 attendance & 13th month calculations work 100%."
                    : "• Will appear on active employee boards."}
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-850">
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingQuick || !quickName.trim()}
                  className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl shadow-md cursor-pointer transition-all"
                >
                  {isSubmittingQuick ? "Creating..." : "Create Profile Instantly"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EXTEND TRAINING TO 2 MONTHS (8 WEEKS) MODAL */}
      {extendModalEmployee && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-55 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-950 border border-orange-200 dark:border-orange-900/60 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-orange-50/70 dark:bg-orange-950/20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-zinc-900 dark:text-white">
                    Extend Training to 2 Months (8 Weeks)
                  </h3>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    {extendModalEmployee.fullName} (#{extendModalEmployee.employeeNumber})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExtendModalEmployee(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmExtendTraining} className="p-5 space-y-4">
              {(() => {
                const startStr = extendModalEmployee.trainingStartDate || extendModalEmployee.dateHired || getBusinessDate();
                const currentEnd = extendModalEmployee.trainingEndDate || computeTrainingEndDate(startStr, 1, "workdays");
                const extendedEnd = computeTrainingEndDate(startStr, 2, "workdays");
                return (
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Current (1 Mo / 4 Wks):</span>
                      <span className="font-bold text-zinc-800 dark:text-zinc-200">{startStr} → {currentEnd}</span>
                    </div>
                    <div className="flex justify-between text-orange-600 dark:text-orange-400">
                      <span>Extended (2 Mos / 8 Wks):</span>
                      <span className="font-extrabold">{startStr} → {extendedEnd}</span>
                    </div>
                    <div className="flex justify-between text-zinc-500 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                      <span>Compensation Policy:</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">Fixed ₱5,000/mo Allowance · No OT</span>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-zinc-500 font-mono uppercase">
                  Extension Reason / Learning Notes
                </label>
                <input
                  type="text"
                  value={extendReasonInput}
                  onChange={(e) => setExtendReasonInput(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-900">
                <button
                  type="button"
                  onClick={() => setExtendModalEmployee(null)}
                  className="px-4 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTrainingAction}
                  className="px-4 py-2 text-xs font-bold bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white rounded-xl shadow-sm cursor-pointer"
                >
                  {savingTrainingAction ? "Extending..." : "Confirm 2-Month Extension (8 Weeks)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GRADUATE TRAINEE TO NEW REGULAR EMPLOYEE MODAL */}
      {graduateModalEmployee && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-55 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-950 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-emerald-50/70 dark:bg-emerald-950/20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-zinc-900 dark:text-white">
                    Graduate Trainee to New Employee
                  </h3>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    {graduateModalEmployee.fullName} (#{graduateModalEmployee.employeeNumber})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGraduateModalEmployee(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmGraduateTrainee} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono uppercase">New Employment Type</label>
                  <select
                    value={gradEmploymentType}
                    onChange={(e) => setGradEmploymentType(e.target.value as any)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl font-mono font-bold dark:text-white"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono uppercase">Effective Date</label>
                  <input
                    type="date"
                    required
                    value={gradEffectiveDate}
                    onChange={(e) => setGradEffectiveDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl font-mono font-bold dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono uppercase">Basic / Mo (₱)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={gradSalary}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setGradSalary(val);
                      setGradOtRate(parseFloat(((val / 20) / 8).toFixed(2)));
                    }}
                    className="w-full text-xs px-2.5 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl font-mono font-bold text-right dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono uppercase">Allowance (₱)</label>
                  <input
                    type="number"
                    min="0"
                    value={gradAllowance}
                    onChange={(e) => setGradAllowance(parseFloat(e.target.value) || 0)}
                    className="w-full text-xs px-2.5 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl font-mono font-bold text-right dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 font-mono uppercase">OT Rate / Hr (₱)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={gradOtRate}
                    onChange={(e) => setGradOtRate(parseFloat(e.target.value) || 0)}
                    className="w-full text-xs px-2.5 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl font-mono font-bold text-right dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-zinc-500 font-mono uppercase">Transition Notes</label>
                <input
                  type="text"
                  value={gradNotes}
                  onChange={(e) => setGradNotes(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl dark:text-white"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                Past training cutoffs stay locked at Fixed ₱{(graduateModalEmployee.allowance || 5000).toLocaleString()}/mo Allowance & No OT via Rate History. New salary starts on <strong>{gradEffectiveDate}</strong>.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-900">
                <button
                  type="button"
                  onClick={() => setGraduateModalEmployee(null)}
                  className="px-4 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTrainingAction}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl shadow-sm cursor-pointer"
                >
                  {savingTrainingAction ? "Promoting..." : "Promote to New Employee"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
