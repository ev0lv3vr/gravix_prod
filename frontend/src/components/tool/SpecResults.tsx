'use client';

import { useState } from 'react';
import { FileText, ChevronDown, ChevronUp, Download, Loader2, Mail, Package } from 'lucide-react';
import { AnalysisProgress, SPEC_STAGES } from '@/components/ui/AnalysisProgress';
import { ConfidenceBadge } from '../shared/ConfidenceBadge';
import { FeedbackPrompt } from '../results/FeedbackPrompt';
import { KnownRisksSection, type KnownRiskData } from './KnownRisksSection';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { buildExpertReviewMailto } from '@/lib/reportActions';
import { showToast } from '@/lib/toast';
import type { MatchingProduct } from '@/lib/types';

interface SpecResultsProps {
  status: 'idle' | 'loading' | 'success' | 'error';
  data?: SpecResultData | null;
  specId?: string | null;
  errorMessage?: string | null;
  onNewAnalysis?: () => void;
  isFree?: boolean;
}

interface SpecResultData {
  recommendedSpec: {
    materialType: string;
    chemistry: string;
    subcategory: string;
    rationale: string;
    exampleProducts?: string[];
  };
  productCharacteristics: {
    viscosityRange?: string;
    color?: string;
    cureTime?: string;
    expectedStrength?: string;
    temperatureResistance?: string;
    flexibility?: string;
    gapFillCapability?: string;
  };
  applicationGuidance: {
    surfacePreparation: string[];
    applicationTips: string[];
    curingNotes: string[];
    commonMistakesToAvoid: string[];
  };
  warnings: string[];
  alternatives: Array<{
    materialType: string;
    chemistry: string;
    advantages: string[];
    disadvantages: string[];
    whenToUse: string;
  }>;
  matchingProducts?: MatchingProduct[];
  confidenceScore: number | null;
  knowledgeEvidenceCount?: number;
  knownRisks?: string[];
  knownRiskData?: KnownRiskData;
}

