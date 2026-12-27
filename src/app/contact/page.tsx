import { ContactForm } from '@/components/ui/Enquiry';
import { site } from '@/config/site';
export const metadata = { title: 'Contact Us' };
export default function Page() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-14">
      <p className="eyebrow">Get in touch</p><h1 className="mt-2 mb-6 text-5xl">Contact Us</h1>
      {site.contactEmail && <p className="mb-4 text-white/70">Email: <a className="underline" href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a></p>}
      <div className="glass p-6"><ContactForm /></div>
    </div>
  );
}
