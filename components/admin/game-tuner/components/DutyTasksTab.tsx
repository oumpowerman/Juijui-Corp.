import React, { useState } from 'react';
import { Target, Zap, Clock, Play, Loader2, Server, CalendarOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { CollapsibleCard, ConfigSlider, ClipboardCheck } from './SharedComponents';
import { PRETTY_LABELS } from '../utils/tunerHelpers';
import TimePickerModal from '../../../ui/TimePickerModal';
import { supabase } from '../../../../lib/supabase';
import { getActiveOrgIdSync } from '../../../../lib/tenantStorage';
import { useToast } from '../../../../context/ToastContext';

interface DutyTasksTabProps {
    localConfig?: any;
    handleChange: (section: string, key: string, value: any) => void;
    getFilteredGroupItems: (groupId: string) => any[];
    searchTerm?: string;
}

const VALID_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DutyTasksTab: React.FC<DutyTasksTabProps> = ({
    localConfig,
    handleChange,
    getFilteredGroupItems,
    searchTerm = ''
}) => {
    const { showToast } = useToast();
    const [isTimePickerOpen, setIsTimePickerOpen] = useState(false);
    const [isRunningManualJudge, setIsRunningManualJudge] = useState(false);

    const dutyGroupItems = getFilteredGroupItems('DUTY');
    const taskGroupItems = getFilteredGroupItems('TASK');

    const rawTaskLateTime = localConfig?.AUTO_JUDGE_CONFIG?.task_late_check_time;
    const taskLateCheckTime =
        typeof rawTaskLateTime === 'string' && VALID_TIME_REGEX.test(rawTaskLateTime.trim())
            ? rawTaskLateTime.trim()
            : '09:00';
    const allowHolidayPenalty = Boolean(localConfig?.AUTO_JUDGE_CONFIG?.allow_holiday_penalty ?? false);

    const handleSelectScheduleTime = (newTime: string) => {
        const cleaned = newTime.trim();
        if (!VALID_TIME_REGEX.test(cleaned)) {
            showToast('รูปแบบเวลาไม่ถูกต้อง (ต้องเป็น HH:mm)', 'error');
            return;
        }
        handleChange('AUTO_JUDGE_CONFIG', 'task_late_check_time', cleaned);
    };

    const handleRunManualTaskJudge = async () => {
        if (isRunningManualJudge) return;
        setIsRunningManualJudge(true);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) {
                showToast('กรุณาเข้าสู่ระบบใหม่อีกครั้งก่อนสั่งรันตรวจสอบ', 'error');
                return;
            }

            const activeOrgId = getActiveOrgIdSync();
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`
            };
            if (activeOrgId) {
                headers['x-org-id'] = activeOrgId;
            }

            const response = await fetch('/api/cron/run-task-late-judge', {
                method: 'POST',
                headers,
                body: JSON.stringify({})
            });

            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                throw new Error('เซิร์ฟเวอร์ API ไม่พร้อมใช้งานในโหมดนี้ (กรุณาใช้งานผ่านโหมด Full-stack Server หรือ pg_cron)');
            }

            const payload = await response.json();
            if (!response.ok || !payload.success) {
                throw new Error(payload.error || 'ไม่สามารถรันระบบตรวจงานส่งช้าได้');
            }

            const s = payload.summary;
            if (s?.skippedHolidayOrgs > 0) {
                showToast('วันนี้เป็นวันหยุดขององค์กร ระบบจึงข้ามการหักคะแนนตามกติกา', 'info');
            } else {
                showToast(
                    `ตรวจสอบเสร็จสิ้น: ประเมิน ${s?.tasksEvaluated ?? 0} งาน · หักคะแนน ${s?.penaltiesApplied ?? 0} รายการ`,
                    'success'
                );
            }
        } catch (err: any) {
            console.error('[DutyTasksTab] Manual task late judge error:', err);
            showToast(err?.message || 'รันตรวจสอบงานล่าช้าไม่สำเร็จ', 'error');
        } finally {
            setIsRunningManualJudge(false);
        }
    };

    const showScheduleCard =
        !searchTerm ||
        'เวลาตรวจหักคะแนนงานส่งช้า pg_cron cron server task_late_check_time'
            .toLowerCase()
            .includes(searchTerm.toLowerCase());

    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            {/* Section 1: Duty Responsibility */}
            {dutyGroupItems.length > 0 && (
                <CollapsibleCard
                    title="ระบบจัดเวรทำความสะอาดและหน้าที่รับผิดชอบ (Duty Configs)"
                    description="ตัวปรับรางวัลเมื่อทำเวรเสร็จสิ้น ตัวคูณค่าปรับกรณีละเลยเวร และชั่วโมงผ่อนปรนการยื่นหลักฐานส่งเวร"
                    icon={ClipboardCheck}
                    colorClass="orange"
                    defaultExpanded={!!searchTerm}
                    badgeText={`${dutyGroupItems.length} ตัวแปร`}
                >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {dutyGroupItems.map(item => (
                            <ConfigSlider 
                                key={`${item.section}-${item.key}`}
                                label={PRETTY_LABELS[item.key] || item.key} 
                                value={item.value} 
                                min={0} 
                                max={item.key.toLowerCase().includes('xp') ? 1000 : item.key.toLowerCase().includes('hour') ? 48 : 200} 
                                step={item.key.toLowerCase().includes('rate') || item.key.toLowerCase().includes('multiplier') ? 0.1 : 1}
                                unit={item.key.toLowerCase().includes('xp') ? 'XP' : item.key.toLowerCase().includes('coin') ? 'Coins' : item.key.toLowerCase().includes('hour') ? 'ชั่วโมง' : 'ค่าปรับ'}
                                icon={Zap} 
                                color="orange"
                                onChange={(v: number) => handleChange(item.section, item.key, v)}
                            />
                        ))}
                    </div>
                </CollapsibleCard>
            )}

            {/* Section 2: Task Performance & Server-Side Auto-Judge Schedule */}
            {(taskGroupItems.length > 0 || showScheduleCard) && (
                <CollapsibleCard
                    title="การส่งมอบภารกิจและผลสัมฤทธิ์งาน (Task Performance Variables)"
                    description="ปรับสมดุลรางวัลพื้นฐานต่อหนึ่งภารกิจ บทลงโทษหัก HP/Coins รายวันสะสม และเวลาตรวจงานล่าช้าฝั่ง Server"
                    icon={Target}
                    colorClass="rose"
                    defaultExpanded={true}
                    badgeText={`${taskGroupItems.length + 1} ตัวแปร`}
                >
                    <div className="space-y-5">
                        {/* Server-Side pg_cron Schedule Control Card */}
                        {showScheduleCard && (
                            <div className="bg-gradient-to-br from-indigo-50/70 via-white to-rose-50/40 border border-indigo-100 rounded-2xl p-4 sm:p-5 space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                    <div className="flex items-start gap-3">
                                        <div className="p-2.5 bg-indigo-100/80 text-indigo-600 rounded-xl shrink-0">
                                            <Server className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h4 className="text-sm font-bold text-slate-800">
                                                    เวลาตรวจและหักคะแนนงานส่งช้าอัตโนมัติ (Server-side pg_cron)
                                                </h4>
                                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                    ยุติธรรม 100% สำหรับงานกลุ่ม
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                                ระบบประเมินงานที่เลยกำหนดส่งพร้อมกันทุกคนในกลุ่มผ่านฐานข้อมูล (Asia/Bangkok)
                                                เมื่อกดบันทึกการตั้งค่า ตารางเวลาบน <span className="font-semibold text-indigo-600">pg_cron</span> จะปรับตามอัตโนมัติทันที
                                            </p>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={handleRunManualTaskJudge}
                                        disabled={isRunningManualJudge}
                                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold shadow-xs transition-colors shrink-0 disabled:opacity-50"
                                    >
                                        {isRunningManualJudge ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Play className="w-3.5 h-3.5" />
                                        )}
                                        <span>รันตรวจสอบตอนนี้</span>
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                    {/* Time Picker Control */}
                                    <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-700">
                                                เวลารันตรวจสอบประจำวัน (เวลาไทย)
                                            </p>
                                            <p className="text-[11px] text-slate-400 mt-0.5">
                                                ตรวจงานที่เลยกำหนดส่งเมื่อวานขึ้นไป
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsTimePickerOpen(true)}
                                            className="inline-flex items-center gap-2 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200 text-indigo-700 rounded-xl text-sm font-bold tabular-nums transition-colors shrink-0"
                                        >
                                            <Clock className="w-4 h-4 text-indigo-500" />
                                            <span>{taskLateCheckTime} น.</span>
                                        </button>
                                    </div>

                                    {/* Holiday Exemption Toggle */}
                                    <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 flex items-center justify-between gap-3">
                                        <div className="flex items-start gap-2.5 min-w-0">
                                            <CalendarOff className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-slate-700">
                                                    หักคะแนนงานช้าในวันหยุดบริษัท
                                                </p>
                                                <p className="text-[11px] text-slate-400 mt-0.5">
                                                    {allowHolidayPenalty
                                                        ? 'เปิดอยู่: หักคะแนนแม้เป็นวันหยุดนักขัตฤกษ์'
                                                        : 'ปิดอยู่ (แนะนำ): ข้ามการหักคะแนนในวันหยุดบริษัท'}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={allowHolidayPenalty}
                                            onClick={() =>
                                                handleChange(
                                                    'AUTO_JUDGE_CONFIG',
                                                    'allow_holiday_penalty',
                                                    !allowHolidayPenalty
                                                )
                                            }
                                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                                                allowHolidayPenalty ? 'bg-rose-500' : 'bg-slate-200'
                                            }`}
                                        >
                                            <span
                                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                                                    allowHolidayPenalty ? 'translate-x-5' : 'translate-x-0'
                                                }`}
                                            />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Existing Numeric Sliders */}
                        {taskGroupItems.length > 0 && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {taskGroupItems.map(item => (
                                    <ConfigSlider 
                                        key={`${item.section}-${item.key}`}
                                        label={PRETTY_LABELS[item.key] || item.key} 
                                        value={item.value} 
                                        min={0} 
                                        max={item.key.toLowerCase().includes('xp') ? 1000 : 200} 
                                        step={item.key.toLowerCase().includes('rate') || item.key.toLowerCase().includes('multiplier') ? 0.1 : 1}
                                        unit={item.key.toLowerCase().includes('xp') ? 'XP' : item.key.toLowerCase().includes('coin') ? 'Coins' : 'อัตรา'}
                                        icon={Zap} 
                                        color="rose"
                                        onChange={(v: number) => handleChange(item.section, item.key, v)}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </CollapsibleCard>
            )}

            {/* Empty State */}
            {dutyGroupItems.length === 0 && taskGroupItems.length === 0 && !showScheduleCard && (
                <div className="text-center py-12 text-slate-400 bg-white/40 rounded-3xl border border-dashed">
                    ไม่พบตัวแปรจัดเวรทำความสะอาดหรือภารกิจงานที่ตรงกับการค้นหา 🧹
                </div>
            )}

            <TimePickerModal
                isOpen={isTimePickerOpen}
                onClose={() => setIsTimePickerOpen(false)}
                initialTime={taskLateCheckTime}
                onSelect={handleSelectScheduleTime}
            />
        </motion.div>
    );
};
