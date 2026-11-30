import React, { memo, useState, useRef, useEffect } from 'react';
import {
  ShoppingBag,
  Wallet,
  Settings,
  Sparkles,
  MoreHorizontal,
  AlertTriangle,
  ChevronDown,
  Zap,
  Skull
} from 'lucide-react';
import { User } from '../../types';
import { motion, AnimatePresence } from 'framer-motion';
import { MobileActionSheet } from './MobileActionSheet';

interface TeamHeaderProps {
  onAddTask?: (type?: any) => void;
  onManageClick?: () => void;
  currentUser: User | null;
  isShopOpen: boolean;
  toggleShop: () => void;
  viewMode: 'TEAM' | 'INTERNS';
  setViewMode: (mode: 'TEAM' | 'INTERNS') => void;
  onOpenRandomizer?: () => void;
  onOpenReport?: () => void;
  canAuditHp?: boolean;
  onOpenHpAudit?: () => void;
}

const TeamHeader: React.FC<TeamHeaderProps> = ({
  onAddTask,
  onManageClick,
  currentUser,
  isShopOpen,
  toggleShop,
  viewMode,
  setViewMode,
  onOpenRandomizer,
  onOpenReport,
  canAuditHp = false,
  onOpenHpAudit
}) => {
  const isAdmin = currentUser?.role === 'ADMIN';
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [isCommandHubOpen, setIsCommandHubOpen] = useState(false);
  const hubRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (hubRef.current && !hubRef.current.contains(event.target as Node)) {
        setIsCommandHubOpen(false);
      }
    };

    if (isCommandHubOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isCommandHubOpen]);

  return (
    <div
      className={`relative ${
        isCommandHubOpen ? 'z-[200]' : 'z-10'
      } p-5 md:px-7 md:py-6 rounded-[2rem] md:rounded-[2.25rem] bg-white/60 backdrop-blur-xl border border-white/80 shadow-xl shadow-indigo-500/10 group w-full`}
    >
      {/* Decorative Floating Elements (Clipped inside a dedicated overlay container) */}
      <div className="absolute inset-0 rounded-[2rem] md:rounded-[2.25rem] overflow-hidden pointer-events-none">
        <motion.div
          animate={{
            y: [0, -10, 0],
            rotate: [0, 5, 0]
          }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-4 -right-4 w-24 h-24 bg-white/40 rounded-full blur-2xl"
        />
        <motion.div
          animate={{
            y: [0, 10, 0],
            rotate: [0, -5, 0]
          }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
          className="absolute -bottom-8 -left-8 w-32 h-32 bg-indigo-200/30 rounded-full blur-3xl"
        />
      </div>

      <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 lg:gap-6 w-full">
        {/* 1. LEFT: Brand Title + Inline Mode Switcher + Unbroken Full-Width Subtitle */}
        <div className="flex items-center gap-3.5 md:gap-4 w-full lg:w-auto min-w-0">
          <motion.div
            whileHover={{ scale: 1.15, rotate: [0, -12, 12, 0] }}
            transition={{
              scale: { type: 'spring', stiffness: 300 },
              rotate: { duration: 0.5, ease: 'easeInOut' }
            }}
            className="text-4xl md:text-5xl drop-shadow-xl filter brightness-110 cursor-default shrink-0 select-none"
          >
            👨‍👦‍👦
          </motion.div>

          <div className="flex-1 min-w-0">
            {/* Title Row + Inline View Switcher Toggle */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <AnimatePresence mode="wait">
                <motion.h1
                  key={viewMode}
                  initial={{ opacity: 0, y: 8, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -8, filter: 'blur(8px)' }}
                  transition={{ duration: 0.3, ease: 'circOut' }}
                  className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight flex items-baseline gap-2"
                >
                  {viewMode === 'TEAM' ? (
                    <>
                      <span>Squad Tasks</span>
                      <span className="text-indigo-600 font-bold text-xs sm:text-sm md:text-base">
                        (ภารกิจแก๊ง)
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600">
                        Interns
                      </span>
                      <span className="text-indigo-600 font-bold text-xs sm:text-sm md:text-base">
                        (จัดการเด็กฝึกงาน) 🎓
                      </span>
                    </>
                  )}
                </motion.h1>
              </AnimatePresence>

              {/* Inline View Switcher Toggle [TEAM | INTERNS] */}
              <div className="flex bg-slate-200/70 backdrop-blur-md p-0.5 rounded-xl border border-slate-300/60 relative shrink-0">
                <button
                  onClick={() => setViewMode('TEAM')}
                  className={`relative z-10 px-3 py-1 rounded-lg text-[10px] font-bold tracking-wider transition-colors duration-200 ${
                    viewMode === 'TEAM'
                      ? 'text-indigo-600'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  TEAM
                  {viewMode === 'TEAM' && (
                    <motion.div
                      layoutId="teamModeTab"
                      className="absolute inset-0 bg-white rounded-lg shadow-xs -z-10"
                      transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                    />
                  )}
                </button>
                <button
                  onClick={() => setViewMode('INTERNS')}
                  className={`relative z-10 px-3 py-1 rounded-lg text-[10px] font-bold tracking-wider transition-colors duration-200 ${
                    viewMode === 'INTERNS'
                      ? 'text-purple-600'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  INTERNS
                  {viewMode === 'INTERNS' && (
                    <motion.div
                      layoutId="teamModeTab"
                      className="absolute inset-0 bg-white rounded-lg shadow-xs -z-10"
                      transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                    />
                  )}
                </button>
              </div>
            </div>

            {/* Subtitle Row (Full unobstructed horizontal space — prevents "งอก" orphan wrap) */}
            <p className="text-slate-500 text-xs md:text-sm font-medium flex items-center gap-1.5 mt-1 truncate">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="truncate">
                {viewMode === 'TEAM'
                  ? 'เช็คงานเบี้ยบ้ายรายทาง งานด่วน งานงอก'
                  : 'จัดการตารางฝึกงานของน้องๆ'}
              </span>
            </p>
          </div>
        </div>

        {/* 2. RIGHT: Desktop Single-Row Action Bar (Uniform h-11 height, zero orphan wrapping) */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0 self-end lg:self-center">
          <AnimatePresence initial={false}>
            {viewMode === 'TEAM' && (
              <motion.div
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.25 }}
                className="flex items-center gap-2.5 shrink-0"
              >
                {/* Distribute Task Button (h-11) */}
                {onAddTask && (
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => onAddTask('TASK')}
                    className="relative group h-11 px-5 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 text-white rounded-2xl text-sm font-bold shadow-[0_4px_16px_rgba(16,185,129,0.28)] hover:shadow-[0_6px_24px_rgba(20,184,166,0.4)] border border-emerald-400/30 flex items-center justify-center select-none cursor-pointer shrink-0"
                  >
                    <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
                      <motion.div
                        className="absolute inset-0 w-[200%] h-full bg-gradient-to-r from-transparent via-white/20 to-transparent -skew-x-12"
                        initial={{ x: '-150%' }}
                        animate={{ x: '150%' }}
                        transition={{
                          duration: 3,
                          repeat: Infinity,
                          repeatDelay: 1.5,
                          ease: 'easeInOut'
                        }}
                      />
                    </div>

                    <span className="relative z-10 flex items-center gap-2 whitespace-nowrap">
                      <Zap className="w-4 h-4 text-amber-300 fill-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.8)]" />
                      <span className="tracking-wide text-white">สั่งงานด่วน</span>
                    </span>
                  </motion.button>
                )}

                {/* Wallet Points Badge (h-11) */}
                {currentUser && (
                  <motion.div
                    whileHover={{ scale: 1.03 }}
                    className="h-11 bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 text-white pl-2.5 pr-4 rounded-2xl flex items-center shadow-md shadow-indigo-500/20 cursor-default border border-white/20 relative overflow-hidden group/wallet shrink-0"
                  >
                    <div className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center mr-2.5 backdrop-blur-md border border-white/10 shrink-0">
                      <Wallet className="w-4 h-4 text-yellow-300 drop-shadow-xs" />
                    </div>
                    <div className="leading-none">
                      <p className="text-[9px] text-indigo-100 font-bold uppercase tracking-wider leading-none">
                        My Points
                      </p>
                      <p className="text-base font-bold leading-none tabular-nums mt-0.5">
                        {currentUser.availablePoints || 0}
                      </p>
                    </div>
                  </motion.div>
                )}

                {/* Team Command Hub Dropdown (h-11) */}
                <div className="relative shrink-0" ref={hubRef}>
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setIsCommandHubOpen(!isCommandHubOpen)}
                    className={`h-11 flex items-center px-4 rounded-2xl text-sm font-bold shadow-sm border whitespace-nowrap ${
                      isCommandHubOpen
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white/85 backdrop-blur-md border-slate-200/80 text-slate-700 hover:text-indigo-600 hover:border-indigo-200'
                    }`}
                  >
                    <Sparkles
                      className={`w-4 h-4 mr-1.5 shrink-0 ${
                        isCommandHubOpen ? 'text-amber-300' : 'text-indigo-500'
                      }`}
                    />
                    <span>ควบคุมทีม ⚡</span>
                    <ChevronDown
                      className={`w-4 h-4 ml-1.5 transition-transform duration-300 ${
                        isCommandHubOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </motion.button>

                  <AnimatePresence>
                    {isCommandHubOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 12, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 12, scale: 0.96 }}
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                        className="absolute right-0 top-full mt-2.5 w-76 bg-white/95 backdrop-blur-xl border border-gray-100 rounded-3xl shadow-2xl p-3 flex flex-col gap-1.5 z-[100000]"
                        style={{ transformOrigin: 'top right' }}
                      >
                        <div className="px-2.5 py-1.5 mb-1 border-b border-gray-100/85">
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                            ⚡ เมนูควบคุมระบบ
                          </p>
                        </div>

                        {/* Randomizer Option */}
                        {onOpenRandomizer && (
                          <button
                            onClick={() => {
                              onOpenRandomizer();
                              setIsCommandHubOpen(false);
                            }}
                            className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-gradient-to-r hover:from-pink-50 hover:to-rose-50 border border-transparent hover:border-pink-100 text-left transition-all group w-full"
                          >
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-400 to-rose-500 text-white flex items-center justify-center text-lg shadow-sm shrink-0 group-hover:scale-110 transition-transform">
                              🎲
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-gray-800">สุ่มผู้โชคดี</p>
                              <p className="text-[10px] text-pink-600 font-medium mt-0.5 leading-tight">
                                จับรายชื่อเพื่อนในบอร์ดสุ่มสนุกๆ
                              </p>
                            </div>
                          </button>
                        )}

                        {/* Report Issue Option */}
                        {onOpenReport && (
                          <button
                            onClick={() => {
                              onOpenReport();
                              setIsCommandHubOpen(false);
                            }}
                            className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-gradient-to-r hover:from-red-50 hover:to-orange-50 border border-transparent hover:border-red-100 text-left transition-all group w-full"
                          >
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-400 to-orange-500 text-white flex items-center justify-center shadow-sm shrink-0 group-hover:scale-110 transition-transform">
                              <AlertTriangle className="w-5 h-5 text-white" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-gray-800">ฟ้อง/แจ้งเหตุ</p>
                              <p className="text-[10px] text-red-600 font-medium mt-0.5 leading-tight">
                                ร้องเรียนพฤติกรรม แจ้งเหตุปัญหาทีม
                              </p>
                            </div>
                          </button>
                        )}

                        {/* Shop Option */}
                        <button
                          onClick={() => {
                            toggleShop();
                            setIsCommandHubOpen(false);
                          }}
                          className={`flex items-center gap-3 p-2.5 rounded-2xl text-left transition-all group border border-transparent w-full ${
                            isShopOpen
                              ? 'bg-indigo-50 border-indigo-100'
                              : 'hover:bg-gradient-to-r hover:from-indigo-50 hover:to-purple-50 hover:border-indigo-100'
                          }`}
                        >
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm shrink-0 group-hover:scale-110 transition-transform ${
                              isShopOpen
                                ? 'bg-indigo-600 text-white'
                                : 'bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-white'
                            }`}
                          >
                            <ShoppingBag className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-gray-800">
                              {isShopOpen ? 'ปิดร้านค้า' : 'ร้านค้าพอยต์'}
                            </p>
                            <p className="text-[10px] text-indigo-600 font-medium mt-0.5 leading-tight">
                              แลกของรางวัล ซื้อบัฟ แกล้งเกลอ
                            </p>
                          </div>
                        </button>

                        {/* HP Penalty & Death Audit Option (Admin & CEO Only) */}
                        {canAuditHp && onOpenHpAudit && (
                          <button
                            onClick={() => {
                              onOpenHpAudit();
                              setIsCommandHubOpen(false);
                            }}
                            className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-gradient-to-r hover:from-rose-50 hover:to-red-50 border border-transparent hover:border-rose-100 text-left transition-all group w-full"
                          >
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shadow-sm shrink-0 group-hover:scale-110 transition-transform">
                              <Skull className="w-5 h-5 text-white" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-gray-800">
                                ตรวจสอบประวัติ HP / การตาย
                              </p>
                              <p className="text-[10px] text-rose-600 font-medium mt-0.5 leading-tight">
                                ดูบันทึกโดนหักเลือด & สาเหตุการตายรายคน
                              </p>
                            </div>
                          </button>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Admin Manage Button (Placed cleanly at the far right with uniform h-11 w-11 size) */}
          {isAdmin && onManageClick && (
            <motion.button
              whileHover={{ scale: 1.06, rotate: 90 }}
              whileTap={{ scale: 0.94 }}
              onClick={onManageClick}
              className="h-11 w-11 flex items-center justify-center bg-white/85 backdrop-blur-md border border-slate-200/80 text-slate-600 hover:text-indigo-600 hover:border-indigo-200 rounded-2xl shadow-sm shrink-0"
              title="จัดการสมาชิก"
              aria-label="จัดการสมาชิก"
            >
              <Settings className="w-5 h-5" />
            </motion.button>
          )}
        </div>

        {/* Mobile Actions Container (Sleek horizontal toolbar layout on mobile) */}
        {viewMode === 'TEAM' && (
          <div className="flex md:hidden items-center gap-2.5 w-full mt-2">
            {/* Compact Points Badge */}
            {currentUser && (
              <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2.5 bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-indigo-200/40 rounded-xl shadow-xs">
                <Wallet className="w-4 h-4 text-indigo-600 shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="text-[8px] text-indigo-700 font-bold tracking-wider uppercase leading-none">
                    Points
                  </span>
                  <span className="text-sm font-bold text-indigo-900 tabular-nums leading-none mt-0.5 truncate">
                    {currentUser.availablePoints || 0}
                  </span>
                </div>
              </div>
            )}

            {/* Quick Task Button */}
            {onAddTask && (
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => onAddTask('TASK')}
                className="relative overflow-hidden flex-1 min-w-0 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/15 border border-emerald-400/20 select-none"
              >
                <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300 shrink-0" />
                <span className="truncate">สั่งงานด่วน</span>
              </motion.button>
            )}

            {/* Control Menu Sheet Trigger */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => setIsActionSheetOpen(true)}
              className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white/85 backdrop-blur-md border border-gray-200/80 text-gray-700 rounded-xl text-xs font-bold shadow-xs"
            >
              <MoreHorizontal className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">ควบคุมทีม</span>
            </motion.button>
          </div>
        )}

        {/* Custom Bottom Action Sheet for Mobile */}
        <MobileActionSheet
          isOpen={isActionSheetOpen}
          onClose={() => setIsActionSheetOpen(false)}
          onOpenRandomizer={onOpenRandomizer}
          onOpenReport={onOpenReport}
          isShopOpen={isShopOpen}
          toggleShop={toggleShop}
          isAdmin={isAdmin}
          onManageClick={onManageClick}
          canAuditHp={canAuditHp}
          onOpenHpAudit={onOpenHpAudit}
        />
      </div>
    </div>
  );
};

export default memo(TeamHeader);
