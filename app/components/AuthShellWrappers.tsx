import Navbar from "./Navbar";
import Footer from "./Footer";
import { getCurrentUser } from "@/app/auth/actions";

export async function AuthNavbar() {
  const user = await getCurrentUser();
  return <Navbar initialUser={user} />;
}

export async function AuthFooter() {
  const user = await getCurrentUser();
  return <Footer user={user} />;
}
