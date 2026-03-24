import axios from 'axios';
import puppeteer from 'puppeteer';
import { config } from '../utils/config.js';
import { log, sleep } from '../utils/logger.js';

/**
 * Checks Google Business Profile presence and quality for a lead.
 * Uses Google Places API + scraping for completeness scoring.
 */

const PLACES_BASE = 'https://maps.googleapis.com/maps/api/place';

// GBP completeness criteria and weights
const GBP_CRITERIA = {
  hasProfile: 20,          // Has a Google Business listing at all
  hasPhotos: 10,           // Has photos uploaded
  photoCount: 10,          // 10+ photos = full score
  hasReviews: 10,          // Has any reviews
  reviewScore: 10,         // Average rating 4.0+
  reviewCount: 10,         // 20+ reviews = full score
  hasHours: 5,             // Business hours listed
  hasPhone: 5,             // Phone number listed
  hasWebsite: 5,           // Website linked
  hasDescription: 5,       // Business description present
  hasCategories: 5,        // Proper category set
  recentActivity: 5,       // Recent reviews or owner responses
};

export async function checkGBP(lead) {
  const apiKey = config.google.apiKey;

  const result = {
    gbpFound: false,
    gbpUrl: '',
    gbpScore: 0,
    gbpMaxScore: 100,
    gbpGrade: 'F',
    gbpIssues: [],
    gbpDetails: {},
  };

  if (!apiKey) {
    log.warn('  No Google API key — using Puppeteer fallback for GBP check');
    return await checkGBPWithPuppeteer(lead, result);
  }

  try {
    // Search for the business on Google Places
    const searchQuery = `${lead.company} ${lead.address || ''}`.trim();
    const { data } = await axios.get(`${PLACES_BASE}/textsearch/json`, {
      params: { query: searchQuery, key: apiKey },
    });

    if (!data.results || data.results.length === 0) {
      result.gbpIssues.push('NO Google Business Profile found — invisible to local searchers');
      result.gbpGrade = 'F';
      return result;
    }

    const place = data.results[0];
    result.gbpFound = true;

    // Get detailed info
    const { data: details } = await axios.get(`${PLACES_BASE}/details/json`, {
      params: {
        place_id: place.place_id,
        key: apiKey,
        fields: [
          'name', 'formatted_address', 'formatted_phone_number', 'website',
          'url', 'rating', 'user_ratings_total', 'photos', 'opening_hours',
          'business_status', 'editorial_summary', 'types', 'reviews',
        ].join(','),
      },
    });

    const d = details.result || {};
    result.gbpUrl = d.url || '';

    let score = 0;
    const issues = [];
    const gbpDetails = {};

    // --- Score each criterion ---

    // Has profile
    score += GBP_CRITERIA.hasProfile;
    gbpDetails.hasProfile = true;

    // Photos
    const photoCount = d.photos?.length || 0;
    gbpDetails.photoCount = photoCount;
    if (photoCount > 0) {
      score += GBP_CRITERIA.hasPhotos;
      if (photoCount >= 10) score += GBP_CRITERIA.photoCount;
      else {
        score += Math.round((photoCount / 10) * GBP_CRITERIA.photoCount);
        issues.push(`Only ${photoCount} photos — add more to showcase your simulators and space`);
      }
    } else {
      issues.push('NO photos on Google Business — customers can\'t see your space before visiting');
    }

    // Reviews
    const reviewCount = d.user_ratings_total || 0;
    const rating = d.rating || 0;
    gbpDetails.reviewCount = reviewCount;
    gbpDetails.rating = rating;

    if (reviewCount > 0) {
      score += GBP_CRITERIA.hasReviews;
      if (rating >= 4.0) score += GBP_CRITERIA.reviewScore;
      else issues.push(`Rating ${rating}/5 — below the 4.0 threshold customers trust`);

      if (reviewCount >= 20) score += GBP_CRITERIA.reviewCount;
      else {
        score += Math.round((reviewCount / 20) * GBP_CRITERIA.reviewCount);
        issues.push(`Only ${reviewCount} reviews — competitors with 20+ reviews rank higher`);
      }
    } else {
      issues.push('ZERO reviews — this kills local search ranking and customer trust');
    }

    // Hours
    if (d.opening_hours) {
      score += GBP_CRITERIA.hasHours;
      gbpDetails.hasHours = true;
    } else {
      issues.push('No business hours listed — customers don\'t know when you\'re open');
      gbpDetails.hasHours = false;
    }

    // Phone
    if (d.formatted_phone_number) {
      score += GBP_CRITERIA.hasPhone;
      gbpDetails.hasPhone = true;
    } else {
      issues.push('No phone number on Google listing');
      gbpDetails.hasPhone = false;
    }

    // Website
    if (d.website) {
      score += GBP_CRITERIA.hasWebsite;
      gbpDetails.hasWebsite = true;
    } else {
      issues.push('No website linked — losing click-through traffic');
      gbpDetails.hasWebsite = false;
    }

    // Description
    if (d.editorial_summary?.text) {
      score += GBP_CRITERIA.hasDescription;
      gbpDetails.hasDescription = true;
    } else {
      issues.push('No business description — missing keyword-rich content for search');
      gbpDetails.hasDescription = false;
    }

    // Categories
    if (d.types && d.types.length > 1) {
      score += GBP_CRITERIA.hasCategories;
      gbpDetails.categories = d.types;
    } else {
      issues.push('Missing or generic business categories — not optimized for "golf simulator" searches');
    }

    // Recent activity (check if latest review is within 30 days)
    if (d.reviews && d.reviews.length > 0) {
      const latestReview = d.reviews[0];
      const reviewDate = new Date(latestReview.time * 1000);
      const daysSince = (Date.now() - reviewDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSince <= 30) {
        score += GBP_CRITERIA.recentActivity;
        gbpDetails.recentActivity = true;
      } else {
        issues.push(`No recent reviews in ${Math.round(daysSince)} days — stale profiles rank lower`);
        gbpDetails.recentActivity = false;
      }
    }

    // Calculate grade
    result.gbpScore = score;
    result.gbpGrade = scoreToGrade(score);
    result.gbpIssues = issues;
    result.gbpDetails = gbpDetails;

    log.info(`  GBP: ${lead.company} — ${score}/100 (${result.gbpGrade})`);
    return result;

  } catch (err) {
    log.warn(`  GBP check failed for ${lead.company}: ${err.message}`);
    result.gbpIssues.push('Could not verify Google Business Profile');
    return result;
  }
}

// Fallback: use Puppeteer to check if a GBP exists
async function checkGBPWithPuppeteer(lead, result) {
  let browser;
  try {
    browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage();

    const query = encodeURIComponent(`${lead.company} ${lead.address || ''} google maps`);
    await page.goto(`https://www.google.com/search?q=${query}`, { waitUntil: 'networkidle2', timeout: 10000 });
    await sleep(1500);

    // Check for knowledge panel / maps result
    const hasPanel = await page.evaluate(() => {
      return !!document.querySelector('[data-attrid="kc:/location/location:address"]') ||
             !!document.querySelector('.kp-wholepage') ||
             !!document.querySelector('[data-local-attribute]');
    });

    result.gbpFound = hasPanel;
    if (!hasPanel) {
      result.gbpIssues.push('No Google Business Profile found via search');
      result.gbpGrade = 'F';
    } else {
      result.gbpScore = 20; // Minimum: we know it exists
      result.gbpGrade = 'D';
      result.gbpIssues.push('Profile exists but full audit requires Google API key');
    }
  } catch (err) {
    log.warn(`  Puppeteer GBP check failed: ${err.message}`);
  } finally {
    if (browser) await browser.close();
  }
  return result;
}

function scoreToGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}
