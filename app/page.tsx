import { Suspense } from "react";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import ArtistCategories from "./components/ArtistCategories";
import FeaturedArtists from "./components/FeaturedArtists";
import HowItWorks from "./components/HowItWorks";
import DashboardShowcase from "./components/DashboardShowcase";
import OpportunitiesTeaser from "./components/OpportunitiesTeaser";
import ForBusinesses from "./components/ForBusinesses";
import ArtistCTA from "./components/ArtistCTA";
import Footer from "./components/Footer";
import { PublicNavbar } from "./components/AuthShellWrappers";
import { getCurrentUser } from "./auth/actions";
import { getCurrentArtistStatus } from "@/lib/data/artists";
import { hasSupabaseAuthCookie } from "@/lib/supabase/authCache";

async function HomeAuthCTA() {
  if (!(await hasSupabaseAuthCookie())) {
    return <ArtistCTA user={null} artistStatus={null} />;
  }
  const currentUser = await getCurrentUser();
  const artistStatus =
    currentUser?.role === "artist"
      ? await getCurrentArtistStatus(currentUser.id)
      : null;
  return <ArtistCTA user={currentUser} artistStatus={artistStatus} />;
}

export default function HomePage() {
  return (
    <>
      {/* 1. Navigation */}
      <Suspense fallback={<Navbar fallbackMode />}>
        <PublicNavbar />
      </Suspense>

      <main className="flex-1">
        {/* 2 & 3. Hero and Search */}
        <Hero fallbackMode />

        {/* 4. Browse Categories */}
        <ArtistCategories />

        {/* 5. Featured Artists (cached public catalog) */}
        <FeaturedArtists />

        {/* 6. How It Works (For Clients & For Artists) */}
        <HowItWorks />

        {/* Interactive Dashboard Showcase for Artists & Restaurants */}
        <DashboardShowcase fallbackMode />

        {/* 7. Opportunities Teaser */}
        <OpportunitiesTeaser />

        {/* 8. For Businesses & Event Organizers */}
        <ForBusinesses fallbackMode />

        {/* 9. Artist Call to Action */}
        <Suspense fallback={<ArtistCTA user={null} artistStatus={null} />}>
          <HomeAuthCTA />
        </Suspense>
      </main>

      {/* 10. Footer */}
      <Footer fallbackMode />
    </>
  );
}
