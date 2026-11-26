
import React, { useState } from 'react';
import { Task, User, MasterOption, Script, Channel } from '../../types';
import GeneralTaskInputs from './GeneralTaskInputs';
import ScriptEditor from '../script/ScriptEditor';
import { useScripts } from '../../hooks/useScripts';
import { Loader2 } from 'lucide-react';
import { useGlobalDialog } from '../../context/GlobalDialogContext';

interface GeneralTaskFormProps {
    initialData?: Task | null;
    selectedDate?: Date | null;
    users: User[];
    masterOptions: MasterOption[];
    currentUser?: User; 
    onSave: (task: Task) => void;
    onDelete?: (taskId: string) => Promise<boolean | void> | boolean | void;
    onClose: () => void;
    projects?: Task[]; 
    channels?: Channel[]; // Add optional channels prop
    onOpenTask?: (task: Task, currentViewMode?: string) => void;
}

const GeneralTaskForm: React.FC<GeneralTaskFormProps> = (props) => {
    const { showAlert } = useGlobalDialog();
    // State for Overlay Mode
    const [editorScript, setEditorScript] = useState<Script | null>(null);
    const [isLoadingScript, setIsLoadingScript] = useState(false);
    
    // Script Hook for Fetching
    const { getScriptById, updateScript, generateScriptWithAI } = useScripts(props.currentUser || { id: '', name: '', role: 'MEMBER' } as User);

    // --- Actions ---

    // 1. Open Editor (Called from Inputs when "Open Script" is clicked)
    const handleOpenEditor = async (scriptId: string) => {
        setIsLoadingScript(true);
        try {
            const script = await getScriptById(scriptId);
            if (script) {
                setEditorScript(script);
            } else {
                showAlert("ไม่สามารถโหลดข้อมูลสคริปต์ได้", "ข้อผิดพลาด");
            }
        } catch (error) {
            console.error(error);
            showAlert("เกิดข้อผิดพลาดในการโหลดสคริปต์", "ข้อผิดพลาด");
        } finally {
            setIsLoadingScript(false);
        }
    };

    // 2. Close Editor (Return to Form)
    const handleCloseEditor = () => {
        setEditorScript(null);
    };

    // --- RENDER ---
    const showEditor = editorScript && props.currentUser;

    return (
        <div className="relative h-full w-full overflow-hidden">
            {/* Form Mode */}
            <div className={`h-full w-full ${showEditor || isLoadingScript ? 'hidden' : ''}`}>
                <GeneralTaskInputs 
                    {...props}
                    onEditScript={handleOpenEditor}
                    onOpenTask={props.onOpenTask}
                />
            </div>

            {/* Loading Overlay */}
            {isLoadingScript && (
                <div className="h-full flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm z-[60]">
                    <Loader2 className="w-10 h-10 animate-spin text-indigo-600 mb-4" />
                    <p className="text-gray-500 font-bold">กำลังโหลดสคริปต์...</p>
                </div>
            )}

            {/* Editor Overlay Mode */}
            {showEditor && (
                <div className="absolute inset-0 z-50 bg-white animate-in zoom-in-95 duration-200">
                    <ScriptEditor 
                        script={editorScript}
                        users={props.users}
                        channels={props.channels || []} // Pass channels (fallback to empty)
                        masterOptions={props.masterOptions}
                        currentUser={props.currentUser!}
                        onClose={handleCloseEditor}
                        onSave={updateScript}
                        onGenerateAI={async (prompt, type) => {
                            const result = await generateScriptWithAI(prompt, type);
                            return result ?? null;
                        }}
                        onPromote={() => {}} // General Tasks usually don't promote to content directly here
                    />
                </div>
            )}
        </div>
    );
};

export default GeneralTaskForm;
