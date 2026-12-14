import React, { useMemo, useState } from 'react';
import { Building2, Crown, Plus, Trash2, Users } from 'lucide-react';
import { User } from '../../../../types';
import { Project, ProjectMember, ProjectMemberRole } from '../../../../types/project';
import { PROJECT_MEMBER_ROLE_META } from '../../../../constants/projectConstants';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';

interface WorkspaceTeamTabProps {
    project: Project;
    members: ProjectMember[];
    users: User[];
    isLoading: boolean;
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

export const WorkspaceTeamTab: React.FC<WorkspaceTeamTabProps> = ({
    project,
    members,
    users,
    isLoading,
    onUpsertMember,
    onRemoveMember,
}) => {
    const [selectedUserId, setSelectedUserId] = useState<string>('');
    const [selectedRole, setSelectedRole] = useState<ProjectMemberRole>('MEMBER');
    const [isSaving, setIsSaving] = useState(false);

    const activeUsers = useMemo(
        () => users.filter((u) => u.isActive !== false),
        [users]
    );

    const userById = useMemo(
        () => new Map(users.map((u) => [u.id, u])),
        [users]
    );

    const userOptions: FilterOption[] = useMemo(
        () =>
            activeUsers.map((u) => ({
                key: u.id,
                label: u.name,
                subLabel: u.position || undefined,
            })),
        [activeUsers]
    );

    const handleAssign = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUserId) return;
        setIsSaving(true);
        await onUpsertMember(project.id, selectedUserId, selectedRole);
        setSelectedUserId('');
        setIsSaving(false);
    };

    const projectOwner = project.ownerId ? userById.get(project.ownerId) : undefined;

    return (
        <div className="space-y-4">
            {/* Client & Vendor Card */}
            <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-sky-50/30 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-start gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-400">ลูกค้า / แบรนด์</p>
                        <p className="text-xs font-bold text-slate-800 truncate">
                            {project.clientName?.trim() || 'โปรเจกต์ภายในองค์กร'}
                        </p>
                    </div>
                </div>
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-400">ซัพพลายเออร์ / โรงงาน</p>
                    <p className="text-xs font-bold text-slate-800 truncate">
                        {project.vendorName?.trim() || '—'}
                    </p>
                </div>
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-400">ช่องทางติดต่อซัพพลายเออร์</p>
                    <p className="text-xs font-semibold text-slate-700 truncate tabular-nums">
                        {project.vendorContact?.trim() || '—'}
                    </p>
                </div>
            </div>

            {/* Project Owner Primary Lead */}
            {projectOwner && (
                <div className="p-3 rounded-2xl border border-amber-200/80 bg-amber-50/45 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
                            {projectOwner.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                    {projectOwner.name}
                                </span>
                                <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                                หัวหน้าโปรเจกต์หลัก (Project Owner) · {projectOwner.position || 'Team'}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Add / Update Member Form */}
            <form
                onSubmit={handleAssign}
                className="p-3 rounded-2xl border border-pink-100/90 bg-rose-50/30 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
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
                    disabled={isSaving || !selectedUserId}
                    className="sm:col-span-2 min-h-[34px] px-3 py-1.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-45"
                >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มทีม
                </button>
            </form>

            {/* Member List */}
            {isLoading ? (
                <div className="space-y-2">
                    {[1, 2].map((n) => (
                        <div
                            key={n}
                            className="h-14 rounded-2xl border border-pink-100 bg-rose-50/25 animate-pulse"
                        />
                    ))}
                </div>
            ) : members.length === 0 ? (
                <div className="py-8 text-center rounded-2xl border border-dashed border-pink-200 bg-rose-50/15 space-y-1.5">
                    <Users className="w-7 h-7 mx-auto text-pink-300" />
                    <p className="text-xs font-bold text-slate-700">ยังไม่มีสมาชิกเพิ่มเติมในโปรเจกต์</p>
                    <p className="text-[11px] text-slate-400">
                        เลือกสมาชิกด้านบนเพื่อกำหนดบทบาท Project Lead, ผู้ปฏิบัติงาน หรือ QC
                    </p>
                </div>
            ) : (
                <div className="space-y-2">
                    {members.map((member) => {
                        const user = userById.get(member.userId);
                        const displayName = user?.name || 'สมาชิกในทีม';
                        return (
                            <div
                                key={member.id}
                                className="px-3.5 py-2.5 rounded-2xl border border-pink-100/85 bg-white flex flex-wrap items-center justify-between gap-2.5"
                            >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-xs shrink-0">
                                        {displayName.charAt(0)}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-800 truncate">
                                            {displayName}
                                        </p>
                                        <p className="text-[11px] text-slate-400 truncate">
                                            {user?.position || 'Team Member'}
                                        </p>
                                    </div>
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
