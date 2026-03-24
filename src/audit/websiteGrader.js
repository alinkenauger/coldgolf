import puppeteer from 'puppeteer';
import { log } from '../utils/logger.js';

/**
 * Overall website quality score.
 * Checks design, UX, CTA quality, booking flow, mobile experience.
 */

export async function gradeWebsite(lead) {
  const url = lead.website || (lead.domain ? `https://${lead.domain}` : null);

  const result = {
    websiteScore: 0,
    websiteMaxScore: 100,
    websiteGrade: 'F',
    websiteIssues: [],
    websiteDetails: {},
  };

  if (!url) {
    result.websiteIssues.push('No website — customers can\'t find or trust you online');
    return result;
  }

  log.step(`  Website quality check: ${url}`);

  let browser;
  try {
    browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 15000 });

    let score = 0;
    const issues = [];
    const details = {};

    // 1. Has a clear CTA (Book Now, Reserve, Call Us) — 20 pts
    const ctaCheck = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('a, button'));
      const ctaKeywords = ['book', 'reserve', 'schedule', 'call', 'contact', 'get started', 'sign up'];
      const ctaButtons = buttons.filter(b => {
        const text = (b.textContent || '').toLowerCase().trim();
        return ctaKeywords.some(kw => text.includes(kw));
      });
      return {
        hasCTA: ctaButtons.length > 0,
        ctaCount: ctaButtons.length,
        ctaTexts: ctaButtons.slice(0, 3).map(b => b.textContent.trim().substring(0, 30)),
      };
    });
    details.cta = ctaCheck;
    if (ctaCheck.hasCTA) {
      score += 20;
    } else {
      issues.push('No clear Call-to-Action (Book Now, Reserve, etc.) — visitors don\'t know what to do');
    }

    // 2. Online booking capability — 15 pts
    const bookingCheck = await page.evaluate(() => {
      const text = document.body?.textContent?.toLowerCase() || '';
      const hrefs = Array.from(document.querySelectorAll('a[href]')).map(a => a.href.toLowerCase());
      const hasBookingLink = hrefs.some(h =>
        h.includes('book') || h.includes('reserve') || h.includes('calendly') ||
        h.includes('acuity') || h.includes('square') || h.includes('mindbody') ||
        h.includes('vagaro') || h.includes('simulatorgolf') || h.includes('clubready')
      );
      const hasBookingForm = !!document.querySelector('form, iframe[src*="book"], iframe[src*="calendar"]');
      return { hasBookingLink, hasBookingForm };
    });
    details.booking = bookingCheck;
    if (bookingCheck.hasBookingLink || bookingCheck.hasBookingForm) {
      score += 15;
    } else {
      issues.push('No online booking system — losing customers who want to book at 10pm from their couch');
    }

    // 3. Contact info visible — 10 pts
    const contactCheck = await page.evaluate(() => {
      const text = document.body?.textContent || '';
      const hasPhone = /\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/.test(text);
      const hasEmail = /\S+@\S+\.\S+/.test(text);
      const hasAddress = /\d+\s+\w+\s+(st|street|ave|avenue|rd|road|blvd|dr|drive)/i.test(text);
      return { hasPhone, hasEmail, hasAddress };
    });
    details.contact = contactCheck;
    const contactPoints = [contactCheck.hasPhone, contactCheck.hasEmail, contactCheck.hasAddress].filter(Boolean).length;
    score += Math.round((contactPoints / 3) * 10);
    if (contactPoints < 2) {
      issues.push('Missing contact info (phone/email/address) — hard to reach = lost business');
    }

    // 4. Pricing/rates visible — 10 pts
    const pricingCheck = await page.evaluate(() => {
      const text = document.body?.textContent || '';
      return /\$\d+|pricing|rates|per hour|per bay/i.test(text);
    });
    details.hasPricing = pricingCheck;
    if (pricingCheck) {
      score += 10;
    } else {
      issues.push('No pricing shown — 67% of customers want to see prices before contacting');
    }

    // 5. Photos/visual content — 10 pts
    const photoCheck = await page.evaluate(() => {
      const imgs = document.querySelectorAll('img');
      const videos = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"]');
      return { imageCount: imgs.length, videoCount: videos.length };
    });
    details.media = photoCheck;
    if (photoCheck.imageCount >= 5) {
      score += 10;
    } else {
      score += Math.round((photoCheck.imageCount / 5) * 10);
      issues.push(`Only ${photoCheck.imageCount} images — show off your simulator bays!`);
    }
    if (photoCheck.videoCount > 0) score += 2; // Bonus

    // 6. Social proof (testimonials, reviews) — 10 pts
    const socialProof = await page.evaluate(() => {
      const text = document.body?.textContent?.toLowerCase() || '';
      return text.includes('review') || text.includes('testimonial') ||
             text.includes('5 star') || text.includes('customers say') ||
             text.includes('rated') || !!document.querySelector('[class*="review"], [class*="testimonial"]');
    });
    details.hasSocialProof = socialProof;
    if (socialProof) {
      score += 10;
    } else {
      issues.push('No reviews/testimonials on website — social proof drives 70% of purchase decisions');
    }

    // 7. Service descriptions — 10 pts
    const serviceCheck = await page.evaluate(() => {
      const text = document.body?.textContent?.toLowerCase() || '';
      const services = ['league', 'party', 'event', 'lesson', 'coaching', 'corporate',
        'birthday', 'happy hour', 'food', 'drink', 'bar', 'lounge'];
      const found = services.filter(s => text.includes(s));
      return { serviceCount: found.length, servicesFound: found };
    });
    details.services = serviceCheck;
    if (serviceCheck.serviceCount >= 3) {
      score += 10;
    } else {
      score += Math.round((serviceCheck.serviceCount / 3) * 10);
      issues.push('Not enough service variety shown — list leagues, parties, events, lessons, food & drink');
    }

    // 8. Modern design signals — 10 pts
    const designCheck = await page.evaluate(() => {
      const hasModernFont = !!document.querySelector('[style*="font-family"], link[href*="fonts.google"]');
      const hasFavicon = !!document.querySelector('link[rel*="icon"]');
      const hasSmoothScroll = !!document.querySelector('[style*="scroll-behavior"], html[style*="smooth"]');
      const hasAnimation = !!document.querySelector('[class*="animate"], [class*="fade"], [class*="slide"]');
      return { hasModernFont, hasFavicon, hasSmoothScroll, hasAnimation };
    });
    details.design = designCheck;
    const designPoints = Object.values(designCheck).filter(Boolean).length;
    score += Math.round((designPoints / 4) * 10);
    if (designPoints < 2) {
      issues.push('Website looks dated — modern design builds trust with younger demographics');
    }

    // 9. Mobile check (bonus — already partially checked in SEO) — 5 pts
    const mobileCheck = await page.evaluate(() => {
      return !!document.querySelector('meta[name="viewport"]');
    });
    if (mobileCheck) score += 5;

    result.websiteScore = Math.min(score, 100);
    result.websiteGrade = scoreToGrade(result.websiteScore);
    result.websiteIssues = issues;
    result.websiteDetails = details;

    log.info(`  Website: ${result.websiteScore}/100 (${result.websiteGrade})`);

  } catch (err) {
    log.warn(`  Website check failed: ${err.message}`);
    result.websiteIssues.push(`Website unreachable or broken: ${err.message}`);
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
