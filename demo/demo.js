import { isaacNumber, isaacPaletteCSS, isaacSelect, loadIsaacCatalog, mountIsaac } from '../js/isaac.js';

const PAGE_SIZE = 48;
const hosted = location.hostname.endsWith('.github.io');
const textCatalogs = new Set(['collectibles', 'trinkets', 'portraits', 'map-icons', 'pickups']);
const select = selector => document.querySelector(selector);
const el = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
};

const rooms = [
  { x: 0, y: 0, state: 'visited', icon: 'IconBoss' },
  { x: 1, y: 0, state: 'current' },
  { x: 2, y: 0, state: 'unvisited' },
  { x: 1, y: 1, state: 'unvisited' },
];
const categories = [
  { id: 'collectibles', title: '道具', props: { id: 1 } },
  { id: 'buttons', title: '图标按钮', props: { id: 'gold-key' } },
  { id: 'portraits', title: '人物／堕化人物', props: { kind: 'tainted', id: 21 } },
  { id: 'difficulty', title: '难度', props: { value: 'hard' } },
  { id: 'hearts', title: '生命栏', props: { hearts: [
    'RedHeartFull', 'RedHeartHalf', 'EmptyHeart', 'BlueHeartHalf', 'BlackHeartFull',
    { state: 'BoneHeartFull', overlays: ['GoldHeartOverlay'] },
  ] } },
  { id: 'stats', title: '属性列表', props: { values: {
    speed: '1.00', tears: '1.36', damage: '5.25', range: '6.50',
    shotSpeed: '1.00', luck: '0.00', devil: '0.0%', angel: '0.0%', planetarium: '1.0%',
  } } },
  { id: 'boss', title: 'Boss 血条', props: { ratio: 0.65, scale: 1 } },
  { id: 'map', title: '地图', props: { rooms, scale: 2 } },
  { id: 'banners', title: '横幅', props: { kind: 'pickup', title: '悲伤洋葱', subtitle: '射速上升' } },
  { id: 'options', title: '设置菜单', props: { ids: ['Music', 'SFX', 'Filter'], values: { Music: 6, SFX: 4, Filter: 1 } } },
  { id: 'completion', title: '通关标记', props: { marks: { Heart: 'hard', Cross: 'normal', Star: 'normal' } } },
  { id: 'paper', title: '背景', props: { kind: 'paper' } },
  { id: 'map-icons', title: '地图图标', props: { id: 'IconBoss' } },
  { id: 'trinkets', title: '饰品', props: { id: 1 } },
  { id: 'pickups', title: '掉落物', props: { kind: 'entities', id: '5.10.1' } },
];
const common = [
  { id: 'button', title: '按钮', props: { label: '确认' }, styles: ['.iu-menu', '.iu-surface'] },
  { id: 'switch', title: '开关', props: { label: '显示地图', checked: true }, styles: ['.iu-switch'] },
  { id: 'card', title: '纸片', props: { title: '本层记录', content: '已探索 4 个房间。', footer: '地下室 I' }, styles: ['.iu-card', '.iu-surface'] },
  { id: 'border', title: '边框', props: { content: '道具栏', scale: 3 }, styles: ['.iu-inventory-border', '.iu-border-'] },
  { id: 'dialog', title: '弹窗', props: { title: '重新开始？', content: '当前进度将丢失。' }, styles: ['.iu-dialog', '.iu-card', '.iu-menu', '.iu-surface'] },
  { id: 'font', title: '字体', props: { text: 'Dark Conception', scale: 3 }, styles: ['.iu-font-'] },
  { id: 'colors', title: '颜色', props: {}, styles: ['.iu-palette', '.iu-color-swatch'] },
];
const paperTabs = { id: 'tabs', props: { label: '本局记录', items: [
  { id: 'items', label: '道具', content: '悲伤洋葱、内眼' },
  { id: 'trinkets', label: '饰品', content: '吞下的硬币' },
] }, styles: ['.iu-tab', '.iu-menu', '.iu-card', '.iu-surface'] };
const allCategories = [...categories, ...common];
const nav = select('#category-nav');
const body = select('#category-body');
const title = select('#category-title');
const example = select('#example');
const catalogError = select('#catalog-error');
const toggle = select('.sidebar-toggle');
const issues = select('#asset-issues');
const styleExample = select('#style-example');
const styleCode = select('#style-code');

