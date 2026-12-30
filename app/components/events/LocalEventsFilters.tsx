"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LOCAL_EVENT_CATEGORIES } from "@/lib/events/types";

interface LocalEventsFiltersProps {
  initialView: "upcoming" | "past";
  initialQuery: string;
  initialCity: string;
  initialCategory: string;
  initialDate: string;
  cities: string[];
  categories: string[];
}

export default function LocalEventsFilters({
  initialView,
  initialQuery,
  initialCity,
  initialCategory,
  initialDate,
  cities,
  categories,
}: LocalEventsFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [view, setView] = useState<"upcoming" | "past">(initialView);
  const [query, setQuery] = useState(initialQuery);
  const [city, setCity] = useState(initialCity);
  const [category, setCategory] = useState(initialCategory);
  const [date, setDate] = useState(initialDate);

  const mergedCategories = Array.from(
    new Set<string>([...LOCAL_EVENT_CATEGORIES, ...categories])
  );

  const applyParams = (next: {
    view?: "upcoming" | "past";
    query?: string;
    city?: string;
    category?: string;
    date?: string;
  }) => {
    const resolvedView = next.view ?? view;
    const resolvedQuery = next.query !== undefined ? next.query : query;
    const resolvedCity = next.city !== undefined ? next.city : city;
    const resolvedCategory =
      next.category !== undefined ? next.category : category;
    const resolvedDate = next.date !== undefined ? next.date : date;

    const params = new URLSearchParams();
    if (resolvedView === "past") params.set("view", "past");
    if (resolvedQuery.trim()) params.set("q", resolvedQuery.trim());
    if (resolvedCity.trim()) params.set("city", resolvedCity.trim());
    if (resolvedCategory.trim()) params.set("category", resolvedCategory.trim());
    if (resolvedDate.trim()) params.set("date", resolvedDate.trim());

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/local-events?${qs}` : "/local-events");
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applyParams({});
  };

  const handleReset = () => {
    setQuery("");
    setCity("");
    setCategory("");
    setDate("");
    startTransition(() => {
      router.push(view === "past" ? "/local-events?view=past" : "/local-events");
    });
  };

  const hasFilters = !!(query.trim() || city.trim() || category.trim() || date.trim());

  return (
    <div className="bg-white rounded-3xl border border-gray-200 shadow-xs p-4 sm:p-5 mb-8 space-y-4">
      {/* Upcoming / Past View Tabs + Loading Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3.5">
        <div
          role="tablist"
          aria-label="Event timing view"
          className="inline-flex rounded-xl bg-gray-100 p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "upcoming"}
            onClick={() => {
              setView("upcoming");
              applyParams({ view: "upcoming" });
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              view === "upcoming"
                ? "bg-white text-purple-700 shadow-2xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Upcoming Events
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "past"}
            onClick={() => {
              setView("past");
              applyParams({ view: "past" });
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              view === "past"
                ? "bg-white text-purple-700 shadow-2xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Past Events
          </button>
        </div>

        <div className="flex items-center gap-3">
          {isPending && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700">
              <span className="w-3.5 h-3.5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
              Updating events...
            </span>
          )}
          {hasFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
            >
              Clear filters ✕
            </button>
          )}
        </div>
      </div>

      {/* Filter Controls */}
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
      >
        {/* Search Bar */}
        <div className="lg:col-span-4">
          <label
            htmlFor="local-events-search"
            className="block text-[11px] font-bold text-gray-600 mb-1"
          >
            Search event, venue or city
          </label>
          <input
            id="local-events-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Acoustic Night, Mumbai, Café..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-xs sm:text-sm text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:outline-none"
          />
        </div>

        {/* City */}
        <div className="lg:col-span-2">
          <label
            htmlFor="local-events-city"
            className="block text-[11px] font-bold text-gray-600 mb-1"
          >
            City
          </label>
          <select
            id="local-events-city"
            value={city}
            onChange={(e) => {
              const nextCity = e.target.value;
              setCity(nextCity);
              applyParams({ city: nextCity });
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
          >
            <option value="">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Event Category */}
        <div className="lg:col-span-3">
          <label
            htmlFor="local-events-category"
            className="block text-[11px] font-bold text-gray-600 mb-1"
          >
            Category
          </label>
          <select
            id="local-events-category"
            value={category}
            onChange={(e) => {
              const nextCat = e.target.value;
              setCategory(nextCat);
              applyParams({ category: nextCat });
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-white border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
          >
            <option value="">All Categories</option>
            {mergedCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Date Filter */}
        <div className="lg:col-span-2">
          <label
            htmlFor="local-events-date"
            className="block text-[11px] font-bold text-gray-600 mb-1"
          >
            Date
          </label>
          <input
            id="local-events-date"
            type="date"
            value={date}
            onChange={(e) => {
              const nextDate = e.target.value;
              setDate(nextDate);
              applyParams({ date: nextDate });
            }}
            className="w-full px-3 py-2 rounded-xl bg-white border border-gray-300 text-xs sm:text-sm text-gray-900 focus:border-purple-600 focus:outline-none"
          />
        </div>

        {/* Apply Search Button */}
        <div className="lg:col-span-1">
          <button
            type="submit"
            disabled={isPending}
            className="w-full py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            Go
          </button>
        </div>
      </form>
    </div>
  );
}
