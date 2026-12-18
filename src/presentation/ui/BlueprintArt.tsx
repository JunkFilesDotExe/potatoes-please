import type { BlueprintId } from '../../domain/economy/blueprints';

/** White-line drawings for each blueprint, as on a cyanotype print. */
function drawBlueprint(id: BlueprintId) {
  switch (id) {
    case 'bourgeois_peeler':
      return (
        <>
          <path d="M32 58 L32 34" />
          <path d="M32 34 L18 10 M32 34 L46 10" />
          <path d="M18 10 L46 10" stroke-dasharray="2 2" />
          <path d="M21 14 Q32 19 43 14" />
          <rect x="28" y="40" width="8" height="18" rx="3" />
        </>
      );
    case 'honed_knife':
      return (
        <>
          <path d="M8 44 L40 30 Q50 26 56 18 Q50 34 40 38 L12 48 Z" />
          <rect x="4" y="44" width="16" height="7" rx="2" transform="rotate(-22 12 47)" />
          <path d="M48 12 L50 6 M53 15 L58 11 M44 14 L42 8" />
        </>
      );
    case 'inspection_lamp':
      return (
        <>
          <path d="M14 56 L34 56" />
          <path d="M24 56 L24 40 L40 24" />
          <circle cx="24" cy="40" r="2" />
          <path d="M34 18 L48 32 L54 22 L44 12 Z" />
          <path d="M44 34 L38 50 M50 30 L52 48 M48 32 L46 52" stroke-dasharray="3 3" />
        </>
      );
    case 'shock_worker_badge':
      return (
        <>
          <path d="M24 6 L32 20 L40 6" />
          <circle cx="32" cy="38" r="16" />
          <path d="M32 26 L35 34 L44 34 L37 39 L40 48 L32 43 L24 48 L27 39 L20 34 L29 34 Z" />
        </>
      );
  }
}

interface BlueprintArtProps {
  readonly id: BlueprintId;
}

export function BlueprintArt({ id }: BlueprintArtProps) {
  return (
    <svg class="blueprint-art" viewBox="0 0 64 64" aria-hidden="true">
      <g
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        {drawBlueprint(id)}
      </g>
    </svg>
  );
}
