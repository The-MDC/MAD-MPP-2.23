/**
 * MAD Gambit — Live RSS Feed Engine
 * ------------------------------------------------------------------
 * Server-side fetch + parse of live RSS feeds across crypto, news,
 * entertainment, celebrity, political, tabloid and viral outlets, plus two
 * satire outlets (The Onion, Babylon Bee: `satire_flag: true`). See
 * FEED_SOURCES for the list. Runs in the Next.js server runtime (route
 * handler). No API key required.
 *
 * Known dead feed (checked 2026-12-05): the Reuters entry returns 404.
 * Candidate additions for prediction-market, regulator and Arbitrum news are
 * recorded in docs/MAD_GAMBIT_MASTER.md (PART 0 §5, item CF12), not here:
 * every source in this list also feeds the satirical news hub.
 */

export interface FeedSource {
  id: string;
  name: string;
  url: string;
  category: "crypto" | "macro" | "news" | "thesis" | "entertainment" | "satire" | "celebrity" | "political" | "tabloid" | "viral";
  trust_score: number;       // 1 to 10
  satire_flag: boolean;
  virality_weight: number;   // multiplier
}

export const FEED_SOURCES: FeedSource[] = [
  { id: "reuters",      name: "Global Headlines (Reuters)", url: "https://www.reutersagency.com/feed/?best-regions=global&best-sectors=top-news", category: "news", trust_score: 10, satire_flag: false, virality_weight: 1.0 },
  { id: "eonline",      name: "Entertainment Headlines (E!)", url: "https://www.eonline.com/syndication/feeds/rssfeeds/topstories.xml", category: "entertainment", trust_score: 7, satire_flag: false, virality_weight: 1.5 },
  { id: "tmz",          name: "Celebrity News (TMZ)", url: "https://www.tmz.com/rss.xml", category: "entertainment", trust_score: 6, satire_flag: false, virality_weight: 2.0 },
  { id: "dailymail",    name: "Tabloids (Daily Mail)", url: "https://www.dailymail.co.uk/articles.rss", category: "tabloid", trust_score: 4, satire_flag: false, virality_weight: 2.5 },
  { id: "coindesk",     name: "Crypto News (CoinDesk)", url: "https://www.coindesk.com/arc/outboundfeeds/rss/", category: "crypto", trust_score: 8, satire_flag: false, virality_weight: 1.2 },
  { id: "cointelegraph",name: "Crypto News (Cointelegraph)", url: "https://cointelegraph.com/rss", category: "crypto", trust_score: 8, satire_flag: false, virality_weight: 1.2 },
  { id: "theonion",     name: "The Onion", url: "https://www.theonion.com/rss", category: "satire", trust_score: 1, satire_flag: true, virality_weight: 3.0 },
  { id: "babylonbee",   name: "Babylon Bee", url: "https://babylonbee.com/feed", category: "satire", trust_score: 1, satire_flag: true, virality_weight: 3.0 },
  { id: "cryptopotato", name: "CryptoPotato", url: "https://cryptopotato.com/feed/", category: "crypto", trust_score: 6, satire_flag: false, virality_weight: 1.6 },
  { id: "ew",           name: "Entertainment Weekly", url: "https://ew.com/feed/", category: "entertainment", trust_score: 7, satire_flag: false, virality_weight: 1.7 },
  { id: "si",           name: "Sports Illustrated", url: "https://www.si.com/rss/si_topstories.rss", category: "news", trust_score: 8, satire_flag: false, virality_weight: 1.5 },
  { id: "redditviral",  name: "Social Viral Media (Reddit)", url: "https://www.reddit.com/r/ViralNews/.rss", category: "viral", trust_score: 5, satire_flag: false, virality_weight: 2.5 },
  // Top-source expansion across the 4 display buckets (Entertainment · Celebrity · Crypto · Political).
  { id: "variety",      name: "Variety", url: "https://variety.com/feed/", category: "entertainment", trust_score: 7, satire_flag: false, virality_weight: 1.6 },
  { id: "pagesix",      name: "Page Six", url: "https://pagesix.com/feed/", category: "celebrity", trust_score: 5, satire_flag: false, virality_weight: 2.2 },
  { id: "people",       name: "People", url: "https://people.com/feed/", category: "celebrity", trust_score: 6, satire_flag: false, virality_weight: 1.8 },
  { id: "usweekly",     name: "Us Weekly", url: "https://www.usmagazine.com/feed/", category: "celebrity", trust_score: 5, satire_flag: false, virality_weight: 2.1 },
  { id: "decrypt",      name: "Decrypt", url: "https://decrypt.co/feed", category: "crypto", trust_score: 7, satire_flag: false, virality_weight: 1.3 },
  { id: "theblock",     name: "The Block", url: "https://www.theblock.co/rss.xml", category: "crypto", trust_score: 8, satire_flag: false, virality_weight: 1.2 },
  { id: "bankless",     name: "Bankless", url: "https://www.bankless.com/rss/feed", category: "crypto", trust_score: 7, satire_flag: false, virality_weight: 1.3 },
  { id: "politico",     name: "Politico", url: "https://www.politico.com/rss/politicopicks.xml", category: "political", trust_score: 7, satire_flag: false, virality_weight: 1.4 },
  { id: "thehill",      name: "The Hill", url: "https://thehill.com/news/feed/", category: "political", trust_score: 7, satire_flag: false, virality_weight: 1.4 },
  { id: "bbcpolitics",  name: "BBC Politics", url: "https://feeds.bbci.co.uk/news/politics/rss.xml", category: "political", trust_score: 9, satire_flag: false, virality_weight: 1.1 },
  { id: "axios",        name: "Axios Politics", url: "https://api.axios.com/feed/", category: "political", trust_score: 8, satire_flag: false, virality_weight: 1.3 },
  { id: "thesun",       name: "The Sun", url: "https://www.thesun.co.uk/feed/", category: "tabloid", trust_score: 3, satire_flag: false, virality_weight: 2.6 },
  { id: "mirror",       name: "The Mirror", url: "https://www.mirror.co.uk/?service=rss", category: "tabloid", trust_score: 4, satire_flag: false, virality_weight: 2.4 },
  { id: "buzzfeed",     name: "BuzzFeed", url: "https://www.buzzfeed.com/index.xml", category: "viral", trust_score: 4, satire_flag: false, virality_weight: 2.8 },
];

