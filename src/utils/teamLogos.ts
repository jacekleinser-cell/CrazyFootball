import { Team } from '../types';

/**
 * Draws the classic pro NFL championship shield logo (used at midfield during the Crazy Bowl / Super Bowl).
 */
export function drawNflShieldOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  flipView = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (flipView) ctx.scale(-1, 1);

  const s = radius / 32;
  ctx.scale(s, s);

  // Drop shadow on turf
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, -29);
  ctx.lineTo(24, -20);
  ctx.quadraticCurveTo(25, 11, 0, 31);
  ctx.quadraticCurveTo(-25, 11, -24, -20);
  ctx.closePath();
  ctx.fill();

  // Outer silver/white metallic rim
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(24, -21);
  ctx.quadraticCurveTo(25, 10, 0, 29);
  ctx.quadraticCurveTo(-25, 10, -24, -21);
  ctx.closePath();
  ctx.fill();

  // Top royal navy field
  ctx.fillStyle = '#013369';
  ctx.beginPath();
  ctx.moveTo(0, -26.5);
  ctx.lineTo(20.5, -18.5);
  ctx.lineTo(20.5, -1.5);
  ctx.lineTo(-20.5, -1.5);
  ctx.lineTo(-20.5, -18.5);
  ctx.closePath();
  ctx.fill();

  // 8 white conference stars (4 left, 4 right)
  const drawStar = (sx: number, sy: number, r: number) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const a2 = a1 + Math.PI / 5;
      const x1 = sx + Math.cos(a1) * r;
      const y1 = sy + Math.sin(a1) * r;
      const x2 = sx + Math.cos(a2) * (r * 0.45);
      const y2 = sy + Math.sin(a2) * (r * 0.45);
      if (i === 0) ctx.moveTo(x1, y1);
      else ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.closePath();
    ctx.fill();
  };
  [
    [-14, -15], [-9.5, -12], [-14, -8], [-9.5, -5.5],
    [14, -15], [9.5, -12], [14, -8], [9.5, -5.5]
  ].forEach(([sx, sy]) => drawStar(sx, sy, 2.2));

  // Center upright white championship football
  ctx.save();
  ctx.translate(0, -12.5);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#013369';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -3.5);
  ctx.lineTo(0, 3.5);
  ctx.moveTo(-1.8, -1.5);
  ctx.lineTo(1.8, -1.5);
  ctx.moveTo(-1.8, 0.5);
  ctx.lineTo(1.8, 0.5);
  ctx.moveTo(-1.8, 2.5);
  ctx.lineTo(1.8, 2.5);
  ctx.stroke();
  ctx.restore();

  // Lower crimson chevron section
  ctx.fillStyle = '#D50A0A';
  ctx.beginPath();
  ctx.moveTo(-20.5, 0.5);
  ctx.lineTo(20.5, 0.5);
  ctx.quadraticCurveTo(19, 14.5, 0, 25.5);
  ctx.quadraticCurveTo(-19, 14.5, -20.5, 0.5);
  ctx.closePath();
  ctx.fill();

  // Crisp divider line & NFL lettering
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-20.5, 0);
  ctx.lineTo(20.5, 0);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 13px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NFL', 0, 12.2);

  ctx.restore();
}

/**
 * Draws the custom recognizable 32-franchise emblem inside the midfield stadium turf circle.
 */
