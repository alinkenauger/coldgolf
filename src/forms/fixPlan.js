import fs from 'fs';
import path from 'path';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

/**
 * Generates an implementation fix plan based on audit results.
 * This is the plan you (or the tool) follows once credentials are received.
 *
 * For automatable fixes, generates the actual code/content to inject.
 * For manual fixes, generates step-by-step instructions.
 */

export function generateFixPlan(audit, credentials = {}) {
  const plan = {
    company: audit.company,
    domain: audit.domain,
    platform: credentials.cms_platform || 'unknown',
    createdAt: new Date().toISOString(),
    tasks: [],
    generatedCode: {},
  };

  // ──── TASK 1: Schema.org Structured Data ────────
  if (audit.aioScore < 15 || !audit.seoDetails?.structuredData) {
    const schemaCode = generateLocalBusinessSchema(audit);
    plan.tasks.push({
      id: 'schema',
      title: 'Add LocalBusiness Schema.org Markup',
      priority: 1,
      automatable: true,
      status: 'pending',
      platform_instructions: getPlatformInstructions('schema', credentials.cms_platform),
      description: 'Inject JSON-LD structured data into the <head> of every page.',
      code: schemaCode,
      scoreImpact: '+10-15 points',
    });
    plan.generatedCode.schema = schemaCode;
  }

  // ──── TASK 2: FAQ Page ──────────────────────────
  if (!audit.seoDetails?.hasFAQ) {
    const faqContent = generateFAQContent(audit);
    plan.tasks.push({
      id: 'faq',
      title: 'Create FAQ Page with FAQPage Schema',
      priority: 1,
      automatable: true,
      status: 'pending',
      platform_instructions: getPlatformInstructions('faq', credentials.cms_platform),
      description: 'Create a new FAQ page with structured FAQ schema markup.',
      code: faqContent,
      scoreImpact: '+8-12 points',
    });
    plan.generatedCode.faq = faqContent;
  }

  // ──── TASK 3: Title & Meta Tags ─────────────────
  if (!audit.seoDetails?.titleOptimized) {
    const metaTags = generateMetaTags(audit);
    plan.tasks.push({
      id: 'meta',
      title: 'Optimize Title Tags & Meta Descriptions',
      priority: 2,
      automatable: true,
      status: 'pending',
      platform_instructions: getPlatformInstructions('meta', credentials.cms_platform),
      description: 'Update the title tag and meta description for the homepage.',
      code: metaTags,
      scoreImpact: '+6-10 points',
    });
    plan.generatedCode.meta = metaTags;
  }

  // ──── TASK 4: Heading Structure ─────────────────
  if (audit.seoDetails?.headings?.h1 !== 1 || audit.seoDetails?.headings?.h2 < 2) {
    plan.tasks.push({
      id: 'headings',
      title: 'Fix Heading Structure (H1/H2/H3)',
      priority: 3,
      automatable: false,
      status: 'pending',
      description: 'Ensure exactly 1 H1 tag with primary keyword. Add H2 sections for services, pricing, hours, and location.',
      manual_steps: [
        'Change the main page heading to H1 with text like: "Indoor Golf Simulator in [City] | [Business Name]"',
        'Add H2 tags for sections: "Our Simulator Bays", "Pricing & Rates", "Events & Leagues", "Location & Hours"',
        'Use H3 for sub-sections within each H2',
      ],
      scoreImpact: '+5 points',
    });
  }

  // ──── TASK 5: Image Alt Tags ────────────────────
  if (audit.seoDetails?.images && audit.seoDetails.images.withAlt < audit.seoDetails.images.total * 0.8) {
    plan.tasks.push({
      id: 'images',
      title: 'Add Alt Text to All Images',
      priority: 3,
      automatable: false,
      status: 'pending',
      description: 'Add descriptive alt text to every image. Use keywords naturally.',
      manual_steps: [
        'For simulator bay photos: "Indoor golf simulator bay at [Business Name] in [City]"',
        'For lounge/bar photos: "Golf simulator lounge with bar and seating at [Business Name]"',
        'For event photos: "Corporate event at [Business Name] indoor golf simulator"',
        'For food/drink photos: "Food and drinks at [Business Name] golf lounge"',
      ],
      scoreImpact: '+5 points',
    });
  }

  // ──── TASK 6: GBP Optimization ──────────────────
  if (audit.gbpScore < 70) {
    plan.tasks.push({
      id: 'gbp',
      title: 'Optimize Google Business Profile',
      priority: 2,
      automatable: false,
      status: 'pending',
      description: 'Full Google Business Profile optimization.',
      manual_steps: [
        'Upload 15+ high-quality photos (bays, lounge, food, events, exterior)',
        'Write a 750-character description with keywords: "indoor golf simulator", "[City]", "book online"',
        'Set primary category to "Golf Simulator Center" or "Indoor Golf"',
        'Add secondary categories: "Sports Bar", "Event Space", "Entertainment Center"',
        'Add all services as "Products" with photos and prices',
        'Post 1x/week on Google Posts (events, specials, new features)',
        'Respond to EVERY review within 24 hours',
        'Add a Q&A section with 10+ self-asked questions',
      ],
      scoreImpact: '+15-25 points',
    });
  }

  // ──── TASK 7: Location Content ──────────────────
  if (!audit.seoDetails?.hasLocationContent) {
    const locationContent = generateLocationContent(audit);
    plan.tasks.push({
      id: 'location',
      title: 'Add Location-Specific Content',
      priority: 3,
      automatable: true,
      status: 'pending',
      description: 'Add a section with full address, neighborhoods served, and local context.',
      code: locationContent,
      scoreImpact: '+5 points',
    });
    plan.generatedCode.location = locationContent;
  }

  return plan;
}

