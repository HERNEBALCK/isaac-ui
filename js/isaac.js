const prepared = new WeakMap();
let nextRadioGroup = 0;
let nextWidget = 0;

function filesOf(catalog) {
  if (!prepared.has(catalog)) {
    prepared.set(catalog, Object.fromEntries(Object.values(catalog.files).map(
      file => [file.id, file],
    )));
  }
  return prepared.get(catalog);
}

export async function loadIsaacCatalog(url = '/catalog.json') {
  const response = await fetch(url);
  const catalog = await response.json();
  if (!response.ok || catalog.error) throw new Error(catalog.error || response.statusText);
  if (catalog.version !== 1) throw new Error('Unsupported Isaac UI catalog version.');
  const base = new URL(response.url || url, document.baseURI);
  for (const file of Object.values(catalog.files)) {
    file.url = new URL(file.url || '/game/' + file.id + '.png', base).href;
  }
  return catalog;
}

function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

function box(element, width, height, x, y) {
  element.style.width = width + 'px';
  element.style.height = height + 'px';
  if (x != null) element.style.left = x + 'px';
  if (y != null) element.style.top = y + 'px';
  return element;
}

function pixelScale(scale = 2) {
  if (!Number.isInteger(scale) || scale < 1) throw new RangeError('Scale must be a positive integer.');
  return scale;
}

export function isaacSprite(catalog, frame, { scale = 2, label } = {}) {
  scale = pixelScale(scale);
  if (!frame) return el('span', 'iu-missing', label || '素材缺失');
  const file = filesOf(catalog)[frame.file];
  const [x, y, w, h] = frame.rect;
  const [sw, sh] = file.size;
  const sprite = box(el('span', 'iu-sprite'), w * scale, h * scale);
  if (file.url) sprite.style.backgroundImage = 'url(' + JSON.stringify(file.url) + ')';
  sprite.style.backgroundSize = (sw * scale) + 'px ' + (sh * scale) + 'px';
  sprite.style.backgroundPosition = (-x * scale) + 'px ' + (-y * scale) + 'px';
  sprite.setAttribute('aria-hidden', label ? 'false' : 'true');
  if (label) {
    sprite.setAttribute('role', 'img');
    sprite.setAttribute('aria-label', label);
  }
  return sprite;
}

function piece(parent, catalog, frame, scale, x, y) {
  if (!frame) return;
  const sprite = isaacSprite(catalog, frame, { scale });
  sprite.style.left = x * scale + 'px';
  sprite.style.top = y * scale + 'px';
  if (frame.transform) {
    const [width, height, angle, alpha] = frame.transform;
    const [px, py] = frame.pivot || [0, 0];
    sprite.style.transformOrigin = (px * scale) + 'px ' + (py * scale) + 'px';
    if (width !== 100 || height !== 100 || angle) {
      sprite.style.transform = 'rotate(' + angle + 'deg) scale(' + width / 100 + ',' + height / 100 + ')';
    }
    if (alpha !== 255) sprite.style.opacity = alpha / 255;
  }
  parent.append(sprite);
  return sprite;
}

function frameCorners(frame) {
  const [,, width, height] = frame.rect;
  const [left, top] = frame.offset;
  const [sx, sy, angle] = frame.transform || [100, 100, 0];
  const [px, py] = frame.pivot || [0, 0];
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => {
    const dx = (x - px) * sx / 100;
    const dy = (y - py) * sy / 100;
    return [left + px + dx * cos - dy * sin, top + py + dx * sin + dy * cos];
  });
}

function layers(catalog, parts, scale, label) {
  if (!parts?.length) return isaacSprite(catalog, null, { label: label + ' · 素材缺失' });
  const corners = parts.flatMap(frameCorners);
  const x = corners.map(point => point[0]);
  const y = corners.map(point => point[1]);
  const l = Math.floor(Math.min(...x));
  const t = Math.floor(Math.min(...y));
  const r = Math.ceil(Math.max(...x));
  const b = Math.ceil(Math.max(...y));
  const stage = box(el('span', 'iu-layers'), (r - l) * scale, (b - t) * scale);
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', label);
  for (const frame of parts) piece(stage, catalog, frame, scale, frame.offset[0] - l, frame.offset[1] - t);
  return stage;
}

