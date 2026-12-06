import Svg, { Circle } from 'react-native-svg';

import { colors } from '@/theme/tokens';

type Props = {
  distanceM: number | null; // null = no reading yet
  radiusM: number;
};

const W = 180;
const H = 140;
const CX = W / 2;
const CY = H / 2;
const R_OUTER = 56; // the lab radius
const R_INNER = 22;
const R_MAX = H / 2 - 8; // furthest drawable user position

// DESIGN §4 TargetRing (SVG 180×140): dashed outer ring = radius (primary on primaryTint 45%),
// inner solid ring, centre dot = lab, pink dot with ink border = user. Outside the radius the
// user dot sits beyond the outer ring and the ring stroke turns ink.
export function TargetRing({ distanceM, radiusM }: Props) {
  const inside = distanceM !== null && distanceM <= radiusM;
  const ring = distanceM === null || inside ? colors.primary : colors.ink;
  let userY: number | null = null;
  if (distanceM !== null) {
    const ratio = distanceM / radiusM;
    const r = inside ? ratio * (R_OUTER - 8) : Math.min(R_OUTER + 10 + (ratio - 1) * 20, R_MAX);
    userY = CY - r;
  }
  return (
    <Svg width={W} height={H} accessibilityLabel={inside ? 'Di dalam radius' : 'Di luar radius'}>
      <Circle
        cx={CX}
        cy={CY}
        r={R_OUTER}
        fill={colors.primaryTint}
        fillOpacity={0.45}
        stroke={ring}
        strokeWidth={1.5}
        strokeDasharray="6 5"
      />
      <Circle cx={CX} cy={CY} r={R_INNER} fill="none" stroke={ring} strokeWidth={1.5} />
      <Circle cx={CX} cy={CY} r={4} fill={colors.ink} />
      {userY !== null ? (
        <Circle cx={CX} cy={userY} r={7} fill={colors.accent} stroke={colors.ink} strokeWidth={2} />
      ) : null}
    </Svg>
  );
}
