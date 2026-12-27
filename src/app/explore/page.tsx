import { Listings } from '@/components/ui/Listings';
export const metadata = { title: 'Explore Properties' };
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <p className="eyebrow">Verified only</p><h1 className="mt-2 mb-6 text-5xl">Explore Properties</h1>
      <form className="mb-8 flex max-w-md gap-2"><input name="q" defaultValue={q} className="input" placeholder="Search by name" aria-label="Search by name" /><button className="btn-primary">Search</button></form>
      <Listings q={q} />
    </div>
  );
}
