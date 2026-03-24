import fs from 'fs';
import path from 'path';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

/**
 * Generates the TEASER report — this goes in the cold email.
 * Short, punchy, shows their scores and top 3 issues.
 * Goal: make them curious enough to reply "yes" for the full report.
 */

export function generateTeaserReport(audit) {
  const scoreBar = (score, max = 100) => {
    const filled = Math.round((score / max) * 10);
    return '█'.repeat(filled) + '░'.repeat(10 - filled) + ` ${score}/${max}`;
  };

  const gradeEmoji = (grade) => {
    const map = { A: '🟢', B: '🟡', C: '🟠', D: '🔴', F: '⛔' };
    return map[grade] || '❓';
  };

  const topIssues = audit.topIssues || [];

  const report = `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Online Visibility Snapshot
  ${audit.company}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Overall Score: ${gradeEmoji(audit.overallGrade)} ${audit.overallScore}/100 (${audit.overallGrade})

${gradeEmoji(audit.gbpGrade)} Google Business  ${scoreBar(audit.gbpScore)}
${gradeEmoji(audit.seoGrade)} SEO / AIO        ${scoreBar(audit.seoScore)}
${gradeEmoji(audit.websiteGrade)} Website Quality  ${scoreBar(audit.websiteScore)}
${gradeEmoji(audit.socialGrade)} Social Presence  ${scoreBar(audit.socialScore)}

Top Issues Found:
${topIssues.map((issue, i) => `  ${i + 1}. [${issue.area}] ${issue.issue}`).join('\n')}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim();

  return report;
}

/**
 * Generates the cold email body with the teaser report embedded.
 */
export function generateTeaserEmail(audit, lead) {
  const firstName = lead.firstName || 'there';
  const report = generateTeaserReport(audit);

  const email = {
    subject: `${audit.company}: Your AI search visibility score is ${audit.overallScore}/100`,
    body: `Hi ${firstName},

I was researching indoor golf simulator businesses in your area and ran a quick online visibility check on ${audit.company}.

Here's what I found:

${report}

${audit.aioScore < 20 ?
  `The biggest thing: Google's AI Overview (the new AI answers at the top of search results) currently has no way to recommend ${audit.company} to people searching for golf simulators nearby. That means you're invisible to the fastest-growing search channel.` :
  `Your site has some AIO basics, but there are clear gaps competitors could exploit to rank above you in AI search results.`
}

I can put together a complete report with specific fixes — no cost, no obligation. It'll show exactly what to change and the priority order.

Want me to send it over?

Best,
{{sender_name}}

P.S. This isn't a generic template — these scores are pulled directly from your website and Google listing.`,

    // Instantly/Smartlead custom variables
    customVariables: {
      company_name: audit.company,
      overall_score: audit.overallScore,
      overall_grade: audit.overallGrade,
      gbp_score: audit.gbpScore,
      seo_score: audit.seoScore,
      website_score: audit.websiteScore,
      social_score: audit.socialScore,
      top_issue_1: topIssues[0]?.issue || '',
      top_issue_2: topIssues[1]?.issue || '',
      top_issue_3: topIssues[2]?.issue || '',
      aio_score: audit.aioScore,
    },
  };

  const topIssues = audit.topIssues || [];

  return email;
}

/**
 * Generates teaser HTML report (for attachment or link).
 */
export function generateTeaserHTML(audit) {
  const gradeColor = (grade) => {
    const map = { A: '#22c55e', B: '#84cc16', C: '#f59e0b', D: '#ef4444', F: '#991b1b' };
    return map[grade] || '#6b7280';
  };

  const scoreBarHTML = (score, grade) => `
    <div style="background:#f3f4f6;border-radius:8px;height:24px;width:100%;position:relative;">
      <div style="background:${gradeColor(grade)};border-radius:8px;height:24px;width:${score}%;transition:width 1s;"></div>
      <span style="position:absolute;right:8px;top:2px;font-weight:bold;color:#374151;">${score}/100</span>
    </div>`;

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#ffffff;">

  <div style="text-align:center;padding:20px 0;">
    <h1 style="font-size:24px;margin:0;color:#111827;">Online Visibility Snapshot</h1>
    <p style="color:#6b7280;margin:4px 0 0;">${audit.company}</p>
  </div>

  <div style="text-align:center;padding:30px;background:${gradeColor(audit.overallGrade)}15;border-radius:16px;margin:20px 0;">
    <div style="font-size:64px;font-weight:800;color:${gradeColor(audit.overallGrade)};">${audit.overallGrade}</div>
    <div style="font-size:20px;color:#374151;">${audit.overallScore}/100</div>
  </div>

  <table style="width:100%;border-collapse:collapse;margin:20px 0;">
    <tr>
      <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;width:35%;font-weight:600;">Google Business</td>
      <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;">${scoreBarHTML(audit.gbpScore, audit.gbpGrade)}</td>
    </tr>
    <tr>
      <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;font-weight:600;">SEO / AIO</td>
      <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;">${scoreBarHTML(audit.seoScore, audit.seoGrade)}</td>
    </tr>
    <tr>
      <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;font-weight:600;">Website Quality</td>
      <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;">${scoreBarHTML(audit.websiteScore, audit.websiteGrade)}</td>
    </tr>
    <tr>
      <td style="padding:12px 0;font-weight:600;">Social Presence</td>
      <td style="padding:12px 0;">${scoreBarHTML(audit.socialScore, audit.socialGrade)}</td>
    </tr>
  </table>

  <div style="background:#fef3c7;border-radius:12px;padding:20px;margin:20px 0;">
    <h3 style="margin:0 0 12px;color:#92400e;">Top Issues Found</h3>
    ${(audit.topIssues || []).map((issue, i) => `
      <div style="padding:8px 0;border-bottom:${i < 2 ? '1px solid #fde68a' : 'none'};">
        <span style="color:#92400e;font-weight:600;">${issue.area}:</span>
        <span style="color:#78350f;">${issue.issue}</span>
      </div>
    `).join('')}
  </div>

  <div style="text-align:center;padding:20px;color:#9ca3af;font-size:12px;">
    Report generated ${new Date().toLocaleDateString()} | Scores based on live analysis
  </div>

</body>
</html>`;

  return html;
}

/**
 * Save teaser reports for all audited leads.
 */
export function saveTeaserReports(audits) {
  const reportsDir = path.join(config.outputDir, 'teaser-reports');
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

  for (const audit of audits) {
    const safeName = (audit.company || 'unknown').replace(/[^a-zA-Z0-9]/g, '_').substring(0, 50);

    // Save HTML version
    const html = generateTeaserHTML(audit);
    fs.writeFileSync(path.join(reportsDir, `${safeName}_teaser.html`), html);

    // Save text version
    const text = generateTeaserReport(audit);
    fs.writeFileSync(path.join(reportsDir, `${safeName}_teaser.txt`), text);
  }

  log.success(`Saved ${audits.length} teaser reports to ${reportsDir}`);
  return reportsDir;
}