function maskSprite(sprite) {
  sprite.style.maskImage = sprite.style.backgroundImage;
  sprite.style.maskSize = sprite.style.backgroundSize;
  sprite.style.maskPosition = sprite.style.backgroundPosition;
  sprite.style.maskRepeat = 'no-repeat';
  sprite.style.backgroundImage = 'none';
}

function bitmapText(catalog, font, text, scale, className, tint = false) {
  const node = el('span', className);
  if (!font || !text || [...text].some(char => !font.chars[char])) {
    node.textContent = text;
    return node;
  }
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', text);
  let x = tint ? Math.max(0, -font.chars[text[0]].offset[0]) : 0;
  let inkRight = 0;
  for (const char of text) {
    const glyph = font.chars[char];
    if (!tint || char !== ' ') {
      const left = x + glyph.offset[0];
      const sprite = piece(node, catalog, glyph.frame, scale, left, glyph.offset[1]);
      if (tint && sprite) {
        maskSprite(sprite);
        inkRight = Math.max(inkRight, left + glyph.frame.rect[2]);
      }
    }
    x += glyph.advance;
  }
  return box(node, Math.max(x, inkRight) * scale, font.height * scale);
}

export function isaacNumber(catalog, value, scale = 2) {
  return bitmapText(catalog, catalog.numbers, String(value), pixelScale(scale), 'iu-number');
}

function challengeText(catalog, props, scale) {
  const font = catalog.challengeFont;
  const atlas = filesOf(catalog)[font?.chars.A?.frame?.file];
  const line = el('span', 'iu-font-line');
  line.append(bitmapText(catalog, atlas?.url ? font : null, props.text ?? '', scale, 'iu-font-glyphs', true));
  return line;
}

function pick(rows, id) {
  return rows.find(row => String(row.id) === String(id));
}

function notify(element, props, value) {
  props.onChange?.(value);
  element.dispatchEvent(new CustomEvent('isaac-change', { bubbles: true, detail: value }));
}

function iconButton(element, catalog, props, scale) {
  const row = pick(catalog.buttons, props.id);
  if (!row) return isaacSprite(catalog, null);
  const button = el('button', 'iu-icon-button');
  button.type = 'button';
  button.setAttribute('aria-label', row.name);
  button.title = row.name;
  button.append(isaacSprite(catalog, row.frame, { scale }));
  button.addEventListener('click', () => {
    props.onClick?.(row.id);
    notify(element, props, row.id);
  });
  return button;
}

function difficulty(element, catalog, props, scale) {
  const group = el('div', 'iu-difficulty');
  const name = 'iu-difficulty-' + ++nextRadioGroup;
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', '难度');
  for (const row of catalog.difficulty) {
    const label = el('label', 'iu-difficulty-row');
    const input = el('input', 'iu-sr');
    input.type = 'radio';
    input.name = name;
    input.value = row.id;
    input.checked = row.id === (props.value ?? 'normal');
    input.setAttribute('aria-label', row.name);
    input.addEventListener('change', () => notify(element, props, row.id));
    const cursor = el('span', 'iu-difficulty-cursor');
    cursor.append(isaacSprite(catalog, row.cursor, { scale }));
    label.append(input, cursor, isaacSprite(catalog, row.frame, { scale }));
    group.append(label);
  }
  return group;
}

function hearts(catalog, props, scale) {
  const group = el('span', 'iu-hearts');
  group.setAttribute('aria-label', '生命');
  for (const heart of props.hearts ?? []) {
    const { state, overlays = [] } = typeof heart === 'string' ? { state: heart } : heart;
    const base = catalog.hearts[state];
    if (!base) {
      group.append(isaacSprite(catalog, null, { label: state }));
      continue;
    }
    group.append(layers(catalog, [base, ...overlays.map(key => catalog.hearts[key]).filter(Boolean)], scale,
      [state, ...overlays].join(' / ')));
  }
  return group;
}

