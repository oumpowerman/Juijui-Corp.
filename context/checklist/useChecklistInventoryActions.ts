import { useCallback } from 'react';
import { supabase } from '../../lib/supabase';
import { InventoryItem } from '../../types';
import { useToast } from '../ToastContext';
import { useMasterData } from '../../hooks/useMasterData';
import { getOrgStoragePath } from '../../lib/tenantStorage';

export const useChecklistInventoryActions = () => {
    const { showToast } = useToast();
    const {
        addInventoryItem,
        updateInventoryItem,
        deleteInventoryItem
    } = useMasterData();

    const handleAddInventoryItem = useCallback(
        async (
            name: string,
            description: string,
            categoryId: string,
            imageFile?: File,
            assetGroup?: string
        ): Promise<boolean> => {
            try {
                let imageUrl: string | null = null;
                if (imageFile) {
                    const fileExt = imageFile.name.split('.').pop();
                    const storagePath = getOrgStoragePath(
                        `inventory/inventory-${Date.now()}.${fileExt}`
                    );
                    const { error: uploadError } = await supabase.storage
                        .from('avatars')
                        .upload(storagePath, imageFile);

                    if (uploadError) throw uploadError;
                    const { data: urlData } = supabase.storage
                        .from('avatars')
                        .getPublicUrl(storagePath);
                    imageUrl = urlData.publicUrl;
                }

                const ok = await addInventoryItem({
                    name,
                    description,
                    category_id: categoryId,
                    asset_group: assetGroup || null,
                    image_url: imageUrl,
                    condition: 'GOOD',
                    item_type: 'FIXED',
                    quantity: 1
                });

                if (!ok) {
                    throw new Error('ไม่สามารถบันทึกข้อมูลลงคลังอุปกรณ์ได้');
                }
                showToast('เพิ่มเข้าคลังอุปกรณ์แล้ว ✅', 'success');
                return true;
            } catch (err: any) {
                console.error('Add inventory error:', err);
                showToast('เพิ่มเข้าคลังไม่สำเร็จ: ' + (err?.message || 'เกิดข้อผิดพลาด'), 'error');
                return false;
            }
        },
        [addInventoryItem, showToast]
    );

    const handleUpdateInventoryItem = useCallback(
        async (
            id: string,
            updates: Partial<InventoryItem>,
            imageFile?: File
        ): Promise<boolean> => {
            try {
                let imageUrl = updates.imageUrl;
                if (imageFile) {
                    const fileExt = imageFile.name.split('.').pop();
                    const storagePath = getOrgStoragePath(
                        `inventory/inventory-${Date.now()}.${fileExt}`
                    );
                    const { error: uploadError } = await supabase.storage
                        .from('avatars')
                        .upload(storagePath, imageFile);
                    if (uploadError) throw uploadError;
                    const { data: urlData } = supabase.storage
                        .from('avatars')
                        .getPublicUrl(storagePath);
                    imageUrl = urlData.publicUrl;
                }

                const payload: any = {
                    id,
                    name: updates.name,
                    description: updates.description,
                    category_id: updates.categoryId
                };
                if (imageUrl !== undefined) payload.image_url = imageUrl;
                if (updates.assetGroup !== undefined) payload.asset_group = updates.assetGroup;

                const ok = await updateInventoryItem(payload);
                if (!ok) {
                    throw new Error('ไม่สามารถอัปเดตข้อมูลในคลังอุปกรณ์ได้');
                }
                showToast('แก้ไขข้อมูลเรียบร้อย ✅', 'success');
                return true;
            } catch (err: any) {
                console.error('Update inventory error:', err);
                showToast('แก้ไขไม่สำเร็จ: ' + (err?.message || 'เกิดข้อผิดพลาด'), 'error');
                return false;
            }
        },
        [updateInventoryItem, showToast]
    );

    const handleDeleteInventoryItem = useCallback(
        async (id: string): Promise<boolean> => {
            try {
                const ok = await deleteInventoryItem(id);
                if (!ok) {
                    throw new Error('ไม่สามารถลบรายการออกจากคลังได้');
                }
                showToast('ลบจากคลังแล้ว', 'info');
                return true;
            } catch (err: any) {
                console.error('Delete inventory error:', err);
                showToast('ลบไม่สำเร็จ: ' + (err?.message || 'เกิดข้อผิดพลาด'), 'error');
                return false;
            }
        },
        [deleteInventoryItem, showToast]
    );

    return {
        handleAddInventoryItem,
        handleUpdateInventoryItem,
        handleDeleteInventoryItem
    };
};
