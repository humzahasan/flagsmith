'use strict';

/* ==========================================================================
 * FlagLens panel engine
 *
 *  1. Constants and DOM references
 *  2. Small utilities
 *  3. Page-side functions (serialized into the inspected tab)
 *  4. Extension storage and state
 *  5. Domain matching
 *  6. Storage adapters: reading, flattening, routing
 *  7. Mutations and audit entries
 *  8. Sidebar
 *  9. Inspector
 * 10. Drawer: audit log, presets, state search, environment
 * 11. Setup wizard
 * 12. Modals and toasts
 * 13. Layout, theme, keyboard
 * 14. Sync and startup
 * ========================================================================== */

/* ---------- 1. Constants and DOM references ---------- */

const STORAGE_TYPES = ['localStorage', 'sessionStorage', 'cookie'];
const STORAGE_TAGS = { localStorage: 'LS', sessionStorage: 'SS', cookie: 'CK' };
const STORAGE_LABELS = { localStorage: 'LocalStorage', sessionStorage: 'SessionStorage', cookie: 'Cookies' };
const SOURCE_MODES = ['json', 'prefix', 'single'];

const BATCH_SIZE = 120;
const SEARCH_DEBOUNCE_MS = 55;
const NAVIGATION_SETTLE_MS = 350;
const EVAL_TIMEOUT_MS = 10000;
const AUDIT_LIMIT = 75;
const AUDIT_ENTRY_MAX_CHARS = 400000;
const STATE_MAX_DEPTH = 25;
const STATE_MAX_RESULTS = 500;
const PRESET_ROW_BATCH = 200;
const SIDEBAR_MIN = 220;
const SIDEBAR_MAX = 620;
const SIDEBAR_DEFAULT = 340;
const INSPECTOR_MIN = 96;
const DRAWER_MIN = 110;
const DRAWER_MIN_SHORT = 36;
const SHORT_PANE_HEIGHT = 340;
// Raise this whenever FlagLens reads, saves or shares anything new, so that everyone is asked again.
const CONSENT_VERSION = 1;
const FLAG_PREFIX_PATTERN = /^([a-zA-Z0-9]{2,12}[_.-])/;
const NARROW_MEDIA = window.matchMedia('(max-width: 640px)');

