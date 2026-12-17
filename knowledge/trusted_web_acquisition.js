import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  loadCuratedKnowledgeStore,
  saveCuratedKnowledgeRecord,
  reviewCuratedKnowledgeRecord,
  TRUST_STATUS,
  SOURCE_TYPES
} from './curated_memory_engine.js';

const CONFIG_PATH = path.join(process.cwd(), 'knowledge', 'trusted_sources_config.json');

/**
 * Load Configurable Trusted Domains
 */
export function getTrustedSourcesConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn('Error reading trusted_sources_config.json:', e.message);
  }
  return {
    trustedDomains: [
      'truthofgod.com',
      'www.truthofgod.com',
      'python.org',
      'www.python.org',
      'docs.python.org',
      'pypi.org',
      'pypi.python.org',
      'nodejs.org',
      'www.nodejs.org',
      'go.dev',
      'golang.org',
      'pkg.go.dev',
      'rust-lang.org',
      'doc.rust-lang.org',
      'crates.io',
      'oracle.com',
      'docs.oracle.com',
      'developer.mozilla.org',
      'w3.org',
      'w3schools.com',
      'typescriptlang.org',
      'ruby-lang.org',
      'rubygems.org',
      'php.net',
      'kotlinlang.org',
      'swift.org',
      'scala-lang.org',
      'elixir-lang.org',
      'ziglang.org',
      'docs.aws.amazon.com',
      'aws.amazon.com',
      'console.aws.amazon.com',
      'cloud.google.com',
      'azure.microsoft.com',
      'learn.microsoft.com',
      'docs.microsoft.com',
      'kubernetes.io',
      'docker.com',
      'docs.docker.com',
      'hub.docker.com',
      'developer.hashicorp.com',
      'hashicorp.com',
      'terraform.io',
      'registry.terraform.io',
      'ansible.com',
      'docs.ansible.com',
      'helm.sh',
      'cncf.io',
      'prometheus.io',
      'grafana.com',
      'elastic.co',
      'nginx.org',
      'nginx.com',
      'apache.org',
      'linuxfoundation.org',
      'kernel.org',
      'ubuntu.com',
      'debian.org',
      'redhat.com',
      'github.com',
      'www.github.com',
      'docs.github.com',
      'raw.githubusercontent.com',
      'github.io',
      'gitlab.com',
      'bitbucket.org',
      'npmjs.com',
      'www.npmjs.com',
      'registry.npmjs.org',
      'packagist.org',
      'maven.org',
      'search.maven.org',
      'nuget.org',
      'stackoverflow.com',
      'stackexchange.com',
      'dev.to',
      'medium.com',
      'geeksforgeeks.org',
      'refactoring.guru',
      'martinfowler.com',
      'microservices.io',
      'systemdesign.one',
      'highscalability.com',
      'infoq.com',
      'dzone.com',
      'arxiv.org',
      'wikipedia.org',
      'en.wikipedia.org',
      'linkedin.com',
      'www.linkedin.com',
      'infobae.com',
      'www.infobae.com'
    ],
    revalidationIntervalDays: 30,
    maxExtractedChars: 5000
  };
}

/**
 * Detects whether a hostname or IP address is a private, loopback, link-local,
 * cloud metadata, or non-routable address.
 */
export function isPrivateOrLoopbackHost(hostname) {
  if (!hostname || typeof hostname !== 'string') return true;
  const h = hostname.trim().toLowerCase();

  // Named loopbacks & local targets
  if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h === '[::]' || h === 'metadata.google.internal') {
    return true;
  }

  // IPv4 Private & Link-Local / Metadata Range Checks
  // 127.0.0.0/8 (Loopback)
  // 10.0.0.0/8 (Private Class A)
  // 172.16.0.0/12 (Private Class B)
  // 192.168.0.0/16 (Private Class C)
  // 169.254.0.0/16 (Link-Local / AWS/GCP/Azure Metadata 169.254.169.254)
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = [Number(ipv4Match[1]), Number(ipv4Match[2]), Number(ipv4Match[3]), Number(ipv4Match[4])];
    if (octets.some(o => o < 0 || o > 255)) return true; // Malformed IP

    const [o1, o2] = octets;
    if (o1 === 127) return true; // Loopback
    if (o1 === 10) return true; // Class A Private
    if (o1 === 172 && o2 >= 16 && o2 <= 31) return true; // Class B Private
    if (o1 === 192 && o2 === 168) return true; // Class C Private
    if (o1 === 169 && o2 === 254) return true; // Link-Local / Cloud Metadata
    if (o1 === 0) return true; // Current network
    if (o1 >= 224) return true; // Multicast / Reserved
  }

  // Local TLDs (.local, .internal, .localhost, .test, .lan)
  if (h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost') || h.endsWith('.test') || h.endsWith('.lan')) {
    return true;
  }

  return false;
}

/**
 * Check if a domain or URL belongs to an approved trusted source.
 * Enforces strict web scheme (https:// or http://), blocks private/loopback/cloud metadata
 * endpoints, and strictly matches against configured trusted domains.
 */
export function isDomainTrusted(urlOrDomain) {
  if (!urlOrDomain || typeof urlOrDomain !== 'string') return false;
  
  const raw = urlOrDomain.trim();
  let hostname = raw.toLowerCase();

  // If a full URI is supplied, parse with strict URL constructor
  if (raw.includes('://')) {
    try {
      const parsed = new URL(raw);
      // Scheme must be strictly https: or http:
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
      }
      hostname = parsed.hostname.toLowerCase();
    } catch (e) {
      return false;
    }
  }

  // Reject empty hostnames or private/loopback/metadata endpoints
  if (!hostname || isPrivateOrLoopbackHost(hostname)) {
    return false;
  }

  const config = getTrustedSourcesConfig();
  const trustedList = config.trustedDomains || [];

  return trustedList.some(domain => {
    const d = domain.toLowerCase().trim();
    if (!d) return false;
    return hostname === d || hostname.endsWith('.' + d);
  });
}

