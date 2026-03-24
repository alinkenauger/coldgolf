import puppeteer from 'puppeteer';
import axios from 'axios';
import { log, sleep } from '../utils/logger.js';

/**
 * Detects social media presence for a lead across major platforms.
 * Checks: Facebook, Instagram, YouTube, TikTok, LinkedIn, X/Twitter
 */

const SOCIAL_PLATFORMS = [
  {
    name: 'facebook',
    weight: 20,
    searchPattern: (company, domain) => [
      `site:facebook.com "${company}"`,
      `site:facebook.com ${domain}`,
    ],
    urlPattern: /facebook\.com\/(?!sharer|share|login|help|policies|pages\/category)/i,
  },
  {
    name: 'instagram',
    weight: 20,
    searchPattern: (company, domain) => [
      `site:instagram.com "${company}"`,
      `site:instagram.com ${domain?.replace('.com', '').replace('.', '')}`,
    ],
    urlPattern: /instagram\.com\/[a-zA-Z0-9_.]+\/?$/i,
  },
  {
    name: 'youtube',
    weight: 10,
    searchPattern: (company) => [
      `site:youtube.com "${company}" golf simulator`,
    ],
    urlPattern: /youtube\.com\/(channel|c|@|user)\//i,
  },
  {
    name: 'tiktok',
    weight: 15,
    searchPattern: (company) => [
      `site:tiktok.com "${company}"`,
    ],
    urlPattern: /tiktok\.com\/@/i,
  },
  {
    name: 'linkedin',
    weight: 10,
    searchPattern: (company) => [
      `site:linkedin.com/company "${company}"`,
    ],
    urlPattern: /linkedin\.com\/company\//i,
  },
  {
    name: 'twitter',
    weight: 5,
    searchPattern: (company) => [
      `site:x.com "${company}" OR site:twitter.com "${company}"`,
    ],
    urlPattern: /(x\.com|twitter\.com)\/[a-zA-Z0-9_]+\/?$/i,
  },
];

export async function checkSocialPresence(lead) {
  const result = {
    socialScore: 0,
    socialMaxScore: 100,
    socialGrade: 'F',
    socialProfiles: {},
    socialIssues: [],
    totalPlatforms: 0,
  };

  log.step(`  Checking social presence: ${lead.company}`);

  // Method 1: Check website for social links (fastest, most reliable)
  if (lead.website || lead.domain) {
    const websiteLinks = await findSocialLinksOnWebsite(lead.website || `https://${lead.domain}`);
    for (const [platform, url] of Object.entries(websiteLinks)) {
      result.socialProfiles[platform] = { url, foundVia: 'website' };
    }
  }

  // Method 2: Google search for social profiles
  const searchResults = await searchForSocialProfiles(lead);
  for (const [platform, url] of Object.entries(searchResults)) {
    if (!result.socialProfiles[platform]) {
      result.socialProfiles[platform] = { url, foundVia: 'search' };
    }
  }

  // Score it
  let score = 0;
  const found = Object.keys(result.socialProfiles);
  result.totalPlatforms = found.length;

  for (const platform of SOCIAL_PLATFORMS) {
    if (result.socialProfiles[platform.name]) {
      score += platform.weight;
    } else {
      // Weighted issue messaging
      if (platform.name === 'facebook') {
        result.socialIssues.push('No Facebook page — missing the #1 platform for local business discovery');
      } else if (platform.name === 'instagram') {
        result.socialIssues.push('No Instagram — your competitors are showcasing their bays and events here');
      } else if (platform.name === 'tiktok') {
        result.socialIssues.push('No TikTok — golf sim content goes viral here (trick shots, reactions)');
      } else if (platform.name === 'youtube') {
        result.socialIssues.push('No YouTube — missing long-form content for SEO and trust building');
      }
    }
  }

  // Bonus: penalize having zero social presence
  if (found.length === 0) {
    result.socialIssues.unshift('ZERO social media presence — invisible to 80% of potential customers');
    score = 0;
  }

  // Extra credit for active presence (we can't deeply verify without API access)
  // but having 4+ platforms is strong
  if (found.length >= 4) score = Math.min(score + 10, 100);

  result.socialScore = score;
  result.socialGrade = scoreToGrade(score);

  log.info(`  Social: ${found.length} platforms found — ${score}/100 (${result.socialGrade})`);
  return result;
}

async function findSocialLinksOnWebsite(url) {
  const links = {};
  let browser;

  try {
    browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
    await sleep(1000);

    const hrefs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('a[href]'))
        .map(a => a.href)
        .filter(h => h && h.startsWith('http'));
    });

    for (const href of hrefs) {
      for (const platform of SOCIAL_PLATFORMS) {
        if (platform.urlPattern.test(href) && !links[platform.name]) {
          links[platform.name] = href;
        }
      }
    }
  } catch (err) {
    // Website might not load — that's fine, we'll try search
  } finally {
    if (browser) await browser.close();
  }

  return links;
}

async function searchForSocialProfiles(lead) {
  const links = {};
  let browser;

  try {
    browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36');

    for (const platform of SOCIAL_PLATFORMS) {
      if (links[platform.name]) continue;

      const queries = platform.searchPattern(lead.company, lead.domain);
      for (const query of queries) {
        try {
          await page.goto(`https://www.google.com/search?q=${encodeURIComponent(query)}`, {
            waitUntil: 'networkidle2', timeout: 10000,
          });
          await sleep(1500);

          const foundUrl = await page.evaluate((pattern) => {
            const regex = new RegExp(pattern);
            const links = document.querySelectorAll('a[href]');
            for (const link of links) {
              if (regex.test(link.href)) return link.href;
            }
            return null;
          }, platform.urlPattern.source);

          if (foundUrl) {
            links[platform.name] = foundUrl;
            break;
          }
        } catch {
          continue;
        }
        await sleep(1000 + Math.random() * 1500);
      }
    }
  } catch (err) {
    log.warn(`  Social search error: ${err.message}`);
  } finally {
    if (browser) await browser.close();
  }

  return links;
}

function scoreToGrade(score) {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 50) return 'C';
  if (score >= 30) return 'D';
  return 'F';
}
