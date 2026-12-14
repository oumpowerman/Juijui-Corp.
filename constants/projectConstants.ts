import {
    ProjectCategoryOption,
    ProjectColorPreset,
    ProjectExpenseType,
    ProjectHealthStatus,
    ProjectMemberRole,
    ProjectPhaseStatus,
    ProjectPortfolioSortMode,
    ProjectStatus,
    ProjectStatusMeta,
} from '../types/project';
import { BuiltInProjectWorkstream, Priority, ProjectWorkstream } from '../types/task';

export {
    BUILT_IN_PROJECT_TEMPLATES,
    PROJECT_CHECKLIST_PRESETS,
    PROJECT_SPEC_STARTER_PACKS,
} from './projectBlueprints';
export type {
    ProjectChecklistPreset,
    ProjectSpecStarterPack,
    ProjectSpecTemplateField,
} from './projectBlueprints';

export const PROJECT_COLOR_PRESETS: readonly ProjectColorPreset[] = [
    {
        hex: '#F472B6',
        label: 'Rose Pink',
        barBg: 'bg-pink-100/90',
        barHoverBg: 'hover:bg-pink-200/75',
        barBorder: 'border-pink-200',
        barText: 'text-pink-950',
        swatchBg: 'bg-pink-400',
        softBg: 'bg-pink-50',
        softText: 'text-pink-700',
    },
    {
        hex: '#FB923C',
        label: 'Peach Coral',
        barBg: 'bg-orange-100/90',
        barHoverBg: 'hover:bg-orange-200/75',
        barBorder: 'border-orange-200',
        barText: 'text-orange-950',
        swatchBg: 'bg-orange-400',
        softBg: 'bg-orange-50',
        softText: 'text-orange-700',
    },
    {
        hex: '#38BDF8',
        label: 'Sky Blue',
        barBg: 'bg-sky-100/90',
        barHoverBg: 'hover:bg-sky-200/75',
        barBorder: 'border-sky-200',
        barText: 'text-sky-950',
        swatchBg: 'bg-sky-400',
        softBg: 'bg-sky-50',
        softText: 'text-sky-700',
    },
    {
        hex: '#A78BFA',
        label: 'Lavender',
        barBg: 'bg-violet-100/90',
        barHoverBg: 'hover:bg-violet-200/75',
        barBorder: 'border-violet-200',
        barText: 'text-violet-950',
        swatchBg: 'bg-violet-400',
        softBg: 'bg-violet-50',
        softText: 'text-violet-700',
    },
    {
        hex: '#818CF8',
        label: 'Periwinkle',
        barBg: 'bg-indigo-100/90',
        barHoverBg: 'hover:bg-indigo-200/75',
        barBorder: 'border-indigo-200',
        barText: 'text-indigo-950',
        swatchBg: 'bg-indigo-400',
        softBg: 'bg-indigo-50',
        softText: 'text-indigo-700',
    },
    {
        hex: '#2DD4BF',
        label: 'Mint Breeze',
        barBg: 'bg-teal-100/85',
        barHoverBg: 'hover:bg-teal-200/70',
        barBorder: 'border-teal-200',
        barText: 'text-teal-950',
        swatchBg: 'bg-teal-400',
        softBg: 'bg-teal-50',
        softText: 'text-teal-700',
    },
    {
        hex: '#34D399',
        label: 'Spring Pistachio',
        barBg: 'bg-emerald-100/85',
        barHoverBg: 'hover:bg-emerald-200/70',
        barBorder: 'border-emerald-200',
        barText: 'text-emerald-950',
        swatchBg: 'bg-emerald-400',
        softBg: 'bg-emerald-50',
        softText: 'text-emerald-700',
    },
    {
        hex: '#FBBF24',
        label: 'Butter Lemon',
        barBg: 'bg-amber-100/85',
        barHoverBg: 'hover:bg-amber-200/70',
        barBorder: 'border-amber-200',
        barText: 'text-amber-950',
        swatchBg: 'bg-amber-300',
        softBg: 'bg-amber-50',
        softText: 'text-amber-800',
    },
] as const;

