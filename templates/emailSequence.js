/**
 * 3-Step Cold Email Sequence for Golf Sim Owners
 *
 * Sent from: Adam @ Athletic Motion Golf
 * Authority angle: "I run a golf sim facility myself"
 *
 * Step 1: Teaser — shows their score, top issues, offers free full report
 * Step 2: Full Report — sent when they reply "yes" — includes $297 offer
 * Step 3: Credential Form — sent when they buy — collects website access
 */

// ──── STEP 1: TEASER EMAIL (Cold outreach) ────────────────────
export function getTeaserEmail(audit, lead) {
  const firstName = lead.firstName || 'there';

  return {
    subject: `{{company_name}}: your AI search score is {{overall_score}}/100`,
    body: `Hi ${firstName},

I run Athletic Motion Golf Club here in Winter Garden, FL — we have our own indoor golf simulator facility.

I've been doing a lot of research lately on how Google's new AI Overview is changing the way customers find golf simulator businesses. (Short version: if your site isn't optimized for it, you're invisible to a growing chunk of searchers.)

Out of curiosity, I ran a quick visibility check on {{company_name}}. Here's the snapshot:

Overall: {{overall_grade}} ({{overall_score}}/100)
- Google Business: {{gbp_score}}/100
- SEO / AIO: {{seo_score}}/100
- Website: {{website_score}}/100
- Social: {{social_score}}/100

Top issues I spotted:
1. {{top_issue_1}}
2. {{top_issue_2}}
3. {{top_issue_3}}

I put together a full report with every issue and the exact fixes, prioritized by impact. Happy to send it over if you're interested — no cost, no strings.

Just reply "yes" and I'll send it right over.

Adam Linkenauger
CMO, Athletic Motion Golf
Co-Owner, Athletic Motion Golf Club
Winter Garden, FL`,
  };
}

// ──── STEP 2: FULL REPORT EMAIL (Reply trigger) ───────────────
export function getFullReportEmail(audit, lead) {
  const firstName = lead.firstName || 'there';

  return {
    subject: `Re: {{company_name}} — Full AIO Optimization Report`,
    body: `Hey ${firstName},

As promised — here's the full report for {{company_name}}.

I've attached it as an HTML file you can open in any browser. It covers:

- Detailed scoring across all 4 areas (GBP, SEO/AIO, Website, Social)
- Every issue found, ranked by priority
- Specific fix recommendations with step-by-step instructions
- The exact Schema.org code your site needs

The biggest opportunity I see: {{company_name}} has {{aio_score}}/35 on AIO readiness. That means Google's AI currently has almost no way to recommend you when someone asks "where's a good golf simulator near me?"

The fix isn't complicated — it's mostly adding the right structured data and creating an FAQ page with proper schema. Most of it can be done in a few hours.

If you want, we can handle the whole thing for you. We put together a $297 one-time package specifically for golf sim businesses:

What's included:
- Schema.org LocalBusiness + FAQPage markup
- FAQ page creation (10-15 golf sim specific Q&As)
- Title tag and meta description optimization
- Google Business Profile cleanup
- 30-day follow-up report showing improvement

We've done this for our own facility and the results were significant.

Let me know if you want us to take care of it, or if you'd rather have your web person handle it using the report.

Either way, happy to help a fellow golf sim owner.

Adam`,
  };
}

// ──── STEP 3: CREDENTIAL COLLECTION (After purchase) ──────────
export function getCredentialEmail(audit, lead) {
  const firstName = lead.firstName || 'there';

  return {
    subject: `Re: {{company_name}} — Next steps for your AIO optimization`,
    body: `Hey ${firstName},

Awesome — let's get this done for {{company_name}}.

I've put together a secure form to collect the access we need. It takes about 2 minutes:

{{form_link}}

What we need:
1. Website admin login (we recommend creating a temporary account for us)
2. Your Google Business Profile email (we'll request manager access — no password needed)

What happens next:
- We'll start within 24 hours of receiving access
- You'll get an email when we begin and when we're done
- We'll re-run your audit 30 days later and send you the updated scores

Quick tip: if you're on WordPress, create a new admin user called "amg-temp" with a temporary password. You can delete it once we're done.

Talk soon,

Adam
Athletic Motion Golf`,
  };
}

// ──── FOLLOW-UP EMAILS ────────────────────────────────────────

export function getFollowUp1(audit, lead) {
  return {
    subject: `Quick question about {{company_name}}`,
    body: `Hi ${lead.firstName || 'there'},

Circling back on the visibility report I sent for {{company_name}}.

I know you're busy running a golf sim business (trust me, I get it) — but the AIO optimization window is real. Google is rolling AI Overview into more and more searches, and the businesses that get their structured data in place now will have a significant head start.

Your current AIO score is {{aio_score}}/35. The good news: most of the fixes are straightforward.

Want me to send the full report? Just reply "yes."

Adam`,
  };
}

export function getFollowUp2(audit, lead) {
  return {
    subject: `Last one from me, ${lead.firstName || 'friend'}`,
    body: `Hey ${lead.firstName || 'there'},

Last email from me on this — I don't want to be that person.

Quick recap: I run Athletic Motion Golf Club in Winter Garden and I've been helping golf sim businesses get set up for Google's AI search changes.

I ran a check on {{company_name}} and found some easy wins that could help you show up in AI search results. Happy to share the full report if you're interested.

If not, no worries at all. Hope business is great.

Adam`,
  };
}
