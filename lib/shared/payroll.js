// HR attendance + payroll engine (shared by browser and tests)
export const DEFAULT_PAYROLL = {
  shiftStart: '09:30', shiftHours: 9.5, fullDayHours: 7.5, halfDayHours: 3.5,
  graceMin: 10, otMinMinutes: 30, otMultiplier: 1,
  penaltyMode: 'late-minutes', penaltyMultiplier: 1, // BASIC — to be finalised
  weeklyOff: 'Sunday', leaveQuota: 12, monthDays: 'calendar', missingPunchAs: 'P',
};

export function timeToMin(t) {
  if (t === null || t === undefined) return null;
  if (typeof t === 'number') { // Excel time fraction
    if (t > 0 && t < 1) return Math.round(t * 1440);
    return null;
  }
  const s = String(t).trim();
  if (!s || s === '-' || s === '--') return null;
  const m = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?/);
  if (!m) return null;
  let h = Number(m[1]); const mi = Number(m[2]);
  if (m[3]) { const pm = /p/i.test(m[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  return h * 60 + mi;
}
export const minToTime = (m) => (m === null || m === undefined || m === '' ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayName = (iso) => DAY_NAMES[new Date(iso + 'T00:00:00Z').getUTCDay()];
export const monthDates = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
};

// Derive status from punches. Returns {status, hours, lateMin, otHours}
export function evalPunch(inMin, outMin, s = DEFAULT_PAYROLL, shiftStart) {
  const start = timeToMin(shiftStart || s.shiftStart);
  const lateMin = inMin !== null && start !== null ? Math.max(0, inMin - start - Number(s.graceMin || 0)) : 0;
  if (inMin === null && outMin === null) return { status: 'A', hours: 0, lateMin: 0, otHours: 0 };
  if (inMin === null || outMin === null || outMin <= inMin) return { status: 'MP', hours: 0, lateMin, otHours: 0 };
  const hours = +((outMin - inMin) / 60).toFixed(2);
  let status = 'A';
  if (hours >= Number(s.fullDayHours)) status = 'P';
  else if (hours >= Number(s.halfDayHours)) status = 'HD';
  const extra = (hours - Number(s.shiftHours)) * 60;
  const otHours = extra >= Number(s.otMinMinutes || 0) ? +(extra / 60).toFixed(2) : 0;
  return { status, hours, lateMin, otHours };
}

const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;

// Build one employee's payroll row for a month
export function computeRow({ emp, ym, att = [], leaves = [], holidays = [], loans = [], finalRows = [], settings = DEFAULT_PAYROLL, override = {} }) {
  const s = { ...DEFAULT_PAYROLL, ...settings };
  const dates = monthDates(ym);
  const monthDays = s.monthDays === '30' ? 30 : dates.length;
  const amap = new Map(att.map((a) => [a.date, a]));
  const hol = new Set(holidays.map((h) => h.date));
  const weekly = emp.weeklyOff || s.weeklyOff;
  const leaveDates = new Map();
  for (const l of leaves) {
    if (l.status === 'Rejected') continue;
    for (const d of dates) if (d >= l.from && d <= (l.to || l.from)) leaveDates.set(d, l);
  }
  let P = 0, HD = 0, A = 0, MP = 0, WO = 0, L = 0, lateMin = 0, lateDays = 0, ot = 0;
  for (const d of dates) {
    if (emp.joinDate && d < emp.joinDate) continue;
    const a = amap.get(d);
    const lv = leaveDates.get(d);
    let st = a?.status;
    if (!st || st === 'A') {
      if (lv && lv.type !== 'Unpaid') st = 'L';
      else if (hol.has(d)) st = 'H';
      else if (dayName(d) === weekly) st = 'WO';
      else st = 'A';
    }
    if (st === 'P') P++; else if (st === 'HD') HD++; else if (st === 'MP') MP++; else if (st === 'WO' || st === 'H') WO++; else if (st === 'L') L++; else A++;
    if (a?.lateMin > 0 && (st === 'P' || st === 'HD' || st === 'MP')) { lateMin += Number(a.lateMin); lateDays++; }
    if (a?.otHours) ot += Number(a.otHours);
  }
  const mpAs = s.missingPunchAs === 'HD' ? 0.5 : s.missingPunchAs === 'A' ? 0 : 1;
  const auto = {
    fullDays: P + HD * 0.5 + MP * mpAs, halfDays: HD, offDays: emp.paidWeeklyOff === false ? 0 : WO, paidLeave: L,
    otHours: r2(ot), lateHours: r2(lateMin / 60),
  };
  const v = { ...auto, ...Object.fromEntries(Object.entries(override).filter(([, x]) => x !== '' && x !== null && x !== undefined)) };
  const monthly = Number(emp.monthly || 0);
  const dailyWage = r2(monthly / monthDays);
  const hourly = r2(dailyWage / Number(s.shiftHours || 9.5));
  const paidDays = r2(Number(v.fullDays) + Number(v.offDays) + Number(v.paidLeave));
  const unpaidDays = r2(Math.max(0, monthDays - paidDays));
  const grossWages = r2(paidDays * dailyWage);
  const overtime = override.overtime !== undefined && override.overtime !== '' ? Number(override.overtime) : r2(Number(v.otHours) * hourly * Number(s.otMultiplier || 1));
  const penalties = override.penalties !== undefined && override.penalties !== '' ? Number(override.penalties) : r2(Number(v.lateHours) * hourly * Number(s.penaltyMultiplier || 1));
  // loans & advances
  const cutsBefore = (loanId) => finalRows.reduce((a, r) => a + Number(r.loanCuts?.[loanId] || 0), 0);
  let loanTotal = 0, loanPending = 0, loanCutAuto = 0, advanceAuto = 0;
  const loanCuts = {};
  for (const ln of loans) {
    if (ln.date && ln.date.slice(0, 7) > ym) continue;
    const pending = Number(ln.amount || 0) - cutsBefore(ln.id);
    loanTotal += Number(ln.amount || 0);
    if (pending <= 0) continue;
    loanPending += pending;
    const isAdv = ln.type !== 'Loan';
    const cut = isAdv && !Number(ln.monthlyCut) ? pending : Math.min(pending, Number(ln.monthlyCut || 0));
    loanCuts[ln.id] = cut;
    if (isAdv) advanceAuto += cut; else loanCutAuto += cut;
  }
  const loanCut = override.loanCut !== undefined && override.loanCut !== '' ? Number(override.loanCut) : r2(loanCutAuto);
  const advanceCut = override.advanceCut !== undefined && override.advanceCut !== '' ? Number(override.advanceCut) : r2(advanceAuto);
  const reward = Number(override.reward || 0), otherPlus = Number(override.otherPlus || 0);
  const secureFund = override.secureFund !== undefined && override.secureFund !== '' ? Number(override.secureFund) : Number(emp.secureFundMonthly || 0);
  const grossEarnings = r2(grossWages + overtime - penalties + reward + otherPlus);
  const toPay = r2(grossEarnings - loanCut - advanceCut - secureFund);
  // if overrides changed the cuts, scale per-loan cuts so repayment tracking stays right
  const autoSum = loanCutAuto + advanceAuto, manSum = loanCut + advanceCut;
  if (autoSum > 0 && Math.abs(autoSum - manSum) > 0.01) for (const k of Object.keys(loanCuts)) loanCuts[k] = r2((loanCuts[k] * manSum) / autoSum);
  return {
    empId: emp.empId, name: emp.name, department: emp.department, designation: emp.designation, monthly,
    monthDays, ...v, P, HD, A, MP, WO, L, lateDays, paidDays, unpaidDays, dailyWage, hourly, grossWages, overtime, penalties,
    reward, otherPlus, grossEarnings, loanCut, advanceCut, secureFund, toPay, loanTotal: r2(loanTotal), loanPendingAfter: r2(Math.max(0, loanPending - loanCut - advanceCut)), loanCuts, override,
    sfOpening: r2(Number(emp.sfOpening || 0) + finalRows.reduce((a, r) => a + Number(r.secureFund || 0), 0)),
  };
}
