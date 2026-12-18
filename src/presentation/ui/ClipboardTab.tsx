import type { LocalizedText } from '../../application/i18n/messages';

interface ClipboardTabProps {
  readonly text: LocalizedText;
  readonly dayNumber: number;
  readonly quotaCompleted: number;
  readonly quotaTarget: number;
  readonly open: boolean;
  readonly onToggle: () => void;
}

const TALLY_GROUP = 5;
/** Past this many potatoes the tally marks crowd the clipboard, so it shows a count instead. */
const TALLY_MAX = 25;

/**
 * The day's clipboard clipped to the desk: the day, a tally of potatoes done against the quota,
 * and a tap pulls the rulebook onto the board.
 */
export function ClipboardTab({
  text,
  dayNumber,
  quotaCompleted,
  quotaTarget,
  open,
  onToggle,
}: ClipboardTabProps) {
  const groups: number[] = [];
  for (let start = 0; start < quotaTarget; start += TALLY_GROUP) {
    groups.push(Math.min(TALLY_GROUP, quotaTarget - start));
  }

  return (
    <button
      type="button"
      class={`clipboard-tab${open ? ' is-open' : ''}`}
      data-testid="memo-toggle"
      aria-expanded={open}
      aria-label={`${text.rulebookAria}. ${text.dayLabel} ${String(dayNumber)}, ${String(quotaCompleted)}/${String(quotaTarget)}`}
      onClick={onToggle}
    >
      <span class="clipboard-clip" aria-hidden="true" />
      <span class="clipboard-day" data-testid="quota-pill">
        {text.dayLabel} {dayNumber}
      </span>
      {quotaTarget > TALLY_MAX ? (
        <span class="clipboard-count" aria-hidden="true">
          {quotaCompleted}/{quotaTarget}
        </span>
      ) : (
        <span class="clipboard-tally" aria-hidden="true">
          {groups.map((groupSize, groupIndex) => (
            <span key={groupIndex} class="tally-group">
              {Array.from({ length: groupSize }, (_, i) => {
                const index = groupIndex * TALLY_GROUP + i;
                const done = index < quotaCompleted ? ' is-done' : '';
                return <span key={i} class={`tally-mark${done}`} />;
              })}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
