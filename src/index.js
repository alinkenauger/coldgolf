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

// Audit
import { runFullAudit, auditAllLeads } from './audit/fullAudit.js';

// Reports
import { generateTeaserEmail, saveTeaserReports } from './reports/teaserReport.js';
import { saveFullReports } from './reports/fullReport.js';

// Forms & Fix Plans
import { saveCredentialForms } from './forms/credentialForm.js';
import { generateFixPlan, saveFixPlans } from './forms/fixPlan.js';

// Campaigns
import { uploadToInstantly, getCampaignReport } from './campaigns/instantly.js';
import { uploadToSmartlead, getSmartleadReport } from './campaigns/smartlead.js';

const LEADS_FILE = path.join(config.dataDir, 'leads_raw.csv');
const ADS_FILE = path.join(config.dataDir, 'leads_ads.csv');
const MERGED_FILE = path.join(config.dataDir, 'leads_merged.json');
const ENRICHED_FILE = path.join(config.dataDir, 'leads_enriched.csv');
const VERIFIED_FILE = path.join(config.dataDir, 'leads_verified.csv');
const AUDITS_FILE = path.join(config.dataDir, 'leads_audited.json');
const CAMPAIGN_FILE = path.join(config.outputDir, 'leads_campaign_ready.csv');

// ─── AGENT 1: SCRAPE ──────────────────────────────────────────
async function runScrape(args) {
  const location = args[0];
  let leads;

  if (location) {
    leads = await scrapeLocation(location);
  } else {
    leads = await scrapeGolfSimBusinesses();
  }

  await writeCsv(LEADS_FILE, leads, CSV_HEADERS);
  log.success(`Saved ${leads.length} leads to ${LEADS_FILE}`);

  log.info('Now checking which businesses are running Google Ads...');
  const adLocations = location ? [location] : [''];
  const adLeads = await scrapeGoogleAds(adLocations);

  await writeCsv(ADS_FILE, adLeads, AD_CSV_HEADERS);
  log.success(`Saved ${adLeads.length} ad-running businesses to ${ADS_FILE}`);

  const adDomains = new Set(adLeads.map(a => a.domain));
  const merged = leads.map(lead => ({
    ...lead,
    runningAds: adDomains.has(lead.domain),
    adCount: adLeads.find(a => a.domain === lead.domain)?.adCount || 0,
  }));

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
  merged.sort((a, b) => (b.adCount || 0) - (a.adCount || 0));
  return merged;
}

