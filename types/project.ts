import { Priority, ProjectWorkstream } from './task';

export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type ProjectHealthStatus = 'ON_TRACK' | 'AT_RISK' | 'DELAYED';
export type ProjectPhaseStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type ProjectMemberRole = 'LEAD' | 'MEMBER' | 'REVIEWER' | 'OBSERVER';
export type ProjectExpenseType = 'PLANNED' | 'COMMITTED' | 'PAID';
export type ProjectPortfolioSortMode = 'URGENCY' | 'PINNED_RECENT' | 'LAUNCH_ASC' | 'NAME_ASC';

export type ProjectCategoryKey =
    | 'WEB_GAME'
    | 'MERCHANDISE'
    | 'PRODUCT'
    | 'PACKAGING'
    | 'SKINCARE_FOOD'
    | 'ECOMMERCE_IMPORT'
    | 'EVENT'
    | 'CAMPAIGN'
    | 'INTERNAL'
    | 'OTHER'
    | string;

export interface ProjectExternalLink {
    id: string;
    label: string;
    url: string;
    kind?: 'FIGMA' | 'DRIVE' | 'BRIEF' | 'SHEET' | 'OTHER';
}

export interface ProjectCustomSpec {
    id: string;
    label: string;
    value: string;
    group?: string;
}

export interface Project {
    id: string;
    orgId?: string;
    code?: string | null;
    name: string;
    description?: string;
    category: ProjectCategoryKey;
    status: ProjectStatus;
    priority?: Priority;
    healthStatus?: ProjectHealthStatus;
    color: string; // Hex color string e.g. "#4F46E5"
    thumbnailUrl?: string | null;
    ownerId?: string | null;
    startDate?: Date | null;
    targetLaunchDate?: Date | null;
    budgetAmount?: number;
    currency?: string;
    clientId?: string | null;
    clientName?: string;
    vendorName?: string;
    vendorContact?: string;
    externalLinks?: ProjectExternalLink[];
    customSpecs?: ProjectCustomSpec[];
    progressOverride?: number | null;
    isPinned: boolean;
    version?: number;
    createdBy?: string | null;
    updatedBy?: string | null;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;
}

export interface ProjectFormInput {
    id?: string;
    code?: string;
    name: string;
    description?: string;
    category: ProjectCategoryKey;
    status: ProjectStatus;
    priority?: Priority;
    healthStatus?: ProjectHealthStatus;
    color: string;
    thumbnailUrl?: string | null;
    ownerId?: string | null;
    startDate?: Date | null;
    targetLaunchDate?: Date | null;
    budgetAmount?: number;
    currency?: string;
    clientId?: string | null;
    clientName?: string;
    vendorName?: string;
    vendorContact?: string;
    externalLinks?: ProjectExternalLink[];
    customSpecs?: ProjectCustomSpec[];
    progressOverride?: number | null;
    isPinned?: boolean;
}

export interface ProjectPhase {
    id: string;
    orgId?: string;
    projectId: string;
    name: string;
    sortOrder: number;
    targetDate?: Date | null;
    status: ProjectPhaseStatus;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface ProjectMember {
    id: string;
    orgId?: string;
    projectId: string;
    userId: string;
    role: ProjectMemberRole;
    createdAt?: Date;
}

export interface ProjectExpense {
    id: string;
    orgId?: string;
    projectId: string;
    title: string;
    category: string;
    amount: number;
    expenseType: ProjectExpenseType;
    expenseDate: Date;
    vendorName?: string;
    receiptUrl?: string | null;
    notes?: string;
    createdBy?: string | null;
    createdAt?: Date;
}

export interface ProjectTemplateTaskItem {
    title: string;
    description?: string;
    startOffsetDays: number;
    durationDays: number;
    priority?: Priority;
    isMilestone?: boolean;
    dependsOnPrevTask?: boolean;
    workstream?: ProjectWorkstream;
    defaultChecklist?: string[];
}

export interface ProjectTemplatePhaseItem {
    name: string;
    targetOffsetDays?: number;
    tasks: ProjectTemplateTaskItem[];
}

export interface ProjectTemplate {
    id: string;
    orgId?: string;
    name: string;
    description?: string;
    category: ProjectCategoryKey;
    industryGroup?: 'PHYSICAL' | 'DIGITAL' | 'OFFLINE';
    recommendedSpecPackId?: string;
    defaultColor: string;
    isBuiltIn?: boolean;
    phases: ProjectTemplatePhaseItem[];
    createdAt?: Date;
}

export interface ProjectUrgencySummary {
    score: number;
    overdueCount: number;
    urgentCount: number;
    blockedCount: number;
    totalTasks: number;
    completedTasks: number;
    progressPercent: number;
    computedHealth: ProjectHealthStatus;
}

export interface ProjectColorPreset {
    hex: string;
    label: string;
    barBg: string;
    barHoverBg: string;
    barBorder: string;
    barText: string;
    swatchBg: string;
    softBg: string;
    softText: string;
}

export interface ProjectCategoryOption {
    key: ProjectCategoryKey;
    label: string;
}

export interface ProjectStatusMeta {
    key: ProjectStatus;
    label: string;
    textClass: string;
    dotClass: string;
}

export interface ProjectCalendarFilters {
    selectedProjectIds: string[];
    selectedCategories: string[];
    selectedStatuses: ProjectStatus[];
    assigneeScope: 'ALL' | 'ONLY_ME' | string;
    showCompleted: boolean;
    searchQuery: string;
}
