import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
    AlertTriangle,
    Check,
    Pencil,
    Plus,
    Sparkles,
    Trash2,
    Wallet,
    X,
} from 'lucide-react';
import {
    Project,
    ProjectExpense,
    ProjectExpenseType,
    ProjectFormInput,
} from '../../../../types/project';
import {
    PROJECT_EXPENSE_CATEGORIES,
    PROJECT_EXPENSE_TYPE_META,
} from '../../../../constants/projectConstants';
import {
    WORKSPACE_EXPENSE_QUICK_PRESETS,
    type WorkspaceExpenseQuickPreset,
} from '../../../../constants/projectWorkspacePresets';
import { formatThb } from '../../../../utils/projectPortfolioUtils';
import { formatDisplayDate } from '../../../ui/DatePickerModal';
import PastelDateTrigger from '../../PastelDateTrigger';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';

interface WorkspaceBudgetTabProps {
    project: Project;
    expenses: ProjectExpense[];
    isLoading: boolean;
    onUpdateProject: (projectId: string, partial: Partial<ProjectFormInput>) => Promise<boolean>;
    onAddExpense: (input: {
        projectId: string;
        title: string;
        category: string;
        amount: number;
        expenseType: ProjectExpenseType;
        expenseDate: Date;
        vendorName?: string;
    }) => Promise<ProjectExpense | null>;
    onDeleteExpense: (expenseId: string) => Promise<void>;
}

const EXPENSE_CATEGORY_OPTIONS: FilterOption[] = PROJECT_EXPENSE_CATEGORIES.map((c) => ({
    key: c.key,
    label: c.label,
}));

const EXPENSE_TYPE_OPTIONS: FilterOption[] = (
    Object.values(PROJECT_EXPENSE_TYPE_META) as Array<{
        key: ProjectExpenseType;
        label: string;
    }>
).map((t) => ({
    key: t.key,
    label: t.label,
}));

