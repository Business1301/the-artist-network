import Navbar from "./Navbar";
import Footer from "./Footer";
import { getCurrentUserWithStatus } from "@/app/auth/actions";

export async function AuthNavbar() {
  const { user, status } = await getCurrentUserWithStatus();
  return <Navbar initialUser={user} initialAuthStatus={status} />;
}

export async function AuthFooter() {
  const { user, status } = await getCurrentUserWithStatus();
  return <Footer user={user} authStatus={status} />;
}