export const DEFAULT_PROJECT_COLOR = PROJECT_COLOR_PRESETS[3].hex;

const LEGACY_HEX_TO_PASTEL: Record<string, string> = {
    '#E11D48': '#F472B6',
    '#EA580C': '#FB923C',
    '#0284C7': '#38BDF8',
    '#7C3AED': '#A78BFA',
    '#4F46E5': '#818CF8',
    '#0D9488': '#2DD4BF',
    '#059669': '#34D399',
    '#D97706': '#FBBF24',
};

export const getProjectColorPreset = (hex?: string | null): ProjectColorPreset => {
    if (!hex) return PROJECT_COLOR_PRESETS[3];
    const normalized = hex.trim().toUpperCase();
    const mappedHex = LEGACY_HEX_TO_PASTEL[normalized] || normalized;
    return (
        PROJECT_COLOR_PRESETS.find((preset) => preset.hex.toUpperCase() === mappedHex) ||
        PROJECT_COLOR_PRESETS[3]
    );
};

export const DEFAULT_PROJECT_CATEGORIES: readonly ProjectCategoryOption[] = [
    { key: 'MERCHANDISE', label: 'สินค้าแบรนด์ & Merchandise' },
    { key: 'PACKAGING', label: 'แพ็กเกจจิ้ง & งานพิมพ์' },
    { key: 'SKINCARE_FOOD', label: 'สกินแคร์ / อาหาร & ขอ อย.' },
    { key: 'ECOMMERCE_IMPORT', label: 'คลังสินค้า / นำเข้า & E-Commerce' },
    { key: 'EVENT', label: 'อีเวนต์ & ป๊อปอัปออฟไลน์' },
    { key: 'WEB_GAME', label: 'Web / App / Game Launch' },
    { key: 'PRODUCT', label: 'Product Launch ทั่วไป' },
    { key: 'CAMPAIGN', label: 'Campaign & การตลาด' },
    { key: 'INTERNAL', label: 'Internal Ops' },
    { key: 'OTHER', label: 'อื่นๆ' },
] as const;

export interface WorkstreamColorToken {
    key: string;
    label: string;
    dotClass: string;
    textClass: string;
    bgClass: string;
}

export const WORKSTREAM_COLOR_PALETTE: readonly WorkstreamColorToken[] = [
    { key: 'pink', label: 'Rose Pink', dotClass: 'bg-pink-400', textClass: 'text-pink-700', bgClass: 'bg-pink-50 border-pink-200' },
    { key: 'sky', label: 'Sky Blue', dotClass: 'bg-sky-400', textClass: 'text-sky-700', bgClass: 'bg-sky-50 border-sky-200' },
    { key: 'amber', label: 'Warm Amber', dotClass: 'bg-amber-400', textClass: 'text-amber-700', bgClass: 'bg-amber-50 border-amber-200' },
    { key: 'violet', label: 'Soft Violet', dotClass: 'bg-violet-400', textClass: 'text-violet-700', bgClass: 'bg-violet-50 border-violet-200' },
    { key: 'emerald', label: 'Mint Emerald', dotClass: 'bg-emerald-400', textClass: 'text-emerald-700', bgClass: 'bg-emerald-50 border-emerald-200' },
    { key: 'teal', label: 'Lagoon Teal', dotClass: 'bg-teal-400', textClass: 'text-teal-700', bgClass: 'bg-teal-50 border-teal-200' },
    { key: 'orange', label: 'Peach Coral', dotClass: 'bg-orange-400', textClass: 'text-orange-700', bgClass: 'bg-orange-50 border-orange-200' },
    { key: 'rose', label: 'Blush Rose', dotClass: 'bg-rose-400', textClass: 'text-rose-700', bgClass: 'bg-rose-50 border-rose-200' },
    { key: 'indigo', label: 'Periwinkle', dotClass: 'bg-indigo-400', textClass: 'text-indigo-700', bgClass: 'bg-indigo-50 border-indigo-200' },
    { key: 'cyan', label: 'Ice Cyan', dotClass: 'bg-cyan-400', textClass: 'text-cyan-700', bgClass: 'bg-cyan-50 border-cyan-200' },
    { key: 'slate', label: 'Neutral Slate', dotClass: 'bg-slate-400', textClass: 'text-slate-600', bgClass: 'bg-slate-50 border-slate-200' },
] as const;

