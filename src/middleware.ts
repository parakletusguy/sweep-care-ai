import { NextResponse, type NextRequest } from 'next/server';
import { assessmentCodePath, assessmentJoinPath } from './lib/rsu-pilot/collection-link';
import { surveyHostSettings } from './lib/rsu-pilot/survey-host';
import { updateSession } from './lib/supabase/proxy';

const surveyHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};
const reference = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const surveyPage = new RegExp(`^/(?:wellbeing-check/take|support/public)/${reference}$`, 'i');
const surveySubmission = new RegExp(`^/wellbeing-check/take/${reference}/submission$`, 'i');

function surveyOnlyResponse(request: NextRequest, origin: string | null) {
  const expected = origin ? new URL(origin) : null;
  // NextURL normalizes loopback hostnames. Compare the actual request authority.
  if (!expected || request.headers.get('host')?.toLowerCase() !== expected.host || request.nextUrl.protocol !== expected.protocol) {
    return new NextResponse(null, { status: 404, headers: surveyHeaders });
  }
  const { pathname } = request.nextUrl;
  const read = request.method === 'GET' || request.method === 'HEAD';
  if (read && pathname === '/robots.txt') {
    return new NextResponse(request.method === 'HEAD' ? null : 'User-agent: *\nDisallow: /\n', {
      headers: { ...surveyHeaders, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  const allowed = read ? pathname === '/' || pathname === assessmentJoinPath || surveyPage.test(pathname)
    : request.method === 'POST' && (pathname === assessmentCodePath || surveySubmission.test(pathname));
  if (!allowed) return new NextResponse(null, { status: 404, headers: surveyHeaders });

  const headers = new Headers(request.headers);
  headers.delete('cookie');
  headers.delete('authorization');
  return NextResponse.next({ request: { headers }, headers: surveyHeaders });
}

export async function middleware(request: NextRequest) {
  const surveyHost = surveyHostSettings();
  if (surveyHost.surveyOnly) return surveyOnlyResponse(request, surveyHost.origin);
  const { pathname } = request.nextUrl;
  const assessment = pathname === assessmentJoinPath || pathname === assessmentCodePath || pathname.startsWith('/wellbeing-check/take/');
  if (surveyHost.separate && assessment) return new NextResponse(null, { status: 404, headers: surveyHeaders });
  if (assessment || pathname.startsWith('/senate-pulse/')) {
    const response = NextResponse.next();
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return response;
  }
  if (request.nextUrl.pathname.startsWith('/support/public/')) {
    const response = NextResponse.next();
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  }
  if (pathname === '/_next/image' || pathname === '/favicon.ico' || /\.(?:svg|png|jpg|jpeg|gif|webp)$/.test(pathname)) {
    return NextResponse.next();
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static/).*)',
  ],
};
