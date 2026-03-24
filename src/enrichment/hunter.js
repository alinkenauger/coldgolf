import axios from 'axios';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

const HUNTER_BASE = 'https://api.hunter.io/v2';

export async function enrichWithHunter(lead) {
  const apiKey = config.enrichment.hunter.apiKey;
  if (!apiKey) return null;

  try {
    // Domain search to find email patterns and people
    const { data } = await axios.get(`${HUNTER_BASE}/domain-search`, {
      params: {
        domain: lead.domain,
        api_key: apiKey,
        limit: 10,
        type: 'personal', // Prefer personal emails over generic
      },
    });

    const result = data?.data;
    if (!result) return null;

    // Look for owner/decision maker emails
    const emails = result.emails || [];
    const ownerEmail = emails.find(e =>
      e.position && /owner|founder|ceo|president|director|manager/i.test(e.position)
    ) || emails.find(e => e.type === 'personal') || emails[0];

    if (ownerEmail) {
      log.success(`  Hunter found: ${ownerEmail.first_name} ${ownerEmail.last_name} (${ownerEmail.value})`);
      return {
        firstName: ownerEmail.first_name || '',
        lastName: ownerEmail.last_name || '',
        ownerEmail: ownerEmail.value,
        ownerTitle: ownerEmail.position || '',
        linkedinUrl: ownerEmail.linkedin || '',
        emailConfidence: ownerEmail.confidence || 0,
        enrichmentSource: 'hunter',
      };
    }

    // If we found the email pattern but no specific person
    if (result.pattern) {
      return {
        emailPattern: result.pattern,
        enrichmentSource: 'hunter_pattern_only',
      };
    }

    return null;
  } catch (err) {
    log.warn(`  Hunter miss for ${lead.domain}: ${err.message}`);
    return null;
  }
}
