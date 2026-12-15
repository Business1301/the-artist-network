import { requireAdmin } from "@/lib/auth/admin";
import AdminNavbar from "@/app/components/AdminNavbar";
import { AuthSessionSync } from "@/lib/auth/sessionContext";

export const instant = false;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Server-side authorization gate across all /admin child routes
  const admin = await requireAdmin();

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col font-sans antialiased">
      <AuthSessionSync
        user={{
          id: admin.id,
          email: admin.email,
          role: "admin",
          fullName: admin.fullName,
        }}
        status="authenticated"
      />
      <AdminNavbar adminName={admin.fullName} adminEmail={admin.email} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
      <footer className="border-t border-gray-200 bg-white py-6 text-center text-xs text-gray-500">
        The Artist Network &bull; Platform Management &bull; Owner-Only Administration
      </footer>
    </div>
  );
}

