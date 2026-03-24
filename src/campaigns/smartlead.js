import axios from 'axios';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

const SMARTLEAD_BASE = 'https://server.smartlead.ai/api/v1';

export async function uploadToSmartlead(leads, campaignId = null) {
  const apiKey = config.campaigns.smartlead.apiKey;
  const cId = campaignId || config.campaigns.smartlead.campaignId;

  if (!apiKey || !cId) {
    log.error('SMARTLEAD_API_KEY or SMARTLEAD_CAMPAIGN_ID not set.');
    return null;
  }

  log.header(`Uploading ${leads.length} leads to Smartlead`);

  const formatted = leads.map(l => ({
    email: l.ownerEmail,
    first_name: l.firstName || '',
    last_name: l.lastName || '',
    company: l.company || '',
    phone: l.phone || '',
    custom_fields: {
      website: l.website || '',
      title: l.ownerTitle || '',
      address: l.address || '',
      running_ads: l.runningAds ? 'Yes' : 'No',
      rating: String(l.rating || ''),
    },
  }));

  try {
    const { data } = await axios.post(
      `${SMARTLEAD_BASE}/campaigns/${cId}/leads`,
      { lead_list: formatted },
      { params: { api_key: apiKey }, headers: { 'Content-Type': 'application/json' } }
    );

    log.success(`Uploaded ${formatted.length} leads to Smartlead campaign ${cId}`);
    return { uploaded: formatted.length, campaignId: cId, response: data };
  } catch (err) {
    log.error(`Smartlead upload failed: ${err.response?.data?.message || err.message}`);
    return null;
  }
}

export async function getSmartleadReport(campaignId = null) {
  const apiKey = config.campaigns.smartlead.apiKey;
  const cId = campaignId || config.campaigns.smartlead.campaignId;

  if (!apiKey || !cId) {
    log.error('SMARTLEAD_API_KEY or SMARTLEAD_CAMPAIGN_ID not set.');
    return null;
  }

  try {
    const { data } = await axios.get(
      `${SMARTLEAD_BASE}/campaigns/${cId}/analytics`,
      { params: { api_key: apiKey } }
    );

    log.header('Campaign Report - Smartlead');
    log.info(`Campaign: ${cId}`);
    log.divider();

    const sent = data.sent_count || 0;
    const opened = data.open_count || 0;
    const replied = data.reply_count || 0;
    const bounced = data.bounce_count || 0;

    const openRate = sent > 0 ? ((opened / sent) * 100).toFixed(1) : 0;
    const replyRate = sent > 0 ? ((replied / sent) * 100).toFixed(1) : 0;
    const bounceRate = sent > 0 ? ((bounced / sent) * 100).toFixed(1) : 0;

    log.info(`Sent:     ${sent}`);
    log.info(`Opens:    ${opened} (${openRate}%)`);
    log.info(`Replies:  ${replied} (${replyRate}%)`);
    log.info(`Bounces:  ${bounced} (${bounceRate}%)`);
    log.divider();

    const flags = [];
    if (bounceRate > 5) {
      flags.push(`BOUNCE RATE ${bounceRate}% > 5%`);
      log.error(`FLAG: Bounce rate ${bounceRate}% exceeds 5%`);
    }
    if (replyRate < 1 && sent > 50) {
      flags.push(`REPLY RATE ${replyRate}% < 1%`);
      log.error(`FLAG: Reply rate ${replyRate}% is below 1%`);
    }

    if (flags.length === 0) log.success('No issues flagged.');

    return { campaignId: cId, sent, opened, replied, bounced, openRate: parseFloat(openRate), replyRate: parseFloat(replyRate), bounceRate: parseFloat(bounceRate), flags };
  } catch (err) {
    log.error(`Failed to pull report: ${err.message}`);
    return null;
  }
}
