import { ProjectCategoryKey, ProjectTemplate } from '../types/project';
import { ProjectWorkstream } from '../types/task';

export interface ProjectChecklistPreset {
    id: string;
    label: string;
    workstream: ProjectWorkstream;
    items: readonly string[];
    isCustom?: boolean;
    masterOptionId?: string;
}

export interface ProjectSpecTemplateField {
    label: string;
    placeholder: string;
    group: string;
}

export interface ProjectSpecStarterPack {
    id: string;
    label: string;
    categoryHint: ProjectCategoryKey;
    description: string;
    fields: readonly ProjectSpecTemplateField[];
}

export const PROJECT_SPEC_STARTER_PACKS: readonly ProjectSpecStarterPack[] = [
    {
        id: 'spec-merch',
        label: 'สินค้าแบรนด์ & Merchandise',
        categoryHint: 'MERCHANDISE',
        description: 'SKU, MOQ, ต้นทุน, ราคาขาย, โรงงาน และ Lead Time',
        fields: [
            { label: 'รหัสสินค้า (SKU)', placeholder: 'เช่น MERCH-TOTE-001', group: 'ข้อมูลสินค้า' },
            { label: 'จำนวนสั่งผลิต (MOQ / Lot)', placeholder: 'เช่น 500 ชิ้น', group: 'การผลิต' },
            { label: 'วัสดุ & สเปกหลัก', placeholder: 'เช่น ผ้าแคนวาส 14oz สกรีน 3 สี', group: 'ข้อมูลสินค้า' },
            { label: 'ต้นทุนต่อชิ้น (Unit Cost)', placeholder: 'เช่น 145 บาท', group: 'ราคา & ต้นทุน' },
            { label: 'ราคาขายปลีกแนะนำ (RRP)', placeholder: 'เช่น 490 บาท', group: 'ราคา & ต้นทุน' },
            { label: 'โรงงาน / ซัพพลายเออร์หลัก', placeholder: 'ชื่อโรงงานหรือผู้ติดต่อ', group: 'การผลิต' },
            { label: 'ระยะเวลาผลิต (Lead Time)', placeholder: 'เช่น 21 วันหลังอนุมัติตัวอย่าง', group: 'การผลิต' },
        ],
    },
    {
        id: 'spec-packaging',
        label: 'แพ็กเกจจิ้ง & งานพิมพ์',
        categoryHint: 'PACKAGING',
        description: 'ขนาดกล่อง, กระดาษ, เทคนิคพิมพ์, Pantone และโรงพิมพ์',
        fields: [
            { label: 'ขนาดสำเร็จ (กว้าง × ยาว × สูง)', placeholder: 'เช่น 12 × 8 × 18 ซม.', group: 'สเปกโครงสร้าง' },
            { label: 'ประเภทกระดาษ / วัสดุ', placeholder: 'เช่น อาร์ตการ์ด 350 แกรม', group: 'สเปกโครงสร้าง' },
            { label: 'ระบบสี & รหัส Pantone', placeholder: 'เช่น CMYK + Pantone 219C', group: 'งานพิมพ์' },
            { label: 'เทคนิคพิเศษ (Finishing)', placeholder: 'เช่น เคลือบด้าน + ปั๊มฟอยล์ทอง + Spot UV', group: 'งานพิมพ์' },
            { label: 'จำนวนพิมพ์ & ต้นทุนต่อใบ', placeholder: 'เช่น 3,000 ใบ · 18.50 บาท/ใบ', group: 'การผลิต' },
            { label: 'โรงพิมพ์ & วันนัดปรู๊ฟสี', placeholder: 'ชื่อโรงพิมพ์ / วันที่ดูสีหน้าแท่น', group: 'การผลิต' },
        ],
    },
    {
        id: 'spec-skincare-fda',
        label: 'สกินแคร์ / อาหาร & ขอ อย.',
        categoryHint: 'SKINCARE_FOOD',
        description: 'รหัสสูตร, เลขจดแจ้ง อย., ปริมาณบรรจุ, Shelf Life และโรงงาน OEM',
        fields: [
            { label: 'รหัสสูตร / Version ล่าสุด', placeholder: 'เช่น SERUM-V3.2-FINAL', group: 'สูตร & R&D' },
            { label: 'เลขที่ใบรับจดแจ้ง / อย.', placeholder: 'เช่น 10-1-68000XXXXX', group: 'เอกสารกำกับ' },
            { label: 'ปริมาณสุทธิ & บรรจุภัณฑ์', placeholder: 'เช่น 30 ml · ขวดดรอปเปอร์แก้วฝ้า', group: 'สูตร & R&D' },
            { label: 'อายุสินค้า (Shelf Life / PAO)', placeholder: 'เช่น 24 เดือน (หลังเปิด 12M)', group: 'เอกสารกำกับ' },
            { label: 'โรงงาน OEM & มาตรฐาน', placeholder: 'เช่น GMP / ISO22716', group: 'การผลิต' },
            { label: 'MOQ และต้นทุนต่อขวด', placeholder: 'เช่น 1,000 ขวด · 92 บาท/ขวด', group: 'การผลิต' },
        ],
    },
    {
        id: 'spec-ecom-import',
        label: 'คลังสินค้า / นำเข้า & E-Commerce',
        categoryHint: 'ECOMMERCE_IMPORT',
        description: 'ช่องทางขาย, Incoterms, HS Code, คลัง Fulfillment และบาร์โค้ด',
        fields: [
            { label: 'ช่องทางขายหลัก', placeholder: 'เช่น Shopee, Lazada, TikTok Shop, Line OA', group: 'ช่องทางขาย' },
            { label: 'Barcode / EAN-13', placeholder: 'เช่น 885XXXXXXXXXX', group: 'คลังสินค้า' },
            { label: 'เงื่อนไขนำเข้า / Freight', placeholder: 'เช่น FOB Shenzhen · ทางเรือ 14 วัน', group: 'นำเข้า' },
            { label: 'HS Code / อัตราภาษีนำเข้า', placeholder: 'เช่น 3926.90 · 10%', group: 'นำเข้า' },
            { label: 'คลังจัดเก็บ & Packing Size', placeholder: 'เช่น คลังบางนา · ลังละ 24 ชิ้น', group: 'คลังสินค้า' },
            { label: 'Safety Stock ขั้นต่ำ', placeholder: 'เช่น 200 ชิ้น', group: 'คลังสินค้า' },
        ],
    },
    {
        id: 'spec-event-popup',
        label: 'อีเวนต์ / ป๊อปอัป & ออฟไลน์',
        categoryHint: 'EVENT',
        description: 'สถานที่, ขนาดบูธ, วันที่ Setup, เป้าหมายผู้เข้าร่วม และ Vendor',
        fields: [
            { label: 'สถานที่จัดงาน & โซน', placeholder: 'เช่น Siam Center ชั้น G โซน Atrium', group: 'สถานที่' },
            { label: 'ขนาดพื้นที่ / บูธ', placeholder: 'เช่น 6 × 4 เมตร (สูงไม่เกิน 3 ม.)', group: 'สถานที่' },
            { label: 'วัน-เวลา Setup & รื้อถอน', placeholder: 'เช่น Setup 22:00–05:00 น.', group: 'หน้างาน' },
            { label: 'เป้าหมายยอดขาย / ผู้เข้าร่วม', placeholder: 'เช่น 1,500 คน / วัน', group: 'เป้าหมาย' },
            { label: 'ผู้รับเหมาผลิตบูธ (Contractor)', placeholder: 'ชื่อบริษัท + เบอร์ติดต่อหน้างาน', group: 'หน้างาน' },
            { label: 'ระบบชำระเงินหน้างาน (POS)', placeholder: 'เช่น POS 2 เครื่อง + QR ร้านค้า', group: 'หน้างาน' },
        ],
    },
    {
        id: 'spec-web-game',
        label: 'เว็บ / แอป & เกมออนไลน์',
        categoryHint: 'WEB_GAME',
        description: 'Production URL, Staging, Payment Gateway, Platform และ Analytics',
        fields: [
            { label: 'Production Domain / URL', placeholder: 'เช่น https://play.yourgame.com', group: 'ระบบ' },
            { label: 'Staging / Test Link', placeholder: 'เช่น https://staging.yourgame.com', group: 'ระบบ' },
            { label: 'Payment Gateway', placeholder: 'เช่น Omise PromptPay + Stripe Card', group: 'การชำระเงิน' },
            { label: 'Target Devices / Platforms', placeholder: 'เช่น iOS Safari, Android Chrome, Desktop', group: 'ระบบ' },
            { label: 'Pixel & Analytics IDs', placeholder: 'เช่น GA4, Meta Pixel, TikTok Pixel', group: 'การตลาด' },
        ],
    },
] as const;