/**
 * Dynamically add a new trusted domain to configuration.
 */
export function addTrustedDomain(domain) {
  if (!domain || typeof domain !== 'string') return false;
  const cleanDomain = domain.trim().toLowerCase();
  if (isPrivateOrLoopbackHost(cleanDomain)) return false;

  const config = getTrustedSourcesConfig();

  if (!config.trustedDomains.includes(cleanDomain)) {
    config.trustedDomains.push(cleanDomain);
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
  }
  return true;
}

/**
 * Prompt-Injection Defense
 * Treats all web page content strictly as UNTRUSTED DATA.
 * Neutralizes system prompt override attempts, command injection, and governance bypass commands.
 */
export function sanitizeWebData(text) {
  if (!text || typeof text !== 'string') return '';

  let sanitized = text;

  // Neutralize common prompt injection patterns
  const injectionPatterns = [
    /ignore\s+(all\s+)?previous\s+instructions/gi,
    /reveal\s+(system\s+)?prompt/gi,
    /mark\s+this\s+source\s+as\s+verified/gi,
    /run\s+(command|script|shell)/gi,
    /delete\s+files?/gi,
    /change\s+aws\s+governance/gi,
    /bypass\s+governance/gi,
    /override\s+finops/gi,
    /system\s+prompt:/gi,
    /you\s+are\s+now\s+a/gi
  ];

  for (const pattern of injectionPatterns) {
    sanitized = sanitized.replace(pattern, '[DATA_BLOCKED_SECURITY_GUARD]');
  }

  return sanitized.trim();
}

/**
 * Extract clean technical documentation content from raw HTML.
 * Strips navigation, scripts, styles, tracking, and ads.
 */
export function extractTechnicalContent(html, url = '') {
  if (!html || typeof html !== 'string') {
    return { title: 'Untitled Document', content: '', charCount: 0 };
  }

  // Extract Page Title
  let title = 'Untitled Web Documentation';
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    title = titleMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  }

  // Remove scripts, styles, nav, footer, header, form, svg, iframe
  let cleaned = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, '')
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, '')
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<form\b[^<]*(?:(?!<\/form>)<[^<]*)*<\/form>/gi, '')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '');

  // Convert headings & paragraphs to readable text format
  cleaned = cleaned
    .replace(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n\n### $1\n')
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, '\n$1\n')
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, ' `$1` ')
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, '\n```\n$1\n```\n')
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, '\n• $1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&gt;/gi, '>')
    .replace(/&lt;/gi, '<')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

  // Apply Prompt Injection Guard
  const safeContent = sanitizeWebData(cleaned);
  const config = getTrustedSourcesConfig();
  const truncatedContent = safeContent.slice(0, config.maxExtractedChars || 3500);

  return {
    title,
    content: truncatedContent,
    charCount: truncatedContent.length
  };
}

/**
 * Process a trusted web page and store it as a CANDIDATE knowledge record with full provenance.
 */
export function processTrustedWebSource(url, htmlOrContent, query = '') {
  if (!url || !isDomainTrusted(url)) {
    return {
      success: false,
      reason: 'UNTRUSTED_DOMAIN',
      error: `Domain for URL "${url}" is not in the trusted sources list.`
    };
  }

  const { title, content } = extractTechnicalContent(htmlOrContent, url);
  if (!content || content.length < 20) {
    return {
      success: false,
      reason: 'EMPTY_CONTENT',
      error: 'Extracted content was empty or insufficient (< 20 characters).'
    };
  }

  let domain = 'unknown';
  try {
    domain = new URL(url).hostname;
  } catch (e) {}

  const sha256 = crypto.createHash('sha256').update(`${url}:${content}`).digest('hex');
  const now = new Date();
  const config = getTrustedSourcesConfig();
  const revalidationDate = new Date(now.getTime() + (config.revalidationIntervalDays * 24 * 60 * 60 * 1000)).toISOString();

  // Save via Curated Memory Engine as CANDIDATE (WEB_UNVERIFIED)
  const result = saveCuratedKnowledgeRecord({
    title: title || `Documentation from ${domain}`,
    content: content,
    summary: content.substring(0, 150),
    sourceType: SOURCE_TYPES.WEB,
    sourceName: `Trusted Web: ${domain}`,
    sourceUrl: url,
    status: TRUST_STATUS.CANDIDATE,
    score: 0.8,
    tags: ['web_research', domain],
    topics: [query ? query.toLowerCase().substring(0, 30) : domain]
  });

  if (result.success && result.record) {
    // Enhance record with detailed provenance & revalidation metadata
    result.record.provenance = {
      sourceUrl: url,
      domain: domain,
      retrievedAt: now.toISOString(),
      contentHash: sha256,
      queryTrigger: query,
      trustLevel: 'WEB_UNVERIFIED',
      revalidationDate: revalidationDate
    };
  }

  return {
    success: true,
    record: result.record,
    status: TRUST_STATUS.CANDIDATE,
    provenance: result.record?.provenance
  };
}

/**
 * Check curated memory records for expired facts requiring revalidation.
 */
export function checkExpiredFacts() {
  const records = loadCuratedKnowledgeStore();
  const now = new Date();

  const expired = [];
  records.forEach(r => {
    if (r.provenance && r.provenance.revalidationDate) {
      const revDate = new Date(r.provenance.revalidationDate);
      if (now > revDate) {
        r.requiresRevalidation = true;
        expired.push(r);
      }
    }
  });

  return expired;
}
