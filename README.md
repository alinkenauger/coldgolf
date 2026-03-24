# ColdGolf — Indoor Golf Simulator Lead System

Cold outreach lead finder built for one niche: **independent indoor golf simulator businesses** (not franchises, not big chains).

4 agents. One pipeline. Clean owner contacts ready for outreach.

## How It Works

```
SCRAPE → ENRICH → VERIFY → CAMPAIGN
```

### Agent 1: Scrape
- Pulls every indoor golf simulator business from Google Maps
- Detects which ones are **running Google Ads** (actively spending = best leads)
- Filters out franchises (TopGolf, X-Golf, Five Iron, etc.)
- Gets: company name, website, phone, domain, address, ratings

### Agent 2: Enrich (Waterfall)
- **Apollo** tries to find the owner
- If Apollo misses → **Hunter** tries
- If Hunter misses → **LeadMagic** tries
- Gets: owner name, email, title, LinkedIn, company size

### Agent 3: Verify
- Every email gets verified through **ZeroBounce**
- Invalid emails removed before sending
- Clean, deliverable contacts only

### Agent 4: Campaign
- Formats and uploads leads to **Instantly** or **Smartlead**
- Pulls campaign reports: sent, opens, replies, bounces
- Flags issues:
  - Bounce rate > 5% → flagged
  - Reply rate < 1% → flagged
  - Open rate < 30% → flagged

## Quick Start

```bash
# 1. Clone and install
git clone https://github.com/rlinken/coldgolf.git
cd coldgolf
npm install

# 2. Copy env and add your API keys
cp .env.example .env
# Edit .env with your keys

# 3. Run the full pipeline
node src/index.js pipeline

# Or run each step separately:
node src/index.js scrape "Florida"
node src/index.js enrich
node src/index.js verify
node src/index.js upload instantly
node src/index.js report instantly
```

## Using with Claude Code

Just tell Claude what to do:

```
"Scrape golf simulator businesses in Florida"
→ Runs Agent 1

"Find which ones are running Google Ads"
→ Already included in scrape

"Enrich the leads — find the owners"
→ Runs Agent 2 (waterfall: Apollo → Hunter → LeadMagic)

"Verify the emails"
→ Runs Agent 3

"Upload the leads to the campaign"
→ Runs Agent 4

"Pull the campaign report"
→ Shows sent/opens/replies/bounces with flags
```

## API Keys Needed

| Service | Purpose | Get Key |
|---------|---------|---------|
| Google Maps API | Scraping businesses | [Google Cloud Console](https://console.cloud.google.com/) |
| Apollo | Owner enrichment | [apollo.io](https://www.apollo.io/) |
| Hunter | Email fallback | [hunter.io](https://hunter.io/) |
| LeadMagic | Final fallback | [leadmagic.io](https://leadmagic.io/) |
| ZeroBounce | Email verification | [zerobounce.net](https://www.zerobounce.net/) |
| Instantly | Cold email campaigns | [instantly.ai](https://instantly.ai/) |
| Smartlead | Alternative campaign tool | [smartlead.ai](https://smartlead.ai/) |

## Franchise Filter

These are automatically excluded from results:
TopGolf, Big Shots, Drive Shack, PuttShack, Five Iron Golf, X-Golf, Club Champion, Golf Galaxy, PGA Tour Superstore, Dick's Sporting Goods

## Output Files

```
data/
  leads_raw.csv          # All scraped businesses
  leads_ads.csv          # Businesses running Google Ads
  leads_merged.json      # Combined + flagged
  leads_enriched.csv     # After waterfall enrichment
  leads_verified.csv     # After email verification

output/
  leads_campaign_ready.csv  # Final clean list for campaigns
```

## Project Structure

```
src/
  index.js                  # CLI orchestrator
  scrapers/
    googleMaps.js           # Agent 1: Google Maps scraper
    googleAds.js            # Agent 1: Google Ads detector
  enrichment/
    waterfall.js            # Agent 2: Orchestrates waterfall
    apollo.js               # Apollo enrichment
    hunter.js               # Hunter enrichment
    leadmagic.js            # LeadMagic enrichment
  verification/
    emailVerifier.js        # Agent 3: ZeroBounce verification
  campaigns/
    instantly.js            # Agent 4: Instantly integration
    smartlead.js            # Agent 4: Smartlead integration
  utils/
    config.js               # Environment config
    csv.js                  # CSV/JSON helpers
    logger.js               # Logging utilities
```