function appendLinks(section, group) {
  for (const category of group) {
    const link = el('a', category.title);
    link.href = '#' + category.id;
    section.append(link);
  }
}
const originalNav = el('div', null, 'nav-group');
originalNav.append(el('h2', '原版组件'));
appendLinks(originalNav, categories);
const commonNav = el('div', null, 'nav-group');
commonNav.append(el('h2', '通用'));
appendLinks(commonNav, common);
nav.append(commonNav, originalNav);

let catalog;
let hostedCatalog;
let error;
let homeReady = false;
let loadedFiles = 0;
let folderSelection = 0;
let fontText;
let assetDatabase;
const managedUrls = [];
const challengeFontPath = 'resources/font/teammeatfont12.fnt';
const challengeAtlasPath = 'resources/font/teammeatfont12_0.png';
const folderInput = select('#game-folder');
const folderButton = select('#choose-game-folder');
const clearAssetsButton = el('button', '清除已保存素材', 'action');
clearAssetsButton.type = 'button';
clearAssetsButton.hidden = true;
const onlineAssets = select('#online-assets');
const assetStatus = select('#online-assets-status');
const emptyAssetStatus = assetStatus.textContent;
const loading = (hosted ? fetch('./preview/catalog.json').then(async response => {
  if (!response.ok) throw new Error('在线组件索引暂时无法读取。');
  const index = await response.json();
  for (const file of Object.values(index.files)) {
    if (file.url) file.url = new URL(file.url, response.url).href;
  }
  return index;
}) : loadIsaacCatalog()).then(async result => {
  if (hosted) {
    hostedCatalog = result;
    useHostedAssets(result, 0);
    try {
      const saved = await withAssetCache('readonly', store => store.get('files'));
      if (saved && await useLocalAssets(new Map(saved), folderSelection)) {
        assetStatus.textContent += ' 已恢复此浏览器保存的素材。';
        clearAssetsButton.hidden = false;
      }
    } catch {
      // Browsers can block or clear site storage. The folder picker still works.
    }
    folderButton.disabled = false;
  } else {
    catalog = result;
    if (result.assetPackUrl) {
      for (const link of document.querySelectorAll('[data-asset-pack]')) {
        link.href = result.assetPackUrl;
        link.hidden = false;
      }
    }
  }
}, problem => { error = problem; });

