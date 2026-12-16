import Navbar from "./Navbar";
import Footer from "./Footer";
import { getCurrentUserWithStatus } from "@/app/auth/actions";
import { hasSupabaseAuthCookie } from "@/lib/supabase/authCache";

export async function AuthNavbar() {
  const { user, status } = await getCurrentUserWithStatus();
  return <Navbar initialUser={user} initialAuthStatus={status} />;
}

/**
 * Non-blocking public shell navbar.
 * Checks only local auth cookie presence (~0.05ms, 0 network requests) so
 * public SSR/navigation never waits on remote Supabase auth verification.
 */
export async function PublicNavbar() {
  const hasCookie = await hasSupabaseAuthCookie();
  if (!hasCookie) {
    return <Navbar initialUser={null} initialAuthStatus="unauthenticated" />;
  }
  return <Navbar initialUser={undefined} initialAuthStatus="loading" />;
}

export async function AuthFooter() {
  const { user, status } = await getCurrentUserWithStatus();
  return <Footer user={user} authStatus={status} />;
}
