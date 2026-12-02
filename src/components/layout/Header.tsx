import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, Search, Bell } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { NotificationsPopover } from './NotificationsPopover';

interface HeaderProps {
  onMenuClick: () => void;
}

const PAGE_TITLES: Record<string, string> = {
  '/': 'Overview',
  '/shopper-analytics': 'Shopper Analytics',
  '/smart-inventory': 'Smart Inventory',
  '/queue-intelligence': 'Queues',
  '/ai-insights': 'AI Insights',
  '/reports': 'Reports',
  '/staff-management': 'Staff',
  '/store-copilot': 'Store Copilot',
};

/** Store selector, page title, search and notifications - nothing else. */
export const Header: React.FC<HeaderProps> = ({ onMenuClick }) => {
  const location = useLocation();
  const { stores, selectedStore, setSelectedStoreId, unreadCount, setIsSearchOpen } = useStore();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const title = PAGE_TITLES[location.pathname] ?? 'Overview';

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={onMenuClick} className="grid h-11 w-11 place-items-center rounded-md text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open navigation menu">
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-2xl font-semibold leading-8 text-slate-900">{title}</h1>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          onClick={() => setIsSearchOpen(true)}
          className="hidden min-h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-600 hover:bg-slate-50 md:flex md:w-64"
          aria-label="Search cameras, shelves and alerts"
        >
          <Search className="h-4 w-4" />
          <span className="truncate">Search</span>
          <kbd className="ml-auto hidden text-xs text-slate-500 lg:inline">⌘K</kbd>
        </button>
        <button onClick={() => setIsSearchOpen(true)} className="grid h-11 w-11 place-items-center rounded-md text-slate-600 hover:bg-slate-100 md:hidden" aria-label="Search">
          <Search className="h-5 w-5" />
        </button>

        <label className="sr-only" htmlFor="store-select">Store</label>
        <select
          id="store-select"
          value={selectedStore.id}
          onChange={(e) => setSelectedStoreId(e.target.value)}
          className="min-h-9 max-w-[11rem] truncate rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 sm:max-w-[16rem]"
        >
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.city && !s.name.toLowerCase().includes(s.city.toLowerCase()) ? `${s.name} (${s.city})` : s.name}
            </option>
          ))}
        </select>

        <div className="relative">
          <button onClick={() => setIsNotifOpen(!isNotifOpen)} className="relative grid h-11 w-11 place-items-center rounded-md text-slate-600 hover:bg-slate-100 sm:h-9 sm:w-9" aria-label="Open notifications">
            <Bell className="h-5 w-5 sm:h-4 sm:w-4" />
            {unreadCount > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-blue-600" aria-label={`${unreadCount} unread`} />}
          </button>
          <NotificationsPopover isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
        </div>
      </div>
    </header>
  );
};
