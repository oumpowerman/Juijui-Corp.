import React from 'react';
import { Search, Skull } from 'lucide-react';
import { User } from '../../../../types';
import { MemberSortMode } from './hpAuditTypes';

interface HpAuditMemberSidebarProps {
  mobileView: 'members' | 'detail';
  memberSearch: string;
  onMemberSearchChange: (val: string) => void;
  memberSort: MemberSortMode;
  onMemberSortChange: (mode: MemberSortMode) => void;
  sortedMembers: User[];
  selectedUserId: string;
  onSelectMember: (userId: string) => void;
}

const HpAuditMemberSidebar: React.FC<HpAuditMemberSidebarProps> = ({
  mobileView,
  memberSearch,
  onMemberSearchChange,
  memberSort,
  onMemberSortChange,
  sortedMembers,
  selectedUserId,
  onSelectMember
}) => {
  return (
    <div
      className={`${
        mobileView === 'members' ? 'flex' : 'hidden md:flex'
      } w-full md:w-80 lg:w-84 flex-shrink-0 border-r border-slate-200 bg-slate-50/50 flex-col min-h-0`}
    >
      {/* Search & Sort Controls */}
      <div className="p-3.5 border-b border-slate-200 space-y-2.5 flex-shrink-0 bg-white">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={memberSearch}
            onChange={(e) => onMemberSearchChange(e.target.value)}
            placeholder="ค้นหาชื่อ หรือตำแหน่ง..."
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold text-slate-800"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-500">
            สมาชิกในทีม ({sortedMembers.length} คน)
          </span>
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
            <button
              onClick={() => onMemberSortChange('RISK')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap ${
                memberSort === 'RISK'
                  ? 'bg-white text-rose-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              ความเสี่ยงสูงสุด
            </button>
            <button
              onClick={() => onMemberSortChange('NAME')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap ${
                memberSort === 'NAME'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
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
          <div className="py-16 text-center text-xs font-semibold text-slate-400">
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
                ? 'bg-rose-700'
                : hpPercent <= 25
                ? 'bg-rose-500'
                : hpPercent <= 60
                ? 'bg-amber-500'
                : 'bg-emerald-500';

            return (
              <button
                key={member.id}
                onClick={() => onSelectMember(member.id)}
                className={`w-full p-3 rounded-2xl text-left transition-all border flex items-center gap-3 ${
                  isSelected
                    ? 'bg-white border-indigo-300 shadow-sm ring-2 ring-indigo-500/10'
                    : 'bg-white/70 hover:bg-white border-slate-200/70'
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
                      className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center gap-0.5 shadow-xs tabular-nums"
                      title={`HP หมดมาแล้ว ${deathCount} ครั้ง`}
                    >
                      <Skull className="w-2.5 h-2.5" />
                      {deathCount}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {member.name}
                    </p>
                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        isNegativeHp
                          ? 'text-rose-700'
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
                    <p className="text-[11px] text-slate-500 font-medium truncate">
                      {member.position || 'Member'} · Lv.{member.level || 1}
                    </p>
                    {isNegativeHp && (
                      <span className="text-[10px] font-bold text-rose-700 shrink-0">
                        ติดลบทะลุ 0
                      </span>
                    )}
                  </div>

                  {/* Mini HP Progress Bar */}
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                    <div
                      className={`h-full ${hpBarColor} transition-all duration-300`}
                      style={{ width: `${isNegativeHp ? 100 : hpPercent}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export default HpAuditMemberSidebar;
