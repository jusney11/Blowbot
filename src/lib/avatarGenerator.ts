export interface GeneratedAvatarResult {
  dataUrl: string;
  styleName: string;
}

interface AvatarTheme {
  name: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  accentPrimary: string;
  accentSecondary: string;
  ringColor: string;
  textColor: string;
  layout: 'executive-portrait' | 'vault-crest' | 'prism-monogram' | 'sovereign-emblem';
}

const AVATAR_THEMES: readonly AvatarTheme[] = [
  {
    name: 'Obsidian Gold',
    bgStart: '#18131F',
    bgMid: '#0F0B17',
    bgEnd: '#07050B',
    accentPrimary: '#F59E0B',
    accentSecondary: '#FDE68A',
    ringColor: 'rgba(251, 191, 36, 0.72)',
    textColor: '#FEF3C7',
    layout: 'vault-crest',
  },
  {
    name: 'Royal Amethyst',
    bgStart: '#3B1478',
    bgMid: '#1F0B46',
    bgEnd: '#0D0522',
    accentPrimary: '#C084FC',
    accentSecondary: '#F0ABFC',
    ringColor: 'rgba(192, 132, 252, 0.75)',
    textColor: '#FFFFFF',
    layout: 'executive-portrait',
  },
  {
    name: 'Emerald Executive',
    bgStart: '#064E3B',
    bgMid: '#042F2E',
    bgEnd: '#021917',
    accentPrimary: '#34D399',
    accentSecondary: '#A7F3D0',
    ringColor: 'rgba(52, 211, 153, 0.72)',
    textColor: '#ECFDF5',
    layout: 'prism-monogram',
  },
  {
    name: 'Midnight Sapphire',
    bgStart: '#1E3A8A',
    bgMid: '#0F2156',
    bgEnd: '#070F2B',
    accentPrimary: '#38BDF8',
    accentSecondary: '#BAE6FD',
    ringColor: 'rgba(56, 189, 248, 0.75)',
    textColor: '#F0F9FF',
    layout: 'executive-portrait',
  },
  {
    name: 'Crimson Sovereign',
    bgStart: '#7F1D1D',
    bgMid: '#450A1E',
    bgEnd: '#1C040E',
    accentPrimary: '#FB7185',
    accentSecondary: '#FDE047',
    ringColor: 'rgba(251, 113, 133, 0.72)',
    textColor: '#FFF1F2',
    layout: 'sovereign-emblem',
  },
  {
    name: 'Titanium Platinum',
    bgStart: '#334155',
    bgMid: '#1E293B',
    bgEnd: '#0B1120',
    accentPrimary: '#E2E8F0',
    accentSecondary: '#7DD3FC',
    ringColor: 'rgba(226, 232, 240, 0.68)',
    textColor: '#F8FAFC',
    layout: 'vault-crest',
  },
  {
    name: 'Amber Prestige',
    bgStart: '#78350F',
    bgMid: '#451A03',
    bgEnd: '#1A0B02',
    accentPrimary: '#FBBF24',
    accentSecondary: '#FDBA74',
    ringColor: 'rgba(251, 191, 36, 0.78)',
    textColor: '#FFFBEB',
    layout: 'prism-monogram',
  },
  {
    name: 'Aurora Indigo',
    bgStart: '#312E81',
    bgMid: '#1E1B4B',
    bgEnd: '#0B0A24',
    accentPrimary: '#818CF8',
    accentSecondary: '#22D3EE',
    ringColor: 'rgba(129, 140, 248, 0.78)',
    textColor: '#EEF2FF',
    layout: 'sovereign-emblem',
  },
] as const;

let lastGeneratedThemeIdx = -1;

function extractInitials(fullName?: string, username?: string): string {
  const cleaned = (fullName || '').trim().replace(/\s+/g, ' ');
  if (cleaned.length >= 2) {
    const parts = cleaned.split(' ').filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
  }
  const u = (username || 'VA').replace(/[^a-zA-Z0-9]/g, '');
  return (u.slice(0, 2) || 'VA').toUpperCase();
}

function drawHexagonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawShieldPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number
) {
  const halfW = w / 2;
  const topY = cy - h * 0.48;
  const bottomY = cy + h * 0.52;
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.quadraticCurveTo(cx + halfW * 0.55, topY + h * 0.08, cx + halfW, topY + h * 0.16);
  ctx.lineTo(cx + halfW * 0.88, cy + h * 0.12);
  ctx.quadraticCurveTo(cx + halfW * 0.72, bottomY - h * 0.12, cx, bottomY);
  ctx.quadraticCurveTo(cx - halfW * 0.72, bottomY - h * 0.12, cx - halfW * 0.88, cy + h * 0.12);
  ctx.lineTo(cx - halfW, topY + h * 0.16);
  ctx.quadraticCurveTo(cx - halfW * 0.55, topY + h * 0.08, cx, topY);
  ctx.closePath();
}

/**
 * Generates a studio-crafted, high-resolution 256x256 professional avatar JPEG data URL
 * strictly sized well under the 58,000-character Firestore profile avatar limit.
 */
