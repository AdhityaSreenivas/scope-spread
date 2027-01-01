// The effort table: for each project type, the decisions that change effort,
// time or money, each with possible readings and hour ranges.
// Hours are the team's own starting estimates, not measured data. They are
// labelled as estimates in the product and can be edited per dimension.

export type DimKind = 'hours' | 'money' | 'time';

export interface Reading {
  key: string;
  label: string; // plain words, used as a multiple-choice option
  min: number; // hours
  max: number;
}

export interface Settle {
  reading: string; // key of the reading this wording settles
  pattern: RegExp;
}

export interface Dimension {
  id: string;
  label: string;
  kind: DimKind;
  briefField: string;
  question: string; // asked to the client, plain words
  touch: RegExp[]; // the request mentions this decision
  settle: Settle[]; // wording that fixes one reading
  readings: Reading[];
}

export interface ProjectType {
  id: string;
  label: string;
  baseHours: number; // setup work every project of this kind needs
  detect: RegExp; // words that suggest this project type
  dimensions: Dimension[];
}

const budget: Dimension = {
  id: 'budget',
  label: 'Budget',
  kind: 'money',
  briefField: 'Budget',
  question: 'What is the most you would like to spend?',
  touch: [/\bbudget\b/i, /बजट/u, /₹\s?\d/, /\brs\.?\s?\d/i, /\binr\b/i, /\b\d+(\.\d+)?\s?(k|lakh|lakhs|rupees)\b/i, /\b(cost|price|afford|cheap|pay you)\b/i],
  settle: [
    { reading: 'stated', pattern: /\b(budget|spend|cost|pay you)\b[^.]{0,30}?((₹|\brs\.?|\binr)\s?\d[\d,.]*\s?(k|lakh|lakhs)?|\b\d[\d,.]*\s?(k|lakh|lakhs|rupees|inr)\b)/i },
    { reading: 'stated', pattern: /((₹|\brs\.?|\binr)\s?\d[\d,.]*\s?(k|lakh|lakhs)?|\b\d[\d,.]*\s?(k|lakh|lakhs|rupees|inr)\b)[^.]{0,20}?\bbudget\b/i },
    { reading: 'stated', pattern: /(बजट|budget)[^।.]{0,20}?\d[\d,.]*\s?(रुपये|रुपए|हज़ार|हजार|लाख|k\b)/iu },
  ],
  readings: [{ key: 'stated', label: 'A fixed amount', min: 0, max: 0 }],
};

const launch: Dimension = {
  id: 'launch',
  label: 'Launch date',
  kind: 'time',
  briefField: 'Launch date',
  question: 'By what date must it be live?',
  touch: [/\b(deadline|launch|go live|live|ready)\b/i, /(?<![\p{L}\p{M}])(जल्दी|तुरंत|डेडलाइन|लॉन्च)(?![\p{L}\p{M}])/u, /\bbefore\b/i, /\bnext (week|month)\b/i, /\b(asap|urgent|urgently|soon|quickly|quick)\b/i, /\bby (mon|tues|wednes|thurs|fri|satur|sun)day\b/i],
  settle: [
    {
      reading: 'dated',
      pattern: /\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(st|nd|rd|th)?\b|\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b|\d{1,2}\s*(जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर)/iu,
    },
  ],
  readings: [{ key: 'dated', label: 'A fixed date', min: 0, max: 0 }],
};

const revisions: Dimension = {
  id: 'revisions',
  label: 'Revision rounds and sign-off',
  kind: 'hours',
  briefField: 'Done means',
  question: 'How many rounds of changes are included, and who signs off the final version?',
  touch: [/\brevisions?\b/i, /\bchanges\b/i, /\bsign[- ]?off\b/i, /\bapprov(e|al)\b/i],
  settle: [{ reading: 'two', pattern: /\b(1|2|3|one|two|three)\s+(rounds?\s+of\s+)?(revisions?|changes)\b/i }],
  readings: [
    { key: 'two', label: 'Two rounds of changes, then sign-off', min: 2, max: 4 },
    { key: 'open', label: 'Changes until you are happy', min: 6, max: 16 },
  ],
};

