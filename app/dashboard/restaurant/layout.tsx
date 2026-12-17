import { requireBusiness } from "@/lib/auth/business";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";

/**
 * Server-side layout guard for all /dashboard/restaurant routes.
 * Next.js executes this before rendering any child segment under
 * /dashboard/restaurant/* so unauthenticated or non-business users are
 * blocked at the layout boundary and Navbar/Footer receive the verified
 * business user immediately without fallback auth round-trips.
 */
export const instant = false;

export default async function RestaurantDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const verifiedBusiness = await requireBusiness();

  return (
    <>
      <Navbar initialUser={verifiedBusiness} />
      {children}
      <Footer user={verifiedBusiness} />
    </>
  );
}

