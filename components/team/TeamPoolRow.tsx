import React, { memo } from 'react';
import { Users, AlertCircle, Zap } from 'lucide-react';
import { Task, Status } from '../../types';
import { STATUS_COLORS } from '../../constants';
import { isTaskPendingReview } from '../../config/status';
import PendingReviewBadge from './PendingReviewBadge';

interface TeamPoolRowProps {
    type: 'POOL' | 'UNASSIGNED';
    tasks: Task[];
    weekDays: Date[];
    onEditTask: (task: Task) => void;
    // Helper function moved from parent or duplicated to keep logic self-contained
    isTaskOnDay: (task: Task, day: Date) => boolean;
    onDragStart?: (e: React.DragEvent, taskId: string, clickDate?: Date) => void;
    onTaskContextMenu?: (e: React.MouseEvent, task: Task, userId: string, date: Date) => void;
    isAdmin?: boolean;
    onOpenReview?: (taskId: string) => void;
}

const TeamPoolRow: React.FC<TeamPoolRowProps> = ({
    type,
    tasks,
    weekDays,
    onEditTask,
    isTaskOnDay,
    onDragStart,
    onTaskContextMenu,
    isAdmin = false,
    onOpenReview,
}) => {
    if (tasks.length === 0) return null;

    const isPool = type === 'POOL';
    const config = isPool ? {
        bg: 'bg-indigo-50/30',
        border: 'border-indigo-100',
        iconBg: 'bg-indigo-100',
        iconColor: 'text-indigo-500',
        Icon: Users,
        title: 'กองกลาง (Pool)',
        sub: 'ช่วยกันทำเด้อ',
        titleColor: 'text-indigo-700',
        borderColor: 'border-indigo-200',
        ringColor: 'ring-indigo-100',
        itemIconColor: 'text-indigo-400'
    } : {
        bg: 'bg-red-50/30',
        border: 'border-red-100',
        iconBg: 'bg-red-100',
        iconColor: 'text-red-500',
        Icon: AlertCircle,
        title: 'งานลอย (Empty)',
        sub: 'รีบหาคนทำด่วน!',
        titleColor: 'text-red-600',
        borderColor: 'border-red-200',
        ringColor: 'ring-red-100',
        itemIconColor: 'text-red-400'
    };

    return (
        <div className={`grid grid-cols-8 min-h-[100px] group ${config.bg} border-b ${config.border}`}>
             <div className={`col-span-1 p-4 flex flex-col items-center justify-center text-center border-r ${config.border}`}>
                <div className={`w-12 h-12 rounded-2xl ${config.iconBg} flex items-center justify-center mb-2 ${config.iconColor} shadow-inner ${!isPool && 'animate-pulse'}`}>
                    <config.Icon className="w-6 h-6" />
                </div>
                <p className={`text-xs font-bold ${config.titleColor}`}>{config.title}</p>
                <p className="text-[9px] text-gray-400">{config.sub}</p>
             </div>
             {weekDays.map(day => {
                const dayTasks = tasks.filter(t => isTaskOnDay(t, day));
                return (
                    <div key={day.toString()} className={`col-span-1 border-l ${config.border} p-1.5 relative flex flex-col gap-1`}>
                        {dayTasks.map(task => (
                            <div
                                key={task.id}
                                draggable={!!onDragStart}
                                onDragStart={(e) => {
                                    if (onDragStart) {
                                        e.dataTransfer.effectAllowed = 'copyMove';
                                        onDragStart(e, task.id, day);
                                    }
                                }}
                                onClick={() => onEditTask(task)}
                                onContextMenu={(e) => {
                                    if (onTaskContextMenu) {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        onTaskContextMenu(e, task, '', day);
                                    }
                                }}
                                title="คลิกเพื่อแก้ไข, คลิกขวาเพื่อจัดการ หรือกด Alt ค้างไว้แล้วลากเพื่อคัดลอกงาน"
                                className={`text-[10px] p-2 rounded-lg cursor-grab active:cursor-grabbing border shadow-sm hover:scale-105 transition-transform font-medium flex items-center justify-between gap-1 min-w-0 ${STATUS_COLORS[task.status as Status]} ${config.borderColor} bg-white ring-1 ${config.ringColor}`}
                            >
                                <span className="flex items-center min-w-0 flex-1">
                                    {isPool ? <Zap className={`w-3 h-3 mr-1 shrink-0 ${config.itemIconColor}`} /> : <AlertCircle className={`w-3 h-3 mr-1 shrink-0 ${config.itemIconColor}`} />}
                                    <span className="truncate">{task.title}</span>
                                </span>
                                {isTaskPendingReview(task) && (
                                    <PendingReviewBadge
                                        taskId={task.id}
                                        isAdmin={isAdmin}
                                        onOpenReview={onOpenReview}
                                        compact
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                );
             })}
        </div>
    );
};

export default memo(TeamPoolRow);