export interface FeedItem {
  source: string;
  sourceId: string;
  category: FeedSource["category"];
  title: string;
  link: string;
  published: string;
  /** Best single image (back-compat — equals images[0] when present). */
  image?: string;
  /** Up to 2 candidate images from the feed item itself, best-first. The
   *  satire engine tops these up from the article page when the feed is thin. */
  images: string[];
  trust_score: number;
  satire_flag: boolean;
  virality_weight: number;
}

/** Junk-image heuristics — tracking pixels, sprites, logos, share icons. */
const IMAGE_DENY = /(?:sprite|logo|avatar|icon|favicon|pixel|1x1|blank|spacer|placeholder|advert)/i;

/**
 * Up to `max` image URLs from an RSS/Atom item, best-first:
 * media:content/thumbnail → enclosure → inline <img> in content:encoded.
 * Deduped and junk-filtered. Feeds vary wildly, so all three are scanned
 * rather than returning on the first hit.
 */
function extractImages(block: string, max = 2): string[] {
  const out: string[] = [];
  const seen: Record<string, boolean> = {};
  const push = (u: string | undefined) => {
    if (!u || out.length >= max) return;
    const url = u.trim();
    if (!url || seen[url] || IMAGE_DENY.test(url)) return;
    seen[url] = true;
    out.push(url);
  };

  const mediaRe = /<media:(?:content|thumbnail)[^>]*url=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = mediaRe.exec(block)) !== null && out.length < max) push(m[1]);

  const encRe = /<enclosure[^>]*url=["']([^"']+)["'][^>]*type=["']image/gi;
  while ((m = encRe.exec(block)) !== null && out.length < max) push(m[1]);

  const imgRe = /<img[^>]*src=["']([^"']+)["']/gi;
  while ((m = imgRe.exec(block)) !== null && out.length < max) push(m[1]);

  return out;
}

// Minimal, dependency-free RSS/Atom extraction (titles + links + dates).
function extractItems(xml: string, source: FeedSource): FeedItem[] {
  const items: FeedItem[] = [];
  const blocks = xml.split(/<item[\s>]|<entry[\s>]/i).slice(1);
  for (const block of blocks.slice(0, 8)) {
    const title = decodeXml(matchTag(block, "title"));
    let link = matchTag(block, "link");
    if (!link) {
      const href = block.match(/<link[^>]*href=["']([^"']+)["']/i);
      if (href) link = href[1];
    }
    const published =
      matchTag(block, "pubDate") || matchTag(block, "published") || matchTag(block, "updated") || "";
    if (title) {
      const images = extractImages(block, 2);
      items.push({
        source: source.name,
        sourceId: source.id,
        category: source.category,
        title: title.trim(),
        link: (link || "").trim(),
        published: published.trim(),
        image: images[0],
        images,
        trust_score: source.trust_score,
        satire_flag: source.satire_flag,
        virality_weight: source.virality_weight,
      });
    }
  }
  return items;
}

function matchTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const m = block.match(re);
  if (!m) return "";
  return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&"); // last, so "&amp;lt;" stays "&lt;"
}

export async function fetchFeed(source: FeedSource, timeoutMs = 6000): Promise<FeedItem[]> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(source.url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "MADGambit-RSS/2.23 (+https://the-mdc.github.io)" },
      // Next.js: revalidate every 5 min
      next: { revalidate: 300 } as any,
    });
    clearTimeout(t);
    if (!res.ok) return [];
    const xml = await res.text();
    return extractItems(xml, source);
  } catch {
    return [];
  }
}

export async function fetchAllFeeds(): Promise<FeedItem[]> {
  const results = await Promise.allSettled(FEED_SOURCES.map((s) => fetchFeed(s)));
  const items = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  // newest-ish first; fall back to source order when dates are unparseable
  return items.sort((a, b) => {
    const ta = Date.parse(a.published) || 0;
    const tb = Date.parse(b.published) || 0;
    return tb - ta;
  });
}
