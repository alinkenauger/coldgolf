import fs from 'fs';
import path from 'path';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

/**
 * Generates the FULL report — sent when lead replies "yes".
 * Comprehensive breakdown with every issue, fix, and offer.
 */

export function generateFullReport(audit) {
  const gradeColor = (grade) => {
    const map = { A: '#22c55e', B: '#84cc16', C: '#f59e0b', D: '#ef4444', F: '#991b1b' };
    return map[grade] || '#6b7280';
  };

  const scoreBarHTML = (score, grade) => `
    <div style="background:#f3f4f6;border-radius:8px;height:28px;width:100%;position:relative;">
      <div style="background:${gradeColor(grade)};border-radius:8px;height:28px;width:${score}%;"></div>
      <span style="position:absolute;right:10px;top:4px;font-weight:bold;color:#374151;">${score}/100</span>
    </div>`;

  const issueRowHTML = (issue, priority) => {
    const colors = { 1: '#dc2626', 2: '#ea580c', 3: '#d97706', 4: '#2563eb', 5: '#6b7280' };
    const labels = { 1: 'CRITICAL', 2: 'HIGH', 3: 'MEDIUM', 4: 'LOW', 5: 'INFO' };
    const color = colors[priority] || '#6b7280';
    const label = labels[priority] || 'INFO';
    return `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;">
          <span style="background:${color};color:white;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;">${label}</span>
        </td>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;font-weight:600;">${issue.area}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${issue.issue}</td>
      </tr>`;
  };

  // Build fix recommendations based on issues
  const fixes = generateFixRecommendations(audit);

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Full AIO Optimization Report - ${audit.company}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; line-height: 1.6; }
    .container { max-width: 800px; margin: 0 auto; padding: 40px 20px; }
    .header { text-align: center; padding: 40px; background: linear-gradient(135deg, #1e3a5f 0%, #0f766e 100%); color: white; border-radius: 16px; margin-bottom: 30px; }
    .header h1 { font-size: 28px; margin-bottom: 8px; }
    .header p { opacity: 0.8; }
    .score-hero { text-align: center; padding: 40px; background: #f9fafb; border-radius: 16px; margin-bottom: 30px; }
    .score-hero .grade { font-size: 80px; font-weight: 800; }
    .score-hero .score-num { font-size: 24px; color: #6b7280; }
    .section { margin-bottom: 30px; background: white; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; }
    .section-header { padding: 20px; background: #f9fafb; border-bottom: 1px solid #e5e7eb; }
    .section-header h2 { font-size: 18px; display: flex; align-items: center; gap: 10px; }
    .section-body { padding: 20px; }
    .score-row { display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid #f3f4f6; }
    .score-row:last-child { border: none; }
    .fix-card { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 16px; margin-bottom: 12px; }
    .fix-card.high { background: #fef2f2; border-color: #fecaca; }
    .fix-card h4 { margin-bottom: 6px; }
    .fix-card p { font-size: 14px; color: #374151; }
    .offer-box { background: linear-gradient(135deg, #1e3a5f 0%, #0f766e 100%); color: white; border-radius: 16px; padding: 40px; text-align: center; margin: 30px 0; }
    .offer-box h2 { font-size: 24px; margin-bottom: 12px; }
    .offer-box .price { font-size: 48px; font-weight: 800; margin: 16px 0; }
    .offer-box .price-note { opacity: 0.8; font-size: 14px; }
    .offer-box .cta { display: inline-block; background: white; color: #1e3a5f; padding: 14px 40px; border-radius: 8px; font-weight: 700; text-decoration: none; margin-top: 20px; font-size: 16px; }
    .social-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .social-card { padding: 12px; border-radius: 8px; text-align: center; font-size: 13px; }
    .social-found { background: #f0fdf4; color: #166534; }
    .social-missing { background: #fef2f2; color: #991b1b; }
    table { width: 100%; border-collapse: collapse; }
    .footer { text-align: center; padding: 30px; color: #9ca3af; font-size: 12px; }
  </style>
</head>
<body>
<div class="container">

  <div class="header">
    <h1>Full AIO Optimization Report</h1>
    <p>${audit.company} | Generated ${new Date().toLocaleDateString()}</p>
  </div>

  <div class="score-hero">
    <div class="grade" style="color:${gradeColor(audit.overallGrade)}">${audit.overallGrade}</div>
    <div class="score-num">${audit.overallScore} / 100</div>
    <p style="color:#6b7280;margin-top:8px;">Overall Online Visibility Score</p>
  </div>

  <!-- Score Breakdown -->
  <div class="section">
    <div class="section-header"><h2>Score Breakdown</h2></div>
    <div class="section-body">
      <div class="score-row">
        <span style="font-weight:600;width:180px;">Google Business Profile</span>
        <span style="font-weight:700;color:${gradeColor(audit.gbpGrade)}">${audit.gbpGrade}</span>
        <div style="flex:1;margin-left:16px;">${scoreBarHTML(audit.gbpScore, audit.gbpGrade)}</div>
      </div>
      <div class="score-row">
        <span style="font-weight:600;width:180px;">SEO / AIO Readiness</span>
        <span style="font-weight:700;color:${gradeColor(audit.seoGrade)}">${audit.seoGrade}</span>
        <div style="flex:1;margin-left:16px;">${scoreBarHTML(audit.seoScore, audit.seoGrade)}</div>
      </div>
      <div class="score-row">
        <span style="font-weight:600;width:180px;">Website Quality</span>
        <span style="font-weight:700;color:${gradeColor(audit.websiteGrade)}">${audit.websiteGrade}</span>
        <div style="flex:1;margin-left:16px;">${scoreBarHTML(audit.websiteScore, audit.websiteGrade)}</div>
      </div>
      <div class="score-row">
        <span style="font-weight:600;width:180px;">Social Presence</span>
        <span style="font-weight:700;color:${gradeColor(audit.socialGrade)}">${audit.socialGrade}</span>
        <div style="flex:1;margin-left:16px;">${scoreBarHTML(audit.socialScore, audit.socialGrade)}</div>
      </div>
    </div>
  </div>

  <!-- AIO Section (Main Sell) -->
  <div class="section">
    <div class="section-header"><h2>🤖 AI Overview (AIO) Readiness — ${audit.aioGrade}</h2></div>
    <div class="section-body">
      <p style="margin-bottom:16px;">When someone searches "golf simulator near me," Google now shows an <strong>AI-generated answer</strong> at the top of the page — before any traditional results. This is called <strong>AI Overview (AIO)</strong>. Businesses optimized for AIO get recommended directly by Google's AI.</p>

      <p style="margin-bottom:16px;"><strong>Your AIO Score: ${audit.aioScore}/35</strong></p>

      ${audit.aioIssues.length > 0 ? `
        <h4 style="margin:16px 0 8px;color:#dc2626;">Issues preventing AIO visibility:</h4>
        <ul style="padding-left:20px;">
          ${audit.aioIssues.map(i => `<li style="margin-bottom:8px;">${i}</li>`).join('')}
        </ul>
      ` : '<p style="color:#16a34a;font-weight:600;">Looking good! Your site has solid AIO fundamentals.</p>'}
    </div>
  </div>

  <!-- All Issues -->
  <div class="section">
    <div class="section-header"><h2>All Issues Found (${(audit.allIssues || []).length})</h2></div>
    <div class="section-body">
      <table>
        <thead>
          <tr style="border-bottom:2px solid #e5e7eb;">
            <th style="padding:10px;text-align:left;width:80px;">Priority</th>
            <th style="padding:10px;text-align:left;width:140px;">Area</th>
            <th style="padding:10px;text-align:left;">Issue</th>
          </tr>
        </thead>
        <tbody>
          ${(audit.allIssues || []).map(i => issueRowHTML(i, i.priority)).join('')}
        </tbody>
      </table>
    </div>
  </div>

  <!-- Fix Recommendations -->
  <div class="section">
    <div class="section-header"><h2>Recommended Fixes (Priority Order)</h2></div>
    <div class="section-body">
      ${fixes.map(fix => `
        <div class="fix-card ${fix.priority <= 2 ? 'high' : ''}">
          <h4>${fix.title}</h4>
          <p>${fix.description}</p>
          <p style="margin-top:6px;font-size:12px;color:#6b7280;">Estimated impact: +${fix.scoreImpact} points | Effort: ${fix.effort}</p>
        </div>
      `).join('')}
    </div>
  </div>

  <!-- Social Media Status -->
  <div class="section">
    <div class="section-header"><h2>Social Media Presence</h2></div>
    <div class="section-body">
      <div class="social-grid">
        ${['facebook', 'instagram', 'tiktok', 'youtube', 'linkedin', 'twitter'].map(platform => {
          const found = audit.socialProfiles && audit.socialProfiles[platform];
          return `<div class="social-card ${found ? 'social-found' : 'social-missing'}">
            <strong>${platform.charAt(0).toUpperCase() + platform.slice(1)}</strong><br>
            ${found ? '✓ Found' : '✗ Not Found'}
          </div>`;
        }).join('')}
      </div>
    </div>
  </div>

  <!-- THE OFFER -->
  <div class="offer-box">
    <h2>Let Us Fix This For You</h2>
    <p>We'll optimize your website, Google Business Profile, and online presence for AI search visibility.</p>

    <div class="price">$297</div>
    <div class="price-note">One-time AIO Optimization Package</div>

    <p style="margin-top:16px;font-size:14px;opacity:0.9;">Includes: Schema.org setup • FAQ page creation • Google Business optimization • Meta tag fixes • Local SEO cleanup</p>

    <a href="{{booking_link}}" class="cta">Get Started →</a>
  </div>

  <!-- What's Included -->
  <div class="section">
    <div class="section-header"><h2>What's Included in the $297 Package</h2></div>
    <div class="section-body">
      <ul style="padding-left:20px;">
        <li style="margin-bottom:10px;"><strong>LocalBusiness Schema.org Markup</strong> — So Google's AI knows you're a golf simulator business with hours, prices, and location</li>
        <li style="margin-bottom:10px;"><strong>FAQ Page with Schema</strong> — AI Overview's #1 source for answers. We create 10-15 FAQs about your business</li>
        <li style="margin-bottom:10px;"><strong>Meta Tags & Title Optimization</strong> — Target "golf simulator near me" and location-specific keywords</li>
        <li style="margin-bottom:10px;"><strong>Google Business Profile Cleanup</strong> — Photos, categories, description, and Q&A optimization</li>
        <li style="margin-bottom:10px;"><strong>Core Web Vitals Quick Fixes</strong> — Page speed, mobile, and technical SEO improvements</li>
        <li style="margin-bottom:10px;"><strong>30-Day Follow-Up Report</strong> — We'll re-run your audit to show the improvement</li>
      </ul>
    </div>
  </div>

  <div class="footer">
    <p>This report was generated specifically for ${audit.company} on ${new Date().toLocaleDateString()}.</p>
    <p>Scores based on live analysis of your website, Google Business Profile, and social presence.</p>
  </div>

</div>
</body>
</html>`;

  return html;
}

/**
 * Generate prioritized fix recommendations from audit data.
 */
function generateFixRecommendations(audit) {
  const fixes = [];

  // AIO fixes (highest priority)
  if (audit.aioScore < 10) {
    fixes.push({
      title: 'Add Schema.org LocalBusiness Structured Data',
      description: 'This is the single most impactful change. Add JSON-LD structured data with your business name, address, hours, price range, and services. This tells Google\'s AI exactly what your business is.',
      scoreImpact: 15,
      effort: 'Low (1-2 hours)',
      priority: 1,
      automatable: true,
    });
  }

  if (!audit.seoDetails?.hasFAQ) {
    fixes.push({
      title: 'Create an FAQ Page with FAQ Schema',
      description: 'Build a page with 10-15 common questions: "How much does a golf simulator cost per hour?", "Can I bring my own clubs?", "Do you serve food and drinks?". Mark it up with FAQPage schema. AI Overview cites FAQ content more than any other format.',
      scoreImpact: 12,
      effort: 'Medium (2-3 hours)',
      priority: 1,
      automatable: true,
    });
  }

  if (audit.gbpScore < 50) {
    fixes.push({
      title: 'Optimize Google Business Profile',
      description: 'Add 15+ high-quality photos of your simulator bays, lounge area, and events. Write a keyword-rich business description. Add all services as products. Respond to every review. Set up Google Posts for events and specials.',
      scoreImpact: 20,
      effort: 'Medium (3-4 hours)',
      priority: 2,
      automatable: false,
    });
  }

  if (!audit.seoDetails?.titleOptimized) {
    fixes.push({
      title: 'Fix Title Tags and Meta Descriptions',
      description: 'Your title tag should include "Indoor Golf Simulator" + your city name. Meta description should mention booking, pricing, and your unique selling points.',
      scoreImpact: 8,
      effort: 'Low (30 min)',
      priority: 2,
      automatable: true,
    });
  }

  if (!audit.seoDetails?.https) {
    fixes.push({
      title: 'Enable HTTPS',
      description: 'Your site is not secure. Install an SSL certificate (most hosts offer free ones). Google penalizes non-HTTPS sites.',
      scoreImpact: 5,
      effort: 'Low (30 min)',
      priority: 2,
      automatable: false,
    });
  }

  if (!audit.seoDetails?.mobileResponsive) {
    fixes.push({
      title: 'Make Website Mobile-Responsive',
      description: '60%+ of "golf simulator near me" searches are on mobile. Your site needs a viewport meta tag and responsive CSS.',
      scoreImpact: 10,
      effort: 'Medium-High',
      priority: 3,
      automatable: false,
    });
  }

  if (!audit.seoDetails?.hasLocationContent) {
    fixes.push({
      title: 'Add Location-Specific Content',
      description: 'Create a page or section mentioning your city, neighborhood, and nearby landmarks. Use phrases like "Located in [City]" and "Serving [Area]". This helps with "near me" searches.',
      scoreImpact: 8,
      effort: 'Low (1 hour)',
      priority: 3,
      automatable: true,
    });
  }

  if (audit.socialScore < 30) {
    fixes.push({
      title: 'Establish Social Media Presence',
      description: 'At minimum: Facebook page (for local discovery), Instagram (showcase your space), and TikTok (golf sim content goes viral). Post 3x/week minimum.',
      scoreImpact: 15,
      effort: 'High (ongoing)',
      priority: 4,
      automatable: false,
    });
  }

  if (!audit.websiteDetails?.cta?.hasCTA) {
    fixes.push({
      title: 'Add Clear Call-to-Action Buttons',
      description: 'Add "Book a Bay" or "Reserve Now" buttons in your header, hero section, and at least 2 other spots on the page. Link them to your booking system.',
      scoreImpact: 10,
      effort: 'Low (1 hour)',
      priority: 3,
      automatable: true,
    });
  }

  return fixes.sort((a, b) => a.priority - b.priority);
}

/**
 * Save full reports for leads.
 */
export function saveFullReports(audits) {
  const reportsDir = path.join(config.outputDir, 'full-reports');
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

  for (const audit of audits) {
    const safeName = (audit.company || 'unknown').replace(/[^a-zA-Z0-9]/g, '_').substring(0, 50);
    const html = generateFullReport(audit);
    fs.writeFileSync(path.join(reportsDir, `${safeName}_full_report.html`), html);
  }

  log.success(`Saved ${audits.length} full reports to ${reportsDir}`);
  return reportsDir;
}