export const getWorkstreamColorToken = (colorKey?: string | null): WorkstreamColorToken => {
    const clean = (colorKey || '').trim().toLowerCase();
    return (
        WORKSTREAM_COLOR_PALETTE.find(
            (token) => token.key === clean || token.dotClass === clean || clean.includes(token.key)
        ) || WORKSTREAM_COLOR_PALETTE[WORKSTREAM_COLOR_PALETTE.length - 1]
    );
};

export interface ProjectWorkstreamMeta {
    key: ProjectWorkstream;
    label: string;
    shortLabel: string;
    colorKey?: string;
    dotClass: string;
    textClass: string;
    isBuiltIn?: boolean;
    isCustom?: boolean;
    masterOptionId?: string;
    isActive?: boolean;
}

export const PROJECT_WORKSTREAM_META: Record<BuiltInProjectWorkstream, ProjectWorkstreamMeta> = {
    BRAND_DESIGN: {
        key: 'BRAND_DESIGN',
        label: 'ออกแบบ & โลโก้ (Brand/UI)',
        shortLabel: 'Design',
        colorKey: 'pink',
        dotClass: 'bg-pink-400',
        textClass: 'text-pink-700',
        isBuiltIn: true,
    },
    RD_FORMULA: {
        key: 'RD_FORMULA',
        label: 'R&D / สูตร & ต้นแบบสินค้า',
        shortLabel: 'R&D',
        colorKey: 'orange',
        dotClass: 'bg-orange-400',
        textClass: 'text-orange-700',
        isBuiltIn: true,
    },
    SOURCING_VENDOR: {
        key: 'SOURCING_VENDOR',
        label: 'จัดหาโรงงาน & ตรวจตัวอย่าง',
        shortLabel: 'Sourcing',
        colorKey: 'teal',
        dotClass: 'bg-teal-400',
        textClass: 'text-teal-700',
        isBuiltIn: true,
    },
    PACKAGING_PRINT: {
        key: 'PACKAGING_PRINT',
        label: 'แพ็กเกจจิ้ง & งานพิมพ์',
        shortLabel: 'Packaging',
        colorKey: 'cyan',
        dotClass: 'bg-cyan-400',
        textClass: 'text-cyan-700',
        isBuiltIn: true,
    },
    PRODUCTION_QC: {
        key: 'PRODUCTION_QC',
        label: 'ผลิตล็อตจริง & ตรวจ QC',
        shortLabel: 'Prod/QC',
        colorKey: 'indigo',
        dotClass: 'bg-indigo-400',
        textClass: 'text-indigo-700',
        isBuiltIn: true,
    },
    COMPLIANCE_FDA: {
        key: 'COMPLIANCE_FDA',
        label: 'จดแจ้ง อย. & เอกสารกำกับ',
        shortLabel: 'อย./Legal',
        colorKey: 'rose',
        dotClass: 'bg-rose-400',
        textClass: 'text-rose-700',
        isBuiltIn: true,
    },
    LOGISTICS_ECOM: {
        key: 'LOGISTICS_ECOM',
        label: 'คลังสินค้า นำเข้า & E-Commerce',
        shortLabel: 'Stock/E-Com',
        colorKey: 'emerald',
        dotClass: 'bg-emerald-400',
        textClass: 'text-emerald-700',
        isBuiltIn: true,
    },
    EVENT_OFFLINE: {
        key: 'EVENT_OFFLINE',
        label: 'อีเวนต์ ป๊อปอัป & หน้างาน',
        shortLabel: 'Event',
        colorKey: 'pink',
        dotClass: 'bg-pink-400',
        textClass: 'text-pink-700',
        isBuiltIn: true,
    },
    TECH_DEV: {
        key: 'TECH_DEV',
        label: 'พัฒนาระบบเว็บ / มือถือ (Dev)',
        shortLabel: 'Dev',
        colorKey: 'sky',
        dotClass: 'bg-sky-400',
        textClass: 'text-sky-700',
        isBuiltIn: true,
    },
    QA_PAYMENT: {
        key: 'QA_PAYMENT',
        label: 'เทสระบบ & จ่ายเงิน (QA/Pay)',
        shortLabel: 'QA/Pay',
        colorKey: 'amber',
        dotClass: 'bg-amber-400',
        textClass: 'text-amber-700',
        isBuiltIn: true,
    },
    CONTENT_ADS: {
        key: 'CONTENT_ADS',
        label: 'คอนเทนต์ & โฆษณา (Content/Ads)',
        shortLabel: 'Content/Ads',
        colorKey: 'violet',
        dotClass: 'bg-violet-400',
        textClass: 'text-violet-700',
        isBuiltIn: true,
    },
    OPS_LAUNCH: {
        key: 'OPS_LAUNCH',
        label: 'ปฏิบัติการ & เปิดตัว (Ops)',
        shortLabel: 'Ops',
        colorKey: 'emerald',
        dotClass: 'bg-emerald-400',
        textClass: 'text-emerald-700',
        isBuiltIn: true,
    },
    GENERAL: {
        key: 'GENERAL',
        label: 'งานทั่วไป',
        shortLabel: 'General',
        colorKey: 'slate',
        dotClass: 'bg-slate-400',
        textClass: 'text-slate-600',
        isBuiltIn: true,
    },
};

