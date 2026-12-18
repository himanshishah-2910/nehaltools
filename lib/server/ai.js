import { getSetting } from './db';
import { HttpError } from './auth';

export async function aiConfig() {
  const key = await getSetting('openai_key', '');
  const model = (await getSetting('ai_model', 'gpt-4o-mini')) || 'gpt-4o-mini';
  return { key, model };
}

export async function chatCompletion({ messages, tools, json = false, temperature = 0.2, max_tokens = 2000 }) {
  const { key, model } = await aiConfig();
  if (!key) throw new HttpError(400, 'OpenAI API key is not set. Admin → Integrations.');
  const body = { model, messages, temperature, max_tokens };
  if (tools) body.tools = tools;
  if (json) body.response_format = { type: 'json_object' };
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, 'OpenAI error: ' + (data.error?.message || r.status));
  return data.choices[0].message;
}

export async function aiJson(system, user, max_tokens = 3000) {
  const msg = await chatCompletion({
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    json: true,
    max_tokens,
  });
  try {
    return JSON.parse(msg.content);
  } catch {
    throw new HttpError(502, 'AI returned an unreadable answer, please try again');
  }
}
