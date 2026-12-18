import { handler, requireAdmin } from '@/lib/server/auth';
import { chatCompletion, aiConfig } from '@/lib/server/ai';

export const POST = handler(async () => {
  await requireAdmin();
  const { model } = await aiConfig();
  const m = await chatCompletion({ messages: [{ role: 'user', content: 'Reply with just: OK' }], max_tokens: 5 });
  return { ok: true, model, reply: m.content };
});
