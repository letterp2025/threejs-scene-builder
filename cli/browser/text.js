const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const words = new Intl.Segmenter(undefined, { granularity: 'word' });

function wrap(text, limit, measure) {
  if (!limit || measure(text) <= limit) return [text];
  const lines = [];
  let line = '';
  for (const { segment } of words.segment(text)) {
    if (line && measure(line + segment) > limit) {
      lines.push(line.trimEnd());
      line = '';
      if (!segment.trim()) continue;
    }
    if (measure(segment) <= limit) line += segment;
    else for (const { segment: glyph } of graphemes.segment(segment)) {
      if (line && measure(line + glyph) > limit) {
        lines.push(line);
        line = '';
      }
      line += glyph;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// All positions refer to the completed title. The center anchor keeps the legacy middle baseline.
export function layout(ctx, p, family, { width, height }, unit) {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = p.style + ' ' + p.weight + ' ' + p.size + 'px ' + family;
  ctx.letterSpacing = p.tracking + 'px';
  const measure = text => ctx.measureText(text).width;
  const lines = p.text.split('\n').flatMap(text => wrap(text, p.wrapWidth, measure))
    .map(text => ({ text, metrics: ctx.measureText(text) }));
  const leading = p.size * p.lineHeight;
  const span = Math.max(...lines.map(line => line.metrics.width));
  const heightPx = (lines.length - 1) * leading + p.size;
  const left = width / 2 + p.x - (p.anchor.includes('left') ? 0 : p.anchor.includes('right') ? span : span / 2);
  const top = height / 2 - p.y - (p.anchor.includes('top') ? 0 : p.anchor.includes('bottom') ? heightPx : heightPx / 2);
  const bounds = { left, top, right: left + span, bottom: top + heightPx };
  const runs = [];
  for (const [i, line] of lines.entries()) {
    const m = line.metrics;
    const x = left + (p.align === 'left' ? 0 : p.align === 'right' ? span - m.width : (span - m.width) / 2);
    line.x = x + m.width / 2;
    line.y = top + p.size / 2 + i * leading;
    bounds.left = Math.min(bounds.left, line.x - m.actualBoundingBoxLeft);
    bounds.right = Math.max(bounds.right, line.x + m.actualBoundingBoxRight);
    bounds.top = Math.min(bounds.top, line.y - m.actualBoundingBoxAscent);
    bounds.bottom = Math.max(bounds.bottom, line.y + m.actualBoundingBoxDescent);
    if (!line.text.trim()) continue;
    if (unit === 'word' || unit === 'grapheme') {
      const segments = unit === 'word' ? words : graphemes;
      for (const { index, segment } of segments.segment(line.text)) {
        if (!segment.trim()) continue;
        const metrics = ctx.measureText(segment);
        const end = measure(line.text.slice(0, index + segment.length));
        runs.push({ text: segment, metrics, x: x + end - metrics.width / 2, y: line.y });
      }
    } else runs.push(line);
  }
  const pad = p.outline + (p.boxOpacity ? p.padding : 0);
  const box = { x: bounds.left - pad, y: bounds.top - pad,
    w: bounds.right - bounds.left + 2 * pad, h: bounds.bottom - bounds.top + 2 * pad };
  const blur = p.shadowOpacity ? 2 * p.shadowBlur + p.outline : 0;
  const dx = p.shadowOpacity ? p.shadowX : 0, dy = p.shadowOpacity ? p.shadowY : 0;
  const overflow = Math.min(box.x, bounds.left + dx - blur) < 0 ||
    Math.min(box.y, bounds.top + dy - blur) < 0 ||
    Math.max(box.x + box.w, bounds.right + dx + blur) > width ||
    Math.max(box.y + box.h, bounds.bottom + dy + blur) > height;
  return { lines, runs, bounds, box, overflow };
}

function clipWipe(ctx, direction, progress, { x, y, w, h }) {
  ctx.beginPath();
  if (direction === 'left') ctx.rect(x + w * (1 - progress), y, w * progress, h);
  else if (direction === 'up') ctx.rect(x, y + h * (1 - progress), w, h * progress);
  else if (direction === 'down') ctx.rect(x, y, w, h * progress);
  else ctx.rect(x, y, w * progress, h);
  ctx.clip();
}

export async function prepareText(ctx, op, settings) {
  const { props: p, asset, revealStyle: motion } = op;
  let family = p.font;
  let face;
  if (asset) {
    family = 'Title' + crypto.randomUUID().replaceAll('-', '');
    try {
      face = new FontFace(family, 'url("' + asset + '")');
      await face.load();
      document.fonts.add(face);
    } catch {
      throw new Error('Cannot load font ' + p.fontFile + '. Check the font format and file contents.');
    }
  }
  const { lines, runs, bounds, box, overflow } = layout(ctx, p, family, settings, motion?.unit);
  const { width, height } = settings;
  const gradient = ctx.createLinearGradient(0, bounds.top, 0, bounds.bottom);
  gradient.addColorStop(0, p.color);
  gradient.addColorStop(1, p.endColor);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2 * p.outline;
  ctx.strokeStyle = p.outlineColor;

  function paint(run, amount, block) {
    if (amount <= 0) return;
    const { text, metrics: m, x, y } = run;
    ctx.save();
    if (amount < 1 && motion?.effect === 'wipe') {
      const pad = p.outline + (p.shadowOpacity ? 2 * p.shadowBlur + Math.max(Math.abs(p.shadowX), Math.abs(p.shadowY)) : 0);
      clipWipe(ctx, motion.direction, amount, block ? {
        x: bounds.left - pad, y: bounds.top - pad, w: bounds.right - bounds.left + pad * 2,
        h: bounds.bottom - bounds.top + pad * 2
      } : {
        x: x - m.actualBoundingBoxLeft - pad, y: y - m.actualBoundingBoxAscent - pad,
        w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight + pad * 2,
        h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2
      });
    } else {
      ctx.globalAlpha = amount;
      if (motion?.effect === 'rise') ctx.translate(0, motion.rise * (1 - amount));
    }
    ctx.fillStyle = p.fill === 'gradient' ? gradient : p.color;
    if (p.shadowOpacity) {
      ctx.shadowColor = p.shadowColor + Math.round(255 * p.shadowOpacity).toString(16).padStart(2,'0');
      ctx.shadowOffsetX = p.shadowX;
      ctx.shadowOffsetY = p.shadowY;
      ctx.shadowBlur = p.shadowBlur;
    }
    if (p.outline) {
      ctx.strokeText(text, x, y);
      ctx.shadowColor = 'transparent';
    }
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function draw(progress) {
    ctx.clearRect(0, 0, width, height);
    if (!progress) return;
    if (p.boxOpacity) {
      ctx.save();
      ctx.fillStyle = p.boxColor;
      ctx.globalAlpha = p.boxOpacity * progress;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.restore();
    }
    // Draw whole lines at rest so ligatures and contextual shaping survive a reveal.
    if (!motion || progress === 1) {
      for (const line of lines) paint(line, progress, true);
      return;
    }
    const block = motion.unit === 'block';
    const spread = block || runs.length < 2 ? 0 : motion.stagger;
    for (const [i, run] of runs.entries()) {
      const rank = motion.order === 'reverse' ? runs.length - 1 - i : i;
      const delay = spread * rank / Math.max(1, runs.length - 1);
      const amount = Math.min(1, Math.max(0, (progress - delay) / (1 - spread)));
      paint(run, motion.effect === 'type-on' ? Number(amount >= .5) : amount, block);
    }
  }
  return { draw, overflow, dispose() { if (face) document.fonts.delete(face); } };
}
