import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_PATHS = ['/login', '/otp', '/auth/callback', '/privacy', '/terms'];
const ONBOARDING_PATHS = ['/onboarding'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Read auth state from cookie (set by client after login)
  const accessToken = request.cookies.get('wealthos-access-token')?.value;
  const hasProfile = request.cookies.get('wealthos-has-profile')?.value === 'true';

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const isOnboarding = ONBOARDING_PATHS.some((p) => pathname.startsWith(p));
  const isDashboard = pathname.startsWith('/dashboard') || pathname === '/';

  // Unauthenticated → login
  if (!accessToken && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Authenticated but no profile → onboarding
  if (accessToken && !hasProfile && !isOnboarding && !isPublic) {
    return NextResponse.redirect(new URL('/onboarding/step-1', request.url));
  }

  // Authenticated with profile, hitting auth pages → dashboard
  if (accessToken && hasProfile && (isPublic || isOnboarding)) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // Authenticated but no profile, at root → onboarding
  if (accessToken && !hasProfile && isDashboard) {
    return NextResponse.redirect(new URL('/onboarding/step-1', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/).*)',
  ],
};
