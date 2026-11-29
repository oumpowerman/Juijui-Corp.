import { supabase } from '../supabase';
import { differenceInDays } from 'date-fns';
import { getActiveOrgIdSync } from '../tenantStorage';

/**
 * 💀 useDeathSystem (The Reaper)
 * หน้าที่: จัดการ Logic ซับซ้อนตอน HP หมด (Death Sequence)
 * - รองรับ Multi-Tenant (org_id)
 * - ดึงเฉพาะรายการที่โดนหักเลือดจริง (hp_change < 0) นับตั้งแต่การตายครั้งก่อนหน้า
 * - Idempotent (ทำงานร่วมกับ PostgreSQL Trigger ได้โดยไม่สร้างแถวซ้ำ)
 */
export const handleDeathSequence = async (
    userId: string,
    deathNumber: number,
    stats: any,
    explicitOrgId?: string | null
) => {
    try {
        const activeOrgId = explicitOrgId || getActiveOrgIdSync();

        // 0. หาเวลาที่ตายครั้งก่อนหน้า (ถ้ามี) เพื่อดึงเฉพาะแผลที่โดนหัก HP ในรอบชีวิตปัจจุบัน
        const { data: prevDeathRow } = await supabase
            .from('hp_death_logs')
            .select('created_at')
            .eq('org_id', activeOrgId)
            .eq('user_id', userId)
            .lt('death_number', deathNumber)
            .order('death_number', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        const prevDeathAt = prevDeathRow?.created_at || null;

        // 1. Snapshot Overdue Tasks (เฉพาะในองค์กรปัจจุบัน)
        const { data: tasks } = await supabase
            .from('tasks')
            .select('id, title, end_date, assignee_ids')
            .eq('org_id', activeOrgId)
            .contains('assignee_ids', [userId])
            .neq('status', 'DONE')
            .lt('end_date', new Date().toISOString());

        const overdueTasks = (tasks || []).map(t => ({
            id: t.id,
            title: t.title,
            dueDate: t.end_date,
            delayDays: Math.max(1, differenceInDays(new Date(), new Date(t.end_date)))
        }));

        // 2. Snapshot Recent HP Penalties (กรองเฉพาะ hp_change < 0 เท่านั้น!)
        let penaltiesQuery = supabase
            .from('game_logs')
            .select('action_type, hp_change, description, created_at')
            .eq('org_id', activeOrgId)
            .eq('user_id', userId)
            .lt('hp_change', 0);

        if (prevDeathAt) {
            penaltiesQuery = penaltiesQuery.gt('created_at', prevDeathAt);
        }

        const { data: recentLogs } = await penaltiesQuery
            .order('created_at', { ascending: false })
            .limit(25);

        // เรียงตามลำดับเวลาเกิดเหตุ (เก่า -> ใหม่) เพื่อให้แถวสุดท้ายคือดาเมจปิดฉากที่ทำให้ HP หมด
        const chronologicalPenalties = [...(recentLogs || [])].reverse();

        const normalizedStatsAtDeath = {
            level: stats?.newLevel ?? stats?.level ?? 1,
            xp: stats?.newXp ?? stats?.xp ?? 0,
            availablePoints: stats?.newCoins ?? stats?.availablePoints ?? stats?.available_points ?? 0,
            hp: stats?.newHp ?? stats?.hp ?? 0
        };

        const snapshotData = {
            overdueTasks,
            recentPenalties: chronologicalPenalties.map(l => ({
                actionType: l.action_type,
                hpChange: l.hp_change,
                description: l.description,
                createdAt: l.created_at
            })),
            statsAtDeath: normalizedStatsAtDeath
        };

        // 3. Idempotent Upsert Death Log Snapshot (ป้องกันการซ้ำกับ DB Trigger)
        const { data: existingDeathLog } = await supabase
            .from('hp_death_logs')
            .select('id')
            .eq('org_id', activeOrgId)
            .eq('user_id', userId)
            .eq('death_number', deathNumber)
            .maybeSingle();

        if (existingDeathLog?.id) {
            await supabase
                .from('hp_death_logs')
                .update({
                    snapshot_data: snapshotData
                })
                .eq('id', existingDeathLog.id);
        } else {
            await supabase
                .from('hp_death_logs')
                .insert({
                    org_id: activeOrgId,
                    user_id: userId,
                    death_number: deathNumber,
                    snapshot_data: snapshotData
                });
        }

        // 4. Notify via Notifications Table (เช็กก่อนว่าเพิ่งแจ้งเตือนการตายรอบนี้ไปแล้วหรือยัง)
        const expectedMsg = `คุณตุยเป็นครั้งที่ ${deathNumber} ระบบได้บันทึกประวัติความผิดพลาดไว้แล้ว`;
        const { data: existingNotif } = await supabase
            .from('notifications')
            .select('id')
            .eq('org_id', activeOrgId)
            .eq('user_id', userId)
            .eq('type', 'GAME_PENALTY')
            .eq('message', expectedMsg)
            .gte('created_at', new Date(Date.now() - 60_000).toISOString())
            .maybeSingle();

        if (!existingNotif) {
            await supabase.from('notifications').insert({
                org_id: activeOrgId,
                user_id: userId,
                type: 'GAME_PENALTY',
                title: '💀 HP ของคุณหมดลงแล้ว!',
                message: expectedMsg,
                is_read: false,
                link_path: 'DASHBOARD'
            });
        }
    } catch (err) {
        console.error('Death sequence failed:', err);
    }
};

