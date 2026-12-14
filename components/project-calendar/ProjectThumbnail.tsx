import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, FolderKanban, Loader2 } from 'lucide-react';
import { getProjectColorPreset } from '../../constants/projectConstants';
import { PROJECT_CAL_EASE, TACTILE_ICON_TAP } from './motion/projectCalendarMotion';

interface ProjectThumbnailProps {
    name?: string | null;
    code?: string | null;
    color?: string | null;
    thumbnailUrl?: string | null;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    editable?: boolean;
    isUploading?: boolean;
    onClick?: () => void;
    className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
    xs: 'w-5 h-5 rounded-md text-[9px]',
    sm: 'w-8 h-8 rounded-lg text-[11px]',
    md: 'w-9 h-9 rounded-lg text-xs',
    lg: 'w-14 h-14 rounded-2xl text-base',
};

export const ProjectThumbnail: React.FC<ProjectThumbnailProps> = ({
    name,
    code,
    color,
    thumbnailUrl,
    size = 'sm',
    editable = false,
    isUploading = false,
    onClick,
    className = '',
}) => {
    const [imgError, setImgError] = useState(false);

    useEffect(() => {
        setImgError(false);
    }, [thumbnailUrl]);

    const preset = getProjectColorPreset(color);
    const showImage = Boolean(thumbnailUrl && !imgError);
    const monogramSource = (code || name || '').trim();
    const monogram = monogramSource ? monogramSource.slice(0, 2).toUpperCase() : '';
    const sizeClass = SIZE_CLASSES[size];

    const content = (
        <>
            <AnimatePresence mode="wait" initial={false}>
                {showImage ? (
                    <motion.img
                        key={thumbnailUrl as string}
                        src={thumbnailUrl as string}
                        alt={name || 'รูปโปรเจกต์'}
                        referrerPolicy="no-referrer"
                        onError={() => setImgError(true)}
                        initial={{ opacity: 0, scale: 1.05 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18, ease: PROJECT_CAL_EASE }}
                        className="w-full h-full object-cover"
                    />
                ) : monogram ? (
                    <motion.span
                        key="monogram"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14, ease: PROJECT_CAL_EASE }}
                        className="font-bold tracking-tight select-none tabular-nums"
                    >
                        {monogram}
                    </motion.span>
                ) : (
                    <motion.span
                        key="fallback-icon"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14, ease: PROJECT_CAL_EASE }}
                        className="flex items-center justify-center w-full h-full"
                    >
                        <FolderKanban className="w-1/2 h-1/2 opacity-75" />
                    </motion.span>
                )}
            </AnimatePresence>

            {editable && !isUploading && (
                <span
                    className="absolute inset-0 bg-slate-900/45 text-white flex items-center justify-center opacity-0 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100 transition-opacity"
                    aria-hidden="true"
                >
                    <Camera className="w-3.5 h-3.5" />
                </span>
            )}

            <AnimatePresence>
                {isUploading && (
                    <motion.span
                        key="uploading-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14, ease: PROJECT_CAL_EASE }}
                        className="absolute inset-0 bg-white/85 text-rose-600 flex items-center justify-center"
                        aria-label="กำลังอัปโหลดรูปภาพ"
                    >
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    </motion.span>
                )}
            </AnimatePresence>
        </>
    );

    const baseClasses = `relative shrink-0 overflow-hidden border flex items-center justify-center ${sizeClass} ${
        showImage
            ? 'bg-white border-pink-200/80'
            : `${preset.softBg} ${preset.softText} ${preset.barBorder}`
    } ${className}`;

    if (editable && onClick) {
        return (
            <motion.button
                type="button"
                whileTap={TACTILE_ICON_TAP}
                onClick={(e) => {
                    e.stopPropagation();
                    onClick();
                }}
                disabled={isUploading}
                title={showImage ? 'คลิกเพื่อเปลี่ยนรูปโปรเจกต์' : 'คลิกเพื่อเพิ่มรูปโปรเจกต์'}
                aria-label={
                    showImage
                        ? `เปลี่ยนรูปโปรเจกต์ ${name || ''}`
                        : `เพิ่มรูปโปรเจกต์ ${name || ''}`
                }
                className={`group/thumb cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${baseClasses}`}
            >
                {content}
            </motion.button>
        );
    }

    return <div className={baseClasses}>{content}</div>;
};

export default ProjectThumbnail;
