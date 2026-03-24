import puppeteer from 'puppeteer';
import { log, sleep } from '../utils/logger.js';

/**
 * SEO and AIO (AI Overview Optimization) auditor.
 * Checks on-page SEO, structured data, AIO-readiness, and technical SEO.
 *
 * AIO = AI Overview — Google's AI-generated answers at the top of search.
 * Businesses optimized for AIO get cited in AI answers for massive visibility.
 */

const SEO_CRITERIA = {
  titleTag: { weight: 8 },
  metaDescription: { weight: 6 },
  h1Tag: { weight: 6 },
  headingStructure: { weight: 5 },
  imageAltTags: { weight: 5 },
  internalLinks: { weight: 5 },
  keywordPresence: { weight: 5 },
  httpsEnabled: { weight: 5 },
  mobileResponsive: { weight: 8 },
  pageSpeed: { weight: 7 },
  canonicalTag: { weight: 5 },
  structuredData: { weight: 10 },
  faqContent: { weight: 8 },
  serviceDescriptions: { weight: 7 },
  locationPages: { weight: 5 },
  contentDepth: { weight: 5 },
};

const GOLF_SIM_KEYWORDS = [
  'golf simulator', 'indoor golf', 'virtual golf', 'trackman',
  'golf bay', 'golf lounge', 'sim golf', 'golf experience',
  'golf league', 'golf party', 'golf event', 'book a bay',
  'hourly rental', 'golf simulator rental', 'golf bar',
];

