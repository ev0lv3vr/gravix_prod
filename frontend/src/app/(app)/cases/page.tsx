'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';

const MATERIALS = ['All Materials', 'Cyanoacrylate', 'Epoxy', 'Polyurethane', 'Silicone', 'Acrylic', 'Anaerobic'];
const FAILURE_MODES = ['All Failure Modes', 'Adhesive Failure', 'Cohesive Failure', 'Mixed Mode', 'Substrate Failure'];
const INDUSTRIES = ['All Industries', 'Automotive', 'Aerospace', 'Electronics', 'Medical Device', 'Construction'];

export default function CasesPage() {
  const [materialFilter, setMaterialFilter] = useState('All Materials');
  const [failureModeFilter, setFailureModeFilter] = useState('All Failure Modes');
  const [industryFilter, setIndustryFilter] = useState('All Industries');
  const [searchQuery, setSearchQuery] = useState('');
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    const filters: import('@/lib/types').CaseFilters = {};
    if (materialFilter !== 'All Materials') filters.materialCategory = materialFilter;
    if (failureModeFilter !== 'All Failure Modes') filters.failureMode = failureModeFilter;
    
    api.listCases(filters)
      .then(data => { if (!cancelled) setCases(data); })
      .catch(() => {
        if (!cancelled) {
          setCases([]);
          setFailed(true);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [materialFilter, failureModeFilter]);

  const filtered = cases.filter(c => {
    // Industry filter (client-side since API might not support it)
    if (industryFilter !== 'All Industries' && c.industry !== industryFilter) return false;
    
    // Search filter (client-side)
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const title = (c.title || '').toLowerCase();
      const summary = (c.summary || c.description || '').toLowerCase();
      if (!title.includes(q) && !summary.includes(q)) return false;
    }
    
    return true;
  });

  return (
    <div className="container mx-auto px-6 py-10">
      {/* Component 8.1: Page Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-2">Failure Case Library</h1>
        <p className="text-base text-[#94A3B8]">
          Browse published investigations by material and failure mode.
        </p>
      </div>

      {/* Component 8.2: Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 mb-8">
        <FilterSelect value={materialFilter} onChange={setMaterialFilter} options={MATERIALS} />
        <FilterSelect value={failureModeFilter} onChange={setFailureModeFilter} options={FAILURE_MODES} />
        <FilterSelect value={industryFilter} onChange={setIndustryFilter} options={INDUSTRIES} />
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
          <input
            type="text"
            placeholder="Search cases…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-10 pr-4 bg-[#111827] border border-[#374151] rounded text-sm text-white placeholder:text-[#64748B] focus:outline-none focus:border-accent-500"
          />
        </div>
      </div>

      {/* Component 8.3: Case Cards Grid */}
      {loading ? (
        <div className="text-center py-16 text-[#94A3B8]">Loading cases...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((c) => {
              const failureMode = c.failure_mode || c.failureMode || 'Unknown';
              const industry = c.industry || 'General';
              const title = c.title || 'Case Study';
              const summary = c.summary || c.description || '';
              const tags = c.tags || [];
              const slug = c.slug || c.id;
              
              return (
                <Link key={c.id} href={`/cases/${slug}`} className="block bg-brand-800 border border-[#1F2937] rounded-lg p-6 hover:border-accent-500/50 transition-colors group">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="px-2 py-0.5 rounded text-xs font-medium bg-accent-500/10 text-accent-500">{failureMode}</span>
                    <span className="px-2 py-0.5 rounded text-xs font-medium bg-[#1F2937] text-[#94A3B8]">{industry}</span>
                  </div>
                  <h3 className="text-base font-semibold text-white mb-2 group-hover:text-accent-500 transition-colors">{title}</h3>
                  <p className="text-sm text-[#94A3B8] leading-relaxed line-clamp-3">{summary}</p>
                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-3">
                      {tags.map((t: string) => (
                        <span key={t} className="text-xs text-[#64748B]">#{t}</span>
                      ))}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>

          {filtered.length === 0 && (
            <div className="text-center py-16 text-[#64748B]">{failed ? 'The case library is temporarily unavailable.' : 'No published cases match these filters.'}</div>
          )}
        </>
      )}
    </div>
  );
}

function FilterSelect({ value, onChange, options }: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 px-3 bg-[#111827] border border-[#374151] rounded text-sm text-white focus:outline-none focus:border-accent-500 appearance-none cursor-pointer"
    >
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}
