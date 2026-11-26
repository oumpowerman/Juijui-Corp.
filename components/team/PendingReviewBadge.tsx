import React from 'react';
import { ClipboardCheck } from 'lucide-react';
import { motion } from 'framer-motion';

interface PendingReviewBadgeProps {
    taskId: string;
    isAdmin?: boolean;
    onOpenReview?: (taskId: string) => void;
    label?: string;
    compact?: boolean;
    className?: string;
}

export const PendingReviewBadge: React.FC<PendingReviewBadgeProps> = ({
    taskId,
    isAdmin = false,
    onOpenReview,
    label = 'รอตรวจ',
    compact = true,
    className = '',
}) => {
    const isInteractive = Boolean(isAdmin && onOpenReview);

    const animatedIcon = (iconClassName: string) => (
        <motion.span
            className="inline-flex items-center justify-center shrink-0"
            animate={{
                rotate: [0, -7, 7, -3, 0],
                scale: [1, 1.08, 1],
            }}
            transition={{
                duration: 2.4,
                repeat: Infinity,
                repeatDelay: 1.6,
                ease: 'easeInOut',
            }}
        >
            <ClipboardCheck className={iconClassName} />
        </motion.span>
    );

    const pulseAura = (radiusClass: string) => (
        <motion.span
            aria-hidden="true"
            className={`absolute inset-0 ${radiusClass} bg-orange-400/45 pointer-events-none`}
            animate={{
                scale: [1, 1.32, 1],
                opacity: [0.5, 0, 0.5],
            }}
            transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: 'easeInOut',
            }}
        />
    );

    // Compact mode (Desktop timeline & Pool pills): Pure Orange Pastel Glow icon badge with subtle animation
    if (compact) {
        const compactClasses = `relative inline-flex items-center justify-center w-5 h-5 rounded-lg bg-gradient-to-br from-amber-50 via-orange-100 to-orange-200/90 border border-orange-300/90 text-orange-700 shadow-[0_2px_8px_rgba(249,115,22,0.28)] ring-1 ring-white/80 shrink-0 ${className}`;

        if (isInteractive) {
            return (
                <motion.button
                    type="button"
                    whileHover={{ scale: 1.14, y: -0.5 }}
                    whileTap={{ scale: 0.9 }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] as const }}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenReview?.(taskId);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            onOpenReview?.(taskId);
                        }
                    }}
                    aria-label="ส่งตรวจแล้ว · คลิกเพื่อเปิดหน้าต่างตรวจงานด่วน (Quick Review)"
                    title="ส่งตรวจแล้ว · คลิกเพื่อตรวจงานด่วน (Quick Review)"
                    className={`${compactClasses} hover:from-orange-100 hover:via-orange-200 hover:to-amber-200 hover:border-orange-400 hover:text-orange-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-400`}
                >
                    {pulseAura('rounded-lg')}
                    <span className="relative z-10 inline-flex items-center justify-center">
                        {animatedIcon('w-3 h-3 shrink-0')}
                    </span>
                </motion.button>
            );
        }

        return (
            <span
                aria-label="สถานะ: ส่งตรวจแล้ว (กำลังรอตรวจ)"
                title="สถานะ: ส่งตรวจแล้ว (กำลังรอตรวจ)"
                className={compactClasses}
            >
                {pulseAura('rounded-lg')}
                <span className="relative z-10 inline-flex items-center justify-center">
                    {animatedIcon('w-3 h-3 shrink-0')}
                </span>
            </span>
        );
    }

    // Expanded card mode (Mobile & Overdue cards): Orange Pastel Glow chip with animated icon + label
    const cardClasses = `relative inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] leading-none whitespace-nowrap shrink-0 bg-gradient-to-r from-amber-50 via-orange-100/90 to-orange-100 border border-orange-300/90 text-orange-800 shadow-[0_2px_8px_rgba(249,115,22,0.18)] ${className}`;

    if (isInteractive) {
        return (
            <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] as const }}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenReview?.(taskId);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenReview?.(taskId);
                    }
                }}
                aria-label="ส่งตรวจแล้ว · คลิกเพื่อเปิดหน้าต่างตรวจงานด่วน (Quick Review)"
                title="คลิกเพื่อตรวจงานด่วน (Quick Review)"
                className={`${cardClasses} font-bold hover:from-orange-100 hover:via-orange-200 hover:to-amber-200 hover:border-orange-400 cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-400`}
            >
                {animatedIcon('w-3 h-3 shrink-0 text-orange-600')}
                <span>{label}</span>
            </motion.button>
        );
    }

    return (
        <span
            title="สถานะ: ส่งตรวจแล้ว (กำลังรอตรวจ)"
            className={`${cardClasses} font-semibold`}
        >
            {animatedIcon('w-3 h-3 shrink-0 text-orange-600')}
            <span>{label}</span>
        </span>
    );
};

export default PendingReviewBadge;
