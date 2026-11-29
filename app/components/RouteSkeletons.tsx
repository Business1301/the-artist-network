import Navbar from "@/app/components/Navbar";

export function DirectoryCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-xs"
        >
          <div className="h-52 bg-gray-200" />
          <div className="p-6 space-y-3">
            <div className="h-5 bg-gray-200 rounded-lg w-2/3" />
            <div className="h-3.5 bg-gray-100 rounded-lg w-1/2" />
            <div className="h-3 bg-gray-100 rounded-lg w-full" />
            <div className="h-3 bg-gray-100 rounded-lg w-5/6" />
            <div className="pt-2 flex justify-between items-center">
              <div className="h-6 bg-gray-100 rounded-lg w-24" />
              <div className="h-8 bg-purple-100 rounded-xl w-28" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageWithNavbarSkeleton({
  variant = "grid",
}: {
  variant?: "grid" | "profile" | "dashboard" | "form";
}) {
  return (
    <>
      <Navbar initialUser={null} />
      <main className="min-h-screen bg-gray-50 pt-24 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
          {variant === "grid" && (
            <>
              <div className="max-w-2xl mx-auto text-center mb-10 space-y-3">
                <div className="h-8 bg-gray-200 rounded-xl w-64 mx-auto" />
                <div className="h-4 bg-gray-100 rounded-lg w-96 max-w-full mx-auto" />
              </div>
              <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-8 h-16" />
              <DirectoryCardsSkeleton />
            </>
          )}

          {variant === "profile" && (
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="bg-white rounded-3xl border border-gray-200 overflow-hidden">
                <div className="h-48 sm:h-64 bg-gray-200" />
                <div className="p-6 sm:p-8 flex flex-col sm:flex-row gap-5 items-start">
                  <div className="w-24 h-24 rounded-2xl bg-gray-200 shrink-0 -mt-14 border-4 border-white" />
                  <div className="flex-1 space-y-3 w-full">
                    <div className="h-7 bg-gray-200 rounded-lg w-56" />
                    <div className="h-4 bg-gray-100 rounded-lg w-40" />
                    <div className="h-3.5 bg-gray-100 rounded-lg w-full max-w-xl" />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 bg-white rounded-3xl border border-gray-200 p-6 h-72" />
                <div className="bg-white rounded-3xl border border-gray-200 p-6 h-72" />
              </div>
            </div>
          )}

          {variant === "dashboard" && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8">
                <div className="h-7 bg-gray-200 rounded-xl w-64 mb-2" />
                <div className="h-4 bg-gray-100 rounded-lg w-80 max-w-full" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="bg-white rounded-2xl border border-gray-200 p-6 h-28"
                  />
                ))}
              </div>
              <div className="bg-white rounded-3xl border border-gray-200 p-6 h-80" />
            </div>
          )}

          {variant === "form" && (
            <div className="max-w-md mx-auto bg-white rounded-3xl border border-gray-200 p-8 space-y-4">
              <div className="h-7 bg-gray-200 rounded-lg w-44 mx-auto" />
              <div className="h-4 bg-gray-100 rounded-lg w-56 mx-auto" />
              <div className="h-11 bg-gray-100 rounded-xl w-full mt-4" />
              <div className="h-11 bg-gray-100 rounded-xl w-full" />
              <div className="h-11 bg-purple-100 rounded-xl w-full" />
            </div>
          )}
        </div>
      </main>
    </>
  );
}

export function DashboardPanelSkeleton() {
  return (
    <main className="min-h-screen bg-gray-50 pt-24 pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse space-y-6">
        <div className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8">
          <div className="h-7 bg-gray-200 rounded-xl w-64 mb-2" />
          <div className="h-4 bg-gray-100 rounded-lg w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-gray-200 p-6 h-28"
            />
          ))}
        </div>
        <div className="bg-white rounded-3xl border border-gray-200 p-6 h-80" />
      </div>
    </main>
  );
}
