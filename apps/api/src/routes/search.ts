import { Hono } from 'hono';
import { ETHIOPIAN_BREEDS, ETHIOPIAN_VACCINE_SCHEDULES } from '@ethio/shared';
import type { AppEnv } from '../middleware/auth.js';

export interface SearchEngineResult {
  engine: 'openalex' | 'europepmc' | 'wikipedia' | 'duckduckgo' | 'ethio-catalog';
  title: string;
  snippet: string;
  url?: string;
  year?: number;
  metadata?: Record<string, unknown>;
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'EthioLivestockAI/1.0 (agricultural-research)' },
    });
  } finally {
    clearTimeout(id);
  }
}

async function searchOpenAlex(query: string): Promise<SearchEngineResult[]> {
  try {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per_page=4&select=id,title,publication_year,open_access,doi`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        id: string;
        title: string;
        publication_year?: number;
        doi?: string;
        open_access?: { oa_url?: string };
      }>;
    };
    return (data.results ?? []).map((w) => ({
      engine: 'openalex',
      title: w.title,
      snippet: `Scholarly work (${w.publication_year ?? 'n.d.'})`,
      url: w.open_access?.oa_url || w.doi || w.id,
      year: w.publication_year,
    }));
  } catch {
    return [];
  }
}

async function searchEuropePmc(query: string): Promise<SearchEngineResult[]> {
  try {
    const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&pageSize=4`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      resultList?: {
        result?: Array<{
          id: string;
          source: string;
          title: string;
          pubYear?: string;
          journalTitle?: string;
        }>;
      };
    };
    return (data.resultList?.result ?? []).map((r) => ({
      engine: 'europepmc',
      title: r.title,
      snippet: `${r.journalTitle ?? 'Life Sciences'} (${r.pubYear ?? ''})`,
      url: `https://europepmc.org/article/${r.source}/${r.id}`,
      year: r.pubYear ? Number(r.pubYear) : undefined,
    }));
  } catch {
    return [];
  }
}

async function searchWikipedia(query: string): Promise<SearchEngineResult[]> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&format=json&origin=*`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { search?: Array<{ pageid: number; title: string; snippet: string }> };
    };
    return (data.query?.search ?? []).map((item) => ({
      engine: 'wikipedia',
      title: item.title,
      snippet: item.snippet.replace(/<[^>]+>/g, ''),
      url: `https://en.wikipedia.org/?curid=${item.pageid}`,
    }));
  } catch {
    return [];
  }
}

async function searchDuckDuckGo(query: string): Promise<SearchEngineResult[]> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };
    const out: SearchEngineResult[] = [];
    if (data.AbstractText) {
      out.push({
        engine: 'duckduckgo',
        title: data.Heading || query,
        snippet: data.AbstractText,
        url: data.AbstractURL || undefined,
      });
    }
    for (const rt of (data.RelatedTopics ?? []).slice(0, 2)) {
      if (rt.Text) {
        out.push({
          engine: 'duckduckgo',
          title: rt.Text.split(' - ')[0] || query,
          snippet: rt.Text,
          url: rt.FirstURL,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

function searchInternalCatalog(query: string): SearchEngineResult[] {
  const q = query.toLowerCase();
  const out: SearchEngineResult[] = [];
  for (const b of ETHIOPIAN_BREEDS) {
    if (`${b.name} ${b.species} ${b.origin} ${b.purpose}`.toLowerCase().includes(q)) {
      out.push({
        engine: 'ethio-catalog',
        title: `${b.name} (${b.species})`,
        snippet: `Origin: ${b.origin} • Purpose: ${b.purpose} • ${b.isIndigenous ? 'Indigenous Ethiopian Breed' : 'Commercial/Crossbred'}`,
      });
    }
  }
  for (const v of ETHIOPIAN_VACCINE_SCHEDULES) {
    if (`${v.disease} ${v.localName ?? ''} ${v.vaccineName} ${v.species}`.toLowerCase().includes(q)) {
      out.push({
        engine: 'ethio-catalog',
        title: `${v.disease}${v.localName ? ` (${v.localName})` : ''} — ${v.species}`,
        snippet: `${v.vaccineName} • ${v.frequency}. ${v.timingNotes}`,
      });
    }
  }
  return out.slice(0, 6);
}

export const searchRoutes = new Hono<AppEnv>();

searchRoutes.get('/multi', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 2) {
    return c.json({ error: 'Query parameter q (min 2 chars) is required' }, 400);
  }
  const enginesParam = (c.req.query('engines') ?? 'ethio-catalog,openalex,europepmc,wikipedia,duckduckgo')
    .split(',')
    .map((s) => s.trim());

  const tasks: Array<Promise<SearchEngineResult[]>> = [];
  if (enginesParam.includes('ethio-catalog')) tasks.push(Promise.resolve(searchInternalCatalog(q)));
  if (enginesParam.includes('openalex')) tasks.push(searchOpenAlex(q));
  if (enginesParam.includes('europepmc')) tasks.push(searchEuropePmc(q));
  if (enginesParam.includes('wikipedia')) tasks.push(searchWikipedia(q));
  if (enginesParam.includes('duckduckgo')) tasks.push(searchDuckDuckGo(q));

  const settled = await Promise.all(tasks);
  const results = settled.flat();

  return c.json({
    query: q,
    enginesQueried: enginesParam,
    totalResults: results.length,
    results,
  });
});

searchRoutes.get('/vaccines', (c) => {
  const species = c.req.query('species');
  const schedules = species
    ? ETHIOPIAN_VACCINE_SCHEDULES.filter((s) => s.species === species)
    : ETHIOPIAN_VACCINE_SCHEDULES;
  return c.json({ schedules });
});