const dom = {
  consentView: document.getElementById('consentView'),
  consentAgreeBtn: document.getElementById('consentAgreeBtn'),
  appHeader: document.getElementById('appHeader'),
  dirtyBanner: document.getElementById('dirtyBanner'),
  dirtyReloadBtn: document.getElementById('dirtyReloadBtn'),
  dirtyDismissBtn: document.getElementById('dirtyDismissBtn'),

  hostLabel: document.getElementById('hostLabel'),
  profileLabel: document.getElementById('profileLabel'),
  sourcesBtn: document.getElementById('sourcesBtn'),
  newFlagBtn: document.getElementById('newFlagBtn'),
  syncBtn: document.getElementById('syncBtn'),
  reloadBtn: document.getElementById('reloadBtn'),
  themeBtn: document.getElementById('themeBtn'),

  workspace: document.getElementById('workspace'),
  sidebar: document.getElementById('sidebar'),
  toolsBtn: document.getElementById('toolsBtn'),
  collapseBtn: document.getElementById('collapseBtn'),
  presetSelect: document.getElementById('presetSelect'),
  autoReloadChk: document.getElementById('autoReloadChk'),
  applyPresetBtn: document.getElementById('applyPresetBtn'),
  keyInput: document.getElementById('keyInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  scopeSelect: document.getElementById('scopeSelect'),
  filterChips: document.getElementById('filterChips'),
  flagList: document.getElementById('flagList'),
  listEmpty: document.getElementById('listEmpty'),
  listEmptyText: document.getElementById('listEmptyText'),
  listEmptyBtn: document.getElementById('listEmptyBtn'),
  listStatus: document.getElementById('listStatus'),

  vResizer: document.getElementById('vResizer'),
  hResizer: document.getElementById('hResizer'),
  mainPane: document.getElementById('mainPane'),
  flagsListBtn: document.getElementById('flagsListBtn'),
  topBarPath: document.getElementById('topBarPath'),

  inspector: document.getElementById('inspector'),
  inspectorEmpty: document.getElementById('inspectorEmpty'),
  inspectorBody: document.getElementById('inspectorBody'),
  inspStorageTag: document.getElementById('inspStorageTag'),
  inspPath: document.getElementById('inspPath'),
  inspPill: document.getElementById('inspPill'),
  inspDescriptor: document.getElementById('inspDescriptor'),
  copyPathBtn: document.getElementById('copyPathBtn'),
  copyValueBtn: document.getElementById('copyValueBtn'),
  flipBtn: document.getElementById('flipBtn'),
  deleteBtn: document.getElementById('deleteBtn'),
  editorBox: document.getElementById('editorBox'),
  editorBadge: document.getElementById('editorBadge'),
  editorDirtyBadge: document.getElementById('editorDirtyBadge'),
  formatBtn: document.getElementById('formatBtn'),
  addToPresetBtn: document.getElementById('addToPresetBtn'),
  commitBtn: document.getElementById('commitBtn'),

  drawerTabs: document.getElementById('drawerTabs'),
  layoutControls: document.getElementById('layoutControls'),
  drawerMaxBtn: document.getElementById('drawerMaxBtn'),
  panelAudit: document.getElementById('panelAudit'),
  panelPresets: document.getElementById('panelPresets'),
  panelState: document.getElementById('panelState'),
  panelEnv: document.getElementById('panelEnv'),

  auditSummary: document.getElementById('auditSummary'),
  auditClearBtn: document.getElementById('auditClearBtn'),
  auditList: document.getElementById('auditList'),

  presetNewBtn: document.getElementById('presetNewBtn'),
  presetImportBtn: document.getElementById('presetImportBtn'),
  presetExportBtn: document.getElementById('presetExportBtn'),
  presetImportFile: document.getElementById('presetImportFile'),
  presetList: document.getElementById('presetList'),
  presetEditorEmpty: document.getElementById('presetEditorEmpty'),
  presetEditorBody: document.getElementById('presetEditorBody'),
  presetNameInput: document.getElementById('presetNameInput'),
  presetDirtyBadge: document.getElementById('presetDirtyBadge'),
  presetAddRowBtn: document.getElementById('presetAddRowBtn'),
  presetSaveBtn: document.getElementById('presetSaveBtn'),
  presetApplyBtn: document.getElementById('presetApplyBtn'),
  presetDeleteBtn: document.getElementById('presetDeleteBtn'),
  presetRows: document.getElementById('presetRows'),
  presetPathOptions: document.getElementById('presetPathOptions'),

  stateTermInput: document.getElementById('stateTermInput'),
  statePartialBtn: document.getElementById('statePartialBtn'),
  stateExactBtn: document.getElementById('stateExactBtn'),
  statePathInput: document.getElementById('statePathInput'),
  stateFilterInput: document.getElementById('stateFilterInput'),
  stateCollapseBtn: document.getElementById('stateCollapseBtn'),
  stateSummary: document.getElementById('stateSummary'),
  stateGroups: document.getElementById('stateGroups'),

  envSources: document.getElementById('envSources'),
  envResetBtn: document.getElementById('envResetBtn'),
  envClearLocalBtn: document.getElementById('envClearLocalBtn'),
  envClearSessionBtn: document.getElementById('envClearSessionBtn'),

  setupView: document.getElementById('setupView'),
  setupTitle: document.getElementById('setupTitle'),
  setupIntro: document.getElementById('setupIntro'),
  setupCloseBtn: document.getElementById('setupCloseBtn'),
  domainPatternInput: document.getElementById('domainPatternInput'),
  domainHint: document.getElementById('domainHint'),
  useRootBtn: document.getElementById('useRootBtn'),
  useHostBtn: document.getElementById('useHostBtn'),
  useAllBtn: document.getElementById('useAllBtn'),
  profileSelect: document.getElementById('profileSelect'),
  profileLoadBtn: document.getElementById('profileLoadBtn'),
  profileCloneBtn: document.getElementById('profileCloneBtn'),
  sourcesImportBtn: document.getElementById('sourcesImportBtn'),
  sourcesExportBtn: document.getElementById('sourcesExportBtn'),
  sourcesImportFile: document.getElementById('sourcesImportFile'),
  scanTabs: document.getElementById('scanTabs'),
  scanPanel: document.getElementById('scanPanel'),
  rescanBtn: document.getElementById('rescanBtn'),
  scanPrefixes: document.getElementById('scanPrefixes'),
  scanResults: document.getElementById('scanResults'),
  sourceForm: document.getElementById('sourceForm'),
  sourceFormTitle: document.getElementById('sourceFormTitle'),
  srcStorage: document.getElementById('srcStorage'),
  srcMode: document.getElementById('srcMode'),
  srcKeyLabel: document.getElementById('srcKeyLabel'),
  srcKey: document.getElementById('srcKey'),
  srcSubPathField: document.getElementById('srcSubPathField'),
  srcSubPath: document.getElementById('srcSubPath'),
  srcAlias: document.getElementById('srcAlias'),
  srcCookiePathField: document.getElementById('srcCookiePathField'),
  srcCookiePath: document.getElementById('srcCookiePath'),
  srcCookieDomainField: document.getElementById('srcCookieDomainField'),
  srcCookieDomain: document.getElementById('srcCookieDomain'),
  srcUrlEncodedField: document.getElementById('srcUrlEncodedField'),
  srcUrlEncoded: document.getElementById('srcUrlEncoded'),
  srcSubmitBtn: document.getElementById('srcSubmitBtn'),
  srcCancelBtn: document.getElementById('srcCancelBtn'),
  stagedCount: document.getElementById('stagedCount'),
  stagedList: document.getElementById('stagedList'),
  setupResetBtn: document.getElementById('setupResetBtn'),
  setupSaveBtn: document.getElementById('setupSaveBtn'),

  newFlagModal: document.getElementById('newFlagModal'),
  newFlagForm: document.getElementById('newFlagForm'),
  newFlagSource: document.getElementById('newFlagSource'),
  newFlagKeyLabel: document.getElementById('newFlagKeyLabel'),
  newFlagKey: document.getElementById('newFlagKey'),
  newFlagHint: document.getElementById('newFlagHint'),
  newFlagValue: document.getElementById('newFlagValue'),
  newFlagTemplates: document.getElementById('newFlagTemplates'),
  newFlagBadge: document.getElementById('newFlagBadge'),
  newFlagCancelBtn: document.getElementById('newFlagCancelBtn'),

  addToPresetModal: document.getElementById('addToPresetModal'),
  addToPresetForm: document.getElementById('addToPresetForm'),
  addToPresetPath: document.getElementById('addToPresetPath'),
  addToPresetSelect: document.getElementById('addToPresetSelect'),
  addToPresetNameField: document.getElementById('addToPresetNameField'),
  addToPresetName: document.getElementById('addToPresetName'),
  addToPresetValue: document.getElementById('addToPresetValue'),
  addToPresetBadge: document.getElementById('addToPresetBadge'),
  addToPresetCancelBtn: document.getElementById('addToPresetCancelBtn'),

  confirmActionModal: document.getElementById('confirmActionModal'),
  confirmTitle: document.getElementById('confirmTitle'),
  confirmText: document.getElementById('confirmText'),
  confirmItems: document.getElementById('confirmItems'),
  confirmCancelBtn: document.getElementById('confirmCancelBtn'),
  confirmOkBtn: document.getElementById('confirmOkBtn'),

  toastStack: document.getElementById('toastStack')
};

/* ---------- 2. Small utilities ---------- */

/** Builds DOM without innerHTML, because every key and value here comes from an untrusted page. */
function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props || {})) {
    if (value === null || value === undefined) continue;
    // ARIA states need the words "true" and "false"; plain boolean attributes are present or absent.
    if (name.startsWith('aria-')) node.setAttribute(name, String(value));
    else if (value === false) continue;
    else if (name === 'class') node.className = value;
    else if (name === 'text') node.textContent = value;
    else if (name === 'value') node.value = value;
    else if (name === 'dataset') Object.assign(node.dataset, value);
    else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

function uid() {
  return crypto.randomUUID();
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sameValue(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function typeName(value) {
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
}

function plural(count, noun) {
  return `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`;
}

function truncate(text, limit) {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function previewValue(value, limit = 140) {
  return truncate(JSON.stringify(value) || String(value), limit);
}

function debounce(fn, delay) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/** Editor text that parses as JSON keeps its JSON type; anything else is stored as typed. */
function parseEditorText(text) {
  try {
    const value = JSON.parse(text);
    return { isJson: true, value };
  } catch {
    return { isJson: false, value: text };
  }
}

function serializeForEditor(value) {
  return value !== null && typeof value === 'object' ? JSON.stringify(value, null, 2) : JSON.stringify(value);
}

function renderSyntaxBadge(badge, text) {
  const parsed = parseEditorText(text);
  badge.textContent = parsed.isJson ? `Valid JSON (${typeName(parsed.value)})` : 'Saves as raw string';
  badge.className = `badge ${parsed.isJson ? 'ok' : 'warn'}`;
  return parsed;
}

async function copyText(text, label) {
  const previousFocus = document.activeElement;
  const scratch = el('textarea', { class: 'sr-only', 'aria-hidden': 'true', value: text });
  document.body.append(scratch);
  scratch.select();
  // The async clipboard API is often blocked inside DevTools iframes, so it is the fallback.
  let copied = document.execCommand('copy');
  scratch.remove();
  if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
  if (!copied) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
  }
  toast(copied ? `${label} copied` : `Could not copy ${label.toLowerCase()}`, copied ? 'success' : 'error');
}

function downloadJson(filename, data) {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' }));
  const link = el('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ---------- 3. Page-side functions ----------
 * Each function below is turned into source text and run in the inspected tab, so
 * it can only use its own argument, page globals and helpers passed alongside it.
 * All of them return a JSON string, which keeps DevTools' own result serializer
 * out of the picture.
 */

function pageGetLocation() {
  return JSON.stringify({ host: location.host, hostname: location.hostname, origin: location.origin, href: location.href });
}

function pageReadStorage(args) {
  const result = { host: location.host, origin: location.origin, stores: {}, errors: {} };
  args.requests.forEach((request) => {
    const entries = [];
    const wanted = new Set(request.keys);
    const accepts = (name) => wanted.has(name) || request.prefixes.some((prefix) => name.startsWith(prefix));
    try {
      if (request.storage === 'cookie') {
        document.cookie.split(';').forEach((part) => {
          const split = part.indexOf('=');
          if (split < 0) return;
          const name = part.slice(0, split).trim();
          if (name && accepts(name)) entries.push([name, part.slice(split + 1).trim()]);
        });
      } else {
        const store = window[request.storage];
        for (let i = 0; i < store.length; i += 1) {
          const name = store.key(i);
          if (accepts(name)) entries.push([name, store.getItem(name)]);
        }
      }
    } catch (error) {
      result.errors[request.storage] = String((error && error.message) || error);
    }
    result.stores[request.storage] = entries;
  });
  return JSON.stringify(result);
}

function pageScanStorage(args) {
  const result = { host: location.host, entries: [], error: null };
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const parse = (text) => {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  };
  const collectBranches = (node, path, depth, output) => {
    Object.keys(node).forEach((key) => {
      const child = node[key];
      if (!isObject(child)) return;
      const count = Object.keys(child).length;
      if (!count) return;
      const childPath = path ? `${path}.${key}` : key;
      output.push({ path: childPath, count });
      if (depth < args.branchDepth) collectBranches(child, childPath, depth + 1, output);
    });
    return output;
  };

  const raw = [];
  try {
    if (args.storage === 'cookie') {
      const seen = new Set();
      document.cookie.split(';').forEach((part) => {
        const split = part.indexOf('=');
        if (split < 0) return;
        const name = part.slice(0, split).trim();
        if (!name || seen.has(name)) return;
        seen.add(name);
        raw.push([name, part.slice(split + 1).trim()]);
      });
    } else {
      const store = window[args.storage];
      for (let i = 0; i < store.length; i += 1) raw.push([store.key(i), store.getItem(store.key(i))]);
    }
  } catch (error) {
    result.error = String((error && error.message) || error);
  }

  raw.forEach(([name, text]) => {
    let display = text;
    let value = parse(text);
    let urlEncoded = false;
    if (args.storage === 'cookie') {
      let decoded = text;
      try {
        decoded = decodeURIComponent(text);
      } catch {
        decoded = text;
      }
      if (decoded !== text) {
        display = decoded;
        value = parse(decoded);
        urlEncoded = true;
      } else {
        // Nothing to decode: keep encoding on unless the cookie clearly holds raw special characters.
        urlEncoded = encodeURIComponent(text) === text;
      }
    }
    const json = isObject(value);
    result.entries.push({
      name,
      json,
      count: json ? Object.keys(value).length : 0,
      preview: display.slice(0, args.previewLimit),
      urlEncoded,
      branches: json
        ? collectBranches(value, '', 1, []).sort((a, b) => b.count - a.count).slice(0, args.branchLimit)
        : []
    });
  });

  result.entries.sort((a, b) => Number(b.json) - Number(a.json) || b.count - a.count || (a.name < b.name ? -1 : 1));
  return JSON.stringify(result);
}

/**
 * Applies a batch of set/delete operations. All changes are worked out in memory
 * first, then written; if any write fails, everything already written is restored.
 */
function pageCommitMutations(args) {
  const fail = (message, code) => JSON.stringify({ ok: false, code: code || 'FAILED', error: message });
  if (location.origin !== args.origin || location.host !== args.host) {
    return fail('The inspected tab moved to another site before the change was written.', 'NAVIGATED');
  }

  const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const assign = (object, key, value) => {
    // Plain assignment to "__proto__" would change the prototype instead of adding a key.
    if (key === '__proto__') {
      Object.defineProperty(object, key, { value, writable: true, enumerable: true, configurable: true });
    } else {
      object[key] = value;
    }
  };

  const readCookies = (name) => {
    const values = [];
    document.cookie.split(';').forEach((part) => {
      const split = part.indexOf('=');
      if (split >= 0 && part.slice(0, split).trim() === name) values.push(part.slice(split + 1).trim());
    });
    return values;
  };
  const cookieAttributes = (entry) => {
    let attributes = `; path=${entry.cookiePath || '/'}`;
    if (entry.cookieDomain) attributes += `; domain=${entry.cookieDomain}`;
    attributes += '; SameSite=Lax';
    if (location.protocol === 'https:') attributes += '; Secure';
    return attributes;
  };
  const putCookie = (entry, raw) => {
    document.cookie = `${entry.key}=${raw}${cookieAttributes(entry)}; max-age=31536000`;
  };
  const expireCookie = (entry) => {
    document.cookie = `${entry.key}=${cookieAttributes(entry)}; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  };

  const readRaw = (entry) => {
    if (entry.storage !== 'cookie') return window[entry.storage].getItem(entry.key);
    const values = readCookies(entry.key);
    return values.length ? values[0] : null;
  };
  const writeRaw = (entry, raw) => {
    if (entry.storage !== 'cookie') {
      window[entry.storage].setItem(entry.key, raw);
      return;
    }
    if (entry.key.length + raw.length > 4096) {
      throw new Error(`Cookie "${entry.key}" would be larger than the 4 KB browser limit.`);
    }
    const before = readCookies(entry.key);
    putCookie(entry, raw);
    const after = readCookies(entry.key);
    const shadowed = before.length > 0 && after.length > before.length;
    if (!shadowed && after.includes(raw)) return;
    // The write landed beside the real cookie, or was refused. Remove whatever it left behind.
    expireCookie(entry);
    if (before.length && readCookies(entry.key).length < before.length) putCookie(entry, before[0]);
    throw new Error(
      shadowed
        ? `Cookie "${entry.key}" already exists under a different path or domain. Set its exact path and domain in ⚙ Sources.`
        : `The browser rejected cookie "${entry.key}". It may be HttpOnly, or its path or domain may not match this page.`
    );
  };
  const removeRaw = (entry) => {
    if (entry.storage !== 'cookie') {
      window[entry.storage].removeItem(entry.key);
      return;
    }
    const before = readCookies(entry.key);
    if (!before.length) return;
    expireCookie(entry);
    if (readCookies(entry.key).length >= before.length) {
      throw new Error(`Cookie "${entry.key}" was not deleted. Set its exact path and domain in ⚙ Sources.`);
    }
  };

  const decode = (entry, raw) => {
    if (entry.storage !== 'cookie' || entry.urlEncoded === false) return raw;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };
  const encode = (entry, text) => {
    if (entry.storage !== 'cookie') return text;
    // Semicolons, control characters, non-ASCII and edge spaces never survive in a raw cookie.
    const unsafe = /[;\u0000-\u001f\u007f-\uffff]|^\s|\s$/.test(text);
    return entry.urlEncoded === false && !unsafe ? text : encodeURIComponent(text);
  };

  const entries = new Map();
  const openEntry = (mutation) => {
    const id = JSON.stringify([mutation.storage, mutation.key, mutation.cookiePath || '', mutation.cookieDomain || '']);
    let entry = entries.get(id);
    if (!entry) {
      entry = {
        storage: mutation.storage,
        key: mutation.key,
        cookiePath: mutation.cookiePath,
        cookieDomain: mutation.cookieDomain,
        urlEncoded: mutation.urlEncoded,
        root: undefined,
        rootChanged: false
      };
      entry.original = readRaw(entry);
      entry.raw = entry.original;
      entries.set(id, entry);
    }
    return entry;
  };
  const closeRoot = (entry) => {
    if (entry.rootChanged) entry.raw = encode(entry, JSON.stringify(entry.root));
    entry.root = undefined;
    entry.rootChanged = false;
  };
  const describe = (mutation, length) => `${mutation.key} → ${mutation.segs.slice(0, length).join('.')}`;

  const applyWhole = (entry, mutation) => {
    closeRoot(entry);
    const change = { prevExists: entry.raw !== null, prevRaw: entry.raw };
    if (mutation.op === 'delete') {
      entry.raw = null;
    } else if (typeof mutation.raw === 'string') {
      entry.raw = mutation.raw;
    } else {
      let text;
      if (mutation.mode === 'json' || typeof mutation.value !== 'string') {
        text = JSON.stringify(mutation.value);
      } else {
        // Keep JSON-quoted strings quoted, so "\"Y\"" becomes "\"N\"" and not a bare N.
        const current = entry.raw === null ? '' : decode(entry, entry.raw);
        let quoted = false;
        try {
          quoted = typeof JSON.parse(current) === 'string';
        } catch {
          quoted = false;
        }
        text = quoted ? JSON.stringify(mutation.value) : mutation.value;
      }
      entry.raw = encode(entry, text);
    }
    change.changed = entry.raw !== change.prevRaw;
    return change;
  };

  const applyNested = (entry, mutation) => {
    const segs = mutation.segs;
    const last = segs.length - 1;
    const change = { prevExists: false, changed: false, createdAt: null, rootCreated: false };

    if (entry.root === undefined) {
      if (entry.raw === null) {
        if (mutation.op === 'delete') return change;
        entry.root = {};
        change.rootCreated = true;
      } else {
        let parsed;
        try {
          parsed = JSON.parse(decode(entry, entry.raw));
        } catch {
          parsed = undefined;
        }
        if (!isObject(parsed)) throw new Error(`"${mutation.key}" no longer holds a JSON object, so nothing was changed.`);
        entry.root = parsed;
      }
    }

    const ancestors = [entry.root];
    let node = entry.root;
    for (let i = 0; i < last; i += 1) {
      if (!owns(node, segs[i])) {
        if (mutation.op === 'delete') return change;
        assign(node, segs[i], {});
        if (change.createdAt === null) change.createdAt = i;
      } else if (!isObject(node[segs[i]])) {
        if (mutation.op === 'delete') return change;
        throw new Error(`Cannot write below "${describe(mutation, i + 1)}" because it already holds a value.`);
      }
      node = node[segs[i]];
      ancestors.push(node);
    }

    const leaf = segs[last];
    change.prevExists = owns(node, leaf);
    if (change.prevExists) change.prevValue = clone(node[leaf]);

    if (mutation.op === 'delete') {
      if (!change.prevExists) return change;
      delete node[leaf];
      change.changed = true;
      entry.rootChanged = true;
      // Undoing a creation also removes the containers that creation added, if they are empty.
      const prune = mutation.prune;
      if (prune) {
        const stop = typeof prune.createdAt === 'number' ? prune.createdAt : last;
        for (let i = last - 1; i >= stop; i -= 1) {
          if (Object.keys(ancestors[i + 1]).length) break;
          delete ancestors[i][segs[i]];
        }
        if (prune.rootCreated && !Object.keys(entry.root).length) {
          entry.root = undefined;
          entry.rootChanged = false;
          entry.raw = null;
        }
      }
      return change;
    }

    if (!change.prevExists && change.createdAt === null) change.createdAt = last;
    change.changed = !change.prevExists || JSON.stringify(change.prevValue) !== JSON.stringify(mutation.value);
    if (change.changed) {
      assign(node, leaf, clone(mutation.value));
      entry.rootChanged = true;
    }
    return change;
  };

  const written = [];
  try {
    const changes = args.mutations.map((mutation) => {
      const entry = openEntry(mutation);
      return mutation.mode === 'json' && mutation.segs.length ? applyNested(entry, mutation) : applyWhole(entry, mutation);
    });
    entries.forEach((entry) => {
      closeRoot(entry);
      if (entry.raw === entry.original) return;
      if (entry.raw === null) removeRaw(entry);
      else writeRaw(entry, entry.raw);
      written.push(entry);
    });
    return JSON.stringify({ ok: true, changes });
  } catch (error) {
    let restored = true;
    written.reverse().forEach((entry) => {
      try {
        if (entry.original === null) removeRaw(entry);
        else writeRaw(entry, entry.original);
      } catch {
        restored = false;
      }
    });
    const quota = error && error.name === 'QuotaExceededError';
    const message = quota ? 'The page is out of storage space, so nothing was changed.' : String((error && error.message) || error);
    return fail(restored ? message : `${message} Some earlier writes in this batch could not be rolled back.`);
  }
}

function pageClearStorage(args) {
  if (location.origin !== args.origin) {
    return JSON.stringify({ ok: false, error: 'The inspected tab moved to another site, so nothing was cleared.' });
  }
  try {
    const store = window[args.storage];
    const entries = [];
    for (let i = 0; i < store.length; i += 1) entries.push([store.key(i), store.getItem(store.key(i))]);
    store.clear();
    return JSON.stringify({ ok: true, entries });
  } catch (error) {
    return JSON.stringify({ ok: false, error: String((error && error.message) || error) });
  }
}

/** Helper for the state functions: finds the object to explore. */
function pageResolveStateRoot(tokens) {
  const unwrap = (value, label) => {
    if (value && typeof value.getState === 'function') return { value: value.getState(), label: `${label}.getState()` };
    if (typeof Element === 'function' && value instanceof Element) return { value: JSON.parse(value.textContent), label };
    return { value, label };
  };

  if (tokens) {
    let owner;
    let value = window;
    let label = 'window';
    tokens.forEach((token) => {
      if (value === null || value === undefined) throw new Error(`${label} is ${value}`);
      if (token.call) {
        if (typeof value !== 'function') throw new Error(`${label} is not a function`);
        value = value.call(owner);
        label += '()';
      } else {
        owner = value;
        value = value[token.name];
        label += /^[A-Za-z_$][\w$]*$/.test(token.name) ? `.${token.name}` : `[${JSON.stringify(token.name)}]`;
      }
    });
    if (value === undefined || value === null) throw new Error(`${label} is ${value}`);
    return unwrap(value, label);
  }

  const store = window.store;
  if (store && typeof store.getStore === 'function') {
    const inner = store.getStore();
    if (inner && typeof inner.getState === 'function') return unwrap(inner, 'window.store.getStore()');
  }
  if (store && typeof store.getState === 'function') return unwrap(store, 'window.store');
  if (window.__REDUX_STORE__) return unwrap(window.__REDUX_STORE__, 'window.__REDUX_STORE__');
  if (window.__NEXT_DATA__) return unwrap(window.__NEXT_DATA__, 'window.__NEXT_DATA__');
  throw new Error('No Redux store or Next.js data was found on this page. Enter a global path to search instead.');
}

/** Helper for the state functions: JSON text for any value, including the ones JSON.stringify rejects. */
function pageSafeStringify(value, maxNodes, maxChars, indent) {
  let budget = maxNodes;
  let cut = false;
  const ancestors = [];
  const describe = (node) => {
    const name = Object.prototype.toString.call(node).slice(8, -1);
    return name === 'Object' ? '[Object]' : `[${name}]`;
  };
  const copy = (node) => {
    budget -= 1;
    if (node === null) return null;
    switch (typeof node) {
      case 'string':
        if (node.length <= maxChars) return node;
        cut = true;
        return `${node.slice(0, maxChars)}…`;
      case 'boolean':
        return node;
      case 'number':
        return Number.isFinite(node) ? node : String(node);
      case 'bigint':
        return `${node}n`;
      case 'undefined':
        return '[undefined]';
      case 'symbol':
        return node.toString();
      case 'function':
        return `[Function ${node.name || 'anonymous'}]`;
      default:
        break;
    }
    if (ancestors.includes(node)) return '[Circular]';
    if (budget < 0) {
      cut = true;
      return '[…]';
    }
    if (typeof Node === 'function' && node instanceof Node) return describe(node);
    if (node instanceof Date) return Number.isNaN(node.getTime()) ? 'Invalid Date' : node.toISOString();
    if (node instanceof RegExp) return String(node);
    if (node instanceof Error) return `[${node.name}: ${node.message}]`;
    ancestors.push(node);
    let output;
    if (node instanceof Map) {
      output = { '[Map]': Array.from(node.entries()).slice(0, 1000).map(([key, item]) => [copy(key), copy(item)]) };
    } else if (node instanceof Set) {
      output = { '[Set]': Array.from(node.values()).slice(0, 1000).map(copy) };
    } else if (Array.isArray(node)) {
      output = [];
      for (let i = 0; i < node.length; i += 1) {
        if (budget <= 0) {
          cut = true;
          output.push(`… ${node.length - i} more`);
          break;
        }
        output.push(copy(node[i]));
      }
    } else {
      output = Object.create(null);
      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i += 1) {
        if (budget <= 0) {
          cut = true;
          output['…'] = `${keys.length - i} more`;
          break;
        }
        try {
          output[keys[i]] = copy(node[keys[i]]);
        } catch {
          output[keys[i]] = '[Unreadable]';
        }
      }
    }
    ancestors.pop();
    return output;
  };
  let text;
  try {
    text = JSON.stringify(copy(value), null, indent);
  } catch {
    text = JSON.stringify(describe(value));
  }
  return { text: text.length > maxChars ? `${text.slice(0, maxChars)}…` : text, truncated: cut || text.length > maxChars };
}

function pageSearchState(args) {
  let root;
  try {
    root = pageResolveStateRoot(args.tokens);
  } catch (error) {
    return JSON.stringify({ ok: false, error: String((error && error.message) || error) });
  }

  const needle = args.exact ? args.term : args.term.toLowerCase();
  const matches = (text) => (args.exact ? text === needle : text.toLowerCase().includes(needle));
  const traversable = (value) => {
    if (value === null || typeof value !== 'object') return false;
    if (typeof Node === 'function' && value instanceof Node) return false;
    return !(value !== window && value.window === value);
  };
  const pathOf = (item) => {
    const segs = [];
    for (let cursor = item; cursor.parent; cursor = cursor.parent) segs.push(cursor.key);
    return segs.reverse();
  };

  const hits = [];
  const visited = new WeakSet();
  const queue = [];
  const deadline = Date.now() + 5000;
  let stopped = '';
  let scanned = 0;
  if (traversable(root.value)) {
    visited.add(root.value);
    queue.push({ node: root.value, parent: null, key: null, depth: 0 });
  }

  // Breadth-first, so the first path reported for a shared object is its shortest one.
  for (let head = 0; head < queue.length && !stopped; head += 1) {
    const item = queue[head];
    const isArray = Array.isArray(item.node);
    const keys = Object.keys(item.node);
    for (let i = 0; i < keys.length; i += 1) {
      scanned += 1;
      if (scanned % 2048 === 0 && Date.now() > deadline) {
        stopped = 'time';
        break;
      }
      const key = keys[i];
      let value;
      let kind;
      try {
        value = item.node[key];
        kind = typeof value;
      } catch {
        continue;
      }
      const keyHit = args.match !== 'values' && !isArray && matches(key);
      const primitive = value === null || (kind !== 'object' && kind !== 'function');
      const valueHit = args.match !== 'keys' && primitive && matches(String(value));
      const child = { node: value, parent: item, key, depth: item.depth + 1 };
      if (keyHit || valueHit) {
        hits.push({
          matchType: keyHit && valueHit ? 'key + value' : keyHit ? 'key' : 'value',
          key,
          segs: pathOf(child),
          type: value === null ? 'null' : Array.isArray(value) ? 'array' : kind,
          preview: pageSafeStringify(value, 24, 160, 0).text
        });
        if (hits.length >= args.maxResults) {
          stopped = 'results';
          break;
        }
      }
      try {
        if (child.depth < args.maxDepth && traversable(value) && !visited.has(value)) {
          visited.add(value);
          queue.push(child);
        }
      } catch {
        continue;
      }
    }
  }
  return JSON.stringify({ ok: true, label: root.label, rootType: typeof root.value, hits, scanned, stopped });
}

function pageReadStateValue(args) {
  try {
    let value = pageResolveStateRoot(args.tokens).value;
    args.segs.forEach((seg) => {
      value = value[seg];
    });
    const result = pageSafeStringify(value, 50000, 1000000, 2);
    return JSON.stringify({ ok: true, text: result.text, truncated: result.truncated });
  } catch {
    return JSON.stringify({ ok: false, error: 'This value is no longer in the page state. Search again to refresh.' });
  }
}

/**
 * Runs one of the functions above in the inspected tab. Arguments travel as a
 * JSON string literal that the page parses, so no user text is ever code.
 * This is the only way into the page, so it refuses to run before the user agrees.
 */
function evalInPage(fn, args = {}, helpers = []) {
  if (!state.consented) return Promise.reject(new Error('Agree to the privacy notice first.'));
  const literal = JSON.stringify(JSON.stringify(args)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const source = `(() => { ${helpers.map(String).join('\n')}\nreturn (${String(fn)})(JSON.parse(${literal})); })()`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The inspected tab did not respond. It may be paused in the debugger.')),
      EVAL_TIMEOUT_MS
    );
    chrome.devtools.inspectedWindow.eval(source, (result, exceptionInfo) => {
      clearTimeout(timer);
      if (exceptionInfo && (exceptionInfo.isError || exceptionInfo.isException)) {
        reject(new Error(exceptionInfo.isException ? String(exceptionInfo.value) : 'Chrome does not allow extensions to inspect this page.'));
        return;
      }
      try {
        resolve(JSON.parse(result));
      } catch {
        reject(new Error('The inspected tab returned an unreadable result.'));
      }
    });
  });
}

/* ---------- 4. Extension storage and state ---------- */

const DEFAULT_UI = {
  theme: null,
  sidebarWidth: SIDEBAR_DEFAULT,
  sidebarCollapsed: false,
  inspectorHeight: null,
  layout: 'auto',
  drawerTab: 'audit',
  autoReload: false,
  selectedPresetId: null
};

const state = {
  page: { host: '', hostname: '', origin: '', reachable: false, error: '' },
  consented: false,
  profiles: [],
  presets: [],
  audit: [],
  ui: { ...DEFAULT_UI },

  activeProfile: null,
  sourceData: new Map(),
  flags: [],
  flagById: new Map(),
  flagByPath: new Map(),
  syncedAt: null,

  query: '',
  filter: 'all',
  scope: 'all',
  filtered: [],
  renderLimit: BATCH_SIZE,
  sticky: new Set(),
  selectedId: null,

  editorFlagId: null,
  editorBaseline: '',
  drafts: new Map(),
  drawerMax: false,
  drawerAutoMax: false,

  presetDraft: null,
  presetRowLimit: PRESET_ROW_BATCH,

  search: { tokens: null, label: '', groups: [], collapsed: new Set(), filter: '', seq: 0 },

  setup: {
    open: false,
    auto: false,
    touched: false,
    staged: [],
    editingId: null,
    loadedId: null,
    dismissedHost: null,
    storage: 'localStorage',
    scan: null
  },

  // Undo data for a full storage clear can contain session tokens, so it is never written to disk.
  volatileUndo: new Map()
};

function storageGet(defaults) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(defaults, (items) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(items);
    });
  });
}

/** Every write is stamped, so onChanged can tell this panel's own writes from another window's. */
const INSTANCE_ID = uid();
let writeCount = 0;

function storageSet(items) {
  writeCount += 1;
  const lastWriter = { id: INSTANCE_ID, count: writeCount };
  return new Promise((resolve) => {
    chrome.storage.local.set({ ...items, lastWriter }, () => {
      const failure = chrome.runtime.lastError;
      if (failure) toast(`Could not save FlagLens settings: ${failure.message}`, 'error');
      resolve(!failure);
    });
  });
}

function saveUi(patch) {
  Object.assign(state.ui, patch);
  return storageSet({ ui: state.ui });
}

function savePresets() {
  return storageSet({ presets: state.presets });
}

function saveProfiles() {
  return storageSet({ domainProfiles: state.profiles });
}

function cleanCookieAttribute(value) {
  return typeof value === 'string' ? value.split(';')[0].replace(/[\s\u0000-\u001f]/g, '') : '';
}

/** Validates a source from the form, the scanner, storage or an imported file. Returns null if unusable. */
function normalizeSource(input) {
  if (!isPlainObject(input)) return null;
  const { storage, mode } = input;
  if (!STORAGE_TYPES.includes(storage) || !SOURCE_MODES.includes(mode)) return null;
  let key = typeof input.key === 'string' ? input.key : '';
  if (storage === 'cookie') key = key.trim();
  if (mode === 'prefix' && key.length > 1 && key.endsWith('*')) key = key.slice(0, -1);
  if (!key || (storage === 'cookie' && /[;=\s]/.test(key))) return null;

  const subPath = mode === 'json' && typeof input.subPath === 'string' ? input.subPath.trim().replace(/^\.+|\.+$/g, '') : '';
  const alias = (typeof input.alias === 'string' && input.alias.trim()) || defaultAlias(mode, key, subPath);
  const source = { id: typeof input.id === 'string' && input.id ? input.id : uid(), storage, mode, key, subPath, alias };
  source.cookiePath = storage === 'cookie' ? cleanCookieAttribute(input.cookiePath) || '/' : '';
  source.cookieDomain = storage === 'cookie' ? cleanCookieAttribute(input.cookieDomain) : '';
  source.urlEncoded = storage === 'cookie' ? input.urlEncoded !== false : false;
  return source;
}

function defaultAlias(mode, key, subPath) {
  if (mode === 'prefix') return key === '*' ? 'All' : key.replace(/[_.-]+$/, '') || key;
  if (mode === 'json' && subPath) return subPath.split('.').pop();
  return key;
}

function normalizeProfile(input) {
  if (!isPlainObject(input) || !Array.isArray(input.sources)) return null;
  const pattern = normalizePattern(input.pattern);
  if (!pattern) return null;
  const sources = [];
  for (const raw of input.sources) {
    const source = normalizeSource(raw);
    if (!source) continue;
    if (sources.some((item) => item.id === source.id)) source.id = uid();
    sources.push({ ...source, alias: uniqueAlias(source.alias, sources) });
  }
  return {
    id: typeof input.id === 'string' && input.id ? input.id : uid(),
    pattern,
    updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now(),
    sources
  };
}

function normalizePreset(input) {
  if (!isPlainObject(input) || !isPlainObject(input.values)) return null;
  return {
    id: typeof input.id === 'string' && input.id ? input.id : uid(),
    name: (typeof input.name === 'string' && input.name.trim()) || 'Untitled preset',
    updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now(),
    values: input.values
  };
}

function uniqueAlias(alias, sources, ignoreId) {
  const taken = new Set(sources.filter((source) => source.id !== ignoreId).map((source) => source.alias));
  if (!taken.has(alias)) return alias;
  let suffix = 2;
  while (taken.has(`${alias}_${suffix}`)) suffix += 1;
  return `${alias}_${suffix}`;
}

/* ---------- 5. Domain matching ---------- */

// Second-level labels that act as registries under two-letter country domains.
const GENERIC_SECOND_LEVELS = new Set(['co', 'com', 'org', 'net', 'edu', 'gov', 'ac', 'mil']);
const COUNTRY_SECOND_LEVELS = {
  ar: ['gob'], at: ['or', 'gv'], au: ['id', 'asn'], br: ['art', 'blog', 'eco', 'ind', 'jus', 'leg'],
  es: ['gob', 'nom'], hu: ['info'], id: ['go', 'or', 'sch', 'web', 'my'], il: ['muni', 'k12', 'idf'],
  in: ['firm', 'gen', 'ind', 'nic', 'res'], jp: ['ad', 'ed', 'go', 'gr', 'lg', 'ne', 'or'],
  kr: ['go', 'ne', 'or', 'pe', 're'], mx: ['gob'], nz: ['geek', 'gen', 'govt', 'iwi', 'kiwi', 'maori', 'school'],
  pe: ['gob', 'nom'], pl: ['info', 'biz', 'waw'], th: ['go', 'in', 'or', 'mi'], tr: ['bel', 'gen', 'k12', 'web'],
  tw: ['game', 'club', 'idv'], uk: ['ltd', 'me', 'nhs', 'plc', 'police', 'sch'], za: ['law', 'nom', 'school', 'web']
};
// Shared hosting suffixes, where *.suffix would match other people's sites.
const SHARED_SUFFIXES = [
  'github.io', 'gitlab.io', 'pages.dev', 'workers.dev', 'vercel.app', 'netlify.app', 'herokuapp.com', 'web.app',
  'firebaseapp.com', 'azurewebsites.net', 'azurestaticapps.net', 'cloudfront.net', 'onrender.com', 'fly.dev',
  'ngrok.io', 'ngrok.app', 'ngrok-free.app', 'surge.sh', 'blogspot.com', 'myshopify.com', 'amplifyapp.com'
];

/** Registrable domain for a hostname, or '' when a wildcard makes no sense (IPs, localhost). */
function getRootDomain(hostname) {
  if (!hostname || hostname.startsWith('[') || /^\d+(\.\d+){3}$/.test(hostname)) return '';
  const labels = hostname.split('.').filter(Boolean);
  if (labels.length < 2) return '';
  const suffix = SHARED_SUFFIXES.find((item) => hostname === item || hostname.endsWith(`.${item}`));
  let keep = suffix ? suffix.split('.').length + 1 : 2;
  if (!suffix && labels.length > 2) {
    const country = labels[labels.length - 1];
    const second = labels[labels.length - 2];
    const isRegistry = country.length === 2
      && (GENERIC_SECOND_LEVELS.has(second) || (COUNTRY_SECOND_LEVELS[country] || []).includes(second));
    if (isRegistry) keep = 3;
  }
  return labels.slice(-keep).join('.');
}

/** Canonical form of a domain rule, or '' if it is not one we can match. Accepts pasted URLs. */
function normalizePattern(input) {
  if (typeof input !== 'string') return '';
  const text = input.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '');
  if (text === '*') return '*';
  const match = /^(\[[0-9a-f:.]+\]|[^:[\]\s]+)(?::(\d{1,5}|\*))?$/.exec(text);
  if (!match) return '';
  const name = match[1];
  const valid = name.startsWith('[') || /^(\*\.)?[^*.]+(\.[^*.]+)*$/.test(name);
  return valid ? text : '';
}

/** 0 means no match. Exact host:port wins, then hostname, hostname:*, *.domain (longest first), then *. */
function scorePattern(pattern, page) {
  if (pattern === '*') return 1;
  const match = /^(\[[^\]]+\]|[^:]+)(?::(\d+|\*))?$/.exec(pattern);
  if (!match) return 0;
  const [, name, port] = match;
  const pagePort = page.host.slice(page.hostname.length + 1);
  if (name.startsWith('*.')) {
    const base = name.slice(2);
    if (page.hostname !== base && !page.hostname.endsWith(`.${base}`)) return 0;
    if (port && port !== '*' && port !== pagePort) return 0;
    return 100 + Math.min(base.length, 253) + (port && port !== '*' ? 0.5 : 0);
  }
  if (name !== page.hostname) return 0;
  if (port === '*') return 800;
  if (port) return port === pagePort ? 1000 : 0;
  return pagePort ? 900 : 1000;
}

function matchProfile(page) {
  let best = null;
  let bestScore = 0;
  for (const profile of state.profiles) {
    const score = scorePattern(profile.pattern, page);
    if (score > bestScore) {
      best = profile;
      bestScore = score;
    }
  }
  return best;
}

/* ---------- 6. Storage adapters: reading, flattening, routing ---------- */

const TOGGLE_LOOKUP = new Map();
for (const [on, off] of [[true, false], ['Y', 'N'], ['y', 'n'], ['true', 'false'], ['TRUE', 'FALSE'], ['ON', 'OFF'], ['on', 'off']]) {
  TOGGLE_LOOKUP.set(on, { on: true, flipped: off });
  TOGGLE_LOOKUP.set(off, { on: false, flipped: on });
}

/** Returns { on, flipped } for boolean-like values, with `flipped` in the same representation. */
function classifyToggle(value) {
  const boxed = Array.isArray(value) && value.length === 1;
  const hit = TOGGLE_LOOKUP.get(boxed ? value[0] : value);
  if (!hit) return null;
  return { on: hit.on, flipped: boxed ? [hit.flipped] : hit.flipped };
}

/** Types a standalone storage string, but only when writing the typed value back gives the same text. */
function smartParse(text) {
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null') return null;
  // The round trip keeps "01234", "1.50" and 20-digit IDs as strings.
  if (/^-?\d/.test(text) && String(Number(text)) === text) return Number(text);
  if (/^\s*[{["]/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function decodeRaw(raw, source) {
  if (source.storage !== 'cookie' || source.urlEncoded === false) return raw;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Finds the key segments a dotted path refers to, allowing for keys that contain dots themselves. */
function resolveSegments(root, dotted) {
  if (!dotted) return [];
  const tokens = dotted.split('.');
  const walk = (node, start) => {
    if (start === tokens.length) return [];
    if (!isPlainObject(node)) return null;
    for (let end = start + 1; end <= tokens.length; end += 1) {
      const name = tokens.slice(start, end).join('.');
      if (!hasOwn(node, name)) continue;
      const rest = walk(node[name], end);
      if (rest) return [name, ...rest];
    }
    return null;
  };
  return walk(root, 0);
}

function valueAt(root, segs) {
  return segs.reduce((node, seg) => (isPlainObject(node) && hasOwn(node, seg) ? node[seg] : undefined), root);
}

/** Segments for a path that may not exist yet: reuse the deepest existing parent, then split on dots. */
function segmentsForWrite(root, dotted) {
  const tokens = dotted.split('.');
  for (let cut = tokens.length; cut > 0; cut -= 1) {
    const segs = resolveSegments(root, tokens.slice(0, cut).join('.'));
    if (segs && (cut === tokens.length || isPlainObject(valueAt(root, segs)))) return [...segs, ...tokens.slice(cut)];
  }
  return tokens;
}

function visitLeaves(node, segs, visit) {
  const keys = isPlainObject(node) ? Object.keys(node) : [];
  if (!keys.length) {
    visit(segs, node);
    return;
  }
  for (const key of keys) visitLeaves(node[key], [...segs, key], visit);
}

function makeFlag(source, key, segs, relPath, value) {
  const path = relPath ? `${source.alias}.${relPath}` : source.alias;
  const preview = previewValue(value);
  return {
    id: JSON.stringify([source.id, key, ...segs]),
    source,
    key,
    segs,
    relPath,
    path,
    value,
    toggle: classifyToggle(value),
    preview,
    haystack: `${path}\n${preview}`.toLowerCase()
  };
}

/** Turns raw entries for one source into flags, plus the status shown in the UI. */
function harvestSource(source, entries, error) {
  const data = { status: 'ok', message: '', root: undefined, subSegs: source.subPath ? source.subPath.split('.') : [], count: 0 };
  const flags = [];
  if (error) return { flags, data: { ...data, status: 'error', message: error } };

  if (source.mode === 'json') {
    const raw = entries.get(source.key);
    if (raw === undefined) return { flags, data: { ...data, status: 'missing', message: 'Key not found' } };
    try {
      data.root = JSON.parse(decodeRaw(raw, source));
    } catch {
      return { flags, data: { ...data, status: 'invalid', message: 'Value is not valid JSON' } };
    }
    const subSegs = resolveSegments(data.root, source.subPath);
    if (!subSegs) {
      data.subSegs = segmentsForWrite(data.root, source.subPath);
      return { flags, data: { ...data, status: 'missing', message: 'Sub-path not found' } };
    }
    data.subSegs = subSegs;
    visitLeaves(valueAt(data.root, subSegs), [], (rel, value) => {
      flags.push(makeFlag(source, source.key, [...subSegs, ...rel], rel.join('.'), value));
    });
  } else if (source.mode === 'single') {
    const raw = entries.get(source.key);
    if (raw === undefined) return { flags, data: { ...data, status: 'missing', message: 'Key not found' } };
    flags.push(makeFlag(source, source.key, [], '', smartParse(decodeRaw(raw, source))));
  } else {
    for (const [name, raw] of entries) {
      if (source.key === '*' || name.startsWith(source.key)) {
        flags.push(makeFlag(source, name, [], name, smartParse(decodeRaw(raw, source))));
      }
    }
    if (!flags.length) return { flags, data: { ...data, status: 'missing', message: 'No matching keys' } };
  }

  flags.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  data.count = flags.length;
  return { flags, data };
}

async function readSources(sources) {
  const requests = STORAGE_TYPES.map((storage) => {
    const own = sources.filter((source) => source.storage === storage);
    return {
      storage,
      keys: own.filter((source) => source.mode !== 'prefix').map((source) => source.key),
      prefixes: own.filter((source) => source.mode === 'prefix').map((source) => (source.key === '*' ? '' : source.key))
    };
  }).filter((request) => request.keys.length || request.prefixes.length);

  const result = await evalInPage(pageReadStorage, { requests });
  const stores = {};
  for (const [storage, entries] of Object.entries(result.stores)) {
    stores[storage] = new Map();
    // For duplicate cookie names the browser lists the most specific path first, so the first one wins.
    for (const [name, raw] of entries) if (!stores[storage].has(name)) stores[storage].set(name, raw);
  }
  return { host: result.host, harvests: sources.map((source) => harvestSource(source, stores[source.storage], result.errors[source.storage])) };
}

/** The part of a mutation that says where to write. */
function targetOf(source, key, segs) {
  return {
    storage: source.storage,
    mode: source.mode,
    key,
    segs,
    cookiePath: source.cookiePath,
    cookieDomain: source.cookieDomain,
    urlEncoded: source.urlEncoded
  };
}

/** Write target for a flag path inside one source. Returns { target } or { error }. */
function routeWithin(source, rest) {
  if (source.mode === 'single') {
    return rest ? { error: `“${source.alias}” is a single key and has no sub-paths` } : { target: targetOf(source, source.key, []) };
  }
  if (!rest) return { error: 'Add a flag path after the alias' };
  if (source.mode === 'prefix') {
    if (source.key !== '*' && !rest.startsWith(source.key)) return { error: `Key must start with “${source.key}”` };
    if (source.storage === 'cookie' && /[;=\s]/.test(rest)) return { error: 'Cookie names cannot contain spaces, “;” or “=”' };
    return { target: targetOf(source, rest, []) };
  }
  if (rest.split('.').some((part) => !part)) return { error: 'Path has an empty segment' };
  const data = state.sourceData.get(source.id);
  const branch = data ? valueAt(data.root, data.subSegs) : undefined;
  return { target: targetOf(source, source.key, [...(data ? data.subSegs : []), ...segmentsForWrite(branch, rest)]) };
}

/** Maps "<alias>.<flagPath>" to a write target. Returns { target } or { error }. */
function routePath(path) {
  const existing = state.flagByPath.get(path);
  if (existing) return { target: targetOf(existing.source, existing.key, existing.segs) };
  const sources = state.activeProfile ? state.activeProfile.sources : [];
  const source = sources
    .filter((item) => path === item.alias || path.startsWith(`${item.alias}.`))
    .sort((a, b) => b.alias.length - a.alias.length)[0];
  if (!source) return { error: 'No source with this alias' };
  return routeWithin(source, path.slice(source.alias.length + 1));
}

/* ---------- 7. Mutations and audit entries ---------- */

let mutationQueue = Promise.resolve();

/** Runs writes one at a time, so quick repeated toggles always start from the latest value. */
function enqueue(task) {
  const run = mutationQueue.then(task).catch(async (error) => {
    toast(error.message, 'error');
    // The page may have moved on, for example to one extensions cannot inspect. Show what is really there.
    await syncFlags();
    return null;
  });
  mutationQueue = run;
  return run;
}

/**
 * Writes a batch to the page, records it in the audit log and refreshes the panel.
 * Each item is { path, mutation }. Must be called from inside enqueue().
 */
async function commitDynamicMutations(items, { action, label = '', reload = false } = {}) {
  const page = state.page;
  const result = await evalInPage(pageCommitMutations, {
    origin: page.origin,
    host: page.host,
    mutations: items.map((item) => item.mutation)
  });
  if (!result.ok) {
    if (result.code === 'NAVIGATED') scheduleSync();
    throw new Error(result.error);
  }

  const changes = [];
  items.forEach((item, index) => {
    if (result.changes[index].changed) changes.push(describeChange(item, result.changes[index]));
  });
  if (!changes.length) {
    await syncFlags();
    return { changes };
  }

  const entry = {
    id: uid(),
    ts: Date.now(),
    action,
    label: label || (changes.length === 1 ? changes[0].path : plural(changes.length, 'flag')),
    origin: page.origin,
    host: page.host,
    changes
  };
  await recordAudit(entry);

  if (reload) {
    reloadInspectedTab();
  } else {
    setDirty(true);
    await syncFlags({ pulsePaths: new Set(changes.map((change) => change.path)) });
  }
  return { changes, entry };
}

function describeChange({ path, mutation }, outcome) {
  const { op, value, raw } = mutation;
  const target = targetOf(mutation, mutation.key, mutation.segs);
  const readRaw = (text) => (target.mode === 'json' ? parseEditorText(decodeRaw(text, target)).value : smartParse(decodeRaw(text, target)));
  const change = { path, ...target, prevExists: outcome.prevExists, newExists: op === 'set' };
  if (outcome.prevExists) {
    if (typeof outcome.prevRaw === 'string') {
      change.prevRaw = outcome.prevRaw;
      change.prevValue = readRaw(outcome.prevRaw);
    } else {
      change.prevValue = outcome.prevValue;
    }
  } else {
    change.createdAt = outcome.createdAt;
    change.rootCreated = outcome.rootCreated;
  }
  if (op === 'set') change.newValue = typeof raw === 'string' ? readRaw(raw) : value;
  return change;
}

function undoMutation(change) {
  const target = targetOf(change, change.key, change.segs);
  if (!change.prevExists) {
    return { ...target, op: 'delete', prune: { createdAt: change.createdAt, rootCreated: change.rootCreated } };
  }
  return typeof change.prevRaw === 'string'
    ? { ...target, op: 'set', raw: change.prevRaw }
    : { ...target, op: 'set', value: change.prevValue };
}

/** Entries that are sensitive, or too large to keep on disk, hold their undo data in memory only. */
async function recordAudit(entry, { volatile = false } = {}) {
  let stored = entry;
  if (volatile || JSON.stringify(entry).length > AUDIT_ENTRY_MAX_CHARS) {
    state.volatileUndo.set(entry.id, entry.changes);
    stored = { ...entry, changes: [], volatile: true, storages: [...new Set(entry.changes.map((change) => change.storage))] };
  }
  state.audit = [stored, ...state.audit].slice(0, AUDIT_LIMIT);
  renderAudit();
  await storageSet({ auditLog: state.audit });
}

function undoAudit(entryId) {
  return enqueue(async () => {
    const entry = state.audit.find((item) => item.id === entryId);
    if (!entry || entry.undone) return;
    const changes = state.volatileUndo.get(entry.id) || entry.changes;
    if (!changes.length) throw new Error('The data needed to undo this change is no longer available.');
    if (entry.origin !== state.page.origin) throw new Error(`Open ${entry.host || entry.origin} in this tab to undo this change.`);
    const items = [...changes].reverse().map((change) => ({ path: change.path, mutation: undoMutation(change) }));
    const result = await commitDynamicMutations(items, { action: 'revert', label: entry.label });
    state.audit = state.audit.map((item) => (item.id === entryId ? { ...item, undone: true } : item));
    state.volatileUndo.delete(entry.id);
    renderAudit();
    await storageSet({ auditLog: state.audit });
    toast(result.changes.length ? `Undid ${entry.action}: ${entry.label}` : 'Storage already matches the earlier value', 'success');
  });
}

function flipFlag(flagId) {
  return enqueue(async () => {
    const flag = state.flagById.get(flagId);
    if (!flag || !flag.toggle) return;
    state.drafts.delete(flag.id);
    if (state.editorFlagId === flag.id) state.editorFlagId = null;
    state.sticky.add(flag.id);
    await commitDynamicMutations(
      [{ path: flag.path, mutation: { ...targetOf(flag.source, flag.key, flag.segs), op: 'set', value: flag.toggle.flipped } }],
      { action: 'toggle' }
    );
  });
}

function commitEditor() {
  const flag = state.flagById.get(state.selectedId);
  if (!flag) return Promise.resolve();
  const text = dom.editorBox.value;
  state.sticky.add(flag.id);
  return enqueue(async () => {
    const result = await commitDynamicMutations(
      [{ path: flag.path, mutation: { ...targetOf(flag.source, flag.key, flag.segs), op: 'set', value: parseEditorText(text).value } }],
      { action: 'update' }
    );
    if (state.drafts.get(flag.id) === text) state.drafts.delete(flag.id);
    if (state.selectedId === flag.id && dom.editorBox.value === text) state.editorBaseline = text;
    renderInspector();
    toast(result.changes.length ? `Saved ${flag.path}` : 'No change to save', result.changes.length ? 'success' : 'info');
  });
}

async function deleteSelectedFlag() {
  const flag = state.flagById.get(state.selectedId);
  if (!flag) return;
  const confirmed = await confirmAction({
    title: 'Delete this flag?',
    text: `This removes it from ${STORAGE_LABELS[flag.source.storage]} on ${state.page.host || 'this page'}. You can undo it from the Audit Log.`,
    items: [flag.path],
    confirmLabel: 'Delete Flag'
  });
  if (!confirmed) return;
  await enqueue(async () => {
    await commitDynamicMutations(
      [{ path: flag.path, mutation: { ...targetOf(flag.source, flag.key, flag.segs), op: 'delete' } }],
      { action: 'delete' }
    );
    state.drafts.delete(flag.id);
    toast(`Deleted ${flag.path}`, 'success');
  });
}

function applyPreset(presetId) {
  return enqueue(async () => {
    const preset = state.presets.find((item) => item.id === presetId);
    if (!preset) return;
    if (!state.activeProfile) throw new Error('Configure flag sources for this site before applying a preset.');
    const items = [];
    const skipped = [];
    for (const [path, value] of Object.entries(preset.values)) {
      const route = routePath(path);
      if (route.target) items.push({ path, mutation: { ...route.target, op: 'set', value } });
      else skipped.push(`${path}: ${route.error}`);
    }
    if (!items.length) {
      throw new Error(skipped.length ? `Nothing applied. ${skipped[0]}.` : 'This preset has no flags yet.');
    }
    const result = await commitDynamicMutations(items, { action: 'preset', label: preset.name, reload: state.ui.autoReload });
    const summary = result.changes.length ? `Applied “${preset.name}”: ${plural(result.changes.length, 'flag')} changed` : `“${preset.name}” already matches`;
    if (skipped.length) toast(`${summary}. Skipped ${plural(skipped.length, 'flag')}. ${skipped[0]}.`, 'warn');
    else toast(summary, 'success');
  });
}

/* ---------- 8. Sidebar ---------- */

const rowCache = new Map();
const pendingPulse = new Set();

function isCompactScope() {
  return state.scope !== 'all';
}

function matchesChip(flag, filter) {
  if (filter === 'on') return Boolean(flag.toggle && flag.toggle.on);
  if (filter === 'off') return Boolean(flag.toggle && !flag.toggle.on);
  if (filter === 'other') return !flag.toggle;
  return true;
}

/** Recomputes the visible flags. Scroll position is kept unless the user changed the filter itself. */
function applyFilter({ resetScroll = false } = {}) {
  if (resetScroll) {
    state.sticky.clear();
    state.renderLimit = BATCH_SIZE;
  }
  const tokens = state.query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = state.flags.filter(
    (flag) => (state.scope === 'all' || flag.source.id === state.scope) && tokens.every((token) => flag.haystack.includes(token))
  );
  const counts = { all: matching.length, on: 0, off: 0, other: 0 };
  for (const flag of matching) counts[flag.toggle ? (flag.toggle.on ? 'on' : 'off') : 'other'] += 1;

  // A flag the user just toggled stays put even if it no longer fits the ON/OFF filter.
  const visible = new Set(matching.filter((flag) => matchesChip(flag, state.filter)));
  state.filtered = state.sticky.size || state.filter !== 'all'
    ? state.flags.filter((flag) => visible.has(flag) || (state.sticky.has(flag.id) && (state.scope === 'all' || flag.source.id === state.scope)))
    : matching;

  for (const chip of dom.filterChips.children) {
    chip.setAttribute('aria-pressed', String(chip.dataset.filter === state.filter));
    chip.querySelector('[data-count]').textContent = counts[chip.dataset.filter].toLocaleString();
  }
  dom.clearSearchBtn.hidden = !dom.keyInput.value;
  renderFlagRows();
  if (resetScroll) dom.flagList.scrollTop = 0;
}

function buildFlagRow(flag, compact) {
  const pill = flag.toggle && el('button', {
    type: 'button',
    class: 'pill',
    tabindex: '-1',
    'aria-pressed': flag.toggle.on,
    'aria-label': `${flag.path} is ${flag.toggle.on ? 'on' : 'off'}. Flip`,
    text: flag.toggle.on ? 'ON' : 'OFF'
  });
  const shownPath = compact ? flag.relPath || flag.key : flag.path;
  const main = compact
    ? el('div', { class: 'flag-main' },
      el('span', { class: 'flag-path', text: shownPath }),
      el('span', { class: 'flag-value', text: flag.preview }))
    : el('div', { class: 'flag-main' },
      el('div', { class: 'flag-path', text: shownPath }),
      el('div', { class: 'flag-meta' },
        el('span', { class: `tag ${flag.source.storage}`, text: `[${STORAGE_TAGS[flag.source.storage]}]` }),
        el('span', { class: 'badge', text: flag.source.alias }),
        el('span', { class: 'flag-value', text: flag.preview })));
  return el('div', {
    class: `flag-row${compact ? ' compact' : ''}`,
    role: 'option',
    'aria-selected': false,
    title: `${flag.path}\n${truncate(flag.preview, 300)}`,
    dataset: { id: flag.id }
  }, main, pill);
}

/** Renders the first `renderLimit` rows, reusing every row whose content did not change. */
function renderFlagRows() {
  const { flagList } = dom;
  const compact = isCompactScope();
  const count = Math.min(state.filtered.length, state.renderLimit);
  const scrollTop = flagList.scrollTop;
  const nodes = [];
  const live = new Set();

  for (let index = 0; index < count; index += 1) {
    const flag = state.filtered[index];
    const signature = `${compact}|${flag.path}|${flag.source.storage}|${flag.toggle ? flag.toggle.on : ''}|${flag.preview}`;
    let cached = rowCache.get(flag.id);
    if (!cached || cached.signature !== signature) {
      cached = { signature, node: buildFlagRow(flag, compact) };
      rowCache.set(flag.id, cached);
    }
    cached.node.id = `flagOption${index}`;
    cached.node.setAttribute('aria-setsize', String(state.filtered.length));
    cached.node.setAttribute('aria-posinset', String(index + 1));
    if (pendingPulse.has(flag.path)) pulseRow(cached.node);
    nodes.push(cached.node);
    live.add(flag.id);
  }
  pendingPulse.clear();
  for (const id of rowCache.keys()) if (!live.has(id)) rowCache.delete(id);

  const unchanged = flagList.children.length === nodes.length && nodes.every((node, index) => flagList.children[index] === node);
  if (!unchanged) {
    flagList.replaceChildren(...nodes);
    flagList.scrollTop = scrollTop;
  }
  markSelectedRow();
  renderListStatus();
}

function pulseRow(node) {
  node.classList.remove('pulse');
  // Reading layout restarts the animation when the same row is toggled twice in a row.
  void node.offsetWidth;
  node.classList.add('pulse');
  node.addEventListener('animationend', () => node.classList.remove('pulse'), { once: true });
}

function appendNextBatch() {
  if (dom.flagList.children.length >= state.filtered.length) return;
  state.renderLimit = dom.flagList.children.length + BATCH_SIZE;
  renderFlagRows();
}

function markSelectedRow() {
  let activeId = '';
  for (const node of dom.flagList.querySelectorAll('[aria-selected="true"]')) node.setAttribute('aria-selected', 'false');
  const cached = state.selectedId && rowCache.get(state.selectedId);
  if (cached) {
    cached.node.setAttribute('aria-selected', 'true');
    activeId = cached.node.id;
  }
  for (const target of [dom.flagList, dom.keyInput]) {
    if (activeId) target.setAttribute('aria-activedescendant', activeId);
    else target.removeAttribute('aria-activedescendant');
  }
}

function renderListStatus() {
  const total = state.flags.length;
  const shown = state.filtered.length;
  dom.flagList.hidden = shown === 0;
  dom.listEmpty.hidden = shown > 0;
  dom.listStatus.textContent = shown
    ? `${shown === total ? plural(total, 'flag') : `${shown.toLocaleString()} of ${plural(total, 'flag')}`}${state.syncedAt ? ` · synced ${new Date(state.syncedAt).toLocaleTimeString()}` : ''}`
    : '';
  if (shown) return;

  let text;
  let button = '';
  if (!state.page.reachable) {
    text = state.page.error || 'Connecting to the inspected tab…';
    button = state.page.error ? 'Try Again' : '';
  } else if (!state.activeProfile) {
    text = `No flag sources are configured for ${state.page.host || 'this page'}.`;
    button = '🎯 First-Time Setup';
  } else if (total) {
    text = 'No flags match this filter.';
    button = 'Clear Filters';
  } else {
    text = 'The configured sources are empty on this page. The site may not have written its flags yet.';
    button = '⚙ Sources';
  }
  dom.listEmptyText.textContent = text;
  dom.listEmptyBtn.textContent = button;
  dom.listEmptyBtn.hidden = !button;
}

function handleEmptyAction() {
  if (!state.page.reachable) syncFlags();
  else if (state.activeProfile && state.flags.length) clearFilters();
  else openSetup();
}

function clearFilters() {
  dom.keyInput.value = '';
  state.query = '';
  state.filter = 'all';
  state.scope = 'all';
  dom.scopeSelect.value = 'all';
  applyFilter({ resetScroll: true });
}

function renderScopeOptions() {
  const sources = state.activeProfile ? state.activeProfile.sources : [];
  if (state.scope !== 'all' && !sources.some((source) => source.id === state.scope)) state.scope = 'all';
  dom.scopeSelect.replaceChildren(
    el('option', { value: 'all', text: 'All Configured Sources' }),
    ...sources.map((source) => {
      const data = state.sourceData.get(source.id);
      return el('option', { value: source.id, text: `[${STORAGE_TAGS[source.storage]}] ${source.alias} (${data ? data.count.toLocaleString() : 0})` });
    })
  );
  dom.scopeSelect.value = state.scope;
  dom.scopeSelect.disabled = !sources.length;
}

function selectFlag(flagId, { keepDrawer = false } = {}) {
  state.selectedId = flagId;
  if (state.drawerAutoMax && !keepDrawer) setDrawerMax(false);
  markSelectedRow();
  renderInspector();
}

function moveSelection(step) {
  if (!state.filtered.length) return;
  const current = state.filtered.findIndex((flag) => flag.id === state.selectedId);
  const next = current < 0 ? (step > 0 ? 0 : state.filtered.length - 1) : clamp(current + step, 0, state.filtered.length - 1);
  revealFlag(state.filtered[next].id);
}

function revealFlag(flagId) {
  const index = state.filtered.findIndex((flag) => flag.id === flagId);
  if (index < 0) return;
  if (index >= dom.flagList.children.length) {
    state.renderLimit = Math.ceil((index + 1) / BATCH_SIZE) * BATCH_SIZE;
    renderFlagRows();
  }
  selectFlag(flagId);
  // scrollIntoView would also scroll DevTools' own frame around this panel, so move only the list.
  const list = dom.flagList.getBoundingClientRect();
  const row = dom.flagList.children[index].getBoundingClientRect();
  if (row.top < list.top) dom.flagList.scrollTop -= list.top - row.top;
  else if (row.bottom > list.bottom) dom.flagList.scrollTop += row.bottom - list.bottom;
}

/* ---------- 9. Inspector ---------- */

function describeSource(source, key = source.key, segs = []) {
  const target = `${source.storage === 'cookie' ? 'document.cookie' : source.storage}[${JSON.stringify(key)}]`;
  const path = segs.length ? ` → ${segs.join('.')}` : '';
  const cookie = source.storage === 'cookie' ? `  (path=${source.cookiePath}${source.cookieDomain ? `, domain=${source.cookieDomain}` : ''})` : '';
  return `${target}${path}${cookie}`;
}

/**
 * Shows the selected flag. The editor keeps whatever the user is doing: it is not
 * touched while focused or while it holds an unsaved draft for the same flag.
 */
function renderInspector() {
  const flag = state.flagById.get(state.selectedId);
  dom.inspectorEmpty.hidden = Boolean(flag);
  dom.inspectorBody.hidden = !flag;
  dom.topBarPath.textContent = flag ? flag.path : '';
  if (!flag) {
    state.editorFlagId = null;
    applyInspectorSize();
    return;
  }

  const { source, toggle } = flag;
  dom.inspStorageTag.className = `tag ${source.storage}`;
  dom.inspStorageTag.textContent = `[${STORAGE_TAGS[source.storage]}]`;
  dom.inspPath.textContent = flag.path;
  dom.inspDescriptor.textContent = describeSource(source, flag.key, flag.segs);
  dom.inspPill.hidden = !toggle;
  dom.inspPill.textContent = toggle && toggle.on ? 'ON' : 'OFF';
  dom.inspPill.setAttribute('aria-pressed', String(Boolean(toggle && toggle.on)));
  dom.flipBtn.disabled = !toggle;
  dom.flipBtn.title = toggle ? `Change to ${previewValue(toggle.flipped)}` : 'Only ON/OFF style values can be flipped';

  const text = serializeForEditor(flag.value);
  if (state.editorFlagId !== flag.id) {
    dom.editorBox.value = state.drafts.has(flag.id) ? state.drafts.get(flag.id) : text;
    dom.editorBox.scrollTop = 0;
    state.editorFlagId = flag.id;
    state.editorBaseline = text;
  } else if (document.activeElement !== dom.editorBox && !state.drafts.has(flag.id)) {
    if (dom.editorBox.value !== text) dom.editorBox.value = text;
    state.editorBaseline = text;
  }
  renderEditorState();
}

function renderEditorState() {
  renderSyntaxBadge(dom.editorBadge, dom.editorBox.value);
  dom.editorDirtyBadge.hidden = !state.drafts.has(state.editorFlagId);
  applyInspectorSize();
}

function handleEditorInput() {
  if (!state.editorFlagId) return;
  if (dom.editorBox.value === state.editorBaseline) state.drafts.delete(state.editorFlagId);
  else state.drafts.set(state.editorFlagId, dom.editorBox.value);
  renderEditorState();
}

function formatEditor() {
  const parsed = parseEditorText(dom.editorBox.value);
  if (!parsed.isJson) {
    toast('This value is not valid JSON, so it cannot be formatted.', 'warn');
    return;
  }
  dom.editorBox.value = serializeForEditor(parsed.value);
  handleEditorInput();
}

function editorNeedsHeight() {
  if (state.ui.layout !== 'auto') return state.ui.layout === 'expanded';
  const text = dom.editorBox.value;
  if (/^\s*[{[]/.test(text)) {
    const parsed = parseEditorText(text);
    return !parsed.isJson || JSON.stringify(parsed.value).length > 60 || text.includes('\n');
  }
  return text.includes('\n');
}

/** In a short panel the inspector may push the drawer down to its tab bar; ⤢ Max brings it back. */
function maxInspectorHeight() {
  const pane = dom.mainPane.clientHeight;
  return Math.max(INSPECTOR_MIN, pane - (pane < SHORT_PANE_HEIGHT ? DRAWER_MIN_SHORT : DRAWER_MIN));
}

function applyInspectorSize() {
  const { inspector } = dom;
  const tall = Boolean(state.editorFlagId) && editorNeedsHeight();
  dom.editorBox.classList.toggle('tall', tall);
  const available = maxInspectorHeight();
  const height = state.ui.inspectorHeight === null ? null : clamp(state.ui.inspectorHeight, INSPECTOR_MIN, available);
  // A dragged height is a fixed size for JSON, and only an upper limit for one-line values.
  const fixed = height !== null && tall;
  inspector.classList.toggle('sized', fixed);
  inspector.style.height = fixed ? `${height}px` : '';
  inspector.style.maxHeight = `${height === null ? available : height}px`;
}

/* ---------- 10. Drawer: audit log, presets, state search, environment ---------- */

const DRAWER_PANELS = { audit: dom.panelAudit, presets: dom.panelPresets, state: dom.panelState, env: dom.panelEnv };

function markTabs(tablist, isActive) {
  for (const tab of tablist.querySelectorAll('[role="tab"]')) {
    const active = isActive(tab);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
}

function showDrawerTab(name, { persist = true } = {}) {
  const active = DRAWER_PANELS[name] ? name : 'audit';
  for (const [key, panel] of Object.entries(DRAWER_PANELS)) panel.hidden = key !== active;
  markTabs(dom.drawerTabs, (tab) => tab.dataset.tab === active);
  if (persist) saveUi({ drawerTab: active });
}

/* --- Audit log --- */

const auditOpen = new Set();

function valueSpan(exists, value, className, absentText) {
  return exists
    ? el('span', { class: className, text: previewValue(value, 200), title: previewValue(value, 2000) })
    : el('span', { class: 'absent', text: absentText });
}

function diffLine(change) {
  return el('div', { class: 'diff' },
    valueSpan(change.prevExists, change.prevValue, 'old', 'not set'),
    el('span', { 'aria-hidden': 'true', text: '→' }),
    valueSpan(change.newExists, change.newValue, 'new', 'deleted'));
}

function renderAuditRow(entry) {
  const { changes } = entry;
  const storages = entry.storages || [...new Set(changes.map((change) => change.storage))];
  const elsewhere = entry.origin !== state.page.origin;
  const lost = entry.volatile && !state.volatileUndo.has(entry.id);
  let undoTitle = 'Restore the previous value';
  if (elsewhere) undoTitle = `Open ${entry.host || entry.origin} in this tab to undo this change`;
  if (lost) undoTitle = 'Undo data for this change was kept in memory only and is gone';

  const time = new Date(entry.ts);
  const row = el('div', { class: `timeline-row${entry.undone ? ' undone' : ''}` },
    el('div', { class: 'timeline-head' },
      el('time', { datetime: time.toISOString(), title: time.toLocaleString(), text: time.toLocaleTimeString() }),
      el('span', { class: `action ${entry.action}`, text: entry.action }),
      ...storages.map((storage) => el('span', { class: `tag ${storage}`, text: `[${STORAGE_TAGS[storage]}]` })),
      el('span', { class: 'mono ellipsis grow', text: entry.label, title: entry.label }),
      elsewhere && el('span', { class: 'badge ellipsis', text: entry.host || entry.origin }),
      el('button', {
        type: 'button',
        class: 'btn small',
        disabled: entry.undone || elsewhere || lost,
        title: undoTitle,
        text: entry.undone ? 'Undone' : '↩ Undo',
        onclick: () => undoAudit(entry.id)
      })));

  if (changes.length === 1) {
    if (entry.label !== changes[0].path) row.append(el('div', { class: 'mono', text: changes[0].path }));
    row.append(diffLine(changes[0]));
  } else if (changes.length) {
    const list = el('div', { class: 'change-list' });
    const fill = () => {
      if (list.childElementCount) return;
      list.append(...changes.slice(0, 200).map((change) => el('div', {}, el('div', { class: 'mono', text: change.path }), diffLine(change))));
      if (changes.length > 200) list.append(el('div', { class: 'muted', text: `and ${(changes.length - 200).toLocaleString()} more` }));
    };
    if (auditOpen.has(entry.id)) fill();
    row.append(el('details', {
      open: auditOpen.has(entry.id),
      ontoggle: (event) => {
        if (event.target.open) {
          auditOpen.add(entry.id);
          fill();
        } else {
          auditOpen.delete(entry.id);
        }
      }
    }, el('summary', { class: 'muted', text: `${plural(changes.length, 'change')}` }), list));
  }
  return row;
}

function renderAudit() {
  dom.auditSummary.textContent = `${state.audit.length} of the last ${AUDIT_LIMIT} changes`;
  dom.auditClearBtn.disabled = !state.audit.length;
  dom.auditList.replaceChildren(
    ...(state.audit.length
      ? state.audit.map(renderAuditRow)
      : [el('div', { class: 'empty-note', text: 'No changes yet. Every toggle, edit, preset and reset is listed here with an undo button.' })])
  );
}

async function clearAudit() {
  const confirmed = await confirmAction({
    title: 'Clear the audit log?',
    text: 'Page storage stays as it is, but these changes can no longer be undone.',
    confirmLabel: 'Clear Log'
  });
  if (!confirmed) return;
  state.audit = [];
  state.volatileUndo.clear();
  renderAudit();
  await storageSet({ auditLog: [] });
}

/* --- Presets --- */

function selectedPreset() {
  return state.presets.find((preset) => preset.id === state.ui.selectedPresetId) || null;
}

function uniquePresetName(name) {
  const taken = new Set(state.presets.map((preset) => preset.name));
  if (!taken.has(name)) return name;
  let suffix = 2;
  while (taken.has(`${name} ${suffix}`)) suffix += 1;
  return `${name} ${suffix}`;
}

function loadPresetDraft() {
  const preset = selectedPreset();
  state.presetRowLimit = PRESET_ROW_BATCH;
  state.presetDraft = preset && {
    id: preset.id,
    dirty: false,
    rows: Object.entries(preset.values).map(([path, value]) => ({ path, text: JSON.stringify(value) }))
  };
}

function renderPresets() {
  const current = selectedPreset();
  dom.presetSelect.replaceChildren(
    el('option', { value: '', text: state.presets.length ? 'Select a preset…' : 'No presets yet' }),
    ...state.presets.map((preset) => el('option', { value: preset.id, text: `${preset.name} (${Object.keys(preset.values).length})` }))
  );
  dom.presetSelect.value = current ? current.id : '';
  dom.presetSelect.disabled = !state.presets.length;
  dom.applyPresetBtn.disabled = !current;
  dom.presetExportBtn.disabled = !current;

  dom.presetList.replaceChildren(...state.presets.map((preset) => el('button', {
    type: 'button',
    class: 'preset-item',
    'aria-current': preset === current ? 'true' : null,
    onclick: () => choosePreset(preset.id)
  }, el('span', { class: 'grow ellipsis', text: preset.name }), el('span', { class: 'badge', text: Object.keys(preset.values).length }))));

  dom.presetEditorEmpty.hidden = Boolean(current);
  dom.presetEditorBody.hidden = !current;
  if (!current) return;
  if (!state.presetDraft || state.presetDraft.id !== current.id) loadPresetDraft();
  if (!state.presetDraft.dirty) dom.presetNameInput.value = current.name;
  dom.presetDirtyBadge.hidden = !state.presetDraft.dirty;
  renderPresetRows();
}

function markPresetDirty() {
  state.presetDraft.dirty = true;
  dom.presetDirtyBadge.hidden = false;
}

function renderPresetRows() {
  const { rows } = state.presetDraft;
  const body = el('tbody');
  for (const row of rows.slice(0, state.presetRowLimit)) {
    const pathInput = el('input', {
      type: 'text', value: row.path, placeholder: 'Alias.flag.path', list: 'presetPathOptions',
      'aria-label': 'Flag path', autocomplete: 'off', spellcheck: 'false',
      oninput: (event) => {
        row.path = event.target.value;
        suggestPresetPaths(row.path);
        markPresetDirty();
        renderPresetLive(row);
      }
    });
    const valueInput = el('input', {
      type: 'text', value: row.text, placeholder: 'true', 'aria-label': 'Value', autocomplete: 'off', spellcheck: 'false',
      oninput: (event) => {
        row.text = event.target.value;
        markPresetDirty();
        renderPresetLive(row);
      }
    });
    row.liveCell = el('td', { class: 'live ellipsis' });
    body.append(el('tr', {},
      el('td', {}, pathInput),
      el('td', {}, valueInput),
      row.liveCell,
      el('td', {}, el('button', {
        type: 'button', class: 'btn small', 'aria-label': `Remove ${row.path || 'row'}`, text: '✕',
        onclick: () => {
          state.presetDraft.rows = state.presetDraft.rows.filter((item) => item !== row);
          markPresetDirty();
          renderPresetRows();
        }
      }))));
    renderPresetLive(row);
  }
  const hiddenCount = rows.length - Math.min(rows.length, state.presetRowLimit);
  dom.presetRows.replaceChildren(
    rows.length
      ? el('table', { class: 'preset-table' },
        el('thead', {}, el('tr', {}, el('th', { text: 'Flag path' }), el('th', { text: 'Preset value' }), el('th', { text: 'On this page' }), el('th', {}, el('span', { class: 'sr-only', text: 'Remove' })))),
        body)
      : el('div', { class: 'empty-note', text: 'This preset is empty. Add a row, or use “📦 Add to Preset” in the inspector.' })
  );
  if (hiddenCount) {
    dom.presetRows.append(el('div', { class: 'empty-note' }, el('button', {
      type: 'button', class: 'btn small', text: `Show ${Math.min(hiddenCount, PRESET_ROW_BATCH)} more`,
      onclick: () => {
        state.presetRowLimit += PRESET_ROW_BATCH;
        renderPresetRows();
      }
    })));
  }
}

/** Compares one preset row with the page: matching, different, new, or not mapped here. */
function renderPresetLive(row) {
  if (!row.liveCell) return;
  const path = row.path.trim();
  const flag = state.flagByPath.get(path);
  let text = '';
  let className = 'badge';
  if (path && flag) {
    const same = sameValue(flag.value, parseEditorText(row.text).value);
    text = same ? 'Matches' : `Now ${flag.preview}`;
    className = `badge ${same ? 'ok' : 'warn'}`;
  } else if (path) {
    const route = routePath(path);
    text = route.target ? 'Not set yet' : route.error;
    if (route.error) className = 'badge error';
  }
  row.liveCell.replaceChildren(text ? el('span', { class: className, text: truncate(text, 60), title: text }) : '');
}

function refreshPresetLive() {
  if (state.presetDraft && !dom.presetEditorBody.hidden) state.presetDraft.rows.slice(0, state.presetRowLimit).forEach(renderPresetLive);
}

function suggestPresetPaths(text) {
  const needle = text.trim().toLowerCase();
  const matches = [];
  for (const flag of needle ? state.flags : []) {
    if (flag.path.toLowerCase().includes(needle)) matches.push(flag.path);
    if (matches.length === 20) break;
  }
  dom.presetPathOptions.replaceChildren(...matches.map((path) => el('option', { value: path })));
}

async function choosePreset(presetId) {
  if (state.presetDraft && state.presetDraft.dirty && state.presetDraft.id !== presetId) {
    const discard = await confirmAction({
      title: 'Discard unsaved preset changes?',
      text: `“${dom.presetNameInput.value}” has edits that have not been saved.`,
      confirmLabel: 'Discard Changes'
    });
    if (!discard) {
      dom.presetSelect.value = state.ui.selectedPresetId || '';
      return;
    }
  }
  if (!state.presetDraft || state.presetDraft.id !== presetId) state.presetDraft = null;
  saveUi({ selectedPresetId: presetId || null });
  renderPresets();
}

async function createPreset() {
  const preset = { id: uid(), name: uniquePresetName('New preset'), updatedAt: Date.now(), values: {} };
  state.presets = [...state.presets, preset];
  await choosePreset(preset.id);
  await savePresets();
  if (state.ui.selectedPresetId === preset.id) {
    dom.presetNameInput.focus();
    dom.presetNameInput.select();
  } else {
    renderPresets();
  }
}

function addPresetRow() {
  state.presetDraft.rows.push({ path: '', text: 'true' });
  state.presetRowLimit = Math.max(state.presetRowLimit, state.presetDraft.rows.length);
  markPresetDirty();
  renderPresetRows();
  const inputs = dom.presetRows.querySelectorAll('tbody tr:last-child input');
  if (inputs[0]) inputs[0].focus();
}

/** Saves the open preset. Returns false, with a message, if something needs fixing first. */
async function savePresetDraft() {
  const draft = state.presetDraft;
  if (!draft) return false;
  const name = dom.presetNameInput.value.trim();
  if (!name) {
    toast('Give the preset a name before saving.', 'error');
    dom.presetNameInput.focus();
    return false;
  }
  if (state.presets.some((preset) => preset.id !== draft.id && preset.name === name)) {
    toast(`Another preset is already named “${name}”.`, 'error');
    dom.presetNameInput.focus();
    return false;
  }
  const rows = draft.rows.filter((row) => row.path.trim());
  const paths = new Set();
  for (const row of rows) {
    const path = row.path.trim();
    if (paths.has(path)) {
      toast(`“${path}” is listed twice.`, 'error');
      return false;
    }
    paths.add(path);
  }
  const values = Object.fromEntries(rows.map((row) => [row.path.trim(), parseEditorText(row.text).value]));
  state.presets = state.presets.map((preset) => (preset.id === draft.id ? { ...preset, name, values, updatedAt: Date.now() } : preset));
  state.presetDraft = null;
  renderPresets();
  return savePresets();
}

async function applySelectedPreset() {
  const preset = selectedPreset();
  if (!preset) return;
  if (state.presetDraft && state.presetDraft.id === preset.id && state.presetDraft.dirty && !(await savePresetDraft())) return;
  await applyPreset(preset.id);
}

async function deleteSelectedPreset() {
  const preset = selectedPreset();
  if (!preset) return;
  const confirmed = await confirmAction({
    title: `Delete “${preset.name}”?`,
    text: 'The preset is removed from FlagLens. Flags in page storage are not changed.',
    confirmLabel: 'Delete Preset'
  });
  if (!confirmed) return;
  state.presets = state.presets.filter((item) => item.id !== preset.id);
  state.presetDraft = null;
  saveUi({ selectedPresetId: null });
  renderPresets();
  await savePresets();
  toast(`Deleted “${preset.name}”`, 'success');
}

function exportSelectedPreset() {
  const preset = selectedPreset();
  if (!preset) return;
  if (state.presetDraft && state.presetDraft.dirty) toast('Exporting the last saved version. Your unsaved edits are not included.', 'warn');
  const slug = preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'preset';
  downloadJson(`flaglens_preset_${slug}.json`, preset.values);
}

async function importPresets(files) {
  const imported = [];
  for (const file of files) {
    let values = null;
    try {
      values = JSON.parse(await file.text());
    } catch {
      values = null;
    }
    if (!isPlainObject(values) || !Object.keys(values).length) {
      toast(`${file.name} is not a preset. Expected a JSON object like { "Alias.flag": true }.`, 'error');
      continue;
    }
    const name = file.name.replace(/\.json$/i, '').replace(/^flaglens_preset_/, '').replace(/_+/g, ' ').trim() || 'Imported preset';
    const preset = { id: uid(), name: uniquePresetName(name), updatedAt: Date.now(), values };
    state.presets = [...state.presets, preset];
    imported.push(preset);
  }
  if (!imported.length) return;
  await savePresets();
  await choosePreset(imported[imported.length - 1].id);
  renderPresets();
  toast(imported.length === 1 ? `Imported “${imported[0].name}”` : `Imported ${plural(imported.length, 'preset')}`, 'success');
}

function openAddToPreset() {
  const flag = state.flagById.get(state.selectedId);
  if (!flag) return;
  dom.addToPresetPath.textContent = flag.path;
  dom.addToPresetSelect.replaceChildren(
    ...state.presets.map((preset) => el('option', { value: preset.id, text: preset.name })),
    el('option', { value: '', text: '+ New preset…' })
  );
  const current = selectedPreset();
  dom.addToPresetSelect.value = current ? current.id : state.presets.length ? state.presets[0].id : '';
  dom.addToPresetName.value = '';
  dom.addToPresetValue.value = dom.editorBox.value;
  renderSyntaxBadge(dom.addToPresetBadge, dom.addToPresetValue.value);
  dom.addToPresetNameField.hidden = Boolean(dom.addToPresetSelect.value);
  openModal(dom.addToPresetModal, dom.addToPresetSelect.value ? dom.addToPresetSelect : dom.addToPresetName);
}

async function saveAddToPreset() {
  const path = dom.addToPresetPath.textContent;
  const { value } = parseEditorText(dom.addToPresetValue.value);
  let preset = state.presets.find((item) => item.id === dom.addToPresetSelect.value);
  if (!preset) {
    const name = dom.addToPresetName.value.trim();
    if (!name) {
      toast('Give the new preset a name.', 'error');
      dom.addToPresetName.focus();
      return;
    }
    preset = { id: uid(), name: uniquePresetName(name), updatedAt: Date.now(), values: {} };
    state.presets = [...state.presets, preset];
  }
  const values = Object.fromEntries([...Object.entries(preset.values).filter(([key]) => key !== path), [path, value]]);
  state.presets = state.presets.map((item) => (item.id === preset.id ? { ...item, values, updatedAt: Date.now() } : item));

  // If this preset has unsaved edits open, add the flag to them instead of dropping them.
  const draft = state.presetDraft;
  if (draft && draft.id === preset.id && draft.dirty) {
    draft.rows = [...draft.rows.filter((row) => row.path.trim() !== path), { path, text: JSON.stringify(value) }];
  } else if (!draft || !draft.dirty) {
    state.presetDraft = null;
    saveUi({ selectedPresetId: preset.id });
  }
  closeModal(dom.addToPresetModal);
  renderPresets();
  await savePresets();
  toast(`Added to “${preset.name}”`, 'success');
}

/* --- State search --- */

/** Tokenizes a path such as window.app.store.getState()["user info"][0]. Returns null for an empty path. */
function parseGlobalPath(text) {
  const input = text.trim();
  if (!input) return null;
  const tokens = [];
  const pattern = /\??\.?([A-Za-z_$][\w$]*)|\??\.?\[\s*(\d+)\s*\]|\??\.?\[\s*"([^"]*)"\s*\]|\??\.?\[\s*'([^']*)'\s*\]|(?:\?\.)?(\(\s*\))/y;
  while (pattern.lastIndex < input.length) {
    const start = pattern.lastIndex;
    const match = pattern.exec(input);
    if (!match || (start > 0 && match[1] !== undefined && !match[0].includes('.')) || (start === 0 && match[1] === undefined)) {
      throw new Error('Use a path like window.app.state, store.getState() or data["my key"][0].');
    }
    if (match[5]) tokens.push({ call: true });
    else tokens.push({ name: match[1] ?? match[2] ?? match[3] ?? match[4] });
  }
  if (['window', 'globalThis', 'self'].includes(tokens[0].name)) tokens.shift();
  return tokens;
}

function formatStatePath(label, segs) {
  return label + segs.map((seg) => (/^[A-Za-z_$][\w$]*$/.test(seg) ? `.${seg}` : /^\d+$/.test(seg) ? `[${seg}]` : `[${JSON.stringify(seg)}]`)).join('');
}

async function runStateSearch(exact) {
  const term = exact ? dom.stateTermInput.value : dom.stateTermInput.value.trim();
  if (!term) {
    toast('Enter something to search for.', 'warn');
    dom.stateTermInput.focus();
    return;
  }
  const { search } = state;
  search.seq += 1;
  const { seq } = search;
  dom.stateSummary.textContent = 'Searching…';
  dom.stateGroups.replaceChildren();
  search.groups = [];
  try {
    const tokens = parseGlobalPath(dom.statePathInput.value);
    const result = await evalInPage(pageSearchState, {
      term,
      exact,
      match: document.querySelector('input[name="stateMatch"]:checked').value,
      tokens,
      maxDepth: STATE_MAX_DEPTH,
      maxResults: STATE_MAX_RESULTS
    }, [pageResolveStateRoot, pageSafeStringify]);
    if (seq !== search.seq) return;
    if (!result.ok) throw new Error(result.error);

    const groups = new Map();
    for (const hit of result.hits) {
      const id = JSON.stringify([hit.matchType, hit.key, hit.preview]);
      if (!groups.has(id)) groups.set(id, { id, matchType: hit.matchType, key: hit.key, preview: hit.preview, type: hit.type, hits: [] });
      groups.get(id).hits.push({ segs: hit.segs, type: hit.type, path: formatStatePath(result.label, hit.segs) });
    }
    search.tokens = tokens;
    search.groups = [...groups.values()];
    search.collapsed.clear();
    const limits = {
      results: ` Stopped at ${STATE_MAX_RESULTS} results, so narrow the search to see the rest.`,
      time: ' Stopped after 5 seconds. Enter a more specific path to search the rest.'
    };
    const found = result.hits.length ? `${result.hits.length} ${result.hits.length === 1 ? 'match' : 'matches'} in ${result.label}.` : `No matches in ${result.label}.`;
    search.label = found + (limits[result.stopped] || '');
    renderStateGroups();
  } catch (error) {
    if (seq !== search.seq) return;
    search.label = error.message;
    renderStateGroups();
  }
}

function visibleStateGroups() {
  const needle = state.search.filter.toLowerCase();
  if (!needle) return state.search.groups;
  return state.search.groups
    .map((group) => {
      if (`${group.key}\n${group.preview}`.toLowerCase().includes(needle)) return group;
      const hits = group.hits.filter((hit) => hit.path.toLowerCase().includes(needle));
      return hits.length ? { ...group, hits } : null;
    })
    .filter(Boolean);
}

function renderStateGroups() {
  const { search } = state;
  const groups = visibleStateGroups();
  dom.stateSummary.textContent = search.label + (search.groups.length && !groups.length ? ' None of them match the result filter.' : '');
  const anyOpen = groups.some((group) => !search.collapsed.has(group.id));
  dom.stateCollapseBtn.disabled = !groups.length;
  dom.stateCollapseBtn.textContent = anyOpen || !groups.length ? 'Collapse All' : 'Expand All';

  dom.stateGroups.replaceChildren(...groups.map((group) => {
    const open = !search.collapsed.has(group.id);
    const hits = el('div', { hidden: !open }, ...group.hits.map(renderStateHit));
    const head = el('button', { type: 'button', class: 'group-head', 'aria-expanded': open },
      el('span', { class: 'caret', 'aria-hidden': 'true', text: '▾' }),
      el('span', { class: 'badge', text: group.matchType }),
      el('span', { class: 'group-key ellipsis', text: group.key, title: group.key }),
      el('span', { class: 'mono muted ellipsis grow', text: group.preview, title: group.preview }),
      el('span', { class: 'badge', text: `×${group.hits.length}` }));
    head.addEventListener('click', () => {
      const expand = hits.hidden;
      hits.hidden = !expand;
      head.setAttribute('aria-expanded', String(expand));
      if (expand) search.collapsed.delete(group.id);
      else search.collapsed.add(group.id);
      dom.stateCollapseBtn.textContent = visibleStateGroups().some((item) => !search.collapsed.has(item.id)) ? 'Collapse All' : 'Expand All';
    });
    return el('div', { class: 'redux-group' }, head, hits);
  }));
}

function renderStateHit(hit) {
  const { tokens } = state.search;
  const readValue = async () => {
    const result = await evalInPage(pageReadStateValue, { tokens, segs: hit.segs }, [pageResolveStateRoot, pageSafeStringify]);
    if (!result.ok) throw new Error(result.error);
    return result;
  };
  const pre = el('pre', { hidden: true });
  const pathButton = el('button', { type: 'button', class: 'hit-path', 'aria-expanded': false, title: 'Show the full value', text: hit.path });
  pathButton.addEventListener('click', async () => {
    const expand = pre.hidden;
    pathButton.setAttribute('aria-expanded', String(expand));
    pre.hidden = !expand;
    if (!expand) return;
    pre.textContent = 'Loading…';
    try {
      const result = await readValue();
      pre.textContent = result.truncated ? `${result.text}\n\n(Shortened because the value is very large.)` : result.text;
    } catch (error) {
      pre.textContent = error.message;
    }
  });
  return el('div', { class: 'hit' },
    el('div', { class: 'hit-line' },
      pathButton,
      el('button', { type: 'button', class: 'btn small', title: 'Copy path', text: 'Path', onclick: () => copyText(hit.path, 'Path') }),
      el('button', {
        type: 'button', class: 'btn small', title: 'Copy value', text: 'Val',
        onclick: async () => {
          try {
            const result = await readValue();
            await copyText(hit.type === 'string' && !result.truncated ? JSON.parse(result.text) : result.text, result.truncated ? 'Shortened value' : 'Value');
          } catch (error) {
            toast(error.message, 'error');
          }
        }
      })),
    pre);
}

function toggleAllStateGroups() {
  const { search } = state;
  const groups = visibleStateGroups();
  const collapse = groups.some((group) => !search.collapsed.has(group.id));
  for (const group of groups) {
    if (collapse) search.collapsed.add(group.id);
    else search.collapsed.delete(group.id);
  }
  renderStateGroups();
}

/* --- Environment --- */

function sourceSummary(source) {
  const segs = source.subPath ? [source.subPath] : [];
  const key = source.mode === 'prefix' && source.key !== '*' ? `${source.key}*` : source.key;
  return describeSource(source, key, segs);
}

function renderEnvironment() {
  const sources = state.activeProfile ? state.activeProfile.sources : [];
  dom.envResetBtn.disabled = !sources.length || !state.page.reachable;
  dom.envClearLocalBtn.disabled = !state.page.reachable;
  dom.envClearSessionBtn.disabled = !state.page.reachable;
  dom.envSources.replaceChildren(...(sources.length
    ? sources.map((source) => {
      const data = state.sourceData.get(source.id) || { status: 'missing', message: 'Not read yet', count: 0 };
      const ok = data.status === 'ok';
      return el('div', { class: 'row wrap' },
        el('span', { class: `tag ${source.storage}`, text: `[${STORAGE_TAGS[source.storage]}]` }),
        el('strong', { text: source.alias }),
        el('span', { class: 'mono muted grow', style: 'overflow-wrap: anywhere', text: sourceSummary(source) }),
        el('span', { class: `badge ${ok ? 'ok' : data.status === 'missing' ? 'warn' : 'error'}`, text: ok ? plural(data.count, 'flag') : data.message }));
    })
    : [el('p', { class: 'muted', text: 'No sources are configured for this site.' })]));
}

async function resetConfiguredSources() {
  await syncFlags();
  const profile = state.activeProfile;
  if (!profile) return;
  const items = [];
  for (const source of profile.sources) {
    const data = state.sourceData.get(source.id);
    if (!data || data.status === 'missing' || data.status === 'error') continue;
    if (source.mode === 'prefix') {
      for (const flag of state.flags) {
        if (flag.source.id === source.id) items.push({ path: flag.path, mutation: { ...targetOf(source, flag.key, []), op: 'delete' } });
      }
    } else if (data.status === 'ok' || !source.subPath) {
      items.push({ path: source.alias, mutation: { ...targetOf(source, source.key, data.subSegs), op: 'delete' } });
    }
  }
  if (!items.length) {
    toast('The configured sources are already empty on this page.', 'info');
    return;
  }
  const names = items.map(({ mutation }) => `[${STORAGE_TAGS[mutation.storage]}] ${[mutation.key, ...mutation.segs].join(' → ')}`);
  const confirmed = await confirmAction({
    title: 'Reset configured sources?',
    text: `This deletes the entries below from ${state.page.host || 'this page'}. Everything else stays. You can undo it from the Audit Log.`,
    items: names,
    confirmLabel: 'Reset Sources'
  });
  if (!confirmed) return;
  await enqueue(async () => {
    await commitDynamicMutations(items, { action: 'purge', label: `Reset ${plural(profile.sources.length, 'configured source')}` });
    state.drafts.clear();
    toast('Configured sources reset', 'success');
  });
}

async function clearOriginStorage(storage) {
  const label = STORAGE_LABELS[storage];
  const confirmed = await confirmAction({
    title: `Clear all ${label}?`,
    text: `This deletes every ${label} key for ${state.page.origin}, including any that keep you signed in. You can undo it from the Audit Log until you close DevTools.`,
    confirmLabel: `Clear ${label}`
  });
  if (!confirmed) return;
  await enqueue(async () => {
    const { origin, host } = state.page;
    const result = await evalInPage(pageClearStorage, { storage, origin });
    if (!result.ok) throw new Error(result.error);
    if (!result.entries.length) {
      toast(`${label} was already empty`, 'info');
      return;
    }
    const changes = result.entries.map(([key, prevRaw]) => ({
      path: key, storage, mode: 'single', key, segs: [], prevExists: true, prevRaw, prevValue: smartParse(prevRaw), newExists: false
    }));
    await recordAudit(
      { id: uid(), ts: Date.now(), action: 'purge', label: `Cleared ${label} (${plural(changes.length, 'key')})`, origin, host, changes },
      { volatile: true }
    );
    state.drafts.clear();
    setDirty(true);
    await syncFlags();
    toast(`${label} cleared`, 'success');
  });
}

/* ---------- 11. Setup wizard ---------- */

function defaultPattern() {
  if (state.activeProfile) return state.activeProfile.pattern;
  return state.page.host || '*';
}

function openSetup({ auto = false } = {}) {
  const { setup } = state;
  setup.open = true;
  setup.auto = auto;
  resetSetupForm();
  dom.setupView.hidden = false;
  dom.workspace.hidden = true;
  renderSetup();
  runScan();
  if (!auto) dom.domainPatternInput.focus();
}

/** Loads the wizard with whatever is saved for the current page. */
function resetSetupForm() {
  state.setup.staged = state.activeProfile ? state.activeProfile.sources.map((source) => ({ ...source })) : [];
  state.setup.touched = false;
  state.setup.loadedId = null;
  dom.domainPatternInput.value = defaultPattern();
  resetSourceForm();
}

function closeSetup() {
  state.setup.open = false;
  dom.setupView.hidden = true;
  dom.workspace.hidden = false;
  applyInspectorSize();
}

function renderSetup() {
  const { activeProfile, page, setup } = state;
  dom.setupTitle.textContent = activeProfile ? '⚙ Sources' : '🎯 First-Time Setup';
  dom.setupIntro.textContent = activeProfile
    ? `Flags on ${page.host || 'this page'} are read from the “${activeProfile.pattern}” profile.`
    : `FlagLens does not know where ${page.host || 'this page'} keeps its feature flags yet. Pick them from the scanner, or add a source by hand.`;

  const root = getRootDomain(page.hostname);
  dom.useRootBtn.hidden = !root;
  dom.useRootBtn.textContent = `Use *.${root}`;
  dom.useRootBtn.dataset.pattern = `*.${root}`;
  dom.useHostBtn.hidden = !page.host;
  dom.useHostBtn.textContent = `Use ${page.host}`;
  dom.useHostBtn.dataset.pattern = page.host;

  dom.profileSelect.replaceChildren(
    el('option', { value: '', text: state.profiles.length ? 'Load or clone a saved domain profile…' : 'No saved domain profiles yet' }),
    ...[...state.profiles]
      .sort((a, b) => (a.pattern < b.pattern ? -1 : 1))
      .map((profile) => el('option', { value: profile.id, text: `${profile.pattern} (${plural(profile.sources.length, 'source')})` }))
  );
  dom.profileSelect.disabled = !state.profiles.length;
  dom.sourcesExportBtn.disabled = !state.profiles.length;
  renderProfileButtons();
  renderDomainHint();
  renderStaged();
  markTabs(dom.scanTabs, (tab) => tab.dataset.storage === setup.storage);
}

function renderProfileButtons() {
  dom.profileLoadBtn.disabled = !dom.profileSelect.value;
  dom.profileCloneBtn.disabled = !dom.profileSelect.value;
}

function renderDomainHint() {
  const pattern = normalizePattern(dom.domainPatternInput.value);
  const matches = pattern && scorePattern(pattern, state.page) > 0;
  let text;
  if (!pattern) text = 'Enter a hostname, host:port, hostname:*, *.example.com or *.';
  else if (!matches) text = `This rule does not match the page you are inspecting (${state.page.host || 'no host'}).`;
  else if (pattern === '*') text = 'Used on every site that has no more specific rule.';
  else if (pattern.startsWith('*.')) text = `Used on ${pattern.slice(2)} and all of its subdomains.`;
  else text = `Used only on ${pattern}.`;
  dom.domainHint.textContent = text;
  dom.domainHint.classList.toggle('warn', !matches);
  dom.setupResetBtn.disabled = !state.profiles.some((profile) => profile.pattern === pattern);
}

function setPattern(pattern) {
  dom.domainPatternInput.value = pattern;
  state.setup.touched = true;
  renderDomainHint();
}

/* --- Scanner --- */

async function runScan() {
  const { setup } = state;
  const { storage } = setup;
  dom.rescanBtn.disabled = true;
  let scan;
  try {
    scan = await evalInPage(pageScanStorage, { storage, previewLimit: 160, branchLimit: 16, branchDepth: 3 });
  } catch (error) {
    scan = { entries: [], error: error.message };
  }
  dom.rescanBtn.disabled = false;
  if (storage !== setup.storage) return;
  setup.scan = { ...scan, storage };
  renderScan();
}

function detectPrefixes(names) {
  const counts = new Map();
  for (const name of names) {
    const match = FLAG_PREFIX_PATTERN.exec(name);
    if (match) counts.set(match[1], (counts.get(match[1]) || 0) + 1);
  }
  return [...counts].filter(([, count]) => count >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12);
}

function isStaged(candidate) {
  return state.setup.staged.some((source) => source.storage === candidate.storage && source.mode === candidate.mode
    && source.key === candidate.key && source.subPath === (candidate.subPath || ''));
}

function mapButton(label, candidate, className, title) {
  const staged = isStaged(candidate);
  return el('button', {
    type: 'button', class: className, disabled: staged, title, text: staged ? `✓ ${label.replace(/^\+ /, '')}` : label,
    onclick: () => stageSource(candidate)
  });
}

function renderScan() {
  const { scan } = state.setup;
  if (!scan) return;
  const { storage } = scan;
  const scrollTop = dom.scanResults.scrollTop;
  const prefixes = detectPrefixes(scan.entries.map((entry) => entry.name));
  dom.scanPrefixes.hidden = !prefixes.length;
  dom.scanPrefixes.replaceChildren(...prefixes.map(([prefix, count]) => mapButton(
    `+ Prefix "${prefix}*"`,
    // Encoding is a per-source setting, so only turn it off if a matching cookie clearly is not encoded.
    { storage, mode: 'prefix', key: prefix, urlEncoded: scan.entries.every((entry) => !entry.name.startsWith(prefix) || entry.urlEncoded) },
    'chip mono',
    `${plural(count, 'key')} start with ${prefix}`
  )));

  const shown = scan.entries.slice(0, 300);
  dom.scanResults.replaceChildren(...shown.map((entry) => {
    const base = { storage, key: entry.name, urlEncoded: entry.urlEncoded };
    return el('div', { class: 'scan-row' },
      el('div', { class: 'row' },
        el('span', { class: 'scan-name ellipsis', text: entry.name, title: entry.name }),
        el('span', { class: `badge${entry.json ? ' ok' : ''}`, text: entry.json ? `JSON • ${plural(entry.count, 'key')}` : 'Single Key' }),
        el('span', { class: 'grow' }),
        entry.json
          ? mapButton('+ Map JSON', { ...base, mode: 'json' }, 'btn small')
          : mapButton('+ Map Key', { ...base, mode: 'single' }, 'btn small')),
      el('div', { class: 'flag-value', text: entry.preview || '(empty)' }),
      entry.branches.length > 0 && el('div', { class: 'chips' }, ...entry.branches.map((branch) => mapButton(
        `+ ↳ ${branch.path} (${branch.count})`,
        { ...base, mode: 'json', subPath: branch.path },
        'chip mono',
        `Map only ${branch.path} inside ${entry.name}`
      ))));
  }));
  if (scan.error) {
    dom.scanResults.replaceChildren(el('div', { class: 'empty-note', text: `Could not read ${STORAGE_LABELS[storage]}: ${scan.error}` }));
  } else if (!shown.length) {
    dom.scanResults.replaceChildren(el('div', { class: 'empty-note', text: `${STORAGE_LABELS[storage]} is empty on this page.${storage === 'cookie' ? ' HttpOnly cookies are never visible to page scripts.' : ''}` }));
  } else if (scan.entries.length > shown.length) {
    dom.scanResults.append(el('div', { class: 'empty-note', text: `Showing the first ${shown.length} of ${scan.entries.length} keys. Add others with the manual form.` }));
  }
  dom.scanResults.scrollTop = scrollTop;
}

/* --- Manual form and staging --- */

function stageSource(candidate) {
  const source = normalizeSource(candidate);
  if (!source) return false;
  if (isStaged(source)) {
    toast('That source is already staged.', 'info');
    return false;
  }
  source.alias = uniqueAlias(source.alias, state.setup.staged);
  state.setup.staged = [...state.setup.staged, source];
  state.setup.touched = true;
  renderStaged();
  renderScan();
  return true;
}

function renderStaged() {
  const { staged, editingId } = state.setup;
  dom.stagedCount.textContent = staged.length;
  dom.setupSaveBtn.disabled = !staged.length && !dom.srcKey.value.trim();
  dom.stagedList.replaceChildren(...(staged.length
    ? staged.map((source) => el('div', { class: `staged-row${source.id === editingId ? ' editing' : ''}` },
      el('span', { class: `tag ${source.storage}`, text: `[${STORAGE_TAGS[source.storage]}]` }),
      el('strong', { class: 'ellipsis', text: source.alias, title: source.alias }),
      el('span', { class: 'badge', text: source.mode }),
      el('span', { class: 'mono muted ellipsis grow', text: sourceSummary(source), title: sourceSummary(source) }),
      el('button', { type: 'button', class: 'btn small', 'aria-label': `Edit ${source.alias}`, text: 'Edit', onclick: () => editStaged(source.id) }),
      el('button', { type: 'button', class: 'btn small danger', 'aria-label': `Remove ${source.alias}`, text: 'Remove', onclick: () => removeStaged(source.id) })))
    : [el('p', { class: 'hint', text: 'Nothing staged yet. Add one or more sources above; you can mix storage types.' })]));
}

function editStaged(sourceId) {
  const source = state.setup.staged.find((item) => item.id === sourceId);
  if (!source) return;
  state.setup.editingId = sourceId;
  dom.srcStorage.value = source.storage;
  dom.srcMode.value = source.mode;
  dom.srcKey.value = source.key;
  dom.srcSubPath.value = source.subPath;
  dom.srcAlias.value = source.alias;
  dom.srcCookiePath.value = source.cookiePath || '/';
  dom.srcCookieDomain.value = source.cookieDomain;
  dom.srcUrlEncoded.checked = source.storage !== 'cookie' || source.urlEncoded;
  renderSourceForm();
  renderStaged();
  dom.srcKey.focus();
}

function removeStaged(sourceId) {
  state.setup.staged = state.setup.staged.filter((source) => source.id !== sourceId);
  state.setup.touched = true;
  if (state.setup.editingId === sourceId) resetSourceForm();
  renderStaged();
  renderScan();
}

function resetSourceForm() {
  state.setup.editingId = null;
  dom.srcKey.value = '';
  dom.srcSubPath.value = '';
  dom.srcAlias.value = '';
  dom.srcCookiePath.value = '/';
  dom.srcCookieDomain.value = '';
  dom.srcUrlEncoded.checked = true;
  dom.srcKey.removeAttribute('aria-invalid');
  renderSourceForm();
}

function renderSourceForm() {
  const mode = dom.srcMode.value;
  const cookie = dom.srcStorage.value === 'cookie';
  const editing = Boolean(state.setup.editingId);
  dom.srcSubPathField.hidden = mode !== 'json';
  dom.srcCookiePathField.hidden = !cookie;
  dom.srcCookieDomainField.hidden = !cookie;
  dom.srcUrlEncodedField.hidden = !cookie;
  dom.srcKeyLabel.textContent = mode === 'prefix' ? 'Prefix (* maps every key)' : cookie ? 'Cookie name' : 'Key';
  dom.srcKey.placeholder = mode === 'prefix' ? 'ff_' : mode === 'json' ? 'app_config' : 'new_checkout';
  dom.sourceFormTitle.textContent = editing ? '2B. Edit source' : '2B. Add a source manually';
  dom.srcSubmitBtn.textContent = editing ? 'Update Source' : '+ Add Source';
  dom.srcCancelBtn.hidden = !editing;
}

function submitSourceForm() {
  const { setup } = state;
  const editing = setup.staged.find((source) => source.id === setup.editingId);
  const source = normalizeSource({
    id: editing ? editing.id : undefined,
    storage: dom.srcStorage.value,
    mode: dom.srcMode.value,
    key: dom.srcKey.value,
    subPath: dom.srcSubPath.value,
    alias: dom.srcAlias.value,
    cookiePath: dom.srcCookiePath.value,
    cookieDomain: dom.srcCookieDomain.value,
    urlEncoded: dom.srcUrlEncoded.checked
  });
  if (!source) {
    dom.srcKey.setAttribute('aria-invalid', 'true');
    dom.srcKey.focus();
    toast(dom.srcKey.value.trim() ? 'Cookie names cannot contain spaces, “;” or “=”.' : 'Enter a key name first.', 'error');
    return false;
  }
  const others = setup.staged.filter((item) => item !== editing);
  const typedAlias = dom.srcAlias.value.trim();
  if (typedAlias && others.some((item) => item.alias === typedAlias)) {
    toast(`Another staged source already uses the alias “${typedAlias}”.`, 'error');
    dom.srcAlias.focus();
    return false;
  }
  if (editing) {
    source.alias = uniqueAlias(source.alias, others);
    setup.staged = setup.staged.map((item) => (item === editing ? source : item));
    setup.touched = true;
  } else if (!stageSource(source)) {
    return false;
  }
  resetSourceForm();
  renderStaged();
  renderScan();
  return true;
}

/* --- Saving, resetting, sharing --- */

async function saveSetup() {
  const { setup } = state;
  const pattern = normalizePattern(dom.domainPatternInput.value);
  if (!pattern) {
    toast('Enter a valid domain rule first.', 'error');
    dom.domainPatternInput.focus();
    return;
  }
  // A half-filled form usually means the user expects it to be saved too.
  if (dom.srcKey.value.trim() && !submitSourceForm()) return;
  if (!setup.staged.length) return;

  const existing = state.profiles.find((profile) => profile.pattern === pattern);
  if (existing && existing !== state.activeProfile && existing.id !== setup.loadedId) {
    const replace = await confirmAction({
      title: `Replace the “${pattern}” profile?`,
      text: `A profile with ${plural(existing.sources.length, 'source')} is already saved for this rule.`,
      confirmLabel: 'Replace Profile'
    });
    if (!replace) return;
  }
  const profile = { id: existing ? existing.id : uid(), pattern, updatedAt: Date.now(), sources: setup.staged.map((source) => ({ ...source })) };
  state.profiles = [...state.profiles.filter((item) => item.pattern !== pattern), profile];
  if (!(await saveProfiles())) return;

  const active = matchProfile(state.page);
  setup.touched = false;
  if (active === profile) {
    closeSetup();
    await syncFlags();
    toast(`Saved ${plural(profile.sources.length, 'source')} for ${pattern}`, 'success');
    dom.flagList.focus({ preventScroll: true });
  } else {
    renderSetup();
    toast(active
      ? `Saved, but “${active.pattern}” is more specific, so this page keeps using it.`
      : `Saved for ${pattern}. It does not match the page you are inspecting.`, 'warn');
  }
}

async function resetDomainMapping() {
  const pattern = normalizePattern(dom.domainPatternInput.value);
  const profile = state.profiles.find((item) => item.pattern === pattern);
  if (!profile) return;
  const confirmed = await confirmAction({
    title: `Forget the “${pattern}” mapping?`,
    text: 'FlagLens will ask where the flags are next time. Page storage is not changed.',
    items: profile.sources.map((source) => `[${STORAGE_TAGS[source.storage]}] ${source.alias}`),
    confirmLabel: 'Reset Mapping'
  });
  if (!confirmed) return;
  state.profiles = state.profiles.filter((item) => item !== profile);
  await saveProfiles();
  await syncFlags();
  resetSetupForm();
  renderSetup();
  renderScan();
  toast(`Removed the “${pattern}” mapping`, 'success');
}

function loadSelectedProfile() {
  const profile = state.profiles.find((item) => item.id === dom.profileSelect.value);
  if (!profile) return;
  state.setup.staged = profile.sources.map((source) => ({ ...source }));
  state.setup.loadedId = profile.id;
  resetSourceForm();
  setPattern(profile.pattern);
  renderStaged();
  renderScan();
}

function cloneSelectedProfile() {
  const profile = state.profiles.find((item) => item.id === dom.profileSelect.value);
  if (!profile) return;
  const before = state.setup.staged.length;
  for (const source of profile.sources) if (!isStaged(source)) stageSource({ ...source, id: undefined });
  const added = state.setup.staged.length - before;
  toast(added ? `Copied ${plural(added, 'source')} from ${profile.pattern}` : 'Those sources are already staged', added ? 'success' : 'info');
}

function exportSources() {
  downloadJson('flaglens_sources.json', { version: 1, domainProfiles: state.profiles });
}

async function importSources(file) {
  let parsed = null;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    parsed = null;
  }
  const list = Array.isArray(parsed) ? parsed : isPlainObject(parsed) ? parsed.domainProfiles : null;
  const incoming = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const profile = normalizeProfile(raw);
    if (profile && profile.sources.length) incoming.set(profile.pattern, profile);
  }
  if (!incoming.size) {
    toast(`${file.name} has no domain profiles FlagLens can use.`, 'error');
    return;
  }
  const replaced = state.profiles.filter((profile) => incoming.has(profile.pattern));
  if (replaced.length) {
    const confirmed = await confirmAction({
      title: 'Replace existing profiles?',
      text: `${file.name} contains rules you already have. Importing replaces these:`,
      items: replaced.map((profile) => profile.pattern),
      confirmLabel: 'Import and Replace'
    });
    if (!confirmed) return;
  }
  const kept = state.profiles.filter((profile) => !incoming.has(profile.pattern));
  const usedIds = new Set(kept.map((profile) => profile.id));
  for (const profile of incoming.values()) if (usedIds.has(profile.id)) profile.id = uid();
  state.profiles = [...kept, ...incoming.values()];
  await saveProfiles();
  await syncFlags();
  if (state.setup.open) {
    if (state.activeProfile) resetSetupForm();
    renderSetup();
    renderScan();
  }
  toast(`Imported ${plural(incoming.size, 'domain profile')}`, 'success');
}

/* --- New flag dialog --- */

function newFlagSource() {
  return state.activeProfile ? state.activeProfile.sources.find((source) => source.id === dom.newFlagSource.value) : null;
}

function openNewFlag() {
  if (!state.activeProfile) {
    toast('Map a flag source first, then you can add flags to it.', 'info');
    if (!state.setup.open) openSetup();
    return;
  }
  dom.newFlagSource.replaceChildren(...state.activeProfile.sources.map((source) => el('option', {
    value: source.id, text: `[${STORAGE_TAGS[source.storage]}] ${source.alias}`
  })));
  const selected = state.flagById.get(state.selectedId);
  const preferred = state.scope !== 'all' ? state.scope : selected ? selected.source.id : '';
  if (preferred) dom.newFlagSource.value = preferred;
  dom.newFlagKey.value = '';
  dom.newFlagValue.value = 'true';
  renderNewFlagForm();
  openModal(dom.newFlagModal, dom.newFlagKey.disabled ? dom.newFlagValue : dom.newFlagKey);
}

/** Full key for the chosen source; a missing prefix is filled in for the user. */
function newFlagPath(source) {
  const typed = dom.newFlagKey.value.trim();
  if (source.mode === 'single') return '';
  if (source.mode === 'prefix' && typed && source.key !== '*' && !typed.startsWith(source.key)) return source.key + typed;
  return typed;
}

function renderNewFlagForm() {
  const source = newFlagSource();
  if (!source) return;
  dom.newFlagKey.disabled = source.mode === 'single';
  dom.newFlagKeyLabel.textContent = source.mode === 'json' ? 'Path (dots create nested objects)' : source.storage === 'cookie' ? 'Cookie name' : 'Key';
  dom.newFlagKey.placeholder = source.mode === 'json' ? 'checkout.new_flow' : source.mode === 'prefix' && source.key !== '*' ? `${source.key}new_flow` : 'new_flow';
  const rest = newFlagPath(source);
  if (source.mode === 'single') dom.newFlagHint.textContent = `Writes ${describeSource(source)}.`;
  else dom.newFlagHint.textContent = rest ? `Creates ${source.alias}.${rest}` : `Saved in ${sourceSummary(source)}`;
  renderSyntaxBadge(dom.newFlagBadge, dom.newFlagValue.value);
}

function createFlag() {
  const source = newFlagSource();
  if (!source) return;
  const rest = newFlagPath(source);
  const path = rest ? `${source.alias}.${rest}` : source.alias;
  const route = routeWithin(source, rest);
  const taken = state.flags.find((flag) => flag.source.id === source.id && (flag.path === path || (source.mode === 'json' && flag.path.startsWith(`${path}.`))));
  let problem = route.error;
  if (route.target && taken) problem = `${path} already exists. Select it in the list to change it`;
  if (problem) {
    toast(`${problem}.`, 'error');
    if (!dom.newFlagKey.disabled) dom.newFlagKey.focus();
    return;
  }
  const { value } = parseEditorText(dom.newFlagValue.value);
  enqueue(async () => {
    await commitDynamicMutations([{ path, mutation: { ...route.target, op: 'set', value } }], { action: 'create' });
    closeModal(dom.newFlagModal);
    const created = state.flagByPath.get(path);
    if (created) {
      state.sticky.add(created.id);
      if (state.scope !== 'all' && state.scope !== source.id) {
        state.scope = 'all';
        dom.scopeSelect.value = 'all';
      }
      applyFilter();
      revealFlag(created.id);
    }
    toast(`Created ${path}`, 'success');
  });
}

/* ---------- 12. Modals and toasts ---------- */

const modalStack = [];
let settleConfirm = null;

function focusableIn(container) {
  return [...container.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')]
    .filter((node) => !node.disabled && node.tabIndex >= 0 && node.offsetParent !== null);
}

function openModal(modal, focusTarget) {
  modalStack.push({ modal, trigger: document.activeElement });
  dom.toastStack.replaceChildren();
  modal.hidden = false;
  const target = focusTarget || focusableIn(modal)[0];
  if (target) {
    target.focus();
    if (target.matches('input[type="text"], textarea')) target.select();
  }
}

function closeModal(modal) {
  const index = modalStack.findIndex((item) => item.modal === modal);
  if (index < 0) return;
  const [{ trigger }] = modalStack.splice(index, 1);
  modal.hidden = true;
  if (modal === dom.confirmActionModal && settleConfirm) {
    const settle = settleConfirm;
    settleConfirm = null;
    settle(false);
  }
  const canRefocus = trigger && trigger !== document.body && trigger.isConnected && trigger.offsetParent !== null && !trigger.disabled;
  if (canRefocus) trigger.focus();
  else if (!dom.workspace.hidden) dom.flagList.focus({ preventScroll: true });
}

function confirmAction({ title, text, items = [], confirmLabel }) {
  dom.confirmTitle.textContent = title;
  dom.confirmText.textContent = text;
  dom.confirmItems.hidden = !items.length;
  dom.confirmItems.replaceChildren(
    ...items.slice(0, 100).map((item) => el('li', { text: item })),
    ...(items.length > 100 ? [el('li', { text: `and ${items.length - 100} more` })] : [])
  );
  dom.confirmOkBtn.textContent = confirmLabel;
  return new Promise((resolve) => {
    settleConfirm = resolve;
    // Focus starts on Cancel, so a stray Enter never confirms something destructive.
    openModal(dom.confirmActionModal, dom.confirmCancelBtn);
  });
}

function acceptConfirm() {
  const settle = settleConfirm;
  settleConfirm = null;
  closeModal(dom.confirmActionModal);
  if (settle) settle(true);
}

function trapFocus(modal, event) {
  const items = focusableIn(modal);
  if (!items.length) {
    event.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const inside = modal.contains(document.activeElement);
  if (event.shiftKey && (!inside || document.activeElement === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
    event.preventDefault();
    first.focus();
  }
}

function toast(message, type = 'info') {
  const node = el('div', { class: `toast ${type}` },
    el('span', { class: 'grow', text: message }),
    el('button', { type: 'button', 'aria-label': 'Dismiss message', text: '✕', onclick: () => node.remove() }));
  dom.toastStack.append(node);
  while (dom.toastStack.children.length > 3) dom.toastStack.firstElementChild.remove();
  setTimeout(() => node.remove(), type === 'error' || type === 'warn' ? 7000 : 3200);
}

/* ---------- 13. Layout, theme, keyboard ---------- */

function applyTheme() {
  const theme = state.ui.theme || (chrome.devtools.panels.themeName === 'dark' ? 'dark' : 'light');
  const dark = theme === 'dark';
  document.body.classList.toggle('dark', dark);
  dom.themeBtn.textContent = dark ? '☀️' : '🌙';
  dom.themeBtn.title = dark ? 'Switch to the light theme' : 'Switch to the dark theme';
  dom.themeBtn.setAttribute('aria-label', dom.themeBtn.title);
}

function toggleTheme() {
  saveUi({ theme: document.body.classList.contains('dark') ? 'light' : 'dark' });
  applyTheme();
}

function applyLayout() {
  document.documentElement.style.setProperty('--sidebar-width', `${state.ui.sidebarWidth}px`);
  dom.vResizer.setAttribute('aria-valuenow', String(state.ui.sidebarWidth));
  document.body.classList.toggle('sidebar-collapsed', state.ui.sidebarCollapsed);
  dom.mainPane.classList.toggle('drawer-max', state.drawerMax);
  dom.drawerMaxBtn.textContent = state.drawerMax ? '⤡ Restore' : '⤢ Max';
  dom.drawerMaxBtn.setAttribute('aria-pressed', String(state.drawerMax));
  for (const button of dom.layoutControls.querySelectorAll('[data-layout]')) {
    button.setAttribute('aria-pressed', String(button.dataset.layout === state.ui.layout));
  }
  applyInspectorSize();
}

function setDrawerMax(maximized, { auto = false } = {}) {
  state.drawerMax = maximized;
  state.drawerAutoMax = maximized && auto;
  applyLayout();
}

function setView(view) {
  document.body.dataset.view = view;
  if (view === 'detail') applyInspectorSize();
}

function toggleSidebar() {
  if (NARROW_MEDIA.matches) {
    setView(document.body.dataset.view === 'list' ? 'detail' : 'list');
    return;
  }
  saveUi({ sidebarCollapsed: !state.ui.sidebarCollapsed });
  applyLayout();
}

function showSidebar() {
  if (NARROW_MEDIA.matches) {
    setView('list');
  } else if (state.ui.sidebarCollapsed) {
    saveUi({ sidebarCollapsed: false });
    applyLayout();
  }
}

function focusSearch() {
  showSidebar();
  dom.keyInput.focus();
  dom.keyInput.select();
}

function focusEditor() {
  if (NARROW_MEDIA.matches) setView('detail');
  if (state.drawerMax) setDrawerMax(false);
  dom.editorBox.focus();
}

/** Pointer and keyboard behavior shared by both splitters. */
function makeResizer({ handle, bodyClass, read, write, commit, reset, keys }) {
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    handle.classList.add('resizing');
    document.body.classList.add(bodyClass);
    let moved = false;
    const move = (moveEvent) => {
      moved = true;
      write(read(moveEvent));
    };
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
      handle.classList.remove('resizing');
      document.body.classList.remove(bodyClass);
      if (moved) commit();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  });
  handle.addEventListener('dblclick', reset);
  handle.addEventListener('keydown', (event) => {
    if (keys[event.key]) {
      event.preventDefault();
      keys[event.key]();
      commit();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      reset();
    }
  });
}

function setSidebarWidth(width) {
  state.ui.sidebarWidth = Math.round(clamp(width, SIDEBAR_MIN, SIDEBAR_MAX));
  applyLayout();
}

function setInspectorHeight(height) {
  state.ui.inspectorHeight = Math.round(clamp(height, INSPECTOR_MIN, maxInspectorHeight()));
  applyInspectorSize();
}

function setupResizers() {
  makeResizer({
    handle: dom.vResizer,
    bodyClass: 'dragging-x',
    read: (event) => event.clientX - dom.sidebar.getBoundingClientRect().left,
    write: setSidebarWidth,
    commit: () => saveUi({}),
    reset: () => {
      setSidebarWidth(SIDEBAR_DEFAULT);
      saveUi({});
    },
    keys: {
      ArrowLeft: () => setSidebarWidth(state.ui.sidebarWidth - 20),
      ArrowRight: () => setSidebarWidth(state.ui.sidebarWidth + 20)
    }
  });
  makeResizer({
    handle: dom.hResizer,
    bodyClass: 'dragging-y',
    read: (event) => event.clientY - dom.inspector.getBoundingClientRect().top,
    write: setInspectorHeight,
    commit: () => saveUi({}),
    reset: () => {
      state.ui.inspectorHeight = null;
      applyInspectorSize();
      saveUi({});
    },
    keys: {
      ArrowUp: () => setInspectorHeight(dom.inspector.offsetHeight - 20),
      ArrowDown: () => setInspectorHeight(dom.inspector.offsetHeight + 20)
    }
  });
}

/** Arrow-key movement inside a tablist, as the ARIA tabs pattern expects. */
function wireTabs(tablist, activate) {
  tablist.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) activate(tab);
  });
  tablist.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    const next = tabs[(tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length];
    event.preventDefault();
    next.focus();
    activate(next);
  });
}

/**
 * Runs in the capture phase and stops handled events, so DevTools' own shortcut
 * forwarding (Escape, Ctrl+K and others) does not act on them as well.
 */
function handleKeydown(event) {
  if (event.isComposing) return;
  const handled = () => {
    event.preventDefault();
    event.stopPropagation();
  };
  const { target } = event;
  const mod = (event.ctrlKey || event.metaKey) && !event.altKey;
  const letter = event.key.toLowerCase();

  const top = modalStack[modalStack.length - 1];
  if (top) {
    if (event.key === 'Escape') {
      handled();
      closeModal(top.modal);
    } else if (event.key === 'Tab') {
      trapFocus(top.modal, event);
      event.stopPropagation();
    } else if (mod && event.key === 'Enter' && target.form) {
      handled();
      target.form.requestSubmit();
    }
    return;
  }

  if (state.setup.open) {
    if (event.key === 'Escape') {
      handled();
      dismissSetup();
    }
    return;
  }

  if (mod && !event.shiftKey && letter === 'k') {
    handled();
    focusSearch();
    return;
  }
  if (mod && !event.shiftKey && letter === 'b') {
    handled();
    toggleSidebar();
    return;
  }
  if (mod && !event.shiftKey && letter === 's') {
    handled();
    if (dom.panelPresets.contains(target)) savePresetDraft();
    else commitEditor();
    return;
  }
  if (mod && event.key === 'Enter' && target === dom.editorBox) {
    handled();
    commitEditor();
    return;
  }
  if (mod || event.altKey) return;

  const editable = target.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select');
  if (event.key === '/' && !editable) {
    handled();
    focusSearch();
    return;
  }

  const inSearch = target === dom.keyInput;
  if (inSearch && event.key === 'Escape' && dom.keyInput.value) {
    handled();
    dom.keyInput.value = '';
    state.query = '';
    applyFilter({ resetScroll: true });
    return;
  }
  if (inSearch && event.key === 'Enter') {
    handled();
    if (event.shiftKey) flipSelected();
    else dom.flagList.focus({ preventScroll: true });
    return;
  }

  // List navigation applies in the sidebar, or when nothing in particular has focus.
  const interactive = editable || target.closest('button, a, input, summary, [role="tab"], [role="separator"]');
  const inList = target === document.body || target === dom.flagList || (dom.sidebar.contains(target) && !interactive);
  if ((inList || inSearch) && !event.shiftKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    handled();
    moveSelection(event.key === 'ArrowDown' ? 1 : -1);
    return;
  }
  if (inList && !event.shiftKey && (event.key === ' ' || event.key === 'Enter')) {
    const flag = state.flagById.get(state.selectedId);
    if (!flag) return;
    handled();
    if (flag.toggle) flipFlag(flag.id);
    else if (event.key === 'Enter') focusEditor();
  }
}

function flipSelected() {
  const flag = state.flagById.get(state.selectedId);
  if (!flag) toast('Highlight a flag with ↑ or ↓ first.', 'info');
  else if (!flag.toggle) toast(`${flag.path} is not an ON/OFF value.`, 'info');
  else flipFlag(flag.id);
}

/* ---------- 14. Sync and startup ---------- */

let syncSeq = 0;
let latestSync = Promise.resolve();
let settleTimer = 0;

/** Re-reads the page. If a newer sync starts meanwhile, callers wait for that one instead. */
function syncFlags({ pulsePaths } = {}) {
  for (const path of pulsePaths || []) pendingPulse.add(path);
  syncSeq += 1;
  const run = runSync(syncSeq);
  latestSync = run;
  return run.then(() => (latestSync === run ? undefined : latestSync));
}

async function runSync(seq) {
  const previousHost = state.page.host;
  const wasReachable = state.page.reachable;
  let page;
  let profile = null;
  let harvests = [];
  try {
    const place = await evalInPage(pageGetLocation);
    page = { ...place, reachable: true, error: '' };
    profile = matchProfile(page);
    if (profile) {
      const read = await readSources(profile.sources);
      if (read.host !== page.host) {
        if (seq === syncSeq) scheduleSync();
        return;
      }
      harvests = read.harvests;
    }
  } catch (error) {
    page = { host: '', hostname: '', origin: '', reachable: false, error: error.message };
    profile = null;
    harvests = [];
  }
  if (seq !== syncSeq) return;

  const hostChanged = page.host !== previousHost || page.reachable !== wasReachable;
  const previousPath = state.flagById.get(state.selectedId)?.path;
  state.page = page;
  state.activeProfile = profile;
  state.syncedAt = page.reachable ? Date.now() : null;
  state.sourceData = new Map(harvests.map((harvest, index) => [profile.sources[index].id, harvest.data]));
  state.flags = harvests.flatMap((harvest) => harvest.flags);
  state.flagById = new Map(state.flags.map((flag) => [flag.id, flag]));
  state.flagByPath = new Map([...state.flags].reverse().map((flag) => [flag.path, flag]));
  if (hostChanged) {
    state.drafts.clear();
    state.sticky.clear();
  }
  if (!state.flagById.has(state.selectedId)) {
    // Follow the same path across a remapped source; keep the id if the flag is only gone for now.
    const samePath = previousPath && state.flagByPath.get(previousPath);
    if (samePath) state.selectedId = samePath.id;
    else if (hostChanged) state.selectedId = null;
  }

  renderHeader();
  renderScopeOptions();
  applyFilter();
  renderInspector();
  renderEnvironment();
  refreshPresetLive();
  renderAudit();
  syncSetup(hostChanged);
}

function syncSetup(hostChanged) {
  const { setup, page, activeProfile } = state;
  if (!page.reachable) return;
  if (!setup.open) {
    if (!activeProfile && setup.dismissedHost !== page.host) openSetup({ auto: true });
    return;
  }
  if (activeProfile && setup.auto && !setup.touched) {
    closeSetup();
    return;
  }
  if (hostChanged && !setup.touched) resetSetupForm();
  if (hostChanged) {
    renderSetup();
    runScan();
  }
}

function dismissSetup() {
  state.setup.dismissedHost = state.page.host;
  closeSetup();
  dom.flagList.focus({ preventScroll: true });
}

function renderHeader() {
  const { page, activeProfile } = state;
  dom.hostLabel.textContent = page.reachable ? page.host || page.origin : 'Not available';
  dom.hostLabel.title = page.reachable ? page.href : page.error;
  dom.profileLabel.hidden = !activeProfile;
  dom.profileLabel.textContent = activeProfile ? activeProfile.pattern : '';
  dom.profileLabel.title = activeProfile ? `Domain rule in use: ${activeProfile.pattern}` : '';
  dom.newFlagBtn.disabled = !page.reachable;
  dom.sourcesBtn.disabled = !page.reachable;
}

function setDirty(dirty) {
  dom.dirtyBanner.hidden = !dirty;
}

function reloadInspectedTab() {
  setDirty(false);
  chrome.devtools.inspectedWindow.reload({});
}

function scheduleSync() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    syncFlags();
    if (state.setup.open) runScan();
  }, NAVIGATION_SETTLE_MS);
}

function wireEvents() {
  dom.dirtyReloadBtn.addEventListener('click', reloadInspectedTab);
  dom.dirtyDismissBtn.addEventListener('click', () => setDirty(false));
  dom.sourcesBtn.addEventListener('click', () => (state.setup.open ? dismissSetup() : openSetup()));
  dom.newFlagBtn.addEventListener('click', openNewFlag);
  dom.syncBtn.addEventListener('click', async () => {
    await syncFlags();
    if (state.setup.open) runScan();
    toast(state.page.reachable ? 'Synced with the page' : state.page.error, state.page.reachable ? 'success' : 'error');
  });
  dom.reloadBtn.addEventListener('click', reloadInspectedTab);
  dom.themeBtn.addEventListener('click', toggleTheme);

  dom.toolsBtn.addEventListener('click', () => setView('detail'));
  dom.collapseBtn.addEventListener('click', toggleSidebar);
  dom.flagsListBtn.addEventListener('click', () => {
    showSidebar();
    dom.flagList.focus({ preventScroll: true });
  });
  dom.presetSelect.addEventListener('change', () => choosePreset(dom.presetSelect.value));
  dom.autoReloadChk.addEventListener('change', () => saveUi({ autoReload: dom.autoReloadChk.checked }));
  dom.applyPresetBtn.addEventListener('click', applySelectedPreset);

  const search = debounce(() => {
    state.query = dom.keyInput.value;
    applyFilter({ resetScroll: true });
  }, SEARCH_DEBOUNCE_MS);
  dom.keyInput.addEventListener('input', search);
  dom.clearSearchBtn.addEventListener('click', () => {
    dom.keyInput.value = '';
    state.query = '';
    applyFilter({ resetScroll: true });
    dom.keyInput.focus();
  });
  dom.scopeSelect.addEventListener('change', () => {
    state.scope = dom.scopeSelect.value;
    applyFilter({ resetScroll: true });
  });
  dom.filterChips.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-filter]');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    applyFilter({ resetScroll: true });
  });

  dom.flagList.addEventListener('mousedown', (event) => {
    // Keep focus on the list, not on a pill, so Space and the arrow keys keep working.
    if (event.target.closest('.pill')) {
      event.preventDefault();
      dom.flagList.focus({ preventScroll: true });
    }
  });
  dom.flagList.addEventListener('click', (event) => {
    const row = event.target.closest('.flag-row');
    if (!row) return;
    const pill = event.target.closest('.pill');
    selectFlag(row.dataset.id, { keepDrawer: Boolean(pill) });
    if (pill) flipFlag(row.dataset.id);
    else if (NARROW_MEDIA.matches) setView('detail');
  });
  dom.flagList.addEventListener('scroll', () => {
    const { scrollTop, clientHeight, scrollHeight } = dom.flagList;
    if (scrollTop + clientHeight > scrollHeight - 600) appendNextBatch();
  }, { passive: true });
  dom.listEmptyBtn.addEventListener('click', handleEmptyAction);

  dom.inspPill.addEventListener('click', () => flipFlag(state.selectedId));
  dom.flipBtn.addEventListener('click', () => flipFlag(state.selectedId));
  dom.deleteBtn.addEventListener('click', deleteSelectedFlag);
  dom.copyPathBtn.addEventListener('click', () => copyText(dom.inspPath.textContent, 'Path'));
  dom.copyValueBtn.addEventListener('click', () => {
    const flag = state.flagById.get(state.selectedId);
    if (flag) copyText(typeof flag.value === 'string' ? flag.value : serializeForEditor(flag.value), 'Value');
  });
  dom.editorBox.addEventListener('input', handleEditorInput);
  dom.editorBox.addEventListener('blur', () => setTimeout(renderInspector, 0));
  dom.formatBtn.addEventListener('click', formatEditor);
  dom.addToPresetBtn.addEventListener('click', openAddToPreset);
  dom.commitBtn.addEventListener('click', commitEditor);

  wireTabs(dom.drawerTabs, (tab) => {
    showDrawerTab(tab.dataset.tab);
    // A short panel cannot fit both halves, so opening a tool gives it the space until a flag is selected.
    if (!state.drawerMax && dom.mainPane.clientHeight < SHORT_PANE_HEIGHT) setDrawerMax(true, { auto: true });
  });
  dom.layoutControls.addEventListener('click', (event) => {
    const button = event.target.closest('[data-layout]');
    if (!button) return;
    saveUi({ layout: button.dataset.layout });
    applyLayout();
  });
  dom.drawerMaxBtn.addEventListener('click', () => setDrawerMax(!state.drawerMax));

  dom.auditClearBtn.addEventListener('click', clearAudit);

  dom.presetNewBtn.addEventListener('click', createPreset);
  dom.presetImportBtn.addEventListener('click', () => dom.presetImportFile.click());
  dom.presetImportFile.addEventListener('change', async () => {
    const files = [...dom.presetImportFile.files];
    dom.presetImportFile.value = '';
    await importPresets(files);
  });
  dom.presetExportBtn.addEventListener('click', exportSelectedPreset);
  dom.presetNameInput.addEventListener('input', markPresetDirty);
  dom.presetAddRowBtn.addEventListener('click', addPresetRow);
  dom.presetSaveBtn.addEventListener('click', async () => {
    if (await savePresetDraft()) toast('Preset saved', 'success');
  });
  dom.presetApplyBtn.addEventListener('click', applySelectedPreset);
  dom.presetDeleteBtn.addEventListener('click', deleteSelectedPreset);

  dom.stateTermInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    runStateSearch(event.shiftKey);
  });
  dom.statePathInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') runStateSearch(event.shiftKey);
  });
  dom.statePartialBtn.addEventListener('click', () => runStateSearch(false));
  dom.stateExactBtn.addEventListener('click', () => runStateSearch(true));
  dom.stateFilterInput.addEventListener('input', debounce(() => {
    state.search.filter = dom.stateFilterInput.value.trim();
    renderStateGroups();
  }, SEARCH_DEBOUNCE_MS));
  dom.stateCollapseBtn.addEventListener('click', toggleAllStateGroups);

  dom.envResetBtn.addEventListener('click', resetConfiguredSources);
  dom.envClearLocalBtn.addEventListener('click', () => clearOriginStorage('localStorage'));
  dom.envClearSessionBtn.addEventListener('click', () => clearOriginStorage('sessionStorage'));

  dom.setupCloseBtn.addEventListener('click', dismissSetup);
  dom.domainPatternInput.addEventListener('input', () => setPattern(dom.domainPatternInput.value));
  dom.useRootBtn.addEventListener('click', () => setPattern(dom.useRootBtn.dataset.pattern));
  dom.useHostBtn.addEventListener('click', () => setPattern(dom.useHostBtn.dataset.pattern));
  dom.useAllBtn.addEventListener('click', () => setPattern('*'));
  dom.profileSelect.addEventListener('change', renderProfileButtons);
  dom.profileLoadBtn.addEventListener('click', loadSelectedProfile);
  dom.profileCloneBtn.addEventListener('click', cloneSelectedProfile);
  dom.sourcesExportBtn.addEventListener('click', exportSources);
  dom.sourcesImportBtn.addEventListener('click', () => dom.sourcesImportFile.click());
  dom.sourcesImportFile.addEventListener('change', async () => {
    const [file] = dom.sourcesImportFile.files;
    dom.sourcesImportFile.value = '';
    if (file) await importSources(file);
  });
  wireTabs(dom.scanTabs, (tab) => {
    state.setup.storage = tab.dataset.storage;
    markTabs(dom.scanTabs, (item) => item === tab);
    dom.scanPanel.setAttribute('aria-labelledby', tab.id);
    runScan();
  });
  dom.rescanBtn.addEventListener('click', runScan);
  dom.srcStorage.addEventListener('change', renderSourceForm);
  dom.srcMode.addEventListener('change', renderSourceForm);
  dom.srcKey.addEventListener('input', () => {
    dom.srcKey.removeAttribute('aria-invalid');
    state.setup.touched = true;
    renderStaged();
  });
  dom.sourceForm.addEventListener('submit', (event) => {
    event.preventDefault();
    submitSourceForm();
  });
  dom.srcCancelBtn.addEventListener('click', () => {
    resetSourceForm();
    renderStaged();
  });
  dom.setupResetBtn.addEventListener('click', resetDomainMapping);
  dom.setupSaveBtn.addEventListener('click', saveSetup);

  dom.newFlagSource.addEventListener('change', renderNewFlagForm);
  dom.newFlagKey.addEventListener('input', renderNewFlagForm);
  dom.newFlagValue.addEventListener('input', renderNewFlagForm);
  dom.newFlagTemplates.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-template]');
    if (!chip) return;
    dom.newFlagValue.value = chip.dataset.template;
    renderNewFlagForm();
  });
  dom.newFlagForm.addEventListener('submit', (event) => {
    event.preventDefault();
    createFlag();
  });
  dom.newFlagCancelBtn.addEventListener('click', () => closeModal(dom.newFlagModal));

  dom.addToPresetSelect.addEventListener('change', () => {
    dom.addToPresetNameField.hidden = Boolean(dom.addToPresetSelect.value);
    if (!dom.addToPresetSelect.value) dom.addToPresetName.focus();
  });
  dom.addToPresetValue.addEventListener('input', () => renderSyntaxBadge(dom.addToPresetBadge, dom.addToPresetValue.value));
  dom.addToPresetForm.addEventListener('submit', (event) => {
    event.preventDefault();
    saveAddToPreset();
  });
  dom.addToPresetCancelBtn.addEventListener('click', () => closeModal(dom.addToPresetModal));

  dom.confirmCancelBtn.addEventListener('click', () => closeModal(dom.confirmActionModal));
  dom.confirmOkBtn.addEventListener('click', acceptConfirm);
  for (const modal of [dom.newFlagModal, dom.addToPresetModal, dom.confirmActionModal]) {
    // mousedown, so releasing a text selection outside the card does not close the dialog.
    modal.addEventListener('mousedown', (event) => {
      if (event.target !== modal) return;
      event.preventDefault();
      closeModal(modal);
    });
  }

  setupResizers();
  window.addEventListener('keydown', handleKeydown, true);
  window.addEventListener('resize', debounce(applyInspectorSize, 60));

  chrome.devtools.network.onNavigated.addListener(() => {
    setDirty(false);
    scheduleSync();
  });
  chrome.storage.onChanged.addListener(handleExternalChange);
}

/** Picks up changes saved by FlagLens in another DevTools window. */
function handleExternalChange(changes, area) {
  if (area !== 'local') return;
  if (changes.lastWriter && changes.lastWriter.newValue && changes.lastWriter.newValue.id === INSTANCE_ID) return;
  if (changes.auditLog) {
    state.audit = changes.auditLog.newValue || [];
    renderAudit();
  }
  if (changes.presets) {
    state.presets = (changes.presets.newValue || []).map(normalizePreset).filter(Boolean);
    if (state.presetDraft && !state.presetDraft.dirty) state.presetDraft = null;
    renderPresets();
  }
  if (changes.domainProfiles) {
    state.profiles = (changes.domainProfiles.newValue || []).map(normalizeProfile).filter(Boolean);
    syncFlags();
  }
}

/** Called by devtools.js each time the user switches back to this panel. */
window.__flaglensOnPanelShown = () => {
  if (!state.consented) return;
  applyInspectorSize();
  syncFlags();
  if (state.setup.open) runScan();
};

function isConsentCurrent(consent) {
  return isPlainObject(consent) && consent.version >= CONSENT_VERSION;
}

/** Shows the privacy notice and waits until the user agrees, here or in another DevTools window. */
function requestConsent() {
  dom.consentView.hidden = false;
  return new Promise((resolve) => {
    const finish = () => {
      chrome.storage.onChanged.removeListener(onChanged);
      dom.consentView.hidden = true;
      resolve();
    };
    const onChanged = (changes, area) => {
      if (area === 'local' && changes.consent && isConsentCurrent(changes.consent.newValue)) finish();
    };
    chrome.storage.onChanged.addListener(onChanged);
    dom.consentAgreeBtn.addEventListener('click', async () => {
      await storageSet({ consent: { version: CONSENT_VERSION, agreedAt: Date.now() } });
      finish();
    }, { once: true });
  });
}

/** Loads everything FlagLens has saved. Returns the saved consent, if any. */
async function loadSaved() {
  try {
    const saved = await storageGet({ ui: {}, domainProfiles: [], presets: [], auditLog: [], consent: null });
    state.ui = { ...DEFAULT_UI, ...saved.ui };
    state.profiles = saved.domainProfiles.map(normalizeProfile).filter(Boolean);
    state.presets = saved.presets.map(normalizePreset).filter(Boolean);
    state.audit = saved.auditLog;
    return saved.consent;
  } catch (error) {
    toast(`Could not load saved FlagLens settings: ${error.message}`, 'error');
    return null;
  }
}

async function start() {
  const consent = await loadSaved();
  applyTheme();
  const firstRun = !isConsentCurrent(consent);
  if (firstRun) {
    await requestConsent();
    await loadSaved();
    applyTheme();
  }
  state.consented = true;
  dom.appHeader.hidden = false;
  dom.workspace.hidden = false;

  dom.autoReloadChk.checked = state.ui.autoReload;
  applyLayout();
  showDrawerTab(state.ui.drawerTab, { persist: false });
  wireEvents();
  renderPresets();
  renderAudit();
  await syncFlags();
  // The button that had focus is gone, so give keyboard users a place to continue from.
  if (firstRun) (state.setup.open ? dom.domainPatternInput : dom.flagList).focus({ preventScroll: true });
}

start();
