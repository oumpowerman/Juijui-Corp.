import React from 'react';
import { motion } from 'framer-motion';
import { Sprout, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { OnboardingGraceStatus } from '../../../lib/onboardingGrace';

interface OnboardingGraceBannerProps {
    status: OnboardingGraceStatus;
}

const PROTECTION_ITEMS = [
    'เข้าสาย / กลับก่อนเวลา',
    'ลืมตอกบัตรออก / ขาดงาน',
    'เช็คอิน WFH / On-site',
];

const OnboardingGraceBanner: React.FC<OnboardingGraceBannerProps> = ({ status }) => {
    if (!status.isGracePeriod || !status.graceDayNumber) return null;

    const progressPercent = Math.min(
        100,
        Math.round((status.graceDayNumber / Math.max(1, status.totalGraceDays)) * 100)
    );

    return (
        <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] as const }}
            className="rounded-3xl bg-[#FAF6F0] border border-[#E5DEC9] p-4 sm:p-5 text-[#5C544A]"
            role="status"
            aria-label="สถานะช่วงปรับตัวพนักงานใหม่"
        >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-[#EEF5F0] border border-[#D5E3D8] flex items-center justify-center shrink-0">
                        <Sprout className="w-5 h-5 text-[#5B7B65]" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[#4A4239]">
                                ช่วงปรับตัวพนักงานใหม่ (Onboarding Grace Period)
                            </h3>
                        </div>
                        <p className="text-xs text-[#7D7366] mt-0.5 leading-relaxed">
                            ยินดีต้อนรับสู่ทีม! ระบบยกเว้นการหัก HP จากการลงเวลาทั้งหมดในช่วง{' '}
                            <span className="font-bold text-[#5C544A] tabular-nums">
                                {status.totalGraceDays}
                            </span>{' '}
                            วันทำงานแรก เพื่อให้คุณคุ้นเคยกับการตอกบัตรได้อย่างสบายใจ
                        </p>
                    </div>
                </div>

                {/* Day Counter */}
                <div className="flex items-center gap-2 bg-[#EEF5F0] border border-[#D5E3D8] rounded-2xl px-3.5 py-2 shrink-0 self-start sm:self-center">
                    <ShieldCheck className="w-4 h-4 text-[#5B7B65] shrink-0" />
                    <div className="text-right">
                        <div className="text-[10px] font-semibold text-[#5B7B65] leading-none">
                            สิทธิ์คุ้มครองวันนี้
                        </div>
                        <div className="text-xs font-bold text-[#45634F] tabular-nums mt-0.5 whitespace-nowrap">
                            วันทำงานที่ {status.graceDayNumber} / {status.totalGraceDays}
                        </div>
                    </div>
                </div>
            </div>

            {/* Subtle Earth-Tone Progress Track & Exemption Coverage */}
            <div className="mt-3.5 pt-3 border-t border-[#E5DEC9]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#5B7B65] font-semibold">
                    {PROTECTION_ITEMS.map((item) => (
                        <span key={item} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#5B7B65] shrink-0" />
                            <span>{item}</span>
                        </span>
                    ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="w-20 h-1.5 rounded-full bg-[#E8E1D3] overflow-hidden">
                        <div
                            className="h-full rounded-full bg-[#D48C70]"
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>
                    <span className="text-[11px] font-semibold text-[#8C7F70] tabular-nums whitespace-nowrap">
                        {status.remainingGraceDays > 0
                            ? `เหลืออีก ${status.remainingGraceDays} วันทำงาน`
                            : 'วันผ่อนผันวันสุดท้าย'}
                    </span>
                </div>
            </div>
        </motion.div>
    );
};

export default OnboardingGraceBanner;
