import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ExternalLink, Globe, Search, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface SearchResult {
  engine: 'openalex' | 'europepmc' | 'wikipedia' | 'duckduckgo' | 'ethio-catalog';
  title: string;
  snippet: string;
  url?: string;
  year?: number;
}

const ALL_ENGINES = [
  { id: 'ethio-catalog', label: 'Ethio Breeds & NVI' },
  { id: 'openalex', label: 'OpenAlex Research' },
  { id: 'europepmc', label: 'Europe PMC' },
  { id: 'wikipedia', label: 'Wikipedia' },
  { id: 'duckduckgo', label: 'DuckDuckGo' },
] as const;

export const SearchKnowledgeHub: React.FC = () => {
  const [query, setQuery] = useState('Boran cattle');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [selectedEngines, setSelectedEngines] = useState<string[]>(
    ALL_ENGINES.map((e) => e.id)
  );

  const searchQuery = useQuery({
    queryKey: ['multi-search', submittedQuery, selectedEngines.join(',')],
    queryFn: () =>
      apiFetch<{
        query: string;
        totalResults: number;
        results: SearchResult[];
      }>(
        `/api/v1/search/multi?q=${encodeURIComponent(submittedQuery)}&engines=${encodeURIComponent(
          selectedEngines.join(',')
        )}`
      ),
    enabled: submittedQuery.trim().length >= 2,
  });

  const vaccinesQuery = useQuery({
    queryKey: ['nvi-vaccines'],
    queryFn: () =>
      apiFetch<{
        schedules: Array<{
          code: string;
          species: string;
          disease: string;
          localName?: string;
          vaccineName: string;
          frequency: string;
          timingNotes: string;
          source: string;
        }>;
      }>('/api/v1/search/vaccines'),
  });

  function toggleEngine(id: string) {
    setSelectedEngines((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 text-base font-semibold text-stone-900">
          <Globe className="h-5 w-5 text-green-700" />
          Multi-Engine Livestock & Scientific Knowledge Search
        </h3>
        <p className="mt-1 text-xs text-stone-500">
          Queries OpenAlex, Europe PMC, Wikipedia, DuckDuckGo, and the Ethiopian Breed & NVI Vaccine Catalog in parallel.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmittedQuery(query.trim());
          }}
          className="mt-4 flex flex-wrap gap-2"
        >
          <input
            required
            minLength={2}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search breeds, diseases, vaccines, feed, aquaculture..."
            className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-green-700 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searchQuery.isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900"
          >
            <Search className="h-4 w-4" />
            {searchQuery.isFetching ? 'Searching...' : 'Search All Engines'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {ALL_ENGINES.map((eng) => {
            const active = selectedEngines.includes(eng.id);
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => toggleEngine(eng.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-green-100 text-green-900 ring-1 ring-green-700/30'
                    : 'bg-stone-100 text-stone-500'
                }`}
              >
                {eng.label}
              </button>
            );
          })}
        </div>

        {searchQuery.data && (
          <div className="mt-5 space-y-3">
            <p className="text-xs font-medium text-stone-500">
              {searchQuery.data.totalResults} results for "{searchQuery.data.query}"
            </p>
            {searchQuery.data.results.map((r, idx) => (
              <div key={`${r.engine}-${idx}`} className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-stone-900">{r.title}</span>
                  <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-stone-700">
                    {r.engine}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-600">{r.snippet}</p>
                {r.url && (
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-green-800 hover:underline"
                  >
                    Open Source <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-stone-900">
          <ShieldCheck className="h-5 w-5 text-green-700" />
          Ethiopian NVI Reference Vaccination Schedules
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(vaccinesQuery.data?.schedules ?? []).map((v) => (
            <div key={v.code} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
              <div className="flex items-center justify-between font-semibold text-stone-900">
                <span>
                  {v.disease} {v.localName ? `(${v.localName})` : ''}
                </span>
                <span className="rounded-full bg-green-100 px-2 py-0.5 uppercase text-green-900">
                  {v.species}
                </span>
              </div>
              <p className="mt-1 font-medium text-stone-700">{v.vaccineName} • {v.frequency}</p>
              <p className="mt-0.5 text-stone-500">{v.timingNotes}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1 text-[11px] text-stone-500">
          <BookOpen className="h-3.5 w-3.5" /> Source: National Veterinary Institute (NVI, Bishoftu) & Ethiopian Ministry of Agriculture.
        </p>
      </div>
    </div>
  );
};