const domain: Dimension = {
  id: 'domain',
  label: 'Domain and hosting',
  kind: 'hours',
  briefField: 'Domain and hosting',
  question: 'Do you already have a domain name and hosting?',
  touch: [/\bdomain\b/i, /\bhosting\b/i, /\bwww\.|\.(com|in|co\.in|store|shop)\b/i],
  settle: [{ reading: 'have', pattern: /\b(have|own|already|existing|bought)\b[^.]*\b(domain|hosting)\b|\b(domain|hosting)\b[^.]*\b(already|have)\b/i }],
  readings: [
    { key: 'have', label: 'You already have both', min: 0, max: 1 },
    { key: 'new', label: 'We buy and set them up for you', min: 1, max: 3 },
  ],
};

const content = (subject: string): Dimension => ({
  id: 'content',
  label: `${subject}: who supplies them`,
  kind: 'hours',
  briefField: subject,
  question: `Who will provide the ${subject.toLowerCase()}: you, or us?`,
  touch: [/\b(photos?|pictures?|images?|pics)\b/i, /\b(descriptions?|content|copy|text)\b/i],
  settle: [
    { reading: 'client', pattern: /\b(my|our|i|we|i'll|we'll|sister|brother|team|nephew|friend|designer)\b[^.]*\b(shoot|send|provide|give|share|write|supply|click|take)\b/i },
    { reading: 'us', pattern: /\byou\b[^.]*\b(write|shoot|create|click|take)\b/i },
  ],
  readings: [
    { key: 'client', label: 'You supply them', min: 0, max: 2 },
    { key: 'us', label: 'We create them', min: 10, max: 30 },
  ],
});

const design = (): Dimension => ({
  id: 'design',
  label: 'Look and feel',
  kind: 'hours',
  briefField: 'Look and feel',
  question: 'What should the look be?',
  touch: [/\b(design|look|looks|theme|fancy|modern|simple|clean|premium|elegant|stylish|attractive|beautiful|minimal)\b/i, /\blike\s+(amazon|myntra|flipkart|zomato|swiggy|apple|nike)\b/i],
  settle: [
    { reading: 'theme', pattern: /\b(ready(-made)?\s+theme|template|our brand colou?rs)\b/i },
    { reading: 'custom', pattern: /\b(custom|unique)\s+design\b/i },
  ],
  readings: [
    { key: 'theme', label: 'A ready theme in your colours', min: 4, max: 8 },
    { key: 'tuned', label: 'A ready theme, customised page by page', min: 10, max: 16 },
    { key: 'custom', label: 'A fully custom design', min: 20, max: 24 },
  ],
});