// ──── CODE GENERATORS ────────────────────────────────

function generateLocalBusinessSchema(audit) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': ['LocalBusiness', 'SportsActivityLocation', 'EntertainmentBusiness'],
    name: audit.company,
    url: audit.website || `https://${audit.domain}`,
    telephone: '{{PHONE}}',
    address: {
      '@type': 'PostalAddress',
      streetAddress: '{{STREET}}',
      addressLocality: '{{CITY}}',
      addressRegion: '{{STATE}}',
      postalCode: '{{ZIP}}',
      addressCountry: 'US',
    },
    geo: { '@type': 'GeoCoordinates', latitude: '{{LAT}}', longitude: '{{LNG}}' },
    description: `${audit.company} is a premier indoor golf simulator facility offering state-of-the-art golf simulators for individuals, groups, and events. Book a bay for practice, leagues, parties, and corporate events.`,
    priceRange: '$$',
    image: '{{MAIN_IMAGE_URL}}',
    openingHoursSpecification: [
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '10:00', closes: '22:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Saturday', 'Sunday'], opens: '09:00', closes: '23:00' },
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Golf Simulator Services',
      itemListElement: [
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Golf Simulator Bay Rental' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Golf Leagues' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Private Events & Parties' } },
        { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Golf Lessons & Coaching' } },
      ],
    },
    aggregateRating: audit.gbpDetails?.rating ? {
      '@type': 'AggregateRating',
      ratingValue: String(audit.gbpDetails.rating),
      reviewCount: String(audit.gbpDetails.reviewCount || 0),
    } : undefined,
  };

  return `<script type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n</script>`;
}

function generateFAQContent(audit) {
  const faqs = [
    { q: `How much does it cost to use a golf simulator at ${audit.company}?`, a: 'Our rates vary by time of day and day of week. {{INSERT_PRICING}}. Contact us or book online for current rates.' },
    { q: 'Do I need to bring my own golf clubs?', a: 'No! We provide premium golf clubs for all our guests at no extra charge. Of course, you\'re welcome to bring your own clubs too.' },
    { q: 'How do I book a golf simulator bay?', a: 'You can book directly through our website or give us a call. We recommend booking in advance, especially for weekends and evenings.' },
    { q: `What golf simulator technology does ${audit.company} use?`, a: 'We use state-of-the-art simulator technology with high-accuracy launch monitors that track every aspect of your swing and ball flight.' },
    { q: 'Can I host a private event or party at your facility?', a: 'Absolutely! We host birthday parties, corporate events, bachelor/bachelorette parties, and team-building events. Contact us for group packages.' },
    { q: 'Do you have a bar or serve food?', a: '{{INSERT_FOOD_DRINK_INFO}}. Enjoy great food and drinks while you play.' },
    { q: 'Do you offer golf leagues?', a: 'Yes! We run weekly leagues for all skill levels. It\'s a great way to compete, improve your game, and meet other golfers.' },
    { q: 'Is this good for beginners?', a: 'Absolutely. Golf simulators are actually perfect for beginners because there\'s no pressure, no lost balls, and instant feedback on every shot.' },
    { q: `Where is ${audit.company} located?`, a: `We\'re located at {{INSERT_ADDRESS}}. {{INSERT_PARKING_INFO}}` },
    { q: 'How long is a typical session?', a: 'Most guests book 1-2 hour sessions. A full round of 18 holes typically takes about 1 hour per player in the group.' },
  ];

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  const htmlContent = `
<!-- FAQ Section with Schema -->
<section class="faq-section">
  <h2>Frequently Asked Questions</h2>
  ${faqs.map(f => `
  <div class="faq-item" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
    <h3 itemprop="name">${f.q}</h3>
    <div itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
      <p itemprop="text">${f.a}</p>
    </div>
  </div>`).join('\n')}
</section>

<script type="application/ld+json">
${JSON.stringify(faqSchema, null, 2)}
</script>`;

  return htmlContent;
}