function stats(catalog, props, scale) {
  const list = el('ul', 'iu-stats');
  for (const stat of catalog.stats) {
    if (!Object.hasOwn(props.values ?? {}, stat.id)) continue;
    const line = el('li', 'iu-stat');
    line.append(isaacSprite(catalog, stat.frame, { scale, label: stat.name }),
      isaacNumber(catalog, props.values[stat.id], scale));
    list.append(line);
  }
  return list;
}

function boss(catalog, props, scale) {
  const ratio = Math.min(1, Math.max(0, Number(props.ratio) || 0));
  const track = catalog.boss.track;
  const [,, w, h] = track.rect;
  const stage = box(el('span', 'iu-boss iu-layers'), w * scale, h * scale);
  stage.setAttribute('role', 'progressbar');
  stage.setAttribute('aria-label', props.label || 'Boss 血量');
  stage.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  piece(stage, catalog, track, scale, 0, 0);
  const visible = el('span', 'iu-boss-clip');
  const mask = piece(visible, catalog, catalog.boss.fill, scale, 20, 11);
  maskSprite(mask);
  mask.style.backgroundColor = props.color || '#bd2328';
  visible.style.width = (20 + Math.round(catalog.boss.fill.rect[2] * ratio)) * scale + 'px';
  if (ratio > 0) stage.append(visible);
  piece(stage, catalog, catalog.boss.skull, scale, 0, 0);
  return stage;
}

function map(catalog, props, scale) {
  const tiles = (props.rooms || []).map(room => ({
    ...room, frame: catalog.map[room.state]?.[(room.shape ?? 1) - 1],
  })).filter(room => room.frame);
  const surface = el('div', 'iu-map-scroll');
  if (!tiles.length) return surface;
  const left = Math.min(...tiles.map(room => room.x));
  const top = Math.min(...tiles.map(room => room.y));
  const positions = tiles.map(room => ({ ...room, x: (room.x - left) * 18, y: (room.y - top) * 16 }));
  const width = Math.max(...positions.map(room => room.x + room.frame.rect[2] + 8));
  const height = Math.max(...positions.map(room => room.y + room.frame.rect[3] + 8));
  const stage = box(el('span', 'iu-layers'), width * scale, height * scale);
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', props.label || '房间地图');
  for (const room of positions) {
    const [,, w, h] = room.frame.rect;
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 18) {
        const shape = room.shape;
        const missing = { 9: [0, 0], 10: [18, 0], 11: [0, 16], 12: [18, 16] }[shape];
        if (missing?.[0] === x && missing[1] === y) continue;
        piece(stage, catalog, catalog.map.outline, scale, room.x + x, room.y + y);
      }
    }
  }
  for (const room of positions) {
    const [dx, dy] = room.frame.offset;
    piece(stage, catalog, room.frame, scale, room.x + dx, room.y + dy);
    const icon = pick(catalog.mapIcons, room.icon)?.frames[room.iconFrame ?? 0];
    if (icon) {
      const [,, w, h] = room.frame.rect;
      piece(stage, catalog, icon, scale,
        room.x + dx + Math.floor((w - icon.rect[2]) / 2),
        room.y + dy + Math.floor((h - icon.rect[3]) / 2));
    }
  }
  surface.append(stage);
  return surface;
}

function banners(catalog, props, scale) {
  const level = props.kind === 'level';
  const banner = el('div', 'iu-banner');
  const title = el('div', 'iu-banner-title', props.title ?? '');
  const subtitle = el('div', 'iu-banner-subtitle', props.subtitle);
  banner.append(isaacSprite(catalog, catalog.banners.streak, { scale }), title);
  if (props.subtitle && level) {
    const strip = el('div', 'iu-banner-paper');
    strip.append(isaacSprite(catalog, catalog.banners.subtitle, { scale }), subtitle);
    banner.append(strip);
  } else if (props.subtitle) {
    title.append(subtitle);
  }
  return banner;
}

