import Link from 'next/link';
import { EmptyState } from '@/components/ui/Empty';
export default function NotFound() {
  return <div className="wrap py-20"><EmptyState title="Not found" text="That page or property is not available."><Link className="btn-gold" href="/">Back home</Link><Link className="btn-ghost" href="/explore">Browse properties</Link></EmptyState></div>;
}
