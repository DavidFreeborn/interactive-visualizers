const HEIGHT = 21;
const NEEDLES = ['#4e755c', '#315745', '#638069'];
const BULBS = [
  { glass: '#f4c77c', light: '#fff2c9', halo: 'rgba(235,168,81,.30)' },
  { glass: '#df7a76', light: '#ffc9a8', halo: 'rgba(219,78,78,.25)' },
  { glass: '#a9d3b1', light: '#e3f6cb', halo: 'rgba(129,192,142,.23)' },
  { glass: '#b4d1df', light: '#ecf8ff', halo: 'rgba(134,183,211,.23)' },
];

function drawGarland(ctx, width) {
  const swags = Math.max(1, Math.round(width / 237));
  const span = width / swags;
  const boughY = x => {
    const t = (x % span) / span;
    return 1 + 14 * t * (1 - t);
  };
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#365442';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  for (let i = 0; i < swags; i++) {
    ctx.quadraticCurveTo((i + .5) * span, 8, (i + 1) * span, 1);
  }
  ctx.stroke();

  // Sprigs follow each swag and alternate across the stem.
  ctx.lineWidth = .86;
  for (let i = 0, x = 1; x < width; x += 5.6, i++) {
    const y = boughY(x);
    const lean = i % 2 === 0 ? -1 : 1;
    ctx.strokeStyle = NEEDLES[i % NEEDLES.length];
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 3.3);
    ctx.quadraticCurveTo(x - 1, y - .8, x + 2.8, y + 1.1);
    ctx.moveTo(x - 1, y);
    ctx.quadraticCurveTo(x + lean * 2, y + 2, x + lean * (4.8 + i % 3), y + 5.8);
    ctx.moveTo(x + 1.5, y + 1.4);
    ctx.lineTo(x + 5.3, y + 4);
    ctx.stroke();
  }

  const lights = Math.max(2, Math.round(width / 37));
  const colours = [0, 1, 0, 2, 0, 3, 1, 0, 2];
  for (let i = 0; i < lights; i++) {
    const x = (i + .5) * width / lights;
    const cable = boughY(x);
    const y = cable + 7 + (i % 3) * .9;
    const bulb = BULBS[colours[i % colours.length]];
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 7.8);
    glow.addColorStop(0, bulb.halo);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 8, y - 8, 16, 16);

    ctx.strokeStyle = '#71806a';
    ctx.lineWidth = .9;
    ctx.beginPath();
    ctx.moveTo(x, cable);
    ctx.lineTo(x, y - 3);
    ctx.stroke();
    ctx.fillStyle = '#a49577';
    ctx.fillRect(x - 1, y - 3.7, 2, 1.8);
    ctx.fillStyle = bulb.glass;
    ctx.beginPath();
    ctx.ellipse(x, y, 2.25, 3.15, (i % 3 - 1) * .22, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = bulb.light;
    ctx.beginPath();
    ctx.ellipse(x - .55, y - .55, .73, 1.55, .22, 0, 2 * Math.PI);
    ctx.fill();
  }
}

export function observeGarland(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / HEIGHT, 0, 0);
    drawGarland(ctx, width);
  }).observe(canvas);
}
