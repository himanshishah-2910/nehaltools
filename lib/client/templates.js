'use client';
import { rec } from './api';
import { DEFAULT_TEMPLATES } from '@/lib/shared/receivables';

// Loads mail templates for a module; seeds defaults on first use
export async function loadTemplates(module) {
  let all = await rec.list('mail_templates');
  const missing = DEFAULT_TEMPLATES.filter((d) => !all.some((t) => t.key === d.key));
  if (missing.length) {
    await rec.bulk('mail_templates', missing);
    all = await rec.list('mail_templates');
  }
  return all.filter((t) => t.module === module);
}
