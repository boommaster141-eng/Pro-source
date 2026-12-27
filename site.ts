export const site = {
  brand: process.env.NEXT_PUBLIC_BRAND_NAME || 'Estate Platform',
  url: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || '',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
};
export const isConfigured = Boolean(site.supabaseUrl && site.supabaseAnonKey && !site.supabaseUrl.includes('YOUR-PROJECT'));
