"use client";

import Link from "next/link";
import type { CurrentUser } from "@/app/auth/actions";
import { useAuthSession } from "@/lib/auth/sessionContext";

interface RoleActionLinkProps {
  serverUser?: CurrentUser | null;
  fallbackMode?: boolean;
  variant: "hero" | "businesses";
}

export default function RoleActionLink({
  serverUser,
  fallbackMode = false,
  variant,
}: RoleActionLinkProps) {
  const sessionCtx = useAuthSession();
  const user =
    serverUser !== undefined
      ? serverUser
      : fallbackMode
        ? sessionCtx?.user ?? null
        : null;

  if (variant === "hero") {
    const className =
      "w-full sm:w-auto px-8 py-4 bg-white/10 backdrop-blur-sm border border-white/30 text-white font-bold text-base rounded-full hover:bg-white/20 hover:scale-105 transition-all inline-block";

    if (!user) {
      return (
        <Link href="/signup" prefetch={false} className={className}>
          Join as an Artist
        </Link>
      );
    }
    if (user.role === "artist") {
      return (
        <Link href="/dashboard/artist" prefetch={false} className={className}>
          Artist Dashboard
        </Link>
      );
    }
    if (user.role === "business") {
      return (
        <Link href="/dashboard/restaurant" prefetch={false} className={className}>
          Business Dashboard
        </Link>
      );
    }
    if (user.role === "individual") {
      return (
        <Link href="/dashboard/client" prefetch={false} className={className}>
          My Enquiries
        </Link>
      );
    }
    return (
      <Link href="/admin" prefetch={false} className={className}>
        Admin Dashboard
      </Link>
    );
  }

  // variant === "businesses"
  const bizClass =
    "px-7 py-3.5 border border-white/30 text-white font-bold rounded-full hover:bg-white/10 transition-all text-sm text-center";

  if (!user) {
    return (
      <Link href="/signup?role=business" prefetch={false} className={bizClass}>
        Register as Venue
      </Link>
    );
  }
  if (user.role === "business") {
    return (
      <Link href="/dashboard/restaurant" prefetch={false} className={bizClass}>
        Venue Dashboard
      </Link>
    );
  }
  if (user.role === "artist") {
    return (
      <Link href="/dashboard/artist" prefetch={false} className={bizClass}>
        Artist Dashboard
      </Link>
    );
  }
  if (user.role === "individual") {
    return (
      <Link href="/dashboard/client" prefetch={false} className={bizClass}>
        My Enquiries
      </Link>
    );
  }
  return (
    <Link href="/admin" prefetch={false} className={bizClass}>
      Admin Dashboard
    </Link>
  );
}
