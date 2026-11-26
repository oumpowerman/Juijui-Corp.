import { useMasterDataContext } from '../context/MasterDataContext';

export const useMasterData = () => {
    const {
        masterOptions,
        annualHolidays,
        calendarExceptions,
        inventoryItems,
        channels,
        isLoading,
        isInventoryRefreshing,
        fetchMasterOptions,
        fetchChannels,
        refreshInventory,
        addMasterOption,
        updateMasterOption,
        deleteMasterOption,
        saveMasterOptionsBulk,
        handleAddChannel,
        handleUpdateChannel,
        handleDeleteChannel,
        addInventoryItem,
        updateInventoryItem,
        deleteInventoryItem,
        batchUpdateInventoryItems,
        updateInventoryStock,
        seedDefaults
    } = useMasterDataContext();

    return {
        masterOptions,
        annualHolidays,
        calendarExceptions,
        inventoryItems,
        channels,
        isLoading,
        isInventoryRefreshing,
        fetchMasterOptions,
        fetchChannels,
        refreshInventory,
        addMasterOption,
        updateMasterOption,
        deleteMasterOption,
        saveMasterOptionsBulk,
        handleAddChannel,
        handleUpdateChannel,
        handleDeleteChannel,
        addInventoryItem,
        updateInventoryItem,
        deleteInventoryItem,
        batchUpdateInventoryItems,
        updateInventoryStock,
        seedDefaults
    };
};
