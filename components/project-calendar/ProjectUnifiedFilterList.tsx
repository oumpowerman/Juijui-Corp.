import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Pin, Loader2 } from 'lucide-react';
import { ProjectWorkstream, User } from '../../types';
import { Project } from '../../types/project';
import {
    PROJECT_STATUS_META,
    ProjectWorkstreamMeta,
} from '../../constants/projectConstants';
import ProjectThumbnail from './ProjectThumbnail';
import {
    PROJECT_CAL_SPRING,
    filterTabPanelVariants,
    TACTILE_ICON_TAP,
} from './motion/projectCalendarMotion';

export type ProjectFilterTab = 'PROJECTS' | 'WORKSTREAMS' | 'ASSIGNEES' | 'STATUSES';

interface ProjectUnifiedFilterListProps {
    activeTab: ProjectFilterTab;
    tabDirection: number;
    filteredProjects: Project[];
    filteredWorkstreams: ProjectWorkstreamMeta[];
    filteredUsers: User[];
    taskStatuses: { key: string; label: string }[];
    currentUserId: string;
    selectedProjectIds: string[];
    selectedWorkstreams: ProjectWorkstream[];
    selectedAssigneeIds: string[];
    selectedTaskStatuses: string[];
    taskCountByProject: Map<string, number>;
    hasMoreProjects: boolean;
    isLoadingMoreProjects: boolean;
    onToggleProject: (id: string) => void;
    onToggleWorkstream: (ws: ProjectWorkstream) => void;
    onToggleAssignee: (id: string) => void;
    onToggleTaskStatus: (statusKey: string) => void;
    onTogglePinProject: (project: Project) => void;
    onLoadMoreProjects: () => void;
}

