import axios from 'axios';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

const APOLLO_BASE = 'https://api.apollo.io/v1';

export async function enrichWithApollo(lead) {
  const apiKey = config.enrichment.apollo.apiKey;
  if (!apiKey) return null;

  try {
    // First try to find the company
    const orgRes = await axios.post(`${APOLLO_BASE}/organizations/enrich`, {
      domain: lead.domain,
    }, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
      params: { api_key: apiKey },
    });

    const org = orgRes.data?.organization;

    // Then search for owner/decision maker
    const peopleRes = await axios.post(`${APOLLO_BASE}/mixed_people/search`, {
      organization_domains: [lead.domain],
      person_titles: [
        'owner', 'founder', 'co-founder', 'ceo', 'president',
        'general manager', 'managing partner', 'proprietor', 'director',
      ],
      page: 1,
      per_page: 5,
    }, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
      params: { api_key: apiKey },
    });

    const people = peopleRes.data?.people || [];
    const owner = people[0]; // Best match

    if (owner) {
      log.success(`  Apollo found: ${owner.first_name} ${owner.last_name} (${owner.title})`);
      return {
        firstName: owner.first_name,
        lastName: owner.last_name,
        ownerEmail: owner.email,
        ownerTitle: owner.title,
        linkedinUrl: owner.linkedin_url,
        companySize: org?.estimated_num_employees || '',
        industry: org?.industry || '',
        enrichmentSource: 'apollo',
      };
    }

    // If no people found but org exists, return org info
    if (org) {
      return {
        companySize: org.estimated_num_employees || '',
        industry: org.industry || '',
        enrichmentSource: 'apollo_org_only',
      };
    }

    return null;
  } catch (err) {
    if (err.response?.status === 429) {
      log.warn('  Apollo rate limited, waiting...');
      await new Promise(r => setTimeout(r, 10000));
    }
    log.warn(`  Apollo miss for ${lead.domain}: ${err.message}`);
    return null;
  }
}
