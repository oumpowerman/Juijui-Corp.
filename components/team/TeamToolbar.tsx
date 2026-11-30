import React, { useState, useRef, useEffect } from 'react';
import { Search, Users, User, Filter, X, UserCheck, ChevronDown } from 'lucide-react';
import { ViewScope } from '../../hooks/useTeamFilters';
import { motion, AnimatePresence } from 'framer-motion';

interface TeamToolbarProps {
  viewScope: ViewScope;
  setViewScope: (s: ViewScope) => void;
  searchQuery: string;
  setSearchQuery: (s: string) => void;
  selectedPosition: string;
  setSelectedPosition: (p: string) => void;
  availablePositions: string[];
  onReset: () => void;
}

const TeamToolbar: React.FC<TeamToolbarProps> = ({
  viewScope,
  setViewScope,
  searchQuery,
  setSearchQuery,
  selectedPosition,
  setSelectedPosition,
  availablePositions,
  onReset
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="flex flex-col sm:flex-row flex-wrap lg:flex-nowrap gap-2 items-center justify-end relative z-[120] w-full min-w-0">
      {/* Scope Segmented Pills [Squad | All | Me] */}
      <div className="flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/70 h-10 w-full sm:w-auto justify-between sm:justify-start gap-0.5 shrink-0">
        <button
          onClick={() => setViewScope('MY_SQUAD')}
          className={`relative flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 h-8 rounded-lg text-xs font-bold transition-colors duration-200 ${
            viewScope === 'MY_SQUAD'
              ? 'text-blue-600'
              : 'text-slate-500 hover:text-slate-700'
          }`}
          title="My Squad"
        >
          {viewScope === 'MY_SQUAD' && (
            <motion.div
              layoutId="teamToolbarActiveTab"
              className="absolute inset-0 bg-white rounded-lg shadow-xs border border-blue-100"
              transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden 2xl:inline">My Squad</span>
            <span className="2xl:hidden">Squad</span>
          </span>
        </button>

        <button
          onClick={() => setViewScope('ALL')}
          className={`relative flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 h-8 rounded-lg text-xs font-bold transition-colors duration-200 ${
            viewScope === 'ALL'
              ? 'text-purple-600'
              : 'text-slate-500 hover:text-slate-700'
          }`}
          title="All Team"
        >
          {viewScope === 'ALL' && (
            <motion.div
              layoutId="teamToolbarActiveTab"
              className="absolute inset-0 bg-white rounded-lg shadow-xs border border-purple-100"
              transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden 2xl:inline">All Team</span>
            <span className="2xl:hidden">All</span>
          </span>
        </button>

        <button
          onClick={() => setViewScope('ONLY_ME')}
          className={`relative flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 h-8 rounded-lg text-xs font-bold transition-colors duration-200 ${
            viewScope === 'ONLY_ME'
              ? 'text-emerald-600'
              : 'text-slate-500 hover:text-slate-700'
          }`}
          title="Only Me"
        >
          {viewScope === 'ONLY_ME' && (
            <motion.div
              layoutId="teamToolbarActiveTab"
              className="absolute inset-0 bg-white rounded-lg shadow-xs border border-emerald-100"
              transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden 2xl:inline">Only Me</span>
            <span className="2xl:hidden">Me</span>
          </span>
        </button>
      </div>

      {/* Custom Position Dropdown */}
      <div
        className={`relative w-full sm:w-auto sm:min-w-[140px] shrink-0 ${
          isDropdownOpen ? 'z-50' : 'z-10'
        }`}
        ref={dropdownRef}
      >
        <button
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          className={`relative w-full h-10 flex items-center justify-between gap-2 bg-white border border-slate-200/90 text-slate-700 text-xs font-bold px-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-200/50 cursor-pointer hover:bg-slate-50 hover:border-indigo-300 transition-colors shadow-2xs ${
            isDropdownOpen ? 'ring-2 ring-indigo-200/50 border-indigo-300' : ''
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Filter
              className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                isDropdownOpen ? 'text-indigo-600' : 'text-indigo-400'
              }`}
            />
            <span className="truncate max-w-[115px]">
              {selectedPosition === 'ALL' ? 'ตำแหน่งทั้งหมด' : selectedPosition}
            </span>
          </div>
          <motion.div
            animate={{ rotate: isDropdownOpen ? 180 : 0 }}
            className="text-indigo-400 shrink-0"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </motion.div>
        </button>

        <AnimatePresence>
          {isDropdownOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 4, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="absolute top-full left-0 w-full min-w-[170px] mt-1.5 bg-white/95 backdrop-blur-2xl border border-slate-200/80 rounded-2xl shadow-xl shadow-indigo-500/15 overflow-hidden z-[210]"
            >
              <div className="max-h-[280px] overflow-y-auto p-1.5 custom-scrollbar">
                <button
                  onClick={() => {
                    setSelectedPosition('ALL');
                    setIsDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                    selectedPosition === 'ALL'
                      ? 'bg-indigo-50 text-indigo-600'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-indigo-500'
                  }`}
                >
                  ตำแหน่งทั้งหมด
                </button>
                {availablePositions.map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setSelectedPosition(p);
                      setIsDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                      selectedPosition === p
                        ? 'bg-indigo-50 text-indigo-600'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-indigo-500'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Search Input & Clear Filter Button */}
      <div className="flex gap-1.5 w-full sm:w-auto items-center min-w-0">
        <div className="relative flex-1 sm:w-44 xl:w-52 group min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-indigo-500 transition-colors pointer-events-none" />
          <input
            type="text"
            placeholder="ค้นหาชื่อ..."
            className="w-full h-10 pl-8.5 pr-7 bg-slate-50/90 border border-slate-200/80 focus:bg-white focus:border-indigo-300 rounded-xl text-xs font-semibold text-slate-700 outline-none transition-all focus:ring-2 focus:ring-indigo-500/15"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {(searchQuery || selectedPosition !== 'ALL' || viewScope !== 'ALL') && (
          <button
            onClick={onReset}
            className="h-10 w-10 flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors border border-slate-200/70 hover:border-rose-200 shrink-0"
            title="ล้างตัวกรอง"
            aria-label="ล้างตัวกรอง"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

export default TeamToolbar;
