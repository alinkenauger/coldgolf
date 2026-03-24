import axios from 'axios';
import { config } from '../utils/config.js';
import { log, sleep } from '../utils/logger.js';

const ZEROBOUNCE_BASE = 'https://api.zerobounce.net/v2';

async function verifyWithZeroBounce(email) {
  const apiKey = config.verification.zerobounce.apiKey;
  if (!apiKey) return null;

  try {
    const { data } = await axios.get(`${ZEROBOUNCE_BASE}/validate`, {
      params: {
        api_key: apiKey,
        email,
        ip_address: '', // optional
      },
    });

    return {
      status: data.status, // valid, invalid, catch-all, unknown, spamtrap, abuse, do_not_mail
      subStatus: data.sub_status,
      freeEmail: data.free_email,
      mxFound: data.mx_found,
      smtpProvider: data.smtp_provider,
    };
  } catch (err) {
    log.warn(`  ZeroBounce error for ${email}: ${err.message}`);
    return null;
  }
}

// Basic syntax check before hitting APIs
function isValidEmailSyntax(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function verifyEmails(leads) {
  log.header(`Verifying emails for ${leads.length} leads`);

  const hasApi = !!config.verification.zerobounce.apiKey;
  if (!hasApi) {
    log.warn('No ZEROBOUNCE_API_KEY set. Running syntax-only verification.');
  }

  let valid = 0;
  let invalid = 0;
  let unverified = 0;

  const verified = [];

  for (let i = 0; i < leads.length; i++) {
    const lead = { ...leads[i] };

    if (!lead.ownerEmail) {
      lead.emailVerified = 'no_email';
      unverified++;
      verified.push(lead);
      continue;
    }

    if (!isValidEmailSyntax(lead.ownerEmail)) {
      lead.emailVerified = 'invalid_syntax';
      invalid++;
      verified.push(lead);
      continue;
    }

    log.step(`[${i + 1}/${leads.length}] Verifying: ${lead.ownerEmail}`);

    if (hasApi) {
      const result = await verifyWithZeroBounce(lead.ownerEmail);
      if (result) {
        lead.emailVerified = result.status;
        lead.emailSubStatus = result.subStatus || '';
        lead.smtpProvider = result.smtpProvider || '';

        if (result.status === 'valid') {
          valid++;
          log.success(`  Valid: ${lead.ownerEmail}`);
        } else if (result.status === 'catch-all') {
          valid++; // Catch-all is usually sendable
          lead.emailVerified = 'catch-all';
          log.info(`  Catch-all: ${lead.ownerEmail}`);
        } else {
          invalid++;
          log.warn(`  ${result.status}: ${lead.ownerEmail}`);
        }
      } else {
        lead.emailVerified = 'api_error';
        unverified++;
      }
      await sleep(500);
    } else {
      lead.emailVerified = 'syntax_ok';
      valid++;
    }

    verified.push(lead);
  }

  log.header('Verification Summary');
  log.success(`Valid: ${valid}`);
  log.error(`Invalid: ${invalid}`);
  log.warn(`Unverified: ${unverified}`);

  return verified;
}

// Filter to only campaign-ready leads
export function getCampaignReady(leads) {
  return leads.filter(l =>
    l.ownerEmail &&
    ['valid', 'catch-all', 'syntax_ok'].includes(l.emailVerified)
  );
}
