(function () {
  'use strict';

  if (typeof globalThis !== 'undefined' && (globalThis.__TORSHER_HEADLESS__ || typeof window === 'undefined')) {
    return;
  }

  var _TC = (typeof globalThis !== 'undefined' && globalThis.TorsherCore)
    ? globalThis.TorsherCore
    : (typeof window !== 'undefined' ? window.TorsherCore : null);
  var _TCI = (_TC && _TC._internal) ? _TC._internal : {};

  var PLUGIN_ID = _TCI.PLUGIN_ID || 'ru_only_main';
  var PLUGIN_VER = _TCI.PLUGIN_VER || 'v0.99.172';
  var PLUGIN_VER_NUM = _TCI.PLUGIN_VER_NUM || 10058;

  function isAndroidTvDevice() {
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
      if (typeof window !== 'undefined' && (window.msx || window.webOS || window.tizen || window.PalmSystem)) {
        return true;
      }
      if (typeof document !== 'undefined' && document.body && document.body.classList) {
        if (
          document.body.classList.contains('platform--tv') ||
          document.body.classList.contains('true--tv') ||
          document.body.classList.contains('platform--webos') ||
          document.body.classList.contains('platform--tizen') ||
          document.body.classList.contains('platform--msx')
        ) return true;
      }
      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
        if (Lampa.Storage.get('is_true_mobile', false)) return false;
      }
      var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? String(navigator.userAgent) : '';
      if (/(Android\s*TV|AFT[A-Z0-9]|BRAVIA|MIBOX|MiBox|SHIELD|GoogleTV|Leanback|SMART-TV|SmartTV|Tizen|Web0S|WebOS|LG\s*Browser|NetCast|MediaStationX|\bMSX\b|HbbTV|Opera\s*TV|Vidaa|Viera|AppleTV)/i.test(ua)) {
        return true;
      }
      var hrefRef = '';
      try {
        hrefRef = String((typeof location !== 'undefined' && location.href) || '') + ' ' + String((typeof document !== 'undefined' && document.referrer) || '');
      } catch (eHref) {}
      if (/(mediastationx|msx\.benzac|\bmsx_|[?&]msx=)/i.test(hrefRef)) {
        return true;
      }
      var hasTouch = (typeof window !== 'undefined' && ('ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)));
      if (!hasTouch && typeof window !== 'undefined' && window.innerWidth >= 960) {
        return true;
      }
    } catch (e) {}
    return false;
  }
  if (typeof window !== 'undefined') {
    if (window.__ru_only_main_loaded_ver && window.__ru_only_main_loaded_ver >= PLUGIN_VER_NUM) {
      return;
    }
    window.__ru_only_main_loaded_ver = PLUGIN_VER_NUM;
  }

  function escapeHtmlSimple(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  var lampaWelcomeSnapshot = null;
  function captureLampaWelcomeGeometry() {
    try {
      if (typeof document === 'undefined' || !document.querySelector) return lampaWelcomeSnapshot;
      var wEl = document.querySelector('.welcome');
      if (!wEl) return lampaWelcomeSnapshot;
      var cs = (typeof window.getComputedStyle === 'function') ? window.getComputedStyle(wEl) : null;
      var bgColor = (cs && cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') ? cs.backgroundColor : '#1d1f20';
      var bgImage = (cs && cs.backgroundImage && cs.backgroundImage !== 'none') ? cs.backgroundImage : '';
      var logoEl = wEl.querySelector('svg') || wEl.querySelector('.welcome__logo, .welcome__icon, img');
      var rect = logoEl && typeof logoEl.getBoundingClientRect === 'function' ? logoEl.getBoundingClientRect() : null;
      var headSvg = document.querySelector('.head__logo-icon svg, .head__logo svg');
      if (rect && rect.width > 20 && rect.height > 20) {
        var svgNode = logoEl.tagName && String(logoEl.tagName).toLowerCase() === 'svg' ? logoEl : (logoEl.querySelector ? logoEl.querySelector('svg') : null);
        if (!svgNode && headSvg) svgNode = headSvg;
        lampaWelcomeSnapshot = {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          cx: rect.left + rect.width / 2,
          cy: rect.top + rect.height / 2,
          svgHtml: svgNode ? svgNode.outerHTML : '',
          bgColor: bgColor,
          bgImage: bgImage
        };
      } else {
        // Lampa .welcome часто рисует логотип через CSS background-size / ::before (без вложенного svg)
        var vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 0;
        var vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 0;
        var measuredW = 0;
        if (cs && cs.backgroundSize) {
          var bsMatch = String(cs.backgroundSize).match(/([0-9]+(?:\.[0-9]+)?)px/);
          if (bsMatch) {
            var pxVal = parseFloat(bsMatch[1]);
            if (pxVal >= 40 && pxVal <= Math.min(vw || 9999, vh || 9999) * 0.75) measuredW = pxVal;
          }
        }
        if (vw > 0 && vh > 0) {
          var estW = measuredW || (vh > vw ? vw * 0.40 : vh * 0.223);
          lampaWelcomeSnapshot = {
            left: (vw - estW) / 2,
            top: (vh - estW) / 2,
            width: estW,
            height: estW,
            cx: vw / 2,
            cy: vh / 2,
            svgHtml: headSvg ? headSvg.outerHTML : '',
            bgColor: bgColor,
            bgImage: bgImage
          };
        }
      }
    } catch (eCapW) {}
    return lampaWelcomeSnapshot;
  }
  captureLampaWelcomeGeometry();
  var CACHE_TTL_MS = 15 * 60 * 1000; // 15 минут
  var MAX_CACHE_ENTRIES = 40; // LRU-лимит кэша рядов для экономии RAM
  var EMPTY_CACHE_TTL_MS = 3 * 60 * 1000; // 3 минуты для пустых ответов
  var MODAL_RESUME_COOLDOWN_MS = 30 * 60 * 1000; // 30 минут в фоне
  var REQUEST_TIMEOUT_MS = 15000; // 15 сек защита от зависания запроса
  var MAX_CONCURRENT = 3; // Оптимально для планшетов и Android TV без микрофризов
  var RENDER_PACE_MS = 45; // Пауза между вставкой фоновых рядов в DOM
  var IMMEDIATE_ROWS = 3; // Первые 3 ряда рисуем сразу (видимый экран)

  var initialized = false;
  var listsRepaired = false;
  var currentMode = 'ru'; // 'combo', 'combo_*', 'all_movies*', 'all_tv*', 'ru', 'world', 'tr', 'kr', 'anime', 'shows', 'standard'
  var pendingMode = null;
  var lastRenderedMode = null;
  var isModalOpen = false;
  var lastModalAt = 0;
  var sessionModalShown = false;
  var lastHiddenAt = 0;
  var lastAutoReloadAt = 0;
  var settingsDirty = false;
  var startModeDirty = false;
  var watchingRowDirty = false;
  var pendingInPlaceCards = [];
  var listDataRev = 1;
  var timelineDataRev = 1;
  var isReorderingMenu = false;
  var menuObserver = null;
  var menuObserverTarget = null;
  var menuDebounceTimer = null;
  var menuSortSynced = false;
  var menuReorderCount = 0;
  var menuReorderWindowStart = 0;
  var menuLoopStopped = false;
  var modalFocusRestores = 0;
  var mainFirstReadyAt = 0;
  var startupModeTimer = null;

  var lastOpenedCard = null;
  var lastTouchedCardEl = null;
  var lastTouchedAt = 0;
  var lastPointerCardEl = null;
  var lastPointerCardAt = 0;
  var isUserTouching = false;
  var lastScrollAt = 0;

  var screenGen = 0;
  var responseCache = {};
  var responseCacheOrder = [];
  var badgeTimer = null;
  var endpointMetaMap = {};
  var gridPageCursor = {};
  var requestQueue = [];
  var activeRequestsByGen = {};
  var renderQueue = [];
  var renderPumpScheduled = false;

  // Кэш в памяти
  var boolCache = {};
  // Хранилища списков инициализируются через createCardListStore
  var cachedDay = '';
  var cachedRuBlocks = null;
  var cachedWorldBlocks = null;
  var cachedTrBlocks = null;
  var cachedKrBlocks = null;
  var cachedInBlocks = null;
  var cachedAnimeBlocks = null;
  var cachedShowsBlocks = null;
  var cachedRowsIndex = null;
  var cachedAllBlocksFlat = null;

  var GENRE = _TCI.GENRE;
  var SCIFI_KEYWORDS_RE = _TCI.SCIFI_KEYWORDS_RE;
  var ANIME_GIRLS_BLOCK_RE = _TCI.ANIME_GIRLS_BLOCK_RE;
  var SHOWS_HUMOR_RE = _TCI.SHOWS_HUMOR_RE;
  var SHOWS_ENTERTAINMENT_RE = _TCI.SHOWS_ENTERTAINMENT_RE;
  var SHOWS_QUIZ_RE = _TCI.SHOWS_QUIZ_RE;
  var FANTASY_KEYWORDS_RE = _TCI.FANTASY_KEYWORDS_RE;
  var LEGACY_ROW_ID_MAP = _TCI.LEGACY_ROW_ID_MAP;
  var OLD_6_DEFAULT_COMBO_ROWS = _TCI.OLD_6_DEFAULT_COMBO_ROWS;
  var DEFAULT_COMBO_ROWS = _TCI.DEFAULT_COMBO_ROWS;
  var formatRowsCount = _TCI.formatRowsCount;
  var COMBO_PRESETS = _TCI.COMBO_PRESETS;
  function getPresetSubtitle(preset) {
    var prefix = (getBool('world_first', false) && preset.subtitlePrefixWorldFirst)
      ? preset.subtitlePrefixWorldFirst
      : preset.subtitlePrefix;
    return prefix + ' (' + formatRowsCount(preset.rows.length) + ')';
  }

  var DIAG_LOG_MAX = 50;
  var DIAG_LOG_STORAGE_KEY = PLUGIN_ID + '_diag_log';
  var torsherDiagLog = [];
  var uiTaskTimers = {};
  var _ruGlobalErrorCaptureInstalled = false;

  function loadDiagLogFromStorage() {
    try {
      if (!window.Lampa || !Lampa.Storage) return;
      var raw = Lampa.Storage.get(DIAG_LOG_STORAGE_KEY, '');
      var parsed = typeof raw === 'string' ? (raw ? JSON.parse(raw) : null) : raw;
      if (Array.isArray(parsed) && parsed.length) {
        torsherDiagLog = parsed.slice(-DIAG_LOG_MAX);
      }
    } catch (e) {}
  }

  function saveDiagLogToStorage() {
    try {
      if (!window.Lampa || !Lampa.Storage) return;
      Lampa.Storage.set(DIAG_LOG_STORAGE_KEY, JSON.stringify(torsherDiagLog.slice(-DIAG_LOG_MAX)));
    } catch (e) {}
  }

  function pushDiagEntry(level, ctx, detail) {
    try {
      var d = new Date();
      var hh = String(d.getHours()); if (hh.length < 2) hh = '0' + hh;
      var mm = String(d.getMinutes()); if (mm.length < 2) mm = '0' + mm;
      var ss = String(d.getSeconds()); if (ss.length < 2) ss = '0' + ss;
      var msg = '';
      if (detail && typeof detail === 'object' && detail.message) {
        msg = String(detail.message);
      } else if (detail !== undefined && detail !== null) {
        msg = String(detail);
      }
      torsherDiagLog.push({
        ts: hh + ':' + mm + ':' + ss,
        level: level || 'WARN',
        ctx: String(ctx || 'general'),
        msg: msg.slice(0, 280)
      });
      if (torsherDiagLog.length > DIAG_LOG_MAX) {
        torsherDiagLog.splice(0, torsherDiagLog.length - DIAG_LOG_MAX);
      }
      saveDiagLogToStorage();
    } catch (eLog) {}
  }

  function installGlobalErrorCapture() {
    if (_ruGlobalErrorCaptureInstalled) return;
    _ruGlobalErrorCaptureInstalled = true;
    try {
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('error', function (ev) {
          try {
            var m = (ev && (ev.message || (ev.error && ev.error.message))) || 'Script error';
            var src = (ev && ev.filename) ? String(ev.filename).split('/').pop().split('?')[0] : '';
            var loc = src ? (' @ ' + src + (ev.lineno ? (':' + ev.lineno) : '')) : '';
            pushDiagEntry('ERROR', 'window.error', String(m) + loc);
          } catch (e1) {}
        });
        window.addEventListener('unhandledrejection', function (ev) {
          try {
            var r = ev && ev.reason;
            var rm = (r && typeof r === 'object' && r.message) ? String(r.message) : String(r || 'Unhandled promise rejection');
            pushDiagEntry('ERROR', 'promise', rm);
          } catch (e2) {}
        });
      }
      // Перехват window.onerror (на случай если Lampa гасит всплытие через return true)
      var prevOnError = window.onerror;
      if (!prevOnError || !prevOnError._ruWrappedOnError) {
        var wrappedOnError = function (msg, url, line, col, errObj) {
          try {
            var m2 = (errObj && errObj.message) ? String(errObj.message) : String(msg || 'Script error');
            var src2 = url ? String(url).split('/').pop().split('?')[0] : '';
            var loc2 = src2 ? (' @ ' + src2 + (line ? (':' + line) : '')) : '';
            pushDiagEntry('ERROR', 'onerror', m2 + loc2);
          } catch (e3) {}
          if (typeof prevOnError === 'function') {
            return prevOnError.apply(this, arguments);
          }
          return false;
        };
        wrappedOnError._ruWrappedOnError = true;
        window.onerror = wrappedOnError;
      }
      // Перехват Lampa.Noty.show — зелёный тост ошибок Lampa («Error: ...», «TypeError: ...») часто вызывается из try/catch ядра
      if (window.Lampa && Lampa.Noty && typeof Lampa.Noty.show === 'function' && !Lampa.Noty.show._ruDiagWrapped) {
        var origNotyShow = Lampa.Noty.show;
        var wrappedNotyShow = function (text) {
          try {
            var s = String(text == null ? '' : text).trim();
            if (s && (/^(Error:|TypeError|ReferenceError|SyntaxError|RangeError|Message:\s*Script error)/i.test(s) || /TypeError:|Cannot read propert/i.test(s))) {
              pushDiagEntry('ERROR', 'lampa.noty', s.replace(/\s+/g, ' ').slice(0, 280));
            }
          } catch (e4) {}
          return origNotyShow.apply(this, arguments);
        };
        wrappedNotyShow._ruDiagWrapped = true;
        Lampa.Noty.show = wrappedNotyShow;
      }
    } catch (eCap) {}
  }

  function scheduleUiTask(key, fn, delayMs) {
    if (!key || typeof fn !== 'function') return;
    if (uiTaskTimers[key]) {
      clearTimeout(uiTaskTimers[key]);
      delete uiTaskTimers[key];
    }
    uiTaskTimers[key] = setTimeout(function () {
      delete uiTaskTimers[key];
      try {
        fn();
      } catch (eTask) {
        logWarn('uiTask:' + key, eTask);
      }
    }, Math.max(0, Number(delayMs) || 0));
  }

  function cancelUiTask(key) {
    if (key && uiTaskTimers[key]) {
      clearTimeout(uiTaskTimers[key]);
      delete uiTaskTimers[key];
    }
  }

  function clearCache() {
    try {
      responseCache = {};
      responseCacheOrder = [];
      if (typeof clearBoolCache === 'function') clearBoolCache();
      if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
    } catch (e) {
      logWarn('clearCache', e);
    }
  }

  function noty(msg) {
    try {
      if (window.Lampa && Lampa.Noty && typeof Lampa.Noty.show === 'function') Lampa.Noty.show(msg);
    } catch (e) {}
  }

  function getActiveAct() {
    try {
      return (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') ? Lampa.Activity.active() : null;
    } catch (e) {
      return null;
    }
  }

  function svg24(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }

  function getDiagLogText() {
    if (!torsherDiagLog.length) return 'Торшер ' + PLUGIN_VER + ': ошибок за сессию не зафиксировано.';
    var lines = ['Торшер ' + PLUGIN_VER + ' (' + torsherDiagLog.length + ' записей):'];
    for (var i = torsherDiagLog.length - 1; i >= 0; i--) {
      var r = torsherDiagLog[i];
      lines.push('[' + r.ts + '] ' + r.level + ' ' + r.ctx + (r.msg ? (': ' + r.msg) : ''));
    }
    return lines.join('\n');
  }

  // --- Профилировщик фризов (Long Tasks > 80 мс, v0.99.115) ---
  var torsherPerfStats = {
    startedAt: Date.now(),
    longTasks: 0,
    maxMs: 0,
    lastAt: 0,
    lastOwnAt: 0,
    bySource: { renderPump: 0, badges: 0, prefetch: 0, sync: 0, other: 0 },
    recent: []
  };

  function recordPerfTask(source, durMs) {
    try {
      var ms = Math.round(Number(durMs || 0));
      var now = Date.now();
      if (source && source !== 'other') torsherPerfStats.lastOwnAt = now;
      if (ms < 80) return;
      var key = Object.prototype.hasOwnProperty.call(torsherPerfStats.bySource, source) ? source : 'other';
      torsherPerfStats.longTasks += 1;
      torsherPerfStats.bySource[key] += 1;
      if (ms > torsherPerfStats.maxMs) torsherPerfStats.maxMs = ms;
      torsherPerfStats.lastAt = now;
      torsherPerfStats.recent.push({ src: key, ms: ms, ts: formatDiagTime(now) });
      if (torsherPerfStats.recent.length > 12) torsherPerfStats.recent.shift();
    } catch (e) {}
  }

  function resetPerfStats() {
    torsherPerfStats.startedAt = Date.now();
    torsherPerfStats.longTasks = 0;
    torsherPerfStats.maxMs = 0;
    torsherPerfStats.lastAt = 0;
    torsherPerfStats.bySource = { renderPump: 0, badges: 0, prefetch: 0, sync: 0, other: 0 };
    torsherPerfStats.recent = [];
  }

  function formatPerfStatsSummary() {
    if (!torsherPerfStats.longTasks) {
      return 'Фризов >80 мс не зафиксировано (плавная работа)';
    }
    var b = torsherPerfStats.bySource;
    return 'Всего: ' + torsherPerfStats.longTasks + ' (макс ' + torsherPerfStats.maxMs + ' мс) • ряды:' + b.renderPump + ' бейджи:' + b.badges + ' торр:' + b.prefetch + ' синк:' + b.sync + ' Lampa/др:' + b.other;
  }

  function openFreezeProfilerModal(onBack) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var b = torsherPerfStats.bySource;
      var items = [
        {
          title: '📊 Сводка фризов (кадры > 80 мс)',
          subtitle: formatPerfStatsSummary(),
          action: 'noop'
        },
        {
          title: '🎬 Рендер рядов (renderPump): ' + b.renderPump,
          subtitle: 'Вставка и инициализация рядов карточек на главной',
          action: 'noop'
        },
        {
          title: '🏷️ Отрисовка бейджей (badges): ' + b.badges,
          subtitle: 'Обновление меток «Смотрю», «Избранное», серий и прогресса',
          action: 'noop'
        },
        {
          title: '🧲 Предподбор торрентов (prefetch): ' + b.prefetch,
          subtitle: 'Фоновый разбор торрентов для «Смотрю сейчас»',
          action: 'noop'
        },
        {
          title: '☁️ Синхронизация (sync): ' + b.sync,
          subtitle: 'Слияние данных и сохранение состояния',
          action: 'noop'
        },
        {
          title: '🌐 Lampa / сторонние плагины (other): ' + b.other,
          subtitle: 'Долгие задачи вне Торшера (по PerformanceObserver)',
          action: 'noop'
        },
        {
          title: '📤 Отправить отчёт на сервер',
          subtitle: 'Сохранить лог фризов в админке Торшера (для сетевого режима)',
          action: 'send_perf'
        },
        {
          title: '🧹 Сбросить счётчики профилировщика',
          subtitle: 'Начать замер заново',
          action: 'reset_perf'
        }
      ];
      for (var i = torsherPerfStats.recent.length - 1; i >= 0; i--) {
        var r = torsherPerfStats.recent[i];
        items.push({
          title: '[' + r.ts + '] ' + r.ms + ' мс — ' + r.src,
          subtitle: 'Зафиксированная задержка главного потока',
          action: 'noop'
        });
      }
      Lampa.Select.show({
        title: '⚡ Профилировщик фризов (>80 мс)',
        _ru_custom_select: true,
        items: items,
        onSelect: function (sel) {
          if (sel && sel.action === 'send_perf') {
            if (typeof sendPerfReportToServer === 'function') {
              sendPerfReportToServer(function (ok) {
                noty(ok ? 'Отчёт фризов отправлен на сервер' : 'Не удалось отправить отчёт (проверьте сервер синхронизации)');
                openFreezeProfilerModal(onBack);
              });
            } else {
              noty('Сервер синхронизации не подключён');
            }
            return;
          }
          if (sel && sel.action === 'reset_perf') {
            resetPerfStats();
            noty('Счётчики профилировщика сброшены');
            openFreezeProfilerModal(onBack);
            return;
          }
        },
        onBack: function () {
          if (typeof onBack === 'function') onBack();
          else openDiagnosticsMenu();
        }
      });
    } catch (e) {}
  }

  try {
    if (typeof window !== 'undefined' && typeof window.PerformanceObserver === 'function' && !window.__ru_perf_longtask_obs) {
      var perfObs = new window.PerformanceObserver(function (list) {
        try {
          var entries = list.getEntries();
          var now = Date.now();
          for (var pi = 0; pi < entries.length; pi++) {
            var dur = Number(entries[pi] && entries[pi].duration || 0);
            if (dur >= 80 && (now - torsherPerfStats.lastOwnAt) > 140) {
              recordPerfTask('other', dur);
            }
          }
        } catch (ePo) {}
      });
      perfObs.observe({ entryTypes: ['longtask'] });
      window.__ru_perf_longtask_obs = perfObs;
    }
  } catch (ePoInit) {}


  // === OPT-IN DEBUG LOGGING (v0.99.157: выключено по умолчанию, автоотключение через 24ч, строгий серверный гейт) ===
  var DEBUG_TRACE_ENABLED_KEY = PLUGIN_ID + '_debug_trace_on';
  var DEBUG_TRACE_UNTIL_KEY = PLUGIN_ID + '_debug_trace_until';
  var DEBUG_TRACE_TAIL_KEY = PLUGIN_ID + '_debug_trace_tail';
  var DEBUG_TRACE_TTL_MS = 24 * 60 * 60 * 1000;
  var DEBUG_TRACE_MAX_RAM = 1500;
  var DEBUG_TRACE_MAX_TAIL = 150;
  var torsherDebugTrace = [];
  var torsherDebugUnsentIdx = 0;
  var torsherDebugTailTimer = null;
  var torsherDebugAutoFlushTimer = null;
  var serverDebugLoggingEnabled = false;
  var serverDebugLoggingExpiresAt = 0;
  var debugTraceMemState = null; // in-memory authoritative state synced with Lampa.Storage/localStorage

  function debugStorageGet(key, defVal) {
    try {
      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
        var v = Lampa.Storage.get(key, '__RU_UNSET__');
        if (v !== '__RU_UNSET__' && v !== undefined && v !== null && v !== '') return v;
      }
    } catch (e1) {}
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
        var lv = localStorage.getItem(key);
        if (lv !== null && lv !== undefined && lv !== '') return lv;
      }
    } catch (e2) {}
    return defVal;
  }

  function debugStorageSet(key, val) {
    try {
      safeStorageSet(key, val);
    } catch (e1) {}
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
        localStorage.setItem(key, String(val));
      }
    } catch (e2) {}
  }

  function sanitizeDebugStr(val) {
    var s = String(val == null ? '' : val);
    if (!s) return '';
    s = s.replace(/(Bearer\s+)[A-Za-z0-9._\-~+/=]+/gi, '$1[MASKED]');
    s = s.replace(/((?:token|api_?key|password|secret|x-sync-key|sync_?key)["'\s:=]+)([A-Za-z0-9._\-~+/]{6,})/gi, '$1[MASKED]');
    s = s.replace(/\bidb_[A-Za-z0-9_\-]{6,}\b/gi, 'idb_[MASKED]');
    return s.length > 800 ? s.slice(0, 800) + '…' : s;
  }

  function isDebugTraceEnabled() {
    try {
      var isOn = false;
      var until = 0;
      if (debugTraceMemState !== null) {
        isOn = !!debugTraceMemState.on;
        until = Number(debugTraceMemState.until) || 0;
      } else {
        var raw = debugStorageGet(DEBUG_TRACE_ENABLED_KEY, '0');
        var rawStr = String(raw == null ? '' : raw).toLowerCase();
        isOn = (raw === true || raw === 1 || rawStr === '1' || rawStr === 'true');
        until = Number(debugStorageGet(DEBUG_TRACE_UNTIL_KEY, 0)) || 0;
      }
      if (!isOn) return false;
      if (until > 0 && Date.now() >= until) {
        debugTraceMemState = { on: false, until: 0 };
        debugStorageSet(DEBUG_TRACE_ENABLED_KEY, '0');
        debugStorageSet(DEBUG_TRACE_UNTIL_KEY, '0');
        stopDebugAutoFlushTimer();
        return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function getDebugTraceRemainingMs() {
    if (!isDebugTraceEnabled()) return 0;
    var until = (debugTraceMemState && debugTraceMemState.until) ? Number(debugTraceMemState.until) : (Number(debugStorageGet(DEBUG_TRACE_UNTIL_KEY, 0)) || 0);
    return until > 0 ? Math.max(0, until - Date.now()) : 0;
  }

  function fmtDebugRemaining(ms) {
    var mins = Math.max(0, Math.floor((Number(ms) || 0) / 60000));
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return h + 'ч ' + m + 'м';
  }

  function setServerDebugGateState(enabled, expiresAt) {
    serverDebugLoggingEnabled = !!enabled;
    serverDebugLoggingExpiresAt = serverDebugLoggingEnabled ? (Number(expiresAt) || 0) : 0;
    if (serverDebugLoggingEnabled && isDebugTraceEnabled()) {
      startDebugAutoFlushTimer();
    } else if (!serverDebugLoggingEnabled) {
      stopDebugAutoFlushTimer();
    }
  }

  function getDebugSessionPassport() {
    var ua = '';
    var scr = '';
    try { ua = String(navigator && navigator.userAgent || '').slice(0, 180); } catch (eU) {}
    try { scr = (window.innerWidth || 0) + 'x' + (window.innerHeight || 0); } catch (eS) {}
    var plat = 'Browser';
    try {
      if (typeof isWebOsDevice === 'function' && isWebOsDevice()) plat = 'LG WebOS';
      else if (typeof isTizenDevice === 'function' && isTizenDevice()) plat = 'Samsung Tizen';
      else if (typeof isAndroidTvDevice === 'function' && isAndroidTvDevice()) plat = 'Android TV';
      else if (/Android/i.test(ua)) plat = 'Android';
    } catch (eP) {}
    return {
      pluginVer: PLUGIN_VER,
      verNum: PLUGIN_VER_NUM,
      platform: plat,
      screen: scr,
      ua: sanitizeDebugStr(ua),
      settings: {
        hide_watched: debugStorageGet(PLUGIN_ID + '_hide_watched', 'true'),
        hide_watching: debugStorageGet(PLUGIN_ID + '_hide_watching', 'true'),
        hide_favorites: debugStorageGet(PLUGIN_ID + '_hide_favorites', 'true'),
        watching_click_mode: debugStorageGet(PLUGIN_ID + '_watching_click_mode', 'instant'),
        disable_all_timers: debugStorageGet(PLUGIN_ID + '_disable_all_timers', 'true'),
        force_builtin_player: debugStorageGet(PLUGIN_ID + '_force_builtin_player', 'false')
      }
    };
  }

  function saveDebugTailDebounced() {
    if (torsherDebugTailTimer) return;
    torsherDebugTailTimer = setTimeout(function () {
      torsherDebugTailTimer = null;
      try {
        var tail = torsherDebugTrace.slice(-DEBUG_TRACE_MAX_TAIL);
        safeStorageSet(DEBUG_TRACE_TAIL_KEY, JSON.stringify(tail));
      } catch (e) {}
    }, 5000);
  }

  function debugTrace(cat, msg, data) {
    if (!isDebugTraceEnabled()) return;
    try {
      var now = Date.now();
      var dataClean = '';
      if (data !== undefined && data !== null && data !== '') {
        try {
          dataClean = sanitizeDebugStr(typeof data === 'string' ? data : JSON.stringify(data));
        } catch (eD) {
          dataClean = '';
        }
      }
      torsherDebugTrace.push({
        ts: now,
        iso: new Date(now).toISOString(),
        cat: String(cat || 'LOG').slice(0, 20),
        msg: sanitizeDebugStr(msg || ''),
        data: dataClean
      });
      if (torsherDebugTrace.length > DEBUG_TRACE_MAX_RAM) {
        var drop = torsherDebugTrace.length - DEBUG_TRACE_MAX_RAM;
        torsherDebugTrace.splice(0, drop);
        torsherDebugUnsentIdx = Math.max(0, torsherDebugUnsentIdx - drop);
      }
      saveDebugTailDebounced();
    } catch (e) {}
  }

  function installDebugGlobalErrorHooks() {
    try {
      if (typeof window === 'undefined' || window.__ru_debug_err_hooks_installed) return;
      window.__ru_debug_err_hooks_installed = true;
      window.addEventListener('error', function (ev) {
        if (!isDebugTraceEnabled()) return;
        debugTrace('JS_ERR', (ev && ev.message) || 'window.error', {
          file: ev && ev.filename ? String(ev.filename).slice(-60) : '',
          line: ev && ev.lineno || 0
        });
      });
      window.addEventListener('unhandledrejection', function (ev) {
        if (!isDebugTraceEnabled()) return;
        var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'unhandledrejection';
        debugTrace('PROMISE_ERR', reason);
      });
    } catch (e) {}
  }

  function startDebugAutoFlushTimer() {
    if (torsherDebugAutoFlushTimer) return;
    torsherDebugAutoFlushTimer = setInterval(function () {
      if (!isDebugTraceEnabled() || !serverDebugLoggingEnabled) {
        stopDebugAutoFlushTimer();
        return;
      }
      if (torsherDebugTrace.length > torsherDebugUnsentIdx && typeof sendDebugTraceBatchToServer === 'function') {
        sendDebugTraceBatchToServer(false);
      }
    }, 30000);
  }

  function stopDebugAutoFlushTimer() {
    if (torsherDebugAutoFlushTimer) {
      clearInterval(torsherDebugAutoFlushTimer);
      torsherDebugAutoFlushTimer = null;
    }
  }

  function setDebugTraceEnabled(on) {
    try {
      if (on) {
        var until = Date.now() + DEBUG_TRACE_TTL_MS;
        debugTraceMemState = { on: true, until: until };
        debugStorageSet(DEBUG_TRACE_ENABLED_KEY, '1');
        debugStorageSet(DEBUG_TRACE_UNTIL_KEY, String(until));
        installDebugGlobalErrorHooks();
        debugTrace('SYS', 'debug_trace_enabled_24h', getDebugSessionPassport());
        if (serverDebugLoggingEnabled) {
          startDebugAutoFlushTimer();
        } else if (typeof runServerBootstrap === 'function') {
          try { runServerBootstrap(); } catch (eBs) {}
        }
      } else {
        if (isDebugTraceEnabled()) debugTrace('SYS', 'debug_trace_disabled');
        debugTraceMemState = { on: false, until: 0 };
        debugStorageSet(DEBUG_TRACE_ENABLED_KEY, '0');
        debugStorageSet(DEBUG_TRACE_UNTIL_KEY, '0');
        stopDebugAutoFlushTimer();
      }
    } catch (e) {}
  }

  function formatDebugTraceText() {
    var p = getDebugSessionPassport();
    var lines = [
      '=== TORSHER CLIENT DEBUG LOG (' + PLUGIN_VER + ') ===',
      'Generated: ' + new Date().toISOString(),
      'Passport: ' + JSON.stringify(p),
      'Trace Entries: ' + torsherDebugTrace.length + ' | Diag Errors: ' + torsherDiagLog.length,
      ''
    ];
    for (var i = 0; i < torsherDebugTrace.length; i++) {
      var e = torsherDebugTrace[i];
      lines.push('[' + (e.iso || e.ts) + '] [' + e.cat + '] ' + e.msg + (e.data ? (' ' + e.data) : ''));
    }
    if (torsherDiagLog.length) {
      lines.push('', '--- DIAG ERRORS (' + torsherDiagLog.length + ') ---');
      for (var j = 0; j < torsherDiagLog.length; j++) {
        var d = torsherDiagLog[j];
        lines.push('[' + d.ts + '] [' + d.level + '] ' + d.ctx + ': ' + d.msg);
      }
    }
    return lines.join('\n');
  }

  function downloadOrCopyDebugTraceFile() {
    var txt = formatDebugTraceText();
    try {
      if (typeof Blob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof document !== 'undefined' && !(typeof isAndroidTvDevice === 'function' && isAndroidTvDevice()) && !(typeof isWebOsDevice === 'function' && isWebOsDevice())) {
        var blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'torsher_debug_' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.txt';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (eR) {}
        }, 500);
        noty('Файл отладочного лога сохранён (.txt)');
        return;
      }
    } catch (eDl) {}
    if (typeof copyTextToClipboardSafe === 'function') copyTextToClipboardSafe(txt);
    noty('Подробный лог скопирован в буфер обмена');
  }

  // Restore emergency tail on startup if debug trace was already enabled before reload
  try {
    if (isDebugTraceEnabled()) {
      var rawTail = debugStorageGet(DEBUG_TRACE_TAIL_KEY, '');
      if (rawTail && typeof rawTail === 'string') {
        var parsedTail = JSON.parse(rawTail);
        if (Array.isArray(parsedTail)) {
          torsherDebugTrace = parsedTail.slice(-DEBUG_TRACE_MAX_TAIL);
          torsherDebugUnsentIdx = torsherDebugTrace.length;
        }
      }
      installDebugGlobalErrorHooks();
      debugTrace('SYS', 'plugin_boot', getDebugSessionPassport());
    }
  } catch (eDbgBoot) {}

  var _lastDiagBootstrapAt = 0;
  function openDiagnosticsMenu() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      if (typeof runServerBootstrap === 'function' && (Date.now() - _lastDiagBootstrapAt) > 5000) {
        _lastDiagBootstrapAt = Date.now();
        try { runServerBootstrap(); } catch (eDb) {}
      }
      var dbgOn = isDebugTraceEnabled();
      var dbgRem = dbgOn ? fmtDebugRemaining(getDebugTraceRemainingMs()) : '';
      var srvGateLabel = serverDebugLoggingEnabled ? 'Сервер: приём ВКЛ' : 'Сервер: приём ВЫКЛ (включите в админке)';
      var items = [
        {
          title: dbgOn ? ('🪲 Подробное логирование: ВКЛ (' + dbgRem + ')') : '🪲 Подробное логирование: ВЫКЛ',
          subtitle: dbgOn ? (srvGateLabel + ' · автовыключение через 24ч') : ('По умолчанию выключено · ' + srvGateLabel),
          action: 'toggle_debug_trace'
        },
        {
          title: '📤 Отправить лог на сервер (' + torsherDebugTrace.length + ')',
          subtitle: serverDebugLoggingEnabled ? 'Сохранить подробный лог на Sync-сервер (Synology)' : 'Проверить статус сервера и отправить лог (если включено в админке)',
          action: 'upload_debug_trace'
        },
        {
          title: '💾 Сохранить / скопировать подробный лог (' + torsherDebugTrace.length + ')',
          subtitle: 'Скачать .txt на Android или скопировать в буфер обмена',
          action: 'export_debug_trace'
        },
        {
          title: '🚦 Статус системы (светофор)',
          subtitle: 'Проверить пинг Sync-сервера, TorrServer и парсера',
          action: 'traffic_light'
        },
        {
          title: '⚡ Профилировщик фризов (>80 мс: ' + torsherPerfStats.longTasks + ')',
          subtitle: formatPerfStatsSummary(),
          action: 'freeze_profiler'
        },
        {
          title: '📋 Скопировать лог (' + torsherDiagLog.length + ')',
          subtitle: 'Скопировать последние ошибки и события в буфер обмена',
          action: 'copy'
        },
        {
          title: '🧹 Очистить лог',
          subtitle: 'Сбросить текущий буфер диагностики',
          action: 'clear'
        }
      ];
      if (!torsherDiagLog.length) {
        items.push({
          title: '✅ Ошибок не зафиксировано',
          subtitle: 'Версия ' + PLUGIN_VER + ' работает штатно',
          action: 'noop'
        });
      } else {
        var shown = Math.min(20, torsherDiagLog.length);
        for (var i = torsherDiagLog.length - 1; i >= torsherDiagLog.length - shown; i--) {
          var row = torsherDiagLog[i];
          items.push({
            title: '[' + row.ts + '] ' + row.ctx,
            subtitle: row.msg || row.level,
            action: 'noop'
          });
        }
      }
      Lampa.Select.show({
        title: 'Диагностика Торшера ' + PLUGIN_VER,
        _ru_custom_select: true,
        items: items,
        onSelect: function (a) {
          if (!a) return;
          if (a.action === 'toggle_debug_trace') {
            var nextOn = !isDebugTraceEnabled();
            setDebugTraceEnabled(nextOn);
            noty(nextOn ? 'Подробное логирование включено на 24 часа' : 'Подробное логирование выключено');
            openDiagnosticsMenu();
            return;
          } else if (a.action === 'upload_debug_trace') {
            if (typeof sendDebugTraceBatchToServer === 'function') {
              sendDebugTraceBatchToServer(true, function (ok, reason, count) {
                if (ok) noty('Отправлено на сервер событий: ' + (count || 0));
                else if (reason === 'server_disabled') noty('Логирование на сервере выключено — включите его в веб-админке');
                else noty('Не удалось отправить лог на сервер');
                openDiagnosticsMenu();
              });
            } else {
              noty('Сервер синхронизации не подключён');
            }
            return;
          } else if (a.action === 'export_debug_trace') {
            downloadOrCopyDebugTraceFile();
            return;
          } else if (a.action === 'freeze_profiler') {
            openFreezeProfilerModal(openDiagnosticsMenu);
            return;
          } else if (a.action === 'traffic_light') {
            if (typeof openSystemTrafficLightModal === 'function') {
              openSystemTrafficLightModal(openDiagnosticsMenu);
              return;
            }
          } else if (a.action === 'copy') {
            if (typeof copyTextToClipboardSafe === 'function') copyTextToClipboardSafe(getDiagLogText());
            noty('Лог диагностики скопирован');
          } else if (a.action === 'clear') {
            torsherDiagLog = [];
            torsherDebugTrace = [];
            torsherDebugUnsentIdx = 0;
            saveDiagLogToStorage();
            try { debugStorageSet(DEBUG_TRACE_TAIL_KEY, '[]'); } catch (eClr) {}
            noty('Логи диагностики и отладки очищены');
            openDiagnosticsMenu();
            return;
          }
          backToController('settings_component');
        },
        onBack: function () {
          backToController('settings_component');
        }
      });
    } catch (e) {
      logWarn('openDiagnosticsMenu', e);
    }
  }

  function logWarn(ctx, err) {
    try {
      pushDiagEntry('WARN', ctx, err);
      if (isDebugTraceEnabled()) debugTrace('WARN', String(ctx || ''), err && err.message ? err.message : String(err || ''));
      if (window.console && typeof console.warn === 'function') {
        console.warn('[torsher ' + PLUGIN_VER + '] ' + ctx + ':', err);
      }
    } catch (e) {}
  }

  // Дедуплицированное логирование тихих ошибок (не чаще 1 раза в 30 сек на тег — в буфер диагностики без спама в консоль)
  var silentErrorDedupMap = {};
  var SILENT_ERROR_DEDUP_MS = 30000;
  function logSilentError(tag, err) {
    try {
      var key = String(tag || 'silent');
      var now = Date.now();
      if (silentErrorDedupMap[key] && (now - silentErrorDedupMap[key]) < SILENT_ERROR_DEDUP_MS) {
        return false;
      }
      silentErrorDedupMap[key] = now;
      pushDiagEntry('WARN', 'silent:' + key, err);
      return true;
    } catch (e) {
      return false;
    }
  }

  // Очистка некритичных кэшей при переполнении localStorage (QuotaExceededError на старых Android TV / WebView)
  function evictNonCriticalCaches() {
    var evicted = 0;
    var nonCriticalKeys = [
      PLUGIN_ID + '_srv_mod_help_tv',
      PLUGIN_ID + '_srv_mod_avatars_pack',
      PLUGIN_ID + '_srv_mod_config_presets',
      PLUGIN_ID + '_tv_next_ep',
      PLUGIN_ID + '_tv_updates',
      PLUGIN_ID + '_diag_log',
      PLUGIN_ID + '_debug_trace_tail'
    ];
    for (var i = 0; i < nonCriticalKeys.length; i++) {
      try {
        if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
          Lampa.Storage.set(nonCriticalKeys[i], '');
          evicted++;
        }
      } catch (e1) {}
      try {
        if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.removeItem === 'function') {
          localStorage.removeItem(nonCriticalKeys[i]);
        }
      } catch (e2) {}
    }
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.length === 'number') {
        var prefixes = [
          PLUGIN_ID + '_srv_mod_',
          PLUGIN_ID + '_tmdb_cache_',
          PLUGIN_ID + '_poster_cache_',
          PLUGIN_ID + '_rec_cache_'
        ];
        var toRemove = [];
        for (var j = 0; j < localStorage.length; j++) {
          var k = localStorage.key(j);
          if (!k) continue;
          for (var p = 0; p < prefixes.length; p++) {
            if (k.indexOf(prefixes[p]) === 0) {
              toRemove.push(k);
              break;
            }
          }
        }
        for (var r = 0; r < toRemove.length; r++) {
          try { localStorage.removeItem(toRemove[r]); evicted++; } catch (e3) {}
        }
      }
    } catch (e4) {}
    return evicted;
  }

  function isStorageQuotaError(err) {
    if (!err) return false;
    try {
      var name = String(err.name || '');
      var msg = String(err.message || err || '').toLowerCase();
      var code = Number(err.code || 0);
      if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return true;
      if (code === 22 || code === 1014) return true;
      if (msg.indexOf('quota') !== -1 || msg.indexOf('exceeded') !== -1 || msg.indexOf('storage full') !== -1) return true;
    } catch (e) {}
    return false;
  }

  // Безопасная запись в Lampa.Storage с автоматическим восстановлением после QuotaExceededError
  function safeStorageSet(key, val) {
    try {
      if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
        Lampa.Storage.set(key, val);
        return true;
      }
      return false;
    } catch (e) {
      if (isStorageQuotaError(e)) {
        try {
          evictNonCriticalCaches();
          if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
            Lampa.Storage.set(key, val);
            logSilentError('storage:quota_recovered:' + key, e);
            return true;
          }
        } catch (e2) {
          logWarn('safeStorageSet:retry:' + key, e2);
          return false;
        }
      }
      logSilentError('safeStorageSet:' + key, e);
      return false;
    }
  }

  // Единая идемпотентная обёртка методов Lampa API (защита от двойного патча и аварийный откат к оригиналу)
  function wrapLampaApi(target, methodName, hookId, wrapperFactory, compatFlags) {
    try {
      if (!target || typeof target[methodName] !== 'function' || typeof wrapperFactory !== 'function') return false;
      var cur = target[methodName];
      var reg = (cur._ruHookRegistry && typeof cur._ruHookRegistry === 'object') ? cur._ruHookRegistry : null;
      if (reg && reg[hookId] && reg[hookId] >= PLUGIN_VER_NUM) return false;

      var origProp = (compatFlags && compatFlags._origProp) ? String(compatFlags._origProp) : '';
      var orig = (origProp && typeof cur[origProp] === 'function') ? cur[origProp] : cur;
      var innerHandler = wrapperFactory(orig);
      if (typeof innerHandler !== 'function') return false;

      var wrapped = function () {
        try {
          return innerHandler.apply(this, arguments);
        } catch (hookErr) {
          logSilentError('hook:' + hookId, hookErr);
          return orig.apply(this, arguments);
        }
      };

      var nextReg = {};
      if (reg) {
        for (var rk in reg) {
          if (Object.prototype.hasOwnProperty.call(reg, rk)) nextReg[rk] = reg[rk];
        }
      }
      nextReg[hookId] = PLUGIN_VER_NUM;
      wrapped._ruHookRegistry = nextReg;
      wrapped._ruHookOrig = orig;
      if (origProp) wrapped[origProp] = orig;

      var preserveKeys = [
        '_ruWatchingPatched', '_ruWatchingPatchedVer', '_ruWatchingOriginal',
        '_ruStartGuardVer', '_ruStartGuardOrig', '_ruExitSwitcherVer',
        '_ruGridMenuPatched', '_ruGridMenuPatchedVer', '_ruGridMenuOriginal',
        '_ruSettingsGuarded'
      ];
      for (var pi = 0; pi < preserveKeys.length; pi++) {
        var pk = preserveKeys[pi];
        if (cur[pk] !== undefined && wrapped[pk] === undefined) wrapped[pk] = cur[pk];
      }
      if (compatFlags && typeof compatFlags === 'object') {
        for (var fk in compatFlags) {
          if (Object.prototype.hasOwnProperty.call(compatFlags, fk) && fk !== '_origProp') {
            wrapped[fk] = compatFlags[fk];
          }
        }
      }
      target[methodName] = wrapped;
      return true;
    } catch (e) {
      logWarn('wrapLampaApi:' + hookId, e);
      return false;
    }
  }

  function arraysEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function mapLegacyRowId(id) {
    return LEGACY_ROW_ID_MAP[id] || id;
  }

  function getTorsherIconMap() {
    var innerEye =
      '<path class="ru-ico-blue" d="M7.2 8.2s2.1-2.8 4.8-2.8 4.8 2.8 4.8 2.8-2.1 2.8-4.8 2.8-4.8-2.8-4.8-2.8z" fill="none" stroke="#38bdf8" stroke-width="1.7"/>' +
      '<circle class="ru-ico-blue-fill" cx="12" cy="8.2" r="1.35" fill="#38bdf8" stroke="none"/>';
    var innerFriends =
      '<circle class="ru-ico-purple-fill" cx="10.1" cy="6.6" r="1.35" fill="#a855f7" stroke="none"/>' +
      '<path class="ru-ico-purple" d="M7.5 11.2c.3-1.5 1.3-2.3 2.6-2.3s2.3.8 2.6 2.3" fill="none" stroke="#a855f7" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle class="ru-ico-purple-fill" cx="14.5" cy="7.1" r="1.1" fill="#a855f7" stroke="none"/>' +
      '<path class="ru-ico-purple" d="M13.5 9.1c1.1.1 2 .8 2.3 2.1" fill="none" stroke="#a855f7" stroke-width="1.4" stroke-linecap="round"/>';
    var innerFavStar =
      '<polygon class="ru-ico-gold" points="12,4.5 13.1,7.1 15.9,7.3 13.7,9.1 14.4,11.8 12,10.3 9.6,11.8 10.3,9.1 8.1,7.3 10.9,7.1" fill="#f5c518" stroke="#f5c518" stroke-width="0.6"/>';
    var innerCheck =
      '<polyline class="ru-ico-green" points="8.3,8.3 10.9,10.9 15.8,5.7" fill="none" stroke="#46d369" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>';
    var innerRedCross =
      '<line class="ru-ico-red" x1="8.7" y1="5.7" x2="15.3" y2="11.1" fill="none" stroke="#ef4444" stroke-width="2.1" stroke-linecap="round"/>' +
      '<line class="ru-ico-red" x1="15.3" y1="5.7" x2="8.7" y2="11.1" fill="none" stroke="#ef4444" stroke-width="2.1" stroke-linecap="round"/>';
    var innerPlay =
      '<polygon points="10.1,5.2 15.7,8.2 10.1,11.2" fill="currentColor" stroke="none"/>';
    var innerFilm =
      '<rect x="8.1" y="5.5" width="7.8" height="5.4" rx="0.9" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
      '<line x1="10.1" y1="5.5" x2="10.1" y2="10.9" stroke="currentColor" stroke-width="1.1"/>' +
      '<line x1="13.9" y1="5.5" x2="13.9" y2="10.9" stroke="currentColor" stroke-width="1.1"/>';
    var innerTv =
      '<rect x="8.2" y="6.1" width="7.6" height="4.9" rx="0.9" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
      '<polyline points="10.2,4.4 12,6.1 13.8,4.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>';
    // Вариант Б: чёткие векторные монограммы RU / KR / JP внутри абажура
    var innerRU =
      '<path d="M8.0 10.8V5.6h2.0a1.3 1.3 0 0 1 0 2.6H8.0M9.4 8.2l1.6 2.6" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M12.9 5.6v3.4a1.65 1.65 0 0 0 3.3 0V5.6" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>';
    var innerGlobe =
      '<circle cx="12" cy="8.2" r="3.3" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
      '<line x1="8.8" y1="8.2" x2="15.2" y2="8.2" stroke="currentColor" stroke-width="1.2"/>' +
      '<ellipse cx="12" cy="8.2" rx="1.5" ry="3.2" fill="none" stroke="currentColor" stroke-width="1.2"/>';
    var innerTR =
      '<path d="M7.6 5.6h4.2M9.7 5.6v5.2" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M12.8 10.8V5.6h2.0a1.3 1.3 0 0 1 0 2.6h-2.0M14.2 8.2l1.6 2.6" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>';
    var innerMore =
      '<circle cx="8.8" cy="8.2" r="1.05" fill="currentColor" stroke="none"/>' +
      '<circle cx="12" cy="8.2" r="1.05" fill="currentColor" stroke="none"/>' +
      '<circle cx="15.2" cy="8.2" r="1.05" fill="currentColor" stroke="none"/>';
    var innerKR =
      '<path d="M7.8 5.6v5.2M10.9 5.6L8.2 8.2l2.8 2.6" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M12.8 10.8V5.6h2.0a1.3 1.3 0 0 1 0 2.6h-2.0M14.2 8.2l1.6 2.6" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>';
    var innerCartoons =
      '<polygon points="12,4.8 13.0,7.1 15.5,7.3 13.6,8.9 14.2,11.2 12,9.9 9.8,11.2 10.4,8.9 8.5,7.3 11.0,7.1" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/>';
    var innerJP =
      '<path d="M10.7 5.6v3.6a1.5 1.5 0 0 1-3.0 0" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M13.0 10.8V5.6h2.0a1.4 1.4 0 0 1 0 2.8h-2.0" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>';
    var innerMic =
      '<rect x="10.4" y="4.9" width="3.2" height="4.6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
      '<path d="M8.8 8.4a3.2 3.2 0 0 0 6.4 0" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>';
    var innerHome =
      '<path d="M8.4 8.5L12 5.4l3.6 3.1v2.4H8.4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>';

    // Крупные цветные иконки верхнего блока витрин (до списков)
    var catCombo = makeCategoryIcon(
      '<rect x="3" y="3" width="9.5" height="9.5" rx="2.6" style="fill:#facc15 !important;stroke:none !important"/>' +
      '<rect x="15.5" y="3" width="9.5" height="9.5" rx="2.6" style="fill:#f97316 !important;stroke:none !important"/>' +
      '<rect x="3" y="15.5" width="9.5" height="9.5" rx="2.6" style="fill:#38bdf8 !important;stroke:none !important"/>' +
      '<polygon points="20.25,15 21.7,18.6 25.4,20.25 21.7,21.9 20.25,25.5 18.8,21.9 15.1,20.25 18.8,18.6" style="fill:#fde047 !important;stroke:none !important"/>'
    );
    var catMovies = makeCategoryIcon(
      '<rect x="3" y="10.5" width="22" height="14" rx="2.8" style="fill:#f59e0b !important;stroke:none !important"/>' +
      '<path d="M3.5 10.5L23.5 4.5l1.3 4.2-20 6z" style="fill:#fde68a !important;stroke:none !important"/>' +
      '<path d="M7 9.4l2.4-4.2M12.8 7.7l2.4-4.2M18.6 6l2.2-3.8" style="fill:none !important;stroke:#1e293b !important;stroke-width:2 !important;stroke-linecap:round !important"/>' +
      '<polygon points="11.5,14.2 18.2,17.5 11.5,20.8" style="fill:#1e293b !important;stroke:none !important"/>'
    );
    var catTv = makeCategoryIcon(
      '<path d="M9.5 4L14 8.2L18.5 4" style="fill:none !important;stroke:#7dd3fc !important;stroke-width:2.1 !important;stroke-linecap:round !important;stroke-linejoin:round !important"/>' +
      '<rect x="3" y="8" width="22" height="16" rx="3.4" style="fill:#2563eb !important;stroke:#38bdf8 !important;stroke-width:1.4 !important"/>' +
      '<polygon points="11.6,12.2 18.5,16 11.6,19.8" style="fill:#f8fafc !important;stroke:none !important"/>'
    );
    var catCartoons = makeCategoryIcon(
      '<polygon points="14,2.5 17.5,9.6 25.3,10.7 19.6,16.2 21,24 14,20.2 7,24 8.4,16.2 2.7,10.7 10.5,9.6" style="fill:#fb923c !important;stroke:#fde047 !important;stroke-width:1.4 !important;stroke-linejoin:round !important"/>' +
      '<circle cx="11.4" cy="13.2" r="1.35" style="fill:#1e293b !important;stroke:none !important"/>' +
      '<circle cx="16.6" cy="13.2" r="1.35" style="fill:#1e293b !important;stroke:none !important"/>' +
      '<path d="M11.4 16.3c1.2 1.4 4 1.4 5.2 0" style="fill:none !important;stroke:#1e293b !important;stroke-width:1.5 !important;stroke-linecap:round !important"/>'
    );
    var catRu = makeCategoryIcon(
      '<rect x="2.2" y="6.5" width="23.6" height="17" rx="2.4" style="fill:#111827 !important;stroke:#eab308 !important;stroke-width:1.7 !important"/>' +
      '<rect x="3.8" y="8.8" width="2.1" height="2.6" rx="0.5" style="fill:#facc15 !important;stroke:none !important"/>' +
      '<rect x="3.8" y="13.7" width="2.1" height="2.6" rx="0.5" style="fill:#facc15 !important;stroke:none !important"/>' +
      '<rect x="3.8" y="18.6" width="2.1" height="2.6" rx="0.5" style="fill:#facc15 !important;stroke:none !important"/>' +
      '<rect x="22.1" y="8.8" width="2.1" height="2.6" rx="0.5" style="fill:#facc15 !important;stroke:none !important"/>' +
      '<rect x="22.1" y="13.7" width="2.1" height="2.6" rx="0.5" style="fill:#facc15 !important;stroke:none !important"/>' +
      '<rect x="22.1" y="18.6" width="2.1" height="2.6" rx="0.5" style="fill:#facc15 !important;stroke:none !important"/>' +
      '<polygon points="14,5.4 16.3,11.6 11.7,11.6" style="fill:#d97706 !important;stroke:none !important"/>' +
      '<rect x="10.4" y="11.4" width="7.2" height="12.2" rx="0.8" style="fill:#b91c1c !important;stroke:#fde68a !important;stroke-width:0.8 !important"/>' +
      '<rect x="9.1" y="17.8" width="9.8" height="5.8" rx="0.8" style="fill:#991b1b !important;stroke:#fde68a !important;stroke-width:0.8 !important"/>' +
      '<circle cx="14" cy="14.5" r="2.15" style="fill:#0f172a !important;stroke:#facc15 !important;stroke-width:1.1 !important"/>' +
      '<path d="M14 14.5V13.3M14 14.5l1 0.6" style="fill:none !important;stroke:#fde047 !important;stroke-width:0.9 !important;stroke-linecap:round !important"/>' +
      '<polygon points="14,1.2 14.9,3.2 17,3.4 15.4,4.8 15.9,6.8 14,5.7 12.1,6.8 12.6,4.8 11,3.4 13.1,3.2" style="fill:#fde047 !important;stroke:none !important"/>'
    );
    var catWorld = makeCategoryIcon(
      '<circle cx="14" cy="14" r="10.8" style="fill:#0284c7 !important;stroke:#38bdf8 !important;stroke-width:1.4 !important"/>' +
      '<ellipse cx="14" cy="14" rx="5.2" ry="10.5" style="fill:none !important;stroke:#bae6fd !important;stroke-width:1.5 !important"/>' +
      '<line x1="3.4" y1="14" x2="24.6" y2="14" style="stroke:#bae6fd !important;stroke-width:1.5 !important"/>' +
      '<path d="M5.6 8.8c2.6 1.2 14.2 1.2 16.8 0M5.6 19.2c2.6-1.2 14.2-1.2 16.8 0" style="fill:none !important;stroke:#7dd3fc !important;stroke-width:1.3 !important"/>'
    );
    var catShows = makeCategoryIcon(
      '<rect x="10" y="3.2" width="8" height="12.2" rx="4" style="fill:#e879f9 !important;stroke:#f5d0fe !important;stroke-width:1.3 !important"/>' +
      '<path d="M6.5 12.5a7.5 7.5 0 0 0 15 0" style="fill:none !important;stroke:#c084fc !important;stroke-width:2.1 !important;stroke-linecap:round !important"/>' +
      '<line x1="14" y1="20" x2="14" y2="24.5" style="stroke:#c084fc !important;stroke-width:2.1 !important;stroke-linecap:round !important"/>' +
      '<line x1="9.5" y1="24.5" x2="18.5" y2="24.5" style="stroke:#e879f9 !important;stroke-width:2.2 !important;stroke-linecap:round !important"/>'
    );
    // Восток и Азия: красный полумесяц + чёрно-белый символ инь-ян
    var catEastAsia = makeCategoryIcon(
      // Красный полумесяц слева
      '<path d="M13.8 4.6 A9.6 9.6 0 1 0 13.8 23.4 A9.7 9.7 0 0 1 13.8 4.6 Z" style="fill:#ef4444 !important;stroke:#fca5a5 !important;stroke-width:0.7 !important"/>' +
      // Чёрно-белый символ инь-ян справа
      '<circle cx="17.8" cy="14" r="7.2" style="fill:#f8fafc !important;stroke:#cbd5e1 !important;stroke-width:1.0 !important"/>' +
      '<path d="M17.8 6.8 A7.2 7.2 0 0 1 17.8 21.2 A3.6 3.6 0 0 1 17.8 14 A3.6 3.6 0 0 0 17.8 6.8 Z" style="fill:#0f172a !important;stroke:none !important"/>' +
      '<circle cx="17.8" cy="10.4" r="1.35" style="fill:#0f172a !important;stroke:none !important"/>' +
      '<circle cx="17.8" cy="17.6" r="1.35" style="fill:#f8fafc !important;stroke:none !important"/>'
    );
    var catTr = makeCategoryIcon(
      '<circle cx="14" cy="14" r="10.8" style="fill:#e11d48 !important;stroke:#fda4af !important;stroke-width:1.3 !important"/>' +
      '<path d="M15.8 8.4a5.8 5.8 0 1 0 0 11.2a4.6 4.6 0 1 1 0-11.2z" style="fill:#ffffff !important;stroke:none !important"/>' +
      '<polygon points="18.8,11.6 19.6,13.4 21.5,13.6 20,14.9 20.4,16.8 18.8,15.8 17.2,16.8 17.6,14.9 16.1,13.6 18,13.4" style="fill:#ffffff !important;stroke:none !important"/>'
    );
    var catKr = makeCategoryIcon(
      '<circle cx="14" cy="14" r="10.8" style="fill:#f8fafc !important;stroke:#94a3b8 !important;stroke-width:1.3 !important"/>' +
      '<path d="M8.2 14a5.8 5.8 0 0 1 11.6 0z" style="fill:#ef4444 !important;stroke:none !important"/>' +
      '<path d="M19.8 14a5.8 5.8 0 0 1-11.6 0z" style="fill:#2563eb !important;stroke:none !important"/>' +
      '<circle cx="11.1" cy="14" r="2.9" style="fill:#ef4444 !important;stroke:none !important"/>' +
      '<circle cx="16.9" cy="14" r="2.9" style="fill:#2563eb !important;stroke:none !important"/>'
    );
    var catIn = makeCategoryIcon(
      '<circle cx="14" cy="14" r="10.8" style="fill:#f8fafc !important;stroke:#94a3b8 !important;stroke-width:1.3 !important"/>' +
      '<path d="M4.3 9.8a10.6 10.6 0 0 1 19.4 0z" style="fill:#f97316 !important;stroke:none !important"/>' +
      '<path d="M23.7 18.2a10.6 10.6 0 0 1-19.4 0z" style="fill:#16a34a !important;stroke:none !important"/>' +
      '<circle cx="14" cy="14" r="2.7" style="fill:none !important;stroke:#1d4ed8 !important;stroke-width:1.4 !important"/>' +
      '<circle cx="14" cy="14" r="0.9" style="fill:#1d4ed8 !important;stroke:none !important"/>'
    );
    var catAnime = makeCategoryIcon(
      '<circle cx="14" cy="8.2" r="4.1" style="fill:#f472b6 !important;stroke:none !important"/>' +
      '<circle cx="19.5" cy="12.2" r="4.1" style="fill:#f472b6 !important;stroke:none !important"/>' +
      '<circle cx="17.4" cy="18.6" r="4.1" style="fill:#f472b6 !important;stroke:none !important"/>' +
      '<circle cx="10.6" cy="18.6" r="4.1" style="fill:#f472b6 !important;stroke:none !important"/>' +
      '<circle cx="8.5" cy="12.2" r="4.1" style="fill:#f472b6 !important;stroke:none !important"/>' +
      '<circle cx="14" cy="14" r="3.1" style="fill:#fde047 !important;stroke:none !important"/>'
    );

    return {
      watching: makeTorsherIcon(innerEye),
      friends: makeTorsherIcon(innerFriends),
      favorites: makeTorsherIcon(innerFavStar),
      watched: makeTorsherIcon(innerCheck),
      hidden: makeTorsherIcon(innerRedCross),
      combo: catCombo,
      all_movies: catMovies,
      all_tv: catTv,
      ru: catRu,
      world: catWorld,
      east_asia: catEastAsia,
      tr: catTr,
      kr: catKr,
      in: catIn,
      cartoons: catCartoons,
      anime: catAnime,
      shows: catShows,
      standard: makeTorsherIcon(innerHome),
      more: makeTorsherIcon(innerMore)
    };
  }

  function makeCategoryIcon(innerSvg) {
    return '<svg class="ru-cat-svg" viewBox="0 0 28 28" fill="none">' + (innerSvg || '') + '</svg>';
  }

  function makeTorsherIcon(innerSvg) {
    return (
      '<svg class="ru-torsher-svg" viewBox="0 0 24 24" fill="none">' +
        '<path d="M5.2 2.8h13.6L21.4 13.4H2.6L5.2 2.8z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>' +
        (innerSvg || '') +
        '<line x1="12" y1="13.4" x2="12" y2="20.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '<line x1="6.8" y1="20.6" x2="17.2" y2="20.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  function injectStyles() {
    try {
      var styleId = PLUGIN_ID + '_styles';
      var existing = document.getElementById(styleId);
      if (existing && existing.getAttribute('data-ru-ver') === PLUGIN_VER) return;
      var style = existing || document.createElement('style');
      style.id = styleId;
      style.setAttribute('data-ru-ver', PLUGIN_VER);
      style.textContent =
        '.full-start__button.button--book, .full-start-new__buttons .button--book, .full-start__buttons .button--book {' +
          'display: none !important; pointer-events: none !important;' +
        '}' +
        '.menu__item[data-action="favorite"], .menu__item[data-action="bookmarks"] {' +
          'display: none !important;' +
        '}' +
        '.ru-settings-hidden { display: none !important; }' +
        '.button--ru-watching.ru-is-active {' +
          'background-color: rgba(56, 189, 248, 0.22) !important;' +
          'box-shadow: inset 0 0 0 1.5px rgba(56, 189, 248, 0.8) !important;' +
          'color: #38bdf8 !important;' +
        '}' +
        '.button--ru-watching.ru-is-active svg {' +
          'color: #38bdf8 !important;' +
          'stroke: #38bdf8 !important;' +
        '}' +
        '.button--ru-watching.ru-is-active.focus {' +
          'background-color: #ffffff !important;' +
          'box-shadow: inset 0 0 0 2px #0284c7 !important;' +
          'color: #0369a1 !important;' +
        '}' +
        '.button--ru-watching.ru-is-active.focus svg {' +
          'color: #0284c7 !important;' +
          'stroke: #0284c7 !important;' +
        '}' +
        '.button--ru-watched.ru-is-active {' +
          'background-color: rgba(70, 211, 105, 0.22) !important;' +
          'box-shadow: inset 0 0 0 1.5px rgba(70, 211, 105, 0.75) !important;' +
          'color: #46d369 !important;' +
        '}' +
        '.button--ru-watched.ru-is-active svg {' +
          'color: #46d369 !important;' +
          'stroke: #46d369 !important;' +
        '}' +
        '.button--ru-watched.ru-is-active.focus {' +
          'background-color: #ffffff !important;' +
          'box-shadow: inset 0 0 0 2px #24a148 !important;' +
          'color: #166534 !important;' +
        '}' +
        '.button--ru-watched.ru-is-active.focus svg {' +
          'color: #24a148 !important;' +
          'stroke: #24a148 !important;' +
        '}' +
        '.button--ru-favorite.ru-is-active {' +
          'background-color: rgba(245, 197, 24, 0.2) !important;' +
          'box-shadow: inset 0 0 0 1.5px rgba(245, 197, 24, 0.85) !important;' +
          'color: #f5c518 !important;' +
        '}' +
        '.button--ru-favorite.ru-is-active svg {' +
          'color: #f5c518 !important;' +
          'fill: #f5c518 !important;' +
          'stroke: #f5c518 !important;' +
        '}' +
        '.button--ru-favorite.ru-is-active.focus {' +
          'background-color: #ffffff !important;' +
          'box-shadow: inset 0 0 0 2px #d4a017 !important;' +
          'color: #7c5800 !important;' +
        '}' +
        '.button--ru-favorite.ru-is-active.focus svg {' +
          'color: #e5b100 !important;' +
          'fill: #e5b100 !important;' +
          'stroke: #e5b100 !important;' +
        '}' +
        '.button--ru-hidden.ru-is-active {' +
          'background-color: #dc2626 !important;' +
          'box-shadow: inset 0 0 0 1.5px #f87171 !important;' +
          'color: #ffffff !important;' +
        '}' +
        '.button--ru-hidden.ru-is-active svg, .button--ru-hidden.ru-is-active svg line, .button--ru-hidden.ru-is-active svg path, .button--ru-hidden.ru-is-active svg polyline {' +
          'color: #ffffff !important;' +
          'stroke: #ffffff !important;' +
        '}' +
        '.button--ru-hidden.ru-is-active.focus {' +
          'background-color: #ef4444 !important;' +
          'box-shadow: 0 0 0 2.5px #ffffff, inset 0 0 0 1px rgba(255, 255, 255, 0.35) !important;' +
          'color: #ffffff !important;' +
        '}' +
        '.button--ru-hidden.ru-is-active.focus svg, .button--ru-hidden.ru-is-active.focus svg line, .button--ru-hidden.ru-is-active.focus svg path, .button--ru-hidden.ru-is-active.focus svg polyline {' +
          'color: #ffffff !important;' +
          'stroke: #ffffff !important;' +
        '}' +
        'body.ru-hide-lampa-profile .head__action.open--profile { display: none !important; }' +
        '.settings-folder[data-component="' + PLUGIN_ID + '"] { display: none !important; }' +
        '.full-start-new__buttons .button--options, .full-start__buttons .button--options,' +
        '.full-start-new__buttons .button--reaction, .full-start__buttons .button--reaction,' +
        '.full-start-new__buttons .button--reactions, .full-start__buttons .button--reactions,' +
        '.full-start-new__buttons .button--subscribe, .full-start__buttons .button--subscribe,' +
        '.full-start-new__buttons .view--subscribe, .full-start__buttons .view--subscribe { display: none !important; }' +
        '.full-start-new__buttons > .full-start__button > span, .full-start__buttons > .full-start__button > span { display: none !important; }' +
        '.full-start-new__buttons > .full-start__button > svg, .full-start__buttons > .full-start__button > svg { margin: 0 !important; }' +
        '.full-start-new__buttons, .full-start__buttons { flex-wrap: wrap !important; row-gap: 0.55em !important; }' +
        '.full-start-new__buttons.ru-buttons-one-row-6, .full-start__buttons.ru-buttons-one-row-6 { display: flex !important; flex-wrap: nowrap !important; align-items: center !important; gap: 0.42em !important; row-gap: 0 !important; max-width: 100% !important; }' +
        '.full-start-new__buttons.ru-buttons-one-row-6 > .full-start__button, .full-start__buttons.ru-buttons-one-row-6 > .full-start__button { flex: 1 1 0 !important; min-width: 0 !important; margin: 0 !important; padding-left: 0.45em !important; padding-right: 0.45em !important; justify-content: center !important; }' +
        '.search-source[data-source="ai"], .search-sources .ru-hide-ai-tab { display: none !important; }' +
        '.ru-combo-cfg-banner {' +
          'display: inline-flex; align-items: center; gap: 0.45em; margin: 0.25em 0 0.75em 1.5em;' +
          'padding: 0.42em 0.9em; border-radius: 999px; cursor: pointer; font-size: 0.92em; font-weight: 600;' +
          'background: rgba(250, 204, 21, 0.12); border: 1px solid rgba(250, 204, 21, 0.48); color: #fef08a;' +
          'transition: background 0.15s ease, color 0.15s ease;' +
        '}' +
        '.ru-combo-cfg-banner.focus, .ru-combo-cfg-banner:hover { background: #facc15; color: #111318; border-color: #facc15; }' +
        '.ru-head-cfg { position: relative; color: #e2e8f0; flex-shrink: 0 !important; display: flex; align-items: center; justify-content: center; }' +
        '.ru-head-cfg svg { width: 1.48em !important; height: 1.48em !important; min-width: 1.48em; min-height: 1.48em; display: block !important; color: inherit; }' +
        '.ru-head-cfg.focus, .ru-head-cfg:hover { color: #111827 !important; }' +
        'body.ru-clean-header .head__actions > *:not(.open--search):not(.open--settings):not(.ru-head-best12m):not(.ru-head-travel):not(.ru-head-friends):not(.ru-head-cfg):not(.ru-head-help):not(.ru-head-account):not(.ru-head-exit):not(.head__split) { display: none !important; pointer-events: none !important; }' +
        '.card.ru-card-dimmed .card__view, .card.ru-card-dimmed .card__title, .card.ru-card-dimmed .card__age { opacity: 0.34 !important; transition: opacity 0.2s ease; }' +
        '.ru-card-status-ribbon { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 9; padding: 0.32em 0.72em; border-radius: 999px; font-size: 0.78em; font-weight: 800; white-space: nowrap; pointer-events: none; box-shadow: 0 4px 14px rgba(0,0,0,0.7); }' +
        '.ru-card-status-ribbon--watched { background: rgba(22, 163, 74, 0.94); color: #ffffff; border: 1px solid rgba(134, 239, 172, 0.75); }' +
        '.ru-card-status-ribbon--hidden { background: rgba(220, 38, 38, 0.94); color: #ffffff; border: 1px solid rgba(252, 165, 165, 0.75); }' +
        'body.ru-kb-open .selectbox { display: none !important; pointer-events: none !important; }' +
        'body.ru-kb-open .settings { visibility: hidden !important; pointer-events: none !important; }' +
        'body.ru-kb-open .modal, body.ru-kb-open .simple-keyboard, body.ru-kb-open .hg-theme-default { z-index: 99990 !important; }' +
        '.settings__head { position: relative; }' +
        '.ru-settings-close-btn { position: absolute; top: 50%; right: 0.7em; transform: translateY(-50%); width: 2.3em; height: 2.3em; border-radius: 50%; background: rgba(255,255,255,0.14); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 1.15em; font-weight: 700; cursor: pointer; z-index: 20; border: 1px solid rgba(255,255,255,0.22); -webkit-tap-highlight-color: transparent; }' +
        '.ru-settings-close-btn:active { background: rgba(250,204,21,0.35); color: #facc15; }' +
        'body.platform--tv .ru-settings-close-btn { display: none !important; }' +
        '.ru-head-cfg.ru-head-cfg--hidden { display: none !important; }' +
        '.ru-card-q-badge {' +
          'position: absolute; top: 0.38em; left: 0.38em; z-index: 6;' +
          'display: inline-flex; align-items: center; gap: 0.2em;' +
          'padding: 0.16em 0.44em; border-radius: 0.38em;' +
          'font-size: 0.66em; font-weight: 800; letter-spacing: 0.02em; line-height: 1.15;' +
          'background: rgba(15, 23, 42, 0.88); color: #e2e8f0; border: 1px solid rgba(148, 163, 184, 0.45);' +
          'box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55); pointer-events: none; white-space: nowrap;' +
        '}' +
        '.ru-card-q-badge--dv { background: linear-gradient(135deg, rgba(88, 28, 135, 0.94), rgba(180, 83, 9, 0.92)); color: #fef08a; border-color: rgba(250, 204, 21, 0.78); }' +
        '.ru-card-q-badge--hdr { background: rgba(120, 53, 15, 0.92); color: #fde68a; border-color: rgba(245, 158, 11, 0.72); }' +
        '.ru-card-q-badge--4k { background: rgba(154, 52, 18, 0.92); color: #fed7aa; border-color: rgba(251, 146, 60, 0.7); }' +
        '.ru-card-q-badge--1080 { background: rgba(12, 74, 110, 0.92); color: #bae6fd; border-color: rgba(56, 189, 248, 0.65); }' +
        '.ru-card-q-badge--720 { background: rgba(30, 41, 59, 0.9); color: #cbd5e1; border-color: rgba(148, 163, 184, 0.5); }' +
        'body.ru-hide-head-dots .head__markers,' +
        'body.ru-hide-head-dots .head__marker,' +
        'body.ru-hide-head-dots .head__status,' +
        'body.ru-hide-head-dots .ru-head-three-dots,' +
        'body.ru-hide-head-dots .head__action.open--server,' +
        'body.ru-hide-head-dots .head__action.server--status,' +
        'body.ru-hide-head-dots .head__action.torrserver--status,' +
        'body.ru-hide-head-dots .head__dots { display: none !important; }' +
        'body.ru-gold-theme .ru-card-progress__fill { background: linear-gradient(90deg, #eab308, #facc15) !important; }' +
        'body.ru-gold-theme .ru-head-account { color: #facc15; }' +
        'body.ru-gold-theme .ru-head-account.focus, body.ru-gold-theme .ru-head-account:hover { box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.72); }' +
        'body.ru-gold-theme .ru-head-traffic.focus, body.ru-gold-theme .ru-head-traffic:hover { box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.78); border-color: rgba(250, 204, 21, 0.8); }' +
        '@keyframes ruIconGlowPulse {' +
          '0% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(250,204,21,0)); }' +
          '45% { transform: scale(1.22); filter: drop-shadow(0 0 10px rgba(250,204,21,0.95)); }' +
          '100% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(250,204,21,0)); }' +
        '}' +
        '.ru-head-account.ru-icon-anim { animation: ruIconGlowPulse 1.15s ease-out 1; }' +
        '.ru-splash-overlay {' +
          'position: fixed; top: 0; left: 0; right: 0; bottom: 0; width: 100%; height: 100%; z-index: 999999; background-color: #1d1f20;' +
          'display: flex; flex-direction: column; align-items: center; justify-content: center;' +
          'opacity: 1; transition: opacity 0.42s ease; pointer-events: auto; overflow: hidden;' +
        '}' +
        '.ru-splash-overlay.is-lit { background-image: radial-gradient(circle at 50% 44%, rgba(250,204,21,0.10) 0%, rgba(11,13,18,0.65) 72%); }' +
        '.ru-splash-overlay.is-hiding { opacity: 0; pointer-events: none; }' +
        '.ru-splash-stage { position: relative; width: clamp(150px, 28vmin, 230px); height: clamp(188px, 35vmin, 288px); display: flex; align-items: center; justify-content: center; }' +
        '.ru-splash-svg { width: 100%; height: 100%; overflow: visible; position: relative; z-index: 2; }' +
        '.ru-sp-lampa-logo {' +
          'position: absolute; left: 50%; top: 34%; width: 23.5%; aspect-ratio: 1 / 1; margin-left: -11.75%; margin-top: -11.75%;' +
          'display: flex; align-items: center; justify-content: center; z-index: 3; will-change: transform, filter;' +
          'transform: translate3d(var(--ru-sp-dx, 0px), var(--ru-sp-dy, -20px), 0) scale(var(--ru-sp-scale, 2.8));' +
        '}' +
        '.ru-sp-lampa-logo svg { width: 100% !important; height: 100% !important; display: block; }' +
        '.ru-sp-lampa-logo svg path, .ru-sp-lampa-logo svg circle, .ru-sp-lampa-logo svg ellipse { fill: #ffffff; transition: fill 0.36s ease; }' +
        '.ru-splash-overlay.is-running .ru-sp-lampa-logo { animation: ruSpLogoMorph 0.78s cubic-bezier(0.22, 1, 0.36, 1) 0.16s both; }' +
        '.ru-splash-overlay.is-lit .ru-sp-lampa-logo { filter: drop-shadow(0 0 14px rgba(250,204,21,0.92)); }' +
        '.ru-splash-overlay.is-lit .ru-sp-lampa-logo svg path, .ru-splash-overlay.is-lit .ru-sp-lampa-logo svg circle, .ru-splash-overlay.is-lit .ru-sp-lampa-logo svg ellipse { fill: #fde047 !important; }' +
        '.ru-sp-stand { opacity: 0; transform-origin: 80px 92px; }' +
        '.ru-splash-overlay.is-running .ru-sp-stand { animation: ruSpStandIn 0.50s ease-out 0.62s forwards, ruSpStrokeGold 0.35s ease 1.32s forwards; }' +
        '.ru-sp-shade { opacity: 0; transform: translateY(-34px); }' +
        '.ru-splash-overlay.is-running .ru-sp-shade { animation: ruSpShadeDrop 0.54s cubic-bezier(0.22, 1, 0.36, 1) 0.56s forwards, ruSpShadeGold 0.35s ease 1.32s forwards; }' +
        '.ru-sp-chain { opacity: 0; transform: translateY(0); }' +
        '.ru-splash-overlay.is-running .ru-sp-chain { animation: ruSpChainShow 0.20s ease 0.96s both, ruSpChainPull 0.46s cubic-bezier(0.35, 0, 0.2, 1) 1.10s both; }' +
        '.ru-sp-glow { opacity: 0; transform-origin: 80px 88px; }' +
        '.ru-splash-overlay.is-running .ru-sp-glow { animation: ruSpGlowOn 0.46s ease-out 1.32s forwards; }' +
        '.ru-splash-brand { margin-top: 6px; text-align: center; opacity: 0; transform: translateY(6px); position: relative; z-index: 4; }' +
        '.ru-splash-overlay.is-running .ru-splash-brand { animation: ruSpBrandIn 0.45s ease-out 1.34s forwards; }' +
        '.ru-splash-title { font-size: clamp(20px, 3.8vmin, 30px); font-weight: 800; letter-spacing: 0.22em; color: #facc15; text-shadow: 0 0 18px rgba(250,204,21,0.45); }' +
        '.ru-splash-ver { margin-top: 4px; font-size: clamp(10px, 1.8vmin, 13px); font-weight: 600; letter-spacing: 0.14em; color: rgba(250, 204, 21, 0.72); }' +
        '@keyframes ruSpLogoMorph { 0% { transform: translate3d(var(--ru-sp-dx, 0px), var(--ru-sp-dy, -20px), 0) scale(var(--ru-sp-scale, 2.8)); } 100% { transform: translate3d(0px, 0px, 0) scale(1); } }' +
        '@keyframes ruSpStandIn { 0% { opacity: 0; transform: scaleY(0.12); } 100% { opacity: 1; transform: scaleY(1); } }' +
        '@keyframes ruSpShadeDrop { 0% { opacity: 0; transform: translateY(-34px) scale(0.92); } 100% { opacity: 1; transform: translateY(0) scale(1); } }' +
        '@keyframes ruSpChainShow { 0% { opacity: 0; } 100% { opacity: 1; } }' +
        '@keyframes ruSpChainPull { 0% { transform: translateY(0); } 46% { transform: translateY(14px); } 78% { transform: translateY(-2px); } 100% { transform: translateY(0); } }' +
        '@keyframes ruSpGlowOn { 0% { opacity: 0; transform: scale(0.85); } 100% { opacity: 1; transform: scale(1); } }' +
        '@keyframes ruSpStrokeGold { 100% { stroke: #f5c518; } }' +
        '@keyframes ruSpShadeGold { 100% { stroke: #facc15; fill: rgba(250,204,21,0.20); } }' +
        '@keyframes ruSpBrandIn { 0% { opacity: 0; transform: translateY(6px); } 100% { opacity: 1; transform: translateY(0); } }' +
        '.head__actions .open--notice, .head__action.open--notice, .head__action.notice--icon { display: none !important; }' +
        '.head__actions .full--screen, .head__action.full--screen { display: none !important; }' +
        '.head__actions .open--broadcast, .head__action.open--broadcast, .head__actions .open--friends, .head__action.open--friends, .head__actions .open--friend, .head__action.open--friend, .head__actions .open--invite, .head__action.open--invite, .head__actions .head__action--friends { display: none !important; }' +
        '.menu__item .ru-torsher-svg [fill="none"], .menu__item.focus .ru-torsher-svg [fill="none"], .menu__item.hover .ru-torsher-svg [fill="none"] { fill: none !important; }' +
        '.menu__item.focus .ru-torsher-svg [stroke="currentColor"] { stroke: #111111 !important; }' +
        '.menu__item.focus .ru-torsher-svg [fill="currentColor"] { fill: #111111 !important; stroke: none !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-blue { fill: none !important; stroke: #38bdf8 !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-blue-fill { fill: #38bdf8 !important; stroke: none !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-blue { fill: none !important; stroke: #0284c7 !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-blue-fill { fill: #0284c7 !important; stroke: none !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-purple { fill: none !important; stroke: #a855f7 !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-purple-fill { fill: #a855f7 !important; stroke: none !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-purple { fill: none !important; stroke: #7e22ce !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-purple-fill { fill: #7e22ce !important; stroke: none !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-green { fill: none !important; stroke: #46d369 !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-green-fill { fill: #46d369 !important; stroke: none !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-green { fill: none !important; stroke: #15803d !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-green-fill { fill: #15803d !important; stroke: none !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-gold { fill: #f5c518 !important; stroke: #f5c518 !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-gold { fill: #ca8a04 !important; stroke: #ca8a04 !important; }' +
        '.menu__item .ru-torsher-svg .ru-ico-red { fill: none !important; stroke: #ef4444 !important; }' +
        '.menu__item.focus .ru-torsher-svg .ru-ico-red { fill: none !important; stroke: #dc2626 !important; }' +
        '.menu__item .ru-cat-svg { width: 1.55em !important; height: 1.55em !important; min-width: 1.55em; display: block; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.35)); transition: transform 0.14s ease; }' +
        '.menu__item.focus .ru-cat-svg, .menu__item.hover .ru-cat-svg { transform: scale(1.1); }' +
        '.ru-head-account { position: relative; }' +
        '.ru-head-account__ico { display: flex; align-items: center; justify-content: center; transform: translateX(-0.14em); transition: transform 0.16s ease; }' +
        '.ru-head-account.ru-head-account--kids .ru-head-account__ico { transform: none; }' +
        '.ru-head-account svg { width: 1.42em; height: 1.42em; display: block; }' +
        '.ru-head-dot { display: none !important; }' +
        '.ru-head-account .ru-head-traffic {' +
          'position: absolute; right: 0.12em; top: 50%; transform: translateY(-50%); z-index: 3;' +
          'display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.13em;' +
          'padding: 0.14em 0.11em; border-radius: 999px; pointer-events: none;' +
          'background: rgba(10, 14, 24, 0.88); border: 1px solid rgba(255, 255, 255, 0.16);' +
          'box-shadow: 0 1px 4px rgba(0, 0, 0, 0.65);' +
        '}' +
        '.ru-tl-led {' +
          'display: block; width: 0.27em; height: 0.27em; border-radius: 50%; flex-shrink: 0;' +
          'background: rgba(255, 255, 255, 0.22); transition: background 0.22s ease, box-shadow 0.22s ease;' +
        '}' +
        '.ru-tl-led--ok { background: #22c55e; box-shadow: 0 0 4px rgba(34, 197, 94, 0.85); }' +
        '.ru-tl-led--slow { background: #facc15; box-shadow: 0 0 4px rgba(250, 204, 21, 0.85); }' +
        '.ru-tl-led--err { background: #ef4444; box-shadow: 0 0 4px rgba(239, 68, 68, 0.9); }' +
        '.ru-tl-led--checking { background: #38bdf8; animation: ruSyncPulse 1s infinite ease-in-out; }' +
        '.ru-tl-led--unconfigured { background: rgba(255, 255, 255, 0.22); box-shadow: none; }' +
        'body.torsher-lite-mode .ru-tl-led { box-shadow: none !important; }' +
        '@keyframes ruSyncPulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.8); } }' +
        '.ru-menu-badge {' +
          'margin-left: auto; padding: 0.08em 0.45em; border-radius: 999px;' +
          'font-size: 0.75em; font-weight: 600; background: rgba(255, 255, 255, 0.12);' +
          'color: rgba(255, 255, 255, 0.82); flex-shrink: 0;' +
        '}' +
        '.menu__item.focus .ru-menu-badge { background: rgba(0, 0, 0, 0.16); color: #111111; }' +
        '.ru-card-badge {' +
          'position: absolute; top: 0.35em; right: 0.35em; z-index: 4; width: 1.5em; height: 1.5em;' +
          'border-radius: 50%; display: flex; align-items: center; justify-content: center;' +
          'background: rgba(16, 18, 24, 0.82); font-size: 0.82em; line-height: 1;' +
          'box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45); pointer-events: none;' +
        '}' +
        '.ru-card-badge--fav { color: #f5c518; }' +
        '.ru-card-badge--watch { color: #38bdf8; top: 2.1em; }' +
        '.ru-card-rec-badge { position: absolute; left: 0.45em; bottom: 0.45em; z-index: 6; max-width: calc(100% - 0.9em); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: rgba(126, 34, 206, 0.9); color: #f5f3ff; border: 1px solid rgba(192, 132, 252, 0.7); border-radius: 0.4em; padding: 0.14em 0.42em; font-size: 0.68em; font-weight: 700; box-shadow: 0 2px 8px rgba(0,0,0,0.45); pointer-events: none; }' +
        '.ru-full-rec-banner { display: inline-flex; align-items: center; gap: 0.45em; margin: 0 0 0.7em 0; padding: 0.42em 0.8em; border-radius: 0.55em; background: rgba(168, 85, 247, 0.2); border: 1px solid rgba(192, 132, 252, 0.55); color: #f3e8ff; font-size: 0.9em; font-weight: 600; }' +
        '.button--ru-more { position: relative; }' +
        '.ru-more-dot { position: absolute; top: 0.35em; right: 0.35em; width: 0.48em; height: 0.48em; border-radius: 50%; display: none; box-shadow: 0 0 0 1.5px rgba(15,23,42,0.85); }' +
        '.ru-more-dot--blue { display: block; background: #38bdf8; }' +
        '.ru-more-dot--green { display: block; background: #46d369; }' +
        '.ru-more-dot--red { display: block; background: #ef4444; }' +
        '.ru-more-dot--purple { display: block; background: #a855f7; }' +
        '.ru-more-dot--gold { display: block; background: #f5c518; }' +
        '.ru-btn-overflow-hidden { display: none !important; }' +
        '.ru-head-friends { position: relative; }' +
        '.ru-head-friends svg { width: 1.35em; height: 1.35em; display: block; }' +
        '.ru-head-friends.has-unread { color: #c084fc; }' +
        '.ru-head-friends__badge { position: absolute; top: -0.18em; right: -0.22em; min-width: 1.15em; height: 1.15em; padding: 0 0.28em; border-radius: 999px; background: #a855f7; color: #ffffff; font-size: 0.62em; font-weight: 800; line-height: 1.15em; text-align: center; box-shadow: 0 1px 4px rgba(0,0,0,0.6); }' +
        '.ru-card-badge--hidden { color: #ef4444; font-weight: 800; }' +
        '.ru-card-badge--watched { color: #46d369; font-weight: 800; }' +
        '.menu__item[data-action="' + PLUGIN_ID + '_menu_watching"] {' +
          'margin-top: 0.55em; padding-top: 0.55em; border-top: 1px solid rgba(255, 255, 255, 0.13);' +
        '}' +
        '.menu__item[data-action="' + PLUGIN_ID + '_menu_hidden"] {' +
          'margin-bottom: 0.55em; padding-bottom: 0.55em; border-bottom: 1px solid rgba(255, 255, 255, 0.13);' +
        '}' +
        '.ru-card-new-ep--next { border-color: rgba(56, 189, 248, 0.85); color: #e0f2fe; }' +
        '.ru-card-new-ep--next .ru-card-new-ep__dot { background: #38bdf8; }' +
        '.ru-best12m-banner {' +
          'display: inline-flex; align-items: center; gap: 0.55em; margin: 0.25em 0 0.75em 1.5em;' +
          'padding: 0.42em 0.9em; border-radius: 999px; cursor: pointer; font-size: 0.92em; font-weight: 600;' +
          'background: rgba(245, 197, 24, 0.14); border: 1px solid rgba(245, 197, 24, 0.55); color: #fde68a;' +
          'transition: background 0.15s ease, color 0.15s ease;' +
        '}' +
        '.ru-best12m-banner.focus, .ru-best12m-banner:hover { background: #f5c518; color: #111318; border-color: #f5c518; }' +
        '.ru-best12m-banner__off { opacity: 0.8; font-weight: 700; margin-left: 0.25em; }' +
        '@keyframes ruThumbPulse {' +
          '0%, 100% { color: #f5c518; opacity: 1; transform: scale(1); }' +
          '50% { color: #fde047; opacity: 0.45; transform: scale(1.12); }' +
        '}' +
        '.head__action.ru-head-best12m { position: relative; }' +
        '.head__action.ru-head-best12m svg { width: 1.25em; height: 1.25em; display: block; }' +
        '.head__action.ru-head-best12m.is-active { color: #f5c518; animation: ruThumbPulse 2.1s ease-in-out infinite; }' +
        '.head__action.ru-head-best12m.is-active::after {' +
          'content: "12м"; position: absolute; bottom: -0.15em; right: -0.25em; font-size: 0.46em; font-weight: 800;' +
          'background: #f5c518; color: #111318; padding: 0.08em 0.28em; border-radius: 999px; line-height: 1.1;' +
        '}' +
        '.ru-card-new-ep {' +
          'position: absolute; bottom: 0.45em; left: 0.4em; z-index: 4;' +
          'display: inline-flex; align-items: center; gap: 0.32em;' +
          'padding: 0.2em 0.52em; border-radius: 999px;' +
          'background: rgba(14, 18, 26, 0.88); border: 1px solid rgba(70, 211, 105, 0.78);' +
          'color: #eafff0; font-size: 0.66em; font-weight: 700; letter-spacing: 0.03em; line-height: 1.1;' +
          'box-shadow: 0 2px 7px rgba(0, 0, 0, 0.55); pointer-events: none; max-width: 78%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;' +
        '}' +
        '.ru-card-new-ep__dot { width: 0.45em; height: 0.45em; border-radius: 50%; background: #46d369; flex: 0 0 auto; }' +
        '.ru-card-new-ep--season { border-color: rgba(245, 197, 24, 0.85); color: #fff7d6; }' +
        '.ru-card-new-ep--season .ru-card-new-ep__dot { background: #f5c518; }' +
        '.ru-backup-textarea {' +
          'width: 100%; height: 14em; box-sizing: border-box; margin-top: 0.6em; padding: 0.6em;' +
          'background: rgba(0,0,0,0.35); color: #ffffff; border: 1px solid rgba(255,255,255,0.22);' +
          'border-radius: 0.4em; font-family: monospace; font-size: 0.85em; resize: none;' +
        '}' +
        '.torrent-file.ru-last-watched-ep, .torrent-serial.ru-last-watched-ep {' +
          'background: rgba(250, 204, 21, 0.08) !important;' +
          'box-shadow: inset 3px 0 0 rgba(250, 204, 21, 0.65) !important;' +
          'border-radius: 0.45em;' +
        '}' +
        '.torrent-file.ru-last-watched-ep .torrent-file__title, .torrent-serial.ru-last-watched-ep .torrent-serial__title {' +
          'color: #fef08a !important; font-weight: 600 !important;' +
        '}' +
        '.torrent-file.ru-last-watched-ep .time-line > div, .torrent-serial.ru-last-watched-ep .time-line > div {' +
          'background-color: rgba(250, 204, 21, 0.75) !important;' +
        '}' +
        '.torrent-file.ru-last-watched-ep.focus, .torrent-serial.ru-last-watched-ep.focus {' +
          'background: rgba(254, 240, 138, 0.92) !important; color: #111827 !important;' +
          'box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.85) !important;' +
        '}' +
        '.torrent-file.ru-last-watched-ep.focus .torrent-file__title, .torrent-serial.ru-last-watched-ep.focus .torrent-serial__title,' +
        '.torrent-file.ru-last-watched-ep.focus .torrent-file__size, .torrent-serial.ru-last-watched-ep.focus .torrent-serial__size {' +
          'color: #111827 !important;' +
        '}' +
        '.ru-last-ep-badge {' +
          'display: inline-block; margin-left: 0.5em; padding: 0.1em 0.48em; border-radius: 999px;' +
          'background: rgba(250, 204, 21, 0.14); border: 1px solid rgba(250, 204, 21, 0.48);' +
          'color: #fef08a; font-size: 0.7em; font-weight: 600; letter-spacing: 0.02em; vertical-align: middle;' +
        '}' +
        '.torrent-file.ru-last-watched-ep.focus .ru-last-ep-badge, .torrent-serial.ru-last-watched-ep.focus .ru-last-ep-badge {' +
          'background: rgba(17, 24, 39, 0.14); border-color: rgba(17, 24, 39, 0.35); color: #111827;' +
        '}' +
        '.ru-card-progress {' +
          'position: absolute; left: 0; right: 0; bottom: 0; z-index: 5;' +
          'padding: 0.45em 0.42em 0.34em; border-radius: 0 0 0.7em 0.7em;' +
          'background: linear-gradient(to top, rgba(8, 10, 16, 0.94) 55%, rgba(8, 10, 16, 0.62) 85%, rgba(8, 10, 16, 0));' +
          'pointer-events: none; box-sizing: border-box;' +
        '}' +
        '.ru-card-progress__txt {' +
          'font-size: 0.64em; font-weight: 700; line-height: 1.2; color: #f8fafc;' +
          'white-space: nowrap; overflow: hidden; text-overflow: ellipsis;' +
          'text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);' +
        '}' +
        '.ru-card-progress--next .ru-card-progress__txt { color: #fde047; }' +
        '.ru-card-progress__bar {' +
          'width: 100%; height: 0.22em; margin-top: 0.24em; border-radius: 999px;' +
          'background: rgba(255, 255, 255, 0.24); overflow: hidden;' +
        '}' +
        '.ru-card-progress__fill {' +
          'height: 100%; border-radius: 999px; background: #38bdf8;' +
        '}' +
        '.ru-card-progress--next .ru-card-progress__fill { background: #facc15; }' +
        '.torrent-file.ru-completed-ep .torrent-file__title, .torrent-serial.ru-completed-ep .torrent-serial__title { opacity: 0.72; }' +
        '.ru-card-ep-next { color: #fde047 !important; font-weight: 700 !important; opacity: 1 !important; }' +
        '.ru-card-ep-next .time-line > div, .ru-card-ep-next .card-watched__line > div { background-color: #facc15 !important; }' +
        '.ru-card-ep-next::after { content: ""; display: block; width: 100%; height: 2px; margin-top: 0.18em; border-radius: 999px; background: #facc15; }' +
        '.ru-card-ep-next.ru-card-ep-has-line::after { display: none !important; }' +
        '.ru-card-ep-done { opacity: 0.58 !important; font-weight: 400 !important; border-bottom-color: rgba(255,255,255,0.22) !important; }' +
        '.ru-card-ep-done .time-line > div, .ru-card-ep-done .card-watched__line > div { background-color: rgba(255,255,255,0.32) !important; }' +
        '.card__view.ru-has-progress .ru-card-new-ep { bottom: 2.35em; }' +
        '.ru-profile-digest-bar { display: inline-flex; align-items: center; gap: 0.6em; margin: 0.45em 0 0.25em 1.5em; padding: 0.42em 0.95em; border-radius: 999px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: rgba(255,255,255,0.92); font-size: 0.92em; font-weight: 500; letter-spacing: 0.01em; pointer-events: none; user-select: none; max-width: calc(100% - 3em); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
        '.card__view.ru-tor-has-bg, .card__view.ru-tor-search-card { overflow: hidden !important; border-radius: 0.72em !important; background-size: cover !important; background-position: center !important; background-repeat: no-repeat !important; background-clip: padding-box !important; box-sizing: border-box !important; }' +
        '.card__view.ru-tor-has-bg .card__img, .card__view.ru-tor-search-card .card__img { position: absolute !important; top: 0 !important; left: 0 !important; width: 100% !important; height: 100% !important; max-width: 100% !important; max-height: 100% !important; object-fit: fill !important; border-radius: inherit !important; display: block !important; background: transparent !important; box-sizing: border-box !important; }' +
        '.ru-tor-quick-wrap { margin: 0.4em 0 1.1em 0; padding: 0.2em 0; }' +
        '.ru-tor-quick-head { font-size: 0.95em; font-weight: 700; color: #facc15; margin: 0 0 0.55em 0.15em; display: flex; align-items: center; gap: 0.5em; }' +
        '.ru-tor-quick-head span.ru-tor-quick-sub { color: #94a3b8; font-weight: 500; font-size: 0.88em; }' +
        '.full-start-new__right, .full-start__right { min-width: 0 !important; }' +
        '.ru-tor-quick-row { display: flex; flex-direction: row; gap: 0.75em; width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; overflow-x: auto; overflow-y: hidden; padding: 0.25em 0.15em 0.45em 0.15em; -webkit-overflow-scrolling: touch; touch-action: pan-x pan-y; scrollbar-width: none; }' +
        '.ru-tor-quick-row::-webkit-scrollbar { display: none; }' +
        '.ru-tor-quick-card { flex: 0 0 auto; width: 8.6em; height: 12.9em; aspect-ratio: 2 / 3; border-radius: 0.68em; overflow: hidden !important; position: relative; background-color: #151922; background-size: cover !important; background-position: center !important; background-repeat: no-repeat !important; background-clip: padding-box !important; border: 0; box-sizing: border-box; transition: transform 0.14s ease, box-shadow 0.14s ease; cursor: pointer; }' +
        '.ru-tor-quick-card img { display: block !important; width: 100% !important; height: 100% !important; max-width: 100% !important; max-height: 100% !important; object-fit: fill !important; border-radius: inherit !important; background: transparent !important; }' +
        '.head__action.ru-head-travel { position: relative; width: auto !important; min-width: 2.55em; padding: 0 0.46em !important; border-radius: 0.48em; display: flex; align-items: center; justify-content: center; color: #facc15 !important; border: none !important; background: transparent; box-shadow: none; box-sizing: border-box; }' +
        '.ru-head-travel__label { display: inline-block; font-size: 0.72em; font-weight: 800; line-height: 1; letter-spacing: 0.02em; white-space: nowrap; }' +
        '.head__action.ru-head-travel.focus, .head__action.ru-head-travel:hover { background: #facc15 !important; color: #111827 !important; }' +
        '.head__action.ru-head-travel.is-active { color: #f87171 !important; background: rgba(248, 113, 113, 0.18) !important; box-shadow: none; }' +
        '.head__action.ru-head-travel.is-active.focus, .head__action.ru-head-travel.is-active:hover { background: #ef4444 !important; color: #ffffff !important; }' +
        '.ru-head-travel__dot { position: absolute; right: 0.16em; top: 0.16em; width: 0.34em; height: 0.34em; border-radius: 50%; background: #f87171; box-shadow: 0 0 6px rgba(248, 113, 113, 0.9); display: none; }' +
        '.head__action.ru-head-travel.is-active .ru-head-travel__dot { display: block; }' +
        '.head__action.ru-head-exit { position: relative; display: flex; align-items: center; justify-content: center; color: #e2e8f0; }' +
        '.head__action.ru-head-exit svg { width: 1.38em; height: 1.38em; display: block; }' +
        '.head__action.ru-head-exit.focus, .head__action.ru-head-exit:hover { color: #f87171 !important; }' +
        '.ru-tor-quick-card.focus, .ru-tor-quick-card:hover { transform: scale(1.04); box-shadow: 0 0 0 2.5px #facc15, 0 8px 20px rgba(0,0,0,0.55); z-index: 2; }' +
        '.torrent-item.ru-tor-cam-dim { opacity: 0.62; }' +
        '.ru-card-quick-torrents { margin: 1.05em 0 0.35em 0; width: 100%; max-width: 100%; min-width: 0; overflow: hidden; box-sizing: border-box; clear: both; }' +
        '.ru-card-quick-torrents .ru-tor-quick-wrap { margin: 0; padding: 0; width: 100%; max-width: 100%; min-width: 0; overflow: hidden; box-sizing: border-box; }' +
        '.ru-card-quick-torrents .ru-tor-quick-head { font-size: 0.92em; margin-bottom: 0.5em; }' +
        '.ru-card-quick-torrents .ru-tor-quick-card { width: 7.8em; height: 11.7em; }' +
        '.ru-card-quick-loading { font-size: 0.84em; color: rgba(250, 204, 21, 0.78); padding: 0.35em 0.1em; letter-spacing: 0.02em; }' +
        '@media (orientation: landscape) and (max-height: 560px) { .full-start-new__left, .full-start__left { align-self: flex-start !important; } .ru-card-quick-torrents { margin: 0.65em 0 0.25em 0; } .ru-card-quick-torrents .ru-tor-quick-card { width: 6.6em; height: 9.9em; } }' +
        '.full-descr__title, .full-descr-new__title, .ru-hide-details-title { display: none !important; }' +
        '.ru-card-quick-torrents.ru-quick-fullwidth { width: 100% !important; max-width: 100% !important; margin: 0.9em 0 0.4em 0 !important; box-sizing: border-box !important; overflow: hidden !important; }' +
        '@media (max-width: 759px) {' +
          '.full-start-new__body, .full-start__body { align-items: flex-start !important; }' +
          '.full-start-new__left, .full-start__left { align-self: flex-start !important; }' +
          '.full-start-new__reactions, .full-start__reactions { display: flex !important; flex-wrap: nowrap !important; align-items: center !important; gap: 0.26em !important; overflow-x: auto !important; scrollbar-width: none; margin-top: 0.35em !important; margin-bottom: 0.55em !important; }' +
          '.full-start-new__reactions::-webkit-scrollbar, .full-start__reactions::-webkit-scrollbar { display: none; }' +
          '.full-start-new__reactions .reaction, .full-start__reactions .reaction { flex: 0 1 auto !important; font-size: 0.72em !important; padding: 0.22em 0.48em !important; margin: 0 !important; white-space: nowrap !important; }' +
          '.full-start-new__reactions .reaction__icon, .full-start__reactions .reaction__icon { width: 1.15em !important; height: 1.15em !important; margin-right: 0.22em !important; }' +
          '.full-start-new__reactions .reaction__count, .full-start__reactions .reaction__count { font-size: 0.95em !important; }' +
        '}' +
        '@media (min-width: 760px) {' +
          'body.ru-cinema-card .full-start-new__left, body.ru-cinema-card .full-start__left { display: none !important; }' +
          'body.ru-cinema-card .full-start-new, body.ru-cinema-card .full-start { padding-bottom: 0 !important; margin-bottom: 0 !important; }' +
          'body.ru-cinema-card .full-start-new__body, body.ru-cinema-card .full-start__body { min-height: 0 !important; padding-top: 0.95em !important; padding-bottom: 0.15em !important; align-items: flex-start !important; }' +
          'body.ru-cinema-card .full-start-new__right, body.ru-cinema-card .full-start__right { padding-left: 0 !important; width: 100% !important; max-width: 100% !important; text-shadow: 0 2px 10px rgba(0,0,0,0.65); }' +
          'body.ru-cinema-card .full-start-new__head, body.ru-cinema-card .full-start__head { margin-bottom: 0.15em !important; font-size: 0.9em !important; opacity: 0.88; }' +
          'body.ru-cinema-card .ru-cinema-title-row { display: flex !important; align-items: center !important; flex-wrap: wrap !important; gap: 0.25em 1.05em !important; margin-bottom: 0.16em !important; }' +
          'body.ru-cinema-card .ru-cinema-title-row .full-start-new__title, body.ru-cinema-card .ru-cinema-title-row .full-start__title { margin: 0 !important; }' +
          'body.ru-cinema-card .full-start-new__title, body.ru-cinema-card .full-start__title { font-size: 2.65em !important; line-height: 1.06 !important; margin-bottom: 0.16em !important; }' +
          'body.ru-cinema-card .full-start-new__tagline, body.ru-cinema-card .full-start__tagline { font-size: 1.02em !important; margin-bottom: 0.42em !important; opacity: 0.86; }' +
          'body.ru-cinema-card .full-start-new__rate-line, body.ru-cinema-card .full-start__rate-line, body.ru-cinema-card .full-start-new__details, body.ru-cinema-card .full-start__details { display: inline-flex !important; align-items: center !important; vertical-align: middle !important; margin-top: 0 !important; margin-bottom: 0.45em !important; }' +
          'body.ru-cinema-card .full-start-new__rate-line, body.ru-cinema-card .full-start__rate-line { margin-right: 1.2em !important; }' +
          'body.ru-cinema-card .full-start-new__reactions, body.ru-cinema-card .full-start__reactions { margin: 0 !important; display: inline-flex !important; align-items: center !important; gap: 0.32em !important; flex-wrap: wrap !important; }' +
          'body.ru-cinema-card .full-start-new__reactions .reaction, body.ru-cinema-card .full-start__reactions .reaction { font-size: 0.68em !important; padding: 0.2em 0.5em !important; margin: 0 !important; }' +
          'body.ru-cinema-card .full-start-new__reactions .reaction__icon, body.ru-cinema-card .full-start__reactions .reaction__icon { width: 1.1em !important; height: 1.1em !important; margin-right: 0.24em !important; }' +
          'body.ru-cinema-card .full-start-new__buttons, body.ru-cinema-card .full-start__buttons { margin-top: 0 !important; margin-bottom: 0.3em !important; }' +
          'body.ru-cinema-card .ru-card-quick-torrents { margin: 0.48em 0 0 0 !important; }' +
          'body.ru-cinema-card .ru-card-quick-torrents .ru-tor-quick-head { margin-bottom: 0.32em !important; }' +
          'body.ru-cinema-card .ru-card-quick-torrents .ru-tor-quick-row { padding-bottom: 0.2em !important; }' +
          'body.ru-cinema-card .ru-card-quick-torrents .ru-tor-quick-card { width: 7.2em !important; height: 10.8em !important; }' +
          'body.ru-cinema-card .items-line.ru-descr-line { margin-top: 0.2em !important; padding-top: 0 !important; }' +
          'body.ru-cinema-card .items-line.ru-descr-line .items-line__head { display: none !important; }' +
          'body.ru-cinema-card .full-descr, body.ru-cinema-card .full-descr-new { padding-top: 0.15em !important; margin-top: 0 !important; }' +
          'body.ru-cinema-card .full-descr__text { max-width: 74em; line-height: 1.42; }' +
        '}' +
        '@keyframes ruPetBlink { 0%, 92%, 100% { transform: scaleY(1); } 96% { transform: scaleY(0.12); } }' +
        '@keyframes ruPetTail { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(10deg); } }' +
        '@keyframes ruPetEars { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-5deg); } }' +
        '@keyframes ruPetBounce { 0% { transform: scale(1) translateY(0); } 40% { transform: scale(1.16) translateY(-10px); } 70% { transform: scale(0.96) translateY(2px); } 100% { transform: scale(1.08) translateY(-4px); } }' +
        '.ru-pet-svg { width: 100%; height: 100%; display: block; overflow: visible; }' +
        '.ru-pet-svg .ru-pet-eyes { transform-box: fill-box; transform-origin: center; animation: ruPetBlink var(--ru-blink-dur, 4.2s) infinite ease-in-out; animation-delay: var(--ru-blink-del, 0s); }' +
        '.ru-pet-svg .ru-pet-tail { transform-box: fill-box; transform-origin: bottom left; animation: ruPetTail var(--ru-tail-dur, 2.4s) infinite ease-in-out; animation-delay: var(--ru-tail-del, 0s); }' +
        '.ru-pet-svg .ru-pet-ears { transform-box: fill-box; transform-origin: center bottom; animation: ruPetEars var(--ru-ears-dur, 3.6s) infinite ease-in-out; animation-delay: var(--ru-ears-del, 0s); }' +
        '.ru-pet-svg--mini { width: 1.45em; height: 1.45em; }' +
        '.ru-picker-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; width: 100%; height: 100%; z-index: 99990; background: radial-gradient(circle at 50% 25%, #1e293b 0%, #0b0f19 72%); display: flex; align-items: center; justify-content: center; padding: 2em; }' +
        '.ru-picker-inner { max-width: 960px; width: 100%; text-align: center; }' +
        '.ru-picker-heading { font-size: 2.1em; font-weight: 800; color: #f8fafc; margin-bottom: 1.2em; letter-spacing: 0.01em; }' +
        '.ru-picker-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 1.4em; }' +
        '.ru-picker-card { width: 11.5em; padding: 1.25em 1em; border-radius: 1.25em; background: rgba(30, 41, 59, 0.78); border: 3px solid rgba(148, 163, 184, 0.22); display: flex; flex-direction: column; align-items: center; gap: 0.7em; cursor: pointer; transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease; }' +
        '.ru-picker-card.is-kids { background: linear-gradient(155deg, rgba(30, 41, 59, 0.92), rgba(15, 23, 42, 0.92)); border-color: var(--ru-pet-accent, #f59e0b); box-shadow: 0 8px 26px rgba(0,0,0,0.45); }' +
        '.ru-picker-card.focus, .ru-picker-card:hover { transform: scale(1.08); border-color: #facc15; box-shadow: 0 0 0 4px rgba(250, 204, 21, 0.35), 0 14px 32px rgba(0,0,0,0.6); }' +
        '.ru-picker-card.is-kids.focus .ru-pet-tail, .ru-picker-card.is-kids:hover .ru-pet-tail { animation-duration: 0.7s; }' +
        '.ru-picker-card.is-celebrating { animation: ruPetBounce 0.5s ease forwards; border-color: #fde047 !important; box-shadow: 0 0 36px rgba(250, 204, 21, 0.75) !important; }' +
        '.ru-picker-avatar { width: 5.4em; height: 5.4em; display: flex; align-items: center; justify-content: center; }' +
        '.ru-picker-adult-ico { width: 3.6em; height: 3.6em; display: flex; align-items: center; justify-content: center; }' +
        '.ru-picker-adult-ico svg { width: 100%; height: 100%; }' +
        '.ru-picker-name { font-size: 1.15em; font-weight: 700; color: #f8fafc; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }' +
        '.ru-picker-badge { font-size: 0.76em; font-weight: 700; padding: 0.22em 0.7em; border-radius: 999px; }' +
        '.ru-picker-badge--kids { background: rgba(250, 204, 21, 0.2); color: #fde047; }' +
        '.ru-picker-badge--pin { background: rgba(148, 163, 184, 0.22); color: #cbd5e1; }' +
        '.ru-picker-hint { margin-top: 1.8em; font-size: 0.9em; color: #94a3b8; }' +
        '.ru-av-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; width: 100%; height: 100%; z-index: 99994; background: rgba(9, 13, 24, 0.94); display: flex; align-items: center; justify-content: center; padding: 1.4em; }' +
        '.ru-av-box { width: 100%; max-width: 880px; max-height: 92vh; background: #131b2c; border: 1px solid rgba(148,163,184,0.24); border-radius: 1.25em; padding: 1.2em 1.4em; display: flex; flex-direction: column; gap: 0.9em; box-shadow: 0 24px 64px rgba(0,0,0,0.72); }' +
        '.ru-av-head { display: flex; align-items: center; justify-content: space-between; gap: 1em; flex: 0 0 auto; }' +
        '.ru-av-head-left { display: flex; align-items: center; gap: 0.85em; min-width: 0; }' +
        '.ru-av-preview { width: 3.3em; height: 3.3em; border-radius: 50%; background: rgba(255,255,255,0.06); border: 2px solid rgba(250,204,21,0.45); display: flex; align-items: center; justify-content: center; flex: 0 0 auto; padding: 0.2em; }' +
        '.ru-av-preview svg { width: 100%; height: 100%; display: block; }' +
        '.ru-av-title { font-size: 1.25em; font-weight: 800; color: #f8fafc; }' +
        '.ru-av-sub { font-size: 0.86em; color: #94a3b8; margin-top: 0.15em; }' +
        '.ru-av-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.55em; flex: 0 0 auto; }' +
        '.ru-av-tab, .ru-av-glasses, .ru-av-close { padding: 0.48em 0.95em; border-radius: 999px; background: rgba(255,255,255,0.08); border: 2px solid transparent; color: #cbd5e1; font-size: 0.92em; font-weight: 700; cursor: pointer; user-select: none; transition: transform 0.14s ease, background 0.14s ease, border-color 0.14s ease; }' +
        '.ru-av-tab.is-active { background: rgba(250,204,21,0.18); border-color: rgba(250,204,21,0.7); color: #fde047; }' +
        '.ru-av-glasses { margin-left: auto; background: rgba(56,189,248,0.14); color: #bae6fd; }' +
        '.ru-av-glasses.is-on { background: rgba(56,189,248,0.32); border-color: #38bdf8; color: #ffffff; }' +
        '.ru-av-close { background: rgba(239,68,68,0.18); color: #fecaca; }' +
        '.ru-av-tab.focus, .ru-av-tab:hover, .ru-av-glasses.focus, .ru-av-glasses:hover, .ru-av-close.focus, .ru-av-close:hover { background: #facc15 !important; color: #0f172a !important; border-color: #fef08a !important; transform: scale(1.04); }' +
        '.ru-av-grid { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.8em; padding: 0.35em 0.2em 0.5em; }' +
        '@media (max-width: 680px) { .ru-av-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }' +
        '.ru-av-card { position: relative; padding: 0.85em 0.55em 0.72em; border-radius: 1em; background: rgba(30,41,59,0.78); border: 2px solid rgba(148,163,184,0.18); display: flex; flex-direction: column; align-items: center; gap: 0.5em; cursor: pointer; user-select: none; transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease; }' +
        '.ru-av-card.is-selected { border-color: rgba(56,189,248,0.85); background: rgba(30,58,138,0.34); }' +
        '.ru-av-card.focus, .ru-av-card:hover { transform: scale(1.05); border-color: #facc15; background: rgba(51,65,85,0.92); box-shadow: 0 0 0 3px rgba(250,204,21,0.32), 0 10px 24px rgba(0,0,0,0.45); }' +
        '.ru-av-card-ico { width: 4.4em; height: 4.4em; display: flex; align-items: center; justify-content: center; }' +
        '.ru-av-card-ico svg { width: 100%; height: 100%; display: block; }' +
        '.ru-av-card-name { font-size: 0.86em; font-weight: 700; color: #f1f5f9; text-align: center; line-height: 1.22; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }' +
        '.ru-av-card-check { position: absolute; top: 0.4em; right: 0.45em; width: 1.35em; height: 1.35em; border-radius: 50%; background: #38bdf8; color: #0f172a; font-size: 0.75em; font-weight: 900; display: flex; align-items: center; justify-content: center; }' +
        '.ru-av-hint { flex: 0 0 auto; font-size: 0.82em; color: #94a3b8; text-align: center; }' +
        '.ru-adult-svg { width: 100%; height: 100%; display: block; }' +
        '.ru-adult-svg--mini { width: 1.45em; height: 1.45em; }' +
        '.ru-pin-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; width: 100%; height: 100%; z-index: 99995; background: rgba(8, 12, 22, 0.88); display: flex; align-items: center; justify-content: center; padding: 1.5em; }' +
        '.ru-pin-box { width: 22em; max-width: 94vw; background: #141a26; border: 1px solid rgba(148,163,184,0.25); border-radius: 1.2em; padding: 1.5em 1.4em; text-align: center; box-shadow: 0 24px 60px rgba(0,0,0,0.65); }' +
        '.ru-pin-title { font-size: 1.25em; font-weight: 700; color: #f8fafc; margin-bottom: 0.3em; }' +
        '.ru-pin-sub { font-size: 0.88em; color: #94a3b8; min-height: 1.2em; margin-bottom: 1em; }' +
        '.ru-pin-dots { display: flex; justify-content: center; gap: 0.9em; margin-bottom: 0.75em; }' +
        '.ru-pin-dots span { width: 1em; height: 1em; border-radius: 50%; border: 2px solid #64748b; background: transparent; transition: background 0.12s ease, border-color 0.12s ease; }' +
        '.ru-pin-dots span.is-filled { background: #facc15; border-color: #facc15; }' +
        '.ru-pin-dots--code { gap: 0.45em; }' +
        '.ru-pin-dots--code span { width: 1.7em; height: 2.05em; border-radius: 0.45em; display: inline-flex; align-items: center; justify-content: center; font-size: 1.25em; font-weight: 800; color: #facc15; background: rgba(30,41,59,0.85); border: 2px solid #475569; }' +
        '.ru-pin-dots--code span.is-filled { background: rgba(250,204,21,0.16); border-color: #facc15; color: #fef08a; }' +
        '.ru-pin-err { font-size: 0.84em; color: #fb7185; min-height: 1.25em; margin-bottom: 0.85em; }' +
        '.ru-pin-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.65em; }' +
        '.ru-pin-key { padding: 0.78em 0; border-radius: 0.75em; background: #1e293b; color: #f8fafc; font-size: 1.3em; font-weight: 700; border: 2px solid transparent; cursor: pointer; user-select: none; }' +
        '.ru-pin-key.focus, .ru-pin-key:hover { background: #facc15; color: #0f172a; border-color: #fef08a; transform: scale(1.04); }' +
        '.ru-pin-forgot-btn { margin-top: 0.9em; padding: 0.52em 0.9em; border-radius: 0.65em; font-size: 0.88em; color: #94a3b8; background: rgba(148,163,184,0.08); border: 2px solid transparent; cursor: pointer; user-select: none; transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease; }' +
        '.ru-pin-forgot-btn.focus, .ru-pin-forgot-btn:hover { background: rgba(250,204,21,0.18); color: #fef08a; border-color: #facc15; }' +
        '.ru-head-help { position: relative; display: flex; align-items: center; justify-content: center; color: #e2e8f0; }' +
        '.ru-head-help svg { width: 1.42em; height: 1.42em; display: block; }' +
        '.ru-head-help.focus, .ru-head-help:hover { color: #facc15 !important; }' +
        '.ru-help-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; width: 100%; height: 100%; z-index: 99997; background: #0b0f19; display: flex; flex-direction: column; color: #f1f5f9; }' +
        '.ru-help-topbar { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 0.8em; padding: 0.65em 1.1em; background: #111827; border-bottom: 1px solid rgba(148,163,184,0.22); }' +
        '.ru-help-title { font-size: 1.15em; font-weight: 800; color: #facc15; }' +
        '.ru-help-actions { display: flex; align-items: center; gap: 0.55em; }' +
        '.ru-help-btn { padding: 0.45em 0.9em; border-radius: 0.65em; background: rgba(255,255,255,0.09); border: 2px solid transparent; color: #f8fafc; font-size: 0.9em; font-weight: 700; cursor: pointer; white-space: nowrap; }' +
        '.ru-help-btn--close { background: rgba(239,68,68,0.2); color: #fecaca; }' +
        '.ru-help-btn.focus, .ru-help-btn:hover { background: #facc15 !important; color: #0f172a !important; border-color: #fef08a !important; }' +
        '.ru-help-unified-body { flex: 1 1 auto; min-height: 0; display: flex; overflow: hidden; background: #0b0f19; }' +
        '.ru-help-iframe { flex: 1 1 auto; min-width: 0; width: 100%; height: 100%; border: 0; background: #0b0f19; }' +
        '.ru-help-tabs { flex: 0 0 auto; display: flex; gap: 0.45em; padding: 0.6em 1.1em; overflow-x: auto; background: #0f1523; border-bottom: 1px solid rgba(148,163,184,0.16); scrollbar-width: none; }' +
        '.ru-help-tabs::-webkit-scrollbar { display: none; }' +
        '.ru-help-tab { flex: 0 0 auto; padding: 0.45em 0.9em; border-radius: 999px; background: rgba(255,255,255,0.07); border: 2px solid transparent; color: #cbd5e1; font-size: 0.9em; font-weight: 700; cursor: pointer; }' +
        '.ru-help-tab--active { background: rgba(250,204,21,0.18); border-color: rgba(250,204,21,0.65); color: #facc15; }' +
        '.ru-help-tab.focus, .ru-help-tab:hover { background: #facc15 !important; color: #0f172a !important; border-color: #fef08a !important; }' +
        '.ru-help-tv-body { flex: 1 1 auto; min-height: 0; display: flex; gap: 1.2em; padding: 1em 1.2em; overflow: hidden; }' +
        '.ru-help-tv-main { flex: 1 1 auto; min-width: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 0.75em; padding-right: 0.4em; }' +
        '.ru-help-search-banner { font-size: 0.92em; font-weight: 700; color: #fde047; padding: 0.35em 0.6em; background: rgba(250,204,21,0.12); border-radius: 0.55em; }' +
        '.ru-help-card { padding: 0.9em 1.05em; border-radius: 0.85em; background: #141c2e; border: 2px solid rgba(148,163,184,0.16); }' +
        '.ru-help-card.focus, .ru-help-card:hover { border-color: #facc15; background: #1a243b; }' +
        '.ru-help-card__title { font-size: 1.06em; font-weight: 800; color: #ffffff; margin-bottom: 0.35em; }' +
        '.ru-help-card__text { font-size: 0.94em; color: #cbd5e1; line-height: 1.48; white-space: pre-line; }' +
        '.ru-help-tv-qr { flex: 0 0 16.5em; background: #121a2c; border-left: 1px solid rgba(148,163,184,0.22); padding: 1em; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.7em; text-align: center; box-sizing: border-box; }' +
        '.ru-help-qr-title { font-size: 0.95em; font-weight: 800; color: #facc15; }' +
        '.ru-help-qr-box { width: 11.5em; height: 11.5em; background: #ffffff; border-radius: 0.7em; padding: 0.35em; box-sizing: border-box; display: flex; align-items: center; justify-content: center; }' +
        '.ru-help-qr-box svg { width: 100%; height: 100%; display: block; }' +
        '.ru-help-qr-hint { font-size: 0.82em; color: #cbd5e1; line-height: 1.35; }' +
        '.ru-help-qr-url { font-size: 0.76em; color: #94a3b8; word-break: break-all; background: rgba(255,255,255,0.06); padding: 0.3em 0.55em; border-radius: 0.45em; }' +
        '@media (max-width: 820px), (orientation: portrait) {' +
          '.ru-help-topbar { flex-wrap: wrap; gap: 0.45em; padding: 0.55em 0.75em; }' +
          '.ru-help-title { font-size: 1em; flex: 1 1 auto; }' +
          '.ru-help-actions { flex-wrap: wrap; gap: 0.4em; }' +
          '.ru-help-btn { padding: 0.38em 0.7em; font-size: 0.84em; }' +
          '.ru-help-tabs { padding: 0.45em 0.75em; gap: 0.35em; }' +
          '.ru-help-tab { padding: 0.38em 0.75em; font-size: 0.84em; }' +
          '.ru-help-tv-body { padding: 0.65em 0.75em; gap: 0; }' +
          '.ru-help-tv-main { padding-right: 0; }' +
          '.ru-help-tv-qr { display: none !important; }' +
        '}' +
        '.ru-onb-overlay { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 99992; background: rgba(7, 10, 18, 0.94); display: flex; align-items: center; justify-content: center; padding: 1.2em; box-sizing: border-box; }' +
        '.ru-onb-card { width: 100%; max-width: 46em; max-height: 92vh; background: #121827; border: 1px solid rgba(250, 204, 21, 0.32); border-radius: 1.1em; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 22px 60px rgba(0, 0, 0, 0.65); }' +
        '.ru-onb-head { padding: 1.1em 1.4em 0.85em; border-bottom: 1px solid rgba(255, 255, 255, 0.09); background: linear-gradient(135deg, rgba(250, 204, 21, 0.12), rgba(18, 24, 39, 0.4)); flex-shrink: 0; }' +
        '.ru-onb-steps { display: flex; gap: 0.45em; margin-bottom: 0.55em; flex-wrap: wrap; }' +
        '.ru-onb-pill { font-size: 0.78em; font-weight: 700; padding: 0.22em 0.68em; border-radius: 999px; background: rgba(255, 255, 255, 0.08); color: #94a3b8; }' +
        '.ru-onb-pill.is-active { background: #facc15; color: #0b0f19; }' +
        '.ru-onb-pill.is-done { background: rgba(34, 197, 94, 0.2); color: #86efac; }' +
        '.ru-onb-title { font-size: 1.32em; font-weight: 800; color: #f8fafc; line-height: 1.2; }' +
        '.ru-onb-sub { font-size: 0.92em; color: #94a3b8; margin-top: 0.25em; }' +
        '.ru-onb-body { padding: 0.9em 1.2em; overflow-y: auto; flex: 1 1 auto; display: flex; flex-direction: column; gap: 0.55em; -webkit-overflow-scrolling: touch; }' +
        '.ru-onb-item { display: flex; align-items: center; justify-content: space-between; gap: 0.8em; padding: 0.78em 1em; border-radius: 0.75em; background: rgba(255, 255, 255, 0.055); border: 2px solid transparent; cursor: pointer; transition: background 0.12s, border-color 0.12s; }' +
        '.ru-onb-item.is-selected { border-color: rgba(250, 204, 21, 0.55); background: rgba(250, 204, 21, 0.11); }' +
        '.ru-onb-item.focus, .ru-onb-item:hover { background: rgba(250, 204, 21, 0.2); border-color: #facc15; }' +
        '.ru-onb-item__main { flex: 1 1 auto; min-width: 0; }' +
        '.ru-onb-item__title { font-size: 1.02em; font-weight: 700; color: #fff; line-height: 1.25; }' +
        '.ru-onb-item__sub { font-size: 0.84em; color: #cbd5e1; margin-top: 0.18em; line-height: 1.3; }' +
        '.ru-onb-item__badge { font-size: 0.8em; font-weight: 800; color: #facc15; flex-shrink: 0; }' +
        '.ru-onb-sep { font-size: 0.78em; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #94a3b8; margin: 0.45em 0 0.1em; }' +
        '.ru-onb-foot { padding: 0.8em 1.2em; border-top: 1px solid rgba(255, 255, 255, 0.09); background: rgba(11, 15, 25, 0.72); display: flex; align-items: center; justify-content: space-between; gap: 0.7em; flex-shrink: 0; }' +
        '.ru-onb-btn { padding: 0.65em 1.15em; border-radius: 0.65em; font-size: 0.95em; font-weight: 700; background: rgba(255, 255, 255, 0.09); color: #e2e8f0; border: 2px solid transparent; cursor: pointer; }' +
        '.ru-onb-btn.is-primary { background: #facc15; color: #0b0f19; }' +
        '.ru-onb-btn.focus, .ru-onb-btn:hover { border-color: #fff; box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.45); }' +
        '.full-start-new__buttons.ru-buttons-scroll-row, .full-start__buttons.ru-buttons-scroll-row { display: flex !important; flex-wrap: nowrap !important; overflow-x: auto !important; overflow-y: hidden !important; -webkit-overflow-scrolling: touch; touch-action: pan-x pan-y; scrollbar-width: none; scroll-behavior: smooth; max-width: 100%; padding-right: 1.4em; }' +
        '.full-start-new__buttons.ru-buttons-scroll-row::-webkit-scrollbar, .full-start__buttons.ru-buttons-scroll-row::-webkit-scrollbar { display: none; }' +
        '.full-start-new__buttons.ru-buttons-scroll-row > .full-start__button, .full-start__buttons.ru-buttons-scroll-row > .full-start__button { flex: 0 0 auto !important; }' +
        '.full-start-new__buttons.ru-buttons-scroll-row.ru-scroll-has-more, .full-start__buttons.ru-buttons-scroll-row.ru-scroll-has-more { -webkit-mask-image: linear-gradient(to right, #000 0%, #000 90%, transparent 100%); mask-image: linear-gradient(to right, #000 0%, #000 90%, transparent 100%); }' +
        'body.ru-kids-profile:not(.ru-kids-allow-torrents) .full-start__button.view--torrent, body.ru-kids-profile:not(.ru-kids-allow-torrents) .ru-card-quick-torrents, body.ru-kids-profile .ru-head-help { display: none !important; }';
      style.textContent += '\n.ru-introdb-skip-btn { position: fixed; right: 3.2em; bottom: 6.2em; z-index: 999999 !important; display: inline-flex; align-items: center; gap: 0.6em; padding: 0.78em 1.35em; border-radius: 0.75em; background: rgba(16, 20, 30, 0.92); border: 2px solid #f5c518; color: #ffffff; font-size: 1.15em; font-weight: 700; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.65); cursor: pointer; transition: transform 0.16s ease, background 0.16s ease; }\n.ru-introdb-skip-btn.focus, .ru-introdb-skip-btn:hover { background: #f5c518; color: #11131a; transform: scale(1.05); }\n.ru-introdb-skip-hint { font-size: 0.76em; opacity: 0.85; padding: 0.14em 0.48em; border-radius: 0.35em; background: rgba(255, 255, 255, 0.16); }\n.ru-introdb-skip-btn.focus .ru-introdb-skip-hint { background: rgba(0, 0, 0, 0.18); }';
      style.textContent += '\n.items-line { contain: layout style; }\n.items-line .card { contain: layout style; }\nbody.ru-scrolling .head__action.ru-head-best12m.is-active, body.ru-scrolling .ru-tl-led--checking { animation-play-state: paused !important; }\nbody.torsher-lite-mode .ru-card-badge, body.torsher-lite-mode .ru-menu-badge { box-shadow: none !important; transition: none !important; backdrop-filter: none !important; }\nbody.torsher-lite-mode .selectbox, body.torsher-lite-mode .modal { backdrop-filter: none !important; }';
      if (!existing) (document.head || document.documentElement).appendChild(style);
      applyLiteModeClass();
      if (typeof applyCinemaCardClass === 'function') applyCinemaCardClass();
    } catch (e) {
      logWarn('injectStyles', e);
    }
  }

  function formatToday() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function formatDateOffset(days) {
    var d = new Date(Date.now() + (days || 0) * 86400000);
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function areAllTimersDisabled() {
    try { return getBool('disable_all_timers', true); } catch (e) { return true; }
  }

  // Проверяет, принадлежит ли DOM-элемент текущей активной Activity (защита фокуса пульта при глубокой навигации Movie -> Актер -> Movie 2)
  function isElementInActiveActivity(el) {
    try {
      if (!el) return false;
      if (typeof document !== 'undefined' && document.body && !document.body.contains(el)) return false;
      if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
        var act = Lampa.Activity.active();
        var actEl = act && act.activity && typeof act.activity.render === 'function' ? act.activity.render() : null;
        var actDom = actEl && (actEl[0] || actEl);
        if (actDom && typeof actDom.contains === 'function') {
          return actDom.contains(el);
        }
      }
      if (typeof el.closest === 'function') {
        var actWrap = el.closest('.activity');
        if (actWrap && actWrap.classList) return actWrap.classList.contains('activity--active');
      }
      return true;
    } catch (e) {
      return true;
    }
  }

  function createCountdown(seconds, onTick, onFinish, checkAlive, onStop) {
    if (areAllTimersDisabled()) {
      return { stop: function () {} };
    }
    var left = seconds;
    var stopped = false;
    var timer = setInterval(function () {
      if (stopped) return;
      if (typeof checkAlive === 'function' && !checkAlive()) {
        stop();
        return;
      }
      left -= 1;
      if (left <= 0) {
        stop();
        try {
          if (typeof onFinish === 'function') onFinish();
        } catch (e) {
          logWarn('countdown.onFinish', e);
        }
      } else {
        try {
          if (typeof onTick === 'function') onTick(left);
        } catch (e) {}
      }
    }, 1000);

    function stop() {
      if (stopped) return;
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (typeof onStop === 'function') {
        try { onStop(); } catch (e) {}
      }
    }

    return { stop: stop };
  }

  function attachCountdownCancel($root, onCancel) {
    if (typeof window.$ !== 'function' || !$root || !$root.length) {
      return function () {};
    }
    var cleaned = false;
    var armed = false;
    var armTimer = setTimeout(function () { armed = true; }, 250);
    var ns = '.ruCancel' + Date.now() + '_' + Math.floor(Math.random() * 10000);

    function trigger() {
      if (cleaned || !armed) return;
      cleanup();
      try {
        if (typeof onCancel === 'function') onCancel();
      } catch (e) {}
    }

    function onKey(e) {
      var code = e && e.keyCode;
      if (
        code === 37 || code === 38 || code === 39 || code === 40 ||
        code === 19 || code === 20 || code === 21 || code === 22
      ) {
        trigger();
      }
    }

    $root.on('hover:focus' + ns, '.selector', trigger);
    $(document).on('keydown' + ns, onKey);

    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (armTimer) {
        clearTimeout(armTimer);
        armTimer = null;
      }
      try {
        $root.off(ns);
        $(document).off(ns);
      } catch (e) {}
    }

    return cleanup;
  }

  function findComboPreset(presetId) {
    for (var i = 0; i < COMBO_PRESETS.length; i++) {
      if (COMBO_PRESETS[i].id === presetId) return COMBO_PRESETS[i];
    }
    return null;
  }

  function isValidConcreteMode(val) {
    if (
      val === 'combo' ||
      val === 'all_movies' || val === 'all_movies_genres' ||
      val === 'all_tv' || val === 'all_tv_genres' ||
      val === 'all_cartoons' || val === 'all_cartoons_movie' || val === 'all_cartoons_tv' ||
      val === 'ru' || val === 'ru_movies' || val === 'ru_tv' || val === 'ru_cartoons' || val === 'ru_soviet' || val === 'ru_soviet_kids' ||
      val === 'world' || val === 'world_movies' || val === 'world_tv' || val === 'world_cartoons' || val === 'world_classic' ||
      val === 'tr' || val === 'tr_tv' || val === 'tr_movies' ||
      val === 'kr' || val === 'kr_movies' || val === 'kr_tv' ||
      val === 'in' || val === 'in_movies' || val === 'in_regions' || val === 'in_tv' ||
      val === 'anime' || val === 'anime_tv' || val === 'anime_movies' || val === 'anime_action' ||
      val === 'east_asia' || val === 'kids_home' ||
      val === 'shows' || val === 'shows_genres' || val === 'standard'
    ) return true;
    if (typeof val === 'string' && val.indexOf('combo_') === 0) {
      return !!findComboPreset(val.slice('combo_'.length));
    }
    return false;
  }

  function getStartMode() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_start_mode', 'ask');
      if (val === 'ask' || isValidConcreteMode(val)) return val;
    } catch (e) {
      logWarn('getStartMode', e);
    }
    return 'ask';
  }

  function getLastModalMode() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_last_modal_mode', 'ru');
      if (isValidConcreteMode(val)) return val;
    } catch (e) {}
    return 'ru';
  }

  function setLastModalMode(mode) {
    try {
      if (isValidConcreteMode(mode)) {
        Lampa.Storage.set(PLUGIN_ID + '_last_modal_mode', mode);
      }
    } catch (e) {}
  }

  function getBestPosition() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_best_position', 'default');
      if (val === 'best_end' || val === 'section_end' || val === 'global_end') return 'best_end';
      if (val === 'best_start' || val === 'section_start' || val === 'global_start') return 'best_start';
    } catch (e) {
      logWarn('getBestPosition', e);
    }
    return 'default';
  }