function generateMetaTags(audit) {
  const city = '{{CITY}}';
  return `<!-- Optimized Meta Tags -->
<title>${audit.company} | Indoor Golf Simulator in ${city} | Book a Bay</title>
<meta name="description" content="${audit.company} offers state-of-the-art indoor golf simulators in ${city}. Book a bay for practice, parties, leagues, and events. Walk-ins welcome.">
<meta name="keywords" content="golf simulator ${city}, indoor golf ${city}, virtual golf, golf simulator near me, book golf simulator">
<link rel="canonical" href="https://${audit.domain}/">

<!-- Open Graph -->
<meta property="og:title" content="${audit.company} | Indoor Golf Simulator in ${city}">
<meta property="og:description" content="Book a golf simulator bay at ${audit.company}. Perfect for practice, parties, leagues, and corporate events.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://${audit.domain}/">`;
}

function generateLocationContent(audit) {
  return `<!-- Location Section -->
<section class="location-section">
  <h2>Visit ${audit.company}</h2>
  <p>Located in <strong>{{CITY}}, {{STATE}}</strong>, ${audit.company} is the premier indoor golf simulator destination serving {{CITY}} and surrounding areas including {{NEARBY_AREAS}}.</p>
  <address>
    <strong>${audit.company}</strong><br>
    {{FULL_ADDRESS}}<br>
    Phone: {{PHONE}}<br>
  </address>
  <p>Convenient parking available. {{PARKING_DETAILS}}</p>
</section>`;
}

function getPlatformInstructions(taskType, platform) {
  const instructions = {
    wordpress: {
      schema: 'Install the "Schema Pro" or "Rank Math" plugin. Paste the JSON-LD in Appearance → Theme Editor → header.php, or use the plugin\'s custom schema section.',
      faq: 'Create a new Page titled "FAQ". Paste the HTML content. If using Rank Math, enable FAQ Schema in the Rank Math meta box.',
      meta: 'Use Rank Math or Yoast SEO plugin → Edit homepage → Update the SEO title and meta description fields.',
    },
    squarespace: {
      schema: 'Go to Settings → Advanced → Code Injection → Header. Paste the JSON-LD script tag.',
      faq: 'Create a new page. Use the Text block to add each Q&A. Add the JSON-LD in Page Settings → Advanced → Page Header Code Injection.',
      meta: 'Go to each page → Settings (gear icon) → SEO tab. Update the SEO Title and Description.',
    },
    wix: {
      schema: 'Go to Settings → Custom Code → Head. Paste the JSON-LD. Or use the Wix SEO Structured Data API.',
      faq: 'Add a new page with FAQ content. Use Wix\'s built-in FAQ component or add custom HTML with schema.',
      meta: 'Click on the page → SEO Basics tab. Update the title tag and meta description.',
    },
    webflow: {
      schema: 'Go to Project Settings → Custom Code → Head Code. Paste the JSON-LD.',
      faq: 'Create a new CMS collection or static page for FAQ. Add custom embed for JSON-LD schema.',
      meta: 'Select page → Settings panel → SEO Settings. Update title and meta description.',
    },
  };

  return instructions[platform]?.[taskType] || 'Access your website admin panel and add the code to the <head> section of your site. Contact us if you need help locating this.';
}

/**
 * Save fix plans for leads.
 */
export function saveFixPlans(plans) {
  const plansDir = path.join(config.outputDir, 'fix-plans');
  if (!fs.existsSync(plansDir)) fs.mkdirSync(plansDir, { recursive: true });

  for (const plan of plans) {
    const safeName = (plan.company || 'unknown').replace(/[^a-zA-Z0-9]/g, '_').substring(0, 50);
    fs.writeFileSync(path.join(plansDir, `${safeName}_fix_plan.json`), JSON.stringify(plan, null, 2));
  }

  log.success(`Saved ${plans.length} fix plans to ${plansDir}`);
  return plansDir;
}
