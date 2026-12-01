import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from './lib/supabase/proxy';

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/support/public/')) {
    const response = NextResponse.next();
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