export const PROJECT_WORKSTREAM_LIST: readonly ProjectWorkstreamMeta[] = [
    PROJECT_WORKSTREAM_META.BRAND_DESIGN,
    PROJECT_WORKSTREAM_META.RD_FORMULA,
    PROJECT_WORKSTREAM_META.SOURCING_VENDOR,
    PROJECT_WORKSTREAM_META.PACKAGING_PRINT,
    PROJECT_WORKSTREAM_META.PRODUCTION_QC,
    PROJECT_WORKSTREAM_META.COMPLIANCE_FDA,
    PROJECT_WORKSTREAM_META.LOGISTICS_ECOM,
    PROJECT_WORKSTREAM_META.EVENT_OFFLINE,
    PROJECT_WORKSTREAM_META.TECH_DEV,
    PROJECT_WORKSTREAM_META.QA_PAYMENT,
    PROJECT_WORKSTREAM_META.CONTENT_ADS,
    PROJECT_WORKSTREAM_META.OPS_LAUNCH,
    PROJECT_WORKSTREAM_META.GENERAL,
] as const;

export const getFallbackWorkstreamMeta = (key?: string | null): ProjectWorkstreamMeta => {
    const cleanKey = (key || 'GENERAL').trim() || 'GENERAL';
    const builtIn = (PROJECT_WORKSTREAM_META as Record<string, ProjectWorkstreamMeta>)[cleanKey];
    if (builtIn) return builtIn;
    return {
        key: cleanKey,
        label: cleanKey,
        shortLabel: cleanKey.slice(0, 14),
        colorKey: 'slate',
        dotClass: 'bg-slate-400',
        textClass: 'text-slate-600',
        isBuiltIn: false,
        isCustom: true,
    };
};

