import React from 'react';
import { motion } from 'motion/react';
import { Layers, Search } from 'lucide-react';
import { PlugSortBy } from '../lib/format';

export function RoomFilter({
  rooms,
  selectedRoom,
  onSelectRoom,
  sortBy,
  onChangeSort,
  searchQuery,
  onChangeSearch,
  groupByRoom,
  onToggleGroupByRoom,
}: {
  rooms: string[];
  selectedRoom: string;
  onSelectRoom: (room: string) => void;
  sortBy: PlugSortBy;
  onChangeSort: (sort: PlugSortBy) => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  groupByRoom: boolean;
  onToggleGroupByRoom: () => void;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Single Glass Segmented Control with sliding highlight */}
      <div
        role="group"
        aria-label="Filter devices by room"
        className="glass-l2 inline-flex items-center gap-1 p-1 rounded-full overflow-x-auto max-w-full"
      >
        {rooms.map((room) => {
          const active = selectedRoom === room;
          return (
            <button
              key={room}
              type="button"
              onClick={() => onSelectRoom(room)}
              className={`relative min-h-[34px] px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active ? 'text-[var(--text-1)]' : 'text-[var(--text-2)] hover:text-[var(--text-1)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="room-filter-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white/80 dark:bg-white/18 shadow-xs"
                  style={{ border: '1px solid var(--stroke)' }}
                />
              )}
              <span className="relative z-10">{room}</span>
            </button>
          );
        })}
      </div>

      {/* Right toolbar: Search, Sort, Group by Room */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 sm:flex-initial sm:w-48">
          <Search
            className="w-3.5 h-3.5 text-[var(--text-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search plugs..."
            aria-label="Search smart plugs"
            className="w-full min-h-[38px] pl-8 pr-3 rounded-full glass-l2 text-[13px] text-[var(--text-1)] placeholder:text-[var(--text-3)]"
          />
        </div>

        <label className="sr-only" htmlFor="plug-sort-select">
          Sort smart plugs
        </label>
        <select
          id="plug-sort-select"
          value={sortBy}
          onChange={(e) => onChangeSort(e.target.value as PlugSortBy)}
          className="min-h-[38px] px-3.5 rounded-full glass-l2 text-[13px] text-[var(--text-1)] cursor-pointer"
        >
          <option value="power" className="bg-[var(--glass-solid)] text-[var(--text-1)]">
            Sort: Power
          </option>
          <option value="today" className="bg-[var(--glass-solid)] text-[var(--text-1)]">
            Sort: Today
          </option>
          <option value="name" className="bg-[var(--glass-solid)] text-[var(--text-1)]">
            Sort: Name
          </option>
        </select>

        <button
          type="button"
          aria-pressed={groupByRoom}
          onClick={onToggleGroupByRoom}
          className={`min-h-[38px] px-3.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            groupByRoom
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/40'
              : 'glass-l2 text-[var(--text-2)] hover:text-[var(--text-1)]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>By room</span>
        </button>
      </div>
    </div>
  );
}
