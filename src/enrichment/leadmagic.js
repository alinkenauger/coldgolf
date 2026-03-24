import axios from 'axios';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

const LEADMAGIC_BASE = 'https://api.leadmagic.io/v1';

export async function enrichWithLeadMagic(lead) {
  const apiKey = config.enrichment.leadmagic.apiKey;
  if (!apiKey) return null;

  try {
    // Company enrichment
    const companyRes = await axios.post(`${LEADMAGIC_BASE}/company/enrich`, {
      domain: lead.domain,
    }, {
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
      },
    });

    const company = companyRes.data;

    // Email finder - try to find the owner
    const emailRes = await axios.post(`${LEADMAGIC_BASE}/email/find`, {
      domain: lead.domain,
      first_name: lead.firstName || '',
      last_name: lead.lastName || '',
    }, {
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
      },
    });

    const emailData = emailRes.data;

    if (emailData?.email) {
      log.success(`  LeadMagic found: ${emailData.email}`);
      return {
        ownerEmail: emailData.email,
        emailConfidence: emailData.confidence || 0,
        companySize: company?.employee_count || '',
        industry: company?.industry || '',
        enrichmentSource: 'leadmagic',
      };
    }

    if (company) {
      return {
        companySize: company.employee_count || '',
        industry: company.industry || '',
        companyLinkedin: company.linkedin_url || '',
        enrichmentSource: 'leadmagic_company_only',
      };
    }

    return null;
  } catch (err) {
    log.warn(`  LeadMagic miss for ${lead.domain}: ${err.message}`);
    return null;
  }
}
