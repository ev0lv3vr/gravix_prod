'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ClipboardList, Download, Loader2, Mail } from 'lucide-react';
import { AnalysisProgress, FAILURE_STAGES } from '@/components/ui/AnalysisProgress';
import { ConfidenceBadge } from '../shared/ConfidenceBadge';
import { FeedbackPrompt } from '../results/FeedbackPrompt';
import { VisualAnalysisSection, type VisualAnalysisItem } from './VisualAnalysisSection';
import { TDSComplianceSection, type TDSComplianceItem } from './TDSComplianceSection';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { buildExpertReviewMailto } from '@/lib/reportActions';
import { showToast } from '@/lib/toast';

interface FailureResultsProps {
  status: 'idle' | 'loading' | 'success' | 'error';
  data?: FailureResultData | null;
  analysisId?: string | null;
  errorMessage?: string | null;
  onNewAnalysis?: () => void;
  onRunSpecAnalysis?: () => void;
  isFree?: boolean;
}

interface SimilarCaseItem {
  id: string;
  title?: string;
  industry?: string;
  substrate_a?: string;
  substrate_b?: string;
  failure_mode?: string;
  root_cause_category?: string;
  confidence_score?: number;
  outcome?: string;
}

interface FailureResultData {
  diagnosis: {
    topRootCause: string;
    confidence: number | null;
    explanation: string;
  };
  rootCauses: Array<{
    rank: number;
    cause: string;
    category: string;
    confidence: number | null;
    explanation: string;
    mechanism: string;
    gravixData?: string;
  }>;
  contributingFactors: string[];
  immediateActions: string[];
  longTermSolutions: string[];
  preventionPlan: string[];
  similarCases?: SimilarCaseItem[];
  confidenceScore: number | null;
  knowledgeEvidenceCount?: number;
  // Phase 3: Visual analysis results
  visualAnalysis?: VisualAnalysisItem[];
  userSelectedFailureMode?: string;
  // Phase 3: TDS compliance results
  tdsCompliance?: {
    productName: string;
    items: TDSComplianceItem[];
  };
}

