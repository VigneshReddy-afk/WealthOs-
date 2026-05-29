'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import FeedbackButton from '@/components/FeedbackButton';
import {
  LayoutDashboard,
  TrendingUp,
  BarChart2,
  Target,
  CreditCard,
  Map,
  Bot,
  Users,
  Sparkles,
  Activity,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_SECTIONS = [
  {
    label: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/networth', label: 'Net Worth', icon: TrendingUp },
    ],
  },
  {
    label: 'Wealth',
    items: [
      { href: '/investments', label: 'Investments', icon: BarChart2 },
      { href: '/goals', label: 'Goals', icon: Target },
      { href: '/loans', label: 'Loans', icon: CreditCard },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { href: '/roadmap', label: 'Roadmap', icon: Map },
      { href: '/ai-advisor', label: 'AI Advisor', icon: Bot, badge: 'AI' },
      { href: '/community', label: 'Community', icon: Users },
    ],
  },
];

const ALL_NAV = NAV_SECTIONS.flatMap((s) => s.items);

function NavItem({
  href,
  label,
  icon: Icon,
  badge,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
        active ? 'text-white' : 'text-slate-500 hover:text-slate-300'
      )}
    >
      {active && (
        <>
          <span className="absolute inset-0 rounded-xl bg-gradient-to-r from-amber-500/12 to-amber-500/0 border border-amber-500/20" />
          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-full bg-amber-400 shadow-gold-sm" />
        </>
      )}
      <Icon
        className={cn(
          'w-[18px] h-[18px] flex-shrink-0 relative z-10 transition-colors',
          active ? 'text-amber-400' : 'text-slate-600 group-hover:text-slate-400'
        )}
      />
      <span className="relative z-10">{label}</span>
      {badge && (
        <span className="ml-auto relative z-10 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-violet-500/15 text-violet-400 border border-violet-500/20">
          {badge}
        </span>
      )}
    </Link>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-navy-950 flex">
      {/* Sidebar — desktop */}
      <aside
        className="hidden lg:flex flex-col w-60 fixed top-0 left-0 h-full z-20"
        style={{
          background: 'rgba(5, 11, 20, 0.8)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          borderRight: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        {/* Logo */}
        <div className="px-5 pt-5 pb-4 border-b border-white/[0.05]">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{
                background: 'linear-gradient(135deg, #F59E0B, #D97706)',
                boxShadow: '0 0 16px rgba(245,158,11,0.3)',
              }}
            >
              <span className="text-black font-bold text-sm">W</span>
            </div>
            <span className="text-white font-bold text-lg tracking-tight font-display">
              Wealth<span className="text-gradient-gold">OS</span>
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto scrollbar-hide">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-600">
                {section.label}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavItem
                    key={item.href}
                    {...item}
                    active={
                      pathname === item.href ||
                      pathname.startsWith(item.href + '/')
                    }
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Status footer */}
        <div className="px-4 py-4 border-t border-white/[0.05]">
          <div
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl"
            style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}
          >
            <Activity className="w-3.5 h-3.5 text-slate-600" />
            <div className="flex items-center gap-1.5 flex-1">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse flex-shrink-0" />
              <span className="text-xs text-slate-500">All systems live</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 lg:ml-60 pb-20 lg:pb-0 min-h-screen">
        {children}
      </main>

      <FeedbackButton />

      {/* Bottom nav — mobile */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-20"
        style={{
          background: 'rgba(5,11,20,0.92)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderTop: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div className="flex justify-around items-center h-16 px-2">
          {ALL_NAV.slice(0, 5).map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-medium transition-colors',
                  active ? 'text-amber-400' : 'text-slate-600'
                )}
              >
                <item.icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
