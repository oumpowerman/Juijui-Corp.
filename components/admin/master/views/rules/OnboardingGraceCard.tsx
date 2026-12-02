import React from 'react';
import { Sprout, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { WorkTimeConfig } from './WorkTimeCard';
import { MAX_ONBOARDING_GRACE_DAYS, MIN_ONBOARDING_GRACE_DAYS } from '../../../../../lib/onboardingGrace';

interface OnboardingGraceCardProps {
    tempTimeConfig: WorkTimeConfig;
    setTempTimeConfig: React.Dispatch<React.SetStateAction<WorkTimeConfig>>;
}

const PRESET_DAYS = [
    { value: '1', label: '1 วัน' },
    { value: '2', label: '2 วัน (แนะนำ)' },
    { value: '3', label: '3 วัน' },
    { value: '5', label: '5 วัน' },
];

const OnboardingGraceCard: React.FC<OnboardingGraceCardProps> = ({
    tempTimeConfig,
    setTempTimeConfig,
}) => {
    const isEnabled = (tempTimeConfig.onboardingGraceEnabled ?? 'true') !== 'false';
    const currentDays = tempTimeConfig.onboardingGraceDays || '2';

    const handleDaysChange = (rawVal: string) => {
        if (rawVal === '') {
            setTempTimeConfig((prev) => ({ ...prev, onboardingGraceDays: '' }));
            return;
        }
        const parsed = parseInt(rawVal, 10);
        if (Number.isNaN(parsed)) return;
        const clamped = Math.min(MAX_ONBOARDING_GRACE_DAYS, Math.max(MIN_ONBOARDING_GRACE_DAYS, parsed));
        setTempTimeConfig((prev) => ({ ...prev, onboardingGraceDays: String(clamped) }));
    };

    const handleBlur = () => {
        const parsed = parseInt(currentDays, 10);
        if (Number.isNaN(parsed) || parsed < MIN_ONBOARDING_GRACE_DAYS) {
            setTempTimeConfig((prev) => ({ ...prev, onboardingGraceDays: '2' }));
        }
    };

    return (
        <div className="mt-6 rounded-2xl border border-[#E5DEC9] bg-[#FAF6F0] p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                    <h4 className="text-sm font-bold text-[#5C544A] flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-[#EEF5F0] border border-[#D5E3D8] flex items-center justify-center shrink-0">
                            <Sprout className="w-4 h-4 text-[#5B7B65]" />
                        </span>
                        <span className="truncate">ช่วงผ่อนผันพนักงานใหม่ (Onboarding Grace Period)</span>
                    </h4>
                    <p className="text-xs text-[#7D7366] leading-relaxed pl-10">
                        ยกเว้นการหัก HP จากการเข้าสาย กลับก่อนเวลา ลืมตอกบัตรออก ขาดงาน หรือเช็คอิน WFH/On-site ในช่วงวันทำงานแรกๆ
                    </p>
                </div>

                <div className="flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-xl border border-[#E5DEC9] shrink-0 self-end sm:self-auto">
                    <span className={`text-xs font-bold ${isEnabled ? 'text-[#5B7B65]' : 'text-[#9C9286]'}`}>
                        {isEnabled ? 'เปิดใช้งาน' : 'ปิดการใช้งาน'}
                    </span>
                    <button
                        id="btn-toggle-onboarding-grace"
                        type="button"
                        onClick={() =>
                            setTempTimeConfig((prev) => ({
                                ...prev,
                                onboardingGraceEnabled: isEnabled ? 'false' : 'true',
                            }))
                        }
                        className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                            isEnabled ? 'bg-[#5B7B65]' : 'bg-[#D6CFC2]'
                        }`}
                        aria-label="เปิดหรือปิดช่วงผ่อนผันพนักงานใหม่"
                    >
                        <motion.div
                            layout
                            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                            className={`bg-white w-4 h-4 rounded-full shadow-sm ${
                                isEnabled ? 'ml-auto' : 'mr-auto'
                            }`}
                        />
                    </button>
                </div>
            </div>

            <AnimatePresence initial={false}>
                {isEnabled && (
                    <motion.div
                        key="onboarding-grace-settings"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] as const }}
                        className="overflow-hidden"
                    >
                        <div className="mt-4 pt-4 border-t border-[#E5DEC9] grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                            <div className="lg:col-span-4 space-y-1.5">
                                <label
                                    htmlFor="input-onboarding-grace-days"
                                    className="block text-xs font-bold text-[#5C544A]"
                                >
                                    จำนวนวันทำงานที่ยกเว้นโทษ (1–14 วัน)
                                </label>
                                <div className="relative">
                                    <input
                                        id="input-onboarding-grace-days"
                                        type="number"
                                        min={MIN_ONBOARDING_GRACE_DAYS}
                                        max={MAX_ONBOARDING_GRACE_DAYS}
                                        value={currentDays}
                                        onChange={(e) => handleDaysChange(e.target.value)}
                                        onBlur={handleBlur}
                                        className="w-full pl-4 pr-20 py-2.5 bg-white border border-[#E5DEC9] rounded-xl font-bold text-sm text-[#5C544A] tabular-nums focus:border-[#5B7B65] focus:ring-2 focus:ring-[#EEF5F0] outline-none"
                                    />
                                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#7D7366] bg-[#FAF6F0] px-2 py-1 rounded-lg border border-[#E5DEC9]">
                                        วันทำงาน
                                    </span>
                                </div>
                            </div>

                            <div className="lg:col-span-8 space-y-1.5">
                                <span className="block text-xs font-semibold text-[#7D7366]">
                                    เลือกด่วน (Quick Presets)
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                    {PRESET_DAYS.map((preset) => {
                                        const active = String(currentDays) === preset.value;
                                        return (
                                            <button
                                                key={preset.value}
                                                type="button"
                                                onClick={() =>
                                                    setTempTimeConfig((prev) => ({
                                                        ...prev,
                                                        onboardingGraceDays: preset.value,
                                                    }))
                                                }
                                                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border transition-colors whitespace-nowrap tabular-nums min-h-[38px] ${
                                                    active
                                                        ? 'bg-[#EEF5F0] text-[#45634F] border-[#5B7B65]'
                                                        : 'bg-white text-[#6E6459] border-[#E5DEC9] hover:bg-[#F5EFE6]'
                                                }`}
                                            >
                                                {preset.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#EEF5F0] border border-[#D5E3D8] px-3.5 py-2.5 text-xs text-[#4A6453]">
                            <ShieldCheck className="w-4 h-4 text-[#5B7B65] shrink-0 mt-0.5" />
                            <p className="leading-relaxed">
                                <span className="font-bold">วิธีนับวันทำงานจริง:</span> ระบบนับเฉพาะวันทำงานที่มีการตอกบัตรหรือวันทำการ{' '}
                                <span className="font-bold tabular-nums">{currentDays || '2'}</span> วันแรกนับจากวันที่เริ่มงาน/อนุมัติเข้าทีม (ไม่นับวันหยุดเสาร์-อาทิตย์ วันหยุดบริษัท หรือวันที่ลางานเต็มวัน)
                            </p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default OnboardingGraceCard;