// ─── AGENT 2: ENRICH ──────────────────────────────────────────
async function runEnrich() {
  let leads = readJson(MERGED_FILE);
  if (leads.length === 0) {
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

  const ready = getCampaignReady(verified);
  await writeCsv(CAMPAIGN_FILE, ready, [...ENRICHED_CSV_HEADERS, 'emailVerified']);
  log.success(`${ready.length} campaign-ready leads saved to ${CAMPAIGN_FILE}`);
  return ready;
}

// ─── AGENT 4: AUDIT (GBP + Social + SEO/AIO + Website) ───────
async function runAudit(args) {
  // Can audit a single lead or all leads
  let leads;

  if (args[0] === 'single' && args[1]) {
    // Audit a single domain: audit single example.com
    leads = [{ company: args[1], domain: args[1], website: `https://${args[1]}` }];
  } else {
    // Audit all enriched/merged leads
    leads = readJson(MERGED_FILE);
    if (leads.length === 0) {
      try { leads = await readCsv(ENRICHED_FILE); } catch { /* empty */ }
    }
    if (leads.length === 0) {
      try { leads = await readCsv(LEADS_FILE); } catch { /* empty */ }
    }
  }

  if (!leads || leads.length === 0) {
    log.error('No leads to audit. Run "scrape" first, or use: audit single yourdomain.com');
    return [];
  }

  log.info(`Auditing ${leads.length} leads...`);
  const audits = await auditAllLeads(leads);

  writeJson(AUDITS_FILE, audits);
  log.success(`Saved ${audits.length} audits to ${AUDITS_FILE}`);

  // Generate teaser reports
  saveTeaserReports(audits);

  return audits;
}

// ─── AGENT 5: GENERATE REPORTS ────────────────────────────────
async function runReports(args) {
  const reportType = args[0] || 'teaser';
  const audits = readJson(AUDITS_FILE);

  if (audits.length === 0) {
    log.error('No audit data found. Run "audit" first.');
    return;
  }

  if (reportType === 'teaser') {
    saveTeaserReports(audits);
    log.success('Teaser reports generated (for cold email)');
  } else if (reportType === 'full') {
    saveFullReports(audits);
    log.success('Full reports generated (for reply-triggered send)');
  } else if (reportType === 'forms') {
    saveCredentialForms(audits, {
      senderName: 'Adam Linkenauger',
      senderTitle: 'CMO, Athletic Motion Golf',
      senderCompany: 'Athletic Motion Golf',
    });
    log.success('Credential collection forms generated');
  } else if (reportType === 'fixplans') {
    const plans = audits.map(a => generateFixPlan(a));
    saveFixPlans(plans);
    log.success('Fix plans generated with code + instructions');
  } else if (reportType === 'all') {
    saveTeaserReports(audits);
    saveFullReports(audits);
    saveCredentialForms(audits, {
      senderName: 'Adam Linkenauger',
      senderTitle: 'CMO, Athletic Motion Golf',
      senderCompany: 'Athletic Motion Golf',
    });
    const plans = audits.map(a => generateFixPlan(a));
    saveFixPlans(plans);
    log.success('All reports, forms, and fix plans generated');
  } else {
    log.error('Unknown report type. Use: teaser, full, forms, fixplans, or all');
  }
}

// ─── AGENT 6: UPLOAD TO CAMPAIGN ──────────────────────────────
async function runUpload(args) {
  let leads;
  try { leads = await readCsv(CAMPAIGN_FILE); } catch { /* empty */ }

  if (!leads || leads.length === 0) {
    log.error('No campaign-ready leads. Run the full pipeline first.');
    return;
  }

  // Merge audit data into leads for custom variables
  const audits = readJson(AUDITS_FILE);
  const auditMap = {};
  audits.forEach(a => { auditMap[a.domain] = a; });

  const enrichedLeads = leads.map(l => {
    const audit = auditMap[l.domain];
    if (audit) {
      return {
        ...l,
        overall_score: audit.overallScore,
        overall_grade: audit.overallGrade,
        gbp_score: audit.gbpScore,
        seo_score: audit.seoScore,
        website_score: audit.websiteScore,
        social_score: audit.socialScore,
        aio_score: audit.aioScore,
        top_issue_1: audit.topIssues?.[0]?.issue || '',
        top_issue_2: audit.topIssues?.[1]?.issue || '',
        top_issue_3: audit.topIssues?.[2]?.issue || '',
      };
    }
    return l;
  });

  const platform = (args[0] || 'instantly').toLowerCase();

  if (platform === 'instantly') {
    await uploadToInstantly(enrichedLeads);
  } else if (platform === 'smartlead') {
    await uploadToSmartlead(enrichedLeads);
  } else {
    log.error(`Unknown platform: ${platform}. Use "instantly" or "smartlead".`);
  }
}

// ─── CAMPAIGN REPORT ──────────────────────────────────────────
async function runCampaignReport(args) {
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

  log.info('Step 1/6: Scraping golf simulator businesses...');
  await runScrape(args);

  log.info('Step 2/6: Enriching leads (waterfall: Apollo -> Hunter -> LeadMagic)...');
  await runEnrich();

  log.info('Step 3/6: Verifying emails...');
  const ready = await runVerify();

  log.info('Step 4/6: Auditing websites (GBP + Social + SEO/AIO + Website)...');
  await runAudit([]);

  log.info('Step 5/6: Generating reports...');
  await runReports(['all']);

  log.info('Step 6/6: Uploading to campaign...');
  if (ready.length > 0) {
    await runUpload(['instantly']);
  } else {
    log.warn('No campaign-ready leads to upload.');
  }

  log.header('Pipeline Complete');
  log.success('Campaign is live. Run "report" to check results.');
  log.info('');
  log.info('Output files:');
  log.info('  output/teaser-reports/    — HTML reports for cold email');
  log.info('  output/full-reports/      — Full reports for "yes" replies');
  log.info('  output/credential-forms/  — Access forms for buyers');
  log.info('  output/fix-plans/         — Implementation plans per lead');
}

// ─── CLI ROUTER ───────────────────────────────────────────────
const [command, ...args] = process.argv.slice(2);

const COMMANDS = {
  scrape: runScrape,
  enrich: runEnrich,
  verify: runVerify,
  audit: runAudit,
  reports: runReports,
  upload: runUpload,
  report: runCampaignReport,
  pipeline: runPipeline,
};

async function main() {
  console.log('');
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║            COLDGOLF Lead System              ║');
  console.log('║   Indoor Golf Simulator AIO Lead Finder      ║');
  console.log('║   by Athletic Motion Golf                    ║');
  console.log('╚══════════════════════════════════════════════╝');
  console.log('');

  if (!command || !COMMANDS[command]) {
    console.log('Usage: node src/index.js <command> [args]');
    console.log('');
    console.log('Lead Generation:');
    console.log('  scrape [location]       Scrape golf sim businesses from Google Maps + Ads');
    console.log('  enrich                  Waterfall enrichment (Apollo -> Hunter -> LeadMagic)');
    console.log('  verify                  Verify all emails with ZeroBounce');
    console.log('');
    console.log('Audit & Reports:');
    console.log('  audit                   Run full audit (GBP + Social + SEO/AIO + Website)');
    console.log('  audit single domain.com Audit a single business');
    console.log('  reports teaser          Generate teaser reports for cold email');
    console.log('  reports full            Generate full reports (sent after "yes" reply)');
    console.log('  reports forms           Generate credential collection forms');
    console.log('  reports fixplans        Generate implementation fix plans');
    console.log('  reports all             Generate everything');
    console.log('');
    console.log('Campaigns:');
    console.log('  upload [platform]       Upload leads to Instantly or Smartlead');
    console.log('  report [platform]       Pull campaign report with flagging');
    console.log('');
    console.log('Full Pipeline:');
    console.log('  pipeline [location]     Run everything end-to-end');
    console.log('');
    console.log('Examples:');
    console.log('  node src/index.js scrape "Florida"');
    console.log('  node src/index.js audit single swingzone.com');
    console.log('  node src/index.js pipeline "Texas"');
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
