import axios from 'axios';
import { config } from '../utils/config.js';
import { log, sleep } from '../utils/logger.js';

const PLACES_BASE = 'https://maps.googleapis.com/maps/api/place';

// Search queries targeting small/independent golf sim businesses
const SEARCH_QUERIES = [
  'indoor golf simulator',
  'golf simulator lounge',
  'golf simulator bar',
  'indoor golf range',
  'golf simulator rental',
  'virtual golf',
  'indoor golf entertainment',
  'golf simulator studio',
  'trackman golf lounge',
  'golf simulator experience',
];

// Franchise/big business names to EXCLUDE
const FRANCHISE_KEYWORDS = [
  'topgolf', 'top golf', 'bigshots', 'big shots', 'drive shack',
  'puttshack', 'putt shack', 'five iron', 'five iron golf',
  'x-golf', 'xgolf', 'club champion', 'golf galaxy',
  'dick\'s sporting', 'pga tour superstore', 'roger dunn',
  'callaway', 'titleist',
];

// US states for comprehensive coverage
const US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado',
  'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho',
  'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana',
  'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota',
  'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada',
  'New Hampshire', 'New Jersey', 'New Mexico', 'New York',
  'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon',
  'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota',
  'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington',
  'West Virginia', 'Wisconsin', 'Wyoming',
];

function isFranchise(name) {
  const lower = name.toLowerCase();
  return FRANCHISE_KEYWORDS.some(kw => lower.includes(kw));
}

function extractDomain(website) {
  if (!website) return null;
  try {
    const url = new URL(website.startsWith('http') ? website : `https://${website}`);
    return url.hostname.replace('www.', '');
  } catch {
    return null;
  }
}

async function textSearch(query, apiKey, pageToken = null) {
  const params = {
    query,
    key: apiKey,
    type: 'establishment',
  };
  if (pageToken) params.pagetoken = pageToken;

  const { data } = await axios.get(`${PLACES_BASE}/textsearch/json`, { params });
  return data;
}

async function getPlaceDetails(placeId, apiKey) {
  const { data } = await axios.get(`${PLACES_BASE}/details/json`, {
    params: {
      place_id: placeId,
      key: apiKey,
      fields: 'name,formatted_address,formatted_phone_number,website,url,business_status,types,rating,user_ratings_total',
    },
  });
  return data.result || {};
}

export async function scrapeGolfSimBusinesses(states = null) {
  const apiKey = config.google.apiKey;
  if (!apiKey) {
    log.error('GOOGLE_MAPS_API_KEY not set. Add it to .env');
    return [];
  }

  const targetStates = states || US_STATES;
  const seen = new Set();
  const leads = [];

  log.header(`Scraping golf simulator businesses across ${targetStates.length} states`);

  for (const state of targetStates) {
    for (const query of SEARCH_QUERIES) {
      const fullQuery = `${query} in ${state}`;
      log.step(`Searching: "${fullQuery}"`);

      try {
        let pageToken = null;
        let pages = 0;

        do {
          const result = await textSearch(fullQuery, apiKey, pageToken);

          if (result.status !== 'OK' && result.status !== 'ZERO_RESULTS') {
            log.warn(`API returned ${result.status} for "${fullQuery}"`);
            break;
          }

          for (const place of (result.results || [])) {
            if (seen.has(place.place_id)) continue;
            seen.add(place.place_id);

            if (isFranchise(place.name)) {
              log.step(`  Skipping franchise: ${place.name}`);
              continue;
            }

            // Get detailed info
            await sleep(config.scraping.delayMs);
            const details = await getPlaceDetails(place.place_id, apiKey);

            const lead = {
              company: details.name || place.name,
              address: details.formatted_address || place.formatted_address,
              phone: details.formatted_phone_number || '',
              website: details.website || '',
              domain: extractDomain(details.website),
              googleMapsUrl: details.url || '',
              rating: details.rating || '',
              reviewCount: details.user_ratings_total || 0,
              businessStatus: details.business_status || '',
              state,
              source: 'google_maps',
              scrapedAt: new Date().toISOString(),
            };

            leads.push(lead);
            log.success(`  Found: ${lead.company} - ${lead.address}`);
          }

          pageToken = result.next_page_token || null;
          pages++;

          if (pageToken) await sleep(2000); // Google requires delay for pagination
        } while (pageToken && pages < 3);

      } catch (err) {
        log.error(`  Error searching "${fullQuery}": ${err.message}`);
      }

      await sleep(config.scraping.delayMs);
    }
  }

  log.header(`Scraping complete: ${leads.length} businesses found`);
  return leads;
}

// Quick scrape for a specific state or city
export async function scrapeLocation(location) {
  const apiKey = config.google.apiKey;
  if (!apiKey) {
    log.error('GOOGLE_MAPS_API_KEY not set.');
    return [];
  }

  const seen = new Set();
  const leads = [];

  log.header(`Scraping golf simulator businesses in: ${location}`);

  for (const query of SEARCH_QUERIES) {
    const fullQuery = `${query} in ${location}`;
    log.step(`Searching: "${fullQuery}"`);

    try {
      const result = await textSearch(fullQuery, apiKey);
      for (const place of (result.results || [])) {
        if (seen.has(place.place_id)) continue;
        seen.add(place.place_id);
        if (isFranchise(place.name)) continue;

        await sleep(config.scraping.delayMs);
        const details = await getPlaceDetails(place.place_id, apiKey);

        leads.push({
          company: details.name || place.name,
          address: details.formatted_address || place.formatted_address,
          phone: details.formatted_phone_number || '',
          website: details.website || '',
          domain: extractDomain(details.website),
          googleMapsUrl: details.url || '',
          rating: details.rating || '',
          reviewCount: details.user_ratings_total || 0,
          businessStatus: details.business_status || '',
          location,
          source: 'google_maps',
          scrapedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      log.error(`  Error: ${err.message}`);
    }
    await sleep(config.scraping.delayMs);
  }

  log.success(`Found ${leads.length} businesses in ${location}`);
  return leads;
}

export const CSV_HEADERS = [
  'company', 'address', 'phone', 'website', 'domain',
  'googleMapsUrl', 'rating', 'reviewCount', 'businessStatus',
  'state', 'source', 'scrapedAt',
];
