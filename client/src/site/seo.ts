import { BUSINESS_INFO, PUBLIC_PLANS } from './business';
import type { PublicRoute } from './routes';

const SITE_URL = BUSINESS_INFO.website;
const SOCIAL_IMAGE_URL = `${SITE_URL}/og-image.png`;

export interface PageSeo {
  path: string;
  title: string;
  description: string;
  robots: 'index,follow' | 'noindex,nofollow';
}

export const PAGE_SEO: Record<PublicRoute, PageSeo> = {
  home: {
    path: '/',
    title: 'VitalDiary | Personal Health Diary & Health Tracker',
    description: 'Track vitals, glucose, weight, medications, and lab reports in one personal health diary. Review trends and choose what health data to share with AI.',
    robots: 'index,follow'
  },
  login: {
    path: '/login',
    title: 'Sign in | VitalDiary',
    description: 'Sign in to your VitalDiary account.',
    robots: 'noindex,nofollow'
  },
  register: {
    path: '/register',
    title: 'Create an account | VitalDiary',
    description: 'Create a VitalDiary account for your personal health records.',
    robots: 'noindex,nofollow'
  },
  pricing: {
    path: '/pricing/',
    title: 'VitalDiary Pricing | Free & Premium Health Tracker',
    description: 'Compare VitalDiary Free and Premium plans for personal health tracking, lab reports, medication reminders, analytics, and AI insights.',
    robots: 'index,follow'
  },
  terms: {
    path: '/terms/',
    title: 'Terms of Service | VitalDiary',
    description: 'Read the terms that govern use of the VitalDiary health diary and its website services.',
    robots: 'index,follow'
  },
  privacy: {
    path: '/privacy/',
    title: 'Privacy Policy | VitalDiary',
    description: 'Learn how VitalDiary handles, protects, and lets you export your personal health data.',
    robots: 'index,follow'
  },
  refund: {
    path: '/refund/',
    title: 'Cancellation & Refund Policy | VitalDiary',
    description: 'Review VitalDiary subscription cancellation, refund, and payment dispute information.',
    robots: 'index,follow'
  },
  shipping: {
    path: '/shipping/',
    title: 'Shipping & Delivery Policy | VitalDiary',
    description: 'Learn how VitalDiary digital subscriptions are delivered and what to do if access is delayed.',
    robots: 'index,follow'
  },
  contact: {
    path: '/contact/',
    title: 'Contact VitalDiary | Support & Business Information',
    description: 'Contact VitalDiary for product support, billing questions, or business inquiries.',
    robots: 'index,follow'
  },
  checkout: {
    path: '/checkout',
    title: 'Secure checkout | VitalDiary',
    description: 'Choose a VitalDiary Premium plan and complete your subscription.',
    robots: 'noindex,nofollow'
  },
  'not-found': {
    path: '/',
    title: 'Page not found | VitalDiary',
    description: 'The page you requested could not be found.',
    robots: 'noindex,nofollow'
  }
};

export const INDEXABLE_PUBLIC_ROUTES: PublicRoute[] = [
  'home',
  'pricing',
  'terms',
  'privacy',
  'refund',
  'shipping',
  'contact'
];

export function getPageSeo(route: PublicRoute): PageSeo {
  return PAGE_SEO[route];
}

export function createStructuredData(route: PublicRoute): Record<string, unknown> {
  const page = getPageSeo(route);
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: BUSINESS_INFO.platformName,
      url: `${SITE_URL}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/logo.png`,
        width: 256,
        height: 256
      },
      email: BUSINESS_INFO.email,
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Jalandhar',
        addressRegion: 'Punjab',
        postalCode: '144033',
        addressCountry: 'IN'
      }
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: BUSINESS_INFO.platformName,
      url: `${SITE_URL}/`,
      inLanguage: 'en-IN',
      publisher: { '@id': `${SITE_URL}/#organization` }
    }
  ];

  if (page.robots === 'index,follow') {
    const pageUrl = `${SITE_URL}${page.path}`;
    graph.push({
      '@type': 'WebPage',
      '@id': `${pageUrl}#webpage`,
      name: page.title,
      description: page.description,
      url: pageUrl,
      inLanguage: 'en-IN',
      isPartOf: { '@id': `${SITE_URL}/#website` },
      about: { '@id': `${SITE_URL}/#organization` }
    });
  }

  if (route === 'home' || route === 'pricing') {
    graph.push({
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#application`,
      name: BUSINESS_INFO.platformName,
      applicationCategory: 'HealthApplication',
      operatingSystem: 'Web',
      url: `${SITE_URL}/`,
      image: SOCIAL_IMAGE_URL,
      description: PAGE_SEO.home.description,
      offers: PUBLIC_PLANS.map((plan) => ({
        '@type': 'Offer',
        name: plan.name,
        price: plan.priceINR,
        priceCurrency: 'INR',
        url: `${SITE_URL}/pricing/`
      }))
    });
  }

  if (route !== 'home' && page.robots === 'index,follow') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: `${SITE_URL}/`
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: page.title.split(' | ')[0],
          item: `${SITE_URL}${page.path}`
        }
      ]
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function applyPageSeo(route: PublicRoute): void {
  const page = getPageSeo(route);
  const canonicalUrl = route === 'not-found' ? null : `${SITE_URL}${page.path}`;

  document.title = page.title;
  setMeta('name', 'description', page.description);
  setMeta('name', 'robots', page.robots);
  setMeta('property', 'og:type', 'website');
  setMeta('property', 'og:site_name', BUSINESS_INFO.platformName);
  setMeta('property', 'og:title', page.title);
  setMeta('property', 'og:description', page.description);
  if (canonicalUrl) {
    setMeta('property', 'og:url', canonicalUrl);
  } else {
    document.head.querySelector('meta[property="og:url"]')?.remove();
  }
  setMeta('property', 'og:image', SOCIAL_IMAGE_URL);
  setMeta('property', 'og:image:alt', 'VitalDiary personal health diary');
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', page.title);
  setMeta('name', 'twitter:description', page.description);
  setMeta('name', 'twitter:image', SOCIAL_IMAGE_URL);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalUrl) {
    canonical?.remove();
    canonical = null;
  }
  if (!canonical) {
    if (canonicalUrl) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
  }
  if (canonical && canonicalUrl) {
    canonical.href = canonicalUrl;
  }

  let structuredData = document.getElementById('seo-structured-data');
  if (!structuredData) {
    structuredData = document.createElement('script');
    structuredData.id = 'seo-structured-data';
    structuredData.setAttribute('type', 'application/ld+json');
    document.head.appendChild(structuredData);
  }
  structuredData.textContent = JSON.stringify(createStructuredData(route)).replace(/</g, '\\u003c');
}

function setMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}
