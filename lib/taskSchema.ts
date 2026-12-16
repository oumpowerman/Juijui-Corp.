import {
    Task,
    TaskPatchField,
    ReviewStatus,
    Platform,
    ProjectWorkstream,
    TaskChecklistItem,
} from '../types';

const normalizeWorkstream = (raw: unknown, fallback: ProjectWorkstream): ProjectWorkstream => {
    if (typeof raw === 'string') {
        const clean = raw.trim();
        if (clean.length > 0 && clean.length <= 64) {
            return clean as ProjectWorkstream;
        }
    }
    return fallback;
};

const parseChecklistItems = (raw: unknown): TaskChecklistItem[] => {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id.trim() ? item.id : `chk-${idx}`,
            label: typeof item.label === 'string' ? item.label : '',
            isDone: Boolean(item.isDone),
        }))
        .filter((item) => item.label.trim().length > 0);
};

/**
 * 🔹 Single Source of Truth for Supabase Queries
 * 
 * Level 1: SUMMARY_FIELDS - Ultra-lightweight payload for List / Calendar / SidePanel cards.
 * Excludes heavy description, shoot_notes, remark, task_reviews, and sponsorship_details.
 * 
 * Level 2: FULL_SELECT_FIELDS - Complete dataset for detail modals, edit forms, and paginated full inventory tables.
 */

export const OPTIONAL_TASK_PROJECT_COLUMNS = [
    'workstream',
    'checklist_items',
    'phase_id',
    'depends_on_task_id',
    'is_milestone',
    'project_id',
] as const;

export const OPTIONAL_CONTENT_PROJECT_COLUMNS = [
    'workstream',
    'phase_id',
    'project_id',
] as const;

const TASK_BASE_SUMMARY_FIELDS = `
    id, title, type, status, priority, start_date, end_date, created_at, updated_at,
    assignee_ids, content_id, show_on_board, target_position, roadmap_id,
    sla_revert_count, difficulty, assignee_type, estimated_hours, scheduled_time,
    caution, importance, script_id, contents(title)
`.replace(/\s+/g, ' ').trim();

const TASK_BASE_FULL_FIELDS = `
    id, title, description, type, status, priority, start_date, end_date, created_at, updated_at,
    assignee_ids, content_id, show_on_board, target_position, roadmap_id,
    sla_revert_count, difficulty, assignee_type, estimated_hours, scheduled_time,
    caution, importance, assets, script_id, tags, is_penalized, last_penalized_at,
    contents(title), task_reviews(id, round, status, is_completed, scheduled_at, reviewer_id, feedback, feedback_categories, task_id)
`.replace(/\s+/g, ' ').trim();

const CONTENT_BASE_SUMMARY_FIELDS = `
    id, title, status, channel_id, pillar, category, content_formats, tags,
    start_date, end_date, created_at, updated_at, is_unscheduled, scheduled_time,
    target_platform, assignee_ids, idea_owner_ids, editor_ids, shoot_trip_id,
    shoot_date, shoot_location, is_in_shoot_queue, is_soft_finished, sla_revert_count,
    local_path, drive_label, storage_hub_id, sub_checklist_progress
`.replace(/\s+/g, ' ').trim();

const CONTENT_BASE_FULL_FIELDS = `
    id, title, description, status, pillar, category, content_formats, tags,
    start_date, end_date, channel_id, created_at, updated_at, is_unscheduled, remark, scheduled_time,
    target_platform, assignee_ids, idea_owner_ids, editor_ids, shoot_trip_id,
    shoot_date, shoot_location, shoot_time_start, shoot_time_end, shoot_notes,
    is_in_shoot_queue, is_soft_finished, sla_revert_count, local_path, drive_label, storage_hub_id,
    published_links, sub_checklist_progress, assets, is_penalized, last_penalized_at,
    task_reviews(id, round, status, is_completed, scheduled_at, reviewer_id, feedback, feedback_categories, content_id),
    content_analytics(id, platform),
    sponsorship_details(is_sponsored, deal_value, requirements, payment_status, is_paid, invoice_url, client_id)
`.replace(/\s+/g, ' ').trim();

