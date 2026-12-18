import type { GameSession, SessionActionResult } from '../../application/session/gameSession';
import type { VarietyId } from '../../domain/potato/variety';
import type { DeskActionOptions } from './deskAction';

interface DevToolbarProps {
  readonly open: boolean;
  readonly session: GameSession;
  /** False once the day is booked: the board shortcuts have no potato to work on. */
  readonly boardActive: boolean;
  readonly activeDay: number;
  readonly activeVariety: VarietyId;
  readonly onClose: () => void;
  readonly onAction: (outcome: SessionActionResult, options?: DeskActionOptions) => void;
}

const VARIETY_OPTIONS: readonly { readonly id: VarietyId; readonly label: string }[] = [
  { id: 'young_yellow', label: 'Young Yellow' },
  { id: 'russet', label: 'Russet' },
  { id: 'red_import', label: 'Red Import' },
  { id: 'sprouted', label: 'Sprouted' },
  { id: 'green_contraband', label: 'Green Contraband' },
];

/**
 * Collapsible developer/playtest control drawer (active only in DEV mode or ?dev=1).
 */
export function DevToolbar({
  open,
  session,
  boardActive,
  activeDay,
  activeVariety,
  onClose,
  onAction,
}: DevToolbarProps) {
  if (!open) {
    return null;
  }

  return (
    <aside class="dev-panel" data-testid="dev-panel" aria-label="Developer tools">
      <div class="dev-panel-header">
        <span class="dev-panel-title">DEV / PLAYTEST TOOLS</span>
        <button
          type="button"
          class="drawer-close-btn"
          data-testid="dev-close"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <div class="dev-section">
        <span class="dev-section-label">Jump Day</span>
        <div class="dev-btn-row">
          {[1, 2, 3].map((day) => (
            <button
              key={day}
              type="button"
              class={`dev-chip-btn${activeDay === day ? ' is-active' : ''}`}
              data-testid={`dev-day-${String(day)}`}
              onClick={() => {
                onAction(session.jumpToDay(day), { resetOverlays: true });
              }}
            >
              Day {day}
            </button>
          ))}
        </div>
      </div>

      <div class="dev-section">
        <span class="dev-section-label">Spawn Variety</span>
        <div class="dev-btn-row">
          {VARIETY_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              class={`dev-chip-btn${activeVariety === item.id ? ' is-active' : ''}`}
              data-testid={`dev-variety-${item.id}`}
              disabled={!boardActive}
              onClick={() => {
                onAction(session.spawnVariety(item.id), { clearCitation: true });
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div class="dev-section">
        <span class="dev-section-label">Board Shortcuts</span>
        <div class="dev-btn-row">
          <button
            type="button"
            class="dev-chip-btn"
            data-testid="dev-strip-skin"
            disabled={!boardActive}
            onClick={() => {
              onAction(session.stripSkin());
            }}
          >
            Strip Skin (Both Sides)
          </button>
          <button
            type="button"
            class="dev-chip-btn"
            data-testid="dev-clean-spots"
            disabled={!boardActive}
            onClick={() => {
              onAction(session.cleanSpots());
            }}
          >
            Clean All Spots
          </button>
          <button
            type="button"
            class="dev-chip-btn"
            data-testid="dev-finish-day"
            disabled={!boardActive}
            onClick={() => {
              onAction(session.finishDay(), { bumpRevision: false, resetOverlays: true });
            }}
          >
            Finish Day
          </button>
        </div>
      </div>
    </aside>
  );
}