export const PROJECT_CHECKLIST_PRESETS: readonly ProjectChecklistPreset[] = [
    {
        id: 'preset-golden-sample',
        label: 'ตรวจตัวอย่างสินค้า (Golden Sample)',
        workstream: 'SOURCING_VENDOR',
        items: [
            'ตรวจขนาด น้ำหนัก และความหนาของวัสดุตรงตาม Tech Pack',
            'เทียบสีจริงกับรหัส Pantone ภายใต้แสงธรรมชาติและไฟห้อง',
            'ตรวจความเรียบร้อยของรอยเย็บ/รอยประกอบ/สกรีน ไม่มีคราบหรือเบี้ยว',
            'ทดสอบการใช้งานจริงและการทนทาน (ซัก/ตก/เปิด-ปิดซ้ำ)',
            'เซ็นอนุมัติและเก็บ Golden Sample 1 ชิ้นไว้เทียบตอนตรวจ QC ล็อตจริง',
        ],
    },
    {
        id: 'preset-diecut-colorproof',
        label: 'ตรวจ Die-cut & ปรู๊ฟสีโรงพิมพ์',
        workstream: 'PACKAGING_PRINT',
        items: [
            'ตั้งโหมดสี CMYK, ความละเอียด >= 300 DPI และ Create Outline ฟอนต์ครบ',
            'เผื่อระยะตัดตก (Bleed 3 มม.) และระยะปลอดภัยตัวหนังสือไม่ชิดขอบพับ',
            'พิมพ์ Mockup 1:1 พับลองสวมสินค้าจริง เช็กรอยพับและฝาล็อกไม่แน่น/หลวม',
            'ตรวจข้อมูลบังคับบนฉลาก (ส่วนประกอบ, วิธีใช้, วันผลิต/หมดอายุ, บาร์โค้ดสแกนติด)',
            'ตรวจสี Digital Proof / หน้าแท่นพิมพ์และเซ็นอนุมัติก่อนเดินเครื่อง',
        ],
    },
    {
        id: 'preset-mass-qc',
        label: 'ตรวจ QC ล็อตผลิตจริง (Mass Lot)',
        workstream: 'PRODUCTION_QC',
        items: [
            'สุ่มตรวจจำนวนตามเกณฑ์ AQL เทียบกับ Golden Sample ทุกจุดสำคัญ',
            'เช็กจำนวนครบตามใบสั่งซื้อ (PO) และไม่ปนของมีตำหนิ (Defect)',
            'ตรวจสติกเกอร์ Lot No., MFG/EXP และบาร์โค้ดติดตรงตำแหน่งครบทุกกล่อง',
            'ตรวจการแพ็กกล่องใน (Inner) และกล่องนอก (Master Carton) กันกระแทกแน่นหนา',
            'ถ่ายรูป/วิดีโอหลักฐาน QC ก่อนโอนยอดปิดงานโรงงาน',
        ],
    },
    {
        id: 'preset-fda-compliance',
        label: 'เช็กลิสต์เอกสารจดแจ้ง อย. & ฉลาก',
        workstream: 'COMPLIANCE_FDA',
        items: [
            'ตรวจเอกสารสูตรส่วนประกอบครบ 100% (INCI Name + % สัดส่วน) จากโรงงาน',
            'เช็กผลทดสอบความคงตัว (Stability Test) และ Micro Test ของสูตร',
            'ตรวจคำเคลมบนกล่องและโฆษณาไม่เข้าข่ายโอ้อวดเกินจริงตามเกณฑ์ อย.',
            'ยื่นจดแจ้งและตรวจสอบเลขที่ใบรับจดแจ้งตรงกับชื่อสินค้าและโรงงานผู้ผลิต',
            'อัปเดตเลข อย. ลงไฟล์ Artwork สุดท้ายก่อนสั่งพิมพ์',
        ],
    },
    {
        id: 'preset-ecom-warehouse',
        label: 'รับของเข้าคลัง & เปิดขาย E-Commerce',
        workstream: 'LOGISTICS_ECOM',
        items: [
            'ตรวจนับสต็อกรับเข้าคลัง (Stock-In) ตรงตาม Packing List และแยกของชำรุด',
            'สร้าง SKU, บาร์โค้ด และตั้งค่า Safety Stock ในระบบคลัง/Fulfillment',
            'อัปโหลดรูปสินค้า, รายละเอียด, ขนาดพัสดุ และน้ำหนักจริงบน Shopee/Lazada/TikTok',
            'ทดสอบกดสั่งซื้อจริง 1 ออเดอร์ (เช็กค่าส่ง, ใบปะหน้า, และตัดสต็อกอัตโนมัติ)',
        ],
    },
    {
        id: 'preset-event-readiness',
        label: 'เช็กลิสต์ความพร้อมหน้างานอีเวนต์',
        workstream: 'EVENT_OFFLINE',
        items: [
            'ตรวจเอกสารอนุญาตเข้าพื้นที่ห้าง/สถานที่, ปลั๊กไฟ และบัตรผู้รับเหมา',
            'เช็กโครงสร้างบูธ, ไฟส่องสว่าง, ป้ายราคา และสินค้า Display ครบทุกมุม',
            'ทดสอบระบบ POS, เครื่องสแกนบาร์โค้ด, QR รับเงิน และเงินทอนสำรอง',
            'บรีฟสคริปต์ขาย, โปรโมชันหน้างาน และตารางกะพนักงานประจำบูธครบทุกคน',
        ],
    },
    {
        id: 'preset-mobile-qa',
        label: 'เทสเว็บเกมบนมือถือ',
        workstream: 'QA_PAYMENT',
        items: [
            'เปิดเล่นบน iOS Safari & Chrome Mobile ไม่มีเลย์เอาต์ล้นจอ',
            'เปิดเล่นบน Android Chrome และเช็กขนาดปุ่มสัมผัส (>= 44px)',
            'สร้างห้อง / จอยห้องด้วยลิงก์หรือรหัสห้องพร้อมกันหลายคนได้จริง',
            'ทดสอบเน็ตหลุดแล้ว Reconnect กลับเข้าตาเดิมไม่ค้าง',
            'เช็กความเร็วโหลดภาพ/เสียงบน 4G ไม่หน่วง',
        ],
    },
    {
        id: 'preset-payment-qa',
        label: 'เทสโฟลวการจ่ายเงิน',
        workstream: 'QA_PAYMENT',
        items: [
            'สแกน PromptPay QR และตรวจสอบอัปเดตสิทธิ์อัตโนมัติทันที',
            'ทดสอบตัดบัตรเครดิต/เดบิต (Success / Failed / Cancel)',
            'ตรวจสอบ Webhook บันทึกบิลซ้ำ (Idempotency) ไม่ตัดเงินเบิ้ล',
            'เช็กใบเสร็จ/อีเมลยืนยัน และสถานะสิทธิ์หลังรีเฟรชหน้าเว็บ',
            'ทดสอบเคสคืนเงินหรือหมดเวลาชำระ (Expired Session)',
        ],
    },
    {
        id: 'preset-brand-logo',
        label: 'ชุดส่งมอบโลโก้ & Brand',
        workstream: 'BRAND_DESIGN',
        items: [
            'ไฟล์โลโก้ SVG / PNG พื้นโปร่ง (แนวนอน + ไอคอนสี่เหลี่ยม)',
            'Favicon, App Icon และภาพ OpenGraph แชร์ลงแชท/โซเชียล',
            'โทนสีหลัก-รอง และฟอนต์ภาษาไทยสำหรับหน้าเกมและโฆษณา',
        ],
    },
    {
        id: 'preset-ads-launch',
        label: 'เช็กลิสต์พร้อมยิงโฆษณา',
        workstream: 'CONTENT_ADS',
        items: [
            'ติดตั้ง Meta Pixel / TikTok Pixel & UTM Tracking บนหน้าเว็บ',
            'เตรียมคลิป Hook 3 วินาที + ภาพนิ่ง 3 อัตราส่วน (9:16, 1:1, 4:5)',
            'ตรวจลิงก์ปลายทางบนมือถือเข้าหน้าขาย/หน้าเล่นได้ทันทีไม่ติดล็อก',
        ],
    },
] as const;

