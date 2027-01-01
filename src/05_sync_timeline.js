// === MODULE: 05_sync_timeline.js — Синхронизация с Synology, кэш file_view, прогресс и автозапуск серий ===
  // =========================================================================
  // АККАУНТЫ И ТИХАЯ ЛОКАЛЬНО-ПЕРВАЯ СИНХРОНИЗАЦИЯ С СЕРВЕРОМ (v57)
  // =========================================================================
  var ACCOUNT_COLORS = [
    { name: '🟡 Золотой', hex: '#f5c518' },
    { name: '🟠 Янтарный', hex: '#f59e0b' },
    { name: '🍊 Оранжевый', hex: '#f97316' },
    { name: '🔴 Рубиновый', hex: '#ef4444' },
    { name: '🪸 Коралловый', hex: '#fb7185' },
    { name: '🌺 Малиновый', hex: '#ec4899' },
    { name: '🟣 Фиолетовый', hex: '#a78bfa' },
    { name: '🌌 Индиго', hex: '#818cf8' },
    { name: '🔵 Синий', hex: '#3b82f6' },
    { name: '🩵 Голубой', hex: '#38bdf8' },
    { name: '🧊 Бирюзовый', hex: '#2dd4bf' },
    { name: '🟢 Изумрудный', hex: '#46d369' },
    { name: '🍏 Лаймовый', hex: '#a3e635' },
    { name: '⚪ Белый', hex: '#ffffff' }
  ];
  var TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  var syncPushTimer = null;
  var syncInProgress = false;
  var startupSyncPending = false;
  var syncLastStatus = 'local'; // 'local' | 'ok' | 'syncing' | 'offline' | 'auth_error'

  function getTorsherLampIconSvg(accentColor) {
    var col = accentColor || '#f5c518';
    return (
      '<svg viewBox="0 0 24 24" fill="none">' +
        '<path d="M7 3.2h10l2.4 7.3H4.6L7 3.2z" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '" stroke-width="1.9" stroke-linejoin="round"/>' +
        '<path d="M12 10.5v9.8" stroke="' + col + '" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M7.5 20.8h9" stroke="' + col + '" stroke-width="2.1" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  function getTorsherAccountIconSvg(accentColor) {
    var col = accentColor || 'currentColor';
    return (
      '<svg viewBox="0 0 24 24" fill="none">' +
        // Абажур торшера на голове
        '<path d="M7.2 2.8h9.6L19 9.2H5L7.2 2.8z" fill="none" stroke="' + col + '" stroke-width="1.9" stroke-linejoin="round"/>' +
        // Голова под абажуром
        '<path d="M9.4 9.5a2.6 2.6 0 0 0 5.2 0" fill="none" stroke="' + col + '" stroke-width="1.7" stroke-linecap="round"/>' +
        // Плечи человечка
        '<path d="M5.2 20.6c0-3.4 3-5.6 6.8-5.6s6.8 2.2 6.8 5.6" fill="none" stroke="' + col + '" stroke-width="1.9" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  var ADULT_AVATAR_GROUPS = [
    { id: 'men', title: '👨 Мужчины' },
    { id: 'women', title: '👩 Женщины' },
    { id: 'symbols', title: '🛋️ Символы' }
  ];

  var ADULT_AVATARS = [
    // Мужчины (без кепок, без бород, без седины)
    { id: 'man_young', name: 'Молодой парень', emoji: '🧑', group: 'men', supportsGlasses: true },
    { id: 'man_classic', name: 'Мужчина (классика)', emoji: '👨', group: 'men', supportsGlasses: true },
    { id: 'man_blond', name: 'Мужчина (светлый)', emoji: '🧑‍💼', group: 'men', supportsGlasses: true },
    { id: 'man_mature', name: 'Зрелый мужчина', emoji: '👔', group: 'men', supportsGlasses: true },
    { id: 'man_cool', name: 'Киноман', emoji: '😎', group: 'men', supportsGlasses: false },
    // Женщины (современные, без седины)
    { id: 'woman_young', name: 'Молодая девушка', emoji: '👧', group: 'women', supportsGlasses: true },
    { id: 'woman_ponytail', name: 'Девушка (хвост)', emoji: '🏃‍♀️', group: 'women', supportsGlasses: true },
    { id: 'woman_bob', name: 'Женщина (каре)', emoji: '👩', group: 'women', supportsGlasses: true },
    { id: 'woman_waves', name: 'Женщина (локоны)', emoji: '💃', group: 'women', supportsGlasses: true },
    { id: 'woman_mature_bob', name: 'Зрелая (стильный боб)', emoji: '✨', group: 'women', supportsGlasses: true },
    { id: 'woman_mature_waves', name: 'Зрелая (укладка)', emoji: '💫', group: 'women', supportsGlasses: true },
    { id: 'woman_cool', name: 'Киноманка', emoji: '🕶️', group: 'women', supportsGlasses: false },
    // Символы
    { id: 'torsher', name: 'Торшер', emoji: '🛋️', group: 'symbols', supportsGlasses: false },
    { id: 'projector', name: 'Кинопроектор', emoji: '🎬', group: 'symbols', supportsGlasses: false },
    { id: 'clapper', name: 'Кинохлопушка', emoji: '🎞️', group: 'symbols', supportsGlasses: false },
    { id: 'crown', name: 'Корона', emoji: '👑', group: 'symbols', supportsGlasses: false },
    { id: 'gamepad', name: 'Геймпад', emoji: '🎮', group: 'symbols', supportsGlasses: false },
    { id: 'coffee', name: 'Уютный вечер', emoji: '☕', group: 'symbols', supportsGlasses: false }
  ];

  function parseAdultAvatarId(raw) {
    var s = String(raw || 'torsher').trim();
    var hasGlasses = false;
    if (s.slice(-8) === ':glasses') {
      hasGlasses = true;
      s = s.slice(0, -8);
    }
    var found = null;
    for (var i = 0; i < ADULT_AVATARS.length; i++) {
      if (ADULT_AVATARS[i].id === s) { found = ADULT_AVATARS[i]; break; }
    }
    if (!found) return { baseId: 'torsher', glasses: false, item: ADULT_AVATARS[12] };
    return { baseId: found.id, glasses: !!(hasGlasses && found.supportsGlasses), item: found };
  }

  function findAdultAvatarMeta(raw) {
    var p = parseAdultAvatarId(raw);
    return {
      item: p.item,
      baseId: p.baseId,
      glasses: p.glasses,
      label: p.item.emoji + ' ' + p.item.name + (p.glasses ? ' (в очках)' : '')
    };
  }

  function getAdultAvatarSvg(avatarId, accentColor, isMini) {
    var parsed = parseAdultAvatarId(avatarId);
    var id = parsed.baseId;
    var glasses = parsed.glasses;
    var col = accentColor || '#f5c518';
    if (id === 'torsher') {
      return getTorsherAccountIconSvg(col);
    }
    var cls = isMini ? 'ru-adult-svg ru-adult-svg--mini' : 'ru-adult-svg';
    var cachedAvMod = (typeof getCachedServerModule === 'function') ? getCachedServerModule('avatars_pack') : null;
    var srvAdultTpl = (cachedAvMod && cachedAvMod.data && cachedAvMod.data.adultSvgBodies && cachedAvMod.data.adultSvgBodies[id]) || '';
    var glassesSvg = glasses
      ? ('<g stroke="#1e293b" stroke-width="2.1" fill="#e0f2fe" fill-opacity="0.28">' +
          '<rect x="19" y="25.5" width="11" height="7.5" rx="3"/>' +
          '<rect x="34" y="25.5" width="11" height="7.5" rx="3"/>' +
          '<line x1="30" y1="29" x2="34" y2="29" stroke-width="1.9"/>' +
         '</g>')
      : '';
    if (srvAdultTpl) {
      return '<svg class="' + cls + '" viewBox="0 0 64 64" width="64" height="64" xmlns="http://www.w3.org/2000/svg">' + srvAdultTpl.split('__COL__').join(col) + glassesSvg + '</svg>';
    }
    return getTorsherAccountIconSvg(col);
  }

  // === МОДУЛЬНАЯ ЗАГРУЗКА С СЕРВЕРА (Вариант Б v0.99.118) + ЕДИНЫЙ /api/bootstrap + ТЕЛЕМЕТРИЯ ===
  var serverModuleMemCache = {};

  function getCachedServerModule(name) {
    if (serverModuleMemCache[name]) return serverModuleMemCache[name];
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_srv_mod_' + name, '');
      var parsed = typeof raw === 'string' ? (raw ? JSON.parse(raw) : null) : raw;
      if (parsed && typeof parsed === 'object' && parsed.data) {
        serverModuleMemCache[name] = parsed;
        return parsed;
      }
    } catch (e) {
      logSilentError('srvMod:read:' + name, e);
    }
    return null;
  }

  function saveCachedServerModule(name, sha256, data) {
    var rec = { sha256: String(sha256 || ''), data: data, cachedAt: Date.now() };
    serverModuleMemCache[name] = rec;
    safeStorageSet(PLUGIN_ID + '_srv_mod_' + name, JSON.stringify(rec));
    return rec;
  }

  function fetchAndCacheServerModule(name, expectedSha, cb) {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    var srv = getEffectiveServerUrl(acc);
    if (!srv) {
      if (typeof cb === 'function') cb(false, getCachedServerModule(name));
      return;
    }
    var cur = getCachedServerModule(name);
    if (cur && expectedSha && cur.sha256 === expectedSha) {
      if (typeof cb === 'function') cb(true, cur);
      return;
    }
    var pathMap = { help_tv: '/api/help/tv', avatars_pack: '/api/avatars/catalog', config_presets: '/api/config/presets' };
    var rel = pathMap[name] || ('/api/client/modules/' + encodeURIComponent(name));
    var tok = String((acc && (acc.token || acc.key)) || '').trim();
    httpJsonRequest('GET', srv + rel, tok, null, 7000, function (err, status, data) {
      if (!err && status === 200 && data && data.ok) {
        var sha = expectedSha || String(data.version || Date.now());
        var saved = saveCachedServerModule(name, sha, data);
        if (typeof cb === 'function') cb(true, saved);
      } else {
        if (typeof cb === 'function') cb(false, cur);
      }
    });
  }

  function runServerBootstrap(cb) {
    try {
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      var srv = getEffectiveServerUrl(acc);
      var tok = String((acc && (acc.token || acc.key)) || '').trim();
      if (!srv || !tok || typeof httpJsonRequest !== 'function') {
        if (typeof cb === 'function') cb(false, null);
        return;
      }
      httpJsonRequest('GET', srv + '/api/bootstrap', tok, null, 6000, function (err, status, data) {
        if (err || status !== 200 || !data || !data.ok) {
          if (typeof cb === 'function') cb(false, null);
          return;
        }
        // 1. Мгновенно гидрируем метаданные профиля (цвет, аватар, PIN)
        if (data.me && acc && typeof updateAccountRecord === 'function') {
          var patch = {};
          if (data.me.color && /^#[0-9a-fA-F]{6}$/.test(data.me.color) && !acc.isKids && acc.color !== data.me.color) patch.color = data.me.color;
          if (data.me.avatar && /^[a-z0-9_]{2,32}(:glasses)?$/.test(data.me.avatar) && !acc.isKids && (acc.avatar || 'torsher') !== data.me.avatar) patch.avatar = data.me.avatar;
          if (data.me.kidsAvatar && acc.isKids && acc.kidsAvatar !== data.me.kidsAvatar) patch.kidsAvatar = data.me.kidsAvatar;
          if (data.me.kidsColor && acc.isKids && acc.kidsColor !== data.me.kidsColor) patch.kidsColor = data.me.kidsColor;
          if (Object.keys(patch).length) {
            updateAccountRecord(acc.id, patch);
            if (typeof updateHeaderAccountIcon === 'function') updateHeaderAccountIcon();
          }
        }
        // 2. В фоне обновляем только те серверные модули, у которых изменился SHA-256
        if (data.modules && typeof data.modules === 'object') {
          var modNames = ['help_tv', 'avatars_pack', 'config_presets'];
          for (var mi = 0; mi < modNames.length; mi++) {
            (function (mn, idx) {
              var info = data.modules[mn];
              if (!info || !info.sha256) return;
              var cached = getCachedServerModule(mn);
              if (!cached || cached.sha256 !== info.sha256) {
                setTimeout(function () {
                  fetchAndCacheServerModule(mn, info.sha256);
                }, 800 + idx * 900);
              }
            })(modNames[mi], mi);
          }
        }
        // 3. Синхронизируем серверный гейт отладочного логирования (v0.99.157 / server v8.31)
        try {
          if (typeof setServerDebugGateState === 'function') {
            var srvDbgOn = !!(data.debugLogging ? data.debugLogging.enabled : (data.features && data.features.debugLogging));
            var srvDbgExp = (data.debugLogging && data.debugLogging.expiresAt) ? Number(data.debugLogging.expiresAt) : 0;
            setServerDebugGateState(srvDbgOn, srvDbgExp);
          }
        } catch (eDbgGate) {}
        if (typeof cb === 'function') cb(true, data);
      });
    } catch (e) {
      if (typeof cb === 'function') cb(false, null);
    }
  }


  // === ВАРИАНТ В (v0.99.123 / server.js v8.20): ДИНАМИЧЕСКИЕ ПРЕСЕТЫ И СЕРВЕРНЫЙ ДЕЛЬТА-MERGE ===
  var serverNoDeltaMergeMap = {};
  var syncLastRevByAcc = {};

  function getDynamicServerPresets() {
    var mod = getCachedServerModule('config_presets');
    return (mod && mod.data && typeof mod.data === 'object') ? mod.data : null;
  }

  function getDynamicStopWords() {
    var p = getDynamicServerPresets();
    return (p && Array.isArray(p.stopWords) && p.stopWords.length) ? p.stopWords : null;
  }

  function pushDeltaMergeToServer(acc, localSnap, opts, onResult) {
    try {
      var server = getEffectiveServerUrl(acc);
      var key = String((acc && (acc.token || acc.key)) || '').trim();
      if (!server || !key || serverNoDeltaMergeMap[server]) {
        if (typeof onResult === 'function') onResult({ fallback: true });
        return;
      }
      var payload = {
        plugin: 'torsher',
        baseRev: Number(syncLastRevByAcc[acc.id] || 0) || 0,
        delta: localSnap
      };
      if (typeof debugTrace === 'function') debugTrace('SYNC', 'pushDeltaMergeToServer start', { baseRev: payload.baseRev });
      httpJsonRequest('POST', server + '/api/sync/merge', key, payload, 5000, function (err, status, data, respEtag) {
        if (status === 404 || status === 405) {
          serverNoDeltaMergeMap[server] = true;
          if (typeof onResult === 'function') onResult({ fallback: true });
          return;
        }
        if (err || status === 0 || status >= 500) {
          if (typeof onResult === 'function') onResult({ offline: true });
          return;
        }
        if (status === 401 || status === 403) {
          if (typeof onResult === 'function') onResult({ authError: true });
          return;
        }
        if (status === 200 && data && data.ok && data.snapshot && data.snapshot.plugin === 'torsher') {
          if (data.rev) syncLastRevByAcc[acc.id] = Number(data.rev) || 0;
          var et = respEtag || data.etag || '';
          if (et) syncLastEtagByAcc[acc.id] = et;
          if (typeof onResult === 'function') onResult({ ok: true, snapshot: data.snapshot, rev: data.rev || 0, etag: et });
          return;
        }
        if (typeof onResult === 'function') onResult({ fallback: true });
      });
    } catch (e) {
      if (typeof onResult === 'function') onResult({ fallback: true });
    }
  }

  function sendPerfReportToServer(cb) {
    try {
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      var srv = getEffectiveServerUrl(acc);
      var tok = String((acc && (acc.token || acc.key)) || '').trim();
      if (!srv || !tok || typeof httpJsonRequest !== 'function') {
        if (typeof cb === 'function') cb(false);
        return;
      }
      var devName = '';
      var devType = '';
      try {
        if (typeof getCurrentDeviceRecord === 'function') {
          var d = getCurrentDeviceRecord();
          if (d) { devName = d.name || ''; devType = d.type || ''; }
        }
      } catch (eD) {}
      var payload = {
        deviceName: devName || (isAndroidTvDevice() ? 'Android TV' : 'Mobile/Tablet'),
        deviceType: devType || (isAndroidTvDevice() ? 'tv_box' : 'tablet'),
        pluginVersion: PLUGIN_VER,
        longTasks: torsherPerfStats ? torsherPerfStats.longTasks : 0,
        maxMs: torsherPerfStats ? torsherPerfStats.maxMs : 0,
        bySource: torsherPerfStats ? torsherPerfStats.bySource : {},
        recent: torsherPerfStats ? torsherPerfStats.recent : []
      };
      httpJsonRequest('POST', srv + '/api/diagnostics/perf', tok, payload, 6000, function (err, status, data) {
        if (typeof cb === 'function') cb(!err && status === 200 && data && data.ok);
      });
    } catch (e) {
      if (typeof cb === 'function') cb(false);
    }
  }

  function sendDebugTraceBatchToServer(manual, cb) {
    try {
      if (!manual && !serverDebugLoggingEnabled) {
        if (typeof cb === 'function') cb(false, 'server_disabled', 0);
        return;
      }
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      var srv = getEffectiveServerUrl(acc);
      var tok = String((acc && (acc.token || acc.key)) || '').trim();
      if (!srv || !tok || typeof httpJsonRequest !== 'function') {
        if (typeof cb === 'function') cb(false, 'no_server', 0);
        return;
      }
      var startIdx = manual ? 0 : Math.max(0, torsherDebugUnsentIdx);
      var slice = torsherDebugTrace.slice(startIdx);
      if (!slice.length && !manual) {
        if (typeof cb === 'function') cb(true, 'empty', 0);
        return;
      }
      var devName = '';
      var devType = '';
      try {
        if (typeof getCurrentDeviceRecord === 'function') {
          var d = getCurrentDeviceRecord();
          if (d) { devName = d.name || ''; devType = d.type || ''; }
        }
      } catch (eD) {}
      var payload = {
        deviceName: devName || (isAndroidTvDevice() ? 'Android TV' : (typeof isWebOsDevice === 'function' && isWebOsDevice() ? 'LG WebOS' : 'Android/Browser')),
        deviceType: devType || (isAndroidTvDevice() ? 'tv_box' : 'mobile'),
        pluginVersion: PLUGIN_VER,
        passport: (manual || startIdx === 0) ? getDebugSessionPassport() : null,
        entries: slice
      };
      var sentUpTo = torsherDebugTrace.length;
      httpJsonRequest('POST', srv + '/api/debug/logs', tok, payload, 8000, function (err, status, data) {
        if (status === 403 && data && data.error === 'debug_logging_disabled') {
          if (typeof setServerDebugGateState === 'function') setServerDebugGateState(false, 0);
          if (typeof cb === 'function') cb(false, 'server_disabled', 0);
          return;
        }
        if (!err && status === 200 && data && data.ok) {
          torsherDebugUnsentIdx = Math.max(torsherDebugUnsentIdx, sentUpTo);
          if (typeof setServerDebugGateState === 'function') {
            setServerDebugGateState(true, data.expiresAt || (Date.now() + 24 * 60 * 60 * 1000));
          }
          if (typeof cb === 'function') cb(true, 'ok', Number(data.entriesAdded || slice.length));
          return;
        }
        if (typeof cb === 'function') cb(false, 'http_error', 0);
      });
    } catch (e) {
      if (typeof cb === 'function') cb(false, 'exception', 0);
    }
  }

  if (typeof window !== 'undefined') {
    window.__ruTorsherCore = {
      version: PLUGIN_VER,
      verNum: PLUGIN_VER_NUM,
      getCachedServerModule: getCachedServerModule,
      fetchAndCacheServerModule: fetchAndCacheServerModule,
      runServerBootstrap: runServerBootstrap
    };
  }

  function normalizeServerUrl(url) {
    var s = String(url || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s) && (s.indexOf('.') !== -1 || s.indexOf(':') !== -1)) {
      var isLocalOrIp = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(\/|$)/i.test(s);
      s = (isLocalOrIp ? 'http://' : 'https://') + s;
    }
    return s.replace(/\/+$/, '');
  }

  function getSyncDefaultServer() {
    try {
      return normalizeServerUrl(Lampa.Storage.get(PLUGIN_ID + '_sync_server', ''));
    } catch (e) {
      return '';
    }
  }

  function isSyncServerViaCode() {
    try {
      return !!getBool('sync_server_via_code', false) && !!getSyncDefaultServer();
    } catch (e) {
      return false;
    }
  }

  function getSyncServerDisplayName(acc) {
    if (acc && acc.server) return acc.server;
    var raw = getSyncDefaultServer();
    if (!raw) return '';
    if (isSyncServerViaCode()) return 'Торшер Sync';
    return raw;
  }

  function setSyncDefaultServer(url, opts) {
    var norm = normalizeServerUrl(url);
    try {
      safeStorageSet(PLUGIN_ID + '_sync_server', norm);
      var viaCode = !!(opts && opts.viaCode && norm);
      setBool('sync_server_via_code', viaCode);
    } catch (e) {
      logSilentError('sync:setDefaultServer', e);
    }
    return norm;
  }

  function getSettingsUpdatedAt() {
    try {
      var n = parseInt(Lampa.Storage.get(PLUGIN_ID + '_settings_updated_at', '0'), 10);
      return isNaN(n) ? 0 : n;
    } catch (e) {
      return 0;
    }
  }

  function markSettingsUpdated() {
    safeStorageSet(PLUGIN_ID + '_settings_updated_at', String(Date.now()));
  }

  function getAccountsList() {
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_accounts', null);
      if (typeof raw === 'string') raw = JSON.parse(raw);
      if (Array.isArray(raw) && raw.length) return raw;
    } catch (e) {
      logSilentError('accounts:read', e);
    }
    return [];
  }

  function saveAccountsList(list) {
    safeStorageSet(PLUGIN_ID + '_accounts', Array.isArray(list) ? list : []);
  }

  function cleanupGhostDefaultAccount(list) {
    try {
      if (!Array.isArray(list) || list.length < 2) return list;
      var hasOtherReal = false;
      var ghostIdx = -1;
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if (!a) continue;
        if (
          a.id === 'acc_default' &&
          !a.key &&
          !a.token &&
          !a.isKids &&
          !a.lastSyncAt &&
          (!a.name || a.name === 'Основной')
        ) {
          var snap = null;
          try { snap = loadProfileLocalSnapshot('acc_default'); } catch (eSn) {}
          var hasItems = !!(snap && ((snap.watching_list && snap.watching_list.length) || (snap.favorites_list && snap.favorites_list.length) || (snap.watched_list && snap.watched_list.length)));
          if (!hasItems) ghostIdx = i;
        } else {
          hasOtherReal = true;
        }
      }
      if (ghostIdx !== -1 && hasOtherReal) {
        var cleaned = list.filter(function (_, idx) { return idx !== ghostIdx; });
        saveAccountsList(cleaned);
        try {
          var curAct = String(Lampa.Storage.get(PLUGIN_ID + '_active_account', '') || '');
          if (!curAct || curAct === 'acc_default') {
            Lampa.Storage.set(PLUGIN_ID + '_active_account', cleaned[0].id);
          }
        } catch (eAct) {}
        return cleaned;
      }
    } catch (eCl) {
      logSilentError('accounts:cleanupGhost', eCl);
    }
    return list;
  }

  function ensureDefaultAccount() {
    var list = cleanupGhostDefaultAccount(getAccountsList());
    if (!list.length) {
      var defAcc = {
        id: 'acc_default',
        name: 'Основной',
        server: '',
        key: '',
        color: '#f5c518',
        lastSyncAt: 0,
        lastSyncStatus: 'local',
        dirty: false
      };
      list = [defAcc];
      saveAccountsList(list);
      try { Lampa.Storage.set(PLUGIN_ID + '_active_account', defAcc.id); } catch (e) {}
      return defAcc;
    }
    var activeId = '';
    try { activeId = String(Lampa.Storage.get(PLUGIN_ID + '_active_account', '') || ''); } catch (e) {}
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === activeId) return list[i];
    }
    try { Lampa.Storage.set(PLUGIN_ID + '_active_account', list[0].id); } catch (e) {}
    return list[0];
  }

  function getActiveAccount() {
    return ensureDefaultAccount();
  }

  function getAccountById(accId) {
    var list = getAccountsList();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === accId) return list[i];
    }
    return null;
  }

  function updateAccountRecord(accId, patch) {
    var list = getAccountsList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === accId) {
        for (var k in patch) {
          if (Object.prototype.hasOwnProperty.call(patch, k)) list[i][k] = patch[k];
        }
        saveAccountsList(list);
        return list[i];
      }
    }
    return null;
  }

  function getEffectiveServerUrl(acc) {
    var s = acc && acc.server ? normalizeServerUrl(acc.server) : '';
    return s || getSyncDefaultServer();
  }

  function getTombstones() {
    var empty = { watching_list: {}, favorites_list: {}, watched_list: {}, hidden_list: {} };
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_tombstones', null);
      if (typeof raw === 'string') raw = JSON.parse(raw);
      if (raw && typeof raw === 'object') {
        return {
          watching_list: raw.watching_list && typeof raw.watching_list === 'object' ? raw.watching_list : {},
          favorites_list: raw.favorites_list && typeof raw.favorites_list === 'object' ? raw.favorites_list : {},
          watched_list: raw.watched_list && typeof raw.watched_list === 'object' ? raw.watched_list : {},
          hidden_list: raw.hidden_list && typeof raw.hidden_list === 'object' ? raw.hidden_list : {}
        };
      }
    } catch (e) {}
    return empty;
  }

  function saveTombstones(ts) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_tombstones', pruneTombstones(ts));
    } catch (e) {}
  }

  function pruneTombstones(ts) {
    var cutoff = Date.now() - TOMBSTONE_TTL_MS;
    var out = { watching_list: {}, favorites_list: {}, watched_list: {}, hidden_list: {} };
    ['watching_list', 'favorites_list', 'watched_list', 'hidden_list'].forEach(function (lk) {
      var src = ts && ts[lk] && typeof ts[lk] === 'object' ? ts[lk] : {};
      for (var k in src) {
        if (Object.prototype.hasOwnProperty.call(src, k)) {
          var v = Number(src[k]) || 0;
          if (v >= cutoff) out[lk][k] = v;
        }
      }
    });
    return out;
  }

  function recordCardTombstone(listKey, cardKey) {
    if (!cardKey) return;
    if (listKey !== 'watching_list' && listKey !== 'favorites_list' && listKey !== 'watched_list' && listKey !== 'hidden_list') return;
    var ts = getTombstones();
    ts[listKey][cardKey] = Date.now();
    saveTombstones(ts);
  }

  function clearCardTombstone(listKey, cardKey) {
    if (!cardKey) return;
    if (listKey !== 'watching_list' && listKey !== 'favorites_list' && listKey !== 'watched_list' && listKey !== 'hidden_list') return;
    var ts = getTombstones();
    if (ts[listKey] && Object.prototype.hasOwnProperty.call(ts[listKey], cardKey)) {
      delete ts[listKey][cardKey];
      saveTombstones(ts);
    }
  }

  function buildCatalogObject() {
    try {
      var scopeTitles = {
        ru: 'Наше кино',
        world: 'Мир',
        tr: 'Турецкое',
        kr: 'Корейское',
        in: 'Индийское',
        anime: 'Аниме',
        shows: 'ТВ-шоу'
      };
      var scopes = {};
      ['ru', 'world', 'tr', 'kr', 'anime', 'shows'].forEach(function (sc) {
        var blocks = getBlocksForScope(sc) || [];
        var mainMap = getMainRowsMap(sc);
        scopes[sc] = {
          title: scopeTitles[sc] || sc,
          default_order: (mainMap && Array.isArray(mainMap.defaultOrder)) ? mainMap.defaultOrder.slice() : [],
          blocks: blocks.map(function (b) {
            var tag = getTagForBlock(sc, b);
            return {
              id: b.id,
              title: b.title,
              rows: (b.rows || []).map(function (r) {
                return {
                  id: r.id,
                  title: r.title,
                  labeledTitle: buildLabeledTitle(r.title, tag)
                };
              })
            };
          })
        };
      });
      var presets = (COMBO_PRESETS || []).map(function (p) {
        return {
          id: p.id,
          mode: p.mode,
          title: p.title,
          subtitle: p.subtitlePrefix || '',
          rows: Array.isArray(p.rows) ? p.rows.slice() : []
        };
      });
      return {
        ver: PLUGIN_VER,
        default_combo_rows: DEFAULT_COMBO_ROWS.slice(),
        combo_presets: presets,
        scopes: scopes
      };
    } catch (e) {
      return null;
    }
  }

  function isLocalHomePerDevice() {
    try {
      return getBool('local_home_per_device', false);
    } catch (e) {
      return false;
    }
  }

  function settingsDigest(s) {
    try {
      var copy = {};
      var srcObj = s || {};
      var skipHome = isLocalHomePerDevice();
      var keys = Object.keys(srcObj).sort();
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (skipHome && k === 'start_mode') continue;
        copy[k] = srcObj[k];
      }
      return JSON.stringify(copy);
    } catch (e) {
      return '';
    }
  }

  var MAX_SYNC_TIMELINE = 400;
  var lastSeenTimelineValues = {};

  function getTimelineTsMap() {
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_timeline_ts', {});
      if (typeof raw === 'string') raw = JSON.parse(raw);
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
    } catch (e) {}
    return {};
  }

  function saveTimelineTsMap(map) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_timeline_ts', map || {});
    } catch (e) {}
  }

  var fileViewCacheData = null;
  var fileViewCacheAt = 0;
  var fileViewRev = 1;
  var cardProgressCache = {};

  function invalidateFileViewCache() {
    fileViewCacheData = null;
    fileViewCacheAt = 0;
    fileViewRev += 1;
    cardProgressCache = {};
  }

  function readLampaFileView(forceFresh) {
    try {
      var now = Date.now();
      if (!forceFresh && fileViewCacheData && (now - fileViewCacheAt) < 1500) {
        return fileViewCacheData;
      }
      var raw = Lampa.Storage.get('file_view', {});
      if (typeof raw === 'string') raw = JSON.parse(raw);
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        fileViewCacheData = raw;
        fileViewCacheAt = now;
        return raw;
      }
    } catch (e) {}
    return {};
  }

  function captureLocalTimeline(markNewChanges, forceFresh) {
    var fv = readLampaFileView(!!forceFresh);
    var tsMap = getTimelineTsMap();
    var tsDirty = false;
    var anyChanged = false;
    var now = Date.now();
    var entries = [];
    var k;

    for (k in fv) {
      if (!Object.prototype.hasOwnProperty.call(fv, k)) continue;
      var v = fv[k];
      if (!v || typeof v !== 'object') continue;
      var time = Math.max(0, Math.round(Number(v.time) || 0));
      var duration = Math.max(0, Math.round(Number(v.duration) || 0));
      var percent = Math.max(0, Math.min(100, Math.round(Number(v.percent) || 0)));
      if (time <= 0 && percent <= 0) continue;

      var sig = time + ':' + duration + ':' + percent;
      if (lastSeenTimelineValues[k] && lastSeenTimelineValues[k] !== sig) {
        tsMap[k] = now;
        tsDirty = true;
        anyChanged = true;
      } else if (!tsMap[k]) {
        tsMap[k] = markNewChanges ? now : 1;
        tsDirty = true;
        if (markNewChanges && !lastSeenTimelineValues[k]) anyChanged = true;
      }
      lastSeenTimelineValues[k] = sig;
      entries.push({ k: k, time: time, duration: duration, percent: percent, _ts: Number(tsMap[k]) || 1 });
    }

    if (entries.length > MAX_SYNC_TIMELINE) {
      entries.sort(function (a, b) { return (b._ts - a._ts) || (b.percent - a.percent); });
      entries = entries.slice(0, MAX_SYNC_TIMELINE);
    }

    var out = {};
    var keptTs = {};
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      out[e.k] = { time: e.time, duration: e.duration, percent: e.percent, _ts: e._ts };
      keptTs[e.k] = e._ts;
    }
    if (tsDirty) saveTimelineTsMap(keptTs);
    if (anyChanged) timelineDataRev += 1;
    return { map: out, changed: anyChanged };
  }

  function syncTimelineIfChanged(reason, immediate) {
    try {
      var cap = captureLocalTimeline(true, true);
      if (cap.changed) {
        scheduleSyncPush(reason || 'timeline', immediate ? 300 : 1200);
      }
    } catch (e) {}
  }

  var RECENT_PROGRESS_WINDOW_MS = 72 * 60 * 60 * 1000; // 72 часа: больший прогресс не затирается меньшим с другого устройства

  function mergeTimelineMaps(localTl, remoteTl) {
    var out = {};
    function ingest(src) {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      for (var k in src) {
        if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
        var v = src[k];
        if (!v || typeof v !== 'object') continue;
        var time = Math.max(0, Math.round(Number(v.time) || 0));
        var duration = Math.max(0, Math.round(Number(v.duration) || 0));
        var percent = Math.max(0, Math.min(100, Math.round(Number(v.percent) || 0)));
        var ts = Math.max(0, Number(v._ts) || 0);
        if (time <= 0 && percent <= 0) continue;
        var prev = out[k];
        if (!prev) {
          out[k] = { time: time, duration: duration, percent: percent, _ts: ts };
        } else {
          var curAhead = (percent > prev.percent) || (percent === prev.percent && time > prev.time);
          var prevAhead = (prev.percent > percent) || (prev.percent === percent && prev.time > time);
          var tsDiff = Math.abs(ts - prev._ts);
          var maxTs = Math.max(ts, prev._ts);
          if (curAhead) {
            if (ts >= prev._ts || tsDiff <= RECENT_PROGRESS_WINDOW_MS) {
              out[k] = { time: time, duration: duration || prev.duration, percent: percent, _ts: maxTs };
            }
          } else if (prevAhead) {
            if (ts > prev._ts && tsDiff > RECENT_PROGRESS_WINDOW_MS) {
              out[k] = { time: time, duration: duration, percent: percent, _ts: ts };
            } else {
              out[k] = { time: prev.time, duration: prev.duration, percent: prev.percent, _ts: maxTs };
            }
          } else if (ts > prev._ts) {
            out[k] = { time: time, duration: duration || prev.duration, percent: percent, _ts: ts };
          }
        }
      }
    }
    ingest(localTl);
    ingest(remoteTl);
    var keys = Object.keys(out);
    if (keys.length <= MAX_SYNC_TIMELINE) return out;
    keys.sort(function (a, b) { return (out[b]._ts - out[a]._ts) || (out[b].percent - out[a].percent); });
    var trimmed = {};
    for (var i = 0; i < MAX_SYNC_TIMELINE; i++) trimmed[keys[i]] = out[keys[i]];
    return trimmed;
  }

  function applyTimelineToLampa(mergedTl) {
    if (!mergedTl || typeof mergedTl !== 'object') return;
    try {
      var fv = readLampaFileView(true);
      var tsMap = getTimelineTsMap();
      var fvChanged = false;
      var tsChanged = false;
      for (var k in mergedTl) {
        if (!Object.prototype.hasOwnProperty.call(mergedTl, k)) continue;
        var inc = mergedTl[k];
        if (!inc || typeof inc !== 'object') continue;
        var cur = fv[k];
        var curTs = Number(tsMap[k]) || 0;
        var incTs = Number(inc._ts) || 0;
        var curPct = cur ? (Number(cur.percent) || 0) : 0;
        var curTime = cur ? (Number(cur.time) || 0) : 0;
        var incPct = Number(inc.percent) || 0;
        var incTime = Number(inc.time) || 0;
        var incAhead = (incPct > curPct) || (incPct === curPct && incTime > curTime);
        var curAhead = (curPct > incPct) || (curPct === incPct && curTime > incTime);
        var tsDiff = Math.abs(incTs - curTs);
        var needApply = !cur
          || (incAhead && (incTs >= curTs || tsDiff <= RECENT_PROGRESS_WINDOW_MS))
          || (curAhead && incTs > curTs && tsDiff > RECENT_PROGRESS_WINDOW_MS)
          || (!incAhead && !curAhead && incTs > curTs);
        if (needApply) {
          var nextObj = Object.assign({}, cur || {}, {
            hash: k,
            time: Math.max(0, Math.round(incTime)),
            duration: Math.max(0, Math.round(Number(inc.duration) || 0)),
            percent: Math.max(0, Math.min(100, Math.round(incPct)))
          });
          if (!cur || cur.time !== nextObj.time || cur.percent !== nextObj.percent || cur.duration !== nextObj.duration) {
            fv[k] = nextObj;
            fvChanged = true;
          }
          lastSeenTimelineValues[k] = nextObj.time + ':' + nextObj.duration + ':' + nextObj.percent;
          if (incTs > curTs) {
            tsMap[k] = incTs;
            tsChanged = true;
          }
        }
      }
      if (fvChanged) {
        Lampa.Storage.set('file_view', fv);
        invalidateFileViewCache();
        timelineDataRev += 1;
        if (window.Lampa && Lampa.Timeline && typeof Lampa.Timeline.read === 'function') {
          try { Lampa.Timeline.read(); } catch (e) {}
        }
      }
      if (tsChanged) saveTimelineTsMap(tsMap);
    } catch (e) {
      logWarn('applyTimelineToLampa', e);
    }
  }

  function buildSyncSnapshot(opts) {
    var base = buildBackupObject();
    // lite_mode всегда локален для устройства; start_mode синхронизируется по умолчанию (если не включена опция local_home_per_device)
    if (base.settings) {
      if (isLocalHomePerDevice()) delete base.settings.start_mode;
      delete base.settings.lite_mode;
    }
    base.updatedAt = Date.now();
    // КРИТИЧНО: если на этом устройстве настройки не менялись вручную (0), НЕ подставляем Date.now(),
    // иначе свежеоткрытое устройство всегда «перебивает» настройки с сервера!
    base.settingsUpdatedAt = getSettingsUpdatedAt() || 0;
    base.tombstones = pruneTombstones(getTombstones());
    base.timeline = captureLocalTimeline(false).map;
    base.tv_updates = getTvUpdatesMap();
    if (typeof getCardProgressMap === 'function') base.card_progress = getCardProgressMap();
    if (!opts || opts.includeCatalog !== false) {
      var cat = buildCatalogObject();
      if (cat) base.catalog = cat;
    }
    return base;
  }

  function getCardTimestamp(card) {
    if (!card || typeof card !== 'object') return 0;
    return Number(card._updatedAt || card._addedAt || card.added_at || 0) || 0;
  }

  function mergeCardListsWithTombstones(localArr, remoteArr, localTombs, remoteTombs) {
    var mergedTombs = {};
    var k;
    for (k in (localTombs || {})) {
      if (Object.prototype.hasOwnProperty.call(localTombs, k)) mergedTombs[k] = Number(localTombs[k]) || 0;
    }
    for (k in (remoteTombs || {})) {
      if (Object.prototype.hasOwnProperty.call(remoteTombs, k)) {
        var rv = Number(remoteTombs[k]) || 0;
        if (!mergedTombs[k] || rv > mergedTombs[k]) mergedTombs[k] = rv;
      }
    }

    var map = {};
    var order = [];

    function ingest(arr) {
      if (!Array.isArray(arr)) return;
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        var ck = getCardKey(it);
        if (!ck) continue;
        var ts = getCardTimestamp(it);
        if (!map[ck]) {
          map[ck] = { card: it, ts: ts };
          order.push(ck);
        } else if (ts > map[ck].ts) {
          map[ck] = { card: it, ts: ts };
        }
      }
    }

    ingest(localArr);
    ingest(remoteArr);

    var result = [];
    for (var j = 0; j < order.length; j++) {
      var key = order[j];
      var entry = map[key];
      var delAt = mergedTombs[key] || 0;
      if (delAt > 0 && delAt >= entry.ts) {
        continue; // Карточка была удалена позже последнего добавления
      }
      result.push(entry.card);
    }

    result.sort(function (a, b) {
      return getCardTimestamp(b) - getCardTimestamp(a);
    });

    return { list: result, tombstones: mergedTombs };
  }

  function mergeProfileSnapshots(localSnap, remoteSnap) {
    if (!remoteSnap || typeof remoteSnap !== 'object') return localSnap;
    var localSettingsTs = Number(localSnap.settingsUpdatedAt || 0) || 0;
    var remoteSettingsTs = Number(remoteSnap.settingsUpdatedAt || remoteSnap.ts || 0) || 0;
    var winSettings = remoteSettingsTs > localSettingsTs && remoteSnap.settings
      ? Object.assign({}, remoteSnap.settings)
      : Object.assign({}, localSnap.settings || {});
    if (isLocalHomePerDevice() && localSnap.settings && localSnap.settings.start_mode) {
      winSettings.start_mode = localSnap.settings.start_mode;
    }
    var winSettingsTs = Math.max(localSettingsTs, remoteSettingsTs);

    var lt = localSnap.tombstones || {};
    var rt = remoteSnap.tombstones || {};

    var mWatching = mergeCardListsWithTombstones(localSnap.watching_list, remoteSnap.watching_list, lt.watching_list, rt.watching_list);
    var mFavorites = mergeCardListsWithTombstones(localSnap.favorites_list, remoteSnap.favorites_list, lt.favorites_list, rt.favorites_list);
    var mWatched = mergeCardListsWithTombstones(localSnap.watched_list, remoteSnap.watched_list, lt.watched_list, rt.watched_list);
    var mHidden = mergeCardListsWithTombstones(localSnap.hidden_list, remoteSnap.hidden_list, lt.hidden_list, rt.hidden_list);
    var mTimeline = mergeTimelineMaps(localSnap.timeline, remoteSnap.timeline);
    var mCardProgress = (typeof mergeCardProgressMaps === 'function') ? mergeCardProgressMaps(localSnap.card_progress, remoteSnap.card_progress) : (localSnap.card_progress || remoteSnap.card_progress || {});

    return {
      plugin: 'torsher',
      ver: PLUGIN_VER,
      ts: Date.now(),
      updatedAt: Math.max(Number(localSnap.updatedAt || 0), Number(remoteSnap.updatedAt || 0), Date.now()),
      settingsUpdatedAt: winSettingsTs,
      settings: winSettings,
      watching_list: mWatching.list,
      favorites_list: mFavorites.list,
      watched_list: mWatched.list,
      hidden_list: mHidden.list,
      timeline: mTimeline,
      card_progress: mCardProgress,
      tombstones: pruneTombstones({
        watching_list: mWatching.tombstones,
        favorites_list: mFavorites.tombstones,
        watched_list: mWatched.tombstones,
        hidden_list: mHidden.tombstones
      }),
      catalog: localSnap.catalog || remoteSnap.catalog || null
    };
  }

  function snapshotDigest(snap) {
    try {
      var sCopy = {};
      var src = snap.settings || {};
      var skipHomeSnap = isLocalHomePerDevice();
      for (var k in src) {
        if (Object.prototype.hasOwnProperty.call(src, k) && (!skipHomeSnap || k !== 'start_mode')) {
          sCopy[k] = src[k];
        }
      }
      var tlObj = snap.timeline && typeof snap.timeline === 'object' ? snap.timeline : {};
      var tlKeys = Object.keys(tlObj).sort();
      var tlDig = [];
      for (var ti = 0; ti < tlKeys.length; ti++) {
        var tk = tlKeys[ti];
        var tv = tlObj[tk];
        if (tv) tlDig.push(tk + ':' + (Number(tv.time) || 0) + ':' + (Number(tv.percent) || 0));
      }
      var cpObj = snap.card_progress && typeof snap.card_progress === 'object' ? snap.card_progress : {};
      var cpKeys = Object.keys(cpObj).sort();
      var cpDig = [];
      for (var ci = 0; ci < cpKeys.length; ci++) {
        var ck = cpKeys[ci];
        var cv = cpObj[ck];
        if (cv) cpDig.push(ck + ':' + (Number(cv.time) || 0) + ':' + (Number(cv.percent) || 0));
      }
      return JSON.stringify({
        s: sCopy,
        w: (snap.watching_list || []).map(function (c) {
          var th = c && c._ru_torrent ? (c._ru_torrent.Hash || c._ru_torrent.MagnetUri || '') : '';
          return getCardKey(c) + (th ? '|' + th : '');
        }),
        f: (snap.favorites_list || []).map(getCardKey),
        d: (snap.watched_list || []).map(getCardKey),
        h: (snap.hidden_list || []).map(getCardKey),
        t: tlDig,
        cp: cpDig
      });
    } catch (e) {
      return '';
    }
  }

  function listsDigest(snap) {
    try {
      if (!snap || typeof snap !== 'object') return '';
      return JSON.stringify({
        w: (snap.watching_list || []).map(getCardKey),
        f: (snap.favorites_list || []).map(getCardKey),
        d: (snap.watched_list || []).map(getCardKey),
        h: (snap.hidden_list || []).map(getCardKey)
      });
    } catch (e) {
      return '';
    }
  }

  function timelineDigest(snap) {
    try {
      var tlObj = snap && snap.timeline && typeof snap.timeline === 'object' ? snap.timeline : {};
      var tlKeys = Object.keys(tlObj).sort();
      var out = [];
      for (var i = 0; i < tlKeys.length; i++) {
        var tk = tlKeys[i];
        var tv = tlObj[tk];
        if (tv) out.push(tk + ':' + (Number(tv.time) || 0) + ':' + (Number(tv.percent) || 0));
      }
      var cpObj = snap && snap.card_progress && typeof snap.card_progress === 'object' ? snap.card_progress : {};
      var cpKeys = Object.keys(cpObj).sort();
      for (var ci = 0; ci < cpKeys.length; ci++) {
        var ck = cpKeys[ci];
        var cv = cpObj[ck];
        if (cv) out.push('cp:' + ck + ':' + (Number(cv.time) || 0) + ':' + (Number(cv.percent) || 0));
      }
      return out.join('|');
    } catch (e) {
      return '';
    }
  }

  function applySnapshotToLive(snap) {
    if (!snap || typeof snap !== 'object') return;
    suppressSyncHooks = true;
    try {
      applyBackupObject(snap, { silentSync: true });
      if (snap.tombstones) saveTombstones(snap.tombstones);
      if (snap.timeline) applyTimelineToLampa(snap.timeline);
      if (snap.card_progress && typeof saveCardProgressMap === 'function' && typeof mergeCardProgressMaps === 'function') {
        saveCardProgressMap(mergeCardProgressMaps(getCardProgressMap(), snap.card_progress));
      }
      if (snap.settingsUpdatedAt) {
        try { Lampa.Storage.set(PLUGIN_ID + '_settings_updated_at', String(snap.settingsUpdatedAt)); } catch (e) {}
      }
      watchedStore.invalidate();
      watchingStore.invalidate();
      favoritesStore.invalidate();
      hiddenStore.invalidate();
      clearBoolCache();
    } catch (e) {
      logWarn('applySnapshotToLive', e);
    } finally {
      suppressSyncHooks = false;
    }
  }

  var accountSwitchGen = 0;

  function saveActiveProfileLocalSnapshot(expectedAccId) {
    try {
      var acc = getActiveAccount();
      if (!acc) return;
      if (expectedAccId && acc.id !== expectedAccId) return;
      var snap = buildSyncSnapshot();
      Lampa.Storage.set(PLUGIN_ID + '_snap_' + acc.id, snap);
    } catch (e) {}
  }

  function loadProfileLocalSnapshot(accId) {
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_snap_' + accId, null);
      if (typeof raw === 'string') raw = JSON.parse(raw);
      if (raw && typeof raw === 'object') return raw;
    } catch (e) {}
    return null;
  }

  function switchAccount(accId, opts) {
    try {
    opts = opts || {};
    var list = getAccountsList();
    var target = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === accId) { target = list[i]; break; }
    }
    if (!target) return false;
    if (!opts.skipPinCheck && !target.isKids && typeof isAccountProtectedByPin === 'function' && isAccountProtectedByPin(target)) {
      requireParentPinIfNeeded('enter_profile', target, function () {
        switchAccount(accId, Object.assign({}, opts, { skipPinCheck: true }));
      });
      return false;
    }
    if (typeof resetFriendsStateOnSwitch === 'function') resetFriendsStateOnSwitch();

    var prev = getActiveAccount();
    if (prev && prev.id === target.id && !opts.force) {
      updateHeaderAccountIcon();
      return true;
    }

    // 0. Отменяем отложенные пуши и инвалидируем все in-flight синхронизации прежнего аккаунта
    accountSwitchGen += 1;
    if (syncPushTimer) {
      clearTimeout(syncPushTimer);
      syncPushTimer = null;
      syncPushTimerTargetAt = 0;
    }
    syncInProgress = false;
    if (typeof resetWatchingPrefetchQueue === 'function') resetWatchingPrefetchQueue();

    // 1. Сохраняем текущее состояние прежнего аккаунта (строго в его собственный слот)
    if (prev) saveActiveProfileLocalSnapshot(prev.id);

    // 2. Переключаем активный ID
    try { Lampa.Storage.set(PLUGIN_ID + '_active_account', target.id); } catch (e) {}

    // 3. ВСЕГДА полностью очищаем live-списки и file_view перед загрузкой снэпшота нового профиля,
    // чтобы ни один фильм/сериал прежнего профиля не мог просочиться в новый (взрослый <-> детский).
    try { Lampa.Storage.set('file_view', {}); } catch (eFvClr) {}
    suppressSyncHooks = true;
    try {
      setWatchingList([]);
      setFavoritesList([]);
      setWatchedList([]);
      setHiddenList([]);
      saveTombstones({ watching_list: {}, favorites_list: {}, watched_list: {}, hidden_list: {} });
      watchedStore.invalidate();
      watchingStore.invalidate();
      favoritesStore.invalidate();
      hiddenStore.invalidate();
    } finally {
      suppressSyncHooks = false;
    }
    var snap = loadProfileLocalSnapshot(target.id);
    if (snap) {
      applySnapshotToLive(snap);
    }

    responseCache = {};
    try { if (typeof window.$ === 'function') $('body').toggleClass('ru-kids-profile', !!(target && target.isKids)); } catch (eKidsCls) {}
    updateHeaderAccountIcon();
    if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();

    if (!opts.skipSync) {
      syncAllAccounts({ reason: 'switch', manual: false });
    }
    if (typeof refreshFriendsAndRecs === 'function') refreshFriendsAndRecs({ force: true, allowPopup: false });
    if (typeof updateHeaderFriendsBadge === 'function') updateHeaderFriendsBadge();
    if (typeof maybeShowStartupRecsPopup === 'function') setTimeout(function () { maybeShowStartupRecsPopup(); }, 850);
    if (!opts.skipReload) {
      var m = getTargetStartMode();
      currentMode = m;
      reloadMain(m, false);
      setTimeout(addLeftMenuButtons, 200);
    }
    return true;
    } catch (eSw) {
      logWarn('switchAccount', eSw);
      return false;
    }
  }

  var syncLastEtagByAcc = {};

  function httpJsonRequest(method, url, key, bodyObj, timeoutMs, cb, extraHeaders) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open(method, url, true);
      xhr.timeout = timeoutMs || 4000;
      if (String(key || '').indexOf('tdt_') === 0) xhr.setRequestHeader('Authorization', 'Bearer ' + key);
      else xhr.setRequestHeader('X-Torsher-Key', key);
      if (bodyObj !== null && bodyObj !== undefined) {
        xhr.setRequestHeader('Content-Type', 'application/json');
      }
      try {
        var devAcc = (typeof getActiveAccount === 'function') ? getActiveAccount() : null;
        if (devAcc && devAcc.deviceId && (!extraHeaders || !extraHeaders['X-Torsher-Device-Id'])) {
          xhr.setRequestHeader('X-Torsher-Device-Id', String(devAcc.deviceId));
        }
        if (typeof PLUGIN_VER === 'string' && PLUGIN_VER && (!extraHeaders || !extraHeaders['X-Torsher-App-Version'])) {
          xhr.setRequestHeader('X-Torsher-App-Version', PLUGIN_VER);
        }
      } catch (eDevHdr) {}
      if (extraHeaders && typeof extraHeaders === 'object') {
        var hKeys = Object.keys(extraHeaders);
        for (var hi = 0; hi < hKeys.length; hi++) {
          if (extraHeaders[hKeys[hi]]) xhr.setRequestHeader(hKeys[hi], String(extraHeaders[hKeys[hi]]));
        }
      }
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var parsed = null;
        var respEtag = '';
        try {
          if (xhr.responseText) parsed = JSON.parse(xhr.responseText);
        } catch (e) {}
        try {
          if (typeof xhr.getResponseHeader === 'function') {
            respEtag = String(xhr.getResponseHeader('ETag') || '');
            var lastDevRaw = String(xhr.getResponseHeader('X-Torsher-Last-Sync-Device') || '').trim();
            if (lastDevRaw && typeof getActiveAccount === 'function' && typeof updateAccountRecord === 'function') {
              var aCur = getActiveAccount();
              if (aCur && aCur.id) {
                var decDev = lastDevRaw;
                try { decDev = decodeURIComponent(lastDevRaw); } catch (eDec) {}
                if (decDev && decDev !== aCur.lastSyncDeviceName) {
                  updateAccountRecord(aCur.id, { lastSyncDeviceName: decDev });
                }
              }
            }
          }
        } catch (eEt) {}
        cb(null, xhr.status, parsed, respEtag);
      };
      xhr.onerror = function () { cb(new Error('network'), 0, null, ''); };
      xhr.ontimeout = function () { cb(new Error('timeout'), 0, null, ''); };
      xhr.send(bodyObj !== null && bodyObj !== undefined ? JSON.stringify(bodyObj) : null);
    } catch (e) {
      cb(e, 0, null, '');
    }
  }

  function setSyncVisualStatus(status) {
    syncLastStatus = status;
    var acc = getActiveAccount();
    if (acc && status !== 'syncing') {
      updateAccountRecord(acc.id, {
        lastSyncStatus: status,
        lastSyncAt: status === 'ok' ? Date.now() : (acc.lastSyncAt || 0),
        dirty: status === 'ok' ? false : acc.dirty
      });
    }
    updateHeaderAccountIcon();
  }

  var lastSyncPullAt = 0;
  var syncPushTimerTargetAt = 0;

  function requestBackgroundPull(reason, minIntervalMs) {
    try {
      if (syncInProgress) return false;
      if (window.Lampa && Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened()) return false;
      var acc = getActiveAccount();
      if (!acc) return false;
      var server = getEffectiveServerUrl(acc);
      var key = String(acc.token || acc.key || '').trim();
      if (!server || !key) return false;
      var minMs = typeof minIntervalMs === 'number' ? minIntervalMs : 20000;
      if (Date.now() - lastSyncPullAt < minMs) return false;
      syncActiveAccount({ reason: reason || 'pull', manual: false });
      return true;
    } catch (e) {
      return false;
    }
  }

  function sendSyncPut(endpoint, key, merged, hasRemote, remoteData, onResult) {
    var payloadToSend = Object.assign({}, merged);
    var remoteCatVer = hasRemote && remoteData && remoteData.catalog ? remoteData.catalog.ver : '';
    if (hasRemote && remoteCatVer === PLUGIN_VER) {
      delete payloadToSend.catalog;
    } else if (!payloadToSend.catalog) {
      var freshCat = buildCatalogObject();
      if (freshCat) payloadToSend.catalog = freshCat;
    }
    httpJsonRequest('PUT', endpoint, key, payloadToSend, 4000, function (putErr, putStatus, _putBody, putEtag) {
      if (!putErr && putStatus >= 200 && putStatus < 300) onResult('ok', putEtag || '');
      else if (putStatus === 401 || putStatus === 403) onResult('auth_error', '');
      else onResult('offline', '');
    });
  }

  function syncActiveAccount(opts) {
    opts = opts || {};
    var acc = getActiveAccount();
    if (!acc) {
      if (typeof opts._onDone === 'function') opts._onDone('no_account');
      return;
    }

    var server = getEffectiveServerUrl(acc);
    var key = String(acc.token || acc.key || '').trim();
    if (!server || !key) {
      setSyncVisualStatus('local');
      if (opts.manual && Lampa.Noty) {
        Lampa.Noty.show('Торшер: укажите сервер и ключ в настройках синхронизации');
      }
      if (typeof opts._onDone === 'function') opts._onDone('local');
      return;
    }

    if (syncInProgress) { if (typeof opts._onDone === 'function') opts._onDone('busy'); return; }
    syncInProgress = true;
    setSyncVisualStatus('syncing');

    var mySyncGen = accountSwitchGen;
    var mySyncAccId = acc.id;
    function isStaleAccountSync() {
      var curA = getActiveAccount();
      return (mySyncGen !== accountSwitchGen) || !curA || (curA.id !== mySyncAccId);
    }

    var endpoint = server + '/api/sync';
    var localSnap = buildSyncSnapshot();
    var localDig = snapshotDigest(localSnap);

    // Вариант В: при наличии локальных изменений отправляем 1 запрос POST /api/sync/merge — сервер атомарно склеит списки и таймлайны
    if (acc.dirty && !opts.forcePullOnly && typeof pushDeltaMergeToServer === 'function' && !serverNoDeltaMergeMap[server]) {
      pushDeltaMergeToServer(acc, localSnap, opts, function (mRes) {
        if (isStaleAccountSync()) {
          if (typeof opts._onDone === 'function') opts._onDone('stale');
          return;
        }
        if (mRes && mRes.ok && mRes.snapshot) {
          lastSyncPullAt = Date.now();
          var mergedSrv = mRes.snapshot;
          var mergedSrvDig = snapshotDigest(mergedSrv);
          if (mergedSrvDig !== localDig) {
            applySnapshotToLive(mergedSrv);
            saveActiveProfileLocalSnapshot(mySyncAccId);
            if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
            var dAct = getActiveAct();
            var dScrolled = typeof isMainScrolledDown === 'function' ? isMainScrolledDown() : false;
            if ((opts.reason === 'startup' || opts.reason === 'resume') && !dScrolled && !isBlockingOverlayActive() && (!dAct || dAct.component === 'main') && typeof reloadMain === 'function') {
              reloadMain((dAct && dAct.ru_mode) || currentMode, false);
            } else {
              if (typeof refreshTopPersonalRowsInPlace === 'function') refreshTopPersonalRowsInPlace();
              if (typeof patchVisibleTimelineBadges === 'function') setTimeout(patchVisibleTimelineBadges, 100);
            }
          }
          updateAccountRecord(acc.id, { dirty: false, lastSyncAt: Date.now(), lastSyncStatus: 'ok' });
          syncInProgress = false;
          setSyncVisualStatus('ok');
          if (opts.manual && Lampa.Noty) Lampa.Noty.show('Торшер: синхронизация выполнена (дельта-merge)');
          if (typeof opts._onDone === 'function') opts._onDone('ok');
          return;
        }
        if (mRes && mRes.offline) {
          syncInProgress = false;
          setSyncVisualStatus('offline');
          if (opts.manual && Lampa.Noty) Lampa.Noty.show('Торшер: нет связи с сервером (работает локальная копия)');
          if (typeof opts._onDone === 'function') opts._onDone('offline');
          return;
        }
        if (mRes && mRes.authError) {
          syncInProgress = false;
          setSyncVisualStatus('auth_error');
          if (opts.manual && Lampa.Noty) Lampa.Noty.show('Торшер: неверный ключ синхронизации');
          if (typeof opts._onDone === 'function') opts._onDone('auth_error');
          return;
        }
        // Fallback на классический GET+PUT /api/sync для старых серверов
        runClassicGetPutSync();
      });
      return;
    }

    function runClassicGetPutSync() {
    var cachedEtag = (!opts.manual && !acc.dirty && syncLastEtagByAcc[acc.id]) ? syncLastEtagByAcc[acc.id] : '';
    var getHeaders = cachedEtag ? { 'If-None-Match': cachedEtag } : null;

    httpJsonRequest('GET', endpoint, key, null, 4000, function (err, status, remoteData, respEtag) {
      if (isStaleAccountSync()) {
        if (typeof opts._onDone === 'function') opts._onDone('stale');
        return;
      }
      if (err || status === 0 || status >= 500) {
        syncInProgress = false;
        setSyncVisualStatus('offline');
        if (opts.manual && Lampa.Noty) {
          Lampa.Noty.show('Торшер: нет связи с сервером (работает локальная копия)');
        }
        if (typeof opts._onDone === 'function') opts._onDone('offline');
        return;
      }

      if (status === 401 || status === 403) {
        syncInProgress = false;
        setSyncVisualStatus('auth_error');
        if (opts.manual && Lampa.Noty) {
          Lampa.Noty.show('Торшер: неверный ключ синхронизации');
        }
        if (typeof opts._onDone === 'function') opts._onDone('auth_error');
        return;
      }

      if (status === 304) {
        lastSyncPullAt = Date.now();
        syncInProgress = false;
        setSyncVisualStatus('ok');
        if (opts.manual && Lampa.Noty) Lampa.Noty.show('Торшер: данные актуальны');
        if (opts.reason === 'startup' && typeof ensureCustomMainIfNeeded === 'function') {
          setTimeout(function () { ensureCustomMainIfNeeded(); }, 120);
        }
        if (typeof opts._onDone === 'function') opts._onDone('ok');
        return;
      }

      if (status === 200 && respEtag) {
        syncLastEtagByAcc[acc.id] = respEtag;
      }

      lastSyncPullAt = Date.now();
      if (typeof syncLinkedTorrServerProfileIfNeeded === 'function') {
        try { syncLinkedTorrServerProfileIfNeeded(); } catch (eTsSync) {}
      }
      var hasRemote = status === 200 && remoteData && typeof remoteData === 'object' && remoteData.plugin === 'torsher';
      var merged = hasRemote ? mergeProfileSnapshots(localSnap, remoteData) : localSnap;
      var mergedDig = snapshotDigest(merged);
      var remoteDig = hasRemote ? snapshotDigest(remoteData) : '';

      var settingsChangedRemotely = settingsDigest(merged.settings) !== settingsDigest(localSnap.settings);
      var listsChangedRemotely = listsDigest(merged) !== listsDigest(localSnap);
      var timelineChangedRemotely = timelineDigest(merged) !== timelineDigest(localSnap);
      if (mergedDig !== localDig) {
        applySnapshotToLive(merged);
        saveActiveProfileLocalSnapshot(mySyncAccId);
        if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
        if (settingsChangedRemotely || listsChangedRemotely) {
          listDataRev += 1;
          if (timelineChangedRemotely) timelineDataRev += 1;
          try {
            var activeAct = getActiveAct();
            if (!isBlockingOverlayActive() && (!activeAct || activeAct.component === 'main')) {
              var onlyListsChanged = listsChangedRemotely && !settingsChangedRemotely;
              var userHasScrolledMain = typeof isMainScrolledDown === 'function' ? isMainScrolledDown() : false;
              try {
                if (!userHasScrolledMain && typeof window.$ === 'function') {
                  var $sc = $('.activity--active .scroll, .activity--active .scroll__body').first();
                  if ($sc.length) {
                    var tr = String($sc.css('transform') || '');
                    var st = $sc[0] ? ($sc[0].scrollTop || 0) : 0;
                    if (st > 40 || (tr && tr !== 'none' && !/matrix\([^,]+,[^,]+,[^,]+,[^,]+,[^,]+,\s*0\)/.test(tr))) {
                      userHasScrolledMain = true;
                    }
                  }
                }
              } catch (eSc) {}

              var isTopStartupRefresh = (opts.reason === 'startup' || opts.reason === 'resume') && !userHasScrolledMain;
              if (isTopStartupRefresh) {
                settingsDirty = false;
                startModeDirty = false;
                watchingRowDirty = false;
                if (typeof stopDirtyHomeWatcher === 'function') stopDirtyHomeWatcher();
                var targetStartupMode = (settingsChangedRemotely && !isLocalHomePerDevice() && !(typeof isActiveProfileKids === 'function' && isActiveProfileKids()) && currentMode) ? currentMode : ((activeAct && activeAct.ru_mode) || currentMode);
                reloadMain(targetStartupMode, false);
                if (settingsChangedRemotely) setTimeout(addLeftMenuButtons, 250);
              } else if (onlyListsChanged || userHasScrolledMain) {
                // v0.99.59: Не сбрасываем скролл главной страницы при фоновой синхронизации списков:
                // обновляем верхние персональные ряды и значки прямо в DOM.
                watchingRowDirty = false;
                if (settingsChangedRemotely) {
                  settingsDirty = true;
                  setTimeout(addLeftMenuButtons, 250);
                }
                if (typeof refreshTopPersonalRowsInPlace === 'function') {
                  var deferTopRefresh = function () {
                    if (isUserTouching || (Date.now() - lastScrollAt < 380)) {
                      setTimeout(deferTopRefresh, 260);
                      return;
                    }
                    var topRes = refreshTopPersonalRowsInPlace();
                    if (topRes && !topRes.foundWatching && !userHasScrolledMain && getWatchingList().length > 0 && (opts.reason === 'startup' || opts.reason === 'resume') && typeof reloadMain === 'function') {
                      reloadMain((activeAct && activeAct.ru_mode) || currentMode, false);
                    }
                  };
                  setTimeout(deferTopRefresh, 80);
                }
                if (typeof patchVisibleTimelineBadges === 'function') {
                  setTimeout(patchVisibleTimelineBadges, 140);
                } else if (typeof scheduleCardBadges === 'function') {
                  scheduleCardBadges(false);
                }
              } else {
                settingsDirty = false;
                startModeDirty = false;
                watchingRowDirty = false;
                if (typeof stopDirtyHomeWatcher === 'function') stopDirtyHomeWatcher();
                var targetReloadMode = (settingsChangedRemotely && !isLocalHomePerDevice() && !(typeof isActiveProfileKids === 'function' && isActiveProfileKids()) && currentMode) ? currentMode : ((activeAct && activeAct.ru_mode) || currentMode);
                reloadMain(targetReloadMode, false);
                if (settingsChangedRemotely) setTimeout(addLeftMenuButtons, 250);
              }
            } else {
              watchingRowDirty = true;
              if (settingsChangedRemotely) settingsDirty = true;
              if (typeof ensureDirtyHomeWatcher === 'function') ensureDirtyHomeWatcher();
              // Если синхронизация завершилась во время заставки/выбора профиля при старте, обновляем ряды сразу после закрытия оверлея
              if (opts.reason === 'startup' || opts.reason === 'resume') {
                var waitAttempts = 0;
                var waitAfterOverlay = function () {
                  waitAttempts += 1;
                  if (isBlockingOverlayActive()) {
                    if (waitAttempts < 15) setTimeout(waitAfterOverlay, 400);
                    return;
                  }
                  var actNow = getActiveAct();
                  if (!actNow || actNow.component === 'main') {
                    var scrolledWait = typeof isMainScrolledDown === 'function' ? isMainScrolledDown() : false;
                    if (!scrolledWait && typeof reloadMain === 'function') {
                      reloadMain((actNow && actNow.ru_mode) || currentMode, false);
                    } else {
                      if (typeof refreshTopPersonalRowsInPlace === 'function') refreshTopPersonalRowsInPlace();
                      if (typeof patchVisibleTimelineBadges === 'function') patchVisibleTimelineBadges();
                    }
                    watchingRowDirty = false;
                  }
                };
                setTimeout(waitAfterOverlay, 450);
              }
            }
          } catch (re) {}
        } else if (timelineChangedRemotely) {
          timelineDataRev += 1;
          if (typeof refreshTopPersonalRowsInPlace === 'function') {
            setTimeout(refreshTopPersonalRowsInPlace, 60);
          }
          if (typeof patchVisibleTimelineBadges === 'function') {
            setTimeout(patchVisibleTimelineBadges, 100);
          } else if (typeof decorateVisibleCardBadges === 'function') {
            setTimeout(function () { decorateVisibleCardBadges(false); }, 80);
          }
          if (typeof scheduleWatchingQualityPrefetch === 'function') {
            setTimeout(function () { scheduleWatchingQualityPrefetch(); }, 600);
          }
        }
      } else if (opts.manual && typeof patchVisibleTimelineBadges === 'function') {
        setTimeout(patchVisibleTimelineBadges, 80);
      }

      if (!hasRemote || mergedDig !== remoteDig || acc.dirty) {
        sendSyncPut(endpoint, key, merged, hasRemote, remoteData, function (resSt, putEtag) {
          if (isStaleAccountSync()) {
            if (typeof opts._onDone === 'function') opts._onDone('stale');
            return;
          }
          if (resSt === 'ok' && putEtag) syncLastEtagByAcc[acc.id] = putEtag;
          syncInProgress = false;
          setSyncVisualStatus(resSt);
          if (opts.manual) {
            noty(resSt === 'ok' ? 'Торшер: синхронизация выполнена'
              : (resSt === 'auth_error' ? 'Торшер: неверный ключ синхронизации' : 'Торшер: сервер недоступен'));
          }
          if (typeof opts._onDone === 'function') opts._onDone(resSt);
        });
      } else {
        syncInProgress = false;
        setSyncVisualStatus('ok');
        if (opts.manual && Lampa.Noty) Lampa.Noty.show('Торшер: данные актуальны');
        if (typeof opts._onDone === 'function') opts._onDone('ok');
      }
    }, getHeaders);
    }
    runClassicGetPutSync();
  }

  function syncSingleAccountById(accId, opts, done) {
    opts = opts || {};
    var list = getAccountsList();
    var acc = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === accId) { acc = list[i]; break; }
    }
    if (!acc) { if (done) done('skip'); return; }

    var active = getActiveAccount();
    var isActive = !!(active && active.id === acc.id);
    if (isActive) {
      syncActiveAccount(Object.assign({}, opts, { _onDone: done }));
      return;
    }

    var server = getEffectiveServerUrl(acc);
    var key = String(acc.token || acc.key || '').trim();
    if (!server || !key) { if (done) done('local'); return; }

    var endpoint = server + '/api/sync';
    var localSnap = loadProfileLocalSnapshot(acc.id);
    var localDig = localSnap ? snapshotDigest(localSnap) : '';

    httpJsonRequest('GET', endpoint, key, null, 4000, function (err, status, remoteData) {
      if (err || status === 0 || status >= 500) {
        updateAccountRecord(acc.id, { lastSyncStatus: 'offline' });
        if (done) done('offline');
        return;
      }
      if (status === 401 || status === 403) {
        updateAccountRecord(acc.id, { lastSyncStatus: 'auth_error' });
        if (done) done('auth_error');
        return;
      }

      var hasRemote = status === 200 && remoteData && typeof remoteData === 'object' && remoteData.plugin === 'torsher';
      var merged = null;
      if (localSnap && hasRemote) merged = mergeProfileSnapshots(localSnap, remoteData);
      else if (hasRemote) merged = remoteData;
      else if (localSnap) merged = localSnap;

      if (!merged) {
        updateAccountRecord(acc.id, { lastSyncStatus: 'ok', lastSyncAt: Date.now(), dirty: false });
        if (done) done('ok');
        return;
      }

      var mergedDig = snapshotDigest(merged);
      var remoteDig = hasRemote ? snapshotDigest(remoteData) : '';
      if (mergedDig !== localDig) {
        safeStorageSet(PLUGIN_ID + '_snap_' + acc.id, merged);
      }

      if (!hasRemote || mergedDig !== remoteDig || acc.dirty) {
        sendSyncPut(endpoint, key, merged, hasRemote, remoteData, function (resSt) {
          updateAccountRecord(acc.id, resSt === 'ok'
            ? { lastSyncStatus: 'ok', lastSyncAt: Date.now(), dirty: false }
            : { lastSyncStatus: resSt });
          if (done) done(resSt);
        });
      } else {
        updateAccountRecord(acc.id, { lastSyncStatus: 'ok', lastSyncAt: Date.now(), dirty: false });
        if (done) done('ok');
      }
    });
  }

  var allAccountsSyncRunning = false;

  function syncAllAccounts(opts) {
    if (typeof opts === 'string') opts = { reason: opts };
    opts = opts || {};
    if (allAccountsSyncRunning) return;
    var list = getAccountsList();
    var eligible = list.filter(function (a) {
      return !!(getEffectiveServerUrl(a) && String(a.token || a.key || '').trim());
    });
    if (!eligible.length) {
      if (opts.manual && Lampa.Noty) {
        Lampa.Noty.show('Торшер: укажите сервер и ключ в настройках синхронизации');
      }
      return;
    }

    allAccountsSyncRunning = true;
    var idx = 0;
    var okCount = 0;
    var errCount = 0;

    function next() {
      if (idx >= eligible.length) {
        allAccountsSyncRunning = false;
        updateHeaderAccountIcon();
        if (opts.manual && Lampa.Noty) {
          if (errCount === 0) Lampa.Noty.show('Торшер: синхронизировано аккаунтов: ' + okCount + '/' + eligible.length);
          else Lampa.Noty.show('Торшер: синхронизировано ' + okCount + '/' + eligible.length + ' (ошибок: ' + errCount + ')');
        }
        return;
      }
      var target = eligible[idx++];
      syncSingleAccountById(target.id, { reason: opts.reason || 'all', manual: false }, function (st) {
        if (st === 'ok') okCount += 1;
        else if (st === 'offline' || st === 'auth_error') errCount += 1;
        setTimeout(next, 150);
      });
    }

    next();
  }

  function flushDirtyAccountsKeepalive() {
    try {
      if (syncPushTimer) {
        clearTimeout(syncPushTimer);
        syncPushTimer = null;
        syncPushTimerTargetAt = 0;
      }
      var active = getActiveAccount();
      if (active) {
        var capFlush = captureLocalTimeline(true, true);
        if (capFlush && capFlush.changed) {
          updateAccountRecord(active.id, { dirty: true });
          active = getActiveAccount();
        }
        if (active && active.dirty) saveActiveProfileLocalSnapshot();
      }

      var list = getAccountsList();
      for (var i = 0; i < list.length; i++) {
        var acc = list[i];
        if (!acc || !acc.dirty) continue;
        var server = getEffectiveServerUrl(acc);
        var key = String(acc.token || acc.key || '').trim();
        if (!server || !key) continue;

        var snap = (active && active.id === acc.id)
          ? buildSyncSnapshot({ includeCatalog: false })
          : loadProfileLocalSnapshot(acc.id);
        if (!snap) continue;
        if (snap.catalog) {
          snap = Object.assign({}, snap);
          delete snap.catalog;
        }

        var url = server + '/api/sync/merge';
        var bodyStr = JSON.stringify(snap);

        if (typeof window.fetch === 'function' && bodyStr.length < 60000) {
          try {
            window.fetch(url, {
              method: 'POST',
              headers: String(key || '').indexOf('tdt_') === 0 ? { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key } : { 'Content-Type': 'application/json', 'X-Torsher-Key': key },
              body: bodyStr,
              keepalive: true
            }).catch(function () {});
          } catch (e) {}
        } else {
          httpJsonRequest('POST', url, key, snap, 2500, function () {});
        }
      }
    } catch (e) {}
  }

  function scheduleSyncPush(reason, delayMs) {
    if (suppressSyncHooks) return;
    try {
      var acc = getActiveAccount();
      if (!acc) return;
      saveActiveProfileLocalSnapshot();
      var server = getEffectiveServerUrl(acc);
      var key = String(acc.token || acc.key || '').trim();
      if (!server || !key) return;

      updateAccountRecord(acc.id, { dirty: true });
      var delay = (typeof delayMs === 'number' && delayMs >= 0) ? delayMs : 1200;
      var targetAt = Date.now() + delay;
      if (syncPushTimer && syncPushTimerTargetAt > 0 && syncPushTimerTargetAt <= targetAt) {
        return;
      }
      if (syncPushTimer) clearTimeout(syncPushTimer);
      syncPushTimerTargetAt = targetAt;
      var schedAccId = acc.id;
      var schedGen = accountSwitchGen;
      syncPushTimer = setTimeout(function () {
        syncPushTimer = null;
        syncPushTimerTargetAt = 0;
        var curNow = getActiveAccount();
        if (schedGen !== accountSwitchGen || !curNow || curNow.id !== schedAccId) return;
        syncActiveAccount({ reason: reason || 'auto', manual: false });
      }, delay);
    } catch (e) {}
  }

  function formatSyncStatusLine(acc) {
    var server = getEffectiveServerUrl(acc);
    var key = String((acc && (acc.token || acc.key)) || '').trim();
    if (!server || !key) return 'Локальный профиль (без сервера)';
    var st = (acc && acc.lastSyncStatus) || syncLastStatus;
    if (st === 'syncing') return 'Синхронизация…';
    if (st === 'auth_error') return 'Ошибка ключа синхронизации';
    if (st === 'offline') return 'Офлайн (локальная копия)';
    if (st === 'ok' && acc && acc.lastSyncAt) {
      var mins = Math.max(0, Math.floor((Date.now() - acc.lastSyncAt) / 60000));
      var baseTxt = mins < 1 ? 'Синхронизировано только что' : ('Синхронизировано ' + mins + ' мин назад');
      if (acc.lastSyncDeviceName) baseTxt += ' · ' + acc.lastSyncDeviceName;
      return baseTxt;
    }
    return 'Готов к синхронизации';
  }

  function setKeyboardOpenBodyGuard(isOpen) {
    try {
      if (document && document.body && document.body.classList) {
        if (isOpen) document.body.classList.add('ru-kb-open');
        else document.body.classList.remove('ru-kb-open');
      }
    } catch (eKbCls) {}
  }

  function isDesktopPcDevice() {
    try {
      if (typeof isAndroidTvDevice === 'function' && isAndroidTvDevice()) return false;
      if (window.Lampa && Lampa.Platform) {
        if (typeof Lampa.Platform.tv === 'function' && Lampa.Platform.tv()) return false;
        if (typeof Lampa.Platform.is === 'function') {
          if (Lampa.Platform.is('android') || Lampa.Platform.is('apple') || Lampa.Platform.is('tizen') || Lampa.Platform.is('webos') || Lampa.Platform.is('orsay') || Lampa.Platform.is('netcast')) return false;
          if (Lampa.Platform.is('nw') || Lampa.Platform.is('browser') || Lampa.Platform.is('desktop') || Lampa.Platform.is('electron')) return true;
        }
      }
      var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? String(navigator.userAgent) : '';
      if (/(Android|iPhone|iPad|iPod|Mobile|TV|Tizen|Web0S|WebOS)/i.test(ua)) return false;
      if (/(Linux|Windows|Macintosh|Win64|WOW64|X11|CrOS)/i.test(ua)) return true;
    } catch (e) {}
    return false;
  }

  function shouldForceOnScreenKbOnPc(title, opts) {
    var isTv = (typeof isAndroidTvDevice === 'function' && isAndroidTvDevice());
    var isPc = isDesktopPcDevice();
    if (!isTv && !isPc) return false;
    if (opts && (opts.forceOnScreenKeyboardOnPc || opts.forceLampaKeyboard)) return true;
    return /(код сервера|сервер синхронизации|сервер аккаунта|ключ доступа|ключ синхронизации|6-значн|код с телефона|код для входа|4 цифры кода)/i.test(String(title || ''));
  }

  function isTrueTvPlatformForKeyboard() {
    try {
      if (window.Lampa && Lampa.Platform) {
        if (typeof Lampa.Platform.tv === 'function' && Lampa.Platform.tv()) return true;
        if (typeof Lampa.Platform.is === 'function') {
          if (
            Lampa.Platform.is('android_tv') ||
            Lampa.Platform.is('tizen') ||
            Lampa.Platform.is('webos') ||
            Lampa.Platform.is('orsay') ||
            Lampa.Platform.is('netcast') ||
            Lampa.Platform.is('msx') ||
            Lampa.Platform.is('apple_tv') ||
            Lampa.Platform.is('tv') ||
            Lampa.Platform.is('smart_tv') ||
            Lampa.Platform.is('vidaa')
          ) return true;
        }
      }
      if (typeof window !== 'undefined' && (window.msx || window.webOS || window.tizen || window.PalmSystem)) return true;
      if (typeof document !== 'undefined' && document.body && document.body.classList) {
        if (
          document.body.classList.contains('platform--tv') ||
          document.body.classList.contains('true--tv') ||
          document.body.classList.contains('platform--webos') ||
          document.body.classList.contains('platform--tizen') ||
          document.body.classList.contains('platform--msx')
        ) return true;
      }
      var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? String(navigator.userAgent) : '';
      if (/(Android\s*TV|AFT[A-Z0-9]|BRAVIA|MIBOX|MiBox|SHIELD|GoogleTV|Leanback|SMART-TV|SmartTV|Tizen|Web0S|WebOS|LG\s*Browser|NetCast|MediaStationX|\bMSX\b|HbbTV|Opera\s*TV|Vidaa|Viera|AppleTV)/i.test(ua)) {
        return true;
      }
      var hrefRef = '';
      try {
        hrefRef = String((typeof location !== 'undefined' && location.href) || '') + ' ' + String((typeof document !== 'undefined' && document.referrer) || '');
      } catch (eHref) {}
      if (/(mediastationx|msx\.benzac|\bmsx_|[?&]msx=)/i.test(hrefRef)) return true;
    } catch (e) {}
    return false;
  }

  function enforceTvLampaKeyboardType() {
    try {
      if (!isTrueTvPlatformForKeyboard()) return false;
      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function' && typeof Lampa.Storage.set === 'function') {
        if (Lampa.Storage.get('keyboard_type', 'lampa') !== 'lampa') {
          Lampa.Storage.set('keyboard_type', 'lampa');
        }
        return true;
      }
    } catch (eKbTv) {}
    return false;
  }

  function installGlobalTvLampaKeyboardEnforcer() {
    try {
      if (!isTrueTvPlatformForKeyboard()) return;
      enforceTvLampaKeyboardType();
      if (window.Lampa && Lampa.Input && typeof Lampa.Input.edit === 'function') {
        wrapLampaApi(Lampa.Input, 'edit', 'tv_force_lampa_keyboard', function (origEdit) {
          return function () {
            enforceTvLampaKeyboardType();
            return origEdit.apply(this, arguments);
          };
        });
      }
      if (window.Lampa && Lampa.Search && typeof Lampa.Search.open === 'function') {
        wrapLampaApi(Lampa.Search, 'open', 'tv_force_lampa_keyboard_search', function (origOpen) {
          return function () {
            enforceTvLampaKeyboardType();
            return origOpen.apply(this, arguments);
          };
        });
      }
      if (!window.__ru_lampa_keyboard_tv_guard && window.Lampa && Lampa.Storage && Lampa.Storage.listener && typeof Lampa.Storage.listener.follow === 'function') {
        window.__ru_lampa_keyboard_tv_guard = true;
        Lampa.Storage.listener.follow('change', function (e) {
          if (e && e.name === 'keyboard_type' && e.value !== 'lampa' && isTrueTvPlatformForKeyboard()) {
            try { Lampa.Storage.set('keyboard_type', 'lampa'); } catch (eKbSet) {}
          }
        });
      }
    } catch (eEnf) {
      logSilentError('tv_keyboard_enforcer', eEnf);
    }
  }

  function isVisibleDomOverlay(sel) {
    try {
      if (typeof window.$ !== 'function') return false;
      var $els = $(sel);
      for (var i = 0; i < $els.length; i++) {
        var el = $els[i];
        if (!el) continue;
        if (el.style && el.style.display === 'none') continue;
        if (el.classList && el.classList.contains('hide')) continue;
        return true;
      }
    } catch (eVis) {}
    return false;
  }

  function isAnyInteractiveOverlayOpen() {
    try {
      if (isVisibleDomOverlay('.simple-keyboard, .modal:not(.hide), .selectbox:not(.hide), .ru-picker-overlay, .ru-pin-overlay, .ru-help-overlay, .ru-avatar-overlay, #ru-onboarding-overlay, .ru-onb-overlay')) {
        return true;
      }
      if (typeof pinModalOpen !== 'undefined' && pinModalOpen) return true;
    } catch (eOv) {}
    return false;
  }

  function resolveSafeFallbackController(preferredCtrl) {
    try {
      var pref = String(preferredCtrl || '').trim();
      var ephemeral = {
        input: 1,
        select: 1,
        modal: 1,
        full_start: 1,
        ru_pin_pad: 1,
        ru_profile_picker: 1,
        ru_onboarding: 1,
        ru_help_overlay: 1,
        ru_avatar_picker: 1
      };
      var settingsOpen = false;
      try {
        if (typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('settings--open')) {
          settingsOpen = true;
        } else if (typeof window.$ === 'function' && $('.settings:not(.hide)').length > 0) {
          settingsOpen = true;
        }
      } catch (eSetO) {}
      if (settingsOpen) {
        if (pref === 'settings' || pref === 'settings_component') return pref;
        if (typeof window.$ === 'function' && $('.settings-param').length > 0) return 'settings_component';
        return 'settings';
      }
      if (pref && !ephemeral[pref]) return pref;
      if (typeof window.$ === 'function') {
        if ($('.modal:not(.hide)').length > 0) return 'modal';
        if ($('.selectbox:not(.hide)').length > 0) return 'select';
      }
    } catch (eResCtrl) {}
    return 'content';
  }

  function restoreSafeLampaController(preferredCtrl) {
    try {
      setKeyboardOpenBodyGuard(false);
      if (!window.Lampa || !Lampa.Controller || typeof Lampa.Controller.toggle !== 'function') return;
      var curName = (typeof Lampa.Controller.enabled === 'function' && Lampa.Controller.enabled())
        ? String(Lampa.Controller.enabled().name || '')
        : '';
      var hasKbDom = typeof window.$ === 'function' && ($('.simple-keyboard').length > 0 || $('.modal .input').length > 0);
      var hasSelectDom = typeof window.$ === 'function' && $('.selectbox:not(.hide)').length > 0;
      var hasModalDom = typeof window.$ === 'function' && $('.modal:not(.hide)').length > 0;
      // Не перебиваем реально открытые клавиатуру / Select / Modal / наши оверлеи
      if (curName === 'input' && hasKbDom) return;
      if (curName === 'select' && hasSelectDom) return;
      if (curName === 'modal' && hasModalDom) return;
      if (/^ru_/.test(curName) && isAnyInteractiveOverlayOpen()) return;
      // Если мастер настройки (онбординг) остался на паузе со скрытым DOM — возвращаем его на экран вместо пустого мёртвого контроллера
      if (typeof resumePausedOnboardingIfAny === 'function' && !hasKbDom && !hasSelectDom && !hasModalDom) {
        if (resumePausedOnboardingIfAny()) return;
      }
      var target = resolveSafeFallbackController(preferredCtrl);
      Lampa.Controller.toggle(target);
    } catch (eRestC) {
      logSilentError('restoreSafeLampaController', eRestC);
    }
  }

  function openNativeLampaInput(title, currentValue, onDone, opts) {
    if (window.Lampa && Lampa.Input && typeof Lampa.Input.edit === 'function') {
      var prevCtrl = (Lampa.Controller && typeof Lampa.Controller.enabled === 'function' && Lampa.Controller.enabled())
        ? Lampa.Controller.enabled().name
        : 'content';
      var safePrevCtrl = resolveSafeFallbackController(prevCtrl);
      var finished = false;
      var watchTimer = null;
      var prevKeyboardType = null;
      var changedKeyboardType = false;

      function restoreKeyboardTypeIfChanged() {
        if (!changedKeyboardType) return;
        changedKeyboardType = false;
        try {
          if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function' && prevKeyboardType !== null) {
            Lampa.Storage.set('keyboard_type', prevKeyboardType);
          }
        } catch (eKbR) {}
      }

      function finishGuard(restoreCtrl, wasCancelled) {
        if (finished) return;
        finished = true;
        if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }
        setKeyboardOpenBodyGuard(false);
        restoreKeyboardTypeIfChanged();
        if (wasCancelled && opts && typeof opts.onCancel === 'function') {
          try { opts.onCancel(); } catch (eOc) {}
        }
        if (restoreCtrl) {
          restoreSafeLampaController(safePrevCtrl);
        }
      }

      try { if (typeof closeSelectOnly === 'function') closeSelectOnly(); } catch (eCs) {}
      // Не даём Lampa.Input.edit запомнить мёртвый 'select' или скрытый 'ru_onboarding' в качестве предыдущего контроллера
      try {
        if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
          if (prevCtrl === 'select' || prevCtrl === 'ru_onboarding' || prevCtrl === 'ru_profile_picker' || prevCtrl === 'ru_pin_pad') {
            Lampa.Controller.toggle(safePrevCtrl);
          }
        }
      } catch (ePreTog) {}
      setKeyboardOpenBodyGuard(true);

      // На ТВ (Android TV, LG WebOS, MediaStation X / MSX, Tizen, Smart TV) всегда держим штатную клавиатуру Lampa ('lampa') без отката.
      // На ПК (Linux/Windows/macOS) при вводе ключа или кода сервера временно включаем 'lampa', а после закрытия возвращаем прежний keyboard_type.
      try {
        if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function' && typeof Lampa.Storage.set === 'function') {
          var isTvInputNow = isTrueTvPlatformForKeyboard();
          var curKb = Lampa.Storage.get('keyboard_type', 'lampa');
          if (isTvInputNow) {
            if (curKb !== 'lampa') Lampa.Storage.set('keyboard_type', 'lampa');
          } else if (shouldForceOnScreenKbOnPc(title, opts)) {
            if (curKb !== 'lampa') {
              prevKeyboardType = curKb;
              changedKeyboardType = true;
              Lampa.Storage.set('keyboard_type', 'lampa');
            }
          }
        }
      } catch (eKbPc) {}

      setTimeout(function () {
        try {
          Lampa.Input.edit({
            title: title,
            value: String(currentValue || ''),
            free: true,
            nosave: true
          }, function (newVal) {
            finishGuard(false);
            try {
              if (typeof newVal === 'string') onDone(newVal.trim());
            } finally {
              // Защита от зависания пульта на Android TV: если после ввода Lampa вернулась в мёртвый 'select'/'input' и новый оверлей не открылся
              setTimeout(function () {
                if (!isAnyInteractiveOverlayOpen()) {
                  restoreSafeLampaController(safePrevCtrl);
                }
              }, 160);
            }
          });

          function rescueInputFocus() {
            if (finished) return;
            try {
              if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
                var cur = (typeof Lampa.Controller.enabled === 'function' && Lampa.Controller.enabled()) ? Lampa.Controller.enabled().name : '';
                if (cur && cur !== 'input') Lampa.Controller.toggle('input');
              }
              if (typeof window.$ === 'function') {
                var $kbRoot = $('.simple-keyboard, .modal').last();
                if ($kbRoot.length && !$kbRoot.find('.focus').length) {
                  var $firstKey = $kbRoot.find('.hg-button, .selector').first();
                  if ($firstKey.length) {
                    $firstKey.addClass('focus');
                    if (Lampa.Controller && typeof Lampa.Controller.collectionFocus === 'function') {
                      Lampa.Controller.collectionFocus($firstKey[0], $kbRoot[0]);
                    }
                  }
                }
              }
            } catch (eResc) {}
          }
          setTimeout(rescueInputFocus, 90);
          setTimeout(rescueInputFocus, 260);

          var polls = 0;
          watchTimer = setInterval(function () {
            polls++;
            // До 10 минут на ввод длинного 30-значного кода с пульта Android TV
            if (finished || polls > 2400) { finishGuard(true, true); return; }
            try {
              var curN = (Lampa.Controller && typeof Lampa.Controller.enabled === 'function' && Lampa.Controller.enabled()) ? Lampa.Controller.enabled().name : '';
              var hasKbDom = typeof window.$ === 'function' && ($('.simple-keyboard').length > 0 || $('.modal .input').length > 0);
              if (polls >= 3 && curN !== 'input' && !hasKbDom) {
                finishGuard(true, true);
              }
            } catch (ePol) {}
          }, 250);
        } catch (eEd) {
          finishGuard(true, true);
        }
      }, 140);
    } else if (typeof window.prompt === 'function') {
      var v = window.prompt(title, String(currentValue || ''));
      if (v !== null) onDone(String(v).trim());
    }
  }

  function promptTextValue(title, currentValue, onDone, opts) {
    // Убираем любые оверлеи Торшера и закрываем Select, чтобы фокус пульта не перехватывался
    try {
      if (typeof closeSelectOnly === 'function') closeSelectOnly();
      if (typeof window.$ === 'function') {
        $('.ru-picker-overlay, .ru-pin-overlay').remove();
      }
      if (typeof profilePickerOpen !== 'undefined') profilePickerOpen = false;
      if (typeof pinModalOpen !== 'undefined') pinModalOpen = false;
    } catch (eClrOv) {}
    // Используем штатную экранную клавиатуру Lampa (переключается в настройках: lampa / integrate)
    openNativeLampaInput(title, currentValue, onDone, opts);
  }

  function openEditAccountMenu(acc, _pinVerified) {
    if (!acc || !window.Lampa || !Lampa.Select) return;
    if (!_pinVerified && typeof hasAnyPinProtectedAccount === 'function' && hasAnyPinProtectedAccount()) {
      requireParentPinIfNeeded('edit_account', acc, function () { openEditAccountMenu(acc, true); });
      return;
    }
    var curKidsAv = null;
    if (acc.isKids && typeof KIDS_AVATARS !== 'undefined' && Array.isArray(KIDS_AVATARS)) {
      for (var ka = 0; ka < KIDS_AVATARS.length; ka++) {
        if (KIDS_AVATARS[ka].id === (acc.kidsAvatar || 'cat')) { curKidsAv = KIDS_AVATARS[ka]; break; }
      }
    }
    var curAdultAvMeta = !acc.isKids ? findAdultAvatarMeta(acc.avatar || 'torsher') : null;
    var items = [
      { title: 'Имя: ' + (acc.name || 'Без имени'), action: 'name' },
      ((acc.token || acc.key) ? { title: 'Логин для друзей: ' + (acc.login ? '@' + acc.login : 'не задан'), subtitle: 'Можно сменить — привязан к вашему ключу и ID', action: 'login' } : null),
      (acc.isKids
        ? { title: '🎭 Аватар: ' + (curKidsAv ? (curKidsAv.emoji + ' ' + curKidsAv.name) : '🐱 Котик'), subtitle: 'Витрина детских героев, фей, принцесс и зверят', action: 'avatar_showcase' }
        : { title: '🎭 Иконка профиля: ' + (curAdultAvMeta ? curAdultAvMeta.label : '🛋️ Торшер'), subtitle: 'Портреты (с очками или без) и символы Торшера', action: 'avatar_showcase' }),
      { title: acc.isKids ? '🎨 Цвет фона аватара' : '🎨 Цвет иконки', subtitle: acc.isKids ? 'Меняет цвет кружка за персонажем на всех устройствах' : 'Акцентный цвет иконки и ободка на всех устройствах', action: 'color' },
      { title: (acc.isKids ? '🧸 Детский профиль и PIN (ВКЛ)' : '🧸 Детский профиль и PIN-код'), action: 'kids_pin' },
      { title: 'Ключ: ' + (acc.key ? ('••••' + String(acc.key).slice(-4)) : 'Не задан'), action: 'key' },
      { title: 'Сервер: ' + (acc.server || ('По умолчанию (' + (getSyncServerDisplayName() || 'не задан') + ')')), action: 'server' }
    ];
    items = items.filter(Boolean);
    if (getAccountsList().length > 1) {
      items.push({ title: 'Удалить этот аккаунт', action: 'delete' });
    }
    Lampa.Select.show({
      title: 'Аккаунт: ' + acc.name,
      items: items,
      onSelect: function (a) {
        if (!a) return;
        if (a.action === 'name') {
          promptTextValue('Имя аккаунта', acc.name, function (val) {
            if (!val) return;
            updateAccountRecord(acc.id, { name: val });
            var freshAcc = getAccountById(acc.id) || acc;
            if (typeof pushProfileMetaToServer === 'function') pushProfileMetaToServer(freshAcc, { name: val });
            updateHeaderAccountIcon();
            openEditAccountMenu(freshAcc, true);
          });
        } else if (a.action === 'login' && typeof openChangeLoginFlow === 'function') {
          openChangeLoginFlow(acc, function () { openEditAccountMenu(getAccountById(acc.id) || acc, true); });
        } else if (a.action === 'key') {
          promptTextValue('Ключ синхронизации', acc.key || '', function (val) {
            updateAccountRecord(acc.id, { key: val, dirty: true });
            var freshAcc = getAccountById(acc.id) || acc;
            updateHeaderAccountIcon();
            if (val && getEffectiveServerUrl(freshAcc)) {
              syncAllAccounts({ reason: 'manual', manual: true });
            }
            openEditAccountMenu(freshAcc, true);
          });
        } else if (a.action === 'server') {
          promptTextValue('Сервер аккаунта (пусто = общий)', acc.server || '', function (val) {
            updateAccountRecord(acc.id, { server: normalizeServerUrl(val), dirty: true });
            var freshAcc = getAccountById(acc.id) || acc;
            updateHeaderAccountIcon();
            if (getEffectiveServerUrl(freshAcc) && (freshAcc.token || freshAcc.key)) {
              syncAllAccounts({ reason: 'manual', manual: true });
            }
            openEditAccountMenu(freshAcc, true);
          });
        } else if (a.action === 'kids_pin' && typeof openKidsAndPinSettingsMenu === 'function') {
          openKidsAndPinSettingsMenu(acc);
          return;
        } else if (a.action === 'avatar_showcase') {
          if (typeof openAvatarShowcaseModal === 'function') {
            openAvatarShowcaseModal(getAccountById(acc.id) || acc, function () {
              openEditAccountMenu(getAccountById(acc.id) || getActiveAccount(), true);
            });
          } else {
            openEditAccountMenu(getAccountById(acc.id) || getActiveAccount(), true);
          }
        } else if (a.action === 'color') {
          var isKidsAcc = !!acc.isKids;
          var palette = (isKidsAcc && typeof KIDS_COLORS !== 'undefined' && Array.isArray(KIDS_COLORS)) ? KIDS_COLORS : ACCOUNT_COLORS;
          var curHex = String((isKidsAcc ? (acc.kidsColor || acc.color) : acc.color) || '').toLowerCase();
          Lampa.Select.show({
            title: isKidsAcc ? ('Цвет фона аватара «' + acc.name + '»') : 'Цвет иконки аккаунта',
            items: palette.map(function (c) {
              return { title: c.name, hex: c.hex, selected: String(c.hex || '').toLowerCase() === curHex };
            }),
            onSelect: function (c) {
              if (!c || !c.hex) return;
              var patch = isKidsAcc ? { color: c.hex, kidsColor: c.hex } : { color: c.hex };
              updateAccountRecord(acc.id, patch);
              if (typeof pushProfileMetaToServer === 'function') {
                pushProfileMetaToServer(getAccountById(acc.id) || acc, isKidsAcc ? { kidsColor: c.hex, color: c.hex } : { color: c.hex });
              }
              if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
              if (typeof scheduleSyncPush === 'function') scheduleSyncPush('account_color', 900);
              updateHeaderAccountIcon();
              if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Цвет обновлён: ' + c.title);
              openEditAccountMenu(getAccountById(acc.id) || getActiveAccount(), true);
            },
            onBack: function () { openEditAccountMenu(getAccountById(acc.id) || getActiveAccount(), true); }
          });
        } else if (a.action === 'delete') {
          Lampa.Select.show({
            title: 'Удалить аккаунт «' + acc.name + '»?',
            items: [
              { title: 'Да, удалить локально', confirm: true },
              { title: 'Отмена', confirm: false }
            ],
            onSelect: function (c) {
              if (!c || !c.confirm) return;
              var rest = getAccountsList().filter(function (x) { return x.id !== acc.id; });
              saveAccountsList(rest);
              try { Lampa.Storage.set(PLUGIN_ID + '_snap_' + acc.id, null); } catch (e) {}
              if (rest.length) switchAccount(rest[0].id, { force: true });
              else ensureDefaultAccount();
            },
            onBack: function () { backToController('content'); }
          });
        }
      },
      onBack: function () { openAccountQuickMenu(); }
    });
  }

  function openAddAccountFlow(_pinVerified) {
    if (!_pinVerified && typeof hasAnyPinProtectedAccount === 'function' && hasAnyPinProtectedAccount()) {
      requireParentPinIfNeeded('add_account', null, function () { openAddAccountFlow(true); });
      return;
    }
    if (typeof openOnboardingWizard === 'function') {
      openOnboardingWizard({ mode: 'add_user' });
      return;
    }
    if (!window.Lampa || !Lampa.Select) return;
    Lampa.Select.show({
      title: 'Добавить профиль',
      _ru_custom_select: true,
      items: [
        { title: '🧸 Детский профиль (локально, без сервера)', subtitle: 'Быстрый мастер: имя, возраст, питомец и цвет', kind: 'local_kids' },
        { title: '👤 Взрослый профиль (локально или по ключу)', subtitle: 'Автономный профиль на этом устройстве', kind: 'local_adult' },
        { title: '🔑 Войти по ключу (с сервера)', subtitle: 'Ввести ключ вида TR-XXXX-XXXX и подтянуть профиль', kind: 'server_login' }
      ],
      onSelect: function (sel) {
        if (!sel) return;
        if (sel.kind === 'local_kids' && typeof openCreateLocalKidsWizard === 'function') {
          openCreateLocalKidsWizard();
        } else if (sel.kind === 'server_login') {
          var listS = getAccountsList();
          var colS = typeof pickDistinctProfileColor === 'function' ? pickDistinctProfileColor(listS, false) : ACCOUNT_COLORS[listS.length % ACCOUNT_COLORS.length].hex;
          var tempAcc = {
            id: 'acc_' + Date.now(),
            name: 'Новый профиль',
            server: '',
            key: '',
            color: colS,
            lastSyncAt: 0,
            lastSyncStatus: 'local',
            dirty: false
          };
          listS.push(tempAcc);
          saveAccountsList(listS);
          switchAccount(tempAcc.id, { force: true, skipPinCheck: true, skipReload: true });
          if (typeof openLoginByKeyFlow === 'function') openLoginByKeyFlow(tempAcc);
        } else {
          promptTextValue('Имя нового профиля', '', function (name) {
            if (!name) return;
            promptTextValue('Ключ синхронизации (оставьте пустым для локального)', '', function (key) {
              var list = getAccountsList();
              var col = typeof pickDistinctProfileColor === 'function' ? pickDistinctProfileColor(list, false) : ACCOUNT_COLORS[list.length % ACCOUNT_COLORS.length].hex;
              var newAcc = {
                id: 'acc_' + Date.now(),
                name: name,
                server: '',
                key: key || '',
                color: col,
                lastSyncAt: 0,
                lastSyncStatus: key ? 'offline' : 'local',
                dirty: false
              };
              list.push(newAcc);
              saveAccountsList(list);
              switchAccount(newAcc.id, { force: true, skipPinCheck: true });
              noty('Профиль добавлен: ' + name);
              if (newAcc.key && typeof promptLinkNewProfileAsFriend === 'function') {
                setTimeout(function () { promptLinkNewProfileAsFriend(name); }, 500);
              }
            });
          });
        }
      },
      onBack: function () { openAccountQuickMenu(); }
    });
  }

  function openTorsherSettingsPanel(subComponent, _pinVerified) {
    if (!_pinVerified && typeof isActiveProfileKids === 'function' && isActiveProfileKids() && typeof hasAnyPinProtectedAccount === 'function' && hasAnyPinProtectedAccount()) {
      requireParentPinIfNeeded('settings', null, function () { openTorsherSettingsPanel(subComponent, true); });
      return;
    }
    try {
      var targetComp = (!subComponent || subComponent === PLUGIN_ID) ? (PLUGIN_ID + '_ui') : subComponent;
      closeSelectOnly();
      setTimeout(function () {
        try {
          if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
            Lampa.Controller.toggle('settings');
          }
          setTimeout(function () {
            try {
              if (window.Lampa && Lampa.Settings && typeof Lampa.Settings.create === 'function') {
                Lampa.Settings.create(targetComp);
              } else if (typeof window.$ === 'function') {
                var $folder = $('.settings-folder[data-component="' + targetComp + '"]').first();
                if ($folder.length) $folder.trigger('hover:enter');
              }
            } catch (e2) { logWarn('openTorsherSettingsPanel.create', e2); }
          }, 90);
        } catch (e1) { logWarn('openTorsherSettingsPanel.toggle', e1); }
      }, 60);
    } catch (err) {
      logWarn('openTorsherSettingsPanel', err);
    }
  }

  // === Зашифрованный сейф серверов (v1: PBKDF2-HMAC-SHA256 + HMAC-SHA256-CTR + Encrypt-then-MAC) ===
  // === Облачные профили TorrServer (AES-256-GCM на сервере, локальное применение в Lampa.Storage) ===
  // Все сетевые модули (05b, 06b, 06d, 06e) встроены напрямую в единый torsher.js (v0.99.134, без RU_EXT и eval)

  function looksLikeDirectServerUrl(s) {
    var str = String(s || '').trim();
    if (!str) return false;
    if (/^https?:\/\//i.test(str)) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(str)) return true;
    if (/^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/|$)/i.test(str)) return true;
    return false;
  }

  function openSyncServerInput(onSaved, onCancel) {
    var initialVal = getSyncDefaultServer();
    var hadExistingServer = !!initialVal;
    promptTextValue('Сервер синхронизации (https://...)', initialVal, function (val) {
      var clean = String(val || '').trim();
      if (!clean && hadExistingServer) {
        setSyncDefaultServer('', { viaCode: false });
        updateHeaderAccountIcon();
        noty('Сервер синхронизации очищен');
        if (typeof onSaved === 'function') onSaved('');
        return;
      }
      if (!clean) {
        if (typeof onCancel === 'function') onCancel();
        return;
      }
      if (!looksLikeDirectServerUrl(clean)) {
        noty('Укажите корректный адрес сервера (например, https://sync.example.com)');
        if (typeof onCancel === 'function') onCancel();
        return;
      }
      var norm = setSyncDefaultServer(clean, { viaCode: false });
      updateHeaderAccountIcon();
      noty(norm ? ('✅ Сервер сохранён: ' + norm) : 'Сервер синхронизации очищен');
      if (typeof onSaved === 'function') onSaved(norm);
    }, { forceLampaKeyboard: true, onCancel: onCancel });
  }

  function isProfileEmptyLocal(acc, activeId) {
    if (!acc || acc.id === activeId) return false;
    if (acc.isKids) return false;
    if (String(acc.token || acc.key || '').trim()) return false;
    var snap = loadProfileLocalSnapshot(acc.id);
    if (!snap) return true;
    var w = Array.isArray(snap.watching) ? snap.watching.length : 0;
    var f = Array.isArray(snap.favorites) ? snap.favorites.length : 0;
    var d = Array.isArray(snap.watched) ? snap.watched.length : 0;
    return (w + f + d) === 0;
  }

  function resetSoleProfileToCleanLocal(target) {
    suppressSyncHooks = true;
    try {
      var cleanId = (target && target.id) ? target.id : ('acc_' + Date.now());
      var cleanAcc = {
        id: cleanId,
        name: 'Основной',
        server: '',
        key: '',
        token: '',
        login: '',
        userId: '',
        color: (typeof ACCOUNT_COLORS !== 'undefined' && ACCOUNT_COLORS[0] && ACCOUNT_COLORS[0].hex) ? ACCOUNT_COLORS[0].hex : '#facc15',
        isKids: false,
        kidsAge: '',
        avatar: '',
        kidsAvatar: '',
        kidsColor: '',
        pinHash: '',
        lastSyncAt: 0,
        lastSyncStatus: 'local',
        dirty: false
      };
      saveAccountsList([cleanAcc]);
      try { Lampa.Storage.set(PLUGIN_ID + '_active_account_id', cleanId); } catch (eId) {}
      try { Lampa.Storage.set(PLUGIN_ID + '_profile_data_' + cleanId, ''); } catch (ePd) {}
      try { Lampa.Storage.set(PLUGIN_ID + '_snap_' + cleanId, ''); } catch (eSn) {}
      try { Lampa.Storage.set(PLUGIN_ID + '_watching_list', []); } catch (eW) {}
      try { Lampa.Storage.set(PLUGIN_ID + '_favorites_list', []); } catch (eF) {}
      try { Lampa.Storage.set(PLUGIN_ID + '_watched_list', []); } catch (eWd) {}
      try { Lampa.Storage.set(PLUGIN_ID + '_hidden_list', []); } catch (eH) {}
      try { Lampa.Storage.set(PLUGIN_ID + '_settings_updated_at', '0'); } catch (eSu) {}
      try { setBool('onboarded', false); } catch (eOnbR) {}
      if (typeof saveTombstones === 'function') saveTombstones({});
      try { delete syncLastEtagByAcc[cleanId]; } catch (eEt) {}
      try { watchedStore.invalidate(); watchingStore.invalidate(); favoritesStore.invalidate(); hiddenStore.invalidate(); } catch (eInv) {}
      try { $('body').removeClass('ru-kids-profile'); } catch (eKb) {}
      updateHeaderAccountIcon();
      if (typeof addLeftMenuButtons === 'function') addLeftMenuButtons();
      if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
      if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Профиль очищен. Данные на сервере не затронуты');
    } catch (eRst) {
      logWarn('resetSoleProfileToCleanLocal', eRst);
    } finally {
      suppressSyncHooks = false;
    }
  }

  function showPostProfileRemovalNextStep(removedName, hadOtherProfiles, removedWasActive) {
    try {
      var rest = getAccountsList();
      if (!window.Lampa || !Lampa.Select) {
        if (typeof reloadMain === 'function') reloadMain(currentMode || 'combo', false);
        return;
      }

      if (!hadOtherProfiles || rest.length <= 1 && !hadOtherProfiles) {
        Lampa.Select.show({
          title: 'Профиль «' + removedName + '» очищен',
          _ru_custom_select: true,
          items: [
            {
              title: '🛠️ Запустить Мастер настройки',
              subtitle: 'Войти в другой аккаунт по ключу / 6-значному ТВ-коду или настроить заново',
              action: 'wizard',
              selected: true
            },
            {
              title: '👤 Продолжить с локальным профилем',
              subtitle: 'Остаться в чистом локальном профиле «Основной» без мастера',
              action: 'local'
            }
          ],
          onSelect: function (sel) {
            if (sel && sel.action === 'wizard' && typeof openOnboardingWizard === 'function') {
              setTimeout(function () { openOnboardingWizard({ mode: 'first_run' }); }, 80);
              return;
            }
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Используется чистый локальный профиль «Основной»');
            if (typeof reloadMain === 'function') reloadMain(currentMode || 'combo', false);
          },
          onBack: function () {
            if (typeof reloadMain === 'function') reloadMain(currentMode || 'combo', false);
          }
        });
        return;
      }

      function openChooseRemainingProfile() {
        var rem = getAccountsList();
        if (rem.length >= 2 && typeof openProfilePickerOverlay === 'function') {
          setTimeout(function () { openProfilePickerOverlay(null, { force: true }); }, 80);
          return;
        }
        if (rem.length === 1) {
          switchAccount(rem[0].id, { force: true });
          return;
        }
        if (typeof reloadMain === 'function') reloadMain(currentMode || 'combo', false);
      }

      var nextItems = [
        {
          title: '🛠️ Запустить Мастер настройки',
          subtitle: 'Добавить новый аккаунт (войти по ключу, ТВ-коду или создать локальный)',
          action: 'wizard',
          selected: true
        },
        {
          title: '👥 Выбрать профиль (' + rest.length + ')',
          subtitle: rest.length === 1
            ? ('Перейти в оставшийся профиль «' + (rest[0].name || 'Профиль') + '»')
            : 'Открыть выбор из оставшихся профилей на устройстве',
          action: 'pick'
        }
      ];
      if (!removedWasActive) {
        var curNow = getActiveAccount();
        nextItems.push({
          title: '↩️ Остаться в текущем профиле' + (curNow && curNow.name ? (' «' + curNow.name + '»') : ''),
          subtitle: 'Вернуться в управление профилями',
          action: 'stay'
        });
      }

      Lampa.Select.show({
        title: 'Профиль «' + removedName + '» удалён',
        _ru_custom_select: true,
        items: nextItems,
        onSelect: function (sel) {
          if (!sel) return;
          if (sel.action === 'wizard' && typeof openOnboardingWizard === 'function') {
            setTimeout(function () { openOnboardingWizard({ mode: 'add_user' }); }, 80);
          } else if (sel.action === 'pick') {
            openChooseRemainingProfile();
          } else {
            openManageProfilesMenu(true);
          }
        },
        onBack: function () {
          if (removedWasActive) openChooseRemainingProfile();
          else openManageProfilesMenu(true);
        }
      });
    } catch (ePost) {
      logWarn('showPostProfileRemovalNextStep', ePost);
    }
  }

  function openManageProfilesMenu(_pinVerified) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var active = getActiveAccount();
      if (!_pinVerified && typeof isActiveProfileKids === 'function' && isActiveProfileKids() && typeof hasAnyPinProtectedAccount === 'function' && hasAnyPinProtectedAccount()) {
        requireParentPinIfNeeded('manage_profiles', active, function () { openManageProfilesMenu(true); });
        return;
      }
      var list = getAccountsList();
      var items = [];
      var emptyLocals = [];

      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        var isAct = active && p.id === active.id;
        var isEmpty = isProfileEmptyLocal(p, active ? active.id : '');
        if (isEmpty) emptyLocals.push(p);
        var ico = p.isKids ? '🧸 ' : '👤 ';
        var tag = isAct ? ' (активен)' : '';
        var sub = formatSyncStatusLine(p) + (isEmpty ? ' · Пустой локальный' : '');
        items.push({
          title: ico + (p.name || 'Без имени') + tag,
          subtitle: sub,
          action: 'pick_profile',
          accId: p.id
        });
      }

      items.push({
        title: '➕ Добавить профиль',
        subtitle: 'Новый взрослый или детский профиль',
        action: 'add_profile'
      });

      if (emptyLocals.length > 0) {
        items.push({
          title: '🧹 Удалить пустые локальные профили (' + emptyLocals.length + ')',
          subtitle: 'Очистить лишние локальные профили без ключа и списков',
          action: 'cleanup_empty'
        });
      }

      Lampa.Select.show({
        title: 'Управление профилями (' + list.length + ')',
        items: items,
        onSelect: function (sel) {
          if (!sel) return;
          if (sel.action === 'add_profile') {
            openAddAccountFlow();
            return;
          }
          if (sel.action === 'cleanup_empty') {
            var removeIds = {};
            for (var k = 0; k < emptyLocals.length; k++) removeIds[emptyLocals[k].id] = true;
            var kept = getAccountsList().filter(function (x) { return !removeIds[x.id]; });
            if (!kept.length) return;
            saveAccountsList(kept);
            for (var rmId in removeIds) {
              try { Lampa.Storage.set(PLUGIN_ID + '_profile_data_' + rmId, ''); } catch (eRm) {}
            }
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Удалено пустых профилей: ' + emptyLocals.length);
            openManageProfilesMenu(true);
            return;
          }
          if (sel.action === 'pick_profile' && sel.accId) {
            var target = getAccountById(sel.accId);
            if (!target) return;
            var isAct2 = active && target.id === active.id;
            var subItems = [];
            if (!isAct2) {
              subItems.push({ title: '▶ Переключиться на этот профиль', action: 'switch' });
            }
            subItems.push({ title: '✏ Настроить профиль', subtitle: 'Имя, аватар, цвет, детский режим и PIN', action: 'edit' });
            var curAccountsAll = getAccountsList();
            var isSoleProfile = curAccountsAll.length <= 1;
            var isCloudTarget = !!(target.token || target.key);
            if (isSoleProfile) {
              subItems.push({
                title: isCloudTarget ? '🚪 Выйти из аккаунта и очистить устройство' : '🗑 Очистить профиль и сбросить данные',
                subtitle: isCloudTarget
                  ? 'Отвяжет аккаунт на этом устройстве (данные на сервере и адрес сервера сохранятся)'
                  : 'Очистит локальные списки и сбросит профиль до чистого',
                action: 'delete'
              });
            } else {
              subItems.push({ title: '🗑 Удалить профиль с этого устройства', subtitle: 'Данные на сервере не удаляются', action: 'delete' });
            }
            Lampa.Select.show({
              title: (target.isKids ? '🧸 ' : '👤 ') + (target.name || 'Профиль'),
              items: subItems,
              onSelect: function (act) {
                if (!act) return;
                if (act.action === 'switch') {
                  switchAccount(target.id, { force: true });
                } else if (act.action === 'edit') {
                  openEditAccountMenu(target, true);
                } else if (act.action === 'delete') {
                  var confirmTitle = isSoleProfile
                    ? (isCloudTarget ? ('Выйти из «' + target.name + '» и очистить устройство?') : ('Очистить профиль «' + target.name + '»?'))
                    : ('Удалить профиль «' + target.name + '» с устройства?');
                  var confirmYes = isSoleProfile
                    ? (isCloudTarget ? 'Да, выйти и очистить' : 'Да, очистить профиль')
                    : 'Да, удалить локально';
                  Lampa.Select.show({
                    title: confirmTitle,
                    _ru_custom_select: true,
                    items: [
                      { title: confirmYes, confirm: true },
                      { title: 'Отмена', confirm: false }
                    ],
                    onSelect: function (c) {
                      if (!c || !c.confirm) { openManageProfilesMenu(true); return; }
                      var beforeList = getAccountsList();
                      if (beforeList.length <= 1) {
                        resetSoleProfileToCleanLocal(target);
                        showPostProfileRemovalNextStep(target.name || 'Профиль', false, true);
                      } else {
                        var rest = beforeList.filter(function (x) { return x.id !== target.id; });
                        saveAccountsList(rest);
                        try { Lampa.Storage.set(PLUGIN_ID + '_profile_data_' + target.id, ''); } catch (eDel) {}
                        try { Lampa.Storage.set(PLUGIN_ID + '_snap_' + target.id, ''); } catch (eDel2) {}
                        try { delete syncLastEtagByAcc[target.id]; } catch (eDel3) {}
                        if (isAct2 && rest.length) {
                          switchAccount(rest[0].id, { force: true, skipPinCheck: true, skipReload: true });
                        }
                        updateHeaderAccountIcon();
                        if (typeof addLeftMenuButtons === 'function') addLeftMenuButtons();
                        if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Профиль «' + target.name + '» удалён с устройства');
                        showPostProfileRemovalNextStep(target.name || 'Профиль', true, isAct2);
                      }
                    },
                    onBack: function () { openManageProfilesMenu(true); }
                  });
                }
              },
              onBack: function () { openManageProfilesMenu(true); }
            });
          }
        },
        onBack: function () { openAccountQuickMenu(); }
      });
    } catch (e) {
      logWarn('openManageProfilesMenu', e);
    }
  }



  function openDevicesAndServerSubmenu(active) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var acc = active || getActiveAccount();
      var srvDisplay = getSyncServerDisplayName();
      var devBadge = (acc && acc.deviceName) ? ((getDeviceTypeMeta(acc.deviceType).icon || '📱') + ' Это: ' + acc.deviceName) : 'Не задано — выбрать тип и название';
      var items = [
        { title: '📱 Мои устройства', subtitle: (acc && (acc.token || acc.key)) ? devBadge : 'Доступно после входа в сетевой аккаунт', action: 'my_devices' },
        { title: '📺 Войти по 6-значному коду', subtitle: 'Ввести одноразовый код с другого устройства или из админки', action: 'tv_code_login' },
        { title: '🔗 Связанные профили (подтянуть / отвязать)', subtitle: 'Добавить профили с других устройств или отвязать лишние', action: 'linked_profiles' },
        { title: '🔑 Войти по ключу (TR-XXXX-XXXX)', subtitle: acc && acc.login ? ('Подключён: @' + acc.login) : 'Полный ключ доступа для синхронизации и друзей', action: 'login_key' },
        { title: '🔄 Синхронизировать все аккаунты сейчас', subtitle: formatSyncStatusLine(acc), action: 'sync_now' },
        { title: '🌐 Сервер синхронизации', subtitle: srvDisplay || 'Не задан', action: 'default_server' }
      ];
      Lampa.Select.show({
        title: 'Устройства, вход и сервер',
        items: items,
        onSelect: function (a) {
          if (!a) return;
          if (a.action === 'my_devices') {
            openMyDevicesMenu(getActiveAccount(), function () { openDevicesAndServerSubmenu(getActiveAccount()); });
          } else if (a.action === 'tv_code_login' && typeof openTvCodeLoginFlow === 'function') {
            openTvCodeLoginFlow(getActiveAccount());
          } else if (a.action === 'linked_profiles' && typeof openLinkedProfilesSettingsMenu === 'function') {
            openLinkedProfilesSettingsMenu(getActiveAccount());
          } else if (a.action === 'login_key' && typeof openLoginByKeyFlow === 'function') {
            openLoginByKeyFlow(getActiveAccount());
          } else if (a.action === 'sync_now') {
            syncAllAccounts({ reason: 'manual', manual: true });
          } else if (a.action === 'default_server') {
            openSyncServerInput(function (norm) {
              if (norm && (getActiveAccount().token || getActiveAccount().key)) syncActiveAccount({ manual: true });
            });
          }
        },
        onBack: function () { openAccountQuickMenu(); }
      });
    } catch (e) {
      logWarn('openDevicesAndServerSubmenu', e);
    }
  }

  function openAccountQuickMenu() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var active = getActiveAccount();
      var list = getAccountsList();
      var isKids = !!(active && active.isKids);
      var isServerAcc = !!(active && (active.token || active.key) && getEffectiveServerUrl(active));
      var items = [];

      // 1. Текущий профиль (настройки профиля)
      var activeBadge = isKids ? '🧸 ' : '👤 ';
      items.push({
        title: activeBadge + (active.name || 'Профиль'),
        subtitle: formatSyncStatusLine(active) + ' · Настроить профиль',
        action: 'edit_active'
      });

      // 2. Переключение профилей (2-3 профиля — сразу строки; 4+ — компактная кнопка «Кто смотрит?»)
      if (list.length >= 2 && list.length <= 3) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === active.id) continue;
          var pEmoji = list[i].isKids ? '🧸 ' : '→ ';
          items.push({
            title: (list[i].isKids ? '→ 🧸 ' : '→ ') + list[i].name,
            subtitle: formatSyncStatusLine(list[i]),
            action: 'switch',
            accId: list[i].id
          });
        }
      } else if (list.length >= 4 && typeof openProfilePickerOverlay === 'function') {
        items.push({
          title: '🎬 Сменить профиль (' + list.length + ')',
          subtitle: 'Открыть экран «Кто смотрит?»',
          action: 'open_picker'
        });
      }

      // 3. Друзья и рекомендации (или Советы от семьи для детского профиля)
      var unreadCount = (typeof getFriendsRecsShelfCards === 'function') ? getFriendsRecsShelfCards().length : 0;
      if (isKids) {
        items.push({
          title: '👨‍👩‍👧 Советы от семьи',
          subtitle: unreadCount > 0 ? ('Новых советов: ' + unreadCount) : 'Что посоветовали родители',
          action: 'open_friends'
        });
      } else {
        items.push({
          title: '👥 Друзья и рекомендации' + (unreadCount > 0 ? (' (' + unreadCount + ')') : ''),
          subtitle: unreadCount > 0 ? ('Новых рекомендаций: ' + unreadCount) : 'Добавить друга, группы и входящие советы',
          action: 'open_friends'
        });

        // 4. В 1 клик: одноразовый код для ТВ (для взрослого сетевого профиля)
        if (isServerAcc) {
          items.push({
            title: '📲 Код для входа на ТВ',
            subtitle: 'Выдать 6-значный код для подключения другого устройства',
            action: 'tv_code_issue'
          });
        }

        // 5. Подменю редких сетевых действий
        items.push({
          title: '☁ Устройства, вход и сервер ▸',
          subtitle: isServerAcc ? 'Вход по коду/ключу, связанные профили, синхронизация, сервер' : 'Подключить сервер, войти по коду ТВ или ключу',
          action: 'devices_server'
        });

        // 6. Управление профилями (добавить, настроить или удалить любой профиль на устройстве)
        items.push({
          title: '🛠 Управление профилями (' + list.length + ')',
          subtitle: 'Добавить, настроить или удалить лишние профили на устройстве',
          action: 'manage_profiles'
        });

        // 7. Светофор системы (диагностика узлов)
        items.push({
          title: '🚦 Светофор системы',
          subtitle: 'Статус NAS · TorrServer · Парсер · TMDB',
          action: 'open_traffic_light'
        });

        // 8. Настройки Торшера
        items.push({
          title: '⚙ Настройки Торшера',
          subtitle: 'Все разделы настроек плагина',
          action: 'open_settings'
        });
      }

      Lampa.Select.show({
        title: isKids ? ('Детский профиль · ' + active.name) : 'Профиль Торшера',
        items: items,
        onSelect: function (a) {
          if (!a) return;
          if (a.action === 'open_picker' && typeof openProfilePickerOverlay === 'function') {
            openProfilePickerOverlay();
          } else if (a.action === 'switch' && a.accId) {
            switchAccount(a.accId, { force: true });
          } else if (a.action === 'open_friends' && typeof openFriendsMainMenu === 'function') {
            openFriendsMainMenu();
          } else if (a.action === 'tv_code_issue' && typeof openIssueTvCodeModal === 'function') {
            openIssueTvCodeModal(getActiveAccount());
          } else if (a.action === 'devices_server') {
            openDevicesAndServerSubmenu(getActiveAccount());
          } else if (a.action === 'open_traffic_light' && typeof openSystemTrafficLightModal === 'function') {
            openSystemTrafficLightModal(function () { backToController('content'); });
          } else if (a.action === 'open_settings') {
            openTorsherSettingsPanel(PLUGIN_ID);
          } else if (a.action === 'manage_profiles') {
            openManageProfilesMenu();
          } else if (a.action === 'add') {
            openAddAccountFlow();
          } else if (a.action === 'edit_active') {
            openEditAccountMenu(getActiveAccount());
          }
        },
        onBack: function () { backToController('content'); }
      });
    } catch (e) {
      logWarn('openAccountQuickMenu', e);
    }
  }

  function updateHeaderAccountIcon() {
    try {
      if (typeof window.$ !== 'function') return;
      var hideStd = getBool('sync_hide_lampa_profile', true);
      $('body').toggleClass('ru-hide-lampa-profile', hideStd);

      if (typeof updateHeaderHelpButton === 'function') updateHeaderHelpButton();
      var $btn = $('.head__actions .ru-head-account');
      if (!$btn.length) return;

      var acc = getActiveAccount();
      var color = (acc && acc.color) || '#f5c518';
      var server = getEffectiveServerUrl(acc);
      var key = String((acc && (acc.token || acc.key)) || '').trim();
      var st = (!server || !key) ? 'local' : (syncInProgress ? 'syncing' : ((acc && acc.lastSyncStatus) || syncLastStatus || 'local'));

      $btn.attr('title', 'Торшер: ' + (acc ? acc.name : 'Аккаунт') + ' (' + formatSyncStatusLine(acc) + ')');
      var iconHtml = (acc && acc.isKids && typeof getKidsAvatarSvg === 'function')
        ? getKidsAvatarSvg(acc.kidsAvatar || 'cat', acc.kidsColor || '#f59e0b', true)
        : getAdultAvatarSvg(acc && acc.avatar, color, true);
      $btn.find('.ru-head-account__ico').html(iconHtml);
      var $dot = $btn.find('.ru-head-dot');
      $dot.removeClass('ru-head-dot--ok ru-head-dot--syncing ru-head-dot--offline ru-head-dot--auth_error ru-head-dot--local');
      $dot.addClass('ru-head-dot--' + st);
      if (typeof syncHeaderTrafficLightFromSyncStatus === 'function') syncHeaderTrafficLightFromSyncStatus(st);
    } catch (e) {}
  }

  function syncBest12mBanner() {
    try {
      if (typeof window.$ !== 'function') return;
      var $active = $('.activity--active').first();
      if (!$active.length) return;
      var $body = $active.find('.scroll__body').first();
      if (!$body.length) return;
      var on = isBest12mEnabled();
      var activeAct = getActiveAct();
      var isTorsherScreen = !!(
        (!activeAct || activeAct.component === 'main') && currentMode !== 'standard'
      ) || !!(
        activeAct && activeAct.source === PLUGIN_ID && !isPersonalListGrid(activeAct)
      );
      // Удаляем старую невыбираемую на ТВ плашку из .scroll__body — шестерёнка теперь живёт нативно в шапке (.head__actions)
      var $oldComboBtn = $body.children('.ru-combo-cfg-banner');
      if ($oldComboBtn.length) $oldComboBtn.remove();
      var activeMode = (activeAct && activeAct.ru_mode) || currentMode;
      updateHeaderCategoryGearIcon(activeMode && activeMode !== 'standard' ? activeMode : undefined);

      var $existing = $body.children('.ru-best12m-banner');
      if (!on || !isTorsherScreen) {
        if ($existing.length) $existing.remove();
        return;
      }
      if ($existing.length) return;
      var $banner = $(
        '<div class="ru-best12m-banner selector">' +
          '<span>👍 Режим: Лучшее за 12 месяцев</span>' +
          '<span class="ru-best12m-banner__off">· Выключить ✕</span>' +
        '</div>'
      );
      $banner.on('hover:enter click', function () {
        setBest12mEnabled(false);
        noty('Режим «Лучшее за 12 месяцев» выключен');
        var curAct = Lampa.Activity && typeof Lampa.Activity.active === 'function' ? Lampa.Activity.active() : activeAct;
        var stayMode = (curAct && curAct.ru_mode && isValidConcreteMode(curAct.ru_mode))
          ? curAct.ru_mode
          : (pendingMode && isValidConcreteMode(pendingMode) ? pendingMode : currentMode);
        if (!curAct || curAct.component === 'main') {
          if (stayMode !== 'standard') reloadMain(stayMode, false);
        }
      });
      $body.prepend($banner);
    } catch (e) {}
  }

  function updateHeaderCategoryGearIcon(forceMode) {
    try {
      if (typeof window.$ !== 'function') return;
      var $btn = $('.head__actions .ru-head-cfg');
      if (!$btn.length) return;
      var activeAct = getActiveAct();
      var isTorsherScreen = !!(
        (!activeAct || activeAct.component === 'main') && currentMode !== 'standard'
      ) || !!(
        activeAct && activeAct.source === PLUGIN_ID && !isPersonalListGrid(activeAct)
      );
      var mode = forceMode !== undefined ? forceMode : (isTorsherScreen ? ((activeAct && activeAct.ru_mode) || currentMode) : '');
      var show = !!(mode && mode !== 'standard' && !(typeof isActiveProfileKids === 'function' && isActiveProfileKids()));
      if (show) {
        $btn.removeClass('ru-head-cfg--hidden ru-head-three-dots');
        $btn.css('display', 'flex');
        $btn.attr('data-ru-gear-mode', mode);
        $btn.attr('title', 'Настроить «' + getTitleForMode(mode) + '»');
      } else {
        $btn.addClass('ru-head-cfg--hidden');
        $btn.css('display', 'none');
      }
    } catch (e) {}
  }

  function injectHeaderCategoryGearButton($actions) {
    try {
      if (typeof window.$ !== 'function') return;
      $actions = $actions || $('.head__actions');
      if (!$actions.length) return;
      if ($actions.find('.ru-head-cfg').length) {
        updateHeaderCategoryGearIcon();
        return;
      }
      var gearSvg =
        '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
        '<line x1="4" y1="6" x2="20" y2="6"></line>' +
        '<line x1="4" y1="12" x2="20" y2="12"></line>' +
        '<line x1="4" y1="18" x2="20" y2="18"></line>' +
        '<circle cx="9" cy="6" r="2.4" fill="currentColor" stroke="currentColor"></circle>' +
        '<circle cx="15" cy="12" r="2.4" fill="currentColor" stroke="currentColor"></circle>' +
        '<circle cx="10" cy="18" r="2.4" fill="currentColor" stroke="currentColor"></circle>' +
        '</svg>';
      var $btn = $('<div class="head__action selector ru-head-cfg">' + gearSvg + '</div>');
      var lastTap = 0;
      $btn.on('hover:enter click', function (ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        var t = Date.now();
        if (t - lastTap < 320) return;
        lastTap = t;
        var m = $(this).attr('data-ru-gear-mode') || currentMode;
        if (m && m !== 'standard' && typeof openCategoryManageMenu === 'function') {
          openCategoryManageMenu(m);
        }
      });
      $actions.append($btn);
      updateHeaderCategoryGearIcon();
      reorderHeaderActions($actions);
    } catch (e) {}
  }

  function updateHeaderBest12mIcon() {
    try {
      if (typeof window.$ !== 'function') return;
      var $btn = $('.head__actions .ru-head-best12m');
      if ($btn.length) {
        var on = isBest12mEnabled();
        $btn.toggleClass('is-active', on);
        $btn.attr('title', on ? 'Лучшее за 12 месяцев (ВКЛ — нажмите, чтобы выключить)' : 'Лучшее за 12 месяцев');
      }
      syncBest12mBanner();
    } catch (e) {}
  }

  function injectHeaderBest12mButton($actions) {
    try {
      if (typeof window.$ !== 'function') return;
      $actions = $actions || $('.head__actions');
      if (!$actions.length) return;
      injectHeaderCategoryGearButton($actions);
      if ($actions.find('.ru-head-best12m').length) {
        updateHeaderBest12mIcon();
        return;
      }

      var thumbSvg =
        svg24('<path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"></path>' +
          '<path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path>');

      var $btn = $('<div class="head__action selector ru-head-best12m">' + thumbSvg + '</div>');
      var lastTap = 0;
      $btn.on('hover:enter click', function (ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        var t = Date.now();
        if (t - lastTap < 320) return;
        lastTap = t;

        var nextOn = !isBest12mEnabled();
        setBest12mEnabled(nextOn);
        if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
        if (typeof scheduleSyncPush === 'function') scheduleSyncPush('best_12m', 1200);
        if (Lampa.Noty) {
          Lampa.Noty.show(nextOn ? 'Режим «Лучшее за 12 месяцев» включён' : 'Режим «Лучшее за 12 месяцев» выключен');
        }
        try {
          var active = getActiveAct();
          var stayMode = (active && active.ru_mode && isValidConcreteMode(active.ru_mode))
            ? active.ru_mode
            : (pendingMode && isValidConcreteMode(pendingMode) ? pendingMode : currentMode);
          if (!active || active.component === 'main') {
            if (stayMode === 'standard') {
              if (nextOn && Lampa.Noty) Lampa.Noty.show('Режим «Лучшее за 12 мес.» работает в разделах Торшера');
            } else {
              reloadMain(stayMode, false);
            }
          }
        } catch (err) {}
      });

      $actions.append($btn);
      updateHeaderBest12mIcon();
      reorderHeaderActions($actions);
    } catch (e) {
      logWarn('injectHeaderBest12mButton', e);
    }
  }

  function formatResolutionShortLabel(res) {
    var r = String(res || '').trim();
    if (r === '2160') return '4K';
    if (r === '1080') return '1080p';
    if (r === '720') return '720p';
    if (r === '480') return '480p';
    if (/^\d{3,4}$/.test(r)) return r + 'p';
    return '1080p';
  }

  function getActiveDeviceQualityBadgeText() {
    try {
      var travelOn = typeof isTravelModeActive === 'function' && isTravelModeActive();
      if (travelOn) {
        var pid = typeof getTravelModePresetId === 'function' ? getTravelModePresetId() : 'lite_sd';
        if (pid === 'max_seeders') return 'MAX';
        var pInfo = typeof getTravelModePresetInfo === 'function' ? getTravelModePresetInfo() : null;
        return formatResolutionShortLabel((pInfo && pInfo.cfg && pInfo.cfg.resolution) || '480');
      }
      var cfg = typeof getBestTorrentConfig === 'function' ? getBestTorrentConfig(true) : null;
      return formatResolutionShortLabel((cfg && cfg.resolution) || '1080');
    } catch (e) {
      return '1080p';
    }
  }

  function updateHeaderTravelButton() {
    try {
      if (typeof window.$ !== 'function') return;
      var $btn = $('.head__actions .ru-head-travel');
      if (!$btn.length) return;
      var active = typeof isTravelModeActive === 'function' && isTravelModeActive();
      $btn.toggleClass('is-active', active);
      var qLabel = getActiveDeviceQualityBadgeText();
      var $lbl = $btn.find('.ru-head-travel__label');
      if ($lbl.length) $lbl.text(qLabel);
      var pInfo = typeof getTravelModePresetInfo === 'function' ? getTravelModePresetInfo() : { shortName: 'SD / 480p' };
      var rem = (active && typeof getTravelModeRemainingText === 'function') ? (' (' + getTravelModeRemainingText() + ')') : '';
      $btn.attr('title', active
        ? ('В дороге: ' + qLabel + ' · ' + pInfo.shortName + rem + ' (нажмите для выбора)')
        : ('Качество этого устройства: ' + qLabel + ' (нажмите для смены, удержание — «В дороге»)'));
    } catch (e) {}
  }

  function openHeaderQualityMenu() {
    try {
      if (!window.Lampa || !Lampa.Select || typeof Lampa.Select.show !== 'function') return;
      var travelOn = typeof isTravelModeActive === 'function' && isTravelModeActive();
      var travelPid = typeof getTravelModePresetId === 'function' ? getTravelModePresetId() : 'lite_sd';
      var homeCfg = typeof getBestTorrentConfig === 'function' ? getBestTorrentConfig(true) : { resolution: '1080' };
      var homeRes = String((homeCfg && homeCfg.resolution) || '1080');
      var homeLabel = formatResolutionShortLabel(homeRes);
      var items = [];

      if (travelOn) {
        var remTxt = typeof getTravelModeRemainingText === 'function' ? getTravelModeRemainingText() : '';
        items.push({
          title: '🏠 Выключить «В дороге» (вернуться к ' + homeLabel + ')',
          subtitle: 'Активен временный режим' + (remTxt ? (' · осталось ' + remTxt) : ''),
          act: 'travel_off'
        });
      }

      items.push({
        title: '🔴 В дороге на 24 ч: 480p (SD)' + (travelOn && travelPid === 'lite_sd' ? ' · ВКЛ' : ''),
        subtitle: 'Временный лимит: минимум ГБ + макс. сидов (домашний ' + homeLabel + ' сохранится)',
        act: 'travel_preset',
        presetId: 'lite_sd',
        selected: travelOn && travelPid === 'lite_sd'
      });
      items.push({
        title: '🔴 В дороге на 24 ч: 720p' + (travelOn && travelPid === 'fast_720' ? ' · ВКЛ' : ''),
        subtitle: 'Временный лимит: до 5 Мбит/с + макс. сидов (домашний ' + homeLabel + ' сохранится)',
        act: 'travel_preset',
        presetId: 'fast_720',
        selected: travelOn && travelPid === 'fast_720'
      });

      var homeOpts = [
        { res: '2160', title: '🎯 4K UHD', sub: 'Постоянное качество для этого устройства (2160p)' },
        { res: '1080', title: '🎯 1080p Full HD', sub: 'Постоянное качество для этого устройства (1080p)' },
        { res: '720', title: '🎯 720p HD', sub: 'Постоянное качество для этого устройства (720p)' },
        { res: '480', title: '🎯 480p SD', sub: 'Постоянное качество для этого устройства (480p)' }
      ];
      for (var i = 0; i < homeOpts.length; i++) {
        var ho = homeOpts[i];
        var isCurHome = !travelOn && homeRes === ho.res;
        items.push({
          title: ho.title + (isCurHome ? ' · текущее' : ''),
          subtitle: ho.sub,
          act: 'set_home_res',
          res: ho.res,
          selected: isCurHome
        });
      }

      if (typeof openBestTorrentSettingsMenu === 'function') {
        items.push({
          title: '⚙️ Подробные настройки автоподбора…',
          subtitle: 'Битрейт, Dolby Vision / HDR, русская озвучка, сиды',
          act: 'open_full'
        });
      }

      Lampa.Select.show({
        title: 'Качество этого устройства (' + getActiveDeviceQualityBadgeText() + ')',
        _ru_custom_select: true,
        items: items,
        onSelect: function (sel) {
          if (!sel) return;
          if (typeof closeSelectOnly === 'function') closeSelectOnly();
          if (sel.act === 'travel_off') {
            if (typeof setTravelMode24h === 'function') setTravelMode24h(false);
            updateHeaderTravelButton();
            if (typeof noty === 'function') noty('🏠 Режим «В дороге» выключен (' + homeLabel + ')');
            backToController('content');
            return;
          }
          if (sel.act === 'travel_preset' && sel.presetId) {
            try { Lampa.Storage.set(PLUGIN_ID + '_travel_mode_preset', sel.presetId); } catch (eTp) {}
            if (typeof setTravelMode24h === 'function') setTravelMode24h(true);
            updateHeaderTravelButton();
            var pInfoNow = typeof getTravelModePresetInfo === 'function' ? getTravelModePresetInfo() : { shortName: sel.presetId };
            if (typeof noty === 'function') noty('🔴 В дороге на 24 ч: ' + pInfoNow.shortName);
            backToController('content');
            return;
          }
          if (sel.act === 'set_home_res' && sel.res) {
            if (travelOn && typeof setTravelMode24h === 'function') setTravelMode24h(false);
            var curCfg = typeof getBestTorrentConfig === 'function' ? getBestTorrentConfig(true) : {};
            var nextCfg = Object.assign({}, curCfg, { resolution: sel.res, preset: 'custom' });
            if (typeof saveBestTorrentConfig === 'function') saveBestTorrentConfig(nextCfg);
            updateHeaderTravelButton();
            if (typeof noty === 'function') noty('🎯 Качество устройства: ' + formatResolutionShortLabel(sel.res));
            backToController('content');
            return;
          }
          if (sel.act === 'open_full' && typeof openBestTorrentSettingsMenu === 'function') {
            setTimeout(function () { openBestTorrentSettingsMenu(); }, 100);
            return;
          }
          backToController('content');
        },
        onBack: function () {
          backToController('content');
        }
      });
    } catch (e) {
      logWarn('openHeaderQualityMenu', e);
    }
  }

  function injectHeaderTravelButton($actions) {
    try {
      if (typeof window.$ !== 'function') return;
      $actions = $actions || $('.head__actions');
      if (!$actions.length) return;
      var $existing = $actions.find('.ru-head-travel');
      if ($existing.length) {
        updateHeaderTravelButton();
        reorderHeaderActions($actions);
        return;
      }
      var qLabel = getActiveDeviceQualityBadgeText();
      var $btn = $(
        '<div class="head__action selector ru-head-travel" title="Качество этого устройства">' +
          '<span class="ru-head-travel__label">' + qLabel + '</span>' +
          '<span class="ru-head-travel__dot"></span>' +
        '</div>'
      );
      var lastTap = 0;
      var lastLongAt = 0;
      var holdTimer = null;

      function toggleTravelQuick(ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        lastLongAt = Date.now();
        if (typeof isTravelModeActive === 'function' && typeof setTravelMode24h === 'function') {
          var nextOn = !isTravelModeActive();
          setTravelMode24h(nextOn);
          var pInfo = typeof getTravelModePresetInfo === 'function' ? getTravelModePresetInfo() : { shortName: 'SD / 480p' };
          if (typeof noty === 'function') {
            noty(nextOn
              ? ('🔴 В дороге на 24 ч: ' + pInfo.shortName)
              : ('🏠 Режим «В дороге» выключен (' + getActiveDeviceQualityBadgeText() + ')'));
          }
          updateHeaderTravelButton();
        }
      }

      $btn.on('hover:long', toggleTravelQuick);
      $btn.on('pointerdown touchstart mousedown', function (ev) {
        if (ev && ev.type === 'mousedown' && ev.button && ev.button !== 0) return;
        if (holdTimer) clearTimeout(holdTimer);
        holdTimer = setTimeout(function () {
          holdTimer = null;
          toggleTravelQuick(ev);
        }, 500);
      });
      $btn.on('pointerup pointercancel pointerleave touchend touchcancel mouseup mouseleave', function () {
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      });

      $btn.on('hover:enter click', function (ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        var now = Date.now();
        if (now - lastLongAt < 500) return;
        if (now - lastTap < 320) return;
        lastTap = now;
        openHeaderQualityMenu();
      });
      $actions.append($btn);
      updateHeaderTravelButton();
      reorderHeaderActions($actions);
    } catch (e) {
      logWarn('injectHeaderTravelButton', e);
    }
  }

  function injectHeaderExitButton($actions) {
    try {
      if (typeof window.$ !== 'function') return;
      $actions = $actions || $('.head__actions');
      if (!$actions.length) return;
      if ($actions.find('.ru-head-exit').length) {
        reorderHeaderActions($actions);
        return;
      }
      var exitSvg =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>' +
          '<polyline points="16 17 21 12 16 7"></polyline>' +
          '<line x1="21" y1="12" x2="9" y2="12"></line>' +
        '</svg>';
      var $btn = $('<div class="head__action selector ru-head-exit" title="Выход из Lampa">' + exitSvg + '</div>');
      var lastTap = 0;
      $btn.on('hover:enter click', function (ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        var now = Date.now();
        if (now - lastTap < 320) return;
        lastTap = now;
        if (typeof openTorsherExitModal === 'function') {
          openTorsherExitModal('head');
        } else if (typeof exitLampaAppSafe === 'function') {
          exitLampaAppSafe();
        }
      });
      $actions.append($btn);
      reorderHeaderActions($actions);
    } catch (e) {
      logWarn('injectHeaderExitButton', e);
    }
  }

  // Единый порядок кнопок верхней панели:
  // Поиск · 12 мес · (Друзья) · Витрина · Настройки · Справка · Качество (4K/1080p/...) · Профиль+Светофор · Выход
  var HEADER_ACTION_ORDER = [
    '.open--search',
    '.ru-head-best12m',
    '.ru-head-friends',
    '.ru-head-cfg',
    '.open--settings',
    '.ru-head-help',
    '.ru-head-travel',
    '.ru-head-account',
    '.ru-head-exit'
  ];

  var headerReorderBusy = false;
  var headerCleanObserver = null;
  var headerCleanObservedEl = null;

  function isWhitelistedHeaderElement($el) {
    if (!$el || !$el.length) return true;
    if ($el.hasClass('head__split')) return true;
    for (var i = 0; i < HEADER_ACTION_ORDER.length; i++) {
      var cls = HEADER_ACTION_ORDER[i].replace(/^\./, '');
      if ($el.hasClass(cls)) return true;
    }
    return false;
  }

  function enforceCleanHeaderActions($actions) {
    try {
      if (typeof window.$ !== 'function') return;
      $actions = $actions || $('.head__actions');
      if (!$actions.length) return;
      var cleanOn = getBool('strict_clean_header', true);
      $('body').toggleClass('ru-clean-header', cleanOn);
      $actions.children().each(function () {
        var $el = $(this);
        if (isWhitelistedHeaderElement($el)) return;
        if (cleanOn) {
          if ($el.hasClass('selector')) {
            $el.removeClass('selector').attr('data-ru-clean-hidden', '1');
          }
        } else {
          if ($el.attr('data-ru-clean-hidden') === '1') {
            $el.addClass('selector').removeAttr('data-ru-clean-hidden');
          }
        }
      });
      var rawEl = $actions[0];
      if (rawEl && headerCleanObservedEl !== rawEl && typeof MutationObserver === 'function') {
        if (headerCleanObserver) {
          try { headerCleanObserver.disconnect(); } catch (eDis) {}
        }
        headerCleanObservedEl = rawEl;
        headerCleanObserver = new MutationObserver(function () {
          if (headerReorderBusy) return;
          enforceCleanHeaderActions($actions);
          reorderHeaderActions($actions);
        });
        headerCleanObserver.observe(rawEl, { childList: true });
      }
    } catch (e) {}
  }

  function reorderHeaderActions($actions) {
    try {
      if (typeof window.$ !== 'function') return;
      $actions = $actions || $('.head__actions');
      if (!$actions.length) return;
      enforceCleanHeaderActions($actions);
      var ordered = [];
      for (var i = 0; i < HEADER_ACTION_ORDER.length; i++) {
        var $el = $actions.children(HEADER_ACTION_ORDER[i]).first();
        if ($el.length) ordered.push($el[0]);
      }
      if (ordered.length < 2) return;
      var domKids = $actions.children().toArray();
      var prevIdx = -1;
      var alreadyOrdered = true;
      for (var k = 0; k < ordered.length; k++) {
        var curIdx = domKids.indexOf(ordered[k]);
        if (curIdx <= prevIdx) {
          alreadyOrdered = false;
          break;
        }
        prevIdx = curIdx;
      }
      if (alreadyOrdered) return;
      headerReorderBusy = true;
      try {
        for (var j = 0; j < ordered.length; j++) {
          $actions.append(ordered[j]);
        }
      } finally {
        headerReorderBusy = false;
      }
    } catch (e) {
      headerReorderBusy = false;
    }
  }

  var headerTrafficBootScheduled = false;

  function injectHeaderTrafficLightButton($actions) {
    try {
      if (typeof window.$ !== 'function' || !$actions || !$actions.length) return;
      // Удаляем старую отдельную кнопку светофора, если осталась рядом в .head__actions
      $actions.children('.ru-head-traffic').remove();
      var $accBtn = $actions.find('.ru-head-account').first();
      if (!$accBtn.length) return;
      if ($accBtn.find('.ru-head-traffic').length) {
        if (typeof updateHeaderTrafficLightUI === 'function') updateHeaderTrafficLightUI();
        return;
      }
      var $tl = $(
        '<span class="ru-head-traffic" title="Светофор системы (NAS · TorrServer · Парсер · TMDB)">' +
          '<span class="ru-tl-led ru-tl-led--unconfigured" data-node="sync"></span>' +
          '<span class="ru-tl-led ru-tl-led--unconfigured" data-node="torr"></span>' +
          '<span class="ru-tl-led ru-tl-led--unconfigured" data-node="parser"></span>' +
          '<span class="ru-tl-led ru-tl-led--unconfigured" data-node="tmdb"></span>' +
        '</span>'
      );
      $accBtn.append($tl);
      if (typeof updateHeaderTrafficLightUI === 'function') updateHeaderTrafficLightUI();
      if (!headerTrafficBootScheduled) {
        headerTrafficBootScheduled = true;
        setTimeout(function () {
          if (typeof refreshHeaderTrafficLight === 'function') refreshHeaderTrafficLight(false);
        }, 3500);
      }
    } catch (e) {
      logWarn('injectHeaderTrafficLightButton', e);
    }
  }

  function injectHeaderAccountButton() {
    try {
      if (typeof window.$ !== 'function') return;
      var $actions = $('.head__actions');
      if (!$actions.length) return;

      var hideStd = getBool('sync_hide_lampa_profile', true);
      $('body').toggleClass('ru-hide-lampa-profile', hideStd);

      // Скрываем кнопку «Добавить друга» / «Совместный просмотр» независимо от сборки Lampa
      $actions.find('.head__action').each(function () {
        var $el = $(this);
        if ($el.hasClass('ru-head-account') || $el.hasClass('ru-head-traffic') || $el.hasClass('ru-head-help') || $el.hasClass('ru-head-travel') || $el.hasClass('ru-head-exit') || $el.hasClass('open--search') || $el.hasClass('open--settings') || $el.hasClass('full--screen')) return;
        var meta = (($el.attr('class') || '') + ' ' + ($el.attr('data-action') || '') + ' ' + ($el.attr('title') || '') + ' ' + ($el.attr('aria-label') || '')).toLowerCase();
        if (/friend|invite|broadcast|друг/.test(meta)) {
          $el.css('display', 'none');
        }
      });

      injectHeaderBest12mButton($actions);
      injectHeaderTravelButton($actions);

      var $existing = $actions.find('.ru-head-account');
      if ($existing.length) {
        injectHeaderTrafficLightButton($actions);
        updateHeaderAccountIcon();
        if (typeof injectHeaderHelpButton === 'function') injectHeaderHelpButton($actions);
        injectHeaderExitButton($actions);
        reorderHeaderActions($actions);
        return;
      }

      var $btn = $(
        '<div class="head__action selector ru-head-account" title="Профиль Торшера (долгое нажатие — светофор)">' +
          '<span class="ru-head-account__ico"></span>' +
          '<span class="ru-head-dot ru-head-dot--local"></span>' +
        '</div>'
      );

      var lastClickAt = 0;
      var lastLongAt = 0;
      var holdTimer = null;

      function triggerTrafficLightLongPress(ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        lastLongAt = Date.now();
        if (typeof openSystemTrafficLightModal === 'function') {
          openSystemTrafficLightModal(function () { backToController('content'); });
        }
      }

      $btn.on('hover:long', function (ev) {
        triggerTrafficLightLongPress(ev);
      });

      $btn.on('pointerdown touchstart mousedown', function (ev) {
        if (ev && ev.type === 'mousedown' && ev.button && ev.button !== 0) return;
        if (holdTimer) clearTimeout(holdTimer);
        holdTimer = setTimeout(function () {
          holdTimer = null;
          triggerTrafficLightLongPress(ev);
        }, 500);
      });

      $btn.on('pointerup pointercancel pointerleave touchend touchcancel mouseup mouseleave', function () {
        if (holdTimer) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
      });

      $btn.on('hover:enter click', function (ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        var t = Date.now();
        if (t - lastLongAt < 500) return;
        if (t - lastClickAt < 320) return;
        lastClickAt = t;
        openAccountQuickMenu();
      });

      $actions.append($btn);

      injectHeaderTrafficLightButton($actions);
      updateHeaderAccountIcon();
      if (typeof injectHeaderHelpButton === 'function') injectHeaderHelpButton($actions);
      injectHeaderExitButton($actions);
      reorderHeaderActions($actions);
    } catch (e) {
      logWarn('injectHeaderAccountButton', e);
    }
  }

  function showAccountStartupModal(onDone) {
    try {
      var list = getAccountsList();
      if (list.length >= 2 && getBool('sync_ask_account', true) && typeof openProfilePickerOverlay === 'function') {
        openProfilePickerOverlay(onDone);
        return;
      }
      if (
        list.length < 2 ||
        !getBool('sync_ask_account', true) ||
        !window.Lampa || !Lampa.Select || typeof Lampa.Select.show !== 'function'
      ) {
        if (typeof onDone === 'function') onDone();
        return;
      }

      var active = getActiveAccount();
      var openedAt = Date.now();
      var closed = false;
      var countdown = null;
      var timerCancelled = false;
      var keyNs = '.ruAccSel' + openedAt;

      function stopAll() {
        if (countdown) { countdown.stop(); countdown = null; }
        try { if (typeof window.$ === 'function') $(document).off(keyNs); } catch (e) {}
      }

      function cancelTimer() {
        if (timerCancelled) return;
        timerCancelled = true;
        if (countdown) { countdown.stop(); countdown = null; }
        try {
          if (typeof window.$ === 'function') $('.selectbox__title').text('Кто смотрит?');
        } catch (e) {}
      }

      function pickAccount(acc) {
        if (closed) return;
        closed = true;
        stopAll();
        backToController('content');
        var isDiff = !!(acc && active && acc.id !== active.id);
        switchAccount(acc.id, { force: isDiff, skipReload: true, skipSync: getStartMode() === 'ask' });
        if (typeof onDone === 'function') onDone(isDiff);
      }

      var items = list.map(function (acc) {
        return {
          title: acc.name,
          subtitle: (acc.token || acc.key) ? (acc.login ? '@' + acc.login : 'Синхронизация') : 'Локальный',
          selected: acc.id === active.id,
          _acc: acc
        };
      });

      Lampa.Select.show({
        _ruOwn: true,
        title: (typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) ? 'Кто смотрит?' : ('Кто смотрит? (' + active.name + ' · 5с)'),
        items: items,
        onSelect: function (a) {
          if (a && a._acc) pickAccount(a._acc);
        },
        onBack: function () {
          pickAccount(active);
        }
      });

      if (typeof window.$ === 'function') {
        $(document).on('keydown' + keyNs + ' pointerdown' + keyNs, function () {
          if (Date.now() - openedAt > 250) cancelTimer();
        });
      }

      countdown = createCountdown(
        5,
        function (left) {
          if (!closed && !timerCancelled && typeof window.$ === 'function') {
            $('.selectbox__title').text('Кто смотрит? (' + active.name + ' · ' + left + 'с)');
          }
        },
        function () {
          closeSelectOnly();
          pickAccount(active);
        },
        function () {
          if (typeof window.$ !== 'function') return !closed;
          var alive = $('.selectbox').length > 0;
          if (!alive) stopAll();
          return alive;
        },
        null
      );
    } catch (e) {
      logWarn('showAccountStartupModal', e);
      if (typeof onDone === 'function') onDone();
    }
  }

  // --- Золотая подсветка последней просмотренной серии в торренте ---

  var lastPlayedTimelineHash = '';
  var highlightTorrentEpTimer = null;

  function getLastPlayedTimelineHash() {
    if (lastPlayedTimelineHash) return lastPlayedTimelineHash;
    try {
      var saved = Lampa.Storage.get(PLUGIN_ID + '_last_tl_hash', '');
      if (saved) lastPlayedTimelineHash = String(saved);
    } catch (e) {}
    return lastPlayedTimelineHash;
  }

  function setLastPlayedTimelineHash(hash) {
    if (!hash) return;
    var h = String(hash);
    lastPlayedTimelineHash = h;
    try { Lampa.Storage.set(PLUGIN_ID + '_last_tl_hash', h); } catch (e) {}
    try {
      var tsMap = getTimelineTsMap();
      tsMap[h] = Date.now();
      saveTimelineTsMap(tsMap);
    } catch (e) {}
    try {
      if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
    } catch (eInv) {}
  }

  var orphanTvHashSet = null;

  function getOrphanTvHashSet() {
    if (orphanTvHashSet) return orphanTvHashSet;
    orphanTvHashSet = {};
    try {
      if (window.Lampa && Lampa.Utils && typeof Lampa.Utils.hash === 'function') {
        orphanTvHashSet[String(Lampa.Utils.hash(''))] = true;
        orphanTvHashSet[String(Lampa.Utils.hash('undefined'))] = true;
        for (var s = 1; s <= 12; s++) {
          for (var e = 1; e <= 50; e++) {
            orphanTvHashSet[String(Lampa.Utils.hash([s, e, ''].join('')))] = true;
            orphanTvHashSet[String(Lampa.Utils.hash([s, ':', e, ''].join('')))] = true;
            orphanTvHashSet[String(Lampa.Utils.hash([s, e, 'undefined'].join('')))] = true;
            orphanTvHashSet[String(Lampa.Utils.hash([s, e, 'null'].join('')))] = true;
            if (s === 1) {
              orphanTvHashSet[String(Lampa.Utils.hash(String(e)))] = true;
            }
          }
        }
      }
    } catch (err) {}
    return orphanTvHashSet;
  }

  function cleanupOrphanedTvFileViewHashes() {
    try {
      var orphans = getOrphanTvHashSet();
      var fv = readLampaFileView();
      var removed = 0;
      if (fv && typeof fv === 'object') {
        Object.keys(fv).forEach(function (k) {
          if (orphans[k]) {
            delete fv[k];
            removed += 1;
            // Обнуляем также в RAM-кэше Lampa.Timeline, иначе Lampa продолжит рисовать чужую серию до перезапуска!
            try {
              if (window.Lampa && Lampa.Timeline && typeof Lampa.Timeline.update === 'function') {
                Lampa.Timeline.update({ hash: k, time: 0, duration: 0, percent: 0 });
              }
            } catch (eUp) {}
          }
        });
        if (removed > 0 && window.Lampa && Lampa.Storage) {
          Lampa.Storage.set('file_view', fv);
        }
      }
      // Перехватываем Lampa.Timeline.view, чтобы сиротские хэши без названия сериала никогда не возвращали чужой прогресс
      if (window.Lampa && Lampa.Timeline && typeof Lampa.Timeline.view === 'function' && !Lampa.Timeline.view._ruOrphanGuarded) {
        var origView = Lampa.Timeline.view;
        var guardedView = function (hash) {
          var hStr = String(hash || '');
          if (hStr && orphans[hStr]) {
            return { hash: hStr, time: 0, duration: 0, percent: 0 };
          }
          return origView.apply(this, arguments);
        };
        guardedView._ruOrphanGuarded = true;
        Lampa.Timeline.view = guardedView;
      }
      return removed;
    } catch (e) {
      return 0;
    }
  }

  function highlightLastWatchedTorrentEpisode() {
    try {
      if (typeof window.$ !== 'function') return;
      var $rows = $('.torrent-file, .torrent-serial');
      if (!$rows.length) return;

      var fv = readLampaFileView();
      var orphans = getOrphanTvHashSet();
      var tsMap = getTimelineTsMap();
      var recentHash = getLastPlayedTimelineHash();

      // Группируем по родительскому контейнеру списка, чтобы подсветить ровно 1 серию в текущем торренте
      var groups = [];
      $rows.each(function () {
        var parent = this.parentNode;
        var found = null;
        for (var i = 0; i < groups.length; i++) {
          if (groups[i].parent === parent) { found = groups[i]; break; }
        }
        if (!found) {
          found = { parent: parent, items: [] };
          groups.push(found);
        }
        found.items.push(this);
      });

      for (var g = 0; g < groups.length; g++) {
        var items = groups[g].items;
        // Фильмы из 1 файла не подсвечиваем — акцент нужен только в списках серий сериалов
        if (items.length <= 1) {
          for (var sIdx = 0; sIdx < items.length; sIdx++) {
            $(items[sIdx]).removeClass('ru-last-watched-ep').find('.ru-last-ep-badge').remove();
          }
          continue;
        }
        var bestEl = null;
        var bestIdx = -1;
        var bestTs = -1;
        var bestRecent = false;
        var bestPct = -1;

        for (var j = 0; j < items.length; j++) {
          var $row = $(items[j]);
          $row.removeClass('ru-last-watched-ep ru-completed-ep');
          $row.find('.ru-last-ep-badge').remove();

          var $tl = $row.find('[data-ru-tl-hash]').first();
          var h = $tl.length ? String($tl.attr('data-ru-tl-hash') || '') : '';
          if (!h || orphans[h]) continue;
          var entry = fv[h];
          if (!entry || typeof entry !== 'object') continue;
          var t = Number(entry.time) || 0;
          var p = Number(entry.percent) || 0;
          if (t <= 0 && p <= 0) continue;

          var ts = Number(tsMap[h]) || 1;
          var isRec = !!(recentHash && h === recentHash);
          var better = false;
          if (!bestEl) {
            better = true;
          } else if (ts > bestTs) {
            better = true;
          } else if (ts === bestTs) {
            if (isRec && !bestRecent) better = true;
            else if (isRec === bestRecent && p > bestPct) better = true;
          }
          if (better) {
            bestEl = $row;
            bestIdx = j;
            bestTs = ts;
            bestRecent = isRec;
            bestPct = p;
          }
        }

        if (bestEl) {
          var isDoneEp = bestPct >= 90;
          var targetEl = bestEl;
          var badgeTxt = 'Последняя';
          if (isDoneEp) {
            var isJunkFile = function (txt) {
              return /\b(sample|trailer|teaser|extras?|bonus|featurette|preview)\b|трейлер|бонус|сэмпл/i.test(String(txt || ''));
            };
            var parseEpNum = function (rowEl) {
              var tTxt = String($(rowEl).find('.torrent-file__title, .torrent-serial__title').first().text() || $(rowEl).text() || '');
              var mSe = tTxt.match(/S(\d{1,2})\s*[._\-xX ]*E(\d{1,3})/i) || tTxt.match(/(\d{1,2})x(\d{1,3})/i);
              if (mSe) return { s: parseInt(mSe[1], 10), e: parseInt(mSe[2], 10), junk: isJunkFile(tTxt) };
              var mE = tTxt.match(/(?:^|[\s._\-])(?:E|Ep\.?|Episode\s*|Серия\s*)(\d{1,3})(?:\b|[\s._\-])/i) || tTxt.match(/^\s*(\d{1,3})\s*[-–·.:)]/);
              if (mE) return { s: 0, e: parseInt(mE[1], 10), junk: isJunkFile(tTxt) };
              return { s: 0, e: 0, junk: isJunkFile(tTxt) };
            };
            var bestMeta = parseEpNum(bestEl[0]);
            var nextCandidate = null;
            if (bestMeta.e > 0) {
              for (var k = 0; k < items.length; k++) {
                if (k === bestIdx) continue;
                var km = parseEpNum(items[k]);
                if (km.junk) continue;
                if (km.s === bestMeta.s && km.e === bestMeta.e + 1) { nextCandidate = $(items[k]); break; }
              }
              if (!nextCandidate && bestMeta.s > 0) {
                for (var k2 = 0; k2 < items.length; k2++) {
                  if (k2 === bestIdx) continue;
                  var km2 = parseEpNum(items[k2]);
                  if (km2.junk) continue;
                  if (km2.s === bestMeta.s + 1 && km2.e === 1) { nextCandidate = $(items[k2]); break; }
                }
              }
            } else if (bestIdx >= 0) {
              for (var k3 = bestIdx + 1; k3 < items.length; k3++) {
                if (!parseEpNum(items[k3]).junk) { nextCandidate = $(items[k3]); break; }
              }
            }
            if (nextCandidate) {
              bestEl.addClass('ru-completed-ep');
              targetEl = nextCandidate;
              badgeTxt = 'Далее';
            }
          }
          targetEl.addClass('ru-last-watched-ep');
          var $title = targetEl.find('.torrent-file__title, .torrent-serial__title').first();
          if ($title.length) {
            $title.append('<span class="ru-last-ep-badge">' + badgeTxt + '</span>');
          }
        }
      }
    } catch (e) {
      logWarn('highlightLastWatchedTorrentEpisode', e);
    }
  }

  var singleFileAutoPlayGen = 0;
  var singleFileAutoPlayedGen = -1;
  var singleFileAutoPlayTimer = null;
  var pendingAutoPlayEpisodeTarget = null;
  var pendingAutoPlayEpisodeGen = -1;
  var pendingAutoPlayEpisodeArmed = false;
  var pendingAutoPlayMovieArmed = false;
  var pendingAutoPlayMovieGen = -1;
  var torrentLaunchDepth = 0;
  var lastFocusedTorrentEl = null;

  function isAutoPlaySingleFileEnabled() {
    return getBool('auto_play_single_file', true);
  }

  function isAutoPlayWatchingEpisodeEnabled() {
    return getBool('auto_play_watching_episode', true);
  }

  var autoPlayPollAttempts = 0;
  var autoPlayPollStartedAt = 0;
  var autoPlayExtendedOnce = false;
  var deadTorrentAutoCloseTimer = null;

  function queryTorrentFileRows() {
    if (typeof window.$ !== 'function') return { length: 0 };
    return window.$('.torrent-file:not(.hide), .torrent-serial:not(.hide), .files__item:not(.hide)');
  }

  function isTorrentWaitingOverlayOpen() {
    try {
      if (typeof window.$ !== 'function') return false;
      if (window.$('.modal, .torrent-preload, .broadcast__scan, .files').length > 0) return true;
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') {
        var en = Lampa.Controller.enabled();
        var nm = String((en && en.name) || '');
        if (nm === 'modal' || nm === 'torrent' || nm === 'files') return true;
      }
    } catch (e) {}
    return false;
  }

  function inspectTorrentPreloadStatus() {
    try {
      if (typeof window.$ !== 'function') return { hasProgress: false, hasError: false };
      var txt = String(window.$('.torrent-preload, .modal .modal__body').text() || '');
      var hasProgress = (
        /[1-9]\d*\s*(?:пир|сид|peer|seed)/i.test(txt) ||
        /(?:пиры|peers|сиды|seeds)\s*[:\-]?\s*[1-9]/i.test(txt) ||
        /[1-9]\d*(?:[.,]\d+)?\s*(?:кб|мб|гб|kb|mb|gb|kib|mib)/i.test(txt) ||
        /[1-9]\d*\s*%/.test(txt)
      );
      var hasError = /(?:ошибка|error|не удалось|нет ответа|timeout|таймаут|failed)/i.test(txt);
      return { hasProgress: hasProgress, hasError: hasError };
    } catch (e) {
      return { hasProgress: false, hasError: false };
    }
  }

  function armDeadTorrentAutoCloseWatcher(expectedGen) {
    if (deadTorrentAutoCloseTimer) clearInterval(deadTorrentAutoCloseTimer);
    var watchStart = Date.now();
    deadTorrentAutoCloseTimer = setInterval(function () {
      try {
        if (Date.now() - watchStart > 18000 || singleFileAutoPlayGen !== expectedGen) {
          clearInterval(deadTorrentAutoCloseTimer);
          deadTorrentAutoCloseTimer = null;
          return;
        }
        var playerOpen = !!(window.Lampa && Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened());
        var rowsNow = queryTorrentFileRows();
        if (playerOpen || rowsNow.length > 0) {
          clearInterval(deadTorrentAutoCloseTimer);
          deadTorrentAutoCloseTimer = null;
          if (window.Lampa && Lampa.Select && typeof Lampa.Select.close === 'function') {
            var $selTitle = (typeof window.$ === 'function') ? window.$('.selectbox__title').first() : null;
            if (!$selTitle || !$selTitle.length || String($selTitle.text() || '').indexOf('Торрент не отвечает') !== -1) {
              Lampa.Select.close();
            }
          }
        }
      } catch (eW) {
        clearInterval(deadTorrentAutoCloseTimer);
        deadTorrentAutoCloseTimer = null;
      }
    }, 350);
  }

  function scheduleSingleFileAutoPlayCheck(isRetry) {
    var wantEp = !!(pendingAutoPlayEpisodeTarget && pendingAutoPlayEpisodeGen === singleFileAutoPlayGen && isAutoPlayWatchingEpisodeEnabled());
    var wantMovie = !!(pendingAutoPlayMovieGen === singleFileAutoPlayGen);
    var wantSingle = isAutoPlaySingleFileEnabled();
    if (!wantEp && !wantMovie && !wantSingle) return;
    if (singleFileAutoPlayGen <= 0 || singleFileAutoPlayedGen === singleFileAutoPlayGen) return;
    if (singleFileAutoPlayTimer) clearTimeout(singleFileAutoPlayTimer);
    if (!isRetry) {
      autoPlayPollAttempts = 0;
      autoPlayPollStartedAt = Date.now();
      autoPlayExtendedOnce = false;
    }
    var expectedGen = singleFileAutoPlayGen;
    var elapsedPre = autoPlayPollStartedAt ? (Date.now() - autoPlayPollStartedAt) : 0;
    // Первые 2 сек опрашиваем быстро (80 мс) для мгновенного автозапуска, далее — каждые 250 мс
    var delayMs = !isRetry ? 30 : (elapsedPre < 2000 ? 80 : 250);
    singleFileAutoPlayTimer = setTimeout(function () {
      singleFileAutoPlayTimer = null;
      try {
        if (singleFileAutoPlayedGen === expectedGen || singleFileAutoPlayGen !== expectedGen) return;
        if (window.Lampa && Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened()) {
          singleFileAutoPlayedGen = expectedGen;
          return;
        }
        if (typeof window.$ !== 'function') return;

        var $allRows = queryTorrentFileRows();
        if (!$allRows.length) {
          autoPlayPollAttempts += 1;
          var elapsedMs = autoPlayPollStartedAt ? (Date.now() - autoPlayPollStartedAt) : (autoPlayPollAttempts * 250);
          // Если пользователь уже закрыл окно торрента и ушёл назад — тихо отменяем watchdog
          if (elapsedMs > 1800 && !isTorrentWaitingOverlayOpen()) {
            singleFileAutoPlayedGen = expectedGen;
            return;
          }
          var isTvSession = !!(activeTorrentSessionCard && typeof isCardTv === 'function' && isCardTv(activeTorrentSessionCard));
          var baseTimeoutMs = isTvSession ? 20000 : 15000;
          var maxTimeoutMs = autoPlayExtendedOnce ? (baseTimeoutMs + 12000) : baseTimeoutMs;
          if (elapsedMs < maxTimeoutMs) {
            scheduleSingleFileAutoPlayCheck(true);
            return;
          }
          var preloadSt = inspectTorrentPreloadStatus();
          // Если TorrServer/Lampa ещё показывает живую загрузку/пиры — даём +12 сек вместо ложной ошибки
          if (preloadSt.hasProgress && !preloadSt.hasError && !autoPlayExtendedOnce) {
            autoPlayExtendedOnce = true;
            scheduleSingleFileAutoPlayCheck(true);
            return;
          }
          // Повторная контрольная проверка DOM перед срабатыванием watchdog
          if (queryTorrentFileRows().length > 0) {
            scheduleSingleFileAutoPlayCheck(true);
            return;
          }
          singleFileAutoPlayedGen = expectedGen;
          if (!isTorrentWaitingOverlayOpen()) return;
          if (activeTorrentSessionCard && typeof offerDeadTorrentReplacement === 'function') {
            // При ручном открытии сериала без автозапуска и без явной ошибки — не перекрываем экран, а показываем мягкий тост
            if (isTvSession && !wantEp && !wantMovie && !preloadSt.hasError) {
              if (typeof noty === 'function') noty('Торшер: торрент долго отвечает — можно вернуться назад и выбрать другую раздачу');
            } else {
              offerDeadTorrentReplacement(activeTorrentSessionCard, pendingAutoPlayEpisodeTarget);
              armDeadTorrentAutoCloseWatcher(expectedGen);
            }
          }
          return;
        }

        // Зафиксируем максимальный номер серии открытого торрента сериала (для отслеживания онгоингов)
        try {
          if (activeTorrentSessionCard && isCardTv(activeTorrentSessionCard) && $allRows.length > 0) {
            var detSeason = 0;
            var detMaxEp = 0;
            $allRows.each(function () {
              var txt = String($(this).text() || '');
              var mSE = txt.match(/S(\d{1,2})\s*E(\d{1,3})/i) || txt.match(/(\d{1,2})x(\d{1,3})/i);
              if (mSE) {
                var sN = parseInt(mSE[1], 10);
                var eN = parseInt(mSE[2], 10);
                if (sN > 0 && detSeason === 0) detSeason = sN;
                if (eN > detMaxEp) detMaxEp = eN;
              } else {
                var mEp = txt.match(/(?:^|\D)(?:ep|e|серия|episode)[\s._-]*(\d{1,3})(?:\D|$)/i);
                if (mEp) {
                  var eN2 = parseInt(mEp[1], 10);
                  if (eN2 > detMaxEp && eN2 < 400) detMaxEp = eN2;
                }
              }
            });
            if (detMaxEp <= 0 && $('.torrent-serial:not(.hide)').length > 0) {
              detMaxEp = $('.torrent-serial:not(.hide)').length;
            }
            if (detMaxEp > 0) {
              updateWatchingTorrentEpBounds(activeTorrentSessionCard, detSeason, detMaxEp);
            }
          }
        } catch (errEp) {}

        // 1. Приоритет: автозапуск целевой серии сериала из «Смотрю сейчас»
        if (pendingAutoPlayEpisodeTarget && pendingAutoPlayEpisodeGen === expectedGen && isAutoPlayWatchingEpisodeEnabled()) {
          var target = pendingAutoPlayEpisodeTarget;
          var $matched = null;
          // 1a. Точное совпадение по timeline-хэшу
          if (target.hash) {
            $allRows.each(function () {
              if ($matched) return;
              var $tl = $(this).find('[data-ru-tl-hash]').first();
              if ($tl.length && String($tl.attr('data-ru-tl-hash') || '') === String(target.hash)) {
                $matched = $(this);
              }
            });
          }
          // 1b. Фолбэк по номеру серии SxxExx (важно при переходе на новый торрент онгоинга)
          if ((!$matched || !$matched.length) && target.episode > 0) {
            var epNum = target.episode;
            var sNum = target.season || 0;
            var epRe1 = sNum > 0 ? new RegExp('S0?' + sNum + '\\s*E0?' + epNum + '(?:\\D|$)', 'i') : null;
            var epRe2 = new RegExp('(?:^|\\D)(?:E|EP|серия|episode)[\\s._-]*0?' + epNum + '(?:\\D|$)', 'i');
            $allRows.each(function () {
              if ($matched) return;
              var txt = String($(this).text() || '');
              if ((epRe1 && epRe1.test(txt)) || epRe2.test(txt)) {
                $matched = $(this);
              }
            });
          }
          // 1c. DOM-фолбэк по золотой подсветке последней серии
          if (!$matched || !$matched.length) {
            var $gold = $allRows.filter('.ru-last-watched-ep').first();
            if ($gold.length) {
              if (target.isNext) {
                var idxGold = $allRows.index($gold);
                if (idxGold >= 0 && idxGold + 1 < $allRows.length) {
                  $matched = $allRows.eq(idxGold + 1);
                }
              } else {
                $matched = $gold;
              }
            }
          }
          pendingAutoPlayEpisodeTarget = null;
          pendingAutoPlayEpisodeGen = -1;
          pendingAutoPlayEpisodeArmed = false;
          if ($matched && $matched.length) {
            singleFileAutoPlayedGen = expectedGen;
            if (Lampa.Noty && target.label) Lampa.Noty.show('▶ ' + target.label);
            $matched.trigger('hover:enter');
            return;
          }
          // v0.99.66: Если целевой серии нет в старом паке онгоинга — тихо ищем обновлённый пак и предлагаем переключиться в 1 клик
          if (activeTorrentSessionCard && target && target.episode > 0 && typeof offerOngoingUpdatedPackModal === 'function') {
            singleFileAutoPlayedGen = expectedGen;
            offerOngoingUpdatedPackModal(activeTorrentSessionCard, target);
          }
          return;
        }

        // 2. Мгновенный автозапуск отдельного фильма (Lampa рендерит одиночный фильм в окне «Файлы» как .torrent-serial ИЛИ .torrent-file!)
        var isForcedMovie = (pendingAutoPlayMovieGen === expectedGen);
        var isMovieSession = !!(activeTorrentSessionCard && !isCardTv(activeTorrentSessionCard));
        if (isForcedMovie || isAutoPlaySingleFileEnabled()) {
          if ($allRows.length === 1) {
            singleFileAutoPlayedGen = expectedGen;
            pendingAutoPlayMovieGen = -1;
            $allRows.first().trigger('hover:enter');
            return;
          }
          // Если в торренте фильма несколько файлов (основной + сэмпл/бонус) — выбираем файл с таймингом или первый не-сэмпл
          if ((isForcedMovie || isMovieSession) && $allRows.length > 1) {
            var $pick = null;
            $allRows.each(function () {
              if ($pick) return;
              var $f = $(this);
              var $tl = $f.find('.time-line > div');
              if ($tl.length) {
                var w = String($tl.attr('style') || '');
                var mW = w.match(/width\s*:\s*([0-9.]+)%/i);
                if (mW && parseFloat(mW[1]) > 0.5) $pick = $f;
              }
            });
            if (!$pick) {
              $allRows.each(function () {
                if ($pick) return;
                var txt = String($(this).text() || '').toLowerCase();
                if (txt.indexOf('sample') === -1 && txt.indexOf('trailer') === -1 && txt.indexOf('трейлер') === -1) {
                  $pick = $(this);
                }
              });
            }
            if (!$pick) $pick = $allRows.first();
            singleFileAutoPlayedGen = expectedGen;
            pendingAutoPlayMovieGen = -1;
            $pick.trigger('hover:enter');
            return;
          }
        }
      } catch (e) {
        logWarn('singleFileAutoPlay', e);
      }
    }, delayMs);
  }

  function scheduleHighlightLastTorrentEpisode() {
    if (highlightTorrentEpTimer) clearTimeout(highlightTorrentEpTimer);
    highlightTorrentEpTimer = setTimeout(function () {
      highlightTorrentEpTimer = null;
      highlightLastWatchedTorrentEpisode();
    }, 90);
    scheduleSingleFileAutoPlayCheck();
  }

  // --- Прогресс просмотра, время и название серии на карточках «Смотрю сейчас» ---

  var epSeasonMetaCache = {};
  var epSeasonPending = {};

  function pad2Num(n) {
    return (n < 10 ? '0' : '') + String(n);
  }

  function formatSecondsClock(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    if (h > 0) return h + ':' + pad2Num(m) + ':' + pad2Num(r);
    return pad2Num(m) + ':' + pad2Num(r);
  }

  function loadSeasonMetaCacheFromStorage() {
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_ep_titles_cache', null);
      if (typeof raw === 'string') raw = JSON.parse(raw);
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) epSeasonMetaCache = raw;
    } catch (e) {}
  }

  function saveSeasonMetaCacheToStorage() {
    try {
      var keys = Object.keys(epSeasonMetaCache);
      var MAX_EP_SEASON_CACHE = 40;
      if (keys.length > MAX_EP_SEASON_CACHE) {
        keys.sort(function (a, b) { return (epSeasonMetaCache[b]._ts || 0) - (epSeasonMetaCache[a]._ts || 0); });
        var trimmed = {};
        for (var i = 0; i < MAX_EP_SEASON_CACHE; i++) trimmed[keys[i]] = epSeasonMetaCache[keys[i]];
        epSeasonMetaCache = trimmed;
      }
      Lampa.Storage.set(PLUGIN_ID + '_ep_titles_cache', epSeasonMetaCache);
    } catch (e) {}
  }

  function requestSeasonEpisodeNames(tvId, seasonNum) {
    if (!tvId || !seasonNum || isLiteMode()) return;
    var cacheKey = tvId + '_' + seasonNum;
    if (epSeasonMetaCache[cacheKey] || epSeasonPending[cacheKey]) return;
    epSeasonPending[cacheKey] = true;
    fetchTmdbEndpoint('tv/' + tvId + '/season/' + seasonNum, {}, function (data) {
      delete epSeasonPending[cacheKey];
      try {
        var eps = data && Array.isArray(data.episodes) ? data.episodes : [];
        var map = { _ts: Date.now(), count: eps.length, names: {} };
        for (var i = 0; i < eps.length; i++) {
          var ep = eps[i];
          if (ep && ep.episode_number && ep.name) {
            map.names[String(ep.episode_number)] = String(ep.name).trim();
          }
        }
        epSeasonMetaCache[cacheKey] = map;
        saveSeasonMetaCacheToStorage();
        if (typeof scheduleCardBadges === 'function') {
          scheduleCardBadges(false);
        }
      } catch (e) {}
    }, function () {
      delete epSeasonPending[cacheKey];
    });
  }

  function resolveWatchingCardProgress(card) {
    try {
      if (!card || !card.id || !window.Lampa || !Lampa.Utils || typeof Lampa.Utils.hash !== 'function') return null;
      var fv = readLampaFileView();
      if (!fv || typeof fv !== 'object') return null;
      var isTv = isCardTv(card);
      var cacheKey = String(card.id) + '_' + (isTv ? 'tv' : 'm') + '_' + fileViewRev;
      if (Object.prototype.hasOwnProperty.call(cardProgressCache, cacheKey)) {
        return cardProgressCache[cacheKey];
      }

      if (!isTv) {
        var mTitle = card.original_title || card.title || '';
        var h1 = mTitle ? String(Lampa.Utils.hash(mTitle)) : '';
        var h2 = (card.title && card.title !== mTitle) ? String(Lampa.Utils.hash(card.title)) : '';
        var entry = (h1 && fv[h1]) || (h2 && fv[h2]) || null;
        var time = (entry && typeof entry === 'object') ? (Number(entry.time) || 0) : 0;
        var dur = (entry && typeof entry === 'object') ? (Number(entry.duration) || 0) : 0;
        var pct = (entry && typeof entry === 'object') ? Math.max(0, Math.min(100, Number(entry.percent) || (dur > 0 ? (time / dur) * 100 : 0))) : 0;
        // Учитываем межраздаточный мост card_progress (если другое устройство смотрело другую раздачу 4K/1080p/480p и ушло дальше)
        if (typeof getCardProgressMap === 'function' && typeof makeCardProgressKey === 'function') {
          var cpKey = makeCardProgressKey(card, 0, 0);
          var cpMap = getCardProgressMap();
          var cpRec = cpKey && cpMap ? cpMap[cpKey] : null;
          if (cpRec && typeof cpRec === 'object' && Number(cpRec.time || 0) > time) {
            time = Number(cpRec.time) || 0;
            dur = Number(cpRec.duration) || dur;
            pct = Math.max(0, Math.min(100, Number(cpRec.percent) || (dur > 0 ? (time / dur) * 100 : pct)));
          }
        }
        if (time <= 0 && pct <= 0) { cardProgressCache[cacheKey] = null; return null; }
        var label = formatSecondsClock(time) + (dur > 0 ? (' / ' + formatSecondsClock(dur)) : '');
        var mRes = { isTv: false, isNext: false, percent: pct, label: label };
        cardProgressCache[cacheKey] = mRes;
        return mRes;
      }

      var nameCandidates = [];
      [card.original_name, card.original_title, card.name, card.title].forEach(function (nm) {
        var sNm = String(nm || '').trim();
        if (sNm && nameCandidates.indexOf(sNm) === -1) nameCandidates.push(sNm);
      });
      if (!nameCandidates.length) { cardProgressCache[cacheKey] = null; return null; }
      var origName = nameCandidates[0];
      var maxSeasons = Math.max(1, Math.min(30, Number(card.number_of_seasons || card.watched_seasons || 1) || 1));
      var tsMap = getTimelineTsMap();
      var best = null;
      var bestMatchedName = origName;

      // Выбираем серию, которую пользователь открывал/смотрел ПОСЛЕДНЕЙ ПО ВРЕМЕНИ (наибольший timestamp в tsMap).
      // Пример: открыл 9-ю -> 8-ю -> 7-ю и вышел на паузе => продолжится именно 7-я серия.
      // Если временных меток ещё нет (старая история), в качестве фолбэка берётся максимальный сезон и номер серии.
      for (var s = 1; s <= maxSeasons; s++) {
        var sMeta = epSeasonMetaCache[card.id + '_' + s];
        var knownEpCount = (sMeta && sMeta.count && sMeta.count > 0) ? Math.min(200, sMeta.count) : 0;
        var hardEpCap = knownEpCount > 0 ? Math.max(knownEpCount, 40) : 150;
        var emptyStreakAfterHit = 0;
        var seasonHadHit = false;
        for (var e = 1; e <= hardEpCap; e++) {
          var foundEp = false;
          for (var ni = 0; ni < nameCandidates.length; ni++) {
            var candName = nameCandidates[ni];
            var eh = String(Lampa.Utils.hash([s, e, candName].join('')));
            var ev = fv[eh];
            var eTs = Number(tsMap && tsMap[eh]) || 0;
            var et = (ev && typeof ev === 'object') ? (Number(ev.time) || 0) : 0;
            var ed = (ev && typeof ev === 'object') ? (Number(ev.duration) || 0) : 0;
            var epct = (ev && typeof ev === 'object')
              ? Math.max(0, Math.min(100, Number(ev.percent) || (ed > 0 ? (et / ed) * 100 : 0)))
              : 0;
            if (et <= 0 && epct <= 0 && eTs <= 0) continue;
            var isBetter = false;
            if (!best) {
              isBetter = true;
            } else if (eTs > 0 && best.ts > 0) {
              if (eTs > best.ts) isBetter = true;
              else if (eTs === best.ts && (s > best.s || (s === best.s && e > best.e))) isBetter = true;
            } else if (eTs > 0 && best.ts === 0) {
              isBetter = true;
            } else if (eTs === 0 && best.ts === 0) {
              if (s > best.s || (s === best.s && e > best.e)) isBetter = true;
            }
            if (isBetter) {
              best = { s: s, e: e, time: et, dur: ed, pct: epct, ts: eTs };
              bestMatchedName = candName;
            }
            foundEp = true;
            seasonHadHit = true;
            emptyStreakAfterHit = 0;
            break;
          }
          if (!foundEp) {
            if (!seasonHadHit && e >= 40) break;
            if (seasonHadHit) {
              emptyStreakAfterHit += 1;
              if (e >= 40 && emptyStreakAfterHit >= 12) break;
            }
          }
        }
      }
      origName = bestMatchedName;

      if (!best) { cardProgressCache[cacheKey] = null; return null; }

      var isFinished = best.pct >= 90;
      var targetS = best.s;
      var targetE = isFinished ? (best.e + 1) : best.e;

      // Проверяем кэш названий серий сезона из TMDB
      var curSeasonMeta = epSeasonMetaCache[card.id + '_' + best.s];
      if (!curSeasonMeta) { try { requestSeasonEpisodeNames(card.id, best.s); } catch (errMeta1) {} }

      if (isFinished && curSeasonMeta && curSeasonMeta.count > 0 && targetE > curSeasonMeta.count) {
        if (best.s < maxSeasons) {
          targetS = best.s + 1;
          targetE = 1;
        }
      }

      var targetSeasonMeta = epSeasonMetaCache[card.id + '_' + targetS];
      if (!targetSeasonMeta) { try { requestSeasonEpisodeNames(card.id, targetS); } catch (errMeta2) {} }
      var epName = (targetSeasonMeta && targetSeasonMeta.names && targetSeasonMeta.names[String(targetE)]) || '';

      var code = 'S' + pad2Num(targetS) + 'E' + pad2Num(targetE);
      var targetHash = String(Lampa.Utils.hash([targetS, targetE, origName].join('')));
      var tvRes = isFinished ? {
        isTv: true,
        isNext: true,
        percent: 0,
        season: targetS,
        episode: targetE,
        lastSeason: best.s,
        lastEp: best.e,
        targetHash: targetHash,
        code: code,
        label: 'Далее: ' + code + (epName ? (' · ' + epName) : '')
      } : {
        isTv: true,
        isNext: false,
        percent: best.pct,
        season: targetS,
        episode: targetE,
        lastSeason: best.s,
        lastEp: best.e,
        targetHash: targetHash,
        code: code,
        label: code + ' · ' + formatSecondsClock(best.time) + (epName ? (' · ' + epName) : '')
      };
      if (targetSeasonMeta) cardProgressCache[cacheKey] = tvRes;
      return tvRes;
    } catch (e) {
      return null;
    }
  }

  function resolveTargetEpisodeForAutoPlay(card) {
    try {
      var prog = resolveWatchingCardProgress(card);
      if (!prog || !prog.isTv || (!prog.targetHash && !prog.episode)) return null;
      return {
        hash: prog.targetHash,
        season: prog.season || 1,
        episode: prog.episode || 0,
        isNext: !!prog.isNext,
        label: prog.isNext ? ('Запускаю следующую: ' + prog.code) : ('Продолжаю ' + prog.label)
      };
    } catch (e) {
      return null;
    }
  }

  function hookTimelineGoldenHighlight() {
    try {
      if (window.Lampa && Lampa.Timeline && typeof Lampa.Timeline.render === 'function' && !Lampa.Timeline.render._ruGoldPatched) {
        var origRender = Lampa.Timeline.render;
        var wrappedRender = function (view) {
          var res = origRender.apply(this, arguments);
          try {
            if (view && view.hash && res && typeof res.attr === 'function') {
              res.attr('data-ru-tl-hash', String(view.hash));
              scheduleHighlightLastTorrentEpisode();
            }
          } catch (err) {}
          return res;
        };
        wrappedRender._ruGoldPatched = true;
        Lampa.Timeline.render = wrappedRender;
      }

      if (window.Lampa && Lampa.Timeline && Lampa.Timeline.listener && !Lampa.Timeline.listener._ruGoldFollowed) {
        Lampa.Timeline.listener._ruGoldFollowed = true;
        Lampa.Timeline.listener.follow('update', function (e) {
          try {
            var d = e && e.data;
            if (d && d.hash && ((Number(d.time) || 0) > 0 || (Number(d.percent) || 0) > 0)) {
              setLastPlayedTimelineHash(d.hash);
              scheduleHighlightLastTorrentEpisode();
              if (typeof evaluateAutoMarkWatched === 'function') {
                if (!activePlaybackMeta || !activePlaybackMeta.timelineHash || activePlaybackMeta.timelineHash === d.hash) {
                  evaluateAutoMarkWatched(d);
                }
              }
            }
          } catch (err) {}
        });
      }

      // Дополнительно перехватываем Lampa.Timeline.update напрямую (на случай, если форк/плеер не шлёт listener.update)
      if (window.Lampa && Lampa.Timeline && typeof Lampa.Timeline.update === 'function' && !Lampa.Timeline.update._ruTsWrapped) {
        var origTlUpdate = Lampa.Timeline.update;
        var wrappedTlUpdate = function (data) {
          try {
            if (data && data.hash && ((Number(data.time) || 0) > 0 || (Number(data.percent) || 0) > 0)) {
              setLastPlayedTimelineHash(data.hash);
              if (typeof recordCardProgressBridge === 'function') {
                var tlCard = (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.card)
                  || (typeof activeTorrentSessionCard !== 'undefined' ? activeTorrentSessionCard : null)
                  || (typeof lastOpenedCard !== 'undefined' ? lastOpenedCard : null);
                if (tlCard && tlCard.id && (!activePlaybackMeta || !activePlaybackMeta.timelineHash || activePlaybackMeta.timelineHash === data.hash)) {
                  var tlS = (activePlaybackMeta && activePlaybackMeta.isTv) ? (Number(activePlaybackMeta.season) || 0) : 0;
                  var tlE = (activePlaybackMeta && activePlaybackMeta.isTv) ? (Number(activePlaybackMeta.episode) || 0) : 0;
                  recordCardProgressBridge(tlCard, data.time, data.duration, tlS, tlE);
                }
              }
              if (typeof evaluateAutoMarkWatched === 'function') {
                if (!activePlaybackMeta || !activePlaybackMeta.timelineHash || activePlaybackMeta.timelineHash === data.hash) {
                  evaluateAutoMarkWatched(data);
                }
              }
            }
          } catch (eU) {}
          return origTlUpdate.apply(this, arguments);
        };
        wrappedTlUpdate._ruTsWrapped = true;
        Lampa.Timeline.update = wrappedTlUpdate;
      }

      // Форматирование заголовка видео для внешних плееров (JASP / Just Player / IntroDB / SkipDB / Trakt):
      // вместо обрывка «Такая игра» передаём «The Boys S01E01 - Такая игра» или «Fight Club (1999)», не трогая timeline/url
      function resolveCardForPlayerObj(obj) {
        try {
          if (obj && obj.card && obj.card.id) return obj.card;
          if (obj && obj.movie && obj.movie.id) return obj.movie;
          if (typeof activeTorrentSessionCard !== 'undefined' && activeTorrentSessionCard && activeTorrentSessionCard.id) {
            return activeTorrentSessionCard;
          }
          if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
            var act = Lampa.Activity.active();
            if (act) {
              if (act.card && act.card.id) return act.card;
              if (act.movie && act.movie.id) return act.movie;
              if (act.data && act.data.card && act.data.card.id) return act.data.card;
              if (act.data && act.data.movie && act.data.movie.id) return act.data.movie;
            }
          }
        } catch (eC) {}
        return null;
      }

      function normalizePlayerTitleForExternal(obj) {
        try {
          if (!obj || typeof obj !== 'object' || obj._ruTitleNormalized) return obj;
          var card = resolveCardForPlayerObj(obj);
          if (!card) return obj;

          var rawTitle = String(obj.title || '').trim();
          var decodedUrl = '';
          try { decodedUrl = decodeURIComponent(String(obj.url || '')); } catch (eU) { decodedUrl = String(obj.url || ''); }

          var season = Number(obj.season || obj.season_number || (obj.episode_data && obj.episode_data.season_number) || 0) || 0;
          var episode = Number(obj.episode || obj.episode_number || (obj.episode_data && obj.episode_data.episode_number) || 0) || 0;
          if (!(season > 0 && episode > 0)) {
            var probe = rawTitle + ' ' + decodedUrl;
            var mSe = probe.match(/(?:^|[^a-z0-9])s(\d{1,2})[\s._-]*e(\d{1,3})(?:$|[^a-z0-9])/i) ||
                      probe.match(/(?:^|[^0-9])(\d{1,2})x(\d{1,3})(?:$|[^0-9])/i) ||
                      probe.match(/сезон\s*(\d{1,2})[^\d]{1,15}(?:сери[яи]|эпизод)\s*(\d{1,3})/i);
            if (mSe) {
              season = Number(mSe[1]) || 0;
              episode = Number(mSe[2]) || 0;
            }
          }

          var isTv = (season > 0 && episode > 0) || (typeof isCardTv === 'function' ? isCardTv(card) : !!(card.name || card.original_name || card.first_air_date));
          var origTitle = String(card.original_name || card.original_title || '').trim();
          var localTitle = String(card.name || card.title || '').trim();
          var baseName = origTitle || localTitle;
          if (!baseName) return obj;

          if (card.imdb_id && !obj.imdb_id) {
            obj.imdb_id = String(card.imdb_id).trim();
          }

          if (isTv && season > 0 && episode > 0) {
            var seTag = 'S' + (season < 10 ? '0' + season : String(season)) + 'E' + (episode < 10 ? '0' + episode : String(episode));
            var cleanSub = '';
            if (rawTitle) {
              var isTechOrDup = /(\bS\d{1,2}[\s._-]*E\d{1,3}\b|\b\d{1,2}x\d{1,3}\b|\.(mkv|mp4|avi|mov|ts)\b|\b(2160p|1080p|720p|480p|web-?dl|bluray|bdrip|remux|hdr|hevc|x264|x265)\b)/i.test(rawTitle);
              if (!isTechOrDup && rawTitle.toLowerCase() !== baseName.toLowerCase() && rawTitle.toLowerCase() !== localTitle.toLowerCase() && rawTitle.length <= 80) {
                cleanSub = rawTitle;
              }
            }
            obj.title = cleanSub ? (baseName + ' ' + seTag + ' - ' + cleanSub) : (baseName + ' ' + seTag);
            obj._ruTitleNormalized = true;
          } else if (!isTv) {
            var yr = String(card.release_date || card.first_air_date || '').slice(0, 4);
            obj.title = (/^\d{4}$/.test(yr) && baseName.indexOf(yr) === -1) ? (baseName + ' (' + yr + ')') : baseName;
            obj._ruTitleNormalized = true;
          }
        } catch (eN) {}
        return obj;
      }

      // Перехватываем Lampa.Player.play — фиксируем timestamp и нормализуем title для внешних плееров (JASP/IntroDB)
      if (window.Lampa && Lampa.Player && typeof Lampa.Player.play === 'function' && !Lampa.Player.play._ruTsWrapped) {
        var origPlayerPlay = Lampa.Player.play;
        var wrappedPlayerPlay = function (obj) {
          try {
            normalizePlayerTitleForExternal(obj);
            var tlH = obj && obj.timeline && obj.timeline.hash ? String(obj.timeline.hash) : '';
            if (tlH) setLastPlayedTimelineHash(tlH);
            // Подставляем более свежее/дальнее время с другого устройства (card_progress) прямо в реальный obj.timeline.hash перед стартом плеера
            if (obj && typeof getCardProgressMap === 'function' && typeof makeCardProgressKey === 'function') {
              var pCardObj = resolveCardForPlayerObj(obj);
              if (pCardObj && pCardObj.id) {
                var pIsTv = (typeof isCardTv === 'function') ? isCardTv(pCardObj) : !!(pCardObj.first_air_date || pCardObj.number_of_seasons);
                var pS = pIsTv ? (Number(obj.season || obj.season_number || (obj.episode_data && obj.episode_data.season_number) || 0) || 0) : 0;
                var pE = pIsTv ? (Number(obj.episode || obj.episode_number || (obj.episode_data && obj.episode_data.episode_number) || 0) || 0) : 0;
                var cpK = makeCardProgressKey(pCardObj, pS, pE);
                var cpM = getCardProgressMap();
                var cpV = cpK && cpM ? cpM[cpK] : null;
                if (cpV && Number(cpV.time || 0) >= 10) {
                  var curObjTime = (obj.timeline && Number(obj.timeline.time)) || 0;
                  var fvCur = (window.Lampa && Lampa.Storage) ? (Lampa.Storage.get('file_view', {}) || {}) : {};
                  var curFvTime = (tlH && fvCur[tlH] && Number(fvCur[tlH].time)) || 0;
                  var bestLocal = Math.max(curObjTime, curFvTime);
                  if (Number(cpV.time) > bestLocal + 5) {
                    if (obj.timeline && typeof obj.timeline === 'object') {
                      obj.timeline.time = Number(cpV.time);
                      if (cpV.duration) obj.timeline.duration = Number(cpV.duration);
                      if (cpV.percent) obj.timeline.percent = Number(cpV.percent);
                    }
                    if (tlH && window.Lampa && Lampa.Storage) {
                      fvCur[tlH] = {
                        hash: tlH,
                        time: Number(cpV.time),
                        duration: Number(cpV.duration || (fvCur[tlH] && fvCur[tlH].duration) || 0),
                        percent: Number(cpV.percent || 0)
                      };
                      Lampa.Storage.set('file_view', fvCur);
                      if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
                    }
                  }
                }
              }
            }
          } catch (eP) {}
          return origPlayerPlay.apply(this, arguments);
        };
        wrappedPlayerPlay._ruTsWrapped = true;
        Lampa.Player.play = wrappedPlayerPlay;
      }

      // Перехватываем Lampa.Player.playlist — нормализуем title каждого элемента плейлиста для внешних плееров
      if (window.Lampa && Lampa.Player && typeof Lampa.Player.playlist === 'function' && !Lampa.Player.playlist._ruTitleWrapped) {
        var origPlayerPlaylist = Lampa.Player.playlist;
        var wrappedPlayerPlaylist = function (list) {
          try {
            if (Array.isArray(list)) {
              for (var i = 0; i < list.length; i++) {
                normalizePlayerTitleForExternal(list[i]);
              }
            }
          } catch (ePl) {}
          return origPlayerPlaylist.apply(this, arguments);
        };
        wrappedPlayerPlaylist._ruTitleWrapped = true;
        Lampa.Player.playlist = wrappedPlayerPlaylist;
      }

      // Отслеживаем реальные изменения file_view в Lampa.Storage (ловит обновления даже от внешнего Android-плеера!)
      if (window.Lampa && Lampa.Storage && Lampa.Storage.listener && !Lampa.Storage.listener._ruFvDiffFollowed) {
        Lampa.Storage.listener._ruFvDiffFollowed = true;
        var prevFvSnap = {};
        try {
          var initFv = readLampaFileView();
          if (initFv && typeof initFv === 'object') {
            Object.keys(initFv).forEach(function (k) {
              var v = initFv[k];
              if (v && typeof v === 'object') prevFvSnap[k] = String(v.time || 0) + ':' + String(v.percent || 0);
            });
          }
        } catch (eInit) {}
        var pendingTsMapToSave = null;
        var pendingTsMapTimer = null;
        var pendingTlHashToSave = '';

        function flushPendingTimelineTsMapImpl() {
          try {
            if (pendingTsMapTimer) {
              clearTimeout(pendingTsMapTimer);
              pendingTsMapTimer = null;
            }
            if (pendingTsMapToSave) {
              var toSave = pendingTsMapToSave;
              pendingTsMapToSave = null;
              saveTimelineTsMap(toSave);
            }
            if (pendingTlHashToSave) {
              var hSave = pendingTlHashToSave;
              pendingTlHashToSave = '';
              try { Lampa.Storage.set(PLUGIN_ID + '_last_tl_hash', hSave); } catch (eS) {}
            }
          } catch (eFl) {}
        }
        window.__ru_flush_timeline_ts_map = flushPendingTimelineTsMapImpl;

        Lampa.Storage.listener.follow('change', function (e) {
          try {
            if (!e || e.name !== 'file_view') return;
            invalidateFileViewCache();
            var curFv = readLampaFileView(true);
            if (!curFv || typeof curFv !== 'object') return;
            var nowTs = Date.now();
            var tsMap = pendingTsMapToSave;
            var changedAny = false;
            var keys = Object.keys(curFv);
            for (var i = 0; i < keys.length; i++) {
              var k = keys[i];
              var v = curFv[k];
              if (!v || typeof v !== 'object') continue;
              var sig = String(v.time || 0) + ':' + String(v.percent || 0);
              if (prevFvSnap[k] !== sig) {
                prevFvSnap[k] = sig;
                if ((Number(v.time) || 0) > 0 || (Number(v.percent) || 0) > 0) {
                  if (!tsMap) tsMap = getTimelineTsMap();
                  tsMap[k] = nowTs;
                  lastPlayedTimelineHash = k;
                  changedAny = true;
                }
              }
            }
            if (changedAny && tsMap) {
              pendingTsMapToSave = tsMap;
              pendingTlHashToSave = lastPlayedTimelineHash;
              if (!pendingTsMapTimer) {
                pendingTsMapTimer = setTimeout(flushPendingTimelineTsMapImpl, 15000);
              }
            }
          } catch (errDiff) {}
        });
      }
    } catch (e) {
      logWarn('hookTimelineGoldenHighlight', e);
    }
  }

  function flushPendingTimelineTsMap() {
    try {
      if (typeof window !== 'undefined' && typeof window.__ru_flush_timeline_ts_map === 'function') {
        window.__ru_flush_timeline_ts_map();
      }
    } catch (e) {}
  }

  // --- Публичные парсеры (без сервера): меню, проверка доступности, авто-резерв, Play → торренты ---

  var PUBLIC_PARSERS = [
    { id: 'lampa_app', name: 'Lampa.app', url: 'lampa.app', key: '', protocol: 'https' },
    { id: 'jacred_xyz', name: 'JacRed.xyz', url: 'jacred.xyz', key: '', protocol: 'https' },
    { id: 'jacred_ru', name: 'Jac-Red.ru', url: 'jac-red.ru', key: '', protocol: 'https' },
    { id: 'jacred_pro', name: 'JacRed.pro', url: 'jacred.pro', key: '', protocol: 'https' },
    { id: 'jacred_viewbox', name: 'JacRed Viewbox', url: 'jacred.viewbox.dev', key: 'viewbox', protocol: 'https' },
    { id: 'jr_maxvol', name: 'JR Maxvol', url: 'jr.maxvol.pro', key: '', protocol: 'https' },
    { id: 'altjacred', name: 'AltJacRed', url: 'altjacred.duckdns.org', key: '', protocol: 'https' }
  ];

  var parserHealthMap = {};
  var PARSER_HEALTH_CACHE_KEY = PLUGIN_ID + '_parser_health_cache';
  var PARSER_HEALTH_TTL_MS = 30 * 60 * 1000;
  var PARSER_FAIL_COOLDOWN_MS = 10 * 60 * 1000;
  var PARSER_CHECK_TIMEOUT_MS = 4000;
  var _gentleParserWarmupRunning = false;

  function loadParserHealthCache() {
    try {
      if (!window.Lampa || !Lampa.Storage) return;
      var raw = Lampa.Storage.get(PARSER_HEALTH_CACHE_KEY, '');
      var parsed = typeof raw === 'string' ? (raw ? JSON.parse(raw) : null) : raw;
      if (!parsed || typeof parsed !== 'object') return;
      var now = Date.now();
      Object.keys(parsed).forEach(function (id) {
        var r = parsed[id];
        if (!r || typeof r !== 'object' || !r.checkedAt) return;
        if ((now - Number(r.checkedAt)) <= PARSER_HEALTH_TTL_MS && r.status !== 'checking') {
          parserHealthMap[id] = {
            status: String(r.status || 'unknown'),
            ms: Number(r.ms) || 0,
            checkedAt: Number(r.checkedAt) || now,
            failUntil: Number(r.failUntil) || 0
          };
        }
      });
    } catch (e) {}
  }

  function saveParserHealthCache() {
    try {
      if (!window.Lampa || !Lampa.Storage) return;
      var out = {};
      var now = Date.now();
      Object.keys(parserHealthMap).forEach(function (id) {
        var r = parserHealthMap[id];
        if (!r || r.status === 'checking' || !r.checkedAt) return;
        if ((now - Number(r.checkedAt)) <= PARSER_HEALTH_TTL_MS) {
          out[id] = {
            status: r.status,
            ms: r.ms || 0,
            checkedAt: r.checkedAt,
            failUntil: r.failUntil || 0
          };
        }
      });
      Lampa.Storage.set(PARSER_HEALTH_CACHE_KEY, JSON.stringify(out));
    } catch (e) {}
  }

  function isParserHealthFresh(id) {
    var r = parserHealthMap[id];
    if (!r || !r.checkedAt || r.status === 'checking') return false;
    return (Date.now() - Number(r.checkedAt)) <= PARSER_HEALTH_TTL_MS;
  }

  function markParserHealth(id, ok, ms) {
    if (!id) return;
    var latency = Math.max(1, Number(ms) || 0);
    var now = Date.now();
    parserHealthMap[id] = {
      status: ok ? (latency > 2500 ? 'slow' : 'ok') : 'fail',
      ms: latency || (ok ? 200 : 0),
      checkedAt: now,
      failUntil: ok ? 0 : (now + PARSER_FAIL_COOLDOWN_MS)
    };
    saveParserHealthCache();
  }

  function isPlayerCurrentlyActive() {
    try {
      return !!(window.Lampa && Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened());
    } catch (e) {
      return false;
    }
  }
  var PARSER_SEARCH_TIMEOUT_MS = 7000;

  function isPlayDirectTorrentsEnabled() {
    return getBool('play_direct_torrents', true);
  }

  function isParserAutoFallbackEnabled() {
    return getBool('parser_auto_fallback', true);
  }

  function getParserById(id) {
    for (var i = 0; i < PUBLIC_PARSERS.length; i++) {
      if (PUBLIC_PARSERS[i].id === id) return PUBLIC_PARSERS[i];
    }
    return null;
  }

  function getPrimaryParserId() {
    try {
      var saved = String(Lampa.Storage.get(PLUGIN_ID + '_parser_active_id', '') || '').trim();
      if (saved && getParserById(saved)) return saved;
    } catch (e) {}
    return PUBLIC_PARSERS[0].id;
  }

  function setPrimaryParserId(id) {
    var p = getParserById(id);
    if (!p) return;
    try { Lampa.Storage.set(PLUGIN_ID + '_parser_active_id', p.id); } catch (e) {}
    applyParserToLampa(p);
  }

  function getPrimaryParser() {
    return getParserById(getPrimaryParserId()) || PUBLIC_PARSERS[0];
  }

  function getBackupParserIds() {
    var primaryId = getPrimaryParserId();
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_parser_backup_ids', null);
      if (typeof raw === 'string') {
        try { raw = JSON.parse(raw); } catch (e) { raw = null; }
      }
      if (Array.isArray(raw)) {
        var out = [];
        for (var i = 0; i < raw.length; i++) {
          var id = String(raw[i] || '');
          if (id && id !== primaryId && getParserById(id) && out.indexOf(id) === -1) out.push(id);
        }
        return out;
      }
    } catch (e) {}
    var def = [];
    for (var j = 0; j < PUBLIC_PARSERS.length; j++) {
      if (PUBLIC_PARSERS[j].id !== primaryId) def.push(PUBLIC_PARSERS[j].id);
    }
    return def;
  }

  function setBackupParserIds(ids) {
    var clean = [];
    var primaryId = getPrimaryParserId();
    if (Array.isArray(ids)) {
      for (var i = 0; i < ids.length; i++) {
        var id = String(ids[i] || '');
        if (id && id !== primaryId && getParserById(id) && clean.indexOf(id) === -1) clean.push(id);
      }
    }
    try { Lampa.Storage.set(PLUGIN_ID + '_parser_backup_ids', clean); } catch (e) {}
  }

  function getFullParserUrl(parserObj) {
    if (!parserObj || !parserObj.url) return '';
    var u = String(parserObj.url).trim().replace(/\/+$/, '');
    if (/^https?:\/\//i.test(u)) return u;
    return (parserObj.protocol || 'https') + '://' + u;
  }

  function applyParserToLampa(parserObj) {
    if (!parserObj || !window.Lampa || !Lampa.Storage) return;
    try {
      Lampa.Storage.set('parser_use', true);
      Lampa.Storage.set('parser_torrent_type', 'jackett');
      Lampa.Storage.set('jackett_url', getFullParserUrl(parserObj));
      Lampa.Storage.set('jackett_key', parserObj.key || '');
      if (!Lampa.Storage.get('jackett_interview', '')) {
        Lampa.Storage.set('jackett_interview', 'healthy');
      }
    } catch (e) {
      logWarn('applyParserToLampa', e);
    }
  }

  function ensureParserConfigured() {
    try {
      if (!window.Lampa || !Lampa.Storage) return;
      var parserUse = Lampa.Storage.get('parser_use', false);
      var curUrl = String(Lampa.Storage.get('jackett_url', '') || '').trim();
      var userPicked = String(Lampa.Storage.get(PLUGIN_ID + '_parser_active_id', '') || '').trim();
      if (!parserUse || !curUrl || !userPicked) {
        applyParserToLampa(getPrimaryParser());
      }
    } catch (e) {
      logWarn('ensureParserConfigured', e);
    }
  }

  function detectTrackTimecodeStorageKey() {
    try {
      if (window.Lampa && Lampa.Template && typeof Lampa.Template.get === 'function') {
        var html = Lampa.Template.get('settings_server', {}, true);
        if (typeof html === 'string' && html.length) {
          var m = html.match(/data-name=["']([^"']*timecode[^"']*)["']/i);
          if (m && m[1]) return m[1];
        }
      }
    } catch (e) {}
    return 'torrserver_tracktimecode';
  }

  function applyTorrserverDefaults() {
    try {
      if (!window.Lampa || !Lampa.Storage) return;
      Lampa.Storage.set('internal_torrclient', true);
      Lampa.Storage.set('torrserver_use_link', 'one');
      Lampa.Storage.set('torrserver_url', 'http://localhost:8090');
      Lampa.Storage.set('torrserver_savedb', true);
      Lampa.Storage.set('torrserver_preload', true);
      var tcKey = detectTrackTimecodeStorageKey();
      Lampa.Storage.set(tcKey, true);
      if (tcKey !== 'torrserver_tracktimecode') {
        Lampa.Storage.set('torrserver_tracktimecode', true);
      }
      var isAndroid = !!((window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function' && Lampa.Platform.is('android')) || (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '')));
      if (isAndroid && !getBool('force_builtin_player', false)) {
        Lampa.Storage.set('player', 'android');
        Lampa.Storage.set('player_torrent', 'android');
      }
    } catch (e) {
      logWarn('applyTorrserverDefaults', e);
    }
  }

  function ensureTorrserverConfigured() {
    try {
      if (!window.Lampa || !Lampa.Storage) return;
      var applied = Lampa.Storage.get(PLUGIN_ID + '_ts_defaults_v78', false);
      var curUrl = String(Lampa.Storage.get('torrserver_url', '') || '').trim();
      if (!applied || !curUrl) {
        applyTorrserverDefaults();
        Lampa.Storage.set(PLUGIN_ID + '_ts_defaults_v78', true);
      }
    } catch (e) {
      logWarn('ensureTorrserverConfigured', e);
    }
  }

  function getActiveTorrserverUrl() {
    try {
      var useLink = String(Lampa.Storage.get('torrserver_use_link', 'one') || 'one');
      var u = useLink === 'two'
        ? String(Lampa.Storage.get('torrserver_url_two', '') || '')
        : String(Lampa.Storage.get('torrserver_url', '') || '');
      u = u.trim().replace(/\/+$/, '');
      if (!u) return 'http://localhost:8090';
      if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
      return u;
    } catch (e) {
      return 'http://localhost:8090';
    }
  }

  function checkTorrserverAlive(cb) {
    var baseUrl = getActiveTorrserverUrl();
    var settled = false;
    function done(ok) {
      if (settled) return;
      settled = true;
      if (typeof cb === 'function') cb(ok, baseUrl);
    }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', baseUrl + '/echo', true);
      xhr.timeout = 1300;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        done(xhr.status >= 200 && xhr.status < 400);
      };
      xhr.ontimeout = function () { done(false); };
      xhr.onerror = function () { done(false); };
      xhr.send();
    } catch (e) {
      done(false);
    }
  }

  function tryNativeWakeTorrserver() {
    try {
      var bridges = [window.Lampa && Lampa.Android, window.AndroidJS];
      var methods = ['startTorrServer', 'openTorrServer', 'torrserverStart', 'startTorrServe'];
      for (var i = 0; i < bridges.length; i++) {
        var b = bridges[i];
        if (!b) continue;
        for (var j = 0; j < methods.length; j++) {
          if (typeof b[methods[j]] === 'function') {
            b[methods[j]]();
            return true;
          }
        }
      }
    } catch (e) {}
    return false;
  }

  var lastTorrserverAliveAt = 0;

  function ensureTorrserverReadyThen(onReady) {
    if (typeof onReady !== 'function') return;
    var baseUrl = getActiveTorrserverUrl();
    // Проверяем /echo только для локального TorrServer (чтобы не было ложных CORS-ошибок на удалённых серверах)
    if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(baseUrl)) {
      onReady();
      return;
    }
    // Если TorrServer отвечал в последние 60 секунд — не тратим время на повторный сетевой пинг
    if (lastTorrserverAliveAt && (Date.now() - lastTorrserverAliveAt < 60000)) {
      onReady();
      return;
    }
    checkTorrserverAlive(function (alive) {
      if (alive) {
        lastTorrserverAliveAt = Date.now();
        onReady();
        return;
      }
      if (tryNativeWakeTorrserver()) {
        noty('Запускаю TorrServer…');
        setTimeout(function () {
          checkTorrserverAlive(function (aliveAfterWake) {
            if (aliveAfterWake) onReady();
            else showTorrserverOfflineDialog(baseUrl, onReady);
          });
        }, 1600);
        return;
      }
      showTorrserverOfflineDialog(baseUrl, onReady);
    });
  }

  function showTorrserverOfflineDialog(baseUrl, onReady) {
    if (!window.Lampa || !Lampa.Select) {
      noty('TorrServer не запущен (' + baseUrl + ')');
      onReady();
      return;
    }
    var items = [
      { title: '🔄 Повторить запуск', subtitle: 'Запустите TorrServe на устройстве и нажмите «Повторить»', action: 'retry' },
      { title: '⏩ Всё равно попробовать открыть', subtitle: 'Передать торрент напрямую без проверки ' + baseUrl.replace(/^https?:\/\//i, ''), action: 'force' }
    ];
    Lampa.Select.show({
      title: 'TorrServer не запущен (' + baseUrl.replace(/^https?:\/\//i, '') + ')',
      _ru_custom_select: true,
      items: items,
      onSelect: function (a) {
        if (!a) return;
        if (a.action === 'retry') {
          ensureTorrserverReadyThen(onReady);
        } else if (a.action === 'force') {
          onReady();
        }
      },
      onBack: function () { backToController('content'); }
    });
  }

  function formatParserHealthLabel(id) {
    var st = parserHealthMap[id];
    if (!st) return '⚪ Не проверен';
    if (st.status === 'checking') return '⏳ Проверка…';
    if (st.status === 'ok') return '🟢 Онлайн (' + st.ms + ' мс)';
    if (st.status === 'slow') return '🟡 Медленно (' + st.ms + ' мс)';
    if (st.status === 'fail') return '🔴 Недоступен';
    return '⚪ Не проверен';
  }

  function checkParserHealth(parserObj, cb) {
    if (!parserObj) { if (cb) cb(null); return; }
    var startAt = Date.now();
    parserHealthMap[parserObj.id] = { status: 'checking', ms: 0, checkedAt: startAt, failUntil: 0 };
    var testUrl = getFullParserUrl(parserObj) + '/api/v2.0/indexers/all/results?apikey=' + encodeURIComponent(parserObj.key || '') + '&Query=matrix';
    var settled = false;

    function finish(ok) {
      if (settled) return;
      settled = true;
      var ms = Math.max(1, Date.now() - startAt);
      var rec = {
        status: ok ? (ms > 2500 ? 'slow' : 'ok') : 'fail',
        ms: ms,
        checkedAt: Date.now(),
        failUntil: ok ? 0 : (Date.now() + PARSER_FAIL_COOLDOWN_MS)
      };
      parserHealthMap[parserObj.id] = rec;
      saveParserHealthCache();
      if (cb) cb(rec);
    }

    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', testUrl, true);
      xhr.timeout = PARSER_CHECK_TIMEOUT_MS;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var ok = xhr.status >= 200 && xhr.status < 300;
        if (ok && xhr.responseText) {
          try {
            var parsed = JSON.parse(xhr.responseText);
            ok = !!(parsed && (Array.isArray(parsed.Results) || typeof parsed === 'object'));
          } catch (je) {
            ok = false;
          }
        }
        finish(ok);
      };
      xhr.ontimeout = function () { finish(false); };
      xhr.onerror = function () { finish(false); };
      xhr.send();
    } catch (e) {
      finish(false);
    }
  }

  function checkAllParsersHealth(onDone) {
    var total = PUBLIC_PARSERS.length;
    var done = 0;
    var results = {};
    for (var i = 0; i < total; i++) {
      (function (p) {
        checkParserHealth(p, function (rec) {
          results[p.id] = rec;
          done += 1;
          if (done >= total && typeof onDone === 'function') {
            onDone(results);
          }
        });
      })(PUBLIC_PARSERS[i]);
    }
  }

  function pickFastestLiveParser(cb) {
    checkAllParsersHealth(function (results) {
      var best = null;
      var bestMs = Infinity;
      var liveCount = 0;
      for (var i = 0; i < PUBLIC_PARSERS.length; i++) {
        var p = PUBLIC_PARSERS[i];
        var r = results[p.id];
        if (r && (r.status === 'ok' || r.status === 'slow')) {
          liveCount += 1;
          if (r.ms < bestMs) {
            bestMs = r.ms;
            best = p;
          }
        }
      }
      if (typeof cb === 'function') cb(best, liveCount, PUBLIC_PARSERS.length);
    });
  }

  function runGentleParsersWarmup(forceAll, onDone) {
    if (_gentleParserWarmupRunning) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    var queue = [];
    for (var i = 0; i < PUBLIC_PARSERS.length; i++) {
      var p = PUBLIC_PARSERS[i];
      if (!p) continue;
      if (forceAll || !isParserHealthFresh(p.id)) {
        queue.push(p);
      }
    }
    if (!queue.length) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    _gentleParserWarmupRunning = true;
    function step(idx) {
      if (idx >= queue.length) {
        _gentleParserWarmupRunning = false;
        if (typeof onDone === 'function') onDone();
        return;
      }
      // Не мешаем воспроизведению: если открыт плеер — откладываем оставшиеся проверки
      if (!forceAll && isPlayerCurrentlyActive()) {
        _gentleParserWarmupRunning = false;
        return;
      }
      var cur = queue[idx];
      if (!forceAll && isParserHealthFresh(cur.id)) {
        step(idx + 1);
        return;
      }
      checkParserHealth(cur, function () {
        setTimeout(function () { step(idx + 1); }, 350);
      });
    }
    step(0);
  }

