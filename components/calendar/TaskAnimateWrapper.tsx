import React, { memo, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { clearCalendarDrag } from '../../utils/calendarDragStore';

interface TaskAnimateWrapperProps {
    index: number;
    isMobileDot: boolean;
    isExpanded: boolean;
    onDragStart: (e: React.DragEvent) => void;
    onDragEnd?: (e: React.DragEvent) => void;
    onClick: (e: React.MouseEvent) => void;
    onContextMenu?: (e: React.MouseEvent) => void;
    onMouseEnter: (e: React.MouseEvent) => void;
    onMouseMove?: (e: React.MouseEvent) => void;
    onMouseLeave: () => void;
    rootStyle: React.CSSProperties;
    rootClassName: string;
    children: React.ReactNode;
}

const TaskAnimateWrapper = React.forwardRef<HTMLDivElement, TaskAnimateWrapperProps>(({
    index,
    isMobileDot,
    isExpanded,
    onDragStart,
    onDragEnd,
    onClick,
    onContextMenu,
    onMouseEnter,
    onMouseMove,
    onMouseLeave,
    rootStyle,
    rootClassName,
    children,
}, ref) => {
    const [isSelfDragging, setIsSelfDragging] = useState(false);

    const animVariants = useMemo(() => {
        if (isMobileDot) {
            return {
                initial: { opacity: 0, scale: 0.8 },
                animate: { opacity: 1, scale: 1 },
                exit: {
                    opacity: 0,
                    scale: 0.8,
                    transition: {
                        type: "spring" as const,
                        stiffness: 500,
                        damping: 35,
                        mass: 0.8,
                        delay: 0,
                    }
                }
            };
        }
        return {
            initial: { opacity: 0, scale: 0.85, height: 0, overflow: 'hidden' },
            animate: {
                opacity: 1,
                scale: 1,
                height: isExpanded ? "auto" : 24,
                transitionEnd: {
                    overflow: 'visible'
                }
            },
            exit: {
                opacity: 0,
                scale: 0.85,
                height: 0,
                overflow: 'hidden',
                transition: {
                    type: "spring" as const,
                    stiffness: 500,
                    damping: 35,
                    mass: 0.8,
                    delay: 0,
                }
            }
        };
    }, [isMobileDot, isExpanded]);

    // Outer container matches responsive visibility so hidden pills don't reserve layout space
    const motionWrapperClass = isMobileDot
        ? 'md:hidden inline-flex shrink-0'
        : isExpanded
            ? 'block w-full'
            : 'hidden md:block w-full';

    return (
        <motion.div
            ref={ref}
            layout={isSelfDragging ? false : "position"}
            initial={animVariants.initial}
            animate={animVariants.animate}
            exit={animVariants.exit}
            whileHover={isMobileDot || isSelfDragging ? undefined : {
                scale: isExpanded ? 1.03 : 1.04,
                y: -1,
                zIndex: 50,
            }}
            transition={{
                default: {
                    type: "spring",
                    stiffness: 400,
                    damping: 35,
                    mass: 0.8,
                    delay: index * 0.02,
                },
                layout: {
                    type: "spring",
                    stiffness: 400,
                    damping: 35,
                    mass: 0.8,
                    delay: 0,
                },
                opacity: {
                    type: "spring",
                    stiffness: 400,
                    damping: 35,
                    mass: 0.8,
                    delay: index * 0.02,
                },
                scale: {
                    type: "spring",
                    stiffness: 400,
                    damping: 35,
                    mass: 0.8,
                    delay: index * 0.02,
                },
                height: {
                    type: "spring",
                    stiffness: 400,
                    damping: 35,
                    mass: 0.8,
                }
            }}
            className={motionWrapperClass}
        >
            <div
                draggable
                onDragStart={(e) => {
                    setIsSelfDragging(true);
                    onDragStart(e);
                }}
                onDragEnd={(e) => {
                    setIsSelfDragging(false);
                    clearCalendarDrag();
                    onDragEnd?.(e);
                }}
                onClick={onClick}
                onContextMenu={onContextMenu}
                onMouseEnter={onMouseEnter}
                onMouseMove={onMouseMove}
                onMouseLeave={onMouseLeave}
                style={rootStyle}
                className={`${rootClassName} ${isSelfDragging ? 'opacity-50' : ''}`}
            >
                {children}
            </div>
        </motion.div>
    );
});

export default memo(TaskAnimateWrapper);
