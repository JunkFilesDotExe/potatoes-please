import type { ComponentChildren } from 'preact';
import type { LocalizedText } from '../../application/i18n/messages';
import type { InspectorKind, InspectorMood } from '../../domain/rules/directives';
import { InspectorPortrait } from '../portraits/InspectorPortrait';

interface CounterStripProps {
  readonly text: LocalizedText;
  readonly inspector: InspectorKind;
  readonly mood: InspectorMood;
  /** Corner controls (the settings gear) that sit on the counter's far edge. */
  readonly children?: ComponentChildren;
}

/**
 * The person across the counter: their face and what they just said, nothing else.
 */
export function CounterStrip({ text, inspector, mood, children }: CounterStripProps) {
  return (
    <section class="counter-strip" aria-label={text.inspectorNames[inspector]}>
      <InspectorPortrait inspector={inspector} mood={mood} size={64} />
      <p class="speech-bubble" data-testid="inspector-quip">
        {text.inspectorQuips[inspector][mood]}
      </p>
      {children}
    </section>
  );
}