export function drawTeamEmblemOnCanvas(
  ctx: CanvasRenderingContext2D,
  team: Pick<Team, 'id' | 'abbreviation' | 'colors'>,
  cx: number,
  cy: number,
  radius: number,
  flipView = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (flipView) ctx.scale(-1, 1);

  const id = (team.id || '').toLowerCase();
  const c1 = team.colors.primary;
  const c2 = team.colors.secondary || team.colors.accent;
  const acc = team.colors.accent || '#FFFFFF';

  // Turf shadow + crisp circular painted base
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.arc(1.5, 2, radius + 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = c1;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius - 3.5, 0, Math.PI * 2);
  ctx.strokeStyle = acc;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  const s = radius / 28;
  ctx.scale(s, s);

  const drawStar = (x: number, y: number, outer: number, inner: number, fill: string, stroke?: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const a2 = a1 + Math.PI / 5;
      const p1x = x + Math.cos(a1) * outer;
      const p1y = y + Math.sin(a1) * outer;
      const p2x = x + Math.cos(a2) * inner;
      const p2y = y + Math.sin(a2) * inner;
      if (i === 0) ctx.moveTo(p1x, p1y);
      else ctx.lineTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
    }
    ctx.closePath();
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  };

  if (id === 'buf') {
    // Detailed charging Buffalo silhouette w/ horn, eye, chest contour & scarlet streak
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#001F54';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-17, 5);
    ctx.quadraticCurveTo(-15, -7, -6, -11);
    ctx.quadraticCurveTo(4, -14, 13, -9);
    ctx.quadraticCurveTo(18, -5, 17, 1);
    ctx.lineTo(14, 7);
    ctx.lineTo(9, 7);
    ctx.lineTo(10, 13);
    ctx.lineTo(5, 13);
    ctx.lineTo(4, 7);
    ctx.lineTo(-5, 8);
    ctx.lineTo(-6, 13);
    ctx.lineTo(-11, 13);
    ctx.lineTo(-10, 7);
    ctx.lineTo(-16, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.quadraticCurveTo(13, -13, 16, -10);
    ctx.quadraticCurveTo(13, -6, 10, -5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#001F54';
    ctx.beginPath();
    ctx.arc(10.5, -4, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#C60C30';
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(16.5, 4);
    ctx.lineTo(15, 6.8);
    ctx.lineTo(-17, 1.5);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'mia') {
    // Sunburst orange halo w/ rays + leaping aqua dolphin w/ dorsal fin
    ctx.strokeStyle = '#FC4C02';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 16.5, Math.sin(ang) * 16.5);
      ctx.lineTo(Math.cos(ang) * 19.5, Math.sin(ang) * 19.5);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#005778';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-13, 7);
    ctx.quadraticCurveTo(-7, -11, 7, -10);
    ctx.quadraticCurveTo(14, -9, 16, -4);
    ctx.quadraticCurveTo(10, -1, 5, 3);
    ctx.quadraticCurveTo(-2, 9, -11, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#008E97';
    ctx.beginPath();
    ctx.moveTo(-2, -9);
    ctx.lineTo(1, -15);
    ctx.lineTo(4, -9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.quadraticCurveTo(1, -1, 11, -5);
    ctx.quadraticCurveTo(4, 2, -6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#005778';
    ctx.beginPath();
    ctx.arc(10.5, -5.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'ne') {
    // Flying Elvis tricorne profile w/ silver helmeted patriot & tricolor comet ribbons
    ctx.fillStyle = '#002244';
    ctx.strokeStyle = '#B0B7BC';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-18, -3);
    ctx.quadraticCurveTo(-5, -8, 7, -7);
    ctx.lineTo(3, -2);
    ctx.lineTo(-17, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C60C30';
    ctx.beginPath();
    ctx.moveTo(-17, 2);
    ctx.lineTo(9, 1);
    ctx.lineTo(7, 5);
    ctx.lineTo(-16, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-15, 6.5, 20, 3);
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3, -6);
    ctx.quadraticCurveTo(6, -13, 18, -7);
    ctx.lineTo(14, -1);
    ctx.lineTo(16, 2);
    ctx.lineTo(10, 5);
    ctx.lineTo(8, 10);
    ctx.lineTo(1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawStar(6.5, -8, 3.4, 1.5, '#FFFFFF');
  } else if (id === 'nyj') {
    // Crisp white & emerald oval w/ supersonic jet + bold JETS
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0B3B2B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#125740';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 10.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#125740';
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(13, -8);
    ctx.lineTo(7, 0);
    ctx.lineTo(12, 2.5);
    ctx.lineTo(-5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 8px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JETS', 0, 9.5);
  } else if (id === 'bal') {
    // Fierce Raven profile w/ purple plumage, gold outline, crimson eye & B
    ctx.fillStyle = '#090D16';
    ctx.strokeStyle = '#9E7C0C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-17, -6);
    ctx.quadraticCurveTo(-5, -14, 8, -10);
    ctx.lineTo(19, -2);
    ctx.lineTo(7, 3);
    ctx.lineTo(11, 9);
    ctx.lineTo(-3, 10);
    ctx.lineTo(-15, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#241773';
    ctx.beginPath();
    ctx.moveTo(7, -8);
    ctx.lineTo(18, -2);
    ctx.lineTo(7, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(5, -5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 10.5px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('B', -5, 2);
  } else if (id === 'cin') {
    // Bold Bengal B w/ black tiger stripes
    ctx.fillStyle = '#FB4F14';
    ctx.font = '900 29px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 4;
    ctx.strokeText('B', 0, 2);
    ctx.fillText('B', 0, 2);
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.lineTo(-2, -6);
    ctx.lineTo(-9, -3.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(3, 3);
    ctx.lineTo(10, 5.5);
    ctx.lineTo(3, 8);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'cle') {
    // 3D Browns Helmet w/ white/brown center stripe & steel facemask
    const grad = ctx.createRadialGradient(-3, -4, 2, 0, 0, 16);
    grad.addColorStop(0, '#FF6B2B');
    grad.addColorStop(1, '#D93200');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(1, -1, 13.5, Math.PI * 0.8, Math.PI * 2.2);
    ctx.lineTo(12, 10);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-2, -14.5, 4.6, 22);
    ctx.fillStyle = '#311D00';
    ctx.fillRect(-0.5, -14.5, 1.6, 22);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-11, 4);
    ctx.lineTo(-16, 7);
    ctx.lineTo(-13, 13);
    ctx.lineTo(-4, 13);
    ctx.moveTo(-14.5, 9.5);
    ctx.lineTo(-6, 9.5);
    ctx.stroke();
  } else if (id === 'pit') {
    // Steelers steel ring + beveled hypocycloids
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(0, 0, 18.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    const drawDiamond = (dx: number, dy: number, color: string) => {
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 6.5);
      ctx.quadraticCurveTo(dx + 1.6, dy - 1.6, dx + 6.5, dy);
      ctx.quadraticCurveTo(dx + 1.6, dy + 1.6, dx, dy + 6.5);
      ctx.quadraticCurveTo(dx - 1.6, dy + 1.6, dx - 6.5, dy);
      ctx.quadraticCurveTo(dx - 1.6, dy - 1.6, dx, dy - 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    drawDiamond(0, -8.5, '#FFB612');
    drawDiamond(7.5, 0.5, '#C60C30');
    drawDiamond(0, 8.5, '#00539B');
  } else if (id === 'hou') {
    // Split bullhead w/ curved horns, navy bridge & star eye
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#03202F';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-17, -12);
    ctx.quadraticCurveTo(-11, -3, -9, 11);
    ctx.lineTo(0, 15.5);
    ctx.lineTo(9, 11);
    ctx.quadraticCurveTo(11, -3, 17, -12);
    ctx.lineTo(6, -7);
    ctx.lineTo(0, -10.5);
    ctx.lineTo(-6, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A71930';
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(6, -7);
    ctx.lineTo(17, -12);
    ctx.quadraticCurveTo(11, -3, 9, 11);
    ctx.lineTo(0, 15.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#03202F';
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.lineTo(0, 13);
    ctx.lineTo(7, 5);
    ctx.lineTo(0, 8.5);
    ctx.closePath();
    ctx.fill();
    drawStar(-5.5, 0, 3.8, 1.7, '#03202F');
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(5.5, 0, 1.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'ind') {
    // Brushed horseshoe w/ dark trim & 7 rivets
    ctx.strokeStyle = '#001B3A';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 1, 13, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.arc(0, 1, 13, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();
    ctx.fillStyle = '#002C5F';
    [[-11, 6], [-12.5, -2], [-7, -10], [0, -12], [7, -10], [12.5, -2], [11, 6]].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.25, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (id === 'jax') {
    // Jaguar head w/ spots & teal tongue
    ctx.fillStyle = '#D7A22A';
    ctx.strokeStyle = '#101820';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(-8, -14);
    ctx.lineTo(9, -12);
    ctx.lineTo(17, -4);
    ctx.lineTo(13, 9);
    ctx.lineTo(0, 15);
    ctx.lineTo(-14, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#101820';
    ctx.beginPath();
    ctx.moveTo(-11, 3);
    ctx.lineTo(0, 6);
    ctx.lineTo(11, 3);
    ctx.lineTo(8, 11);
    ctx.lineTo(0, 14);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#006778';
    ctx.fillRect(-4.5, 6, 9, 4.5);
    ctx.fillStyle = '#101820';
    ctx.beginPath();
    ctx.arc(-6, -3.5, 2.1, 0, Math.PI * 2);
    ctx.arc(6.5, -3.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'ten') {
    // Blazing fireball + navy/blue 3-star T shield
    ctx.fillStyle = '#C8102E';
    ctx.beginPath();
    ctx.moveTo(-19, -9);
    ctx.lineTo(-2, -13);
    ctx.lineTo(-8, -4);
    ctx.lineTo(-18, -1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-18, 2);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 8);
    ctx.lineTo(-17, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0C2340';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(3.5, 0, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4B92DB';
    ctx.beginPath();
    ctx.arc(3.5, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    drawStar(3.5, -8.2, 2.2, 1, '#FFFFFF');
    drawStar(-4, 2.5, 1.8, 0.8, '#FFFFFF');
    drawStar(11, 2.5, 1.8, 0.8, '#FFFFFF');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-3.5, -5.2, 14, 3.6);
    ctx.fillRect(1.7, -4.5, 3.6, 12.5);
  } else if (id === 'den') {
    // Sweeping Bronco head w/ blazing sunset orange mane
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#002244';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-16, 9);
    ctx.quadraticCurveTo(-9, -11, 7, -11);
    ctx.lineTo(18, -3);
    ctx.lineTo(13, 4);
    ctx.lineTo(3, 3);
    ctx.lineTo(-2, 12.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FB4F14';
    ctx.beginPath();
    ctx.moveTo(-14, 5);
    ctx.quadraticCurveTo(-8, -14, 11, -11);
    ctx.lineTo(14, -7);
    ctx.quadraticCurveTo(-1, -8, -8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FB4F14';
    ctx.beginPath();
    ctx.arc(7, -4, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'kc') {
    // Chiseled Arrowhead + gold inner line + KC
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-17.5, -12);
    ctx.quadraticCurveTo(5, -14, 18.5, 0);
    ctx.quadraticCurveTo(5, 14, -17.5, 12);
    ctx.quadraticCurveTo(-10.5, 0, -17.5, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FFB81C';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-13.5, -8.5);
    ctx.quadraticCurveTo(3, -10.5, 14, 0);
    ctx.quadraticCurveTo(3, 10.5, -13.5, 8.5);
    ctx.quadraticCurveTo(-8, 0, -13.5, -8.5);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#E31837';
    ctx.font = '900 13px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KC', -1, 1);
  } else if (id === 'lv') {
    // Raiders shield w/ crossed steel cutlasses & helmeted raider visor
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-15, -13);
    ctx.lineTo(15, 13);
    ctx.moveTo(15, -13);
    ctx.lineTo(-15, 13);
    ctx.stroke();
    ctx.fillStyle = '#090D16';
    ctx.strokeStyle = '#A5ACAF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(13.5, -10.5);
    ctx.quadraticCurveTo(13.5, 6, 0, 16.5);
    ctx.quadraticCurveTo(-13.5, 6, -13.5, -10.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A5ACAF';
    ctx.fillRect(-10, -9, 20, 5.5);
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.arc(0, 4.5, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.fillRect(-4, 2.5, 8, 2.5);
    ctx.font = '900 6.2px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RAIDERS', 0, -6);
  } else if (id === 'lac') {
    // Dual-tone curved lightning arc w/ bright white glow
    ctx.fillStyle = '#FFC20E';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-17.5, 8.5);
    ctx.quadraticCurveTo(-8, -14.5, 17, -9.5);
    ctx.quadraticCurveTo(5, -2, 16, 6.5);
    ctx.quadraticCurveTo(-2, -3, -17.5, 8.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.quadraticCurveTo(-4, -10, 12, -7);
    ctx.quadraticCurveTo(3, -1.5, 10, 3.5);
    ctx.quadraticCurveTo(-1, -2.5, -12, 5);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'dal') {
    // 3D silver-trimmed Lone Star w/ navy outline
    drawStar(0, 1, 18, 7.5, '#FFFFFF', '#041E42');
    drawStar(0, 1, 15, 6.2, '#FFFFFF', '#869397');
  } else if (id === 'nyg') {
    // Interlocking lowercase ny w/ crimson outline & bar
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#A71930';
    ctx.lineWidth = 2.6;
    ctx.font = '900 22px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('ny', 0, 0);
    ctx.fillText('ny', 0, 0);
    ctx.strokeStyle = '#A71930';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-12, 11);
    ctx.lineTo(12, 11);
    ctx.stroke();
  } else if (id === 'phi') {
    // Detailed midnight green eagle head w/ feather accents & gold beak
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#004C54';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-17.5, -7.5);
    ctx.lineTo(-5, -13.5);
    ctx.lineTo(10, -8.5);
    ctx.lineTo(17.5, -2.5);
    ctx.lineTo(11, 2);
    ctx.lineTo(14.5, 7);
    ctx.lineTo(-9, 13);
    ctx.lineTo(-5, 4);
    ctx.lineTo(-16, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A5ACAF';
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(4, -7);
    ctx.lineTo(10, -4);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(17.5, -2.5);
    ctx.lineTo(10.5, 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(6.5, -5.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'was') {
    // Bevelled Gold stencil W crest
    ctx.fillStyle = '#FFB612';
    ctx.strokeStyle = '#2D070F';
    ctx.lineWidth = 2.6;
    ctx.font = '900 26px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('W', 0, 1.5);
    ctx.fillText('W', 0, 1.5);
  } else if (id === 'chi') {
    // Double-outlined Wishbone C
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(1, 0, 13, 0.55, Math.PI * 2 - 0.55);
    ctx.stroke();
    ctx.strokeStyle = '#C83803';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.arc(1, 0, 13, 0.55, Math.PI * 2 - 0.55);
    ctx.stroke();
  } else if (id === 'det') {
    // Leaping Silver Lion w/ Honolulu blue trim & mane highlight
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#0076B6';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-15, 11);
    ctx.lineTo(-10, -3);
    ctx.lineTo(-1, -13);
    ctx.lineTo(13, -10);
    ctx.lineTo(16, -3);
    ctx.lineTo(9, 1);
    ctx.lineTo(13, 11);
    ctx.lineTo(6, 12);
    ctx.lineTo(3, 5);
    ctx.lineTo(-4, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-3, -10);
    ctx.lineTo(7, -9);
    ctx.lineTo(10, -4);
    ctx.lineTo(2, -2);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'gb') {
    // Gold-rimmed Hunter Green Oval G
    ctx.fillStyle = '#FFB612';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#203731';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15.8, 10.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 19px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('G', 0, 1);
  } else if (id === 'min') {
    // Gold-trimmed Norseman Horn
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FFC62F';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-15, 11);
    ctx.quadraticCurveTo(-15, -12, 10, -14.5);
    ctx.quadraticCurveTo(4, -4, 12, 10);
    ctx.quadraticCurveTo(0, 3.5, -15, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'atl') {
    // Crimson/Silver swooping Falcon F
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-15, -12);
    ctx.lineTo(17, -6);
    ctx.lineTo(5, 1);
    ctx.lineTo(14, 9);
    ctx.lineTo(-1, 5);
    ctx.lineTo(-8, 15);
    ctx.lineTo(-12, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A71930';
    ctx.beginPath();
    ctx.moveTo(-11, -9);
    ctx.lineTo(12, -5);
    ctx.lineTo(2, -1);
    ctx.lineTo(-9, -4);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'car') {
    // Fierce blue-trimmed Panther head w/ bared teeth & glowing eyes
    ctx.fillStyle = '#090D16';
    ctx.strokeStyle = '#0085CA';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.lineTo(-5, -14);
    ctx.lineTo(10, -11);
    ctx.lineTo(17, 0);
    ctx.lineTo(10, 11);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(-5, -6);
    ctx.lineTo(3, -4);
    ctx.lineTo(0, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(7, -6);
    ctx.lineTo(13, -4);
    ctx.lineTo(10, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(-3, 4, 11, 4);
  } else if (id === 'no') {
    // Detailed Old-Gold trimmed Fleur-de-lis
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#101820';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.quadraticCurveTo(6.5, -6, 3, 2);
    ctx.quadraticCurveTo(13.5, -7, 16, 3);
    ctx.quadraticCurveTo(9, 8.5, 3, 6);
    ctx.lineTo(4, 15);
    ctx.lineTo(-4, 15);
    ctx.lineTo(-3, 6);
    ctx.quadraticCurveTo(-9, 8.5, -16, 3);
    ctx.quadraticCurveTo(-13.5, -7, -3, 2);
    ctx.quadraticCurveTo(-6.5, -6, 0, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#101820';
    ctx.fillRect(-6, 3.5, 12, 2.5);
  } else if (id === 'tb') {
    // Buccaneer crimson battle flag w/ crossed swords, skull & football
    ctx.fillStyle = '#D50A0A';
    ctx.strokeStyle = '#34302B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14, -13);
    ctx.lineTo(16, -15);
    ctx.lineTo(12, 7);
    ctx.lineTo(-11, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-12, 13);
    ctx.lineTo(13, -12);
    ctx.moveTo(13, 13);
    ctx.lineTo(-12, -12);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -3, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.fillRect(-3.2, -5, 2, 2);
    ctx.fillRect(1.2, -5, 2, 2);
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.ellipse(0, 6.5, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'ari') {
    // Swept Cardinal head w/ crest feathers, dark eye & gold beak
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-16, -7);
    ctx.lineTo(-4, -14);
    ctx.lineTo(2, -11);
    ctx.lineTo(7, -14);
    ctx.lineTo(13, -4);
    ctx.lineTo(-7, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#97233F';
    ctx.beginPath();
    ctx.moveTo(-11, -6);
    ctx.lineTo(4, -7.5);
    ctx.lineTo(2, -3);
    ctx.lineTo(-9, -1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFB612';
    ctx.beginPath();
    ctx.moveTo(8, -4.5);
    ctx.lineTo(18.5, 0);
    ctx.lineTo(8, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(5, -4.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'la') {
    // Ultra-Realistic Los Angeles Rams Dimensional Ram Head & Sweeping Golden Horn
    const bgGrad = ctx.createRadialGradient(-2, -3, 2, 0, 0, 19);
    bgGrad.addColorStop(0, '#0044B8');
    bgGrad.addColorStop(0.7, '#003594');
    bgGrad.addColorStop(1, '#001A4D');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();

    // Outer Sol Gold & White Trim Rings
    ctx.strokeStyle = '#FFA300';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, 16.5, 0, Math.PI * 2);
    ctx.stroke();

    // Chiseled Royal Blue Ram Snout & Faceplate
    ctx.fillStyle = '#00266B';
    ctx.beginPath();
    ctx.moveTo(-5, -4);
    ctx.lineTo(-9, 1);
    ctx.lineTo(-12, 3);
    ctx.lineTo(-11, 6);
    ctx.lineTo(-7, 7.5);
    ctx.lineTo(-4, 5.5);
    ctx.lineTo(-1, 6.5);
    ctx.lineTo(2, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Fierce Angled Golden Eye & Brow
    ctx.fillStyle = '#FFD100';
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(-3, -1.8);
    ctx.lineTo(-2.5, -0.4);
    ctx.lineTo(-5.5, 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#001844';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Sweeping Massive Dimensional Ram Horn
    const hornGrad = ctx.createLinearGradient(-3, -12, 12, 10);
    hornGrad.addColorStop(0, '#FFF480');
    hornGrad.addColorStop(0.35, '#FFD100');
    hornGrad.addColorStop(0.75, '#FFA300');
    hornGrad.addColorStop(1, '#E67E00');

    ctx.fillStyle = hornGrad;
    ctx.strokeStyle = '#001844';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    // Horn path sweeping from crown over back, under ear, curling inward
    ctx.moveTo(-3, -9.5);
    ctx.bezierCurveTo(3, -13, 11, -10, 13.5, -3);
    ctx.bezierCurveTo(15.5, 4, 11.5, 11, 4.5, 10.5);
    ctx.bezierCurveTo(-0.5, 10, -2, 6.5, 0, 3.5);
    ctx.bezierCurveTo(1.5, 1.5, 4.5, 2, 5, 4.5);
    ctx.bezierCurveTo(5.5, 6.5, 3.5, 7.5, 2, 7.5);
    ctx.bezierCurveTo(6.5, 8, 10.5, 5, 9.5, -0.5);
    ctx.bezierCurveTo(8.5, -5.5, 2, -6.5, -3, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Horn Ridge Highlight Lines
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(3.5, -0.5, 10, Math.PI * 1.05, Math.PI * 1.85);
    ctx.stroke();

    // Horn Segment Grooves
    ctx.strokeStyle = '#001844';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(3, -9.5); ctx.lineTo(1.5, -6.5);
    ctx.moveTo(8.5, -7.5); ctx.lineTo(6, -4.5);
    ctx.moveTo(12.5, -3); ctx.lineTo(9, -1.5);
    ctx.moveTo(12, 3); ctx.lineTo(8.5, 2.5);
    ctx.stroke();

    // Bold Athletic 'LA' Wordmark Monogram
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#001844';
    ctx.lineWidth = 2.2;
    ctx.font = '900 8px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('LA', 0, 12);
    ctx.fillText('LA', 0, 12);
  } else if (id === 'sf') {
    // Gold-rimmed crimson 49ers oval w/ SF
    ctx.fillStyle = '#B3995D';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#AA0000';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 14.5px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SF', 0, 1);
  } else if (id === 'sea') {
    // Layered Seahawk osprey profile w/ silver crest, green collar & bright eye
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#002244';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-17.5, -7);
    ctx.lineTo(8, -10);
    ctx.lineTo(18, -1.5);
    ctx.lineTo(10, 4.5);
    ctx.lineTo(-15, 8.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A5ACAF';
    ctx.fillRect(-14, -4, 21, 3.5);
    ctx.fillStyle = '#69BE28';
    ctx.fillRect(-15, 1.5, 23, 4);
    ctx.fillStyle = '#69BE28';
    ctx.beginPath();
    ctx.arc(5, -3.2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Fallback crisp monogram crest
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.colors.text || '#FFFFFF';
    ctx.font = '900 13px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.abbreviation, 0, 1);
  }

  ctx.restore();
}
