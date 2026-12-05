import type { LocalizedText } from '../../application/i18n/messages';
import type { InspectorKind } from '../../domain/rules/directives';
import type { TuberJudgment } from '../../domain/rules/grading';

interface CitationSlipProps {
  readonly judgment: TuberJudgment | null;
  readonly inspector: InspectorKind;
  readonly dismissed: boolean;
  readonly text: LocalizedText;
  readonly onDismiss: () => void;
}

/**
 * Printed Ministry citation slip or Babushka scolding note for failed tuber inspections.
 */
export function CitationSlip({
  judgment,
  inspector,
  dismissed,
  text,
  onDismiss,
}: CitationSlipProps) {
  if (judgment === null || judgment.passed || dismissed) {
    return null;
  }

  return (
    <div
      class={`citation-slip citation-${inspector}`}
      data-testid="citation-slip"
      role="status"
    >
      <div class="citation-top">
        <span class="citation-title">{text.citationHeader(inspector)}</span>
        <span class="citation-fine">{judgment.payDelta}</span>
        <button
          type="button"
          class="citation-dismiss"
          data-testid="dismiss-citation"
          aria-label={text.closeLabel}
          onClick={onDismiss}
        >
          ×
        </button>
      </div>

      <ul class="citation-items">
        {judgment.citations.map((item) => (
          <li key={item.code} class="citation-item">
            <span class="citation-msg">{text.citationFlavor(inspector, item.code)}</span>
            <span class="citation-metric">
              {text.formatCitationMetric(item)} · -{item.penalty}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
