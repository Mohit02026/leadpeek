// Words the report needs that plain English lists lack: search, local-search and website terms, and the names of the services it talks
// about. Add to this list when the vocabulary gate flags a word the report is right to use. Lowercase, no endings needed for -s forms
// that are listed here explicitly.

export const REPORT_TERMS: ReadonlySet<string> = new Set(`
seo ai url urls sitemap sitemaps backlink backlinks schema schemas markup crawl crawled crawler crawling indexable indexed noindex canonical
metadata h1 h2 h3 subdomain subdomains webpage webpages website websites homepage online offline google googles maps chatgpt gemini perplexity
claude yelp bing facebook instagram nap cta faq pdf localbusiness serp serps keyword keywords citation citations geogrid
openseo gbp lookalike lookalikes sitewide uptime login logins kickoff onboarding spam spammy leftover leftovers outrank outranks outranked outranking setup
`.split(/\s+/).filter(Boolean))
