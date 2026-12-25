import { NextResponse } from 'next/server';
import { customerFrom } from '../../../lib/customer';
import { settingsFor, saveSettings } from '../../../lib/realtor-store';
import { PROFESSIONS, PROFESSION_GROUPS, LANGUAGES } from '../../../lib/professions.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const login = () => NextResponse.json({ ok: false, error: 'login' }, { status: 401 });

// The account's professions and languages, plus the lists to pick from.
export async function GET(request) {
  const user = await customerFrom(request).catch(() => null);
  if (!user) return login();
  const groups = PROFESSION_GROUPS.map((g) => ({
    name: g,
    items: Object.entries(PROFESSIONS).filter(([, p]) => p[1] === g).map(([key, p]) => ({ key, label: p[0] })),
  })).filter((g) => g.items.length);
  return NextResponse.json({ ok: true, settings: await settingsFor(user), groups, languages: LANGUAGES });
}

export async function POST(request) {
  const user = await customerFrom(request).catch(() => null);
  if (!user) return login();
  let body = {};
  try {
    body = await request.json();
  } catch (e) {}
  try {
    const settings = await saveSettings(user, body.professions, body.languages);
    return NextResponse.json({ ok: true, settings });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String((e && e.message) || e) }, { status: 400 });
  }
}
