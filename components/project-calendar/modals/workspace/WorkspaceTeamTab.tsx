import React, { useEffect, useMemo, useState } from 'react';
import {
    Building2,
    Check,
    Crown,
    Pencil,
    Plus,
    Search,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { Task, User } from '../../../../types';
import {
    Project,
    ProjectFormInput,
    ProjectMember,
    ProjectMemberRole,
} from '../../../../types/project';
import { PROJECT_MEMBER_ROLE_META } from '../../../../constants/projectConstants';
import { isTaskCompleted } from '../../../../constants';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';

interface WorkspaceTeamTabProps {
    project: Project;
    projectTasks: Task[];
    members: ProjectMember[];
    users: User[];
    isLoading: boolean;
    onUpdateProject: (projectId: string, partial: Partial<ProjectFormInput>) => Promise<boolean>;
    onUpsertMember: (projectId: string, userId: string, role: ProjectMemberRole) => Promise<void>;
    onRemoveMember: (memberId: string) => Promise<void>;
}

const ROLE_OPTIONS: FilterOption[] = (
    Object.values(PROJECT_MEMBER_ROLE_META) as Array<{
        key: ProjectMemberRole;
        label: string;
        desc: string;
    }>
).map((r) => ({
    key: r.key,
    label: r.label,
    subLabel: r.desc,
}));

interface MemberWorkloadStats {
    total: number;
    done: number;
}

export const WorkspaceTeamTab: React.FC<WorkspaceTeamTabProps> = ({
    project,
    projectTasks,
    members,
    users,
    isLoading,
    onUpdateProject,
    onUpsertMember,
    onRemoveMember,
}) => {
    const [selectedUserId, setSelectedUserId] = useState<string>('');
    const [selectedRole, setSelectedRole] = useState<ProjectMemberRole>('MEMBER');
    const [isSavingMember, setIsSavingMember] = useState(false);
    const [quickAddingUserId, setQuickAddingUserId] = useState<string | null>(null);
    const [quickSearch, setQuickSearch] = useState('');

    // Inline Client / Supplier quick-edit state
    const [isEditingVendor, setIsEditingVendor] = useState(false);
    const [clientNameInput, setClientNameInput] = useState(project.clientName || '');
    const [vendorNameInput, setVendorNameInput] = useState(project.vendorName || '');
    const [vendorContactInput, setVendorContactInput] = useState(project.vendorContact || '');
    const [isSavingVendor, setIsSavingVendor] = useState(false);

    useEffect(() => {
        setClientNameInput(project.clientName || '');
        setVendorNameInput(project.vendorName || '');
        setVendorContactInput(project.vendorContact || '');
        setIsEditingVendor(false);
    }, [project.id, project.clientName, project.vendorName, project.vendorContact]);

    const activeUsers = useMemo(
        () => users.filter((u) => u.isActive !== false),
        [users]
    );

    const userById = useMemo(
        () => new Map(users.map((u) => [u.id, u])),
        [users]
    );

    const memberUserIds = useMemo(
        () => new Set(members.map((m) => m.userId)),
        [members]
    );

    // Live per-user workload computed from projectTasks
    const workloadByUserId = useMemo(() => {
        const map = new Map<string, MemberWorkloadStats>();
        projectTasks.forEach((task) => {
            const done = isTaskCompleted(task.status as string);
            const participantIds = new Set(
                [
                    ...(task.assigneeIds || []),
                    ...(task.editorIds || []),
                    ...(task.ideaOwnerIds || []),
                ].filter(Boolean)
            );
            participantIds.forEach((uid) => {
                const curr = map.get(uid) || { total: 0, done: 0 };
                curr.total += 1;
                if (done) curr.done += 1;
                map.set(uid, curr);
            });
        });
        return map;
    }, [projectTasks]);

    const userOptions: FilterOption[] = useMemo(
        () =>
            activeUsers.map((u) => ({
                key: u.id,
                label: u.name,
                subLabel: u.position || undefined,
            })),
        [activeUsers]
    );

    const quickPickCandidates = useMemo(() => {
        const q = quickSearch.trim().toLowerCase();
        return activeUsers
            .filter((u) => !memberUserIds.has(u.id))
            .filter((u) => {
                if (!q) return true;
                return (
                    u.name.toLowerCase().includes(q) ||
                    (u.position || '').toLowerCase().includes(q)
                );
            })
            .slice(0, 12);
    }, [activeUsers, memberUserIds, quickSearch]);

    const handleAssign = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUserId) return;
        setIsSavingMember(true);
        await onUpsertMember(project.id, selectedUserId, selectedRole);
        setSelectedUserId('');
        setIsSavingMember(false);
    };

    const handleQuickAddMember = async (userId: string) => {
        setQuickAddingUserId(userId);
        await onUpsertMember(project.id, userId, 'MEMBER');
        setQuickAddingUserId(null);
    };

    const handleSaveVendor = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSavingVendor(true);
        const ok = await onUpdateProject(project.id, {
            clientName: clientNameInput.trim(),
            vendorName: vendorNameInput.trim(),
            vendorContact: vendorContactInput.trim(),
        });
        setIsSavingVendor(false);
        if (ok) {
            setIsEditingVendor(false);
        }
    };

    const projectOwner = project.ownerId ? userById.get(project.ownerId) : undefined;
    const ownerWorkload = project.ownerId ? workloadByUserId.get(project.ownerId) : undefined;

    const renderWorkloadBadge = (stats?: MemberWorkloadStats) => {
        if (!stats || stats.total === 0) {
            return (
                <span className="text-[11px] text-slate-400 tabular-nums">
                    ยังไม่มีงานที่มอบหมาย
                </span>
            );
        }
        const pct = Math.round((stats.done / stats.total) * 100);
        return (
            <div className="flex items-center gap-2 text-[11px] tabular-nums">
                <span className="text-slate-600 font-semibold">
                    {stats.done}/{stats.total} งาน
                </span>
                <div className="w-16 h-1.5 rounded-full bg-rose-100 overflow-hidden shrink-0">
                    <div
                        className="h-full rounded-full bg-emerald-400"
                        style={{ width: `${pct}%` }}
                    />
                </div>
            </div>
        );
    };

    return (
        <div className="flex-1 flex flex-col space-y-3.5 min-h-full">
            {/* Client & Vendor Card with Inline Quick-Edit */}
            <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-sky-50/35 space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <Building2 className="w-4 h-4 text-sky-500 shrink-0" />
                        <h4 className="text-xs font-bold text-slate-800 truncate">
                            ลูกค้า / แบรนด์ & ซัพพลายเออร์ / โรงงาน
                        </h4>
                    </div>
                    {!isEditingVendor ? (
                        <button
                            type="button"
                            onClick={() => setIsEditingVendor(true)}
                            className="px-2.5 py-1 rounded-xl border border-sky-200/80 bg-white hover:bg-sky-50 text-sky-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
                        >
                            <Pencil className="w-3 h-3" />
                            แก้ไขคู่ค้า
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                setClientNameInput(project.clientName || '');
                                setVendorNameInput(project.vendorName || '');
                                setVendorContactInput(project.vendorContact || '');
                                setIsEditingVendor(false);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white transition-colors"
                            aria-label="ยกเลิกการแก้ไขคู่ค้า"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                {isEditingVendor ? (
                    <form
                        onSubmit={handleSaveVendor}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                        <input
                            type="text"
                            value={clientNameInput}
                            onChange={(e) => setClientNameInput(e.target.value)}
                            placeholder="ลูกค้า / แบรนด์ (ว่างไว้ = โปรเจกต์ภายใน)"
                            className="sm:col-span-4 px-3 py-1.5 min-h-[36px] rounded-xl border border-sky-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-400 outline-none"
                        />
                        <input
                            type="text"
                            value={vendorNameInput}
                            onChange={(e) => setVendorNameInput(e.target.value)}
                            placeholder="ชื่อโรงงาน / ซัพพลายเออร์"
                            className="sm:col-span-3 px-3 py-1.5 min-h-[36px] rounded-xl border border-sky-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-400 outline-none"
                        />
                        <input
                            type="text"
                            value={vendorContactInput}
                            onChange={(e) => setVendorContactInput(e.target.value)}
                            placeholder="เบอร์โทร / Line / อีเมลติดต่อ"
                            className="sm:col-span-3 px-3 py-1.5 min-h-[36px] rounded-xl border border-sky-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-400 outline-none"
                        />
                        <button
                            type="submit"
                            disabled={isSavingVendor}
                            className="sm:col-span-2 min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                        >
                            <Check className="w-3.5 h-3.5" />
                            บันทึก
                        </button>
                    </form>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-slate-400">ลูกค้า / แบรนด์</p>
                            <p className="text-xs font-bold text-slate-800 truncate mt-0.5">
                                {project.clientName?.trim() || 'โปรเจกต์ภายในองค์กร'}
                            </p>
                        </div>
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-slate-400">ซัพพลายเออร์ / โรงงาน</p>
                            <p className="text-xs font-bold text-slate-800 truncate mt-0.5">
                                {project.vendorName?.trim() || 'ยังไม่ระบุ'}
                            </p>
                        </div>
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-slate-400">ช่องทางติดต่อซัพพลายเออร์</p>
                            <p className="text-xs font-semibold text-slate-700 truncate tabular-nums mt-0.5">
                                {project.vendorContact?.trim() || '—'}
                            </p>
                        </div>
                    </div>
                )}
            </div>

            {/* Project Owner Primary Lead + Workload */}
            {projectOwner && (
                <div className="p-3 rounded-2xl border border-amber-200/80 bg-amber-50/45 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {projectOwner.avatarUrl ? (
                            <img
                                src={projectOwner.avatarUrl}
                                alt={projectOwner.name}
                                className="w-9 h-9 rounded-xl object-cover border border-amber-200 shrink-0"
                            />
                        ) : (
                            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
                                {projectOwner.name.charAt(0)}
                            </div>
                        )}
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                    {projectOwner.name}
                                </span>
                                <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                                หัวหน้าโปรเจกต์หลัก (Owner) · {projectOwner.position || 'Team'}
                            </p>
                        </div>
                    </div>
                    <div className="shrink-0">{renderWorkloadBadge(ownerWorkload)}</div>
                </div>
            )}

            {/* Add / Update Member Form */}
            <form
                onSubmit={handleAssign}
                className="p-3 rounded-2xl border border-pink-100/90 bg-rose-50/30 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center shrink-0"
            >
                <div className="sm:col-span-6">
                    <FilterDropdown
                        label="เลือกสมาชิกในทีม..."
                        value={selectedUserId}
                        onChange={setSelectedUserId}
                        options={userOptions}
                        showAllOption={false}
                        clearable
                        searchable
                        usePortal
                        portalZIndexClass="z-[75]"
                        size="sm"
                        accent="pastel"
                        panelWidthClass="w-72"
                    />
                </div>
                <div className="sm:col-span-4">
                    <FilterDropdown
                        label="บทบาท"
                        value={selectedRole}
                        onChange={(val) => setSelectedRole(val as ProjectMemberRole)}
                        options={ROLE_OPTIONS}
                        showAllOption={false}
                        clearable={false}
                        searchable={false}
                        usePortal
                        portalZIndexClass="z-[75]"
                        size="sm"
                        accent="pastel"
                        panelWidthClass="w-64"
                    />
                </div>
                <button
                    type="submit"
                    disabled={isSavingMember || !selectedUserId}
                    className="sm:col-span-2 min-h-[34px] px-3 py-1.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-45"
                >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มทีม
                </button>
            </form>

            {/* Full-Height Member List or Quick-Pick Team Grid */}
            {isLoading ? (
                <div className="space-y-2 flex-1">
                    {[1, 2, 3].map((n) => (
                        <div
                            key={n}
                            className="h-14 rounded-2xl border border-pink-100 bg-rose-50/25 animate-pulse"
                        />
                    ))}
                </div>
            ) : members.length === 0 ? (
                <div className="flex-1 flex flex-col justify-between gap-3.5 p-4 rounded-2xl border border-dashed border-pink-200/90 bg-white/85">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-pink-100/80">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-pink-50 border border-pink-200/70 text-pink-500 flex items-center justify-center shrink-0">
                                <Users className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-slate-800">
                                    เลือกสมาชิกเข้าทีมโปรเจกต์ในคลิกเดียว
                                </p>
                                <p className="text-[11px] text-slate-500">
                                    กดปุ่ม + เพื่อเพิ่มเข้าโปรเจกต์ แล้วปรับบทบาท (Lead / Member / QC) ได้ทันที
                                </p>
                            </div>
                        </div>

                        {activeUsers.length > 4 && (
                            <div className="relative w-full sm:w-52 shrink-0">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={quickSearch}
                                    onChange={(e) => setQuickSearch(e.target.value)}
                                    placeholder="ค้นหาชื่อหรือตำแหน่ง..."
                                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-pink-200/80 bg-rose-50/20 text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-400 focus:bg-white outline-none"
                                />
                            </div>
                        )}
                    </div>

                    {quickPickCandidates.length > 0 ? (
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 content-start">
                            {quickPickCandidates.map((u) => {
                                const stats = workloadByUserId.get(u.id);
                                const isAdding = quickAddingUserId === u.id;
                                return (
                                    <div
                                        key={u.id}
                                        className="p-2.5 rounded-xl border border-pink-100/90 bg-rose-50/15 hover:bg-rose-50/50 transition-colors flex items-center justify-between gap-2"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            {u.avatarUrl ? (
                                                <img
                                                    src={u.avatarUrl}
                                                    alt={u.name}
                                                    className="w-8 h-8 rounded-xl object-cover border border-white shrink-0"
                                                />
                                            ) : (
                                                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-xs shrink-0">
                                                    {u.name.charAt(0)}
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-slate-800 truncate">
                                                    {u.name}
                                                </p>
                                                <p className="text-[10px] text-slate-500 truncate tabular-nums">
                                                    {u.position || 'Team'}
                                                    {stats && stats.total > 0
                                                        ? ` · ${stats.total} งาน`
                                                        : ''}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={Boolean(quickAddingUserId)}
                                            onClick={() => handleQuickAddMember(u.id)}
                                            aria-label={`เพิ่ม ${u.name} เข้าโปรเจกต์`}
                                            className="min-w-[36px] min-h-[34px] px-2.5 rounded-xl bg-white hover:bg-pink-500 text-rose-700 hover:text-white border border-pink-200 hover:border-pink-500 text-[11px] font-semibold inline-flex items-center justify-center gap-1 shrink-0 transition-colors disabled:opacity-50"
                                        >
                                            <UserPlus className="w-3.5 h-3.5" />
                                            <span>{isAdding ? '...' : 'เพิ่ม'}</span>
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center py-6 text-center">
                            <p className="text-xs font-semibold text-slate-600">
                                ไม่พบรายชื่อสมาชิกที่ตรงกับคำค้นหา
                            </p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex-1 space-y-2">
                    {members.map((member) => {
                        const user = userById.get(member.userId);
                        const displayName = user?.name || 'สมาชิกในทีม';
                        const stats = workloadByUserId.get(member.userId);
                        return (
                            <div
                                key={member.id}
                                className="px-3.5 py-2.5 rounded-2xl border border-pink-100/85 bg-white flex flex-wrap items-center justify-between gap-2.5"
                            >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    {user?.avatarUrl ? (
                                        <img
                                            src={user.avatarUrl}
                                            alt={displayName}
                                            className="w-8 h-8 rounded-xl object-cover border border-pink-100 shrink-0"
                                        />
                                    ) : (
                                        <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-xs shrink-0">
                                            {displayName.charAt(0)}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-800 truncate">
                                            {displayName}
                                        </p>
                                        <p className="text-[11px] text-slate-400 truncate">
                                            {user?.position || 'Team Member'}
                                        </p>
                                    </div>
                                </div>

                                <div className="hidden md:block shrink-0 mr-1">
                                    {renderWorkloadBadge(stats)}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    <FilterDropdown
                                        label="บทบาท"
                                        value={member.role}
                                        onChange={(val) =>
                                            onUpsertMember(
                                                project.id,
                                                member.userId,
                                                val as ProjectMemberRole
                                            )
                                        }
                                        options={ROLE_OPTIONS}
                                        showAllOption={false}
                                        clearable={false}
                                        searchable={false}
                                        usePortal
                                        portalZIndexClass="z-[75]"
                                        size="sm"
                                        accent="pastel"
                                        panelWidthClass="w-60"
                                        buttonClassName="min-w-[138px]"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => onRemoveMember(member.id)}
                                        aria-label={`นำ ${displayName} ออกจากโปรเจกต์`}
                                        className="p-2 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-colors"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default WorkspaceTeamTab;