export const BUILT_IN_PROJECT_TEMPLATES: readonly ProjectTemplate[] = [
    {
        id: 'tpl-merch-production',
        name: 'สินค้าแบรนด์ & Merchandise (ตัวอย่าง–ผลิต–QC)',
        description: 'โครงสร้างผลิตสินค้าจริง 4 เฟส ครบตั้งแต่สรุป Tech Pack, สั่งและตรวจ Golden Sample, ผลิต Mass QC จนถึงส่งเข้าคลังและเปิดตัว',
        category: 'MERCHANDISE',
        industryGroup: 'PHYSICAL',
        recommendedSpecPackId: 'spec-merch',
        defaultColor: '#2DD4BF',
        isBuiltIn: true,
        phases: [
            {
                name: '01. Design & Tech Pack',
                targetOffsetDays: 4,
                tasks: [
                    {
                        title: 'สรุป Artwork, วัสดุ, ไซซ์ และ Pantone สเปกผลิต',
                        startOffsetDays: 0,
                        durationDays: 3,
                        priority: 'HIGH',
                        workstream: 'BRAND_DESIGN',
                    },
                    {
                        title: 'อนุมัติ Final Tech Pack & ส่งโรงงานตีราคา',
                        startOffsetDays: 3,
                        durationDays: 1,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'SOURCING_VENDOR',
                    },
                ],
            },
            {
                name: '02. Golden Sample & PO',
                targetOffsetDays: 12,
                tasks: [
                    {
                        title: 'สั่งขึ้นตัวอย่างและตรวจ Golden Sample เทียบสเปก',
                        startOffsetDays: 4,
                        durationDays: 6,
                        priority: 'HIGH',
                        dependsOnPrevTask: true,
                        workstream: 'SOURCING_VENDOR',
                        defaultChecklist: [
                            'ตรวจขนาด น้ำหนัก และวัสดุตรงตาม Tech Pack',
                            'เทียบสี Pantone และความคมชัดของงานสกรีน/ปัก',
                            'เซ็นอนุมัติและเก็บ Golden Sample ไว้เทียบตอน QC',
                        ],
                    },
                    {
                        title: 'ยืนยันใบเสนอราคา ออก PO และวางมัดจำผลิตล็อตจริง',
                        startOffsetDays: 10,
                        durationDays: 2,
                        priority: 'MEDIUM',
                        dependsOnPrevTask: true,
                        workstream: 'SOURCING_VENDOR',
                    },
                ],
            },
            {
                name: '03. Mass Production & QC',
                targetOffsetDays: 22,
                tasks: [
                    {
                        title: 'ติดตามไลน์ผลิตและสุ่มตรวจคุณภาพล็อตจริง (Mass QC)',
                        startOffsetDays: 16,
                        durationDays: 5,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'PRODUCTION_QC',
                        defaultChecklist: [
                            'สุ่มตรวจตามเกณฑ์ AQL เทียบกับ Golden Sample',
                            'เช็กจำนวนครบตาม PO และแยกของชำรุดออก',
                            'ตรวจการแพ็กกล่องและป้ายบาร์โค้ดครบทุกชิ้น',
                        ],
                    },
                ],
            },
            {
                name: '04. Shoot, Stock-In & Launch',
                targetOffsetDays: 27,
                tasks: [
                    {
                        title: 'ถ่าย Lookbook สินค้าและผลิตคอนเทนต์เปิดตัว',
                        startOffsetDays: 18,
                        durationDays: 5,
                        priority: 'HIGH',
                        workstream: 'CONTENT_ADS',
                    },
                    {
                        title: 'รับสินค้าเข้าคลังและเปิดขายพร้อมกันทุกช่องทาง',
                        startOffsetDays: 23,
                        durationDays: 4,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'LOGISTICS_ECOM',
                    },
                ],
            },
        ],
    },
    {
        id: 'tpl-packaging-print',
        name: 'แพ็กเกจจิ้ง & งานพิมพ์ (Die-cut–ปรู๊ฟสี–โรงพิมพ์)',
        description: 'แผนผลิตกล่อง ฉลาก และงานพิมพ์ 3 เฟส ครบตั้งแต่วัดขนาดวาง Die-cut, พับ Mockup 1:1, ดูสีปรู๊ฟหน้าแท่น จนถึงส่งมอบคลัง',
        category: 'PACKAGING',
        industryGroup: 'PHYSICAL',
        recommendedSpecPackId: 'spec-packaging',
        defaultColor: '#38BDF8',
        isBuiltIn: true,
        phases: [
            {
                name: '01. Dieline & Structural Mockup',
                targetOffsetDays: 5,
                tasks: [
                    {
                        title: 'วัดขนาดสินค้าจริงและขึ้นแบบ Die-cut + เลือกกระดาษ',
                        startOffsetDays: 0,
                        durationDays: 3,
                        priority: 'HIGH',
                        workstream: 'PACKAGING_PRINT',
                    },
                    {
                        title: 'พับ Mockup เปล่า 1:1 ทดลองใส่สินค้าและเช็กการรับน้ำหนัก',
                        startOffsetDays: 3,
                        durationDays: 2,
                        priority: 'HIGH',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'PACKAGING_PRINT',
                    },
                ],
            },
            {
                name: '02. Final Artwork & Color Proof',
                targetOffsetDays: 11,
                tasks: [
                    {
                        title: 'วางกราฟิก ฉลาก บาร์โค้ด และตรวจไฟล์ก่อนส่งโรงพิมพ์',
                        startOffsetDays: 5,
                        durationDays: 4,
                        priority: 'HIGH',
                        dependsOnPrevTask: true,
                        workstream: 'BRAND_DESIGN',
                        defaultChecklist: [
                            'โหมดสี CMYK, 300 DPI และ Create Outline ฟอนต์ครบ',
                            'เผื่อระยะตัดตก 3 มม. และตรวจบาร์โค้ดสแกนติดจริง',
                            'ตรวจตัวสะกด ส่วนประกอบ และเลข อย./ข้อมูลบริษัทครบ',
                        ],
                    },
                    {
                        title: 'ตรวจ Digital Proof / สีหน้าแท่นพิมพ์และเซ็นอนุมัติ',
                        startOffsetDays: 9,
                        durationDays: 2,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'PACKAGING_PRINT',
                    },
                ],
            },
            {
                name: '03. Printing, Finishing & Delivery',
                targetOffsetDays: 20,
                tasks: [
                    {
                        title: 'ผลิตงานพิมพ์ ปั๊มฟอยล์/เคลือบ และตรวจรับเข้าโรงงานบรรจุ',
                        startOffsetDays: 11,
                        durationDays: 9,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'PRODUCTION_QC',
                    },
                ],
            },
        ],
    },
    {
        id: 'tpl-skincare-food-fda',
        name: 'สกินแคร์ / อาหาร & ขอ อย. (R&D–สูตร–จดแจ้ง)',
        description: 'โครงสร้างพัฒนาผลิตภัณฑ์สุขภาพ/ความงาม/อาหาร 4 เฟส ตั้งแต่พัฒนาสูตรกับแล็บ ทดสอบ Stability ขอจดแจ้ง อย. จนถึงบรรจุผลิตจริง',
        category: 'SKINCARE_FOOD',
        industryGroup: 'PHYSICAL',
        recommendedSpecPackId: 'spec-skincare-fda',
        defaultColor: '#FB923C',
        isBuiltIn: true,
        phases: [
            {
                name: '01. R&D Formula & Lab Sample',
                targetOffsetDays: 10,
                tasks: [
                    {
                        title: 'บรีฟสูตร สารสกัด กลิ่น เนื้อสัมผัส และขึ้นตัวอย่างรอบ 1–2',
                        startOffsetDays: 0,
                        durationDays: 7,
                        priority: 'HIGH',
                        workstream: 'RD_FORMULA',
                    },
                    {
                        title: 'ทดสอบผู้ใช้กลุ่มตัวอย่าง & ล็อกสูตร Final Formula',
                        startOffsetDays: 7,
                        durationDays: 3,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'RD_FORMULA',
                    },
                ],
            },
            {
                name: '02. Stability & FDA Registration',
                targetOffsetDays: 22,
                tasks: [
                    {
                        title: 'ทดสอบ Stability / Micro Test และจัดเตรียมเอกสารยื่น อย.',
                        startOffsetDays: 10,
                        durationDays: 7,
                        priority: 'HIGH',
                        dependsOnPrevTask: true,
                        workstream: 'COMPLIANCE_FDA',
                        defaultChecklist: [
                            'ตรวจเอกสารส่วนประกอบ 100% (INCI Name + %)',
                            'เช็กผล Stability Test และบรรจุภัณฑ์ไม่รั่วซึม',
                            'ตรวจคำเคลมฉลากและโฆษณาไม่ผิดหลักเกณฑ์ อย.',
                        ],
                    },
                    {
                        title: 'ได้รับเลขที่ใบรับจดแจ้ง อย. และอนุมัติฉลากสมบูรณ์',
                        startOffsetDays: 17,
                        durationDays: 5,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'COMPLIANCE_FDA',
                    },
                ],
            },
            {
                name: '03. Packaging & OEM Filling',
                targetOffsetDays: 32,
                tasks: [
                    {
                        title: 'สั่งผลิตขวด/กล่องพร้อมเลข อย. และบรรจุล็อตผลิตจริงที่ OEM',
                        startOffsetDays: 20,
                        durationDays: 10,
                        priority: 'HIGH',
                        workstream: 'PACKAGING_PRINT',
                    },
                    {
                        title: 'ตรวจ QC ล็อตผลิตจริง, Lot No. และ MFG/EXP',
                        startOffsetDays: 29,
                        durationDays: 3,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'PRODUCTION_QC',
                    },
                ],
            },
            {
                name: '04. Campaign & Launch',
                targetOffsetDays: 38,
                tasks: [
                    {
                        title: 'ถ่ายรีวิวสินค้า เตรียม KOL/Ads และเปิดจำหน่ายล็อตแรก',
                        startOffsetDays: 31,
                        durationDays: 7,
                        priority: 'HIGH',
                        workstream: 'CONTENT_ADS',
                    },
                ],
            },
        ],
    },
    {
        id: 'tpl-ecom-import-stock',
        name: 'คลังสินค้า / นำเข้า & เปิดขาย E-Commerce',
        description: 'แผนนำเข้าสินค้า เคลียร์พิธีการ รับเข้าคลัง Fulfillment และเปิดขายบน Marketplace ครบ 3 เฟส',
        category: 'ECOMMERCE_IMPORT',
        industryGroup: 'PHYSICAL',
        recommendedSpecPackId: 'spec-ecom-import',
        defaultColor: '#34D399',
        isBuiltIn: true,
        phases: [
            {
                name: '01. Sourcing, PO & Freight Booking',
                targetOffsetDays: 7,
                tasks: [
                    {
                        title: 'สรุปต้นทุน Landed Cost, HS Code และสั่งซื้อสินค้า (PO)',
                        startOffsetDays: 0,
                        durationDays: 4,
                        priority: 'HIGH',
                        workstream: 'SOURCING_VENDOR',
                    },
                    {
                        title: 'จองเรือ/ขนส่ง & เตรียมเอกสาร Invoice / Packing List',
                        startOffsetDays: 4,
                        durationDays: 3,
                        priority: 'MEDIUM',
                        dependsOnPrevTask: true,
                        workstream: 'LOGISTICS_ECOM',
                    },
                ],
            },
            {
                name: '02. Customs, Stock-In & SKU Setup',
                targetOffsetDays: 18,
                tasks: [
                    {
                        title: 'เคลียร์สินค้า ตรวจนับรับเข้าคลัง และติดบาร์โค้ด SKU',
                        startOffsetDays: 12,
                        durationDays: 4,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'LOGISTICS_ECOM',
                        defaultChecklist: [
                            'ตรวจนับจำนวนจริงตรง Packing List และแยกของชำรุด',
                            'สร้าง SKU, บาร์โค้ด และตั้ง Safety Stock ในระบบคลัง',
                            'เช็กขนาดและน้ำหนักกล่องพัสดุสำหรับคิดค่าขนส่งจริง',
                        ],
                    },
                ],
            },
            {
                name: '03. Store Listing & Traffic Ads',
                targetOffsetDays: 23,
                tasks: [
                    {
                        title: 'ลงสินค้าบน Shopee / Lazada / TikTok Shop และเทสสั่งซื้อจริง',
                        startOffsetDays: 16,
                        durationDays: 4,
                        priority: 'HIGH',
                        dependsOnPrevTask: true,
                        workstream: 'LOGISTICS_ECOM',
                    },
                    {
                        title: 'เปิดแคมเปญยิงโฆษณา / Live เปิดตัวสินค้า',
                        startOffsetDays: 20,
                        durationDays: 3,
                        priority: 'HIGH',
                        isMilestone: true,
                        workstream: 'CONTENT_ADS',
                    },
                ],
            },
        ],
    },
    {
        id: 'tpl-event-popup',
        name: 'อีเวนต์ / ป๊อปอัป & แคมเปญออฟไลน์',
        description: 'แผนจัดบูธและงานอีเวนต์ 3 เฟส ตั้งแต่ขอพื้นที่ ออกแบบ 3D ก่อสร้าง เตรียม POS และสต็อก จนถึงวันเปิดงานและสรุปยอด',
        category: 'EVENT',
        industryGroup: 'OFFLINE',
        recommendedSpecPackId: 'spec-event-popup',
        defaultColor: '#F472B6',
        isBuiltIn: true,
        phases: [
            {
                name: '01. Venue, 3D Booth & Permit',
                targetOffsetDays: 6,
                tasks: [
                    {
                        title: 'ออกแบบ 3D บูธ สื่อป้ายหน้าร้าน และยื่นแบบขออนุญาตพื้นที่',
                        startOffsetDays: 0,
                        durationDays: 5,
                        priority: 'HIGH',
                        workstream: 'BRAND_DESIGN',
                    },
                    {
                        title: 'อนุมัติแบบพื้นที่ & สั่งผลิตโครงสร้างบูธกับผู้รับเหมา',
                        startOffsetDays: 5,
                        durationDays: 1,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'EVENT_OFFLINE',
                    },
                ],
            },
            {
                name: '02. Setup, Stock & POS Readiness',
                targetOffsetDays: 12,
                tasks: [
                    {
                        title: 'เตรียมสต็อกหน้างาน ป้ายราคา ทดสอบ POS และบรีฟทีมขาย',
                        startOffsetDays: 7,
                        durationDays: 4,
                        priority: 'HIGH',
                        dependsOnPrevTask: true,
                        workstream: 'EVENT_OFFLINE',
                        defaultChecklist: [
                            'เช็กใบอนุญาตเข้าพื้นที่ห้าง, ปลั๊กไฟ และตารางเข้า Setup',
                            'ทดสอบระบบ POS, QR รับเงิน และเตรียมเงินทอนสำรอง',
                            'เช็กสต็อกสินค้า, ถุงกระดาษ และของแถมโปรโมชันครบ',
                        ],
                    },
                    {
                        title: 'ติดตั้งบูธหน้างานและตรวจความพร้อมก่อนเปิด (Walkthrough)',
                        startOffsetDays: 11,
                        durationDays: 1,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'EVENT_OFFLINE',
                    },
                ],
            },
            {
                name: '03. Showtime, PR & Wrap-up',
                targetOffsetDays: 15,
                tasks: [
                    {
                        title: 'วันเปิดบูธ ถ่ายคอนเทนต์หน้างาน และสรุปยอดขายหลังจบงาน',
                        startOffsetDays: 12,
                        durationDays: 3,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'OPS_LAUNCH',
                    },
                ],
            },
        ],
    },
    {
        id: 'tpl-web-online-game',
        name: 'Web & Online Board Game Launch',
        description: 'โครงสร้างเปิดตัวเว็บบอร์ดเกมมือถือ 4 เฟส ครบตั้งแต่โลโก้ พัฒนาระบบ เทสมือถือ-จ่ายเงิน จนถึงคอนเทนต์และยิงโฆษณา',
        category: 'WEB_GAME',
        industryGroup: 'DIGITAL',
        recommendedSpecPackId: 'spec-web-game',
        defaultColor: '#A78BFA',
        isBuiltIn: true,
        phases: [
            {
                name: '01. Brand & Logo Design',
                targetOffsetDays: 4,
                tasks: [
                    {
                        title: 'ออกแบบโลโก้เกม, App Icon และโทนสีหลัก',
                        startOffsetDays: 0,
                        durationDays: 3,
                        priority: 'HIGH',
                        workstream: 'BRAND_DESIGN',
                        defaultChecklist: [
                            'ไฟล์โลโก้ SVG / PNG พื้นโปร่ง',
                            'Favicon และภาพแชร์ OpenGraph',
                            'ชุดสีและ UI Kit สำหรับหน้าเกมบนมือถือ',
                        ],
                    },
                    {
                        title: 'อนุมัติ Final Brand Kit & Key Visual',
                        startOffsetDays: 3,
                        durationDays: 1,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'BRAND_DESIGN',
                    },
                ],
            },
            {
                name: '02. Mobile Web & Game Engine',
                targetOffsetDays: 11,
                tasks: [
                    {
                        title: 'พัฒนาระบบห้องเล่นเกมเรียลไทม์รองรับจอมือถือ',
                        startOffsetDays: 2,
                        durationDays: 7,
                        priority: 'HIGH',
                        workstream: 'TECH_DEV',
                    },
                    {
                        title: 'เชื่อมต่อระบบชำระเงิน (PromptPay / บัตร / Webhook)',
                        startOffsetDays: 7,
                        durationDays: 4,
                        priority: 'URGENT',
                        dependsOnPrevTask: true,
                        workstream: 'TECH_DEV',
                    },
                ],
            },
            {
                name: '03. System QA & Payment Flow Test',
                targetOffsetDays: 16,
                tasks: [
                    {
                        title: 'เทสการใช้งานระบบบนมือถือจริง (iOS / Android)',
                        startOffsetDays: 10,
                        durationDays: 4,
                        priority: 'URGENT',
                        dependsOnPrevTask: true,
                        workstream: 'QA_PAYMENT',
                        defaultChecklist: [
                            'เปิดเล่นบน iOS Safari & Chrome Mobile ไม่ล้นจอ',
                            'จอยห้องพร้อมกัน 4-8 คนและสลับตาได้ลื่นไหล',
                            'ทดสอบเน็ตหลุดแล้ว Reconnect กลับเข้าเกมได้',
                        ],
                    },
                    {
                        title: 'เทสโฟลวการจ่ายเงิน End-to-End & ปลดล็อกสิทธิ์',
                        startOffsetDays: 12,
                        durationDays: 3,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'QA_PAYMENT',
                        defaultChecklist: [
                            'สแกน PromptPay QR จ่ายเงินจริงและอัปเดตสิทธิ์ทันที',
                            'ทดสอบจ่ายไม่สำเร็จ / ยกเลิก / หมดเวลา QR',
                            'ตรวจ Webhook กันบิลซ้ำและออกใบเสร็จถูกต้อง',
                        ],
                    },
                ],
            },
            {
                name: '04. Content, Paid Ads & Go-Live',
                targetOffsetDays: 21,
                tasks: [
                    {
                        title: 'ผลิตคลิป Teaser วิธีเล่น & เซ็ตแคมเปญยิงโฆษณา',
                        startOffsetDays: 13,
                        durationDays: 5,
                        priority: 'HIGH',
                        workstream: 'CONTENT_ADS',
                        defaultChecklist: [
                            'ติดตั้ง Pixel & UTM Tracking บนหน้า Landing เกม',
                            'คลิป Reels/TikTok 3 เวอร์ชันพร้อมภาพนิ่งยิงแอด',
                            'เช็กลิงก์จากโฆษณาเข้าหน้าเล่นบนมือถือได้ในคลิกเดียว',
                        ],
                    },
                    {
                        title: 'เปิดให้บริการจริง (Soft Launch & Monitor)',
                        startOffsetDays: 18,
                        durationDays: 3,
                        priority: 'URGENT',
                        isMilestone: true,
                        dependsOnPrevTask: true,
                        workstream: 'OPS_LAUNCH',
                    },
                ],
            },
        ],
    },
] as const;
