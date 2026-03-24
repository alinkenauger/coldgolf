import { enrichWithApollo } from './apollo.js';
import { enrichWithHunter } from './hunter.js';
import { enrichWithLeadMagic } from './leadmagic.js';
import { log, sleep } from '../utils/logger.js';

/**
 * Waterfall enrichment: tries each provider in order until we get an owner email.
 * Apollo → Hunter → LeadMagic
 */
export async function waterfallEnrich(lead) {
  if (!lead.domain) {
    log.warn(`  No domain for ${lead.company}, skipping enrichment`);
    return { ...lead, enrichmentStatus: 'no_domain' };
  }

  log.step(`Enriching: ${lead.company} (${lead.domain})`);

  // Step 1: Apollo
  const apolloResult = await enrichWithApollo(lead);
  if (apolloResult?.ownerEmail) {
    return { ...lead, ...apolloResult, enrichmentStatus: 'found' };
  }

  await sleep(1000);

  // Step 2: Hunter (fallback)
  const hunterResult = await enrichWithHunter(lead);
  if (hunterResult?.ownerEmail) {
    // Merge any Apollo company data we got
    const merged = { ...lead, ...apolloResult, ...hunterResult, enrichmentStatus: 'found' };
    return merged;
  }

  await sleep(1000);

  // Step 3: LeadMagic (final fallback)
  const leadmagicResult = await enrichWithLeadMagic(lead);
  if (leadmagicResult?.ownerEmail) {
    const merged = { ...lead, ...apolloResult, ...hunterResult, ...leadmagicResult, enrichmentStatus: 'found' };
    return merged;
  }

  // No email found - merge whatever company data we did get
  log.warn(`  No owner email found for ${lead.company}`);
  return {
    ...lead,
    ...apolloResult,
    ...hunterResult,
    ...leadmagicResult,
    enrichmentStatus: 'no_email',
  };
}

export async function enrichLeads(leads) {
  log.header(`Starting waterfall enrichment for ${leads.length} leads`);
  log.info('Order: Apollo → Hunter → LeadMagic');

  const enriched = [];
  let found = 0;
  let missed = 0;

  for (let i = 0; i < leads.length; i++) {
    log.step(`[${i + 1}/${leads.length}]`);
    const result = await waterfallEnrich(leads[i]);
    enriched.push(result);

    if (result.enrichmentStatus === 'found') found++;
    else missed++;

    await sleep(500);
  }

  log.header('Enrichment Summary');
  log.success(`Emails found: ${found}/${leads.length} (${Math.round(found / leads.length * 100)}%)`);
  log.warn(`Missing: ${missed}/${leads.length}`);

  return enriched;
}

export const ENRICHED_CSV_HEADERS = [
  'company', 'address', 'phone', 'website', 'domain',
  'firstName', 'lastName', 'ownerEmail', 'ownerTitle',
  'linkedinUrl', 'companySize', 'industry',
  'emailConfidence', 'enrichmentSource', 'enrichmentStatus',
  'runningAds', 'adCount', 'rating', 'reviewCount',
  'source', 'scrapedAt',
];
