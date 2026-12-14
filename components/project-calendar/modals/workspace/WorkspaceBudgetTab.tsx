import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, Plus, Trash2, Wallet } from 'lucide-react';
import { Project, ProjectExpense, ProjectExpenseType } from '../../../../types/project';
import {
    PROJECT_EXPENSE_CATEGORIES,
    PROJECT_EXPENSE_TYPE_META,
} from '../../../../constants/projectConstants';
import { formatThb } from '../../../../utils/projectPortfolioUtils';
import { formatDisplayDate } from '../../../ui/DatePickerModal';
import PastelDateTrigger from '../../PastelDateTrigger';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';

interface WorkspaceBudgetTabProps {
    project: Project;
    expenses: ProjectExpense[];
    isLoading: boolean;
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

    useEffect(() => {
        setVendorName(project.vendorName || '');
    }, [project.id, project.vendorName]);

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
        const cap = project.budgetAmount || 0;
        const remaining = cap - actualAndCommitted;
        const overBudget = cap > 0 && actualAndCommitted > cap;
        const paidPct = cap > 0 ? Math.min(100, Math.round((paid / cap) * 100)) : 0;
        const committedPct = cap > 0 ? Math.min(100 - paidPct, Math.round((committed / cap) * 100)) : 0;
        return { paid, committed, planned, actualAndCommitted, cap, remaining, overBudget, paidPct, committedPct };
    }, [expenses, project.budgetAmount]);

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
        <div className="space-y-4">
            {/* Budget Progress & Breakdown */}
            <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                    <div>
                        <p className="text-[11px] font-semibold text-slate-400">งบที่ตั้งไว้</p>
                        <p className="text-sm sm:text-base font-bold text-slate-800">
                            {totals.cap > 0 ? formatThb(totals.cap) : 'ไม่จำกัด'}
                        </p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold text-slate-400">จ่ายจริงแล้ว (Paid)</p>
                        <p className="text-sm sm:text-base font-bold text-rose-700">
                            {formatThb(totals.paid)}
                        </p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold text-slate-400">มัดจำ / PO (Committed)</p>
                        <p className="text-sm sm:text-base font-bold text-amber-700">
                            {formatThb(totals.committed)}
                        </p>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold text-slate-400">
                            {totals.overBudget ? 'เกินงบประมาณ' : 'งบคงเหลือ'}
                        </p>
                        <p
                            className={`text-sm sm:text-base font-bold ${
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
                        </div>
                        {totals.overBudget && (
                            <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                ยอดใช้จ่ายจริงและ PO รวมกันเกินงบที่ตั้งไว้แล้ว
                            </p>
                        )}
                    </div>
                )}
            </div>

            {/* Add Expense Form */}
            <form
                onSubmit={handleSubmit}
                className="p-3.5 rounded-2xl border border-pink-100/90 bg-rose-50/30 space-y-2.5"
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

            {/* Expenses Ledger */}
            {isLoading ? (
                <div className="h-28 rounded-2xl border border-pink-100 bg-rose-50/25 animate-pulse" />
            ) : expenses.length === 0 ? (
                <div className="py-8 text-center rounded-2xl border border-dashed border-pink-200 bg-rose-50/15 space-y-1.5">
                    <Wallet className="w-7 h-7 mx-auto text-pink-300" />
                    <p className="text-xs font-bold text-slate-700">ยังไม่มีรายการงบประมาณในโปรเจกต์นี้</p>
                    <p className="text-[11px] text-slate-400">บันทึกรายการประมาณการ มัดจำ หรือจ่ายจริงด้านบน</p>
                </div>
            ) : (
                <div className="rounded-2xl border border-pink-100/90 bg-white overflow-x-auto ultra-slim-scroll">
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