function options(element, catalog, props, scale) {
  const list = el('div', 'iu-options');
  list.setAttribute('aria-label', '设置菜单');
  const values = { ...props.values };
  for (const option of catalog.options) {
    if (props.ids && !props.ids.includes(option.id)) continue;
    const [limit, row] = [option.states.length, el('button', 'iu-option')];
    row.type = 'button';
    const cursor = el('span', 'iu-option-cursor');
    cursor.append(isaacSprite(catalog, option.cursor, { scale }));
    const indicator = el('span', 'iu-option-state');
    indicator.setAttribute('aria-hidden', 'true');
    const render = () => {
      const value = values[option.id];
      const frame = option.states[value];
      indicator.replaceChildren(...(frame ? [layers(catalog, [frame], scale, '')] : []));
      row.setAttribute('aria-label', limit > 1 ? option.name + ' ' + value : option.name);
    };
    values[option.id] = Math.min(Math.max(0, Math.trunc(Number(values[option.id]) || 0)), Math.max(0, limit - 1));
    const update = step => {
      if (limit > 1) values[option.id] = (values[option.id] + limit + step) % limit;
      render();
      notify(element, props, { id: option.id, value: values[option.id] });
    };
    row.addEventListener('click', () => update(1));
    row.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || limit < 2) return;
      event.preventDefault();
      update(event.key === 'ArrowLeft' ? -1 : 1);
    });
    render();
    row.append(cursor, isaacSprite(catalog, option.frame, { scale }), indicator);
    list.append(row);
  }
  return list;
}

function completion(catalog, props, scale) {
  const base = catalog.completion.papers[props.paper ?? 0];
  const marks = catalog.completion.marks
    .map(mark => mark[props.marks?.[mark.id]]).filter(Boolean);
  const labels = catalog.completion.marks
    .filter(mark => mark[props.marks?.[mark.id]])
    .map(mark => mark.id + ' ' + props.marks[mark.id]);
  return layers(catalog, [base, ...marks].filter(Boolean), scale, labels.join(', ') || '空白通关便签');
}

function paper(catalog, props, scale) {
  const stage = el('span', 'iu-paper');
  stage.append(isaacSprite(catalog, catalog.paper[props.kind ?? 'paper'], { scale }));
  if (props.content) {
    const content = el('span', 'iu-paper-content');
    content.append(props.content);
    stage.append(content);
  }
  return stage;
}

function paperArt(catalog, frame) {
  if (!frame) return isaacSprite(catalog, frame);
  const sprite = isaacSprite(catalog, frame, { scale: 1 });
  const [x, y, w, h] = frame.rect;
  const [sw, sh] = filesOf(catalog)[frame.file].size;
  sprite.classList.add('iu-surface-art');
  if (!filesOf(catalog)[frame.file].url) sprite.classList.add('iu-surface-preview');
  sprite.style.removeProperty('width');
  sprite.style.removeProperty('height');
  sprite.style.backgroundSize = `${sw / w * 100}% ${sh / h * 100}%`;
  sprite.style.backgroundPosition = `${sw === w ? 0 : x / (sw - w) * 100}% ${sh === h ? 0 : y / (sh - h) * 100}%`;
  return sprite;
}

export function isaacSelect(catalog, select) {
  const wrapper = el('span', 'iu iu-select iu-surface');
  select.classList.add('iu-select-control');
  wrapper.append(paperArt(catalog, catalog.banners.button), select);
  return wrapper;
}

function menuButton(catalog, props, scale) {
  const button = el('button', 'iu-menu-button iu-surface');
  button.type = 'button';
  button.disabled = Boolean(props.disabled);
  if (props.variant !== 'plain') button.append(paperArt(catalog, catalog.banners.button));
  const text = el('span', 'iu-menu-button-text', props.label);
  const cursor = isaacSprite(catalog, catalog.difficulty[0].cursor, { scale });
  cursor.classList.add('iu-menu-cursor');
  text.prepend(cursor);
  button.append(text);
  if (props.onClick) button.addEventListener('click', props.onClick);
  return button;
}

