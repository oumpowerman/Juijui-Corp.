import { useState, useRef, useCallback } from 'react';
import { supabase } from '../../lib/supabase';
import { InventoryItem } from '../../types';
import { checkAndHealVersions, updateSystemVersion } from './masterVersionSync';
import { getActiveOrgIdSync } from '../../lib/tenantStorage';

export const CACHE_KEY_INVENTORY = 'inventory_items_cache';
export const CACHE_KEY_INVENTORY_VERSION = 'inventory_version_cache';
export const CACHE_KEY_INVENTORY_FETCHED_AT = 'inventory_fetched_at_cache';

// Self-healing TTL (5 minutes): guarantees clients recover from missed Realtime events
// or blocked system_metadata writes even without manual refresh.
const INVENTORY_CACHE_TTL_MS = 5 * 60 * 1000;

export const getInventoryCacheKey = (orgId?: string) => `${CACHE_KEY_INVENTORY}_${orgId || getActiveOrgIdSync()}`;
export const getInventoryVersionCacheKey = (orgId?: string) => `${CACHE_KEY_INVENTORY_VERSION}_${orgId || getActiveOrgIdSync()}`;
export const getInventoryFetchedAtCacheKey = (orgId?: string) => `${CACHE_KEY_INVENTORY_FETCHED_AT}_${orgId || getActiveOrgIdSync()}`;

export const mapInventoryItem = (i: any): InventoryItem => ({
    id: i.id,
    name: i.name,
    description: i.description, 
    categoryId: i.category_id,
    imageUrl: i.image_url,
    itemType: i.item_type || 'FIXED', 
    quantity: i.quantity || 0,
    unit: i.unit,
    minThreshold: i.min_threshold,
    maxCapacity: i.max_capacity,
    tags: Array.isArray(i.tags) ? i.tags : [],
    assetGroup: i.asset_group,
    purchasePrice: i.purchase_price,
    purchaseDate: i.purchase_date ? new Date(i.purchase_date) : undefined,
    serialNumber: i.serial_number,
    warrantyExpire: i.warranty_expire ? new Date(i.warranty_expire) : undefined,
    condition: i.condition,
    currentHolderId: i.current_holder_id,
    groupLabel: i.group_label,
    createdAt: i.created_at ? new Date(i.created_at) : undefined
} as InventoryItem);

