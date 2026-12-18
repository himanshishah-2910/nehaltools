'use client';
export const STATUS = {
  P: { label: 'Present', tone: 'green' }, HD: { label: 'Half day', tone: 'amber' }, A: { label: 'Absent', tone: '' },
  MP: { label: 'Missing punch', tone: 'red' }, L: { label: 'Leave', tone: 'violet' }, WO: { label: 'Weekly off', tone: 'blue' }, H: { label: 'Holiday', tone: 'blue' },
};
export const ymNow = () => new Date().toISOString().slice(0, 7);
export const monthLabel = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }).toUpperCase().replace(' ', '.');