export const WorkspaceBudgetTab: React.FC<WorkspaceBudgetTabProps> = ({
    project,
    expenses,
    isLoading,
    onUpdateProject,
    onAddExpense,
    onDeleteExpense,
}) => {
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('PRODUCTION');
    const [expenseType, setExpenseType] = useState<ProjectExpenseType>('PAID');
    const [amountStr, setAmountStr] = useState('');
    const [expenseDateStr, setExpenseDateStr] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [vendorName, setVendorName] = useState(() => project.vendorName || '');
    const [isSaving, setIsSaving] = useState(false);

    // Inline Budget Cap editor state
    const [isEditingCap, setIsEditingCap] = useState(false);
    const [capInput, setCapInput] = useState(() =>
        project.budgetAmount ? String(project.budgetAmount) : ''
    );
    const [isSavingCap, setIsSavingCap] = useState(false);

    const amountInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        setVendorName(project.vendorName || '');
        setCapInput(project.budgetAmount ? String(project.budgetAmount) : '');
        setIsEditingCap(false);
    }, [project.id, project.vendorName, project.budgetAmount]);

    const totals = useMemo(() => {
        let paid = 0;
        let committed = 0;
        let planned = 0;
        expenses.forEach((e) => {
            if (e.expenseType === 'PAID') paid += e.amount;
            else if (e.expenseType === 'COMMITTED') committed += e.amount;
            else planned += e.amount;
        });
        const actualAndCommitted = paid + committed;
        const allSum = paid + committed + planned;
        const cap = project.budgetAmount || 0;
        const remaining = cap - actualAndCommitted;
        const overBudget = cap > 0 && actualAndCommitted > cap;
        const paidPct = cap > 0 ? Math.min(100, Math.round((paid / cap) * 100)) : 0;
        const committedPct =
            cap > 0 ? Math.min(100 - paidPct, Math.round((committed / cap) * 100)) : 0;
        const plannedPct =
            cap > 0 ? Math.min(100 - paidPct - committedPct, Math.round((planned / cap) * 100)) : 0;
        return {
            paid,
            committed,
            planned,
            actualAndCommitted,
            allSum,
            cap,
            remaining,
            overBudget,
            paidPct,
            committedPct,
            plannedPct,
        };
    }, [expenses, project.budgetAmount]);

    const categoryBreakdown = useMemo(() => {
        if (expenses.length === 0) return [];
        const sumByCat = new Map<string, number>();
        expenses.forEach((e) => {
            sumByCat.set(e.category, (sumByCat.get(e.category) || 0) + e.amount);
        });
        const grandTotal = totals.allSum || 1;
        return Array.from(sumByCat.entries())
            .map(([key, amount]) => ({
                key,
                label:
                    PROJECT_EXPENSE_CATEGORIES.find((c) => c.key === key)?.label || key,
                amount,
                pct: Math.round((amount / grandTotal) * 100),
            }))
            .sort((a, b) => b.amount - a.amount);
    }, [expenses, totals.allSum]);

    const handleSaveCap = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = capInput.trim();
        const parsed = trimmed === '' ? 0 : Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) return;

        setIsSavingCap(true);
        const ok = await onUpdateProject(project.id, { budgetAmount: parsed });
        setIsSavingCap(false);
        if (ok) {
            setIsEditingCap(false);
        }
    };

    const handleApplyExpensePreset = (preset: WorkspaceExpenseQuickPreset) => {
        setTitle(preset.title);
        setCategory(preset.category);
        setExpenseType(preset.expenseType);
        window.setTimeout(() => {
            amountInputRef.current?.focus();
        }, 40);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const parsedAmount = Number(amountStr);
        if (!title.trim() || !Number.isFinite(parsedAmount) || parsedAmount < 0) return;

        setIsSaving(true);
        const created = await onAddExpense({
            projectId: project.id,
            title: title.trim(),
            category,
            amount: parsedAmount,
            expenseType,
            expenseDate: expenseDateStr ? new Date(`${expenseDateStr}T00:00:00`) : new Date(),
            vendorName: vendorName.trim(),
        });
        if (created) {
            setTitle('');
            setAmountStr('');
        }
        setIsSaving(false);
    };

    return (
        <div className="flex-1 flex flex-col space-y-3.5 min-h-full">
            {/* Budget Progress & Inline Cap Editor */}
            <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-3 shrink-0">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                    <div>
                        <div className="flex items-center justify-between gap-1">
                            <p className="text-[11px] font-semibold text-slate-400">เพดานงบที่ตั้งไว้</p>
                            {!isEditingCap && (
                                <button
                                    type="button"
                                    onClick={() => setIsEditingCap(true)}
                                    className="text-[10px] font-bold text-violet-600 hover:text-violet-800 inline-flex items-center gap-0.5 transition-colors"
                                >
                                    <Pencil className="w-2.5 h-2.5" />
                                    {totals.cap > 0 ? 'แก้' : 'ตั้งงบ'}
                                </button>
                            )}
                        </div>
                        {isEditingCap ? (
                            <form
                                onSubmit={handleSaveCap}
                                className="flex items-center gap-1 mt-1"
                            >
                                <input
                                    type="number"
                                    min={0}
                                    step="100"
                                    value={capInput}
                                    onChange={(e) => setCapInput(e.target.value)}
                                    placeholder="บาท"
                                    autoFocus
                                    className="w-full min-w-0 px-2 py-1 rounded-lg border border-violet-300 bg-violet-50/30 text-xs font-bold tabular-nums text-slate-800 outline-none"
                                />
                                <button
                                    type="submit"
                                    disabled={isSavingCap}
                                    aria-label="บันทึกเพดานงบ"
                                    className="p-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white shrink-0 transition-colors"
                                >
                                    <Check className="w-3 h-3" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCapInput(
                                            project.budgetAmount ? String(project.budgetAmount) : ''
                                        );
                                        setIsEditingCap(false);
                                    }}
                                    aria-label="ยกเลิก"
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0 transition-colors"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </form>
                        ) : (
                            <p className="text-sm sm:text-base font-bold text-slate-800 mt-0.5">
                                {totals.cap > 0 ? formatThb(totals.cap) : 'ยังไม่กำหนด'}
                            </p>
                        )}
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold text-slate-400">จ่ายจริงแล้ว (Paid)</p>
                        <p className="text-sm sm:text-base font-bold text-rose-700 mt-0.5">
                            {formatThb(totals.paid)}
                        </p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold text-slate-400">มัดจำ / PO (Committed)</p>
                        <p className="text-sm sm:text-base font-bold text-amber-700 mt-0.5">
                            {formatThb(totals.committed)}
                        </p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold text-slate-400">
                            {totals.overBudget ? 'เกินงบประมาณ' : 'งบคงเหลือ'}
                        </p>
                        <p
                            className={`text-sm sm:text-base font-bold mt-0.5 ${
                                totals.overBudget ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                        >
                            {totals.cap > 0
                                ? totals.overBudget
                                    ? `-${formatThb(Math.abs(totals.remaining))}`
                                    : formatThb(totals.remaining)
                                : '—'}
                        </p>
                    </div>
                </div>

                {/* Stacked Bar */}
                {totals.cap > 0 && (
                    <div className="space-y-1.5">
                        <div className="h-2.5 rounded-full bg-rose-50 border border-pink-100 overflow-hidden flex">
                            <div
                                className="h-full bg-rose-400"
                                style={{ width: `${totals.paidPct}%` }}
                            />
                            <div
                                className="h-full bg-amber-300"
                                style={{ width: `${totals.committedPct}%` }}
                            />
                            <div
                                className="h-full bg-sky-300"
                                style={{ width: `${totals.plannedPct}%` }}
                            />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                            <div className="flex flex-wrap items-center gap-3">
                                <span className="inline-flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full bg-rose-400" />
                                    จ่ายจริง {totals.paidPct}%
                                </span>
                                <span className="inline-flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full bg-amber-300" />
                                    มัดจำ/PO {totals.committedPct}%
                                </span>
                                {totals.planned > 0 && (
                                    <span className="inline-flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full bg-sky-300" />
                                        ประมาณการ {formatThb(totals.planned)}
                                    </span>
                                )}
                            </div>
                            {totals.overBudget && (
                                <span className="font-semibold text-rose-600 inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    เกินเพดานงบแล้ว
                                </span>
                            )}
                        </div>
                    </div>
                )}

                {/* Per-Category Breakdown Strip */}
                {categoryBreakdown.length > 0 && (
                    <div className="pt-2.5 border-t border-pink-100/70 flex flex-wrap gap-2">
                        {categoryBreakdown.map((item) => (
                            <div
                                key={item.key}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-50/40 border border-pink-100/80 text-[11px] flex items-center gap-1.5 tabular-nums"
                            >
                                <span className="font-semibold text-slate-700">{item.label}</span>
                                <span className="text-slate-300">·</span>
                                <span className="font-bold text-rose-800">{formatThb(item.amount)}</span>
                                <span className="text-slate-400">({item.pct}%)</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Add Expense Form */}
            <form
                onSubmit={handleSubmit}
                className="p-3.5 rounded-2xl border border-pink-100/90 bg-rose-50/30 space-y-2.5 shrink-0"
            >
                <h4 className="text-xs font-bold text-slate-800">บันทึกรายการงบ / ค่าใช้จ่ายโปรเจกต์</h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="รายการ เช่น มัดจำผลิต 50% ล็อตแรก"
                        className="sm:col-span-5 px-3 py-1.5 min-h-[38px] rounded-xl border border-pink-200/80 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-400 outline-none"
                    />
                    <div className="sm:col-span-4">
                        <FilterDropdown
                            label="หมวดค่าใช้จ่าย"
                            value={category}
                            onChange={setCategory}
                            options={EXPENSE_CATEGORY_OPTIONS}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-56"
                        />
                    </div>
                    <div className="sm:col-span-3">
                        <FilterDropdown
                            label="สถานะรายการ"
                            value={expenseType}
                            onChange={(val) => setExpenseType(val as ProjectExpenseType)}
                            options={EXPENSE_TYPE_OPTIONS}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-48"
                        />
                    </div>
                    <input
                        ref={amountInputRef}
                        type="number"
                        min={0}
                        step="1"
                        value={amountStr}
                        onChange={(e) => setAmountStr(e.target.value)}
                        placeholder="จำนวนเงิน (บาท)"
                        className="sm:col-span-3 px-3 py-1.5 min-h-[38px] rounded-xl border border-pink-200/80 bg-white text-xs font-semibold tabular-nums text-slate-800 placeholder:text-slate-400 focus:border-violet-400 outline-none"
                    />
                    <div className="sm:col-span-4">
                        <PastelDateTrigger
                            value={expenseDateStr}
                            onChange={setExpenseDateStr}
                            placeholder="วันที่ทำรายการ"
                            clearable={false}
                        />
                    </div>
                    <input
                        type="text"
                        value={vendorName}
                        onChange={(e) => setVendorName(e.target.value)}
                        placeholder="ซัพพลายเออร์ (ถ้ามี)"
                        className="sm:col-span-3 px-3 py-1.5 min-h-[38px] rounded-xl border border-pink-200/80 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-400 outline-none"
                    />
                    <button
                        type="submit"
                        disabled={isSaving || !title.trim() || !amountStr}
                        className="sm:col-span-2 min-h-[38px] px-3 py-1.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-45"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        บันทึก
                    </button>
                </div>
            </form>

            {/* Full-Height Expenses Ledger or Quick-Start Empty State */}
            {isLoading ? (
                <div className="flex-1 min-h-[140px] rounded-2xl border border-pink-100 bg-rose-50/25 animate-pulse" />
            ) : expenses.length === 0 ? (
                <div className="flex-1 flex flex-col justify-center items-center text-center p-5 rounded-2xl border border-dashed border-pink-200/90 bg-white/85 gap-4">
                    <div className="space-y-1.5 max-w-md">
                        <div className="w-10 h-10 mx-auto rounded-2xl bg-pink-50 border border-pink-200/70 text-pink-500 flex items-center justify-center">
                            <Wallet className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-bold text-slate-800">
                            ยังไม่มีรายการค่าใช้จ่ายในโปรเจกต์นี้
                        </p>
                        <p className="text-xs text-slate-500">
                            กดเลือกรายการยอดนิยมด้านล่างเพื่อเติมข้อมูลลงฟอร์มด้านบนอัตโนมัติ แล้วใส่ยอดเงินเพื่อบันทึกได้ทันที
                        </p>
                    </div>

                    <div className="w-full max-w-2xl space-y-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                            <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                            รายการค่าใช้จ่ายยอดนิยม (คลิกเพื่อเติมลงฟอร์ม)
                        </span>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            {WORKSPACE_EXPENSE_QUICK_PRESETS.map((preset) => (
                                <button
                                    key={preset.key}
                                    type="button"
                                    onClick={() => handleApplyExpensePreset(preset)}
                                    className="px-3 py-1.5 rounded-xl border border-pink-200/80 bg-rose-50/35 hover:bg-pink-100/70 hover:border-pink-300 text-xs font-semibold text-rose-900 transition-colors"
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex-1 rounded-2xl border border-pink-100/90 bg-white overflow-x-auto ultra-slim-scroll">
                    <table className="w-full text-left border-collapse min-w-[540px]">
                        <thead>
                            <tr className="border-b border-pink-100/80 bg-rose-50/40 text-[11px] font-bold text-slate-500">
                                <th className="py-2.5 px-3">รายการ</th>
                                <th className="py-2.5 px-3">หมวด</th>
                                <th className="py-2.5 px-3">ประเภท</th>
                                <th className="py-2.5 px-3">วันที่</th>
                                <th className="py-2.5 px-3 text-right">จำนวนเงิน</th>
                                <th className="py-2.5 px-2 w-10" />
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-pink-100/60 text-xs">
                            {expenses.map((exp) => {
                                const typeMeta = PROJECT_EXPENSE_TYPE_META[exp.expenseType];
                                const catLabel =
                                    PROJECT_EXPENSE_CATEGORIES.find((c) => c.key === exp.category)
                                        ?.label || exp.category;
                                return (
                                    <tr key={exp.id} className="hover:bg-rose-50/30 transition-colors">
                                        <td className="py-2.5 px-3 min-w-0 max-w-[200px]">
                                            <p className="font-semibold text-slate-800 truncate">
                                                {exp.title}
                                            </p>
                                            {exp.vendorName && (
                                                <p className="text-[10px] text-slate-400 truncate">
                                                    {exp.vendorName}
                                                </p>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-600">{catLabel}</td>
                                        <td className={`py-2.5 px-3 font-semibold ${typeMeta.textClass}`}>
                                            {typeMeta.label}
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-500 tabular-nums">
                                            {formatDisplayDate(exp.expenseDate)}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-bold text-slate-800 tabular-nums">
                                            {formatThb(exp.amount)}
                                        </td>
                                        <td className="py-2.5 px-2 text-right">
                                            <button
                                                type="button"
                                                onClick={() => onDeleteExpense(exp.id)}
                                                aria-label={`ลบรายการ ${exp.title}`}
                                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default WorkspaceBudgetTab;
