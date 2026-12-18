import { handler, requireAdmin } from '@/lib/server/auth';
import { testMail } from '@/lib/server/mail';

export const maxDuration = 60;
export const POST = handler(async () => { await requireAdmin(); return await testMail(); });
