import type { LocalizedText } from '../../application/i18n/messages';
import type { TuberSummary } from '../../domain/potato/tuberMetrics';

interface DevTelemetryProps {
  readonly text: LocalizedText;
  readonly summary: TuberSummary;
}

/** Live peel numbers for playtest builds (`?dev=1`); normal play never shows them. */
export function DevTelemetry({ text, summary }: DevTelemetryProps) {
  return (
    <div class="dev-telemetry" aria-hidden="true">
      <span data-testid="skin-readout">
        {text.skinLabel} {Math.round(summary.skinRemainingRatio * 100)}%
      </span>
      <span data-testid="waste-readout">
        {text.wasteLabel} {Math.round(summary.fleshWasteRatio * 100)}%
      </span>
      <span data-testid="spots-readout">
        {text.spotsLabel} {summary.exposedDefectSpots}
      </span>
    </div>
  );
}
