#!/usr/bin/env node
import path from 'path';
import { config } from './utils/config.js';
import { writeCsv, readCsv, readJson, writeJson } from './utils/csv.js';
import { log } from './utils/logger.js';

// Scrapers
import { scrapeGolfSimBusinesses, scrapeLocation, CSV_HEADERS } from './scrapers/googleMaps.js';
import { scrapeGoogleAds, AD_CSV_HEADERS } from './scrapers/googleAds.js';

// Enrichment
import { enrichLeads, ENRICHED_CSV_HEADERS } from './enrichment/waterfall.js';

// Verification
import { verifyEmails, getCampaignReady } from './verification/emailVerifier.js';

// Campaigns
import { uploadToInstantly, getCampaignReport } from './campaigns/instantly.js';
import { uploadToSmartlead, getSmartleadReport } from './campaigns/smartlead.js';

const LEADS_FILE = path.join(config.dataDir, 'leads_raw.csv');
const ADS_FILE = path.join(config.dataDir, 'leads_ads.csv');
const MERGED_FILE = path.join(config.dataDir, 'leads_merged.json');
const ENRICHED_FILE = path.join(config.dataDir, 'leads_enriched.csv');
const VERIFIED_FILE = path.join(config.dataDir, 'leads_verified.csv');
const CAMPAIGN_FILE = path.join(config.outputDir, 'leads_campaign_ready.csv');

// ─── AGENT 1: SCRAPE ──────────────────────────────────────────
async function runScrape(args) {
  const location = args[0]; // optional: specific state/city
  let leads;

  if (location) {
    leads = await scrapeLocation(location);
  } else {
    // Default: scrape all US states
    leads = await scrapeGolfSimBusinesses();
  }

  await writeCsv(LEADS_FILE, leads, CSV_HEADERS);
  log.success(`Saved ${leads.length} leads to ${LEADS_FILE}`);

  // Also scrape Google Ads
  log.info('Now checking which businesses are running Google Ads...');
  const adLocations = location ? [location] : [''];
  const adLeads = await scrapeGoogleAds(adLocations);

  await writeCsv(ADS_FILE, adLeads, AD_CSV_HEADERS);
  log.success(`Saved ${adLeads.length} ad-running businesses to ${ADS_FILE}`);

  // Merge: flag leads that are also running ads
  const adDomains = new Set(adLeads.map(a => a.domain));
  const merged = leads.map(lead => ({
    ...lead,
    runningAds: adDomains.has(lead.domain),
    adCount: adLeads.find(a => a.domain === lead.domain)?.adCount || 0,
  }));

  // Add any ad leads not found in Maps scrape
  for (const ad of adLeads) {
    if (!leads.some(l => l.domain === ad.domain)) {
      merged.push({
        company: ad.company,
        domain: ad.domain,
        website: ad.adUrl,
        runningAds: true,
        adCount: ad.adCount,
        source: 'google_ads',
        scrapedAt: ad.scrapedAt,
      });
    }
  }

  writeJson(MERGED_FILE, merged);
  log.success(`Merged ${merged.length} total leads (${adDomains.size} running ads)`);

  // Sort: businesses running ads first (best leads)
  merged.sort((a, b) => (b.adCount || 0) - (a.adCount || 0));
  return merged;
}

// ─── AGENT 2: ENRICH ──────────────────────────────────────────
async function runEnrich() {
  let leads = readJson(MERGED_FILE);
  if (leads.length === 0) {
    // Try CSV fallback
    try { leads = await readCsv(LEADS_FILE); } catch { /* empty */ }
  }

  if (leads.length === 0) {
    log.error('No leads found. Run "scrape" first.');
    return [];
  }

  log.info(`Loaded ${leads.length} leads for enrichment`);

  const enriched = await enrichLeads(leads);

  await writeCsv(ENRICHED_FILE, enriched, ENRICHED_CSV_HEADERS);
  log.success(`Saved enriched leads to ${ENRICHED_FILE}`);
  return enriched;
}

