import { cn } from '../lib/utils';

const themes: Record<string, { from: string; to: string; accent: string; label: string; sub: string }> = {
  Frozen: { from: '#0284c7', to: '#38bdf8', accent: '#e0f2fe', label: 'FROZEN', sub: 'DISNEY' },
  Moana: { from: '#0d9488', to: '#f59e0b', accent: '#fef3c7', label: 'MOANA', sub: 'DISNEY' },
  'Kids Dance Party': { from: '#ea580c', to: '#facc15', accent: '#fef9c3', label: 'DANNY GO!', sub: 'KIDS DANCE' },
  'My Neighbor Totoro': { from: '#15803d', to: '#4ade80', accent: '#dcfce7', label: 'TOTORO', sub: 'GHIBLI' },
  'Kidz Bop 2025': { from: '#7c3aed', to: '#ec4899', accent: '#fce7f3', label: 'KIDZ BOP', sub: '2025' },
  'Unsorted Downloads': { from: '#475569', to: '#1e293b', accent: '#fbbf24', label: 'YT RIP', sub: 'NEEDS TAGS' },
};

export function AlbumArtwork({ album, className }: { album: string; className?: string }) {
  const theme = themes[album] ?? themes['Unsorted Downloads'];
  return <div className={cn('cover-bezel relative overflow-hidden rounded-xl border border-slate-600', className)} style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}>
    <span className="absolute -right-[8%] top-[4%] h-[42%] w-[42%] rounded-full" style={{ background: theme.accent, opacity: .22 }}/>
    <span className="absolute -bottom-[12%] -left-[8%] h-[52%] w-[52%] rounded-full" style={{ background: theme.accent, opacity: .14 }}/>
    <div className="absolute bottom-[12%] left-[10%] right-[8%]">
      <div className="truncate text-[clamp(9px,12%,22px)] font-bold text-white">{theme.label}</div>
      <div className="mt-[3%] truncate font-mono text-[clamp(6px,7%,12px)] font-semibold" style={{ color: theme.accent }}>{theme.sub}</div>
    </div>
  </div>;
}