function paperPanel(catalog, { title, content, footer }, art = catalog.paper.seed) {
  const panel = el('div', 'iu-card iu-surface');
  panel.append(paperArt(catalog, art));
  if (title) panel.append(el('h2', 'iu-card-title', title));
  if (content != null) {
    const body = el('div', 'iu-card-content');
    body.append(content);
    panel.append(body);
  }
  if (footer != null) {
    const actions = el('div', 'iu-card-footer');
    actions.append(footer);
    panel.append(actions);
  }
  return panel;
}

function modal(element, catalog, props, scale) {
  const host = el('div', 'iu-dialog-host');
  const dialog = el('dialog', 'iu-dialog');
  const url = filesOf(catalog)[catalog.popup.file].url;
  if (url) {
    const artwork = new Image();
    artwork.src = url;
  }
  const title = props.title || '提示';
  const id = 'iu-dialog-title-' + ++nextWidget;
  const actions = document.createDocumentFragment();
  const cancel = menuButton(catalog, {
    label: props.cancelLabel ?? '取消', variant: 'plain', onClick: () => dialog.close('cancel'),
  }, scale);
  const confirm = menuButton(catalog, {
    label: props.confirmLabel ?? '确认', variant: 'plain', onClick: () => dialog.close('confirm'),
  }, scale);
  cancel.autofocus = true;
  actions.append(cancel, confirm);
  const panel = paperPanel(catalog, { title, content: props.content, footer: actions }, catalog.popup);
  panel.querySelector('.iu-card-title').id = id;
  dialog.setAttribute('aria-labelledby', id);
  dialog.append(panel);
  dialog.addEventListener('close', () => {
    const result = dialog.returnValue === 'confirm' ? 'confirm' : 'cancel';
    props.onClose?.(result);
    notify(element, props, result);
  });
  const trigger = menuButton(catalog, { label: props.triggerLabel ?? '打开对话框', variant: 'plain', onClick: () => {
    dialog.returnValue = 'cancel';
    dialog.showModal();
  } }, scale);
  trigger.setAttribute('aria-haspopup', 'dialog');
  host.append(trigger, dialog);
  return host;
}

function tabGroup(element, catalog, props, scale) {
  const host = el('div', 'iu-tabs');
  const list = el('div', 'iu-tab-list');
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', props.label ?? '标签页');
  host.append(list);
  const id = 'iu-tabs-' + ++nextWidget;
  const items = props.items.map((item, index) => {
    const tab = menuButton(catalog, { label: item.label, variant: 'plain' }, scale);
    const panel = paperPanel(catalog, { content: item.content });
    tab.id = id + '-tab-' + index;
    panel.id = id + '-panel-' + index;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
    list.append(tab);
    host.append(panel);
    return { tab, panel, value: item.id };
  });
  let active = -1;
  function select(index, emit = true) {
    if (active === index || !items[index]) return;
    active = index;
    for (const [i, { tab, panel }] of items.entries()) {
      tab.setAttribute('aria-selected', String(i === active));
      tab.tabIndex = i === active ? 0 : -1;
      panel.hidden = i !== active;
    }
    if (emit) notify(element, props, items[index].value);
  }
  select(Math.max(0, items.findIndex(item => item.value === props.value)), false);
  for (const [i, { tab }] of items.entries()) {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', event => {
      const index = {
        ArrowLeft: (i + items.length - 1) % items.length,
        ArrowRight: (i + 1) % items.length,
        Home: 0, End: items.length - 1,
      }[event.key];
      if (index === undefined) return;
      event.preventDefault();
      select(index);
      items[index].tab.focus();
    });
  }
  return host;
}

