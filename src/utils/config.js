import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(ROOT, '.env') });

export const config = {
  root: ROOT,
  dataDir: path.join(ROOT, 'data'),
  outputDir: path.join(ROOT, 'output'),

  google: {
    apiKey: process.env.GOOGLE_MAPS_API_KEY,
  },

  enrichment: {
    apollo: { apiKey: process.env.APOLLO_API_KEY },
    hunter: { apiKey: process.env.HUNTER_API_KEY },
    leadmagic: { apiKey: process.env.LEADMAGIC_API_KEY },
  },

  verification: {
    zerobounce: { apiKey: process.env.ZEROBOUNCE_API_KEY },
  },

  campaigns: {
    instantly: {
      apiKey: process.env.INSTANTLY_API_KEY,
      campaignId: process.env.INSTANTLY_CAMPAIGN_ID,
    },
    smartlead: {
      apiKey: process.env.SMARTLEAD_API_KEY,
      campaignId: process.env.SMARTLEAD_CAMPAIGN_ID,
    },
  },

  scraping: {
    delayMs: parseInt(process.env.SCRAPE_DELAY_MS || '2000', 10),
    maxResults: parseInt(process.env.MAX_RESULTS_PER_QUERY || '200', 10),
  },
};