export const buildTaskSelectFields = (
    full: boolean,
    excludedColumns: ReadonlySet<string>
): string => {
    const base = full ? TASK_BASE_FULL_FIELDS : TASK_BASE_SUMMARY_FIELDS;
    const activeOptional = OPTIONAL_TASK_PROJECT_COLUMNS.filter((col) => !excludedColumns.has(col));
    return activeOptional.length > 0 ? `${base}, ${activeOptional.join(', ')}` : base;
};

export const buildContentSelectFields = (
    full: boolean,
    excludedColumns: ReadonlySet<string>
): string => {
    const base = full ? CONTENT_BASE_FULL_FIELDS : CONTENT_BASE_SUMMARY_FIELDS;
    const activeOptional = OPTIONAL_CONTENT_PROJECT_COLUMNS.filter(
        (col) => !excludedColumns.has(col)
    );
    return activeOptional.length > 0 ? `${base}, ${activeOptional.join(', ')}` : base;
};

/**
 * Inspects a PostgREST / PostgreSQL error (42703 / PGRST204) and returns the exact
 * missing column name(s) from `candidateColumns`, or falls back to the first present
 * candidate only if the error confirms a missing column without naming one.
 */
export const detectMissingColumnsFromError = (
    err: { code?: string; message?: string } | null | undefined,
    candidateColumns: readonly string[],
    activeColumns?: ReadonlySet<string>
): string[] => {
    if (!err) return [];
    const msg = (err.message || '').toLowerCase();
    const isColumnError =
        err.code === '42703' ||
        err.code === 'PGRST204' ||
        msg.includes('does not exist') ||
        msg.includes('schema cache');
    if (!isColumnError) return [];

    const matched = candidateColumns.filter((col) => {
        if (activeColumns && !activeColumns.has(col)) return false;
        const pattern = new RegExp(`\\b${col.toLowerCase()}\\b`);
        return pattern.test(msg);
    });
    return matched;
};

export const CONTENT_SUMMARY_FIELDS = buildContentSelectFields(false, new Set());
export const CONTENT_SUMMARY_FIELDS_LEGACY = CONTENT_BASE_SUMMARY_FIELDS;
export const TASK_SUMMARY_FIELDS = buildTaskSelectFields(false, new Set());
export const TASK_SUMMARY_FIELDS_LEGACY = TASK_BASE_SUMMARY_FIELDS;
export const CONTENT_FULL_SELECT_FIELDS = buildContentSelectFields(true, new Set());
export const CONTENT_FULL_SELECT_FIELDS_LEGACY = CONTENT_BASE_FULL_FIELDS;
export const TASK_FULL_SELECT_FIELDS = buildTaskSelectFields(true, new Set());
export const TASK_FULL_SELECT_FIELDS_LEGACY = TASK_BASE_FULL_FIELDS;

/**
 * Heavy / detail-only fields that are intentionally NOT selected in SUMMARY queries.
 * Partial task objects (`_isPartial: true`) hold synthetic empty defaults for these keys
 * and MUST NEVER overwrite hydrated/DB values.
 */
export const CONTENT_DETAIL_ONLY_KEYS: ReadonlySet<keyof Task> = new Set<keyof Task>([
    'description',
    'remark',
    'publishedLinks',
    'assets',
    'shootTimeStart',
    'shootTimeEnd',
    'shootNotes',
    'reviews',
    'sponsorship',
    'hasAnalytics',
    'analyticsStatus',
    'is_penalized',
    'last_penalized_at',
]);

export const TASK_DETAIL_ONLY_KEYS: ReadonlySet<keyof Task> = new Set<keyof Task>([
    'description',
    'assets',
    'tags',
    'reviews',
    'is_penalized',
    'last_penalized_at',
]);

/**
 * Safely merges a partial Task (loaded via SUMMARY_FIELDS) onto a hydrated full Task
 * without allowing synthetic empty defaults from the partial object to wipe detail-only DB fields.
 */