async function withAssetCache(mode, request) {
  assetDatabase ??= new Promise((resolve, reject) => {
    const db = indexedDB.open('isaac-ui-preview-assets', 1);
    db.onupgradeneeded = () => db.result.createObjectStore('preview');
    db.onsuccess = () => resolve(db.result);
    db.onerror = () => reject(db.error);
  });
  const db = await assetDatabase;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('preview', mode);
    const operation = request(transaction.objectStore('preview'));
    transaction.oncomplete = () => resolve(operation.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

function useHostedAssets(index, localCount) {
  catalog = index;
  const files = Object.values(index.files);
  loadedFiles = files.filter(file => file.url).length;
  document.body.classList.toggle('without-game-art', loadedFiles === 0);

  const fontFile = index.challengeFont?.chars.A?.frame?.file;
  onlineAssets.hidden = !localCount && loadedFiles === files.length && files.some(file => file.id === fontFile && file.url);
  clearAssetsButton.hidden = true;
  if (localCount) {
    assetStatus.textContent = `已从本机读取 ${localCount} 个原版图像，可用 ${loadedFiles} / ${files.length} 个图像文件。`;
  } else if (loadedFiles) {
    assetStatus.textContent = `已加载 ${loadedFiles} / ${files.length} 个公开图像文件。可继续加载本机素材。`;
  } else {
    assetStatus.textContent = emptyAssetStatus;
  }
  select('#home-art').replaceChildren();
  homeReady = false;
}

function revokeLocalAssets() {
  for (const url of managedUrls) URL.revokeObjectURL(url);
  managedUrls.length = 0;
}

function readChallengeFont(buffer, file) {
  const data = new DataView(buffer);
  if (data.byteLength < 4 || data.getUint32(0) !== 0x424d4603) return null;
  const blocks = new Map();
  for (let start = 4; start < data.byteLength;) {
    if (start + 5 > data.byteLength) return null;
    const length = data.getUint32(start + 1, true);
    if (start + 5 + length > data.byteLength) return null;
    blocks.set(data.getUint8(start), new DataView(buffer, start + 5, length));
    start += 5 + length;
  }
  const common = blocks.get(2);
  const pages = blocks.get(3);
  const glyphs = blocks.get(4);
  if (!common || common.byteLength < 15 || common.getUint16(8, true) !== 1 || !pages ||
      !glyphs || glyphs.byteLength % 20 !== 0) return null;
  const name = new TextDecoder().decode(pages).replace(/\0$/, '').toLowerCase();
  if (name !== 'teammeatfont12_0.png') return null;
  const height = common.getUint16(0, true);
  const size = [common.getUint16(4, true), common.getUint16(6, true)];
  if (!height || !size[0] || !size[1]) return null;

  const chars = {};
  for (let i = 0; i < glyphs.byteLength; i += 20) {
    const code = glyphs.getUint32(i, true);
    if (code < 32 || code > 126) continue;
    const [x, y, w, h] = [4, 6, 8, 10].map(offset => glyphs.getUint16(i + offset, true));
    const advance = glyphs.getInt16(i + 16, true);
    if (glyphs.getUint8(i + 18) !== 0 || x + w > size[0] || y + h > size[1] || advance <= 0) return null;
    chars[String.fromCharCode(code)] = {
      frame: w && h ? { file, rect: [x, y, w, h], offset: [0, 0], source: challengeFontPath } : null,
      offset: [glyphs.getInt16(i + 12, true), glyphs.getInt16(i + 14, true)],
      advance,
    };
  }
  return Object.keys(chars).length === 95 ? { height, chars, size } : null;
}

async function useLocalAssets(local, selection) {
  const indexed = Object.entries(hostedCatalog.files);
  const matched = indexed.filter(([path]) => path !== challengeAtlasPath && local.has(path.toLowerCase()));
  const fontFile = local.get(challengeFontPath);
  const atlasFile = local.get(challengeAtlasPath);
  const fontId = hostedCatalog.files[challengeAtlasPath]?.id ?? Math.max(...indexed.map(([, entry]) => entry.id)) + 1;
  const challengeFont = fontFile && atlasFile
    ? await fontFile.arrayBuffer().then(bytes => readChallengeFont(bytes, fontId), () => null)
    : null;
  if (selection !== folderSelection || (!matched.length && !challengeFont)) return null;

  revokeLocalAssets();
  const saved = [];
  const files = Object.fromEntries(indexed.map(([path, entry]) => [path, { ...entry }]));
  for (const [path] of matched) {
    const relative = path.toLowerCase();
    files[path].url = URL.createObjectURL(local.get(relative));
    managedUrls.push(files[path].url);
    saved.push([relative, local.get(relative)]);
  }
  if (challengeFont) {
    const url = URL.createObjectURL(atlasFile);
    files[challengeAtlasPath] = { id: fontId, size: challengeFont.size, url };
    managedUrls.push(url);
    saved.push([challengeFontPath, fontFile], [challengeAtlasPath, atlasFile]);
  }
  useHostedAssets({ ...hostedCatalog, files, challengeFont: challengeFont ?? hostedCatalog.challengeFont }, managedUrls.length);
  return saved;
}

if (hosted) {
  onlineAssets.hidden = false;
  document.body.classList.add('without-game-art');
  folderButton.after(clearAssetsButton);
  folderButton.addEventListener('click', () => folderInput.click());
  folderInput.addEventListener('change', async () => {
    if (!folderInput.files.length) return;
    const selection = ++folderSelection;
    const local = new Map(Array.from(folderInput.files, file =>
      [file.webkitRelativePath.slice(file.webkitRelativePath.indexOf('/') + 1).toLowerCase(), file]));
    folderInput.value = '';
    const saved = await useLocalAssets(local, selection);
    if (selection !== folderSelection) return;
    if (!saved) {
      assetStatus.textContent = '没找到素材。请选择包含 resources 目录的文件夹。';
      return;
    }
    route();
    try {
      await withAssetCache('readwrite', store => store.put(saved, 'files'));
      if (selection !== folderSelection) return;
      assetStatus.textContent += ' 已保存在此浏览器，刷新可自动恢复。';
      clearAssetsButton.hidden = false;
    } catch {
      if (selection === folderSelection) assetStatus.textContent += ' 浏览器未能保存，刷新后需重新选择。';
    }
  });
  clearAssetsButton.addEventListener('click', async () => {
    const selection = ++folderSelection;
    try {
      await withAssetCache('readwrite', store => store.delete('files'));
    } catch {
      if (selection === folderSelection) assetStatus.textContent = '浏览器未能清除已保存的素材。';
      return;
    }
    if (selection !== folderSelection) return;
    revokeLocalAssets();
    useHostedAssets(hostedCatalog, 0);
    route();
  });
}

function mount(type, props) {
  const element = el('div');
  element.dataset.mount = type;
  return mountIsaac(element, catalog, type, props);
}

function showExample(type, props) {
  const options = JSON.stringify(props, null, 2).replaceAll('<', '\\u003c');
  example.textContent = [
    '<!doctype html>',
    '<meta charset="utf-8">',
    '<link rel="stylesheet" href="/styles/isaac.css">',
    '<div id="preview"></div>',
    '<script type="module">',
    '  import { loadIsaacCatalog, mountIsaac } from "/js/isaac.js";',
    '  const catalog = await loadIsaacCatalog();',
    '  mountIsaac(document.querySelector("#preview"), catalog, "' + type + '",',
    options.split('\n').map(line => '    ' + line).join('\n') + ');',
    '</script>',
  ].join('\n');
}

function showStyles({ id, styles: selectors }) {
  styleExample.hidden = !selectors;
  styleExample.open = false;
  select('#style-copy-status').textContent = '';
  if (!selectors) return;
  const rules = Array.from(select('#isaac-styles').sheet.cssRules);
  const componentRules = rules
    .filter(rule => rule.selectorText && selectors.some(selector => rule.selectorText.includes(selector)))
    .map(rule => {
      const declarations = Array.from(rule.style, name =>
        `  ${name}: ${rule.style.getPropertyValue(name)};`);
      return [rule.selectorText + ' {', ...declarations, '}'].join('\n');
    }).join('\n\n');
  styleCode.textContent = id === 'colors' && catalog
    ? isaacPaletteCSS(catalog) + '\n\n' + componentRules
    : componentRules;
}
function stage(dark = false) {
  const element = el('div', null, dark ? 'stage dark' : 'stage');
  body.append(element);
  return element;
}
function figure(container, type, props, label) {
  const element = el('figure', null, 'figure');
  element.append(mount(type, props), el('figcaption', label));
  container.append(element);
}

function catalogList(category, groups) {
  let current = groups[0];
  let page = 0;
  const filters = el('div', null, 'group');
  const searchBar = el('div', null, 'search-bar');
  const input = el('input');
  input.type = 'search';
  input.placeholder = '搜索名称或 ID';
  input.setAttribute('aria-label', '搜索名称或 ID');
  const count = el('span');
  count.setAttribute('role', 'status');
  searchBar.append(input, count);
  const grid = el('ul', null, 'gallery');
  const pager = el('div', null, 'pager');
  const previous = el('button', '上一批', 'action');
  const next = el('button', '下一批', 'action');
  const position = el('span');
  pager.append(previous, position, next);

  function draw() {
    const query = input.value.trim().toLocaleLowerCase().replace(/^#/, '');
    const rows = current.rows.filter(row => !query ||
      (current.exactIds && /^\d+$/.test(query)
        ? String(row.id) === query
        : [row.name, row.english, row.id].some(value => String(value ?? '').toLocaleLowerCase().includes(query))));
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    count.textContent = rows.length + ' 项';
    page = Math.min(page, pages - 1);
    grid.replaceChildren();
    for (const row of rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) {
      const tile = el('li', null, 'tile ' + category.id);
      const name = el('span', row.name);
      name.append(el('span', String(row.id), 'tile-id'));
      const props = { ...current.props, id: row.id };
      const art = mount(category.id, props);
      if (art.querySelector('.iu-missing')) {
        const key = current.props?.kind === 'pockets' ? 'pockets' : category.id;
        art.title = catalog.missing[key + ':' + row.id] || '原版帧为空或缺失';
      }
      tile.append(art, name);
      grid.append(tile);
    }
    pager.hidden = pages === 1;
    position.textContent = (page + 1) + ' / ' + pages;
    previous.disabled = page === 0;
    next.disabled = page >= pages - 1;
  }
  if (groups.length > 1) {
    for (const group of groups) {
      const button = el('button', group.label, 'action');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(group === current));
      button.addEventListener('click', () => {
        current = group;
        page = 0;
        for (const element of filters.children) element.setAttribute('aria-pressed', String(button === element));
        const exampleRow = group.rows[0];
        if (exampleRow) showExample(category.id, { ...group.props, id: exampleRow.id });
        draw();
      });
      filters.append(button);
    }
    body.append(filters);
  }
  if (groups.some(group => group.search)) body.append(searchBar);
  body.append(grid, pager);
  input.addEventListener('input', () => { page = 0; draw(); });
  previous.addEventListener('click', () => { page--; draw(); });
  next.addEventListener('click', () => { page++; draw(); });
  draw();
}

function renderCategory(category, activeExample) {
  const type = category.id;
  const props = category.props;
  switch (type) {
    case 'card': {
      const choices = el('div', null, 'group');
      choices.setAttribute('role', 'group');
      choices.setAttribute('aria-label', '纸片用法');
      body.append(choices);
      const preview = stage();
      for (const [option, label] of [[category, '卡片'], [paperTabs, '标签页']]) {
        const button = el('button', label, 'action');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(option === activeExample));
        button.addEventListener('click', () => {
          for (const choice of choices.children) choice.setAttribute('aria-pressed', String(choice === button));
          preview.replaceChildren(mount(option.id, option.props));
          showExample(option.id, option.props);
          showStyles(option);
        });
        choices.append(button);
      }
      preview.append(mount(activeExample.id, activeExample.props));
      break;
    }
    case 'button': {
      const preview = stage();
      const status = el('span', '', 'component-status');
      status.setAttribute('role', 'status');
      preview.append(mount(type, { ...props, onClick: () => { status.textContent = '已确认'; } }),
        mount(type, { label: '暂不可用', disabled: true }));
      body.append(status);
      break;
    }
    case 'collectibles':
    case 'trinkets':
      catalogList(category, [{ rows: catalog[type], search: true, exactIds: true }]);
      break;
    case 'portraits':
      catalogList(category, [
        { label: '普通人物', rows: catalog.portraits.normal, props: { kind: 'normal' } },
        { label: '堕化人物', rows: catalog.portraits.tainted, props: { kind: 'tainted' } },
      ]);
      break;
    case 'map-icons':
      catalogList(category, [{ rows: catalog.mapIcons }]);
      break;
    case 'pickups':
      catalogList(category, [
        { label: '地面掉落', rows: catalog.pickups.entities, search: true, props: { kind: 'entities' } },
        { label: '口袋物品', rows: catalog.pickups.pockets, search: true, props: { kind: 'pockets' } },
      ]);
      break;
    case 'buttons': {
      const preview = stage(true);
      for (const row of catalog.buttons) figure(preview, type, { id: row.id, scale: 3 }, row.name);
      const stats = el('div', null, 'stage dark');
      for (const [id, value] of [['coin', '09'], ['bomb', '03'], ['key', '01']]) {
        const row = el('span', null, 'number-row');
        row.append(mount(type, { id }), isaacNumber(catalog, value, 3));
        stats.append(row);
      }
      body.append(stats);
      break;
    }
    case 'banners': {
      const preview = stage();
      preview.classList.add('banner-stage');
      preview.append(mount(type, props),
        mount(type, { kind: 'level', title: '地下室 I', subtitle: '混乱诅咒！' }));
      break;
    }
    case 'paper': {
      const preview = stage();
      preview.classList.add('paper-stage');
      figure(preview, type, props, '纸张');
      figure(preview, type, { kind: 'note', scale: 2 }, '便签');
      break;
    }
    case 'completion': {
      const preview = stage();
      const host = mount(type, props);
      preview.append(host);
      const marks = { ...props.marks };
      const controls = el('div', null, 'group');
      const mark = el('select');
      mark.setAttribute('aria-label', '通关目标');
      for (const row of catalog.completion.marks) {
        const option = el('option', row.id);
        option.value = row.id;
        mark.append(option);
      }
      const state = el('select');
      state.setAttribute('aria-label', '通关状态');
      for (const [value, label] of [['none', '未完成'], ['normal', '普通'], ['hard', '困难']]) {
        const option = el('option', label);
        option.value = value;
        state.append(option);
      }
      state.value = marks[mark.value] ?? 'none';
      mark.addEventListener('change', () => { state.value = marks[mark.value] ?? 'none'; });
      state.addEventListener('change', () => {
        marks[mark.value] = state.value;
        mountIsaac(host, catalog, type, { marks });
        showExample(type, { marks });
      });
      controls.append(isaacSelect(catalog, mark), isaacSelect(catalog, state));
      body.append(controls);
      break;
    }
    case 'options': {
      const preview = stage();
      preview.classList.add('options-stage');
      preview.append(mount(type, { values: props.values, scale: 1 }));
      break;
    }
    case 'font': {
      const preview = stage();
      const sample = { ...props, text: fontText ?? props.text };
      const host = mount(type, sample);
      preview.append(host);
      showExample(type, sample);

      const input = el('input');
      input.type = 'text';
      input.value = sample.text;
      input.setAttribute('aria-label', '试写英文');
      const controls = el('div', null, 'search-bar');
      controls.append(input, el('span', 'Team Meat Font 12'));
      body.append(controls);

      if (!host.querySelector('[role="img"]')) {
        body.append(el('p', !hosted || loadedFiles
          ? '未能读取原版字体。请确认游戏资源已完整解包。' : '加载本机素材后查看原版字体。'));
      }
      input.addEventListener('input', () => {
        fontText = input.value;
        const value = { ...props, text: fontText };
        mountIsaac(host, catalog, type, value);
        showExample(type, value);
      });
      break;
    }
    default:
      stage(['stats', 'map', 'boss', 'hearts'].includes(type)).append(mount(type, props));
  }
  const missing = Object.entries(catalog.missing).filter(([key]) => key.startsWith(type + ':') ||
    (type === 'pickups' && key.startsWith('pockets:')));
  issues.hidden = missing.length === 0;
  issues.querySelector('ul').replaceChildren(...missing.map(([key, path]) => el('li', key + ' — ' + path)));
}

function route() {
  const id = location.hash.slice(1) || 'home';
  const category = allCategories.find(candidate => candidate.id === (id === 'tabs' ? 'card' : id));
  select('#home-view').hidden = Boolean(category) || id === 'install';
  select('#catalog-view').hidden = !category;
  select('#install-view').hidden = id !== 'install';
  document.title = (category?.title ? category.title + ' · ' : '') + 'Isaac UI';

  for (const link of document.querySelectorAll('.top a, #category-nav a')) {
    const current = link.hash === '#' + id || (id === 'tabs' && link.hash === '#card') ||
      (category && link.matches('.top a[href="#collectibles"]'));
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (!category) {
    if (!homeReady && catalog && id === 'home' && (!hosted || loadedFiles)) {
      select('#home-art').append(mount('portraits', { id: 0, scale: 2 }));
      homeReady = true;
    }
    return;
  }
  title.textContent = category.title;
  body.replaceChildren();
  issues.hidden = true;
  select('#copy-status').textContent = '';
  catalogError.hidden = !error;
  catalogError.replaceChildren();
  if (error) {
    catalogError.append(el('span', error.message + ' '));
    const install = el('a', '查看 Install');
    install.href = '#install';
    catalogError.append(install);
  }
  const activeExample = id === 'tabs' ? paperTabs : category;
  showExample(activeExample.id, activeExample.props);
  showStyles(activeExample);
  if (!catalog) return;
  if (!hosted || loadedFiles || category.styles || textCatalogs.has(category.id)) {
    renderCategory(category, activeExample);
  } else {
    stage().append(el('p', '加载本机素材后查看此组件的原版效果。'));
  }
}

toggle.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
});
addEventListener('hashchange', () => {
  toggle.setAttribute('aria-expanded', 'false');
  route();
  scrollTo(0, 0);
  document.querySelector('main > :not([hidden]) h1[tabindex]')?.focus({ preventScroll: true });
});
async function copyCode(code, status) {
  try {
    await navigator.clipboard.writeText(code.textContent);
    status.textContent = '已复制';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    status.textContent = '已选中代码，按 Ctrl+C 复制。';
  }
}
select('#copy-example').addEventListener('click', () => copyCode(example, select('#copy-status')));
select('#copy-style').addEventListener('click', () => copyCode(styleCode, select('#style-copy-status')));
route();
await loading;
route();
