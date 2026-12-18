import type { LocalizedText } from '../../application/i18n/messages';
import type { BlueprintId } from '../../domain/economy/blueprints';
import type { DirectiveSet } from '../../domain/rules/directives';

interface DirectiveMemoDrawerProps {
  readonly open: boolean;
  readonly directive: DirectiveSet;
  readonly peelerUnlocked: boolean;
  /** Blueprints the player has requisitioned, listed as their kit. */
  readonly kit: readonly BlueprintId[];
  readonly text: LocalizedText;
  readonly onClose: () => void;
}

/**
 * Floating stamped rulebook memo showing active Ministry tolerances without shrinking the canvas.
 */
export function DirectiveMemoDrawer({
  open,
  directive,
  peelerUnlocked,
  kit,
  text,
  onClose,
}: DirectiveMemoDrawerProps) {
  if (!open) {
    return null;
  }

  const maxSkinPct = Math.round(directive.maxSkinRemainingRatio * 100);
  const maxDirtPct = Math.round(directive.maxDirtRemainingRatio * 100);
  const maxWastePct =
    directive.maxFleshWasteRatio === null ? null : Math.round(directive.maxFleshWasteRatio * 100);

  return (
    <aside class="memo-drawer" data-testid="memo-drawer" aria-label={text.memoHeading}>
      <div class="memo-drawer-header">
        <span class="memo-stamp">
          {text.memoHeading} · {text.dayLabel} {directive.dayNumber} ·{' '}
          {text.inspectorNames[directive.inspector]}
        </span>
        <button
          type="button"
          class="drawer-close-btn"
          data-testid="memo-close"
          onClick={onClose}
        >
          {text.closeLabel}
        </button>
      </div>

      <p class="memo-drawer-lead">{text.directiveDescriptions[directive.code]}</p>

      <h3 class="memo-drawer-subheading">{text.rulebookLimitsHeading}</h3>
      <ul class="memo-drawer-list">
        <li>{text.ruleSkinLimit(maxSkinPct)}</li>
        <li>{text.ruleDirtLimit(maxDirtPct)}</li>
        <li>{text.ruleEyeLimit(directive.maxExposedEyeSpots)}</li>
        <li>{text.ruleBruiseLimit(directive.maxExposedBruiseSpots)}</li>
        <li>
          {directive.enforceSolanineBan ? text.ruleSolanineActive : text.ruleSolanineInactive}
        </li>
        <li>{text.ruleWasteLimit(maxWastePct)}</li>
        <li>{text.ruleToolHint(peelerUnlocked)}</li>
      </ul>

      {kit.length > 0 ? (
        <>
          <h3 class="memo-drawer-subheading">{text.evening.kitHeading}</h3>
          <ul class="memo-drawer-list" data-testid="memo-kit">
            {kit.map((id) => (
              <li key={id}>{text.blueprints[id].name}</li>
            ))}
          </ul>
        </>
      ) : null}
    </aside>
  );
}
