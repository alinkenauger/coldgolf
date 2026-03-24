import { checkGBP } from './gbpChecker.js';
import { checkSocialPresence } from './socialChecker.js';
import { auditSEO } from './seoAuditor.js';
import { gradeWebsite } from './websiteGrader.js';
import { log, sleep } from '../utils/logger.js';

/**
 * Runs all 4 audit checks and produces a combined score/grade.
 */
export async function runFullAudit(lead) {
  log.header(`Full Audit: ${lead.company}`);

  const gbp = await checkGBP(lead);
  await sleep(500);

  const social = await checkSocialPresence(lead);
  await sleep(500);

  const seo = await auditSEO(lead);
  await sleep(500);

  const website = await gradeWebsite(lead);

  // Combined overall score (weighted)
  const weights = {
    gbp: 0.25,      // 25% — Google Business Profile
    social: 0.15,   // 15% — Social media presence
    seo: 0.35,      // 35% — SEO + AIO (most important for the offer)
    website: 0.25,  // 25% — Website quality
  };

  const overallScore = Math.round(
    (gbp.gbpScore * weights.gbp) +
    (social.socialScore * weights.social) +
    (seo.seoScore * weights.seo) +
    (website.websiteScore * weights.website)
  );

  const overallGrade = scoreToGrade(overallScore);

  // Top 3 most impactful issues (for teaser email)
  const allIssues = [
    ...seo.aioIssues.map(i => ({ area: 'AIO', issue: i, priority: 1 })),
    ...seo.seoIssues.map(i => ({ area: 'SEO', issue: i, priority: 2 })),
    ...gbp.gbpIssues.map(i => ({ area: 'Google Business', issue: i, priority: 3 })),
    ...website.websiteIssues.map(i => ({ area: 'Website', issue: i, priority: 4 })),
    ...social.socialIssues.map(i => ({ area: 'Social', issue: i, priority: 5 })),
  ];

  allIssues.sort((a, b) => a.priority - b.priority);
  const topIssues = allIssues.slice(0, 3);

  const audit = {
    // Lead info
    company: lead.company,
    domain: lead.domain,
    website: lead.website,
    address: lead.address,

    // Scores
    overallScore,
    overallGrade,

    gbpScore: gbp.gbpScore,
    gbpGrade: gbp.gbpGrade,
    gbpIssues: gbp.gbpIssues,
    gbpDetails: gbp.gbpDetails,
    gbpUrl: gbp.gbpUrl,
    gbpFound: gbp.gbpFound,

    socialScore: social.socialScore,
    socialGrade: social.socialGrade,
    socialProfiles: social.socialProfiles,
    socialIssues: social.socialIssues,
    totalPlatforms: social.totalPlatforms,

    seoScore: seo.seoScore,
    seoGrade: seo.seoGrade,
    seoIssues: seo.seoIssues,
    aioScore: seo.aioScore,
    aioGrade: seo.aioGrade,
    aioIssues: seo.aioIssues,
    seoDetails: seo.seoDetails,

    websiteScore: website.websiteScore,
    websiteGrade: website.websiteGrade,
    websiteIssues: website.websiteIssues,
    websiteDetails: website.websiteDetails,

    topIssues,
    allIssues,
    auditDate: new Date().toISOString(),
  };

  log.header('Audit Complete');
  log.info(`Overall: ${overallScore}/100 (${overallGrade})`);
  log.info(`  GBP:     ${gbp.gbpScore}/100 (${gbp.gbpGrade})`);
  log.info(`  Social:  ${social.socialScore}/100 (${social.socialGrade})`);
  log.info(`  SEO/AIO: ${seo.seoScore}/100 (${seo.seoGrade})`);
  log.info(`  Website: ${website.websiteScore}/100 (${website.websiteGrade})`);

  return audit;
}

export async function auditAllLeads(leads) {
  log.header(`Running full audit on ${leads.length} leads`);
  const audits = [];

  for (let i = 0; i < leads.length; i++) {
    log.step(`[${i + 1}/${leads.length}]`);
    const audit = await runFullAudit(leads[i]);
    audits.push(audit);
    await sleep(1000);
  }

  // Summary stats
  const avgScore = Math.round(audits.reduce((s, a) => s + a.overallScore, 0) / audits.length);
  const gradeDistro = {};
  audits.forEach(a => { gradeDistro[a.overallGrade] = (gradeDistro[a.overallGrade] || 0) + 1; });

  log.header('Audit Summary');
  log.info(`Average score: ${avgScore}/100`);
  log.info(`Grade distribution: ${JSON.stringify(gradeDistro)}`);

  return audits;
}

function scoreToGrade(score) {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}