export async function auditSEO(lead) {
  const url = lead.website || (lead.domain ? `https://${lead.domain}` : null);

  const result = {
    seoScore: 0,
    seoMaxScore: 100,
    seoGrade: 'F',
    aioScore: 0,
    aioMaxScore: 35,
    aioGrade: 'F',
    seoIssues: [],
    aioIssues: [],
    seoDetails: {},
  };

  if (!url) {
    result.seoIssues.push('NO WEBSITE — completely invisible online');
    result.aioIssues.push('No website means zero chance of appearing in AI search results');
    return result;
  }

  log.step(`  SEO/AIO audit: ${url}`);

  let browser;
  try {
    browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    const startTime = Date.now();
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 15000 });
    const loadTime = (Date.now() - startTime) / 1000;

    // Extract all page data in a single browser call to minimize evaluate usage
    const pageData = await page.evaluate(() => {
      const body = document.body || {};
      const bodyText = body.textContent || '';

      // Title
      const title = document.title || '';

      // Meta description
      const metaEl = document.querySelector('meta[name="description"]');
      const metaDesc = metaEl ? metaEl.content : '';

      // Headings
      const h1Elements = document.querySelectorAll('h1');
      const h1Texts = Array.from(h1Elements).map(h => h.textContent.trim());
      const h2Count = document.querySelectorAll('h2').length;
      const h3Count = document.querySelectorAll('h3').length;

      // Images
      const imgs = document.querySelectorAll('img');
      const imgTotal = imgs.length;
      const imgWithAlt = Array.from(imgs).filter(i => i.alt && i.alt.trim()).length;

      // Links
      const allLinks = Array.from(document.querySelectorAll('a[href]')).map(a => a.href);

      // HTTPS check via canonical or current URL
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      const hasCanonical = !!canonicalEl;

      // Mobile viewport
      const hasViewport = !!document.querySelector('meta[name="viewport"]');

      // Structured data
      const ldScripts = document.querySelectorAll('script[type="application/ld+json"]');
      const schemas = Array.from(ldScripts).map(s => {
        try { return JSON.parse(s.textContent); } catch { return null; }
      }).filter(Boolean);
      const schemaTypes = schemas.map(s => s['@type']).filter(Boolean);

      // FAQ detection
      const hasFAQSchema = !!document.querySelector('[itemtype*="FAQPage"]');
      const textLower = bodyText.toLowerCase();
      const hasFAQText = textLower.includes('frequently asked') ||
                         textLower.includes('common questions') ||
                         textLower.includes('faq');

      // Services/pricing
      const hasPrice = /\$\d+/.test(bodyText) || textLower.includes('pricing') || textLower.includes('rates');
      const hasBooking = textLower.includes('book') || textLower.includes('reserve') || textLower.includes('schedule');

      // Location
      const hasAddress = /\d+\s+\w+\s+(st|street|ave|avenue|rd|road|blvd|dr|drive|way|ln|lane)/i.test(bodyText);
      const hasLocationText = textLower.includes('located in') || textLower.includes('serving');

      // Word count
      const wordCount = bodyText.split(/\s+/).length;

      return {
        title,
        metaDesc,
        h1Texts,
        h1Count: h1Elements.length,
        h2Count,
        h3Count,
        imgTotal,
        imgWithAlt,
        allLinks,
        hasCanonical,
        hasViewport,
        schemas: schemas.length,
        schemaTypes,
        hasFAQ: hasFAQSchema || hasFAQText,
        hasPrice,
        hasBooking,
        hasAddress: hasAddress || hasLocationText,
        wordCount,
        bodyTextLower: textLower.substring(0, 5000), // Limit size
      };
    });

    let score = 0;
    let aioScore = 0;
    const issues = [];
    const aioIssues = [];
    const details = {};

    // ──── ON-PAGE SEO ────────────────────────────────

    // Title tag
    details.title = pageData.title;
    if (pageData.title && pageData.title.length > 10) {
      const hasKeyword = GOLF_SIM_KEYWORDS.some(kw => pageData.title.toLowerCase().includes(kw));
      if (hasKeyword) {
        score += SEO_CRITERIA.titleTag.weight;
        details.titleOptimized = true;
      } else {
        score += SEO_CRITERIA.titleTag.weight / 2;
        issues.push(`Title "${pageData.title.substring(0, 50)}..." doesn't mention golf simulator keywords`);
        details.titleOptimized = false;
      }
    } else {
      issues.push('Missing or too-short title tag — the #1 on-page SEO factor');
    }

    // Meta description
    details.metaDescription = pageData.metaDesc ? pageData.metaDesc.substring(0, 100) : '';
    if (pageData.metaDesc && pageData.metaDesc.length > 50) {
      score += SEO_CRITERIA.metaDescription.weight;
    } else {
      issues.push('No meta description — Google will auto-generate one (usually badly)');
    }

    // H1 tag
    details.h1Count = pageData.h1Count;
    if (pageData.h1Count === 1) {
      score += SEO_CRITERIA.h1Tag.weight;
      const hasKw = GOLF_SIM_KEYWORDS.some(kw => (pageData.h1Texts[0] || '').toLowerCase().includes(kw));
      if (!hasKw) {
        issues.push(`H1 "${(pageData.h1Texts[0] || '').substring(0, 40)}..." missing golf simulator keywords`);
        score -= 2;
      }
    } else if (pageData.h1Count > 1) {
      score += SEO_CRITERIA.h1Tag.weight / 2;
      issues.push(`${pageData.h1Count} H1 tags found — should have exactly 1`);
    } else {
      issues.push('No H1 heading — confuses search engines about page topic');
    }

    // Heading hierarchy
    details.headings = { h1: pageData.h1Count, h2: pageData.h2Count, h3: pageData.h3Count };
    if (pageData.h1Count >= 1 && pageData.h2Count >= 2) {
      score += SEO_CRITERIA.headingStructure.weight;
    } else {
      issues.push('Poor heading structure — need H1, H2, H3 hierarchy for SEO');
    }

    // Image alt tags
    details.images = { total: pageData.imgTotal, withAlt: pageData.imgWithAlt };
    if (pageData.imgTotal > 0) {
      const altRatio = pageData.imgWithAlt / pageData.imgTotal;
      if (altRatio >= 0.8) {
        score += SEO_CRITERIA.imageAltTags.weight;
      } else {
        score += Math.round(altRatio * SEO_CRITERIA.imageAltTags.weight);
        issues.push(`${pageData.imgTotal - pageData.imgWithAlt}/${pageData.imgTotal} images missing alt text`);
      }
    }

    // Internal links
    const domain = lead.domain || '';
    const internalCount = pageData.allLinks.filter(l => l.includes(domain)).length;
    details.internalLinks = internalCount;
    if (internalCount >= 5) {
      score += SEO_CRITERIA.internalLinks.weight;
    } else {
      issues.push(`Only ${internalCount} internal links — weak site structure for crawlers`);
    }

    // Keywords in body
    const keywordHits = GOLF_SIM_KEYWORDS.filter(kw => pageData.bodyTextLower.includes(kw));
    details.keywordsFound = keywordHits.length;
    if (keywordHits.length >= 3) {
      score += SEO_CRITERIA.keywordPresence.weight;
    } else {
      score += Math.round((keywordHits.length / 3) * SEO_CRITERIA.keywordPresence.weight);
      issues.push(`Only ${keywordHits.length} golf-related keywords found — under-optimized content`);
    }

    // ──── TECHNICAL SEO ──────────────────────────────

    // HTTPS
    const isHttps = url.startsWith('https');
    details.https = isHttps;
    if (isHttps) {
      score += SEO_CRITERIA.httpsEnabled.weight;
    } else {
      issues.push('NOT using HTTPS — Google flags this as "Not Secure"');
    }

    // Mobile responsive
    details.mobileResponsive = pageData.hasViewport;
    if (pageData.hasViewport) {
      score += SEO_CRITERIA.mobileResponsive.weight;
    } else {
      issues.push('Not mobile-responsive — 60%+ of searches are mobile');
    }

    // Page speed
    details.loadTime = loadTime;
    if (loadTime < 2) {
      score += SEO_CRITERIA.pageSpeed.weight;
    } else if (loadTime < 3) {
      score += SEO_CRITERIA.pageSpeed.weight / 2;
      issues.push(`Page loads in ${loadTime.toFixed(1)}s — should be under 2 seconds`);
    } else {
      issues.push(`SLOW: ${loadTime.toFixed(1)}s load time — visitors leave after 3 seconds`);
    }

    // Canonical
    details.canonical = pageData.hasCanonical;
    if (pageData.hasCanonical) {
      score += SEO_CRITERIA.canonicalTag.weight;
    } else {
      issues.push('No canonical tag — risk of duplicate content issues');
    }

    // ──── AIO OPTIMIZATION ───────────────────────────

    // Structured data
    details.structuredData = pageData.schemas > 0;
    details.schemaTypes = pageData.schemaTypes;
    if (pageData.schemas > 0) {
      aioScore += SEO_CRITERIA.structuredData.weight;
      const hasLocal = pageData.schemaTypes.some(t =>
        t.includes('LocalBusiness') || t.includes('SportsActivity') || t.includes('Entertainment')
      );
      if (!hasLocal) {
        aioIssues.push('Has structured data but missing LocalBusiness schema — AI can\'t understand your business type');
      }
    } else {
      aioIssues.push('NO structured data (Schema.org) — AI search engines can\'t understand your business');
    }

    // FAQ content
    details.hasFAQ = pageData.hasFAQ;
    if (pageData.hasFAQ) {
      aioScore += SEO_CRITERIA.faqContent.weight;
    } else {
      aioIssues.push('No FAQ section — AI Overview LOVES citing Q&A content. This is the #1 AIO opportunity.');
    }

    // Service descriptions
    details.hasPrice = pageData.hasPrice;
    details.hasBooking = pageData.hasBooking;
    if (pageData.hasPrice && pageData.hasBooking) {
      aioScore += SEO_CRITERIA.serviceDescriptions.weight;
    } else {
      if (!pageData.hasPrice) aioIssues.push('No pricing visible — AI can\'t recommend you for "golf simulator prices near me"');
      if (!pageData.hasBooking) aioIssues.push('No booking/reservation option visible on homepage');
    }

    // Location content
    details.hasLocationContent = pageData.hasAddress;
    if (pageData.hasAddress) {
      aioScore += SEO_CRITERIA.locationPages.weight;
    } else {
      aioIssues.push('No location-specific content — AI doesn\'t know where you are for "near me" queries');
    }

    // Content depth
    details.wordCount = pageData.wordCount;
    if (pageData.wordCount >= 500) {
      aioScore += SEO_CRITERIA.contentDepth.weight;
    } else {
      aioIssues.push(`Only ~${pageData.wordCount} words — thin content. AI skips pages without substance.`);
    }

    // ──── FINAL SCORES ───────────────────────────────
    result.seoScore = score + aioScore;
    result.aioScore = aioScore;
    result.seoGrade = scoreToGrade(score + aioScore);
    result.aioGrade = scoreToGrade(Math.round((aioScore / 35) * 100));
    result.seoIssues = issues;
    result.aioIssues = aioIssues;
    result.seoDetails = details;

    log.info(`  SEO: ${score}/65 | AIO: ${aioScore}/35 | Combined: ${score + aioScore}/100 (${result.seoGrade})`);

  } catch (err) {
    log.warn(`  SEO audit failed for ${url}: ${err.message}`);
    result.seoIssues.push(`Website couldn't be analyzed: ${err.message}`);
    if (err.message.includes('net::ERR') || err.message.includes('timeout')) {
      result.seoIssues.push('Website may be DOWN or extremely slow');
    }
  } finally {
    if (browser) await browser.close();
  }

  return result;
}

function scoreToGrade(score) {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}
