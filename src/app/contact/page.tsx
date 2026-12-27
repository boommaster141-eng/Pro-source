import Link from 'next/link';
import { ContactForm } from '@/components/ui/Enquiry';
import { PageHero } from '@/components/ui/PageHero';
import { site } from '@/config/site';
export const metadata = { title: 'Contact Us' };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Get in touch" title="Contact Us" text="Ask about listing a property, an account or how the platform works." city="milan" />
      <div className="wrap grid gap-6 pt-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="glass p-6 sm:p-8"><h2 className="mb-5 text-3xl">Send a message</h2><ContactForm /></div>
        <aside className="glass h-fit space-y-4 p-6 text-sm text-white/60">
          {site.contactEmail && <p>Email<br /><a className="text-white underline" href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a></p>}
          <p>Common questions about money, tokens and verification are answered in the FAQs.</p><Link className="btn-ghost" href="/faqs">Read the FAQs</Link>
        </aside>
      </div>
    </>
  );
}
