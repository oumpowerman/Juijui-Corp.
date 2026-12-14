import { ProjectExpenseType } from '../types/project';

export interface WorkspacePhasePack {
    key: string;
    label: string;
    subtitle: string;
    accentClass: string;
    phases: readonly string[];
}

export const WORKSPACE_PHASE_PACKS: readonly WorkspacePhasePack[] = [
    {
        key: 'BOARDGAME_PACKAGING',
        label: 'บอร์ดเกม / งานพิมพ์ & แพ็กเกจจิ้ง',
        subtitle: 'เหมาะกับบอร์ดเกม การ์ด กล่อง และสิ่งพิมพ์โรงงาน',
        accentClass: 'bg-violet-50/70 border-violet-200/80 text-violet-900',
        phases: [
            '01. คอนเซปต์ กติกา & โครงสร้าง (Concept & Die-cut)',
            '02. ออกแบบ Artwork & Mockup ปรู๊ฟสี',
            '03. สั่งผลิตโรงพิมพ์ & ตรวจ QC ล็อตจริง',
            '04. แพ็กสินค้า เปิดพรีออเดอร์ & จัดส่ง',
        ],
    },
    {
        key: 'MERCHANDISE',
        label: 'สินค้าแบรนด์ & Merchandise',
        subtitle: 'เหมาะกับเสื้อผ้า กระเป๋า แก้ว ของที่ระลึกและสินค้าแบรนด์',
        accentClass: 'bg-pink-50/75 border-pink-200/80 text-rose-900',
        phases: [
            '01. ออกแบบ & สเปกสินค้า (Design & Tech Pack)',
            '02. ขึ้นตัวอย่างสินค้า (Golden Sample & แก้แบบ)',
            '03. ผลิตล็อตจริง & ตรวจ QC โรงงาน',
            '04. ถ่ายภาพสินค้า เข้าคลัง & เปิดขาย',
        ],
    },
    {
        key: 'SKINCARE_FOOD',
        label: 'สกินแคร์ / อาหาร & ขอ อย.',
        subtitle: 'เหมาะกับสินค้าที่มีสูตร ทดสอบ และจดแจ้ง อย.',
        accentClass: 'bg-emerald-50/70 border-emerald-200/80 text-emerald-900',
        phases: [
            '01. R&D พัฒนาสูตร & เทสตัวอย่าง',
            '02. จดแจ้ง อย. & ออกแบบฉลาก/กล่อง',
            '03. ผลิต บรรจุภัณฑ์ & ตรวจรับล็อต',
            '04. โปรโมทเปิดตัว & กระจายสินค้า',
        ],
    },
    {
        key: 'WEB_APP_ECOM',
        label: 'เว็บไซต์ / แอป & E-Commerce',
        subtitle: 'เหมาะกับโปรเจกต์ดิจิทัล เว็บขายของ และเกมออนไลน์',
        accentClass: 'bg-sky-50/75 border-sky-200/80 text-sky-900',
        phases: [
            '01. สรุปสเปก & ออกแบบ UX/UI',
            '02. พัฒนาระบบ & เชื่อมจ่ายเงิน',
            '03. QA ทดสอบมือถือ & แก้บั๊ก',
            '04. Launch เปิดใช้งาน & ยิงแอด',
        ],
    },
    {
        key: 'EVENT_CAMPAIGN',
        label: 'อีเวนต์ / ป๊อปอัป & แคมเปญออฟไลน์',
        subtitle: 'เหมาะกับบูธ ป๊อปอัปสโตร์ และงานเปิดตัวสินค้า',
        accentClass: 'bg-amber-50/75 border-amber-200/80 text-amber-900',
        phases: [
            '01. คอนเซปต์ สถานที่ & ดีลซัพพลายเออร์',
            '02. ผลิตสื่อ บูธ & ของแจกหน้างาน',
            '03. ซ้อมรันคิว ติดตั้ง & วันงานจริง',
            '04. เก็บงาน สรุปยอด & ทำคอนเทนต์ย้อนหลัง',
        ],
    },
] as const;

export interface WorkspaceExpenseQuickPreset {
    key: string;
    label: string;
    title: string;
    category: string;
    expenseType: ProjectExpenseType;
}

export const WORKSPACE_EXPENSE_QUICK_PRESETS: readonly WorkspaceExpenseQuickPreset[] = [
    {
        key: 'DEPOSIT_50',
        label: '+ มัดจำผลิต 50%',
        title: 'มัดจำผลิตล็อตแรก 50%',
        category: 'PRODUCTION',
        expenseType: 'COMMITTED',
    },
    {
        key: 'PROTOTYPE_SAMPLE',
        label: '+ ค่าตัวอย่าง / ปรู๊ฟสี',
        title: 'ค่าทำตัวอย่างสินค้า / ปรู๊ฟสีโรงพิมพ์',
        category: 'SAMPLING',
        expenseType: 'PAID',
    },
    {
        key: 'DESIGN_ARTWORK',
        label: '+ ค่าออกแบบ / Artwork',
        title: 'ค่าออกแบบกราฟิกและไฟล์แพ็กเกจจิ้ง',
        category: 'DESIGN',
        expenseType: 'PAID',
    },
    {
        key: 'COMPLIANCE_FDA',
        label: '+ ค่าจดแจ้ง อย. / แล็บ',
        title: 'ค่าจดแจ้ง อย. และทดสอบมาตรฐานสินค้า',
        category: 'COMPLIANCE',
        expenseType: 'PLANNED',
    },
    {
        key: 'SHIPPING_IMPORT',
        label: '+ ค่าขนส่ง / นำเข้า',
        title: 'ค่าขนส่งสินค้าและนำเข้าคลัง',
        category: 'LOGISTICS',
        expenseType: 'PLANNED',
    },
    {
        key: 'LAUNCH_ADS',
        label: '+ งบโปรโมท / ยิงแอด',
        title: 'งบโฆษณาและคอนเทนต์เปิดตัวสินค้า',
        category: 'MARKETING',
        expenseType: 'PLANNED',
    },
] as const;
