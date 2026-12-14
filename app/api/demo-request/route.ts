import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-admin';
import { sendRLTNLEmail } from '@/lib/transactional-email';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const fail = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });

const clean = (value: unknown) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] || character);

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) return fail('Invalid request origin.', 403);
    } catch { return fail('Invalid request origin.', 403); }
  }
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return fail('Please submit the demo request form.');
  }
  const length = Number(request.headers.get('content-length') || '0');
  if (length > 12000) return fail('Request is too long.', 413);

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 12000) return fail('Request is too long.', 413);
    body = JSON.parse(text);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('Invalid request.');
  } catch { return fail('Invalid request.'); }

  // Hidden field; respond normally without sending mail or writing spam.
  if (clean(body.website)) return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });

  // An access inquiry is only a contact request. It never provisions an Auth user,
  // generates an invitation, activates a registration, or changes memberships.
  const inquiryType = body.inquiryType === 'access' ? 'access' : 'demo';
  const accessRequest = inquiryType === 'access';
  const fullName = clean(body.fullName);
  const email = clean(body.email).toLowerCase();
  const phone = clean(body.phone);
  const preferredContact = clean(body.preferredContact) || 'either';
  const organizationName = clean(body.organizationName) || (accessRequest ? 'Not specified' : '');
  const organizationType = accessRequest ? 'other' : clean(body.organizationType);
  const roleTitle = clean(body.roleTitle);
  const teamCount = clean(body.teamCount);
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (accessRequest && (!['Athlete','Parent / Guardian','Advisor / Coach','Organization Admin','Other'].includes(roleTitle) || body.ageConfirmed !== true)) return fail('Choose your role and confirm you are at least 13 years old.');
  if (fullName.length < 2 || fullName.length > 100 ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      organizationName.length < 2 || organizationName.length > 150 ||
      !['travel_club', 'high_school', 'other'].includes(organizationType) ||
      phone.length > 30 || (phone && !/^[+0-9() .-]{7,30}$/.test(phone)) ||
      !['either','email','phone'].includes(preferredContact) || (preferredContact === 'phone' && !phone) ||
      roleTitle.length > 100 || (teamCount && !['1', '2-5', '6-10', '11+'].includes(teamCount)) ||
      message.length > 2000 || body.privacyAccepted !== true) {
    return fail('Please complete the required fields and accept the privacy notice.');
  }

  try {
    const admin = createAdminClient();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: limitError } = await admin.from('organization_demo_requests')
      .select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', since);
    if (limitError) throw limitError;
    if ((count || 0) >= 3) {
      return fail('We have already received your request. Please email us if you need to add anything.', 429);
    }

    const { data, error } = await admin.from('organization_demo_requests').insert({
      inquiry_type: inquiryType, full_name: fullName, email, phone: phone || null, preferred_contact: preferredContact, organization_name: organizationName,
      organization_type: organizationType, role_title: roleTitle || null,
      team_count: teamCount || null, message: message || null,
    }).select('id').single();
    if (error || !data) throw error || new Error('Could not save inquiry');

    // Durable DB storage is the source of truth. An email delivery failure must
    // never make a successfully saved request look like it was lost.
    try {
      const typeLabel = organizationType === 'travel_club' ? 'Travel / club' :
        organizationType === 'high_school' ? 'High school' : 'Other';
      const fields: [string, string][] = [
        ['Name', fullName], ['Email', email], ['Phone', phone || 'Not provided'],
        ['Preferred contact', preferredContact === 'either' ? 'No preference' : preferredContact], ['Organization', organizationName],
        ['Organization type', typeLabel], ['Role', roleTitle || 'Not specified'],
        ['Number of teams', teamCount || 'Not specified'], ['Message', message || 'None'],
      ];
      const heading = accessRequest ? 'New RLTNL Recruiting access request' : 'New RLTNL Recruiting demo request';
      const html = '<h2>' + heading + '</h2><table cellpadding="8" cellspacing="0">' +
        fields.map(([label, value]) => '<tr><td><strong>' + escapeHtml(label) +
          '</strong></td><td style="white-space:pre-wrap">' + escapeHtml(value) +
          '</td></tr>').join('') + '</table><p><a href="https://www.rltnl.com/platform-admin/inquiries?inquiry=' + encodeURIComponent(data.id) + '">Open inquiry in Platform Admin</a></p>' + (accessRequest ? '<p>No account or invitation has been created. Follow up with the requester before granting access.</p>' : '');
      await sendRLTNLEmail({
        to: process.env.RLTNL_DEMO_REQUEST_TO || 'bobwad01@gmail.com',
        subject: accessRequest ? 'RLTNL access request: ' + fullName.slice(0,80) : 'RLTNL demo request: ' + organizationName.slice(0, 80),
        ...(accessRequest ? {replyTo:email} : {}),
        html,
      });
      const {error:notificationUpdateError}=await admin.from('organization_demo_requests')
        .update({ notification_sent_at: new Date().toISOString() }).eq('id', data.id);
      if(notificationUpdateError)console.error('Inquiry notification status could not be saved:',notificationUpdateError.code);
    } catch (notificationError) {
      console.error('Demo request saved, notification unavailable:', notificationError);
    }

    return NextResponse.json({ ok: true }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Demo request storage unavailable:', error);
    return fail('We could not save your request right now. Please email us directly.', 503);
  }
}