export const mergePartialTaskOntoFull = (fullTask: Task, partialTask: Task): Task => {
    const detailOnlyKeys =
        partialTask.type === 'CONTENT' ? CONTENT_DETAIL_ONLY_KEYS : TASK_DETAIL_ONLY_KEYS;
    const merged: Record<string, unknown> = { ...fullTask };
    const entries = Object.entries(partialTask) as [keyof Task, unknown][];

    for (const [key, value] of entries) {
        if (key === '_isPartial' || key === '_patchFields') continue;
        if (detailOnlyKeys.has(key)) continue;
        if (value !== undefined) {
            merged[key] = value;
        }
    }

    merged._isPartial = false;
    return merged as unknown as Task;
};

/**
 * Preserves already-hydrated full detail fields in React state when a newer summary row arrives.
 */
export const mergeTaskStatePreservingDetails = (existing: Task, incoming: Task): Task => {
    if (!existing._isPartial && incoming._isPartial) {
        return mergePartialTaskOntoFull(existing, incoming);
    }
    return { ...existing, ...incoming };
};

/**
 * Builds a minimal, field-scoped Supabase UPDATE payload containing ONLY the explicitly modified columns.
 * Guarantees quick actions (drag-drop, status toggle, dependency shift) can never overwrite unrelated fields.
 */
export const buildScopedUpdatePayload = (
    task: Task,
    patchFields: readonly TaskPatchField[],
    isContent: boolean
): Record<string, unknown> => {
    const payload: Record<string, unknown> = {};

    for (const field of patchFields) {
        switch (field) {
            case 'title':
                payload.title = task.title;
                break;
            case 'description':
                payload.description = task.description;
                break;
            case 'status':
                payload.status = task.status;
                break;
            case 'priority':
                if (!isContent) payload.priority = task.priority;
                break;
            case 'tags':
                payload.tags = task.tags || [];
                break;
            case 'startDate':
                payload.start_date =
                    task.startDate instanceof Date
                        ? task.startDate.toISOString()
                        : new Date(task.startDate).toISOString();
                break;
            case 'endDate':
                payload.end_date =
                    task.endDate instanceof Date
                        ? task.endDate.toISOString()
                        : new Date(task.endDate).toISOString();
                break;
            case 'isUnscheduled':
                if (isContent) payload.is_unscheduled = Boolean(task.isUnscheduled);
                break;
            case 'scheduledTime':
                payload.scheduled_time = task.scheduledTime || null;
                break;
            case 'assigneeIds':
                payload.assignee_ids = (task.assigneeIds || []).filter(Boolean);
                break;
            case 'shootDate':
                if (isContent) {
                    payload.shoot_date = task.shootDate
                        ? (task.shootDate instanceof Date
                              ? task.shootDate
                              : new Date(task.shootDate)
                          ).toISOString()
                        : null;
                }
                break;
            case 'shootTimeStart':
                if (isContent) payload.shoot_time_start = task.shootTimeStart || null;
                break;
            case 'shootTimeEnd':
                if (isContent) payload.shoot_time_end = task.shootTimeEnd || null;
                break;
            case 'projectId':
                payload.project_id = task.projectId || null;
                break;
            case 'phaseId':
                payload.phase_id = task.phaseId || null;
                break;
            case 'workstream':
                payload.workstream = task.workstream || (isContent ? 'CONTENT_ADS' : 'GENERAL');
                break;
            case 'dependsOnTaskId':
                if (!isContent) payload.depends_on_task_id = task.dependsOnTaskId || null;
                break;
            case 'isMilestone':
                if (!isContent) payload.is_milestone = Boolean(task.isMilestone);
                break;
            case 'checklistItems':
                if (!isContent) payload.checklist_items = task.checklistItems || [];
                break;
            case 'showOnBoard':
                if (!isContent) payload.show_on_board = Boolean(task.showOnBoard);
                break;
        }
    }

    return payload;
};

/**
 * Maps a raw Supabase `contents` row into a strongly-typed `Task` object.
 */
