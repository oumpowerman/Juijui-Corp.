import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CheckCheck, Layers, Tv, Activity } from 'lucide-react';
import { Channel } from '../../../types';
import { useChannelGroups } from '../../../hooks/useChannelGroups';
import { getHexFromColorClass } from '../../../utils/color';
import { FilterOptionItem } from './StockFilterTypes';

interface StockWorkflowTabProps {
    channels: Channel[];
    statusItems: FilterOptionItem[];
    selectedChannels: string[];
    selectedStatuses: string[];
    onToggleChannel: (channelId: string) => void;
    onToggleChannelGroup: (channelIds: string[]) => void;
    onToggleStatus: (statusKey: string) => void;
    onToggleAllStatuses: (allKeys: string[]) => void;
}

interface ChannelBucket {
    key: string;
    name: string;
    colorHex: string;
    isUngrouped: boolean;
    items: Channel[];
}

const ChannelCard: React.FC<{
    channel: Channel;
    isSelected: boolean;
    onToggle: (id: string) => void;
}> = ({ channel, isSelected, onToggle }) => {
    const [imgFailed, setImgFailed] = useState(false);
    const channelHex = getHexFromColorClass(channel.color);
    const showImage = Boolean(channel.logoUrl && !imgFailed);

    return (
        <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => onToggle(channel.id)}
            className={`w-full min-h-[54px] p-2.5 rounded-xl border text-left flex items-center gap-3 cursor-pointer select-none ${
                isSelected
                    ? 'bg-indigo-50/80 border-indigo-500 ring-1 ring-indigo-500/20 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
            }`}
        >
            {/* Channel Avatar / Initial */}
            <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-slate-200/80 bg-slate-50 flex items-center justify-center">
                {showImage ? (
                    <img
                        src={channel.logoUrl}
                        alt={channel.name}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <div
                        className="w-full h-full flex items-center justify-center text-xs font-bold text-white"
                        style={{ backgroundColor: channelHex }}
                    >
                        {channel.name.charAt(0).toUpperCase()}
                    </div>
                )}
            </div>

            {/* Channel Name & Subtle Color Marker */}
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                    <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: channelHex }}
                        aria-hidden="true"
                    />
                    <span className={`text-xs font-semibold truncate ${isSelected ? 'text-indigo-950' : 'text-slate-800'}`}>
                        {channel.name}
                    </span>
                </div>
                {channel.description && (
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {channel.description}
                    </p>
                )}
            </div>

            {/* Selection Indicator */}
            <div
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                    isSelected
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-transparent'
                }`}
            >
                <Check className="w-3 h-3 stroke-[3]" />
            </div>
        </motion.button>
    );
};

const StockWorkflowTab: React.FC<StockWorkflowTabProps> = ({
    channels,
    statusItems,
    selectedChannels,
    selectedStatuses,
    onToggleChannel,
    onToggleChannelGroup,
    onToggleStatus,
    onToggleAllStatuses
}) => {
    const { groups: systemGroups, enrichChannelsWithGroups } = useChannelGroups();

    const channelBuckets = useMemo<ChannelBucket[]>(() => {
        const enriched = enrichChannelsWithGroups(channels);
        const byGroupKey = new Map<string, { name: string; colorHex: string; sortOrder: number; items: Channel[] }>();
        const ungroupedItems: Channel[] = [];

        enriched.forEach((channel) => {
            const matchedGroup =
                (channel.group_id ? systemGroups.find((g) => g.id === channel.group_id) : undefined) ||
                (channel.group_name ? systemGroups.find((g) => g.name === channel.group_name?.trim()) : undefined);

            const resolvedName = matchedGroup?.name || channel.group_name?.trim() || '';
            if (!resolvedName) {
                ungroupedItems.push(channel);
                return;
            }

            const bucketKey = matchedGroup ? `id:${matchedGroup.id}` : `name:${resolvedName}`;
            if (!byGroupKey.has(bucketKey)) {
                byGroupKey.set(bucketKey, {
                    name: resolvedName,
                    colorHex: matchedGroup?.color ? getHexFromColorClass(matchedGroup.color) : '#6366f1',
                    sortOrder: matchedGroup?.sort_order ?? 9999,
                    items: []
                });
            }
            byGroupKey.get(bucketKey)!.items.push(channel);
        });

        const sortedNamedBuckets: ChannelBucket[] = Array.from(byGroupKey.entries())
            .sort(([, a], [, b]) => {
                if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
                return a.name.localeCompare(b.name, 'th');
            })
            .map(([key, bucket]) => ({
                key,
                name: bucket.name,
                colorHex: bucket.colorHex,
                isUngrouped: false,
                items: bucket.items
            }));

        if (ungroupedItems.length > 0) {
            sortedNamedBuckets.push({
                key: 'UNGROUPED',
                name: 'ช่องทั่วไป / สังกัดอิสระ',
                colorHex: '#64748b',
                isUngrouped: true,
                items: ungroupedItems
            });
        }

        return sortedNamedBuckets;
    }, [channels, systemGroups, enrichChannelsWithGroups]);

    const allStatusKeys = useMemo(() => statusItems.map((s) => s.id), [statusItems]);
    const isAllStatusesSelected =
        allStatusKeys.length > 0 && allStatusKeys.every((key) => selectedStatuses.includes(key));

    return (
        <div className="space-y-5">
            {/* 1. System-Grouped Channels */}
            <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>ช่องทางตามกลุ่มในระบบ</span>
                    </h4>
                    {selectedChannels.length > 0 && (
                        <span className="text-[11px] font-semibold text-indigo-600 tabular-nums">
                            เลือก {selectedChannels.length}/{channels.length} ช่อง
                        </span>
                    )}
                </div>

                {channelBuckets.length === 0 ? (
                    <div className="py-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                        ยังไม่มีข้อมูลช่องทางในระบบ
                    </div>
                ) : (
                    <div className="space-y-4">
                        {channelBuckets.map((bucket) => {
                            const bucketIds = bucket.items.map((c) => c.id);
                            const selectedCount = bucketIds.filter((id) => selectedChannels.includes(id)).length;
                            const isGroupAllSelected = bucketIds.length > 0 && selectedCount === bucketIds.length;

                            return (
                                <div key={bucket.key} className="space-y-2">
                                    {/* Group Section Bar */}
                                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span
                                                className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                                                style={{
                                                    backgroundColor: `${bucket.colorHex}18`,
                                                    color: bucket.colorHex
                                                }}
                                            >
                                                {bucket.isUngrouped ? (
                                                    <Tv className="w-3 h-3" />
                                                ) : (
                                                    <Layers className="w-3 h-3" />
                                                )}
                                            </span>
                                            <span className="text-xs font-bold text-slate-800 truncate">
                                                {bucket.name}
                                            </span>
                                            <span className="text-[11px] font-medium text-slate-400 tabular-nums shrink-0">
                                                {selectedCount > 0 ? `${selectedCount}/${bucket.items.length}` : `${bucket.items.length}`}
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => onToggleChannelGroup(bucketIds)}
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border shrink-0 cursor-pointer transition-colors ${
                                                isGroupAllSelected
                                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                            }`}
                                        >
                                            <CheckCheck className="w-3 h-3" />
                                            <span>{isGroupAllSelected ? 'ยกเลิกทั้งกลุ่ม' : 'เลือกทั้งกลุ่ม'}</span>
                                        </button>
                                    </div>

                                    {/* 2-Column Channel Cards */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {bucket.items.map((channel) => (
                                            <ChannelCard
                                                key={channel.id}
                                                channel={channel}
                                                isSelected={selectedChannels.includes(channel.id)}
                                                onToggle={onToggleChannel}
                                            />
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* 2. Statuses */}
            <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>สถานะการทำงาน (Statuses)</span>
                        {selectedStatuses.length > 0 && (
                            <span className="text-[11px] font-semibold text-indigo-600 tabular-nums">
                                ({selectedStatuses.length})
                            </span>
                        )}
                    </h4>
                    {statusItems.length > 1 && (
                        <button
                            type="button"
                            onClick={() => onToggleAllStatuses(allStatusKeys)}
                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                        >
                            {isAllStatusesSelected ? 'ล้างสถานะ' : 'เลือกทั้งหมด'}
                        </button>
                    )}
                </div>

                {statusItems.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">ยังไม่มีสถานะงานที่เปิดใช้งาน</p>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {statusItems.map((opt) => {
                            const isSelected = selectedStatuses.includes(opt.id);
                            return (
                                <motion.button
                                    key={opt.id}
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    onClick={() => onToggleStatus(opt.id)}
                                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer select-none whitespace-nowrap ${
                                        isSelected
                                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                    }`}
                                >
                                    {isSelected ? (
                                        <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                                    ) : (
                                        <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{ backgroundColor: opt.colorHex || '#64748b' }}
                                            aria-hidden="true"
                                        />
                                    )}
                                    <span className="truncate max-w-[180px]">{opt.label}</span>
                                </motion.button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default StockWorkflowTab;
