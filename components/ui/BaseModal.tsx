import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { X } from 'lucide-react';

export type BaseModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';

export interface BaseModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    subtitle?: string;
    headerIcon?: React.ReactNode;
    headerActions?: React.ReactNode;
    subHeader?: React.ReactNode;
    footer?: React.ReactNode;
    children: React.ReactNode;
    size?: BaseModalSize;
    tone?: 'pastel' | 'neutral';
    fixedHeight?: boolean;
    zIndexClass?: string;
    bodyClassName?: string;
    closeOnEscape?: boolean;
    closeOnBackdropClick?: boolean;
    hideHeader?: boolean;
}

const SIZE_CLASSES: Record<BaseModalSize, string> = {
    sm: 'sm:max-w-sm',
    md: 'sm:max-w-md',
    lg: 'sm:max-w-lg',
    xl: 'sm:max-w-xl',
    '2xl': 'sm:max-w-2xl',
    '4xl': 'sm:max-w-4xl',
};

const modalRootVariants: Variants = {
    hidden: {},
    visible: {},
    exit: {
        transition: { duration: 0.22 },
    },
};

const backdropVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { duration: 0.2, ease: 'easeOut' },
    },
    exit: {
        opacity: 0,
        transition: { duration: 0.18, ease: 'easeIn' },
    },
};

const mobileSheetVariants: Variants = {
    hidden: { y: '100%' },
    visible: {
        y: 0,
        transition: {
            type: 'spring',
            stiffness: 360,
            damping: 34,
            mass: 0.85,
        },
    },
    exit: {
        y: '100%',
        transition: {
            duration: 0.22,
            ease: [0.4, 0, 1, 1] as const,
        },
    },
};

const desktopDialogVariants: Variants = {
    hidden: { opacity: 0, scale: 0.96, y: 8 },
    visible: {
        opacity: 1,
        scale: 1,
        y: 0,
        transition: {
            duration: 0.2,
            ease: [0.16, 1, 0.3, 1] as const,
        },
    },
    exit: {
        opacity: 0,
        scale: 0.96,
        y: 8,
        transition: {
            duration: 0.18,
            ease: [0.4, 0, 1, 1] as const,
        },
    },
};

export const BaseModal: React.FC<BaseModalProps> = ({
    isOpen,
    onClose,
    title,
    subtitle,
    headerIcon,
    headerActions,
    subHeader,
    footer,
    children,
    size = 'lg',
    tone = 'pastel',
    fixedHeight = false,
    zIndexClass = 'z-50',
    bodyClassName = 'px-4 sm:px-5 py-4',
    closeOnEscape = true,
    closeOnBackdropClick = true,
    hideHeader = false,
}) => {
    const [isMobile, setIsMobile] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return window.matchMedia('(max-width: 639px)').matches;
    });

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mql = window.matchMedia('(max-width: 639px)');
        const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
        setIsMobile(mql.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (closeOnEscape && event.key === 'Escape') {
                onClose();
            }
        };

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose, closeOnEscape]);

    if (typeof document === 'undefined') return null;

    const isPastel = tone === 'pastel';

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    key="ui-base-modal-root"
                    variants={modalRootVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    role="dialog"
                    aria-modal="true"
                    aria-label={title || 'หน้าต่างโต้ตอบ'}
                    className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center p-0 sm:p-4`}
                >
                    <motion.div
                        key="ui-base-modal-backdrop"
                        variants={backdropVariants}
                        onClick={closeOnBackdropClick ? onClose : undefined}
                        className={`fixed inset-0 cursor-pointer backdrop-blur-[2px] ${
                            isPastel ? 'bg-rose-950/20' : 'bg-slate-900/45'
                        }`}
                    />

                    <motion.div
                        key={isMobile ? 'ui-base-modal-sheet' : 'ui-base-modal-dialog'}
                        variants={isMobile ? mobileSheetVariants : desktopDialogVariants}
                        onClick={(event) => event.stopPropagation()}
                        className={`relative z-10 w-full ${SIZE_CLASSES[size]} ${
                            fixedHeight
                                ? 'h-[90dvh] sm:h-[86dvh]'
                                : 'max-h-[90dvh] sm:max-h-[85dvh]'
                        } flex flex-col bg-white rounded-t-2xl sm:rounded-2xl border shadow-2xl overflow-hidden ${
                            isPastel
                                ? 'border-pink-200/80'
                                : 'border-slate-200/90'
                        }`}
                    >
                        {/* Subtle Mobile Drag Indicator */}
                        <div
                            className={`sm:hidden shrink-0 flex justify-center pt-2 pb-0.5 ${
                                isPastel ? 'bg-rose-50/70' : ''
                            }`}
                        >
                            <div
                                className={`w-10 h-1 rounded-full ${
                                    isPastel ? 'bg-pink-200' : 'bg-slate-300'
                                }`}
                            />
                        </div>

                        {/* Compact Pinned Header */}
                        {!hideHeader && (
                            <div
                                className={`shrink-0 px-4 sm:px-5 py-3 border-b flex items-center justify-between gap-3 ${
                                    isPastel
                                        ? 'bg-gradient-to-r from-rose-50/95 via-sky-50/75 to-violet-50/95 border-pink-100/90'
                                        : 'border-slate-200/80'
                                }`}
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    {headerIcon && <div className="shrink-0">{headerIcon}</div>}
                                    <div className="min-w-0">
                                        {title && (
                                            <h3 className="text-sm sm:text-base font-bold text-slate-800 truncate">
                                                {title}
                                            </h3>
                                        )}
                                        {subtitle && (
                                            <p className="text-xs text-slate-500 truncate">
                                                {subtitle}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    {headerActions}
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        aria-label="ปิดหน้าต่าง"
                                        title="ปิด (Esc)"
                                        className={`min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] -mr-1 rounded-xl flex items-center justify-center transition-colors ${
                                            isPastel
                                                ? 'text-slate-500 hover:text-rose-700 hover:bg-white/80'
                                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                                        }`}
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Optional Pinned Sub-Header (e.g. Sticky Tab Bar) */}
                        {subHeader && (
                            <div
                                className={`shrink-0 px-4 sm:px-5 py-2.5 border-b ${
                                    isPastel
                                        ? 'bg-rose-50/35 border-pink-100/85'
                                        : 'bg-slate-50/70 border-slate-200/80'
                                }`}
                            >
                                {subHeader}
                            </div>
                        )}

                        {/* Scrollable Body */}
                        <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ultra-slim-scroll bg-white ${bodyClassName}`}>
                            {children}
                        </div>

                        {/* Compact Pinned Footer */}
                        {footer && (
                            <div
                                className={`shrink-0 px-4 sm:px-5 py-3 border-t pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
                                    isPastel
                                        ? 'bg-gradient-to-r from-rose-50/45 via-white to-violet-50/45 border-pink-100/80'
                                        : 'bg-slate-50/90 border-slate-200/80'
                                }`}
                            >
                                {footer}
                            </div>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default BaseModal;
