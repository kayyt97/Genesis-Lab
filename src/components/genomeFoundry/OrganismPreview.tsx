import type { OrganismRecord, SelectedTrait, ViewingAngle } from '../../genomeFoundry/types';

interface OrganismPreviewProps {
  organism: OrganismRecord;
  traits: SelectedTrait[];
  angle: ViewingAngle;
  speculative: boolean;
  title: string;
}

function expressionOf(traits: SelectedTrait[], id: string, fallback: number): number {
  return traits.find((trait) => trait.traitId === id)?.expression ?? fallback;
}

function palette(organismId: string, traits: SelectedTrait[], speculative: boolean) {
  const reduced = speculative ? expressionOf(traits, 'trait-reduced-melanin', 0) : 0;
  const increased = speculative ? expressionOf(traits, 'trait-increased-melanin', 0) : 0;
  const xanth = speculative ? expressionOf(traits, 'trait-xanthophore', 0) : 0;
  const base: Record<string, { body: string; accent: string; belly: string; eye: string }> = {
    'GF-XTROP': { body: '#6b7a45', accent: '#3f4d2c', belly: '#d7d0b0', eye: '#1c1a14' },
    'GF-AMEX': { body: '#3d3834', accent: '#2a2420', belly: '#c4b39a', eye: '#1a120c' },
    'GF-DRE': { body: '#8ea0a8', accent: '#2c4c6e', belly: '#e6d7a2', eye: '#1b2430' },
    'GF-GGAL': { body: '#c4a574', accent: '#8a5a32', belly: '#efe2c6', eye: '#2a1c12' },
    'GF-ACAR': { body: '#3f8f4a', accent: '#1f5c32', belly: '#d5e0b8', eye: '#1a2414' },
    'GF-MMUS': { body: '#8b7355', accent: '#5c4a38', belly: '#d9cbb8', eye: '#1a1410' },
    'GF-HSAP': { body: '#c4a484', accent: '#6e5344', belly: '#e6d3c4', eye: '#2a211c' },
  };
  const colours = { ...(base[organismId] ?? base['GF-MMUS']) };
  if (reduced > 0) {
    colours.body = mix(colours.body, '#e6dcc8', reduced);
    colours.accent = mix(colours.accent, '#cfc3ae', reduced);
  }
  if (increased > 0) {
    colours.body = mix(colours.body, '#2b241c', increased * 0.7);
    colours.accent = mix(colours.accent, '#16120e', increased * 0.7);
  }
  if (xanth > 0) colours.belly = mix(colours.belly, '#d7a441', xanth);
  if (speculative && expressionOf(traits, 'trait-red-eye', 0) > 0.2) colours.eye = '#8a3030';
  return colours;
}

function mix(a: string, b: string, t: number): string {
  const pa = hex(a);
  const pb = hex(b);
  const n = (i: number) => Math.round(pa[i] + (pb[i] - pa[i]) * Math.min(1, Math.max(0, t)));
  return `rgb(${n(0)}, ${n(1)}, ${n(2)})`;
}

function hex(value: string): [number, number, number] {
  const raw = value.replace('#', '');
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}

