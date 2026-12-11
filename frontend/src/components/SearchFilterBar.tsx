import { MapPin, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { EventSearchParams } from '../types/api';

const CATEGORY_PRESETS = ['concert', 'conference', 'sports', 'theatre'] as const;

interface SearchFilterBarProps {
  onSearch: (params: EventSearchParams) => void;
  onClear: () => void;
  isLoading?: boolean;
}

export function SearchFilterBar({ onSearch, onClear, isLoading = false }: SearchFilterBarProps) {
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [includePast, setIncludePast] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  function buildParams(overrides: Partial<EventSearchParams> = {}): EventSearchParams {
    return {
      name,
      venue,
      category,
      startDate,
      endDate,
      minPrice,
      maxPrice,
      includePast,
      ...overrides
    };
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSearch(buildParams());
  }

  function handleCategoryPill(preset: string) {
    const nextCategory = category.toLowerCase() === preset ? '' : preset;
    setCategory(nextCategory);
  }

  function handleReset() {
    setName('');
    setVenue('');
    setCategory('');
    setStartDate('');
    setEndDate('');
    setMinPrice('');
    setMaxPrice('');
    setIncludePast(false);
    onClear();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="grid gap-3 md:grid-cols-12">
        <div className="md:col-span-4">
          <label htmlFor="search-name" className="block text-xs font-semibold text-slate-600">
            Event Name
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="search-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Concert, symphony, summit..."
              className="block w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="md:col-span-4">
          <label htmlFor="search-venue" className="block text-xs font-semibold text-slate-600">
            Venue
          </label>
          <div className="relative mt-1">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="search-venue"
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Mumbai, Bengaluru, NCPA..."
              className="block w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="md:col-span-4">
          <label htmlFor="search-category" className="block text-xs font-semibold text-slate-600">
            Category
          </label>
          <input
            id="search-category"
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="All categories or type custom..."
            className="mt-1 block w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              category === ''
                ? 'bg-slate-900 text-white'
                : 'border border-stone-200 bg-stone-50 text-slate-600 hover:bg-stone-100'
            }`}
          >
            All
          </button>
          {CATEGORY_PRESETS.map((preset) => {
            const active = category.toLowerCase() === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => handleCategoryPill(preset)}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-stone-200 bg-stone-50 text-slate-600 hover:border-indigo-200 hover:text-indigo-700'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-stone-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showAdvanced ? 'Hide Date & Price' : 'Date & Price'}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includePast}
              onChange={(e) => setIncludePast(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-stone-300 text-indigo-600 focus:ring-indigo-500"
            />
            Show Past Events
          </label>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-stone-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear
          </button>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Search className="h-3.5 w-3.5" />
            Apply Filters
          </button>
        </div>
      </div>

      {showAdvanced && (
        <div className="mt-4 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-start-date" className="block text-xs font-semibold text-slate-600">
              From Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="filter-end-date" className="block text-xs font-semibold text-slate-600">
              To Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="filter-min-price" className="block text-xs font-semibold text-slate-600">
              Min Price (₹)
            </label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              step="1"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="0"
              className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label htmlFor="filter-max-price" className="block text-xs font-semibold text-slate-600">
              Max Price (₹)
            </label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              step="1"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="5000"
              className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>
        </div>
      )}
    </form>
  );
}
