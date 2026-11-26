
import React, { createContext, useContext, useState, useCallback } from 'react';
import type { DeleteTaskReasonPrompt } from '../components/task/DeleteTaskReasonModal';

type DialogType = 'alert' | 'confirm' | 'success' | 'error' | 'prompt';

interface DialogState {
    isOpen: boolean;
    type: DialogType;
    title?: string;
    message: string;
    defaultValue?: string;
    isDanger?: boolean;
    isCelebrate?: boolean;
    onConfirm?: (value?: string) => void;
    onCancel?: () => void;
}

interface DeleteTaskDialogState {
    isOpen: boolean;
    prompt: DeleteTaskReasonPrompt | null;
    onConfirm?: (reason: string) => void;
    onCancel?: () => void;
}

interface GlobalDialogContextType {
    dialogState: DialogState;
    deleteTaskDialogState: DeleteTaskDialogState;
    isLoading: boolean;
    loadingMessage?: string;
    showAlert: (message: string, title?: string) => Promise<void>;
    showSuccess: (message: string, title?: string, isCelebrate?: boolean) => Promise<void>;
    showConfirm: (message: string, title?: string, isDanger?: boolean) => Promise<boolean>;
    showPrompt: (message: string, defaultValue?: string, title?: string) => Promise<string | null>;
    showDeleteTaskReason: (prompt: DeleteTaskReasonPrompt) => Promise<string | null>;
    showLoading: (message?: string) => void;
    hideLoading: () => void;
    closeDialog: () => void;
}

const GlobalDialogContext = createContext<GlobalDialogContextType | undefined>(undefined);

export const GlobalDialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [dialogState, setDialogState] = useState<DialogState>({
        isOpen: false,
        type: 'alert',
        message: '',
    });
    const [deleteTaskDialogState, setDeleteTaskDialogState] = useState<DeleteTaskDialogState>({
        isOpen: false,
        prompt: null,
    });
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState<string | undefined>(undefined);

    const closeDialog = useCallback(() => {
        setDialogState(prev => ({ ...prev, isOpen: false }));
    }, []);

    const showLoading = useCallback((message?: string) => {
        setLoadingMessage(message);
        setIsLoading(true);
    }, []);

    const hideLoading = useCallback(() => {
        setIsLoading(false);
        setLoadingMessage(undefined);
    }, []);

    const showAlert = useCallback((message: string, title?: string) => {
        return new Promise<void>((resolve) => {
            setDialogState({
                isOpen: true,
                type: 'alert',
                title: title || 'แจ้งเตือน',
                message,
                onConfirm: () => {
                    resolve();
                    setDialogState(prev => ({ ...prev, isOpen: false }));
                },
            });
        });
    }, []);

    const showSuccess = useCallback((message: string, title?: string, isCelebrate?: boolean) => {
        return new Promise<void>((resolve) => {
            setDialogState({
                isOpen: true,
                type: 'success',
                title: title || 'สำเร็จ',
                message,
                isCelebrate: isCelebrate ?? false,
                onConfirm: () => {
                    resolve();
                    setDialogState(prev => ({ ...prev, isOpen: false }));
                },
            });
        });
    }, []);

    const showConfirm = useCallback((message: string, title?: string, isDanger?: boolean) => {
        return new Promise<boolean>((resolve) => {
            setDialogState({
                isOpen: true,
                type: 'confirm',
                title: title || 'ยืนยันการทำรายการ?',
                message,
                isDanger,
                onConfirm: () => {
                    resolve(true);
                    setDialogState(prev => ({ ...prev, isOpen: false }));
                },
                onCancel: () => {
                    resolve(false);
                    setDialogState(prev => ({ ...prev, isOpen: false }));
                },
            });
        });
    }, []);

    const showPrompt = useCallback((message: string, defaultValue?: string, title?: string) => {
        return new Promise<string | null>((resolve) => {
            setDialogState({
                isOpen: true,
                type: 'prompt',
                title: title || 'ระบุข้อมูล',
                message,
                defaultValue: defaultValue || '',
                onConfirm: (value) => {
                    resolve(value || null);
                    setDialogState(prev => ({ ...prev, isOpen: false }));
                },
                onCancel: () => {
                    resolve(null);
                    setDialogState(prev => ({ ...prev, isOpen: false }));
                },
            });
        });
    }, []);

    const showDeleteTaskReason = useCallback((prompt: DeleteTaskReasonPrompt) => {
        return new Promise<string | null>((resolve) => {
            setDeleteTaskDialogState({
                isOpen: true,
                prompt,
                onConfirm: (reason: string) => {
                    resolve(reason);
                    setDeleteTaskDialogState(prev => ({ ...prev, isOpen: false }));
                },
                onCancel: () => {
                    resolve(null);
                    setDeleteTaskDialogState(prev => ({ ...prev, isOpen: false }));
                },
            });
        });
    }, []);

    return (
        <GlobalDialogContext.Provider value={{ 
            dialogState,
            deleteTaskDialogState,
            isLoading, 
            loadingMessage,
            showAlert, 
            showSuccess,
            showConfirm, 
            showPrompt,
            showDeleteTaskReason,
            showLoading,
            hideLoading,
            closeDialog 
        }}>
            {children}
        </GlobalDialogContext.Provider>
    );
};

export const useGlobalDialog = () => {
    const context = useContext(GlobalDialogContext);
    if (!context) {
        throw new Error('useGlobalDialog must be used within a GlobalDialogProvider');
    }
    return context;
};