export function FailureResults({ status, data, analysisId, errorMessage, onNewAnalysis, onRunSpecAnalysis, isFree: _isFree = true }: FailureResultsProps) {
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleExportPdf = async () => {
    if (!analysisId || isExportingPdf) return;

    setIsExportingPdf(true);
    try {
      await api.downloadAnalysisPdf(analysisId);
      showToast({ message: 'PDF export started.', type: 'success' });
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : 'Failed to export PDF.',
        type: 'error',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  /* Empty State */
  if (status === 'idle') {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-8">
        <Search className="w-12 h-12 text-brand-600 mb-4" strokeWidth={1.5} />
        <h2 className="text-lg font-semibold text-[#94A3B8] mb-2">Your analysis will appear here</h2>
        <p className="text-sm text-[#64748B]">Fill out the form to diagnose your adhesive failure with ranked root causes.</p>
      </div>
    );
  }

  /* Loading State */
  if (status === 'loading') {
    return <AnalysisProgress active stages={FAILURE_STAGES} />;
  }

  /* Error State */
  if (status === 'error') {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-8">
        <div className="w-full max-w-md space-y-4">
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-lg">⚠️</span>
              <h2 className="text-base font-semibold text-red-400">Analysis Failed</h2>
            </div>
            <p className="text-sm text-[#94A3B8]">
              {errorMessage || 'Something went wrong. Please try again.'}
            </p>
          </div>
          {onNewAnalysis && (
            <Button onClick={onNewAnalysis} variant="outline" className="w-full">
              Try Again
            </Button>
          )}
        </div>
      </div>
    );
  }

  /* Completed State (Component 3.2) */
  if (status === 'success' && data) {
    return (
      <div className="space-y-6 [overflow-wrap:anywhere]" data-testid="analysis-results">
        {/* 1. Diagnosis summary */}
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
          <div>
            <div className="text-xs text-[#64748B] mb-1">Primary root cause</div>
            <h2 className="text-2xl font-bold text-white">{data.diagnosis.topRootCause}</h2>
            <p className="text-sm text-[#94A3B8] mt-2">{data.diagnosis.explanation}</p>
          </div>
          <ConfidenceBadge score={data.confidenceScore} caseCount={data.knowledgeEvidenceCount} />
        </div>

        {/* 2. Root cause cards (ranked) */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Root Causes (Ranked)</h3>
          {data.rootCauses.map((rc) => (
            <div key={rc.rank} className="bg-brand-800 border border-[#1F2937] rounded-lg p-4">
              <div className="flex items-start gap-3">
                <div className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold text-white',
                  rc.rank === 1 ? 'bg-accent-500' : 'bg-[#374151]'
                )}>{rc.rank}</div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-white">{rc.cause}</span>
                    {typeof rc.confidence === 'number' && (
                      <span className={cn('text-xs font-mono px-2 py-0.5 rounded',
                        rc.confidence >= 0.8 ? 'bg-emerald-500/10 text-emerald-400' :
                        rc.confidence >= 0.6 ? 'bg-accent-500/10 text-accent-500' :
                        'bg-amber-500/10 text-amber-400'
                      )}>{Math.round(rc.confidence * 100)}%</span>
                    )}
                  </div>
                  {rc.gravixData && (
                    <p className="text-xs text-accent-500 mb-1">Gravix Data: {rc.gravixData}</p>
                  )}
                  <p className="text-xs text-[#94A3B8] mb-1">{rc.explanation}</p>
                  <p className="text-xs text-[#64748B] font-mono">{rc.mechanism}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 2.5. Visual Analysis — renders when photos uploaded */}
        {data.visualAnalysis && data.visualAnalysis.length > 0 && (
          <VisualAnalysisSection
            items={data.visualAnalysis}
            userSelectedMode={data.userSelectedFailureMode}
          />
        )}

        {/* 2.6. TDS Compliance — renders when product from TDS database selected */}
        {data.tdsCompliance && data.tdsCompliance.items.length > 0 && (
          <TDSComplianceSection
            productName={data.tdsCompliance.productName}
            items={data.tdsCompliance.items}
          />
        )}

        {/* 3. Contributing factors */}
        {data.contributingFactors.length > 0 && (
          <div className="bg-brand-800 border border-[#1F2937] rounded-lg p-4">
            <h3 className="text-sm font-semibold text-white mb-3">Contributing Factors</h3>
            <ul className="space-y-1">
              {data.contributingFactors.map((f, i) => (
                <li key={i} className="text-sm text-[#94A3B8] flex items-start gap-2">
                  <span className="text-accent-500">•</span>{f}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 4. Immediate actions (red border) */}
        {data.immediateActions.length > 0 && (
          <div className="border-l-[3px] border-l-red-500 bg-red-500/5 rounded-r-lg p-4">
            <h3 className="text-sm font-semibold text-red-400 mb-3">Do This Now</h3>
            <ol className="space-y-2">
              {data.immediateActions.map((a, i) => (
                <li key={i} className="text-sm text-[#94A3B8] flex items-start gap-2">
                  <span className="text-red-400 font-semibold">{i + 1}.</span>{a}
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* 5. Long-term solutions (blue border) */}
        {data.longTermSolutions.length > 0 && (
          <div className="border-l-[3px] border-l-accent-500 bg-accent-500/5 rounded-r-lg p-4">
            <h3 className="text-sm font-semibold text-accent-500 mb-3">Long-Term Fixes</h3>
            <ul className="space-y-2">
              {data.longTermSolutions.map((s, i) => (
                <li key={i} className="text-sm text-[#94A3B8] flex items-start gap-2">
                  <span className="text-accent-500">•</span>{s}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 6. Prevention plan (green border) */}
        {data.preventionPlan.length > 0 && (
          <div className="border-l-[3px] border-l-emerald-500 bg-emerald-500/5 rounded-r-lg p-4">
            <h3 className="text-sm font-semibold text-emerald-400 mb-3">Prevention Plan</h3>
            <ul className="space-y-2">
              {data.preventionPlan.map((p, i) => (
                <li key={i} className="text-sm text-[#94A3B8] flex items-start gap-2">
                  <span className="text-emerald-400">•</span>{p}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 7. Similar cases */}
        {data.similarCases && data.similarCases.length > 0 && (
          <div className="bg-brand-800 border border-[#1F2937] rounded-lg p-4">
            <h3 className="text-sm font-semibold text-white mb-3">
              Similar Cases
              <span className="text-xs text-[#64748B] ml-2 font-normal">from Gravix knowledge base</span>
            </h3>
            <div className="space-y-2">
              {data.similarCases.map((c, i) => {
                const displayTitle = c.title || [c.substrate_a, c.substrate_b].filter(Boolean).join(' → ') || 'Related Case';
                const displayMeta = c.industry || c.failure_mode || c.root_cause_category || '';
                const outcomeLabel = c.outcome === 'resolved' ? '✅ Resolved'
                  : c.outcome === 'partially_resolved' ? '🔶 Partial'
                  : c.outcome ? `📋 ${c.outcome}` : null;
                return (
                  <a key={i} href={`/history/failure/${c.id}`} className="block p-3 rounded-lg hover:bg-[#1F2937] transition-colors border border-transparent hover:border-[#374151]">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-accent-500 font-medium">{displayTitle}</span>
                      {c.confidence_score != null && (
                        <span className="text-xs font-mono text-[#64748B]">{Math.round(c.confidence_score * 100)}%</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      {displayMeta && <span className="text-xs text-[#64748B]">{displayMeta}</span>}
                      {outcomeLabel && <span className="text-xs text-[#94A3B8]">{outcomeLabel}</span>}
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {/* 8. Create 8D Investigation cross-link */}
        {analysisId && (
          <div className="bg-brand-800 border border-accent-500/30 rounded-lg p-4">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-start gap-3">
                <ClipboardList className="h-5 w-5 shrink-0 text-accent-500" />
                <div>
                  <h3 className="text-sm font-semibold text-white">Start an 8D Investigation</h3>
                  <p className="text-xs text-[#94A3B8]">Turn this analysis into a formal 8D investigation with action tracking and sign-off.</p>
                </div>
              </div>
              <Button variant="outline" className="h-auto min-h-[44px] shrink-0 whitespace-normal py-2 text-center" asChild>
                <Link href={`/investigations/new?analysis_id=${analysisId}`}>
                  Create 8D Investigation →
                </Link>
              </Button>
            </div>
          </div>
        )}

        {/* 9. Feedback prompt */}
        {analysisId && <FeedbackPrompt analysisId={analysisId} />}

        {/* 10. Action bar */}
        <div className="border-t border-[#1F2937] pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button 
              variant="outline" 
              className="h-auto min-h-[44px] whitespace-normal py-2 text-center"
              onClick={handleExportPdf}
              disabled={!analysisId || isExportingPdf}
            >
              {isExportingPdf ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              {isExportingPdf ? 'Exporting...' : 'Export PDF'}
            </Button>
            <Button 
              variant="outline" 
              className="h-auto min-h-[44px] whitespace-normal py-2 text-center"
              asChild
            >
              <a href={buildExpertReviewMailto({
                kind: 'analysis',
                id: analysisId,
                title: data.diagnosis.topRootCause,
              })}>
                <Mail className="mr-2 h-4 w-4" />
                Request Expert Review
              </a>
            </Button>
            {onRunSpecAnalysis && (
              <Button onClick={onRunSpecAnalysis} variant="outline" className="h-auto min-h-[44px] whitespace-normal py-2 text-center">Run Spec Analysis →</Button>
            )}
            {onNewAnalysis && (
              <Button onClick={onNewAnalysis} className="h-auto min-h-[44px] whitespace-normal py-2 text-center">New Analysis</Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}

export type { FailureResultData };
