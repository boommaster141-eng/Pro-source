import { Skyline } from './art';

/** Finished-looking placeholder for places with nothing to show yet. */
export function EmptyState({ title, text, children, city = 'dubai' }: { title: string; text: string; children?: React.ReactNode; city?: string }) {
  return (
    <div className="glass grid overflow-hidden md:grid-cols-2">
      <div className="relative min-h-52"><Skyline city={city} className="absolute inset-0 h-full w-full" /></div>
      <div className="flex flex-col justify-center p-7 sm:p-10">
        <h3 className="text-3xl leading-tight">{title}</h3>
        <p className="mt-3 max-w-md text-sm leading-6 text-white/60">{text}</p>
        {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
      </div>
    </div>
  );
}