const SelectionCheckBox: React.FC<{ checked: boolean }> = ({ checked }) => (
    <span
        className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
            checked ? 'bg-pink-400 border-pink-400 text-white' : 'border-pink-200 bg-white'
        }`}
    >
        <AnimatePresence initial={false}>
            {checked && (
                <motion.span
                    key="check"
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={PROJECT_CAL_SPRING}
                    className="flex items-center justify-center"
                >
                    <Check className="w-3 h-3 stroke-[2.75]" />
                </motion.span>
            )}
        </AnimatePresence>
    </span>
);

export const ProjectUnifiedFilterList: React.FC<ProjectUnifiedFilterListProps> = ({
    activeTab,
    tabDirection,
    filteredProjects,
    filteredWorkstreams,
    filteredUsers,
    taskStatuses,
    currentUserId,
    selectedProjectIds,
    selectedWorkstreams,
    selectedAssigneeIds,
    selectedTaskStatuses,
    taskCountByProject,
    hasMoreProjects,
    isLoadingMoreProjects,
    onToggleProject,
    onToggleWorkstream,
    onToggleAssignee,
    onToggleTaskStatus,
    onTogglePinProject,
    onLoadMoreProjects,
}) => {
    return (
        <div className="max-h-[248px] overflow-y-auto overflow-x-hidden overscroll-contain ultra-slim-scroll p-2 bg-white">
            <AnimatePresence mode="wait" custom={tabDirection} initial={false}>
                <motion.div
                    key={activeTab}
                    custom={tabDirection}
                    variants={filterTabPanelVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="space-y-1"
                >
                    {activeTab === 'PROJECTS' && (
                        <>
                            {filteredProjects.length === 0 ? (
                                <div className="py-8 text-center text-xs text-slate-400">
                                    ไม่พบโปรเจกต์ที่ค้นหา
                                </div>
                            ) : (
                                filteredProjects.map((project) => {
                                    const isSelected = selectedProjectIds.includes(project.id);
                                    const statusMeta = PROJECT_STATUS_META[project.status];
                                    const count = taskCountByProject.get(project.id) || 0;

                                    return (
                                        <div
                                            key={project.id}
                                            className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 transition-colors ${
                                                isSelected
                                                    ? 'bg-rose-50/90 border border-pink-200/80'
                                                    : 'hover:bg-rose-50/45 border border-transparent'
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => onToggleProject(project.id)}
                                                className="flex items-center gap-2 min-w-0 flex-1 text-left"
                                            >
                                                <SelectionCheckBox checked={isSelected} />
                                                <ProjectThumbnail
                                                    size="xs"
                                                    name={project.name}
                                                    code={project.code}
                                                    color={project.color}
                                                    thumbnailUrl={project.thumbnailUrl}
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-xs font-semibold text-slate-800 truncate">
                                                        {project.name}
                                                    </p>
                                                    <p className="text-[10px] text-slate-400 truncate tabular-nums">
                                                        {project.code ? `${project.code} · ` : ''}
                                                        {statusMeta ? `${statusMeta.label} · ` : ''}
                                                        {count} งาน
                                                    </p>
                                                </div>
                                            </button>

                                            <motion.button
                                                type="button"
                                                whileTap={TACTILE_ICON_TAP}
                                                animate={{ rotate: project.isPinned ? -18 : 0 }}
                                                transition={PROJECT_CAL_SPRING}
                                                onClick={() => onTogglePinProject(project)}
                                                title={
                                                    project.isPinned
                                                        ? 'ถอนหมุดจากแถบด่วน'
                                                        : 'ปักหมุดไว้บนแถบด่วน'
                                                }
                                                aria-label={
                                                    project.isPinned
                                                        ? `ถอนหมุด ${project.name}`
                                                        : `ปักหมุด ${project.name}`
                                                }
                                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                    project.isPinned
                                                        ? 'text-amber-500 bg-amber-50'
                                                        : 'text-slate-300 hover:text-amber-500 hover:bg-rose-50'
                                                }`}
                                            >
                                                <Pin
                                                    className={`w-3.5 h-3.5 ${
                                                        project.isPinned ? 'fill-current' : ''
                                                    }`}
                                                />
                                            </motion.button>
                                        </div>
                                    );
                                })
                            )}

                            {hasMoreProjects && (
                                <button
                                    type="button"
                                    onClick={onLoadMoreProjects}
                                    disabled={isLoadingMoreProjects}
                                    className="w-full mt-1 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100/80 text-sky-800 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
                                >
                                    {isLoadingMoreProjects && (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                    )}
                                    <span>โหลดโปรเจกต์เพิ่มเติม</span>
                                </button>
                            )}
                        </>
                    )}

                    {activeTab === 'WORKSTREAMS' &&
                        (filteredWorkstreams.length === 0 ? (
                            <div className="py-8 text-center text-xs text-slate-400">
                                ไม่พบสายงานที่ค้นหา
                            </div>
                        ) : (
                            filteredWorkstreams.map((ws) => {
                                const isSelected = selectedWorkstreams.includes(ws.key);
                                return (
                                    <button
                                        key={ws.key}
                                        type="button"
                                        onClick={() => onToggleWorkstream(ws.key)}
                                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                                            isSelected
                                                ? 'bg-rose-50/90 border border-pink-200/80'
                                                : 'hover:bg-rose-50/45 border border-transparent'
                                        }`}
                                    >
                                        <SelectionCheckBox checked={isSelected} />
                                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${ws.dotClass}`} />
                                        <span className="text-xs font-semibold text-slate-800 truncate">
                                            {ws.label}
                                        </span>
                                    </button>
                                );
                            })
                        ))}

                    {activeTab === 'ASSIGNEES' &&
                        (filteredUsers.length === 0 ? (
                            <div className="py-8 text-center text-xs text-slate-400">
                                ไม่พบสมาชิกที่ค้นหา
                            </div>
                        ) : (
                            filteredUsers.map((user) => {
                                const isSelected = selectedAssigneeIds.includes(user.id);
                                return (
                                    <button
                                        key={user.id}
                                        type="button"
                                        onClick={() => onToggleAssignee(user.id)}
                                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-left transition-colors ${
                                            isSelected
                                                ? 'bg-rose-50/90 border border-pink-200/80'
                                                : 'hover:bg-rose-50/45 border border-transparent'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <SelectionCheckBox checked={isSelected} />
                                            {user.avatarUrl ? (
                                                <img
                                                    src={user.avatarUrl}
                                                    alt={user.name}
                                                    referrerPolicy="no-referrer"
                                                    className="w-6 h-6 rounded-full object-cover ring-1 ring-pink-200/80 shrink-0"
                                                />
                                            ) : (
                                                <span className="w-6 h-6 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold flex items-center justify-center border border-pink-200 shrink-0">
                                                    {(user.name || '?').slice(0, 1).toUpperCase()}
                                                </span>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-semibold text-slate-800 truncate">
                                                    {user.id === currentUserId
                                                        ? `${user.name} (ฉัน)`
                                                        : user.name}
                                                </p>
                                                {user.position && (
                                                    <p className="text-[10px] text-slate-400 truncate">
                                                        {user.position}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })
                        ))}

                    {activeTab === 'STATUSES' &&
                        taskStatuses.map((opt) => {
                            const isSelected = selectedTaskStatuses.includes(opt.key);
                            const dotClass =
                                opt.key === 'DONE'
                                    ? 'bg-teal-400'
                                    : opt.key === 'DOING' || opt.key === 'IN_PROGRESS'
                                      ? 'bg-sky-400'
                                      : opt.key === 'WAITING' || opt.key === 'BLOCKED'
                                        ? 'bg-amber-400'
                                        : 'bg-rose-400';

                            return (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => onToggleTaskStatus(opt.key)}
                                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                                        isSelected
                                            ? 'bg-rose-50/90 border border-pink-200/80'
                                            : 'hover:bg-rose-50/45 border border-transparent'
                                    }`}
                                >
                                    <SelectionCheckBox checked={isSelected} />
                                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                                    <span className="text-xs font-semibold text-slate-800 truncate">
                                        {opt.label}
                                    </span>
                                </button>
                            );
                        })}
                </motion.div>
            </AnimatePresence>
        </div>
    );
};

export default ProjectUnifiedFilterList;
