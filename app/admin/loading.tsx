export default function AdminLoading() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 pb-6">
        <div className="space-y-2">
          <div className="h-8 bg-gray-200 rounded-xl w-72 max-w-full" />
          <div className="h-4 bg-gray-100 rounded-lg w-96 max-w-full" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="h-9 bg-gray-200 rounded-xl w-36" />
          <div className="h-9 bg-gray-200 rounded-xl w-36" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white border border-gray-200 rounded-2xl p-5 h-36"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white border border-gray-200 rounded-2xl p-6 h-80" />
        <div className="bg-white border border-gray-200 rounded-2xl p-6 h-80" />
      </div>
    </div>
  );
}