function BodyShape({ organismId, colours, angle }: { organismId: string; colours: ReturnType<typeof palette>; angle: ViewingAngle }) {
  const dorsal = angle === 'dorsal';
  const ventral = angle === 'ventral';
  if (organismId === 'GF-DRE') {
    return (
      <g>
        <ellipse cx="150" cy="92" rx={dorsal ? 92 : 100} ry={dorsal ? 28 : 26} fill={ventral ? colours.belly : colours.body} />
        <polygon points="248,92 292,70 292,114" fill={colours.accent} />
        <ellipse cx="78" cy="92" rx="22" ry="16" fill={colours.body} />
        {!ventral && <circle cx="70" cy="86" r="4.5" fill={colours.eye} />}
        <path d="M120 118 Q150 138 190 118" fill={colours.accent} opacity="0.7" />
      </g>
    );
  }
  if (organismId === 'GF-XTROP') {
    return (
      <g>
        <ellipse cx="150" cy="100" rx="70" ry={dorsal ? 48 : 40} fill={ventral ? colours.belly : colours.body} />
        <ellipse cx="96" cy="92" rx="28" ry="22" fill={colours.body} />
        <ellipse cx="210" cy="128" rx="34" ry="16" fill={colours.accent} />
        <ellipse cx="118" cy="132" rx="22" ry="12" fill={colours.accent} />
        {!ventral && <circle cx="86" cy="86" r="5" fill={colours.eye} />}
      </g>
    );
  }
  if (organismId === 'GF-AMEX') {
    return (
      <g>
        <ellipse cx="158" cy="100" rx="88" ry="24" fill={ventral ? colours.belly : colours.body} />
        <ellipse cx="78" cy="98" rx="26" ry="18" fill={colours.body} />
        <path d="M70 78 Q58 58 74 70" stroke={colours.accent} strokeWidth="4" fill="none" />
        <path d="M70 118 Q56 138 76 124" stroke={colours.accent} strokeWidth="4" fill="none" />
        <path d="M230 100 Q280 92 292 100 Q280 110 230 104" fill={colours.accent} />
        {!ventral && <circle cx="70" cy="92" r="4" fill={colours.eye} />}
      </g>
    );
  }
  if (organismId === 'GF-GGAL') {
    return (
      <g>
        <ellipse cx="150" cy="108" rx="62" ry="40" fill={ventral ? colours.belly : colours.body} />
        <circle cx="96" cy="78" r="22" fill={colours.body} />
        <polygon points="74,78 52,84 74,90" fill="#c9842a" />
        <path d="M150 78 Q188 40 210 86" fill={colours.accent} />
        <path d="M198 120 Q250 128 210 150" fill={colours.accent} />
        {!ventral && <circle cx="90" cy="74" r="3.5" fill={colours.eye} />}
      </g>
    );
  }
  if (organismId === 'GF-ACAR') {
    return (
      <g>
        <ellipse cx="150" cy="100" rx="78" ry="22" fill={ventral ? colours.belly : colours.body} />
        <ellipse cx="78" cy="96" rx="24" ry="16" fill={colours.body} />
        <path d="M220 100 Q290 88 300 104 Q286 118 220 108" fill={colours.accent} />
        <path d="M96 118 Q110 150 128 120" fill="#c45a62" opacity="0.85" />
        {!ventral && <circle cx="70" cy="90" r="4" fill={colours.eye} />}
      </g>
    );
  }
  if (organismId === 'GF-HSAP') {
    return (
      <g>
        <ellipse cx="150" cy="46" rx="16" ry="18" fill={colours.body} />
        <path d="M132 64 C128 78 126 96 130 118 L138 150 L146 150 L150 122 L154 150 L162 150 L170 118 C174 96 172 78 168 64 Z" fill={ventral ? colours.belly : colours.body} />
        <path d="M132 74 C112 86 108 108 114 124" stroke={colours.body} strokeWidth="9" fill="none" strokeLinecap="round" />
        <path d="M168 74 C188 86 192 108 186 124" stroke={colours.body} strokeWidth="9" fill="none" strokeLinecap="round" />
        {!ventral && <ellipse cx="144" cy="44" rx="2" ry="1.4" fill={colours.eye} />}
        {!ventral && <ellipse cx="156" cy="44" rx="2" ry="1.4" fill={colours.eye} />}
      </g>
    );
  }
  return (
    <g>
      <ellipse cx="150" cy="108" rx="70" ry="32" fill={ventral ? colours.belly : colours.body} />
      <circle cx="88" cy="96" r="22" fill={colours.body} />
      <ellipse cx="78" cy="78" rx="8" ry="14" fill={colours.accent} />
      <ellipse cx="100" cy="76" rx="8" ry="14" fill={colours.accent} />
      <path d="M214 112 Q270 128 250 150" stroke={colours.accent} strokeWidth="6" fill="none" />
      {!ventral && <circle cx="80" cy="94" r="3.5" fill={colours.eye} />}
    </g>
  );
}

export function OrganismPreview({ organism, traits, angle, speculative, title }: OrganismPreviewProps) {
  const colours = palette(organism.id, traits, speculative);
  const stripes = speculative && expressionOf(traits, 'trait-horizontal-stripes', 0) > 0.15;
  const mottle = speculative && expressionOf(traits, 'trait-mottled', 0) > 0.15;
  const elongated = speculative ? expressionOf(traits, 'trait-elongated-body', 0) : 0;
  const compact = speculative ? expressionOf(traits, 'trait-compact-body', 0) : 0;
  const scaleX = 1 + elongated * 0.18 - compact * 0.08;

  return (
    <figure className="gf-preview">
      <figcaption>
        <strong>{title}</strong>
        <span>{organism.scientificName}</span>
      </figcaption>
      <svg viewBox="0 0 320 190" role="img" aria-label={`${title}: ${organism.commonName}, ${angle} view`}>
        <rect width="320" height="190" fill="#0d141c" />
        <g transform={`translate(${160 - 160 * scaleX} 8) scale(${scaleX} 1)`}>
          <BodyShape organismId={organism.id} colours={colours} angle={angle} />
          {stripes && (
            <g opacity={0.55} stroke={colours.accent} strokeWidth="3">
              <path d="M90 84 H230" />
              <path d="M96 96 H236" />
              <path d="M92 108 H228" />
            </g>
          )}
          {mottle && (
            <g fill={colours.accent} opacity="0.35">
              <circle cx="130" cy="92" r="7" />
              <circle cx="168" cy="104" r="9" />
              <circle cx="190" cy="88" r="6" />
            </g>
          )}
        </g>
      </svg>
      <p className="gf-preview-note">
        {speculative
          ? 'Speculative visual hypothesis — not an experimentally validated prediction derived from DNA.'
          : 'Reference organism illustration based on documented species appearance. Not a photograph or specimen scan.'}
      </p>
    </figure>
  );
}

export function Model3DSlot({ organism }: { organism: OrganismRecord }) {
  return (
    <div className="gf-3d-slot" role="region" aria-label="3D model architecture">
      <p>
        Rotatable 3D models are not loaded for {organism.scientificName}. The viewport architecture accepts a future mesh
        identified by organism and assembly, while the current workstation uses labelled 2D angles.
      </p>
    </div>
  );
}