function toggleSwitch(element, catalog, props, scale) {
  const button = el('button', 'iu-switch');
  button.type = 'button';
  button.disabled = Boolean(props.disabled);
  button.setAttribute('role', 'switch');
  const [on, off] = pick(catalog.options, 'Filter').states;
  const indicator = el('span', 'iu-switch-state');
  let checked = Boolean(props.checked);
  function render() {
    const frame = checked ? on : off;
    button.setAttribute('aria-checked', String(checked));
    if (!filesOf(catalog)[frame.file].url) {
      indicator.textContent = checked ? '开' : '关';
      indicator.setAttribute('aria-hidden', 'true');
      return;
    }
    const sprite = isaacSprite(catalog, frame, { scale });
    sprite.style.transform = 'rotate(' + frame.transform[2] + 'deg)';
    indicator.replaceChildren(sprite);
  }
  button.append(el('span', null, props.label), indicator);
  render();
  button.addEventListener('click', () => {
    checked = !checked;
    render();
    notify(element, props, checked);
  });
  return button;
}

function inventoryBorder(catalog, props, scale) {
  const panel = el('div', 'iu-inventory-border');
  const frame = catalog.border;
  const [x, y, width, height] = frame.rect;
  const w = width / 2;
  const h = height / 2;
  for (const [side, dx, dy] of [['tl', 0, 0], ['tr', w, 0], ['bl', 0, h], ['br', w, h]]) {
    const corner = isaacSprite(catalog, { ...frame, rect: [x + dx, y + dy, w, h] }, { scale });
    corner.classList.add('iu-border-corner', 'iu-border-' + side);
    panel.append(corner);
  }
  if (props.content != null) panel.append(props.content);
  return panel;
}

export function isaacPaletteCSS(catalog) {
  return [':root {', ...catalog.palette.map(color => `  --isaac-${color.id}: ${color.hex};`), '}'].join('\n');
}

function palette(catalog) {
  const list = el('ul', 'iu-palette');
  for (const color of catalog.palette) {
    const item = el('li', 'iu-palette-item');
    const swatch = el('span', 'iu-color-swatch');
    swatch.style.backgroundColor = color.hex;
    swatch.setAttribute('aria-hidden', 'true');
    item.title = color.source;
    item.append(swatch, el('span', null, color.name), el('code', null, color.hex));
    list.append(item);
  }
  return list;
}

function catalogArt(catalog, type, props, scale) {
  const list = ({
    collectibles: catalog.collectibles, trinkets: catalog.trinkets,
    portraits: catalog.portraits[props.kind ?? 'normal'],
    'map-icons': catalog.mapIcons, pickups: catalog.pickups[props.kind ?? 'entities'],
  })[type];
  if (!list) throw new RangeError('Unknown Isaac UI component or category: ' + type);
  const row = pick(list, props.id);
  if (!row) return isaacSprite(catalog, null, { label: String(props.id) + ' · 素材缺失' });
  return row.parts
    ? layers(catalog, row.parts, scale, row.name)
    : isaacSprite(catalog, row.frames?.[props.frame ?? 0] ?? row.frame, { scale, label: row.name });
}

export function mountIsaac(element, catalog, type, props = {}) {
  const scale = pixelScale(props.scale ?? (type === 'banners' || type === 'paper' ? 1 : 2));
  const renderers = {
    buttons: () => iconButton(element, catalog, props, scale),
    difficulty: () => difficulty(element, catalog, props, scale),
    hearts: () => hearts(catalog, props, scale),
    stats: () => stats(catalog, props, scale),
    boss: () => boss(catalog, props, scale),
    map: () => map(catalog, props, scale),
    banners: () => banners(catalog, props, scale),
    options: () => options(element, catalog, props, scale),
    completion: () => completion(catalog, props, scale),
    paper: () => paper(catalog, props, scale),
    button: () => menuButton(catalog, props, scale),
    card: () => paperPanel(catalog, props),
    dialog: () => modal(element, catalog, props, scale),
    tabs: () => tabGroup(element, catalog, props, scale),
    switch: () => toggleSwitch(element, catalog, props, scale),
    border: () => inventoryBorder(catalog, props, scale),
    font: () => challengeText(catalog, props, scale),
    colors: () => palette(catalog),
  };
  element.classList.add('iu');
  element.replaceChildren(renderers[type]?.() ?? catalogArt(catalog, type, props, scale));
  return element;
}
