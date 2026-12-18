import { toISO } from './format';
import { timeToMin, evalPunch } from './payroll';

const clean = (v) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());

// Biometric dump: Employee ID, Employee Name, Department, Designation, Date, Day, Punch In, Punch Out, Total Working Hours, Total Break, Status
export function parseBiometric(rows, settings, empMap = new Map()) {
  const h = rows.findIndex((r) => r.some((c) => /employee\s*id/i.test(String(c || ''))));
  if (h < 0) return { employees: [], attendance: [] };
  const hdr = rows[h].map((c) => clean(c).toLowerCase());
  const ix = (re) => hdr.findIndex((c) => re.test(c));
  const c = { id: ix(/employee\s*id/), name: ix(/name/), dept: ix(/department/), desig: ix(/designation/), date: ix(/^date/), in: ix(/punch\s*in|in\s*time/), out: ix(/punch\s*out|out\s*time/), status: ix(/status/) };
  const employees = new Map();
  const attendance = [];
  for (const r of rows.slice(h + 1)) {
    const empId = clean(r[c.id]).replace(/\.0$/, '');
    const date = toISO(r[c.date]);
    if (!empId || !date) continue;
    if (!employees.has(empId)) employees.set(empId, { empId, name: clean(r[c.name]), department: clean(r[c.dept]), designation: clean(r[c.desig]) });
    const inMin = timeToMin(r[c.in]);
    const outMin = timeToMin(r[c.out]);
    const ev = evalPunch(inMin, outMin, settings, empMap.get(empId)?.shiftStart);
    attendance.push({ key: `${empId}|${date}`, empId, name: clean(r[c.name]), date, inMin, outMin, ...ev, deviceStatus: clean(r[c.status]), manual: false });
  }
  return { employees: [...employees.values()], attendance };
}

// Salary calculation sheet → employee master (monthly salary = daily wage x 30)
export function parseSalarySheet(rows) {
  const h = rows.findIndex((r) => r.some((c) => /daily\s*wage/i.test(String(c || ''))));
  if (h < 0) return [];
  const hdr = rows[h].map((c) => clean(c).toLowerCase());
  const ix = (re) => hdr.findIndex((c) => re.test(c));
  const c = { id: ix(/employee\s*id/), name: ix(/employee\s*name/), dept: ix(/department/), desig: ix(/designation/), wage: ix(/daily\s*wage/), off: ix(/off\s*days/) };
  const out = [];
  for (const r of rows.slice(h + 1)) {
    const empId = clean(r[c.id]).replace(/\.0$/, '');
    if (!empId || !clean(r[c.name])) continue;
    const wage = Number(r[c.wage]) || 0;
    out.push({ empId, name: clean(r[c.name]), department: clean(r[c.dept]), designation: clean(r[c.desig]), monthly: Math.round(wage * 30), paidWeeklyOff: Number(r[c.off]) > 0, active: true });
  }
  return out;
}
