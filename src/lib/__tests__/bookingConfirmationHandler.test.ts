import { describe, expect, it, vi } from 'vitest';
import { describeFailure, handleConfirmation, type Deps } from '../../../supabase/functions/send-booking-confirmation-email/handler';

// The actual decision code with stand-in Auth/database/email adapters. No
// records are created and no email is delivered by these tests.
const ID = '12345678-1234-1234-1234-123456789012';
function setup(opts: { userId?: string; authError?: string; status?: string; ageMs?: number; send?: Deps['send'] } = {}) {
  const row = {
    id: ID, user_id: 'owner', email: 'client@example.test', status: opts.status ?? 'confirmed',
    created_at: new Date(Date.now() - (opts.ageMs ?? 60 * 60 * 1000)).toISOString(),
    requested_slot_at: '2026-11-20T10:00:00Z', duration_minutes: 50, appointment_id: 'meeting-1',
  };
  const logs: string[] = [];
  const send = vi.fn(opts.send ?? (async () => ({ sent: true as const })));
  const verifyUser = vi.fn(async () => (opts.userId ? { userId: opts.userId } : { errorCode: opts.authError ?? 'session_not_found' }));
  const deps: Deps = {
    now: () => Date.now(), log: (l) => logs.push(l),
    getRequest: async (id) => ({ row: id === ID ? row : null }),
    verifyUser, ownerLanguage: async () => 'en',
    ownerContext: async () => ({ specialistName: 'Specialist', timezone: 'Europe/Warsaw', duration: 50 }),
    send,
  };
  return { deps, row, send, verifyUser, logs };
}
const call = (f: ReturnType<typeof setup>, body: Record<string, unknown> = {}, auth: string | null = 'Bearer test-token') =>
  handleConfirmation(f.deps, auth, { requestId: ID, ...body });

describe('booking confirmation handler', () => {
  it('sends a delayed owner approval to the stored recipient with the same idempotency key', async () => {
    const f = setup({ userId: 'owner' });
    const res = await call(f, { email: 'attacker@example.test' });
    expect(res).toEqual({ status: 200, body: { sent: true } });
    expect(f.verifyUser).toHaveBeenCalledWith('test-token');
    expect(f.send).toHaveBeenCalledWith('booking-confirmation', 'client@example.test', expect.objectContaining({ idempotencyKey: `booking-confirm-${ID}` }));
  });
  it('lets the owner retry days later with the same key, so the provider can dedupe', async () => {
    const f = setup({ userId: 'owner', ageMs: 5 * 24 * 3600 * 1000 });
    await call(f); await call(f);
    expect(f.send.mock.calls.map((c) => c[2].idempotencyKey)).toEqual([`booking-confirm-${ID}`, `booking-confirm-${ID}`]);
  });
  it('refuses a different signed-in therapist without sending', async () => {
    const f = setup({ userId: 'other-owner' });
    expect((await call(f)).status).toBe(403);
    expect((await call(f, { email: 'attacker@example.test' })).status).toBe(409);
    expect(f.send).not.toHaveBeenCalled();
  });
  it('asks an owner whose sign-in cannot be verified to sign in again, and sends nothing', async () => {
    // The reported case: a fresh request, confirmed minutes later, from a tab whose sign-in had ended.
    const f = setup({ ageMs: 5 * 60 * 1000 });
    expect(await call(f)).toEqual({ status: 401, body: { error: 'owner_auth_required' } });
    expect(f.send).not.toHaveBeenCalled();
    expect(f.logs.join()).toContain('reason=owner_auth_required auth=session_not_found');
    expect(f.logs.join()).not.toMatch(/example\.test|test-token/);
  });
  it('keeps the public receipt: proof email inside ten minutes, pending status', async () => {
    const f = setup({ status: 'pending', ageMs: 60 * 1000 });
    expect((await call(f, { email: ' Client@Example.test' }, 'Bearer anon-key')).body).toEqual({ sent: true });
    expect(f.send).toHaveBeenCalledWith('booking-request-received', 'client@example.test', expect.objectContaining({ idempotencyKey: `booking-received-${ID}` }));
  });
  it('refuses a public caller with the wrong email, no email, or after ten minutes', async () => {
    const fresh = setup({ status: 'pending', ageMs: 60 * 1000 });
    expect((await call(fresh, { email: 'other@example.test' }, null)).status).toBe(409);
    expect((await call(fresh, {}, null)).status).toBe(401);
    const old = setup({ status: 'pending', ageMs: 11 * 60 * 1000 });
    expect((await call(old, { email: 'client@example.test' }, null)).status).toBe(409);
    expect(fresh.send).not.toHaveBeenCalled(); expect(old.send).not.toHaveBeenCalled();
  });
  it('still skips cancelled requests even for the owner', async () => {
    const f = setup({ userId: 'owner', status: 'cancelled_therapist' });
    expect((await call(f)).body).toEqual({ skipped: 'status' });
    expect(f.send).not.toHaveBeenCalled();
  });
  it('reports a suppressed recipient as not sent', async () => {
    const f = setup({ userId: 'owner', send: async () => ({ sent: false, reason: 'recipient_suppressed' }) });
    expect(await call(f)).toEqual({ status: 200, body: { sent: false, reason: 'recipient_suppressed' } });
  });
  it('reduces a provider rejection to codes, without its message', async () => {
    const f = setup({ userId: 'owner', send: async () => { throw Object.assign(new Error('rejected for client@example.test: quota'), { code: 'rate_limited', status: 429 }); } });
    const res = await call(f);
    expect(res).toEqual({ status: 502, body: { error: 'send_failed', code: 'rate_limited', providerStatus: 429 } });
    expect(JSON.stringify(res) + f.logs.join()).not.toContain('example.test');
  });
  it('hides unexpected error text', () => {
    expect(describeFailure(new Error('secret detail'))).toEqual({ status: 500, body: { error: 'internal_error' } });
    expect(describeFailure({ code: 'Has Spaces <b>', status: 400 })).toEqual({ status: 502, body: { error: 'send_failed', providerStatus: 400 } });
  });
});