export const PROJECT_STATUS_META: Record<ProjectStatus, ProjectStatusMeta> = {
    PLANNING: {
        key: 'PLANNING',
        label: 'กำลังวางแผน',
        textClass: 'text-sky-600',
        dotClass: 'bg-sky-400',
    },
    ACTIVE: {
        key: 'ACTIVE',
        label: 'กำลังดำเนินการ',
        textClass: 'text-emerald-600',
        dotClass: 'bg-emerald-400',
    },
    ON_HOLD: {
        key: 'ON_HOLD',
        label: 'พักชั่วคราว',
        textClass: 'text-amber-600',
        dotClass: 'bg-amber-400',
    },
    COMPLETED: {
        key: 'COMPLETED',
        label: 'เสร็จสิ้น',
        textClass: 'text-violet-600',
        dotClass: 'bg-violet-300',
    },
    ARCHIVED: {
        key: 'ARCHIVED',
        label: 'จัดเก็บแล้ว',
        textClass: 'text-slate-400',
        dotClass: 'bg-slate-300',
    },
};

export const PROJECT_STATUS_LIST: readonly ProjectStatusMeta[] = [
    PROJECT_STATUS_META.ACTIVE,
    PROJECT_STATUS_META.PLANNING,
    PROJECT_STATUS_META.ON_HOLD,
    PROJECT_STATUS_META.COMPLETED,
    PROJECT_STATUS_META.ARCHIVED,
] as const;

export const PROJECT_HEALTH_META: Record<
    ProjectHealthStatus,
    { key: ProjectHealthStatus; label: string; textClass: string; dotClass: string; bgClass: string }
> = {
    ON_TRACK: {
        key: 'ON_TRACK',
        label: 'ตามแผน',
        textClass: 'text-emerald-700',
        dotClass: 'bg-emerald-500',
        bgClass: 'bg-emerald-50 border-emerald-200/80',
    },
    AT_RISK: {
        key: 'AT_RISK',
        label: 'มีความเสี่ยง',
        textClass: 'text-amber-700',
        dotClass: 'bg-amber-500',
        bgClass: 'bg-amber-50 border-amber-200/80',
    },
    DELAYED: {
        key: 'DELAYED',
        label: 'ล่าช้ากว่ากำหนด',
        textClass: 'text-rose-700',
        dotClass: 'bg-rose-500',
        bgClass: 'bg-rose-50 border-rose-200/80',
    },
};

export const PROJECT_HEALTH_LIST = [
    PROJECT_HEALTH_META.ON_TRACK,
    PROJECT_HEALTH_META.AT_RISK,
    PROJECT_HEALTH_META.DELAYED,
] as const;

export const PROJECT_PRIORITY_META: Record<
    Priority,
    { key: Priority; label: string; textClass: string; dotClass: string }
> = {
    LOW: { key: 'LOW', label: 'ต่ำ', textClass: 'text-slate-600', dotClass: 'bg-slate-400' },
    MEDIUM: { key: 'MEDIUM', label: 'ปกติ', textClass: 'text-sky-700', dotClass: 'bg-sky-400' },
    HIGH: { key: 'HIGH', label: 'สูง', textClass: 'text-amber-700', dotClass: 'bg-amber-500' },
    URGENT: { key: 'URGENT', label: 'เร่งด่วนมาก', textClass: 'text-rose-700', dotClass: 'bg-rose-500' },
};

export const PROJECT_PRIORITY_LIST = [
    PROJECT_PRIORITY_META.LOW,
    PROJECT_PRIORITY_META.MEDIUM,
    PROJECT_PRIORITY_META.HIGH,
    PROJECT_PRIORITY_META.URGENT,
] as const;

export const PROJECT_MEMBER_ROLE_META: Record<
    ProjectMemberRole,
    { key: ProjectMemberRole; label: string; desc: string }