export const mapContentRowToTask = (data: any, isPartial = false): Task => {
    const startDateVal = data.start_date || data.created_at || new Date().toISOString();
    const endDateVal = data.end_date || data.created_at || new Date().toISOString();

    let platforms: Platform[] = [];
    if (Array.isArray(data.target_platform)) {
        platforms = data.target_platform;
    } else if (data.target_platform) {
        platforms = [data.target_platform];
    }

    const reviews = Array.isArray(data.task_reviews)
        ? data.task_reviews.map((r: any) => ({
            id: r.id,
            taskId: r.content_id || data.id,
            round: r.round,
            scheduledAt: new Date(r.scheduled_at || data.created_at),
            status: r.status as ReviewStatus,
            reviewerId: r.reviewer_id,
            feedback: r.feedback,
            feedbackCategories: Array.isArray(r.feedback_categories) ? r.feedback_categories : [],
            acknowledgedBy: Array.isArray(r.acknowledged_by) ? r.acknowledged_by : [],
            acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at) : undefined,
            isCompleted: r.is_completed || false,
        }))
        : [];

    return {
        id: data.id,
        title: data.title || '',
        description: data.description || '',
        type: 'CONTENT',
        status: data.status || 'IDEA',
        priority: undefined,
        tags: Array.isArray(data.tags) ? data.tags : [],
        pillar: data.pillar,
        contentFormats: Array.isArray(data.content_formats) ? data.content_formats : [],
        category: data.category,
        remark: data.remark,
        startDate: new Date(startDateVal),
        endDate: new Date(endDateVal),
        createdAt: new Date(data.created_at || Date.now()),
        updatedAt: data.updated_at ? new Date(data.updated_at) : undefined,
        channelId: data.channel_id || data.channelId,
        targetPlatforms: platforms,
        scheduledTime: data.scheduled_time || data.scheduledTime,
        isUnscheduled: data.is_unscheduled ?? data.isUnscheduled ?? false,
        assigneeIds: Array.isArray(data.assignee_ids) ? data.assignee_ids : [],
        ideaOwnerIds: Array.isArray(data.idea_owner_ids) ? data.idea_owner_ids : [],
        editorIds: Array.isArray(data.editor_ids) ? data.editor_ids : [],
        assets: Array.isArray(data.assets) ? data.assets : [],
        reviews: reviews.sort((a: any, b: any) => (a.round || 0) - (b.round || 0)),
        logs: [],
        performance: data.performance || undefined,
        difficulty: data.difficulty || 'MEDIUM',
        estimatedHours: data.estimated_hours || 0,
        assigneeType: data.assignee_type || 'TEAM',
        targetPosition: data.target_position || undefined,
        caution: data.caution || undefined,
        importance: data.importance || undefined,
        publishedLinks: data.published_links || {},
        shootDate: data.shoot_date ? new Date(data.shoot_date) : undefined,
        shootLocation: data.shoot_location || undefined,
        shootTripId: data.shoot_trip_id || undefined,
        shootTimeStart: data.shoot_time_start || undefined,
        shootTimeEnd: data.shoot_time_end || undefined,
        shootNotes: data.shoot_notes || undefined,
        localPath: data.local_path || undefined,
        driveLabel: data.drive_label || undefined,
        storageHubId: data.storage_hub_id || data.storageHubId || undefined,
        isInShootQueue: data.is_in_shoot_queue || data.isInShootQueue || false,
        isSoftFinished: data.is_soft_finished || data.isSoftFinished || false,
        subChecklistProgress: data.sub_checklist_progress || data.subChecklistProgress || {},
        contentId: data.content_id,
        showOnBoard: data.show_on_board,
        parentContentTitle: data.contents?.title,
        roadmapId: data.roadmap_id,
        projectId: data.project_id ?? null,
        phaseId: data.phase_id ?? null,
        workstream: normalizeWorkstream(data.workstream, 'CONTENT_ADS'),
        scriptId: data.script_id,
        sla_revert_count: data.sla_revert_count,
        is_penalized: data.is_penalized,
        last_penalized_at: data.last_penalized_at ? new Date(data.last_penalized_at) : undefined,
        hasAnalytics: !!data.content_analytics && (Array.isArray(data.content_analytics) ? data.content_analytics.length > 0 : !!data.content_analytics.id),
        analyticsStatus: (() => {
            if (!data.content_analytics) return 'NONE';
            const rows = Array.isArray(data.content_analytics) ? data.content_analytics : [data.content_analytics];
            const filledPlatforms = rows.map((r: any) => r.platform).filter(Boolean);
            if (filledPlatforms.length === 0) return 'NONE';
            if (platforms.length === 0) return 'COMPLETE';
            const allMatched = platforms.every((p: string) => filledPlatforms.includes(p));
            return allMatched ? 'COMPLETE' : 'PARTIAL';
        })(),
        sponsorship: data.sponsorship_details ? (() => {
            const s = Array.isArray(data.sponsorship_details) ? data.sponsorship_details[0] : data.sponsorship_details;
            if (!s) return undefined;
            return {
                taskId: data.id,
                isSponsored: s.is_sponsored,
                dealValue: s.deal_value || 0,
                requirements: s.requirements,
                paymentStatus: s.payment_status,
                isPaid: s.is_paid,
                invoiceUrl: s.invoice_url,
                clientId: s.client_id
            };
        })() : undefined,
        _isPartial: isPartial
    } as any;
};