export function generateProfessionalProfileAvatar(params: {
  fullName?: string;
  username?: string;
}): GeneratedAvatarResult {
  // Always pick a distinct theme from the previous click so every tap gives a fresh visual
  let nextIdx = Math.floor(Math.random() * AVATAR_THEMES.length);
  if (nextIdx === lastGeneratedThemeIdx) {
    nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (AVATAR_THEMES.length - 1))) % AVATAR_THEMES.length;
  }
  lastGeneratedThemeIdx = nextIdx;
  const theme = AVATAR_THEMES[nextIdx];
  const initials = extractInitials(params.fullName, params.username);

  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Canvas is not supported in this browser.');
  }

  // 1. Deep Studio Radial Gradient Backdrop
  const bgGrad = ctx.createRadialGradient(cx * 0.7, cy * 0.55, 16, cx, cy, size * 0.82);
  bgGrad.addColorStop(0, theme.bgStart);
  bgGrad.addColorStop(0.55, theme.bgMid);
  bgGrad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Subtle Atmospheric Accent Glow
  const glowAngle = Math.random() * Math.PI * 2;
  const glowX = cx + Math.cos(glowAngle) * 48;
  const glowY = cy + Math.sin(glowAngle) * 48;
  const glow = ctx.createRadialGradient(glowX, glowY, 4, glowX, glowY, 130);
  glow.addColorStop(0, `${theme.accentPrimary}38`);
  glow.addColorStop(0.6, `${theme.accentSecondary}12`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // 3. Precision Architectural Concentric Rings & Diagonal Light Sweep
  ctx.save();
  ctx.strokeStyle = `${theme.accentPrimary}24`;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([4, 7]);
  ctx.strokeStyle = `${theme.accentSecondary}28`;
  ctx.beginPath();
  ctx.arc(cx, cy, 95, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Diagonal luxury sheen
  const sheen = ctx.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.42, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  // 4. Layout-Specific Central Emblem
  const metallicGrad = ctx.createLinearGradient(56, 48, 200, 212);
  metallicGrad.addColorStop(0, theme.accentSecondary);
  metallicGrad.addColorStop(0.5, theme.accentPrimary);
  metallicGrad.addColorStop(1, theme.accentSecondary);

  if (theme.layout === 'executive-portrait') {
    // Sleek sculpted executive portrait silhouette + mini corner badge
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fill();

    // Head
    const headGrad = ctx.createLinearGradient(cx - 28, 62, cx + 28, 130);
    headGrad.addColorStop(0, theme.accentSecondary);
    headGrad.addColorStop(1, theme.accentPrimary);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(cx, 94, 30, 0, Math.PI * 2);
    ctx.fill();

    // Tailored shoulders arc
    ctx.fillStyle = metallicGrad;
    ctx.beginPath();
    ctx.moveTo(64, 206);
    ctx.quadraticCurveTo(72, 144, cx, 144);
    ctx.quadraticCurveTo(184, 144, 192, 206);
    ctx.closePath();
    ctx.fill();

    // Subtle lapel collar V-cut
    ctx.fillStyle = theme.bgMid;
    ctx.beginPath();
    ctx.moveTo(cx - 18, 145);
    ctx.lineTo(cx, 174);
    ctx.lineTo(cx + 18, 145);
    ctx.closePath();
    ctx.fill();

    // Crisp micro-monogram pill at lower chest
    ctx.fillStyle = theme.textColor;
    ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, 191);
    ctx.restore();
  } else if (theme.layout === 'vault-crest') {
    // Geometric hexagonal vault crest with bold monogram
    ctx.save();
    drawHexagonPath(ctx, cx, cy, 78);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = metallicGrad;
    ctx.stroke();

    drawHexagonPath(ctx, cx, cy, 66);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = `${theme.accentSecondary}55`;
    ctx.stroke();

    // Crown micro-accent above initials
    ctx.fillStyle = theme.accentSecondary;
    ctx.beginPath();
    ctx.moveTo(cx - 16, 86);
    ctx.lineTo(cx - 11, 74);
    ctx.lineTo(cx - 3, 81);
    ctx.lineTo(cx, 70);
    ctx.lineTo(cx + 3, 81);
    ctx.lineTo(cx + 11, 74);
    ctx.lineTo(cx + 16, 86);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.textColor;
    ctx.font = '800 62px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 12);
    ctx.restore();
  } else if (theme.layout === 'sovereign-emblem') {
    // Sovereign shield emblem with geometric monogram
    ctx.save();
    drawShieldPath(ctx, cx, cy + 2, 138, 152);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = metallicGrad;
    ctx.stroke();

    drawShieldPath(ctx, cx, cy + 2, 120, 134);
    ctx.lineWidth = 1;
    ctx.strokeStyle = `${theme.accentSecondary}45`;
    ctx.stroke();

    ctx.fillStyle = theme.textColor;
    ctx.font = '800 60px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 2);

    // Subtle bottom verified star dot
    ctx.fillStyle = theme.accentPrimary;
    ctx.beginPath();
    ctx.arc(cx, cy + 46, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Prism medallion with clean executive monogram
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.strokeStyle = metallicGrad;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-58, -58, 116, 116, 22);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = theme.textColor;
    ctx.font = '800 64px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 3);
  }

  // 5. Outer Metallic Frame Border
  ctx.strokeStyle = theme.ringColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, size / 2 - 4, 0, Math.PI * 2);
  ctx.stroke();

  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return {
    dataUrl,
    styleName: theme.name,
  };
}