> = {
    LEAD: { key: 'LEAD', label: 'Project Lead', desc: 'ดูแลภาพรวมและอนุมัติแผนงาน' },
    MEMBER: { key: 'MEMBER', label: 'ผู้ปฏิบัติงาน', desc: 'รับผิดชอบขั้นตอนงานหลัก' },
    REVIEWER: { key: 'REVIEWER', label: 'ผู้ตรวจ / QC', desc: 'ตรวจแบบและคุณภาพงาน' },
    OBSERVER: { key: 'OBSERVER', label: 'ผู้ติดตาม', desc: 'รับทราบความคืบหน้าและงบ' },
};

export const PROJECT_PHASE_STATUS_META: Record<
    ProjectPhaseStatus,
    { key: ProjectPhaseStatus; label: string; textClass: string; dotClass: string }
> = {
    NOT_STARTED: {
        key: 'NOT_STARTED',
        label: 'ยังไม่เริ่ม',
        textClass: 'text-slate-500',
        dotClass: 'bg-slate-300',
    },
    IN_PROGRESS: {
        key: 'IN_PROGRESS',
        label: 'กำลังดำเนินเฟส',
        textClass: 'text-sky-700',
        dotClass: 'bg-sky-400',
    },
    COMPLETED: {
        key: 'COMPLETED',
        label: 'จบเฟสแล้ว',
        textClass: 'text-emerald-700',
        dotClass: 'bg-emerald-500',
    },
};

export const PROJECT_EXPENSE_TYPE_META: Record<
    ProjectExpenseType,
    { key: ProjectExpenseType; label: string; textClass: string }
> = {
    PLANNED: { key: 'PLANNED', label: 'ประมาณการ', textClass: 'text-slate-600' },
    COMMITTED: { key: 'COMMITTED', label: 'วางมัดจำ / PO', textClass: 'text-amber-700' },
    PAID: { key: 'PAID', label: 'จ่ายจริงแล้ว', textClass: 'text-rose-700' },
};

export const PROJECT_EXPENSE_CATEGORIES: readonly { key: string; label: string }[] = [
    { key: 'PRODUCTION', label: 'ค่าผลิต / โรงงาน' },
    { key: 'DESIGN', label: 'ค่าออกแบบ / Artwork' },
    { key: 'SAMPLING', label: 'ค่าตัวอย่าง / Prototype' },
    { key: 'COMPLIANCE', label: 'ค่าจดแจ้ง อย. / ทดสอบแล็บ' },
    { key: 'LOGISTICS', label: 'ค่าขนส่ง / นำเข้า / คลัง' },
    { key: 'MARKETING', label: 'ค่าโปรโมท / อีเวนต์ / โฆษณา' },
    { key: 'OTHER', label: 'ค่าใช้จ่ายอื่นๆ' },
] as const;

export const PROJECT_SORT_OPTIONS: readonly { key: ProjectPortfolioSortMode; label: string }[] = [
    { key: 'URGENCY', label: 'เรียงตามความเร่งด่วน' },
    { key: 'LAUNCH_ASC', label: 'ใกล้วันเปิดตัวที่สุด' },
    { key: 'PINNED_RECENT', label: 'ปักหมุด / อัปเดตล่าสุด' },
    { key: 'NAME_ASC', label: 'ชื่อโปรเจกต์ (A-Z / ก-ฮ)' },
] as const;

export const PROJECT_THAI_MONTHS: readonly string[] = [
    'มกราคม',
    'กุมภาพันธ์',
    'มีนาคม',
    'เมษายน',
    'พฤษภาคม',
    'มิถุนายน',
    'กรกฎาคม',
    'สิงหาคม',
    'กันยายน',
    'ตุลาคม',
    'พฤศจิกายน',
    'ธันวาคม',
] as const;

export const PROJECT_WEEKDAYS: readonly string[] = [
    'อา',
    'จ',
    'อ',
    'พ',
    'พฤ',
    'ศ',
    'ส',
] as const;