/**
 * Maps a raw Supabase `tasks` row into a strongly-typed `Task` object.
 */
export const mapTaskRowToTask = (data: any, isPartial = false): Task => {
    const startDateVal = data.start_date || data.created_at || new Date().toISOString();
    const endDateVal = data.end_date || data.created_at || new Date().toISOString();

    const reviews = Array.isArray(data.task_reviews)
        ? data.task_reviews.map((r: any) => ({
            id: r.id,
            taskId: r.task_id || data.id,
            round: r.round,
            scheduledAt: new Date(r.scheduled_at || data.created_at),
            status: r.status as ReviewStatus,
            reviewerId: r.reviewer_id,
            feedback: r.feedback,
            feedbackCategories: Array.isArray(r.feedback_categories) ? r.feedback_categories : [],
            acknowledgedBy: Array.isArray(r.acknowledged_by) ? r.acknowledged_by : [],
            acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at) : undefined,
            isCompleted: r.is_completed || false,
        }))
        : [];

    return {
        id: data.id,
        title: data.title || '',
        description: data.description || '',
        type: data.type || 'TASK',
        status: data.status || 'TODO',
        priority: data.priority || 'MEDIUM',
        tags: Array.isArray(data.tags) ? data.tags : [],
        startDate: new Date(startDateVal),
        endDate: new Date(endDateVal),
        createdAt: new Date(data.created_at || Date.now()),
        updatedAt: data.updated_at ? new Date(data.updated_at) : undefined,
        scheduledTime: data.scheduled_time,
        isUnscheduled: false,
        assigneeIds: Array.isArray(data.assignee_ids) ? data.assignee_ids : [],
        ideaOwnerIds: [],
        editorIds: [],
        assets: Array.isArray(data.assets) ? data.assets : [],
        reviews: reviews.sort((a: any, b: any) => (a.round || 0) - (b.round || 0)),
        logs: [],
        difficulty: data.difficulty || 'MEDIUM',
        estimatedHours: data.estimated_hours || 0,
        assigneeType: data.assignee_type || 'TEAM',
        targetPosition: data.target_position,
        caution: data.caution,
        importance: data.importance,
        contentId: data.content_id,
        showOnBoard: data.show_on_board,
        parentContentTitle: data.contents?.title,
        roadmapId: data.roadmap_id,
        projectId: data.project_id ?? null,
        phaseId: data.phase_id ?? null,
        dependsOnTaskId: data.depends_on_task_id ?? null,
        isMilestone: Boolean(data.is_milestone),
        workstream: normalizeWorkstream(data.workstream, 'GENERAL'),
        checklistItems: parseChecklistItems(data.checklist_items),
        scriptId: data.script_id,
        sla_revert_count: data.sla_revert_count,
        is_penalized: data.is_penalized,
        last_penalized_at: data.last_penalized_at ? new Date(data.last_penalized_at) : undefined,
        _isPartial: isPartial
    } as any;
};