const store: ProjectType = {
  id: 'store',
  label: 'Online store',
  baseHours: 6,
  detect: /\b(online store|e-?commerce|shop(ping)? website|sell\b|store\b|products?\b|shopify)/i,
  dimensions: [
    {
      id: 'platform',
      label: 'Ready store builder or custom build',
      kind: 'hours',
      briefField: 'Store platform',
      question: 'Should the store run on a ready store builder, or be built from scratch?',
      touch: [/\b(shopify|wix|woocommerce|wordpress|dukaan|platform|store builder|from scratch|custom[- ]built|custom code)\b/i],
      settle: [
        { reading: 'builder', pattern: /\b(shopify|wix|woocommerce|wordpress|dukaan|store builder)\b/i },
        { reading: 'custom', pattern: /\b(from scratch|custom[- ]built|custom code)\b/i },
      ],
      readings: [
        { key: 'builder', label: 'A ready store builder (monthly fee, faster to launch)', min: 4, max: 8 },
        { key: 'custom', label: 'Built from scratch (one-time cost, more control)', min: 30, max: 45 },
      ],
    },
    {
      id: 'catalogue',
      label: 'Products: how many, and who adds them',
      kind: 'hours',
      briefField: 'Products',
      question: 'How many products, and who will add them to the store?',
      touch: [/\b\d+\s*(products|items|skus|designs|pieces)\b/i, /\b(catalog(ue)?|collection|inventory)\b/i],
      settle: [
        { reading: 'client', pattern: /\b(i|we|i'll|we'll)\b[^.]*\b(add|upload|enter)\b[^.]*\b(products?|them|items)\b/i },
        { reading: 'client', pattern: /\b(add|upload|enter)\b[^.]{0,20}\b(myself|ourselves)\b/i },
        { reading: 'us', pattern: /\b(you|please)\b[^.]*\b(add|upload|enter)\b[^.]*\b(products?|them|items)\b/i },
      ],
      readings: [
        { key: 'client', label: 'You add them after a short walkthrough', min: 1, max: 2 },
        { key: 'us', label: 'We add them for you', min: 6, max: 12 },
      ],
    },
    {
      id: 'payments',
      label: 'Payments',
      kind: 'hours',
      briefField: 'Payments',
      question: 'How should customers pay?',
      touch: [/\b(pay|pays|paid|payment|payments|checkout|upi|razorpay|stripe|paytm|phonepe|card|cod|cash on delivery)\b/i],
      settle: [
        { reading: 'gateway_cod', pattern: /\b(razorpay|stripe|paytm|phonepe|cards?|pay online|online payments?|payment gateway|upi)\b[^.]*\b(cash on delivery|cod)\b|\b(cash on delivery|cod)\b[^.]*\b(razorpay|stripe|paytm|phonepe|cards?|pay online|online payments?|upi)\b/i },
        { reading: 'gateway', pattern: /\b(razorpay|stripe|paytm|phonepe|cards?|pay online|online payments?|payment gateway|upi)\b/i },
        { reading: 'cod', pattern: /\b(cash on delivery|pay on delivery|cod)\b/i },
      ],
      readings: [
        { key: 'link', label: 'A UPI or payment link you share by hand', min: 1, max: 2 },
        { key: 'cod', label: 'Cash on delivery only', min: 1, max: 2 },
        { key: 'gateway', label: 'Online payment at checkout', min: 3, max: 6 },
        { key: 'gateway_cod', label: 'Online payment plus cash on delivery', min: 5, max: 8 },
      ],
    },
    {
      id: 'returns',
      label: 'Returns',
      kind: 'hours',
      briefField: 'Returns',
      question: 'What should returns include?',
      touch: [/\b(returns?|refunds?|exchanges?)\b/i],
      settle: [
        { reading: 'policy', pattern: /\b(return|refund)\s+policy\b/i },
        { reading: 'form', pattern: /\breturn\s+(request\s+)?form\b/i },
        { reading: 'full', pattern: /\b(returns?\s+(and|&)\s+exchanges?|refund tracking)\b/i },
      ],
      readings: [
        { key: 'policy', label: 'A clear returns policy page', min: 1, max: 2 },
        { key: 'form', label: 'A form where customers ask for a return', min: 4, max: 6 },
        { key: 'full', label: 'Returns and exchanges, with refunds tracked', min: 16, max: 24 },
      ],
    },
    design(),
    {
      id: 'shipping',
      label: 'Shipping and delivery',
      kind: 'hours',
      briefField: 'Shipping',
      question: 'How will orders reach customers?',
      touch: [/\b(ship|shipping|courier|shiprocket|delhivery|dispatch)\b/i, /(?<!\b(cash|pay|payment) on )\b(deliver|delivery)\b/i],
      settle: [
        { reading: 'flat', pattern: /\b(flat (rate|charge|fee)|free (shipping|delivery)|i('ll| will) ship)\b/i },
        { reading: 'courier', pattern: /\b(courier|tracking|shiprocket|delhivery)\b/i },
      ],
      readings: [
        { key: 'flat', label: 'You ship with a flat delivery charge', min: 2, max: 4 },
        { key: 'courier', label: 'A courier service with tracking', min: 8, max: 16 },
      ],
    },
    content('Product photos and descriptions'),
    domain,
    revisions,
    budget,
    launch,
  ],
};

const website: ProjectType = {
  id: 'website',
  label: 'Website',
  baseHours: 4,
  detect: /\b(website|web site|site|landing page|portfolio|homepage|web page)\b/i,
  dimensions: [
    {
      id: 'pages',
      label: 'Pages: how many and which',
      kind: 'hours',
      briefField: 'Pages',
      question: 'Which pages do you need?',
      touch: [/\b\d+\s*pages?\b/i, /\b(pages?|home ?page|about( us)?|contact( us)?|gallery|services page|menu page)\b/i],
      settle: [
        { reading: 'small', pattern: /\b([1-5]|one|two|three|four|five)[- ]pages?\b|\bsingle[- ]page\b|\blanding page\b/i },
        { reading: 'medium', pattern: /\b([6-9]|10|six|seven|eight|nine|ten)[- ]pages?\b/i },
      ],
      readings: [
        { key: 'small', label: 'Up to 5 pages', min: 4, max: 10 },
        { key: 'medium', label: '6 to 10 pages', min: 12, max: 24 },
        { key: 'large', label: 'More than 10 pages', min: 24, max: 40 },
      ],
    },
    {
      id: 'features',
      label: 'What the site must do',
      kind: 'hours',
      briefField: 'Features',
      question: 'Besides showing information, what must the site do?',
      touch: [/\b(book|booking|appointment|order|orders|form|enquir|inquir|register|sign ?up|login|blog|payment|pay)\w*\b/i],
      settle: [
        { reading: 'contact', pattern: /\b(contact|enquiry|inquiry) form\b/i },
        { reading: 'booking', pattern: /\b(book(ing)?|appointments?|reservations?)\b|\border\w*\b[^.]*\bonline\b/i },
      ],
      readings: [
        { key: 'info', label: 'Information only, with contact details', min: 0, max: 1 },
        { key: 'contact', label: 'A contact or enquiry form', min: 1, max: 3 },
        { key: 'booking', label: 'Online booking or ordering', min: 8, max: 16 },
      ],
    },
    content('Page text and photos'),
    design(),
    {
      id: 'updates',
      label: 'Updates after launch',
      kind: 'hours',
      briefField: 'Updates after launch',
      question: 'After launch, who will update the content: you, or us?',
      touch: [/\b(update|updates|edit|change)\b[^.]*\b(myself|ourselves|later|regularly|menu|prices|content)\b/i, /\b(cms|admin panel|dashboard)\b/i],
      settle: [
        { reading: 'cms', pattern: /\b(cms|admin panel|update it myself|edit it myself|i can update|we can update)\b/i },
      ],
      readings: [
        { key: 'us', label: 'We update it when you ask', min: 0, max: 1 },
        { key: 'cms', label: 'You edit it yourself through a simple admin', min: 4, max: 8 },
      ],
    },
    domain,
    revisions,
    budget,
    launch,
  ],
};

const app: ProjectType = {
  id: 'app',
  label: 'Mobile app',
  baseHours: 16,
  detect: /\b(app|application|android|ios|iphone|play store|app store)\b/i,
  dimensions: [
    {
      id: 'platforms',
      label: 'Phones it runs on',
      kind: 'hours',
      briefField: 'Platforms',
      question: 'Should the app run on Android, iPhone, or both?',
      touch: [/\b(android|ios|iphone|play store|app store|both platforms)\b/i],
      settle: [
        { reading: 'android', pattern: /\bandroid only\b|\bonly (on )?android\b/i },
        { reading: 'both', pattern: /\b(android and (ios|iphone)|(ios|iphone) and android|both platforms)\b/i },
      ],
      readings: [
        { key: 'android', label: 'Android only', min: 40, max: 60 },
        { key: 'both', label: 'Android and iPhone from one codebase', min: 60, max: 90 },
        { key: 'native', label: 'Separate native apps for each', min: 120, max: 180 },
      ],
    },
    {
      id: 'accounts',
      label: 'User accounts and login',
      kind: 'hours',
      briefField: 'Accounts',
      question: 'Do users need to log in? If so, how?',
      touch: [/\b(login|log in|sign ?up|sign in|account|accounts|otp|profile)\b/i],
      settle: [
        { reading: 'phone', pattern: /\b(otp|phone number login|mobile number)\b/i },
        { reading: 'social', pattern: /\b(google login|sign in with google|social login)\b/i },
      ],
      readings: [
        { key: 'none', label: 'No login', min: 0, max: 0 },
        { key: 'phone', label: 'Phone number with a one-time code', min: 6, max: 12 },
        { key: 'social', label: 'Google or social login', min: 8, max: 14 },
      ],
    },
    {
      id: 'backend',
      label: 'Data and backend',
      kind: 'hours',
      briefField: 'Data',
      question: 'Does the app show fixed information, or save data that users add?',
      touch: [/\b(save|store|database|backend|sync|real[- ]time|track|history|data)\b/i],
      settle: [{ reading: 'backend', pattern: /\b(database|backend|sync|real[- ]time)\b/i }],
      readings: [
        { key: 'static', label: 'Fixed information only', min: 0, max: 4 },
        { key: 'backend', label: 'Saved data with a server', min: 20, max: 40 },
      ],
    },
    {
      id: 'notifications',
      label: 'Notifications',
      kind: 'hours',
      briefField: 'Notifications',
      question: 'Should the app send notifications?',
      touch: [/\b(notif\w*|reminders?|alerts?|push)\b/i],
      settle: [{ reading: 'push', pattern: /\b(push notifications?|reminders?)\b/i }],
      readings: [
        { key: 'none', label: 'No notifications', min: 0, max: 0 },
        { key: 'push', label: 'Push notifications', min: 4, max: 8 },
      ],
    },
    {
      id: 'admin',
      label: 'Admin panel',
      kind: 'hours',
      briefField: 'Admin',
      question: 'Do you need a screen to manage users and content?',
      touch: [/\b(admin|dashboard|manage|panel)\b/i],
      settle: [{ reading: 'basic', pattern: /\b(admin panel|admin dashboard)\b/i }],
      readings: [
        { key: 'none', label: 'No admin screen', min: 0, max: 0 },
        { key: 'basic', label: 'A basic admin screen', min: 12, max: 24 },
      ],
    },
    design(),
    {
      id: 'publishing',
      label: 'Publishing to the stores',
      kind: 'hours',
      briefField: 'Store listing',
      question: 'Do you have Play Store and App Store developer accounts?',
      touch: [/\b(publish|listing|developer account|release)\b/i],
      settle: [{ reading: 'client', pattern: /\b(have|own)\b[^.]*\bdeveloper account\b/i }],
      readings: [
        { key: 'client', label: 'You have the developer accounts', min: 2, max: 4 },
        { key: 'us', label: 'We set up the accounts and listing', min: 4, max: 6 },
      ],
    },
    revisions,
    budget,
    launch,
  ],
};

export const PROJECT_TYPES: ProjectType[] = [store, website, app];

export function getType(id: string): ProjectType {
  return PROJECT_TYPES.find((t) => t.id === id) ?? website;
}

/** Guess the project type from the request; the user confirms it on screen. */
export function detectType(request: string): ProjectType {
  const order = [app, store, website];
  const scores = order.map((t) => ({ t, n: (request.match(new RegExp(t.detect.source, 'gi')) ?? []).length }));
  // An online store mentions "store"/"sell"/"products"; an app mentions "app".
  const best = scores.sort((a, b) => b.n - a.n)[0];
  return best && best.n > 0 ? best.t : website;
}
