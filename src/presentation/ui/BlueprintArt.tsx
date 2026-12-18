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
    case 'soaking_tub':
      return (
        <>
          <ellipse cx="32" cy="24" rx="24" ry="6" />
          <path d="M8 24 L13 52 Q32 58 51 52 L56 24" />
          <path d="M14 32 Q20 29 26 32 T38 32 T50 32" stroke-dasharray="3 2" />
          <ellipse cx="24" cy="40" rx="6" ry="4" />
          <ellipse cx="39" cy="43" rx="5" ry="3.5" />
          <path d="M4 22 L8 24 M60 22 L56 24" />
        </>
      );
    case 'peeler_drum':
      return (
        <>
          <circle cx="32" cy="34" r="18" />
          <circle cx="32" cy="34" r="3" />
          <path
            d="M32 16 L32 52 M14 34 L50 34 M21 23 L43 45 M43 23 L21 45"
            stroke-dasharray="2 3"
          />
          <path d="M24 6 L40 6 L36 16 L28 16 Z" />
          <path d="M22 49 L14 60 M42 49 L50 60 M10 60 L54 60" />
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
      {drawBlueprint(id)}
    </svg>
  );
}
