import { motion } from 'framer-motion';

const SPECIES: Record<string, { leaf: string; bloom: string; kind: 'flower' | 'tree' | 'pine' | 'cactus' }> = {
  sprout: { leaf: '#22c55e', bloom: '#86efac', kind: 'flower' },
  tree: { leaf: '#16a34a', bloom: '#4ade80', kind: 'tree' },
  pine: { leaf: '#15803d', bloom: '#166534', kind: 'pine' },
  flower: { leaf: '#22c55e', bloom: '#f472b6', kind: 'flower' },
  cactus: { leaf: '#65a30d', bloom: '#fb7185', kind: 'cactus' },
  blossom: { leaf: '#4ade80', bloom: '#f9a8d4', kind: 'tree' },
  sunflower: { leaf: '#22c55e', bloom: '#facc15', kind: 'flower' },
  bonsai: { leaf: '#10b981', bloom: '#34d399', kind: 'tree' },
};

/** A plant that grows with `growth` (0..1). Withered plants turn brown. */
export function Plant({ kind = 'sprout', growth = 1, withered = false, size = 120 }: { kind?: string; growth?: number; withered?: boolean; size?: number }) {
  const sp = SPECIES[kind] ?? SPECIES.sprout;
  const g = Math.max(0.05, Math.min(1, growth));
  const leaf = withered ? '#92400e' : sp.leaf;
  const bloom = withered ? '#78350f' : sp.bloom;
  const stemH = 10 + g * 42;
  const top = 78 - stemH;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <ellipse cx="50" cy="94" rx="26" ry="3" fill="black" opacity="0.2" />
      <path d="M32 78 L68 78 L63 94 L37 94 Z" fill={withered ? '#57534e' : '#b45309'} />
      <rect x="30" y="75" width="40" height="6" rx="2" fill={withered ? '#44403c' : '#92400e'} />
      {sp.kind === 'cactus' ? (
        <g>
          <motion.rect x="43" width="14" rx="7" fill={leaf} initial={false} animate={{ y: top, height: stemH + 2 }} />
          {g > 0.4 && <motion.rect x="31" y={top + stemH * 0.35} width="10" height={stemH * 0.35} rx="5" fill={leaf} initial={{ scale: 0 }} animate={{ scale: 1 }} />}
          {g > 0.6 && <motion.rect x="59" y={top + stemH * 0.2} width="10" height={stemH * 0.3} rx="5" fill={leaf} initial={{ scale: 0 }} animate={{ scale: 1 }} />}
          {g >= 1 && <circle cx="50" cy={top} r="4" fill={bloom} />}
        </g>
      ) : sp.kind === 'pine' ? (
        <g>
          <rect x="48" y={top + 10} width="4" height={stemH - 8} fill="#78350f" />
          {[0, 1, 2].filter((i) => g > i * 0.3).map((i) => (
            <motion.polygon key={i} points={`50,${top + i * 12 - 6} ${34 - i * 3},${top + i * 12 + 16} ${66 + i * 3},${top + i * 12 + 16}`} fill={leaf} initial={{ scale: 0 }} animate={{ scale: 1 }} style={{ transformOrigin: '50px 60px' }} />
          ))}
        </g>
      ) : sp.kind === 'tree' ? (
        <g>
          <motion.rect x="47" width="6" rx="2" fill="#78350f" initial={false} animate={{ y: top + 8, height: stemH - 6 }} />
          <motion.circle cx="50" fill={leaf} initial={false} animate={{ cy: top + 4, r: 6 + g * 16 }} />
          {g > 0.5 && <motion.circle cx="38" cy={top + 12} fill={leaf} initial={{ r: 0 }} animate={{ r: 4 + g * 8 }} />}
          {g > 0.5 && <motion.circle cx="62" cy={top + 12} fill={leaf} initial={{ r: 0 }} animate={{ r: 4 + g * 8 }} />}
          {g >= 1 && [0, 1, 2, 3].map((i) => <circle key={i} cx={40 + i * 7} cy={top + (i % 2 ? 0 : 8)} r="2.2" fill={bloom} />)}
        </g>
      ) : (
        <g>
          <motion.path initial={false} animate={{ d: `M50 78 Q${48 + g * 4} ${78 - stemH / 2} 50 ${top}` }} stroke={leaf} strokeWidth="3" fill="none" strokeLinecap="round" />
          {g > 0.25 && <motion.ellipse cx="42" cy={78 - stemH * 0.35} rx="8" ry="4" fill={leaf} transform={`rotate(-30 42 ${78 - stemH * 0.35})`} initial={{ scale: 0 }} animate={{ scale: 1 }} />}
          {g > 0.5 && <motion.ellipse cx="58" cy={78 - stemH * 0.6} rx="8" ry="4" fill={leaf} transform={`rotate(30 58 ${78 - stemH * 0.6})`} initial={{ scale: 0 }} animate={{ scale: 1 }} />}
          {g > 0.85 &&
            [0, 72, 144, 216, 288].map((a) => (
              <motion.ellipse key={a} cx="50" cy={top - 6} rx="4" ry="7" fill={bloom} transform={`rotate(${a} 50 ${top})`} initial={{ scale: 0 }} animate={{ scale: g >= 1 ? 1 : 0.6 }} />
            ))}
          {g > 0.85 && <circle cx="50" cy={top} r="3.5" fill={withered ? '#451a03' : '#fde047'} />}
        </g>
      )}
    </svg>
  );
}
