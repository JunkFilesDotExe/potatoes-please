import type { InspectorKind, InspectorMood } from '../../domain/rules/directives';

interface InspectorPortraitProps {
  readonly inspector: InspectorKind;
  readonly mood: InspectorMood;
  readonly size?: number;
}

interface ExpressionGeometry {
  readonly leftBrow: string;
  readonly rightBrow: string;
  readonly mouthPath: string;
  readonly eyelidDrop: number;
  readonly blushOpacity: number;
  readonly showSteam: boolean;
}

const EXPRESSIONS: Readonly<Record<InspectorMood, ExpressionGeometry>> = {
  approving: {
    leftBrow: 'M 25 32 Q 30 29 35 31',
    rightBrow: 'M 45 31 Q 50 29 55 32',
    mouthPath: 'M 33 56 Q 40 61 47 56',
    eyelidDrop: 0,
    blushOpacity: 0,
    showSteam: false,
  },
  unimpressed: {
    leftBrow: 'M 25 33 L 35 33',
    rightBrow: 'M 45 33 L 55 33',
    mouthPath: 'M 34 57 L 46 57',
    eyelidDrop: 2.4,
    blushOpacity: 0,
    showSteam: false,
  },
  suspicious: {
    leftBrow: 'M 25 30 Q 30 27 35 31',
    rightBrow: 'M 45 34 L 55 31',
    mouthPath: 'M 33 58 Q 40 55 47 57',
    eyelidDrop: 1.6,
    blushOpacity: 0.12,
    showSteam: false,
  },
  furious: {
    leftBrow: 'M 25 30 L 36 35',
    rightBrow: 'M 55 30 L 44 35',
    mouthPath: 'M 33 59 Q 40 53 47 59 Q 40 62 33 59 Z',
    eyelidDrop: 0,
    blushOpacity: 0.42,
    showSteam: true,
  },
};

/**
 * Renders a 100% code-synthesized SVG portrait for Babushka or the Ministry Inspector.
 */
export function InspectorPortrait({ inspector, mood, size = 54 }: InspectorPortraitProps) {
  const expr = EXPRESSIONS[mood];
  const isBabushka = inspector === 'babushka';
  const skinColor = isBabushka ? '#f0cba8' : '#e2bea0';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      class="inspector-portrait"
      data-testid="inspector-portrait"
      data-inspector={inspector}
      data-mood={mood}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="76"
        height="76"
        rx="10"
        fill={isBabushka ? '#3a2c22' : '#2a302d'}
        stroke={mood === 'furious' ? '#c94336' : '#6c5643'}
        stroke-width="2.5"
      />

      {expr.showSteam ? (
        <g stroke="#f4e6d2" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.85">
          <path d="M 18 16 Q 14 11 18 6" />
          <path d="M 62 16 Q 66 11 62 6" />
        </g>
      ) : null}

      {isBabushka ? (
        <g>
          <path d="M 14 76 Q 20 56 40 56 Q 60 56 66 76 Z" fill="#5e4134" />
          <path d="M 16 42 Q 16 14 40 14 Q 64 14 64 42 L 60 66 L 20 66 Z" fill="#9c3b2e" />
          <circle cx="24" cy="28" r="2" fill="#ead6b5" opacity="0.7" />
          <circle cx="56" cy="28" r="2" fill="#ead6b5" opacity="0.7" />
          <circle cx="40" cy="19" r="2.2" fill="#ead6b5" opacity="0.7" />
          <ellipse cx="40" cy="43" rx="17" ry="19" fill={skinColor} />
          <path d="M 24 31 Q 32 23 40 27 Q 48 23 56 31" fill="#d8d4cf" />
          <path d="M 32 62 L 40 69 L 48 62 Z" fill="#7d2c22" />
        </g>
      ) : (
        <g>
          <path d="M 12 76 Q 18 58 40 58 Q 62 58 68 76 Z" fill="#464d47" />
          <polygon points="37,60 43,60 42,76 38,76" fill="#232824" />
          <rect x="35" y="53" width="10" height="9" fill={skinColor} />
          <rect x="24" y="25" width="32" height="36" rx="12" fill={skinColor} />
          <path d="M 18 25 L 62 25 L 57 12 Q 40 9 23 12 Z" fill="#4c544b" />
          <rect x="20" y="24" width="40" height="4" rx="1.5" fill="#252a26" />
          <circle cx="40" cy="17" r="3.2" fill="#d3a656" />
        </g>
      )}

      {expr.blushOpacity > 0 ? (
        <g fill="#c9392b" opacity={expr.blushOpacity}>
          <ellipse cx="29" cy="48" rx="4.5" ry="2.8" />
          <ellipse cx="51" cy="48" rx="4.5" ry="2.8" />
        </g>
      ) : null}

      <g>
        <circle cx="31" cy="39" r="3" fill="#ffffff" />
        <circle cx="49" cy="39" r="3" fill="#ffffff" />
        <circle cx="31" cy="39" r="1.6" fill="#241c17" />
        <circle cx="49" cy="39" r="1.6" fill="#241c17" />
        {expr.eyelidDrop > 0 ? (
          <g fill={skinColor}>
            <rect x="27" y="35.5" width="8" height={expr.eyelidDrop} />
            <rect x="45" y="35.5" width="8" height={expr.eyelidDrop} />
          </g>
        ) : null}
      </g>

      {isBabushka ? (
        <g stroke="#7a6855" stroke-width="1.3" fill="none">
          <circle cx="31" cy="39" r="5.5" />
          <circle cx="49" cy="39" r="5.5" />
          <line x1="36.5" y1="39" x2="43.5" y2="39" />
        </g>
      ) : null}

      <path
        d={expr.leftBrow}
        stroke={isBabushka ? '#7e7670' : '#2c241d'}
        stroke-width="2.2"
        stroke-linecap="round"
        fill="none"
      />
      <path
        d={expr.rightBrow}
        stroke={isBabushka ? '#7e7670' : '#2c241d'}
        stroke-width="2.2"
        stroke-linecap="round"
        fill="none"
      />

      <path d="M 40 41 L 38 49 L 42 49" stroke="#b98e6c" stroke-width="1.5" fill="none" />

      <path
        d={expr.mouthPath}
        stroke="#4f2d21"
        stroke-width="2"
        stroke-linecap="round"
        fill={mood === 'furious' ? '#5e231c' : 'none'}
      />
    </svg>
  );
}