export function SpecResults({ status, data, specId, errorMessage, onNewAnalysis, isFree = true }: SpecResultsProps) {
  const [expandedAlts, setExpandedAlts] = useState<number[]>([]);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleExportPdf = async () => {
    if (!specId || isExportingPdf) return;

    setIsExportingPdf(true);
    try {
      await api.downloadSpecPdf(specId);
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

  /* ===== Component 2.4: Empty State ===== */
  if (status === 'idle') {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-8">
        <FileText className="w-12 h-12 text-brand-600 mb-4" strokeWidth={1.5} />
        <h2 className="text-lg font-semibold text-[#94A3B8] mb-2">
          Your specification will appear here
        </h2>
        <p className="text-sm text-[#64748B]">
          Fill out the form to generate a vendor-neutral material spec with application guidance.
        </p>
      </div>
    );
  }

  /* ===== Component 2.5: Loading State ===== */
  if (status === 'loading') {
    return <AnalysisProgress active stages={SPEC_STAGES} />;
  }

  /* ===== Error State ===== */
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

  /* ===== Component 2.6: Completed State ===== */
  if (status === 'success' && data) {
    return (
      <div className="space-y-6 [overflow-wrap:anywhere]" data-testid="analysis-results">
        {/* 1. Summary header */}
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
          <div>
            <h2 className="text-2xl font-bold text-white">{data.recommendedSpec.materialType}</h2>
            <p className="text-sm text-[#94A3B8] mt-1">{data.recommendedSpec.chemistry}</p>
            {data.recommendedSpec.exampleProducts && data.recommendedSpec.exampleProducts.length > 0 && (
              <p className="text-sm text-accent-500 mt-1.5 font-medium">
                e.g., {data.recommendedSpec.exampleProducts.join(' · ')}
              </p>
            )}
          </div>
          <ConfidenceBadge score={data.confidenceScore} caseCount={data.knowledgeEvidenceCount} />
        </div>

        {/* 2. Key properties */}
        {Object.values(data.productCharacteristics).some(value => value && value !== 'Unknown') && (
          <div className="bg-brand-800 border border-[#1F2937] rounded-lg p-6">
            <h3 className="text-sm font-semibold text-white mb-4">Key Properties</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Object.entries(data.productCharacteristics).map(([key, value]) => {
                if (!value || value === 'Unknown') return null;
                const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
                return (
                  <div key={key} className="py-2 border-b border-[#1F2937] last:border-0">
                    <div className="text-xs text-[#64748B]">{label}</div>
                    <div className="text-sm font-mono text-white">{value}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Rationale */}
        {data.recommendedSpec.rationale && (
          <div className="bg-brand-800 border border-[#1F2937] rounded-lg p-6">
            <h3 className="text-sm font-semibold text-white mb-3">Rationale</h3>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{data.recommendedSpec.rationale}</p>
          </div>
        )}

        {/* 4. Surface prep guidance */}
        {data.applicationGuidance.surfacePreparation.length > 0 && (
          <div className="bg-brand-800 border border-[#1F2937] rounded-lg p-6">
            <h3 className="text-sm font-semibold text-white mb-3">Surface Preparation</h3>
            <ol className="space-y-2">
              {data.applicationGuidance.surfacePreparation.map((step, i) => (
                <li key={i} className="text-sm text-[#94A3B8] flex items-start gap-2">
                  <span className="text-accent-500 font-semibold">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* 5. Application tips */}
        {data.applicationGuidance.applicationTips.length > 0 && (
          <div className="bg-brand-800 border border-[#1F2937] rounded-lg p-6">
            <h3 className="text-sm font-semibold text-white mb-3">Application Tips</h3>
            <ol className="space-y-2">
              {data.applicationGuidance.applicationTips.map((tip, i) => (
                <li key={i} className="text-sm text-[#94A3B8] flex items-start gap-2">
                  <span className="text-accent-500 font-semibold">{i + 1}.</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* 6. Warnings */}
        {data.warnings.length > 0 && (
          <div className="bg-warning/5 border-l-[3px] border-l-warning rounded-r-lg p-4">
            <h3 className="text-sm font-semibold text-warning mb-2">⚠ Warnings</h3>
            <ul className="space-y-1">
              {data.warnings.map((w, i) => (
                <li key={i} className="text-sm text-[#94A3B8]">• {w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 6b. Known Risks — rich view if available, fallback to basic */}
        {data.knownRiskData && (
          <KnownRisksSection data={data.knownRiskData} />
        )}
        {!data.knownRiskData && data.knownRisks && data.knownRisks.length > 0 && (
          <div className="bg-red-500/5 border-l-[3px] border-l-red-500 rounded-r-lg p-4">
            <h3 className="text-sm font-semibold text-red-400 mb-2">⚡ Known Risks</h3>
            <p className="text-xs text-[#94A3B8] mb-2">Previous failure patterns detected for this product/substrate combination:</p>
            <ul className="space-y-1">
              {data.knownRisks.map((risk, i) => (
                <li key={i} className="text-sm text-[#94A3B8]">• {risk}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 7. Alternatives (collapsible) */}
        {data.alternatives.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-white mb-2">Alternatives</h3>
            {data.alternatives.map((alt, i) => (
              <div key={i} className="bg-brand-800 border border-[#1F2937] rounded-lg overflow-hidden">
                <button
                  onClick={() => setExpandedAlts(prev => prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i])}
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-[#1F2937] transition-colors"
                >
                  <div>
                    <span className="text-sm font-semibold text-white">{alt.chemistry}</span>
                    <span className="text-xs text-[#64748B] ml-2">{alt.materialType}</span>
                  </div>
                  {expandedAlts.includes(i) ? <ChevronUp className="w-4 h-4 text-[#64748B]" /> : <ChevronDown className="w-4 h-4 text-[#64748B]" />}
                </button>
                {expandedAlts.includes(i) && (
                  <div className="px-4 pb-4 space-y-3 border-t border-[#1F2937]">
                    <div className="pt-3">
                      <h5 className="text-xs font-semibold text-success mb-1">Advantages</h5>
                      {alt.advantages.map((a, j) => (
                        <div key={j} className="text-xs text-[#94A3B8]">+ {a}</div>
                      ))}
                    </div>
                    <div>
                      <h5 className="text-xs font-semibold text-danger mb-1">Disadvantages</h5>
                      {alt.disadvantages.map((d, j) => (
                        <div key={j} className="text-xs text-[#94A3B8]">− {d}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 8. Matching Products */}
        {(() => {
          const allProducts = data.matchingProducts || [];
          const visibleProducts = isFree ? allProducts.slice(0, 1) : allProducts;
          const hiddenCount = isFree ? Math.max(0, allProducts.length - 1) : 0;

          if (allProducts.length > 0) {
            return (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-accent-500" />
                  Products Matching This Spec
                </h3>
                {visibleProducts.map((product, i) => (
                  <div key={i} className="bg-brand-800 border border-[#1F2937] rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="text-white font-medium">
                          {product.product_name}
                          {product.tds_available && (
                            <span className="ml-2 text-[10px] bg-accent-500/20 text-accent-500 px-1.5 py-0.5 rounded">
                              ✓ TDS on file
                            </span>
                          )}
                        </h4>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {[product.manufacturer, product.chemistry_type].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>

                    {/* Key specs */}
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1 mt-3 text-xs">
                      {product.operating_temp && (
                        <div>
                          <span className="text-[#64748B]">Temp Range</span>
                          <span className="text-white ml-2">{product.operating_temp}</span>
                        </div>
                      )}
                      {product.shear_strength && (
                        <div>
                          <span className="text-[#64748B]">Shear Strength</span>
                          <span className="text-white ml-2">{product.shear_strength}</span>
                        </div>
                      )}
                      {product.cure_time && (
                        <div>
                          <span className="text-[#64748B]">Cure</span>
                          <span className="text-white ml-2">{product.cure_time}</span>
                        </div>
                      )}
                    </div>

                    {/* Match reasons */}
                    {product.reasons && product.reasons.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {product.reasons.map((r, j) => (
                          <span key={j} className="text-[10px] bg-green-500/10 text-green-400 px-2 py-0.5 rounded">
                            ✓ {r}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Link to product page */}
                    {product.product_id && (
                      <a
                        href={`/products/${product.product_id}`}
                        className="text-xs text-accent-500 hover:underline mt-2 inline-block"
                      >
                        View full product data →
                      </a>
                    )}
                  </div>
                ))}

                {/* Free user upgrade prompt */}
                {isFree && hiddenCount > 0 && (
                  <div className="border border-accent-500/20 rounded-lg p-3 text-center">
                    <p className="text-sm text-[#94A3B8]">
                      {hiddenCount} more matching product{hiddenCount > 1 ? 's' : ''} available
                    </p>
                    <a href="/pricing" className="text-xs text-accent-500 hover:underline">
                      Upgrade to Pro to see all matches →
                    </a>
                  </div>
                )}
              </div>
            );
          }

          // No products matched — show CTA
          return (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-accent-500" />
                Products Matching This Spec
              </h3>
              <p className="text-sm text-[#64748B]">
                No products in the Gravix database match this specification yet.{' '}
                <a href="/products" className="text-accent-500 hover:underline">
                  Upload a TDS to add products →
                </a>
              </p>
            </div>
          );
        })()}

        {/* 9. Feedback prompt */}
        {specId && <FeedbackPrompt specId={specId} />}

        {/* 10. Action bar */}
        <div className="border-t border-[#1F2937] pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button 
              variant="outline" 
              className="h-auto min-h-[44px] whitespace-normal py-2 text-center"
              onClick={handleExportPdf}
              disabled={!specId || isExportingPdf}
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
                kind: 'spec',
                id: specId,
                title: data.recommendedSpec.materialType,
              })}>
                <Mail className="mr-2 h-4 w-4" />
                Request Expert Review
              </a>
            </Button>
            <Button variant="outline" className="h-auto min-h-[44px] whitespace-normal py-2 text-center" asChild>
              <a href="/failure">Run Failure Analysis</a>
            </Button>
            {onNewAnalysis && (
              <Button onClick={onNewAnalysis} className="h-auto min-h-[44px] whitespace-normal py-2 text-center">New Spec</Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}

export type { SpecResultData };