// ─── AGENT 3: VERIFY ──────────────────────────────────────────
async function runVerify() {
  let leads;
  try { leads = await readCsv(ENRICHED_FILE); } catch { /* empty */ }

  if (!leads || leads.length === 0) {
    log.error('No enriched leads found. Run "enrich" first.');
    return [];
  }

  const verified = await verifyEmails(leads);
  await writeCsv(VERIFIED_FILE, verified, [...ENRICHED_CSV_HEADERS, 'emailVerified', 'emailSubStatus', 'smtpProvider']);
  log.success(`Saved verified leads to ${VERIFIED_FILE}`);

  // Export campaign-ready leads
  const ready = getCampaignReady(verified);
  await writeCsv(CAMPAIGN_FILE, ready, [...ENRICHED_CSV_HEADERS, 'emailVerified']);
  log.success(`${ready.length} campaign-ready leads saved to ${CAMPAIGN_FILE}`);

  return ready;
}

// ─── AGENT 4: UPLOAD TO CAMPAIGN ──────────────────────────────
async function runUpload(args) {
  let leads;
  try { leads = await readCsv(CAMPAIGN_FILE); } catch { /* empty */ }

  if (!leads || leads.length === 0) {
    log.error('No campaign-ready leads. Run the full pipeline first.');
    return;
  }

  const platform = (args[0] || 'instantly').toLowerCase();

  if (platform === 'instantly') {
    await uploadToInstantly(leads);
  } else if (platform === 'smartlead') {
    await uploadToSmartlead(leads);
  } else {
    log.error(`Unknown platform: ${platform}. Use "instantly" or "smartlead".`);
  }
}

// ─── CAMPAIGN REPORT ──────────────────────────────────────────
async function runReport(args) {
  const platform = (args[0] || 'instantly').toLowerCase();

  if (platform === 'instantly') {
    return await getCampaignReport();
  } else if (platform === 'smartlead') {
    return await getSmartleadReport();
  } else {
    log.error(`Unknown platform: ${platform}`);
  }
}

// ─── FULL PIPELINE ────────────────────────────────────────────
async function runPipeline(args) {
  log.header('COLDGOLF — Full Pipeline');
  log.info('Step 1/4: Scraping golf simulator businesses...');
  await runScrape(args);

  log.info('Step 2/4: Enriching leads (waterfall: Apollo → Hunter → LeadMagic)...');
  await runEnrich();

  log.info('Step 3/4: Verifying emails...');
  const ready = await runVerify();

  log.info('Step 4/4: Uploading to campaign...');
  if (ready.length > 0) {
    await runUpload(['instantly']);
  } else {
    log.warn('No campaign-ready leads to upload.');
  }

  log.header('Pipeline Complete');
  log.success('Your campaign is live. Run "report" to check results.');
}

// ─── CLI ROUTER ───────────────────────────────────────────────
const [command, ...args] = process.argv.slice(2);

const COMMANDS = {
  scrape: runScrape,
  enrich: runEnrich,
  verify: runVerify,
  upload: runUpload,
  report: runReport,
  pipeline: runPipeline,
};

async function main() {
  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║          COLDGOLF Lead System            ║');
  console.log('║   Indoor Golf Simulator Lead Finder      ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log('');

  if (!command || !COMMANDS[command]) {
    console.log('Usage: node src/index.js <command> [args]');
    console.log('');
    console.log('Commands:');
    console.log('  scrape [location]     Scrape golf sim businesses from Google Maps + Ads');
    console.log('  enrich                Waterfall enrichment (Apollo → Hunter → LeadMagic)');
    console.log('  verify                Verify all emails with ZeroBounce');
    console.log('  upload [platform]     Upload leads to Instantly or Smartlead');
    console.log('  report [platform]     Pull campaign report with flagging');
    console.log('  pipeline [location]   Run full pipeline end-to-end');
    console.log('');
    console.log('Examples:');
    console.log('  node src/index.js scrape "Florida"');
    console.log('  node src/index.js scrape "Austin, Texas"');
    console.log('  node src/index.js pipeline');
    console.log('  node src/index.js report instantly');
    return;
  }

  try {
    await COMMANDS[command](args);
  } catch (err) {
    log.error(`Fatal error: ${err.message}`);
    console.error(err);
    process.exit(1);
  }
}

main();
