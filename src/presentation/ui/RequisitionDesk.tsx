import { useEffect, useRef } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';
import { BLUEPRINTS, type BlueprintId } from '../../domain/economy/blueprints';
import { canRequisition, type CareerState } from '../../domain/economy/career';
import { BlueprintArt } from './BlueprintArt';

interface RequisitionDeskProps {
  readonly text: LocalizedText;
  readonly nextDay: number;
  readonly offer: readonly BlueprintId[];
  readonly career: CareerState;
  readonly requisitioned: BlueprintId | null;
  readonly onRequisition: (blueprint: BlueprintId) => void;
  readonly onNextDay: () => void;
}

/**
 * Tonight's blueprints laid out as cyanotype cards: requisition one you can afford, or save the
 * money, then start the next day.
 */
export function RequisitionDesk({
  text,
  nextDay,
  offer,
  career,
  requisitioned,
  onRequisition,
  onNextDay,
}: RequisitionDeskProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);

  // The button that brought the player here is gone, so land focus on the desk itself; once a
  // card is issued its button goes too, so hand focus on to starting the next day.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (requisitioned !== null) {
      nextRef.current?.focus({ preventScroll: true });
    }
  }, [requisitioned]);

  return (
    <div class="requisition-desk" data-testid="requisition-desk">
      <header class="requisition-header">
        <h2 class="requisition-heading" ref={headingRef} tabIndex={-1}>
          {text.evening.deskHeading}
        </h2>
        <p class="requisition-lead">{text.evening.deskLead}</p>
        <p
          class={`requisition-balance${career.balance < 0 ? ' is-negative' : ''}`}
          aria-live="polite"
        >
          {text.evening.balanceLabel}: <strong>{text.formatCredits(career.balance)}</strong>
        </p>
      </header>

      <ul class="blueprint-list">
        {offer.map((id) => {
          const words = text.blueprints[id];
          const issued = requisitioned === id;
          const affordable = canRequisition(career, offer, id);
          return (
            <li
              key={id}
              class={`blueprint-card${issued ? ' is-issued' : ''}${
                requisitioned !== null && !issued ? ' is-passed' : ''
              }`}
              data-testid={`blueprint-${id}`}
            >
              <BlueprintArt id={id} />
              <div class="blueprint-body">
                <h3 class="blueprint-name">{words.name}</h3>
                <p class="blueprint-effect">{words.effect}</p>
                <p class="blueprint-flavor">{words.flavor}</p>
                <div class="blueprint-footer">
                  <span class="blueprint-price">
                    {text.formatCredits(BLUEPRINTS[id].price)}
                    {BLUEPRINTS[id].dailyUpkeep > 0 ? (
                      <small class="blueprint-upkeep">
                        {text.evening.upkeep(BLUEPRINTS[id].dailyUpkeep)}
                      </small>
                    ) : null}
                  </span>
                  {issued ? (
                    <span class="blueprint-issued">{text.evening.issuedMark}</span>
                  ) : requisitioned !== null ? (
                    <span class="blueprint-note">{text.evening.onePerEvening}</span>
                  ) : (
                    <button
                      type="button"
                      class="blueprint-requisition"
                      disabled={!affordable}
                      onClick={() => {
                        onRequisition(id);
                      }}
                    >
                      {affordable ? text.evening.requisition : text.evening.notEnough}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        ref={nextRef}
        class="action-btn action-pot summary-primary-btn requisition-next"
        data-testid="next-day-btn"
        onClick={onNextDay}
      >
        {requisitioned === null ? text.evening.skip(nextDay) : text.startNextDay(nextDay)}
      </button>
    </div>
  );
}
