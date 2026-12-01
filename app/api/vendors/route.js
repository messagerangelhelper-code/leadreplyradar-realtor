import { NextResponse } from 'next/server';
import { customerFrom } from '../../../lib/customer';
import { listVendorRows, addVendor, removeVendor } from '../../../lib/realtor-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const login = () => NextResponse.json({ ok: false, error: 'login' }, { status: 401 });
const fail = (e, status = 500) => NextResponse.json({ ok: false, error: String((e && e.message) || e) }, { status });

// The realtor's title companies, lenders, lead sites and deal tools.
export async function GET(request) {
  const user = await customerFrom(request).catch(() => null);
  if (!user) return login();
  try {
    return NextResponse.json({ ok: true, domains: await listVendorRows(user) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(request) {
  const user = await customerFrom(request).catch(() => null);
  if (!user) return login();
  let body = {};
  try {
    body = await request.json();
  } catch (e) {}
  try {
    const domain = await addVendor(user, String(body.kind || ''), String(body.domain || ''));
    return NextResponse.json({ ok: true, domain });
  } catch (e) {
    return fail(e, 400);
  }
}

export async function DELETE(request) {
  const user = await customerFrom(request).catch(() => null);
  if (!user) return login();
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail('Missing id', 400);
  try {
    await removeVendor(user, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
