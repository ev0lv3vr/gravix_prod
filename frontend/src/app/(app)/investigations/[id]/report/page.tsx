'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { investigationsApi } from '@/lib/investigations';

export default function InvestigationReportPage() {
  const id = useParams().id as string;
  const template = useSearchParams().get('template') || 'generic_8d';
  return <ReportPreview key={id + ':' + template} id={id} template={template} />;
}

function ReportPreview({ id, template }: { id: string; template: string }) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let url: string | undefined;
    investigationsApi.reportBlob(id, template).then(blob => {
      if (disposed) return;
      url = URL.createObjectURL(blob);
      setPdfUrl(url);
    }).catch(() => {
      if (!disposed) setFailed(true);
    });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, template]);

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link className="py-2 text-accent-400 hover:underline" href={'/investigations/' + id}>
          Back to investigation
        </Link>
        {pdfUrl && (
          <a className="rounded-md bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-500"
            href={pdfUrl} download={`8D-Report-${id.slice(0, 8)}.pdf`}>Download PDF</a>
        )}
      </div>
      {failed ? <p role="alert">Unable to open this report. Check your access and try again.</p>
        : pdfUrl ? <iframe title="8D Report" src={pdfUrl} className="h-[75vh] w-full border-0" />
        : <p role="status">Generating report…</p>}
    </section>
  );
}
