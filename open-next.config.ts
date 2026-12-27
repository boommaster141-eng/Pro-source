import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Pages render on demand, so no R2 bucket or KV namespace is needed.
const config = defineCloudflareConfig({});
// `npm run build` runs OpenNext, so OpenNext must call Next directly or it would recurse.
config.buildCommand = 'npx next build';

export default config;
