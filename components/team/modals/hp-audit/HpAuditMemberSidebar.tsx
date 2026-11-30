import React from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { Search, Skull, PanelLeftClose, PanelLeftOpen, Users } from 'lucide-react';
import { User } from '../../../../types';
import { MemberSortMode } from './hpAuditTypes';

interface HpAuditMemberSidebarProps {
  mobileView: 'members' | 'detail';
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  memberSearch: string;
  onMemberSearchChange: (val: string) => void;
  memberSort: MemberSortMode;
  onMemberSortChange: (mode: MemberSortMode) => void;
  sortedMembers: User[];
  selectedUserId: string;
  onSelectMember: (userId: string) => void;
}

// Unified physics spring following AGENTS.md Zero-Jitter rulebook
const sidebarSpringTransition = {
  type: 'spring',
  stiffness: 320,
  damping: 32,
  mass: 0.8
} as const;

const sidebarContentVariants: Variants = {
  hidden: { opacity: 0, x: -8 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const }
  },
  exit: {
    opacity: 0,
    x: -8,
    transition: { duration: 0.12, ease: [0.16, 1, 0.3, 1] as const }
  }
};

const HpAuditMemberSidebar: React.FC<HpAuditMemberSidebarProps> = ({
  mobileView,
  isCollapsed,
  onToggleCollapse,
  memberSearch,
  onMemberSearchChange,
  memberSort,
  onMemberSortChange,
  sortedMembers,
  selectedUserId,
  onSelectMember
}) => {
  const renderExpandedMemberList = () => (
    <>
      {/* Search & Sort Controls */}
      <div className="p-3.5 border-b border-slate-200 space-y-2.5 flex-shrink-0 bg-white">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => onMemberSearchChange(e.target.value)}
              placeholder="ค้นหาชื่อ หรือตำแหน่ง..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-normal text-slate-800 placeholder:text-slate-400"
            />
          </div>

          {selectedUserId && (
            <button
              onClick={onToggleCollapse}
              className="hidden md:flex p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0"
              title="พับแถบรายชื่อเก็บ"
              aria-label="พับแถบรายชื่อเก็บ"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-normal text-slate-500 flex items-center gap-1 whitespace-nowrap">
            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>สมาชิก ({sortedMembers.length} คน)</span>
          </span>
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
            <button
              onClick={() => onMemberSortChange('RISK')}
              className={`px-2.5 py-1 text-[11px] rounded-md transition-colors whitespace-nowrap ${
                memberSort === 'RISK'
                  ? 'bg-white text-rose-600 font-bold shadow-2xs'
                  : 'text-slate-500 font-normal hover:text-slate-800'
              }`}
            >
              ความเสี่ยงสูงสุด
            </button>
            <button
              onClick={() => onMemberSortChange('NAME')}
              className={`px-2.5 py-1 text-[11px] rounded-md transition-colors whitespace-nowrap ${
                memberSort === 'NAME'
                  ? 'bg-white text-indigo-600 font-bold shadow-2xs'
                  : 'text-slate-500 font-normal hover:text-slate-800'
              }`}
            >
              ตามชื่อ
            </button>
          </div>
        </div>
      </div>

      {/* Member Items */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-1.5">
        {sortedMembers.length === 0 ? (
          <div className="py-16 text-center text-xs font-normal text-slate-400">
            ไม่พบรายชื่อสมาชิกที่ค้นหา
          </div>
        ) : (
          sortedMembers.map((member) => {
            const isSelected = member.id === selectedUserId;
            const maxHp = member.maxHp || 100;
            const actualHp = member.hp ?? 100;
            const isNegativeHp = actualHp < 0;
            const hpPercent = Math.min(
              100,
              Math.max(0, Math.round((Math.max(0, actualHp) / maxHp) * 100))
            );
            const deathCount = member.deathCount || 0;

            const hpBarColor =
              actualHp <= 0
                ? 'bg-rose-600'
                : hpPercent <= 25
                ? 'bg-rose-500'
                : hpPercent <= 60
                ? 'bg-amber-500'
                : 'bg-emerald-500';

            return (
              <button
                key={member.id}
                onClick={() => onSelectMember(member.id)}
                className={`w-full p-2.5 rounded-2xl text-left border flex items-center gap-3 ${
                  isSelected
                    ? 'bg-white border-indigo-300 shadow-xs ring-2 ring-indigo-500/10'
                    : 'bg-white/80 hover:bg-white border-slate-200/70'
                }`}
              >
                <div className="relative shrink-0">
                  <img
                    src={
                      member.avatarUrl ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(
                        member.name || 'U'
                      )}&background=6366f1&color=fff`
                    }
                    alt={member.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 bg-slate-100"
                  />
                  {deathCount > 0 && (
                    <span
                      className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center gap-0.5 shadow-2xs tabular-nums"
                      title={`HP หมดมาแล้ว ${deathCount} ครั้ง`}
                    >
                      <Skull className="w-2.5 h-2.5" />
                      {deathCount}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                      {member.name}
                    </p>
                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        isNegativeHp
                          ? 'text-rose-600'
                          : hpPercent <= 25
                          ? 'text-rose-600'
                          : hpPercent <= 60
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {actualHp}/{maxHp} HP
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <p className="text-[11px] text-slate-400 font-normal truncate">
                      {member.position || 'Member'} · Lv.{member.level || 1}
                    </p>
                    {isNegativeHp && (
                      <span className="text-[10px] font-normal text-rose-600 shrink-0">
                        ติดลบทะลุ 0
                      </span>
                    )}
                  </div>

                  {/* Mini HP Progress Bar */}
                  <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                    <div
                      className={`h-full ${hpBarColor}`}
                      style={{ width: `${isNegativeHp ? 100 : hpPercent}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <>
      {/* 1. MOBILE SIDEBAR (< 768px): Full-width view when mobileView === 'members' */}
      <div
        className={`${
          mobileView === 'members' ? 'flex' : 'hidden'
        } md:hidden w-full flex-shrink-0 border-r border-slate-200 bg-slate-50/50 flex-col min-h-0`}
      >
        {renderExpandedMemberList()}
      </div>

      {/* 2. DESKTOP ANIMATED COLLAPSIBLE SIDEBAR (>= 768px): Explicit Numeric Width Animation (Zero-Jitter Rule 6) */}
      <motion.aside
        initial={false}
        animate={{ width: isCollapsed ? 68 : 310 }}
        transition={sidebarSpringTransition}
        className="hidden md:flex flex-shrink-0 border-r border-slate-200 bg-slate-50/60 flex-col min-h-0 overflow-hidden"
      >
        <AnimatePresence mode="wait" initial={false}>
          {isCollapsed ? (
            <motion.div
              key="collapsed-rail"
              variants={sidebarContentVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="w-[68px] h-full flex flex-col items-center py-3 gap-2.5 min-h-0"
            >
              <button
                onClick={onToggleCollapse}
                className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 shadow-2xs flex items-center justify-center transition-colors shrink-0"
                title="กางแถบรายชื่อสมาชิก"
                aria-label="กางแถบรายชื่อสมาชิก"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>

              <div className="w-8 h-px bg-slate-200/80 shrink-0" />

              <div className="flex-1 w-full overflow-y-auto overscroll-contain px-2 space-y-2 flex flex-col items-center">
                {sortedMembers.map((member) => {
                  const isSelected = member.id === selectedUserId;
                  const actualHp = member.hp ?? 100;
                  const deathCount = member.deathCount || 0;

                  return (
                    <button
                      key={member.id}
                      onClick={() => onSelectMember(member.id)}
                      title={`${member.name} (${actualHp}/${member.maxHp || 100} HP)`}
                      className={`relative p-1 rounded-2xl shrink-0 ${
                        isSelected
                          ? 'bg-indigo-50 ring-2 ring-indigo-500 shadow-xs'
                          : 'hover:bg-white/90 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={
                          member.avatarUrl ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            member.name || 'U'
                          )}&background=6366f1&color=fff`
                        }
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-slate-100"
                      />
                      {deathCount > 0 && (
                        <span className="absolute -bottom-0.5 -right-0.5 px-1 py-0.2 rounded-full bg-rose-600 text-white text-[9px] font-bold leading-tight tabular-nums shadow-2xs">
                          {deathCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="expanded-list"
              variants={sidebarContentVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="w-[310px] h-full flex flex-col min-h-0"
            >
              {renderExpandedMemberList()}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.aside>
    </>
  );
};

export default HpAuditMemberSidebar;
