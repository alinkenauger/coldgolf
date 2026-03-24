import axios from 'axios';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

const INSTANTLY_BASE = 'https://api.instantly.ai/api/v1';

function getHeaders() {
  return { 'Content-Type': 'application/json' };
}

function getApiKey() {
  return config.campaigns.instantly.apiKey;
}

export async function uploadToInstantly(leads, campaignId = null) {
  const apiKey = getApiKey();
  const cId = campaignId || config.campaigns.instantly.campaignId;

  if (!apiKey || !cId) {
    log.error('INSTANTLY_API_KEY or INSTANTLY_CAMPAIGN_ID not set.');
    return null;
  }

  log.header(`Uploading ${leads.length} leads to Instantly`);

  // Format leads for Instantly
  const formatted = leads.map(l => ({
    email: l.ownerEmail,
    first_name: l.firstName || '',
    last_name: l.lastName || '',
    company_name: l.company || '',
    phone: l.phone || '',
    website: l.website || '',
    custom_variables: {
      title: l.ownerTitle || '',
      address: l.address || '',
      domain: l.domain || '',
      rating: l.rating || '',
      review_count: l.reviewCount || '',
      running_ads: l.runningAds ? 'Yes' : 'No',
    },
  }));

  try {
    // Upload leads in batches of 100
    const batchSize = 100;
    let uploaded = 0;

    for (let i = 0; i < formatted.length; i += batchSize) {
      const batch = formatted.slice(i, i + batchSize);

      const { data } = await axios.post(`${INSTANTLY_BASE}/lead/add`, {
        api_key: apiKey,
        campaign_id: cId,
        skip_if_in_workspace: true,
        leads: batch,
      }, { headers: getHeaders() });

      uploaded += batch.length;
      log.success(`  Uploaded batch: ${uploaded}/${formatted.length}`);
    }

    log.success(`All ${uploaded} leads uploaded to Instantly campaign ${cId}`);
    return { uploaded, campaignId: cId };
  } catch (err) {
    log.error(`Instantly upload failed: ${err.response?.data?.message || err.message}`);
    return null;
  }
}

export async function getCampaignReport(campaignId = null) {
  const apiKey = getApiKey();
  const cId = campaignId || config.campaigns.instantly.campaignId;

  if (!apiKey || !cId) {
    log.error('INSTANTLY_API_KEY or INSTANTLY_CAMPAIGN_ID not set.');
    return null;
  }

  try {
    // Get campaign analytics
    const { data } = await axios.get(`${INSTANTLY_BASE}/analytics/campaign/summary`, {
      params: { api_key: apiKey, campaign_id: cId },
    });

    const stats = data;

    log.header('Campaign Report - Instantly');
    log.info(`Campaign: ${cId}`);
    log.divider();

    const sent = stats.sent || 0;
    const opened = stats.opened || 0;
    const replied = stats.replied || 0;
    const bounced = stats.bounced || 0;

    const openRate = sent > 0 ? ((opened / sent) * 100).toFixed(1) : 0;
    const replyRate = sent > 0 ? ((replied / sent) * 100).toFixed(1) : 0;
    const bounceRate = sent > 0 ? ((bounced / sent) * 100).toFixed(1) : 0;

    log.info(`Sent:     ${sent}`);
    log.info(`Opens:    ${opened} (${openRate}%)`);
    log.info(`Replies:  ${replied} (${replyRate}%)`);
    log.info(`Bounces:  ${bounced} (${bounceRate}%)`);
    log.divider();

    // Flag issues
    const flags = [];
    if (bounceRate > 5) {
      flags.push(`BOUNCE RATE ${bounceRate}% > 5% — Check email verification or warm-up`);
      log.error(`FLAG: Bounce rate ${bounceRate}% exceeds 5%`);
    }
    if (replyRate < 1 && sent > 50) {
      flags.push(`REPLY RATE ${replyRate}% < 1% — Review subject lines and copy`);
      log.error(`FLAG: Reply rate ${replyRate}% is below 1%`);
    }
    if (openRate < 30 && sent > 50) {
      flags.push(`OPEN RATE ${openRate}% < 30% — Check deliverability and subject lines`);
      log.warn(`FLAG: Open rate ${openRate}% is below 30%`);
    }

    if (flags.length === 0) {
      log.success('No issues flagged. Campaign performing well.');
    }

    return {
      campaignId: cId,
      sent, opened, replied, bounced,
      openRate: parseFloat(openRate),
      replyRate: parseFloat(replyRate),
      bounceRate: parseFloat(bounceRate),
      flags,
    };
  } catch (err) {
    log.error(`Failed to pull report: ${err.response?.data?.message || err.message}`);
    return null;
  }
}
