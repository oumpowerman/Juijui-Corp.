import React from 'react';
import { Sparkles, MessageCircle } from 'lucide-react';
import { SocialLinks, FooterCategory } from '../../services/landingService';
import { BRAND_CONFIG } from '../../config/brand.ts';

interface FooterProps {
  socialLinks?: SocialLinks;
  categories?: FooterCategory[];
  onNavigate: (path: string) => void;
}

const FOOTER_STRUCTURE = [
  {
    title: 'ผลิตภัณฑ์',
    links: [
      { label: 'ฟีเจอร์ทั้งหมด', view: 'FEATURES' },
      { label: 'ราคาและแพ็กเกจ', view: 'PRICING' },
      { label: 'ความสามารถพิเศษ', view: 'FEATURES' },
    ],
  },
  {
    title: 'แหล่งข้อมูล',
    links: [
      { label: 'คู่มือการใช้งาน', view: 'FAQS' },
      { label: 'คำถามที่พบบ่อย', view: 'FAQS' },
      { label: 'อัปเดตระบบ', view: 'UPDATES' },
    ],
  },
  {
    title: 'สนับสนุน',
    links: [
      { label: 'ติดต่อเรา', view: 'CONTACT' },
      { label: 'Privacy Policy', view: 'PRIVACY' },
      { label: 'Terms of Service', view: 'TERMS' },
    ],
  },
];

const Footer: React.FC<FooterProps> = ({ socialLinks, onNavigate }) => {
  return (
    <footer className="relative z-10 bg-white/80 backdrop-blur-2xl pt-20 pb-10 border-t border-white/90 shadow-[0_-12px_40px_-15px_rgba(139,92,246,0.08)] font-google-sans">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-16">
          <div className="md:col-span-1">
            <div
              className="flex items-center gap-2.5 mb-6 cursor-pointer group"
              onClick={() => onNavigate('HOME')}
            >
              <div className="w-9 h-9 bg-gradient-to-tr from-rose-500 via-purple-500 to-indigo-500 rounded-xl flex items-center justify-center shadow-lg shadow-purple-200/70 group-hover:scale-110 transition-transform">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-slate-900 via-indigo-900 to-purple-700 tracking-tight">
                {BRAND_CONFIG.name}
              </span>
            </div>
            <p className="text-slate-600 text-sm leading-relaxed mb-6 font-medium">
              {BRAND_CONFIG.tagline} <br />
              ที่ช่วยให้ครีเอเตอร์ทำงานง่ายขึ้น 10 เท่า
            </p>
            <div className="flex items-center gap-3.5">
              <a
                href={socialLinks?.line || '#'}
                target="_blank"
                rel="noreferrer"
                className="w-9 h-9 rounded-full bg-white/90 shadow-sm flex items-center justify-center text-slate-500 hover:text-green-600 hover:bg-green-50 transition-all border border-slate-200/80 hover:border-green-200"
                title="Line OA"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
              <a
                href={socialLinks?.facebook || '#'}
                target="_blank"
                rel="noreferrer"
                className="w-9 h-9 rounded-full bg-white/90 shadow-sm flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-all border border-slate-200/80 hover:border-blue-200"
                title="Facebook"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                </svg>
              </a>
              <a
                href={socialLinks?.instagram || '#'}
                target="_blank"
                rel="noreferrer"
                className="w-9 h-9 rounded-full bg-white/90 shadow-sm flex items-center justify-center text-slate-500 hover:text-pink-600 hover:bg-pink-50 transition-all border border-slate-200/80 hover:border-pink-200"
                title="Instagram"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
              <a
                href={socialLinks?.youtube || '#'}
                target="_blank"
                rel="noreferrer"
                className="w-9 h-9 rounded-full bg-white/90 shadow-sm flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 transition-all border border-slate-200/80 hover:border-red-200"
                title="Youtube"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>
            </div>
          </div>

          {FOOTER_STRUCTURE.map((category, idx) => (
            <div key={idx}>
              <h4 className="font-bold text-slate-900 mb-6 underline decoration-purple-200/60 underline-offset-4">
                {category.title}
              </h4>
              <ul className="space-y-4 text-sm font-semibold text-slate-600">
                {category.links.map((link, lIdx) => (
                  <li key={lIdx}>
                    <button
                      type="button"
                      onClick={() => onNavigate(link.view)}
                      className="hover:text-purple-600 transition-colors text-left font-semibold cursor-pointer"
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="pt-8 border-t border-purple-100/80 flex flex-col md:flex-row justify-between items-center gap-4 text-xs font-bold text-slate-500">
          <p>{BRAND_CONFIG.copyright}</p>
          <p className="flex items-center gap-1">{BRAND_CONFIG.madeBy}</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
