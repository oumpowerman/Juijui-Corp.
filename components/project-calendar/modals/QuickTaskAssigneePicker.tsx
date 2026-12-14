import React, { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { User } from '../../../types';

interface QuickTaskAssigneePickerProps {
    users: User[];
    currentUserId?: string;
    selectedIds: string[];
    onToggle: (userId: string) => void;
    onClearAll: () => void;
}

export const QuickTaskAssigneePicker: React.FC<QuickTaskAssigneePickerProps> = ({
    users,
    currentUserId,
    selectedIds,
    onToggle,
    onClearAll,
}) => {
    const [search, setSearch] = useState('');

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return users;
        return users.filter(
            (u) =>
                (u.name || '').toLowerCase().includes(q) ||
                (u.position || '').toLowerCase().includes(q)
        );
    }, [search, users]);

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 tabular-nums">
                    ผู้รับผิดชอบ ·{' '}
                    <span className="text-rose-600 font-bold">
                        เลือกแล้ว {selectedIds.length} คน
                    </span>
                </label>
                <div className="flex items-center gap-2.5 text-[11px] font-semibold">
                    {currentUserId && !selectedIds.includes(currentUserId) && (
                        <button
                            type="button"
                            onClick={() => onToggle(currentUserId)}
                            className="text-violet-700 hover:text-violet-900"
                        >
                            เลือกฉัน
                        </button>
                    )}
                    {selectedIds.length > 0 && (
                        <button
                            type="button"
                            onClick={onClearAll}
                            className="text-rose-500 hover:text-rose-700"
                        >
                            ล้างทั้งหมด
                        </button>
                    )}
                </div>
            </div>

            <div className="relative">
                <Search className="w-3.5 h-3.5 text-rose-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="ค้นหาชื่อสมาชิกหรือตำแหน่ง..."
                    className="w-full pl-8 pr-8 py-1.5 text-xs bg-rose-50/35 border border-pink-200/80 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400"
                />
                {search && (
                    <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="ล้างคำค้นหาผู้รับผิดชอบ"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-rose-600 rounded-md"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>

            <div className="max-h-44 overflow-y-auto overscroll-contain ultra-slim-scroll pr-1">
                {filteredUsers.length === 0 ? (
                    <div className="py-5 px-3 rounded-xl border border-dashed border-pink-200/80 bg-rose-50/25 text-center space-y-1.5">
                        <p className="text-xs text-slate-500">
                            ไม่พบสมาชิกที่ตรงกับ "{search}"
                        </p>
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="text-xs font-semibold text-violet-700 hover:text-violet-900"
                        >
                            ล้างคำค้นหา
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {filteredUsers.map((u) => {
                            const selected = selectedIds.includes(u.id);
                            return (
                                <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => onToggle(u.id)}
                                    aria-pressed={selected}
                                    className={`min-h-[46px] px-2.5 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                                        selected
                                            ? 'bg-rose-50/90 border-pink-300 text-rose-950'
                                            : 'bg-white border-pink-100/90 text-slate-700 hover:border-pink-200 hover:bg-rose-50/35'
                                    }`}
                                >
                                    {u.avatarUrl ? (
                                        <img
                                            src={u.avatarUrl}
                                            alt={u.name}
                                            referrerPolicy="no-referrer"
                                            className="w-7 h-7 rounded-full object-cover shrink-0 border border-pink-100"
                                        />
                                    ) : (
                                        <span className="w-7 h-7 rounded-full bg-gradient-to-br from-rose-100 to-violet-100 text-[11px] font-bold text-rose-700 flex items-center justify-center shrink-0">
                                            {(u.name || '?').slice(0, 1).toUpperCase()}
                                        </span>
                                    )}

                                    <div className="min-w-0 flex-1">
                                        <div className="text-xs font-semibold leading-snug break-words text-slate-900">
                                            {u.name}
                                        </div>
                                        {u.position && (
                                            <div className="text-[10px] text-slate-500 leading-tight break-words mt-0.5">
                                                {u.position}
                                            </div>
                                        )}
                                    </div>

                                    <span
                                        className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                            selected
                                                ? 'bg-pink-400 border-pink-400 text-white'
                                                : 'border-pink-200 bg-white'
                                        }`}
                                    >
                                        {selected && <Check className="w-3 h-3 stroke-[2.75]" />}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default QuickTaskAssigneePicker;