export const useInventoryDomain = () => {
    const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
    const [isInventoryRefreshing, setIsInventoryRefreshing] = useState(false);
    const isMutatingInventoryCache = useRef(false);
    const mutationResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isRefreshingRef = useRef(false);

    const scheduleMutationGuardRelease = useCallback(() => {
        if (mutationResetTimerRef.current) {
            clearTimeout(mutationResetTimerRef.current);
        }
        mutationResetTimerRef.current = setTimeout(() => {
            isMutatingInventoryCache.current = false;
            mutationResetTimerRef.current = null;
        }, 1000);
    }, []);

    const updateInventoryLocalCache = useCallback(async (
        action: 'ADD' | 'UPDATE' | 'DELETE' | 'BATCH_UPDATE', 
        payload: any, 
        skipVersionUpdate: boolean = false
    ) => {
        isMutatingInventoryCache.current = true;
        try {
            const cacheKey = getInventoryCacheKey();
            const versionKey = getInventoryVersionCacheKey();
            const fetchedAtKey = getInventoryFetchedAtCacheKey();
            const cachedInventory = localStorage.getItem(cacheKey);
            let rawInventory: any[] = [];
            if (cachedInventory) {
                try {
                    const parsed = JSON.parse(cachedInventory);
                    rawInventory = Array.isArray(parsed) ? parsed : [];
                } catch {
                    rawInventory = [];
                }
            }
            
            if (action === 'ADD') {
                const itemsToAdd = Array.isArray(payload) ? payload : [payload];
                itemsToAdd.forEach(item => {
                    if (!item?.id) return;
                    const existingIndex = rawInventory.findIndex((i: any) => i.id === item.id);
                    if (existingIndex > -1) {
                        rawInventory[existingIndex] = { ...rawInventory[existingIndex], ...item };
                    } else {
                        rawInventory.push(item);
                    }
                });
            } else if (action === 'UPDATE') {
                if (payload?.id) {
                    const index = rawInventory.findIndex((i: any) => i.id === payload.id);
                    if (index > -1) {
                        rawInventory[index] = { ...rawInventory[index], ...payload };
                    } else {
                        // Self-heal if updated row wasn't present in local cache yet
                        rawInventory.push(payload);
                    }
                }
            } else if (action === 'DELETE') {
                rawInventory = rawInventory.filter((i: any) => i.id !== payload);
            } else if (action === 'BATCH_UPDATE') {
                const { ids, data } = payload;
                rawInventory = rawInventory.map((i: any) => 
                    ids.includes(i.id) ? { ...i, ...data } : i
                );
            }
            
            rawInventory.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
            localStorage.setItem(cacheKey, JSON.stringify(rawInventory));
            localStorage.setItem(fetchedAtKey, String(Date.now()));
            setInventoryItems(rawInventory.map(mapInventoryItem));

            if (!skipVersionUpdate) {
                const newVersion = await updateSystemVersion('inventory_version');
                if (newVersion) {
                    localStorage.setItem(versionKey, newVersion);
                }
            }
        } catch (e) {
            console.error('Error updating local inventory cache:', e);
        } finally {
            scheduleMutationGuardRelease();
        }
    }, [scheduleMutationGuardRelease]);

    const loadInventoryFromCacheOrRemote = useCallback(async (
        currentInventoryVersion?: string,
        force: boolean = false
    ) => {
        const cacheKey = getInventoryCacheKey();
        const versionKey = getInventoryVersionCacheKey();
        const fetchedAtKey = getInventoryFetchedAtCacheKey();
        const cachedInventory = localStorage.getItem(cacheKey);
        const cachedInventoryVersion = localStorage.getItem(versionKey);
        const cachedFetchedAt = Number(localStorage.getItem(fetchedAtKey) || '0');
        const isCacheWithinTtl = cachedFetchedAt > 0 && (Date.now() - cachedFetchedAt) < INVENTORY_CACHE_TTL_MS;

        let inventoryData: any[] | null = null;
        let useCache = false;

        if (!force && isMutatingInventoryCache.current && cachedInventory) {
            try {
                inventoryData = JSON.parse(cachedInventory);
                useCache = true;
                console.log('🚀 Master Data: Using cached inventory (Mutation in progress)');
            } catch {
                useCache = false;
            }
        } else if (
            !force &&
            cachedInventory &&
            cachedInventoryVersion &&
            currentInventoryVersion &&
            cachedInventoryVersion === currentInventoryVersion &&
            isCacheWithinTtl
        ) {
            try {
                inventoryData = JSON.parse(cachedInventory);
                useCache = true;
                console.log('🚀 Master Data: Using cached inventory', currentInventoryVersion);
            } catch {
                console.warn('⚠️ Master Data: Inventory Cache corrupted');
                useCache = false;
            }
        }

        if (!useCache) {
            console.log(`📡 Master Data: Fetching inventory_items...${force ? ' (forced)' : ''}`);
            const { data, error } = await supabase
                .from('inventory_items')
                .select('*')
                .order('name', { ascending: true });
            
            if (error) throw error;
            inventoryData = data || [];

            try {
                localStorage.setItem(cacheKey, JSON.stringify(inventoryData));
                localStorage.setItem(fetchedAtKey, String(Date.now()));
                if (currentInventoryVersion) {
                    localStorage.setItem(versionKey, currentInventoryVersion);
                }
            } catch (storageErr) {
                console.warn('⚠️ Master Data: Failed to persist inventory cache', storageErr);
            }
        }

        if (inventoryData) {
            setInventoryItems(inventoryData.map(mapInventoryItem));
        }
    }, []);

    const refreshInventory = useCallback(async (force: boolean = true) => {
        if (isRefreshingRef.current) return;
        isRefreshingRef.current = true;
        setIsInventoryRefreshing(true);
        try {
            const versions = await checkAndHealVersions(['inventory_version']);
            await loadInventoryFromCacheOrRemote(versions.inventory_version, force);
        } catch (err) {
            console.error('Failed to refresh inventory:', err);
        } finally {
            isRefreshingRef.current = false;
            setIsInventoryRefreshing(false);
        }
    }, [loadInventoryFromCacheOrRemote]);

    const addInventoryItem = useCallback(async (item: any | any[]): Promise<boolean> => {
        try {
            const { data, error } = await supabase.from('inventory_items').insert(item).select();
            if (error) throw error;
            await updateInventoryLocalCache('ADD', data);
            return true;
        } catch (err: any) {
            console.error('addInventoryItem error:', err);
            return false;
        }
    }, [updateInventoryLocalCache]);

    const updateInventoryItem = useCallback(async (item: any): Promise<boolean> => {
        try {
            const { id, ...payload } = item;
            const { data, error } = await supabase.from('inventory_items').update(payload).eq('id', id).select().single();
            if (error) throw error;
            await updateInventoryLocalCache('UPDATE', data);
            return true;
        } catch (err: any) {
            console.error('updateInventoryItem error:', err);
            return false;
        }
    }, [updateInventoryLocalCache]);

    const deleteInventoryItem = useCallback(async (id: string): Promise<boolean> => {
        try {
            const { error } = await supabase.from('inventory_items').delete().eq('id', id);
            if (error) throw error;
            await updateInventoryLocalCache('DELETE', id);
            return true;
        } catch (err: any) {
            console.error('deleteInventoryItem error:', err);
            return false;
        }
    }, [updateInventoryLocalCache]);

    const batchUpdateInventoryItems = useCallback(async (ids: string[], payload: any): Promise<boolean> => {
        try {
            const { error } = await supabase.from('inventory_items').update(payload).in('id', ids);
            if (error) throw error;
            await updateInventoryLocalCache('BATCH_UPDATE', { ids, data: payload });
            return true;
        } catch (err: any) {
            console.error('batchUpdateInventoryItems error:', err);
            return false;
        }
    }, [updateInventoryLocalCache]);

    const updateInventoryStock = useCallback(async (id: string, newQuantity: number): Promise<boolean> => {
        try {
            const { data, error } = await supabase.from('inventory_items').update({ quantity: newQuantity }).eq('id', id).select().single();
            if (error) throw error;
            await updateInventoryLocalCache('UPDATE', data);
            return true;
        } catch (err: any) {
            console.error('updateInventoryStock error:', err);
            return false;
        }
    }, [updateInventoryLocalCache]);

    return {
        inventoryItems,
        setInventoryItems,
        isInventoryRefreshing,
        isMutatingInventoryCache,
        updateInventoryLocalCache,
        loadInventoryFromCacheOrRemote,
        refreshInventory,
        addInventoryItem,
        updateInventoryItem,
        deleteInventoryItem,
        batchUpdateInventoryItems,
        updateInventoryStock
    };
};
