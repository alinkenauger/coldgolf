import puppeteer from 'puppeteer';
import { log, sleep } from '../utils/logger.js';
import { config } from '../utils/config.js';

// Searches Google for golf sim keywords and identifies businesses running ads
const AD_SEARCH_QUERIES = [
  'indoor golf simulator near me',
  'golf simulator lounge',
  'golf simulator bar near me',
  'virtual golf experience',
  'indoor golf range',
  'book golf simulator',
  'golf simulator party',
  'golf simulator league',
  'trackman golf near me',
  'golf simulator hourly rental',
];

const FRANCHISE_KEYWORDS = [
  'topgolf', 'top golf', 'bigshots', 'big shots', 'drive shack',
  'puttshack', 'five iron', 'x-golf', 'xgolf', 'club champion',
  'golf galaxy', 'pga tour superstore',
];

function isFranchise(text) {
  const lower = text.toLowerCase();
  return FRANCHISE_KEYWORDS.some(kw => lower.includes(kw));
}

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return null;
  }
}

export async function scrapeGoogleAds(locations = ['']) {
  log.header('Scanning Google Ads for golf simulator businesses');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const advertisers = new Map();

  try {
    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );

    for (const location of locations) {
      for (const query of AD_SEARCH_QUERIES) {
        const searchQuery = location ? `${query} ${location}` : query;
        log.step(`Checking ads for: "${searchQuery}"`);

        try {
          const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`;
          await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 15000 });
          await sleep(1500);

          // Extract sponsored results (ads)
          const ads = await page.evaluate(() => {
            const results = [];

            // Google marks ads with "Sponsored" label or data-text-ad attribute
            const adElements = document.querySelectorAll('[data-text-ad], .uEierd, .v5yQqb');

            adElements.forEach(el => {
              const titleEl = el.querySelector('h3') || el.querySelector('[role="heading"]');
              const linkEl = el.querySelector('a[href]');
              const descEl = el.querySelector('.MUxGbd, .VwiC3b, .yDYNvb');
              const displayUrl = el.querySelector('.dlMIwb, .qzEoUe, cite');

              if (titleEl && linkEl) {
                results.push({
                  title: titleEl.textContent.trim(),
                  url: linkEl.href,
                  displayUrl: displayUrl ? displayUrl.textContent.trim() : '',
                  description: descEl ? descEl.textContent.trim() : '',
                });
              }
            });

            // Also look for "Sponsored" text markers
            const allDivs = document.querySelectorAll('div');
            allDivs.forEach(div => {
              const sponsoredSpan = div.querySelector('span');
              if (sponsoredSpan && sponsoredSpan.textContent === 'Sponsored') {
                const parent = div.closest('[data-hveid]') || div.parentElement?.parentElement;
                if (parent) {
                  const titleEl = parent.querySelector('h3');
                  const linkEl = parent.querySelector('a[href]');
                  if (titleEl && linkEl && !results.some(r => r.url === linkEl.href)) {
                    results.push({
                      title: titleEl.textContent.trim(),
                      url: linkEl.href,
                      displayUrl: '',
                      description: '',
                    });
                  }
                }
              }
            });

            return results;
          });

          for (const ad of ads) {
            const domain = extractDomain(ad.url);
            if (!domain || isFranchise(ad.title) || isFranchise(domain)) continue;

            // Skip Google/Facebook/Yelp/aggregator domains
            if (['google.com', 'facebook.com', 'yelp.com', 'yellowpages.com', 'thumbtack.com'].some(d => domain.includes(d))) continue;

            if (!advertisers.has(domain)) {
              advertisers.set(domain, {
                company: ad.title.replace(/\s*[-|–]\s*.*$/, '').trim(), // Clean title
                domain,
                adUrl: ad.url,
                displayUrl: ad.displayUrl,
                adDescription: ad.description,
                adQueries: [searchQuery],
                adCount: 1,
                runningAds: true,
                source: 'google_ads',
                scrapedAt: new Date().toISOString(),
              });
              log.success(`  Ad found: ${ad.title} → ${domain}`);
            } else {
              const existing = advertisers.get(domain);
              existing.adCount++;
              if (!existing.adQueries.includes(searchQuery)) {
                existing.adQueries.push(searchQuery);
              }
            }
          }
        } catch (err) {
          log.warn(`  Couldn't scrape "${searchQuery}": ${err.message}`);
        }

        await sleep(config.scraping.delayMs + Math.random() * 2000);
      }
    }
  } finally {
    await browser.close();
  }

  const results = Array.from(advertisers.values());
  results.forEach(r => { r.adQueries = r.adQueries.join('; '); });

  log.header(`Found ${results.length} businesses running Google Ads`);
  return results;
}

export const AD_CSV_HEADERS = [
  'company', 'domain', 'adUrl', 'displayUrl', 'adDescription',
  'adQueries', 'adCount', 'runningAds', 'source', 'scrapedAt',
];
