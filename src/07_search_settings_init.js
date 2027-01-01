// === MODULE: 07_search_settings_init.js — Вкладка поиска «Торренты», настройки (декларативные хелперы) и init() ===
  function registerTorrentSearchTab() {
    try {
      if (!window.Lampa || !Lampa.Search || typeof Lampa.Search.addSource !== 'function') return;
      if (registerTorrentSearchTab._registered) return;
      registerTorrentSearchTab._registered = true;

      var torrentSearchXhr = null;
      var escSvg = escSvgText;
      var truncSvg = truncSvgText;

      function buildAllTorrentsPosterSvg(totalCount) {
        var cnt = Number(totalCount) || 0;
        var sub = cnt > 0 ? ('Найдено: ' + cnt) : 'Фильтры Lampa';
        var svg =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300">' +
          '<rect width="200" height="300" fill="#151923"/>' +
          '<rect x="8" y="8" width="184" height="284" rx="14" fill="none" stroke="#facc15" stroke-opacity="0.55" stroke-width="2.5"/>' +
          '<rect x="8" y="8" width="184" height="34" rx="14" fill="#facc15" fill-opacity="0.14"/>' +
          '<text x="100" y="30" text-anchor="middle" fill="#facc15" font-family="sans-serif" font-size="13" font-weight="700">ПОЛНЫЙ СПИСОК</text>' +
          '<circle cx="92" cy="122" r="30" fill="none" stroke="#facc15" stroke-width="7"/>' +
          '<line x1="114" y1="144" x2="138" y2="168" stroke="#facc15" stroke-width="8" stroke-linecap="round"/>' +
          '<text x="100" y="216" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="18" font-weight="800">ВСЕ ТОРРЕНТЫ</text>' +
          '<rect x="34" y="232" width="132" height="28" rx="14" fill="#facc15" fill-opacity="0.18"/>' +
          '<text x="100" y="251" text-anchor="middle" fill="#fde047" font-family="sans-serif" font-size="13" font-weight="700">' + escSvg(sub) + '</text>' +
          '</svg>';
        return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
      }

      function buildParserPickerPosterSvg(parserName, parserId) {
        var st = (typeof parserHealthMap === 'object' && parserHealthMap && parserId) ? parserHealthMap[parserId] : null;
        var dotColor = '#94a3b8';
        var stText = 'Выбрать сервер';
        if (st && st.status === 'ok') { dotColor = '#4ade80'; stText = 'Онлайн · ' + st.ms + ' мс'; }
        else if (st && st.status === 'slow') { dotColor = '#facc15'; stText = 'Медленно · ' + st.ms + ' мс'; }
        else if (st && st.status === 'fail') { dotColor = '#f87171'; stText = 'Недоступен'; }
        var svg =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300">' +
          '<rect width="200" height="300" fill="#121a24"/>' +
          '<rect x="8" y="8" width="184" height="284" rx="14" fill="none" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="2.5"/>' +
          '<rect x="8" y="8" width="184" height="34" rx="14" fill="#38bdf8" fill-opacity="0.14"/>' +
          '<text x="100" y="30" text-anchor="middle" fill="#38bdf8" font-family="sans-serif" font-size="13" font-weight="700">ИСТОЧНИК</text>' +
          '<path d="M108 76 L72 134 H100 L92 178 L128 118 H100 Z" fill="#38bdf8"/>' +
          '<text x="100" y="216" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="18" font-weight="800">' + escSvg(truncSvg(parserName || 'Авто', 14)) + '</text>' +
          '<rect x="26" y="232" width="148" height="28" rx="14" fill="#0f172a" stroke="' + dotColor + '" stroke-opacity="0.45" stroke-width="1.2"/>' +
          '<circle cx="44" cy="246" r="5" fill="' + dotColor + '"/>' +
          '<text x="106" y="251" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="12" font-weight="700">' + escSvg(truncSvg(stText, 18)) + '</text>' +
          '</svg>';
        return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
      }

      function applyTorrentSearchBgPostersInDom() {
        try {
          if (typeof window.$ !== 'function') return;
          $('.card').each(function () {
            var el = this;
            var d = el.card_data || $(el).data('item');
            if (!d || (!d._ru_bg_poster && !d._ru_raw_torrent)) return;
            var $v = $(el).find('.card__view').first();
            if (!$v.length) return;
            if (d._ru_raw_torrent) $v.addClass('ru-tor-search-card');
            if (d._ru_bg_poster && $v.attr('data-ru-bg-poster') !== d._ru_bg_poster) {
              $v.attr('data-ru-bg-poster', d._ru_bg_poster);
              $v.addClass('ru-tor-has-bg');
              $v.css('background-image', 'url("' + d._ru_bg_poster + '")');
            }
          });
        } catch (e) {}
      }

      function makeSearchTorrentCard(t, idx, presetInfo, q) {
        var rawTitle = String(t.Title || t.title || 'Торрент');
        var sz = t.Size ? formatSizeGb(t.Size) : '';
        var sd = Number(t.Seeders || t.seeders || 0) || 0;
        var meta = (sz ? sz + ' · ' : '') + sd + ' сид.' + (t.Tracker ? (' · ' + t.Tracker) : '');
        var yearMatch = rawTitle.match(/\b(19\d{2}|20\d{2})\b/) || String(t.PublishDate || t.createTime || '').match(/\b(19\d{2}|20\d{2})\b/);
        var yr = yearMatch ? yearMatch[1] : '';
        var tmdbCard = (typeof getCachedTmdbCardForQuery === 'function') ? getCachedTmdbCardForQuery(q, rawTitle) : null;
        var bgPosterUrl = (tmdbCard && typeof resolveTmdbPosterUrl === 'function') ? resolveTmdbPosterUrl(tmdbCard) : '';
        var posterUri = buildTorrentPosterSvg(t, presetInfo || null, !!bgPosterUrl);
        var isBest = !!(presetInfo && presetInfo.isBest);
        var prefix = (presetInfo && presetInfo.ribbonText) ? (presetInfo.ribbonText + ': ') : '';
        return {
          id: presetInfo ? (909999990 - idx) : (910000000 + idx),
          title: isBest ? ('★ ' + rawTitle) : (prefix ? (prefix + rawTitle) : rawTitle),
          name: isBest ? ('★ ' + rawTitle) : (prefix ? (prefix + rawTitle) : rawTitle),
          original_title: meta,
          release_date: yr,
          img: posterUri,
          poster: posterUri,
          poster_path: '',
          _ru_raw_torrent: t,
          _ru_is_best_torrent: isBest,
          _ru_search_query: q,
          _ru_tmdb_card: tmdbCard,
          _ru_bg_poster: bgPosterUrl
        };
      }

      function mapTorrentResultsForSearch(rawList, q) {
        var list = Array.isArray(rawList) ? rawList.slice(0, 40) : [];
        if (!list.length) return [];
        var primaryTmdb = (typeof getCachedTmdbCardForQuery === 'function') ? getCachedTmdbCardForQuery(q, '') : null;
        var presetCards = [];
        var usedKeys = {};
        try {
          if (typeof buildQuickPickPresets === 'function' && getBool('torrents_quick_picks', true)) {
            var presets = buildQuickPickPresets(primaryTmdb || { id: 0, title: q, name: q }, list, 0);
            for (var pi = 0; pi < presets.length; pi++) {
              var pr = presets[pi];
              if (!pr || !pr.item) continue;
              var pk = getTorrentIdentityKey(pr.item);
              if (pk) usedKeys[pk] = true;
              presetCards.push(makeSearchTorrentCard(pr.item, pi, pr, q));
            }
          }
        } catch (ePr) {}

        var rest = list.filter(function (t) {
          var k = (typeof getTorrentIdentityKey === 'function') ? getTorrentIdentityKey(t) : '';
          return !k || !usedKeys[k];
        });
        rest.sort(function (a, b) {
          return (Number(b.Seeders || b.seeders || 0) || 0) - (Number(a.Seeders || a.seeders || 0) || 0);
        });
        var mapped = rest.map(function (t, idx) {
          return makeSearchTorrentCard(t, idx, null, q);
        });
        return [{
          title: 'Торренты: ' + q + ' (' + list.length + ')',
          results: mapped,
          total: list.length,
          _ru_preset_cards: presetCards,
          _ru_raw_count: list.length
        }];
      }

      var torrentSearchNet = null;

      function makeParserPickerSearchCard(q) {
        var curP = typeof getPrimaryParser === 'function' ? getPrimaryParser() : null;
        var pName = (curP && curP.name) ? curP.name : 'Авто';
        var pId = (curP && curP.id) ? curP.id : '';
        var pPoster = buildParserPickerPosterSvg(pName, pId);
        return {
          id: 909999997,
          title: '⚡ Выбор парсера (' + pName + ')',
          name: '⚡ Выбор парсера (' + pName + ')',
          original_title: 'Переключить парсер и повторить поиск',
          release_date: '',
          img: pPoster,
          poster: pPoster,
          poster_path: '',
          _ru_pick_parser_for_query: q
        };
      }

      function buildFallbackActionGroup(q) {
        var allPoster = buildAllTorrentsPosterSvg(0);
        return [{
          title: 'Поиск торрентов: ' + q,
          results: [
            {
              id: 909999999,
              title: '🔍 Открыть все торренты: ' + q,
              name: '🔍 Открыть все торренты: ' + q,
              original_title: 'Полный список раздач с фильтрами Lampa',
              release_date: '',
              img: allPoster,
              poster: allPoster,
              poster_path: '',
              _ru_open_native_torrents_query: q
            },
            makeParserPickerSearchCard(q)
          ],
          total: 2
        }];
      }

      function prependNativeActionCard(groups, q) {
        if (!Array.isArray(groups) || !groups.length) {
          return buildFallbackActionGroup(q);
        }
        var rawCount = Number(groups[0]._ru_raw_count || (groups[0].results ? groups[0].results.length : 0)) || 0;
        var presetCards = Array.isArray(groups[0]._ru_preset_cards) ? groups[0]._ru_preset_cards : [];
        var allPoster = buildAllTorrentsPosterSvg(rawCount);
        var actionCard = {
          id: 909999998,
          title: '🔍 Все торренты: ' + q,
          name: '🔍 Все торренты: ' + q,
          original_title: 'Открыть полный список с фильтрами',
          release_date: '',
          img: allPoster,
          poster: allPoster,
          poster_path: '',
          _ru_open_native_torrents_query: q
        };
        var parserCard = makeParserPickerSearchCard(q);
        if (Array.isArray(groups[0].results)) {
          // Порядок: 1) Пресеты быстрого выбора (★ Лучший выбор, 4K SDR, 4K HDR/DV, 1080p СРЕДНИЙ, 720p, Все сезоны) -> 2) 🔍 Все торренты -> 3) ⚡ Выбор парсера -> 4) Остальные раздачи
          groups[0].results.unshift(parserCard);
          groups[0].results.unshift(actionCard);
          for (var pc = presetCards.length - 1; pc >= 0; pc--) {
            groups[0].results.unshift(presetCards[pc]);
          }
          groups[0].total = groups[0].results.length;
        }
        return groups;
      }

      function directJackettSearch(q, done) {
        try {
          var rawUrl = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('jackett_url', '')) || '').trim();
          var apiKey = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('jackett_key', '')) || '').trim();
          if (!rawUrl && typeof getPrimaryParser === 'function') {
            var pp = getPrimaryParser();
            if (pp && pp.url) rawUrl = pp.url;
          }
          if (!rawUrl) { done(buildFallbackActionGroup(q)); return; }
          var base = rawUrl.replace(/\/+$/, '');
          if (!/^https?:\/\//i.test(base)) base = 'https://' + base;
          var urls = [
            base + '/api/v2.0/indexers/all/results?apikey=' + encodeURIComponent(apiKey) + '&Query=' + encodeURIComponent(q),
            base + '/api/v1.0/torrents?search=' + encodeURIComponent(q) + '&exact=false'
          ];

          if (torrentSearchNet && typeof torrentSearchNet.clear === 'function') {
            try { torrentSearchNet.clear(); } catch (eC) {}
          }
          var net = (window.Lampa && typeof Lampa.Reguest === 'function') ? new Lampa.Reguest() : null;
          torrentSearchNet = net;

          function tryUrl(idx) {
            if (idx >= urls.length) {
              done(buildFallbackActionGroup(q));
              return;
            }
            var u = urls[idx];
            if (net && typeof net.silent === 'function') {
              net.silent(
                u,
                function (parsed) {
                  try {
                    if (typeof parsed === 'string') parsed = JSON.parse(parsed);
                    var arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.Results) ? parsed.Results : []);
                    if (arr.length) {
                      done(prependNativeActionCard(mapTorrentResultsForSearch(arr, q), q));
                      return;
                    }
                  } catch (eP) {}
                  tryUrl(idx + 1);
                },
                function () { tryUrl(idx + 1); },
                false,
                { dataType: 'text' }
              );
              return;
            }
            var xhr = new XMLHttpRequest();
            torrentSearchXhr = xhr;
            xhr.open('GET', u, true);
            xhr.timeout = 8000;
            xhr.onload = function () {
              if (xhr.status >= 200 && xhr.status < 300) {
                try {
                  var parsed = JSON.parse(xhr.responseText || '{}');
                  var arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.Results) ? parsed.Results : []);
                  if (arr.length) {
                    done(prependNativeActionCard(mapTorrentResultsForSearch(arr, q), q));
                    return;
                  }
                } catch (eP2) {}
              }
              tryUrl(idx + 1);
            };
            xhr.onerror = function () { tryUrl(idx + 1); };
            xhr.ontimeout = function () { tryUrl(idx + 1); };
            xhr.send();
          }

          tryUrl(0);
        } catch (e) {
          done(buildFallbackActionGroup(q));
        }
      }

      var torrentSearchSource = {
        title: 'Торренты',
        search: function (params, oncomplite) {
          var rawQ = String((typeof params === 'string' ? params : (params && params.query)) || '').trim();
          // Lampa.Search передаёт params.query уже в URL-кодировке (%D0%A1%D0%BB...) — обязательно декодируем, чтобы не было двойного кодирования!
          var q = rawQ;
          try {
            if (/%[0-9A-Fa-f]{2}/.test(q)) q = decodeURIComponent(q);
          } catch (eDec) {}
          q = String(q || '').trim();
          if (!q || q.length < 2) {
            oncomplite([]);
            return;
          }
          ensureParserConfigured();
          var finished = false;
          function finishOnce(res) {
            if (finished) return;
            finished = true;
            oncomplite(Array.isArray(res) ? res : []);
            setTimeout(applyTorrentSearchBgPostersInDom, 80);
            setTimeout(applyTorrentSearchBgPostersInDom, 320);
            setTimeout(applyTorrentSearchBgPostersInDom, 900);
          }

          // Сначала ищем по всем типам раздач (фильмы + сериалы) через выбранный парсер без ограничения is_serial=1
          if (typeof queryFreeTextTorrentsFromParsers === 'function') {
            var freeGuard = setTimeout(function () {
              if (!finished) directJackettSearch(q, finishOnce);
            }, 7000);
            queryFreeTextTorrentsFromParsers(
              q,
              function (data) {
                clearTimeout(freeGuard);
                var list = (data && Array.isArray(data.Results)) ? data.Results : [];
                if (list.length) {
                  finishOnce(prependNativeActionCard(mapTorrentResultsForSearch(list, q), q));
                } else {
                  directJackettSearch(q, finishOnce);
                }
              },
              function () {
                clearTimeout(freeGuard);
                directJackettSearch(q, finishOnce);
              }
            );
            return;
          }
          directJackettSearch(q, finishOnce);
        },
        onCancel: function () {
          try { if (torrentSearchNet && typeof torrentSearchNet.clear === 'function') { torrentSearchNet.clear(); torrentSearchNet = null; } } catch (e0) {}
          try { if (torrentSearchXhr) { torrentSearchXhr.abort(); torrentSearchXhr = null; } } catch (e) {}
          try { if (window.Lampa && Lampa.Parser && typeof Lampa.Parser.clear === 'function') Lampa.Parser.clear(); } catch (e2) {}
        },
        params: {
          lazy: true,
          align_left: true,
          card_events: {
            onVisible: function () { applyTorrentSearchBgPostersInDom(); },
            onFocus: function () { applyTorrentSearchBgPostersInDom(); },
            onMenu: function (e, item) {
              if (item && item._ru_raw_torrent) {
                var fbCard = item._ru_tmdb_card || (item._ru_search_query ? { id: 0, title: item._ru_search_query, _ru_search_query: item._ru_search_query } : null);
                openDownloadChoiceMenu(item._ru_raw_torrent, fbCard, false);
                return false;
              }
            }
          }
        },
        onMore: function () {},
        onSelect: function (params, close) {
          try {
            var item = params && params.element;
            function buildNativeSearchCard(queryStr) {
              var matched = (typeof getCachedTmdbCardForQuery === 'function') ? getCachedTmdbCardForQuery(queryStr, '') : null;
              if (matched && matched.id) {
                matched._ru_free_text_search = true;
                return matched;
              }
              return { id: 0, title: queryStr, original_title: queryStr, release_date: '', _ru_free_text_search: true };
            }
            if (item && item._ru_pick_parser_for_query) {
              var pq = String(item._ru_pick_parser_for_query);
              openInlineParserPicker(function () {
                if (typeof close === 'function') close();
                openDirectTorrentSearch(buildNativeSearchCard(pq));
              });
              return;
            }
            if (item && item._ru_open_native_torrents_query) {
              if (typeof close === 'function') close();
              var nq = String(item._ru_open_native_torrents_query);
              openDirectTorrentSearch(buildNativeSearchCard(nq));
              return;
            }
            if (item && item._ru_raw_torrent) {
              if (typeof close === 'function') close();
              ensureTorrserverConfigured();
              var rawT = item._ru_raw_torrent;
              var cleanTitle = String(rawT.Title || rawT.title || item.title || 'Торрент').replace(/^★\s*/, '');
              var realCard = item._ru_tmdb_card || ((typeof getCachedTmdbCardForQuery === 'function') ? getCachedTmdbCardForQuery(item._ru_search_query || '', cleanTitle) : null);
              if (!realCard || !realCard.id) {
                var fallbackId = 0;
                if (window.Lampa && Lampa.Utils && typeof Lampa.Utils.hash === 'function') {
                  fallbackId = Math.abs(parseInt(String(Lampa.Utils.hash(cleanTitle)), 10) || 0);
                }
                if (!fallbackId) fallbackId = 800000000 + (cleanTitle.length * 131);
                realCard = {
                  id: fallbackId,
                  media_type: 'movie',
                  title: cleanTitle,
                  original_title: cleanTitle,
                  release_date: item.release_date || '',
                  img: item.img || '',
                  poster: item.poster || ''
                };
              } else {
                realCard = Object.assign({}, realCard);
              }
              var resolved = resolveTorrentMagnetAndFile(rawT, realCard);
              var normTor = Object.assign({}, rawT, {
                Title: cleanTitle,
                title: cleanTitle,
                MagnetUri: resolved.magnet || rawT.MagnetUri || rawT.magnet || '',
                Link: resolved.magnet || resolved.fileUrl || rawT.Link || rawT.link || '',
                Hash: resolved.hash || rawT.Hash || rawT.hash || ''
              });
              if (!normTor.MagnetUri && !normTor.Link) {
                noty('У этой раздачи нет magnet/ссылки — открываю общий список');
                openDirectTorrentSearch(buildNativeSearchCard(item._ru_search_query || cleanTitle));
                return;
              }
              // Дозагружаем полную карточку сериала (с массивом seasons из tv/<id>), чтобы Lampa.Torrent.start не падал в list$2
              var doLaunch = function (readyCard) {
                var targetCard = readyCard || realCard;
                if (typeof addToWatching === 'function') {
                  addToWatching(targetCard, normTor);
                }
                openSavedTorrent(normTor, targetCard);
              };
              if (typeof enrichTvCardBeforeTorrentStart === 'function' && isCardTv(realCard) && realCard.id) {
                enrichTvCardBeforeTorrentStart(realCard, doLaunch);
              } else {
                doLaunch(realCard);
              }
            }
          } catch (e) {
            logWarn('torrentSearchOnSelect', e);
          }
        }
      };

      Lampa.Search.addSource(torrentSearchSource);
      if (Lampa.Listener) {
        Lampa.Listener.follow('search', function () {
          scheduleUiTask('hide_ai_search_1', hideAiSearchTabInDom, 60);
          scheduleUiTask('hide_ai_search_2', hideAiSearchTabInDom, 250);
          scheduleUiTask('hide_ai_search_3', hideAiSearchTabInDom, 700);
        });
      }

    } catch (e) {
      logWarn('registerTorrentSearchTab', e);
    }
  }

  var activeTorsherSettingsSub = '';
  var torsherSettingsVisited = false;


  // --- Вариант 3А + П1 (v0.99.22): 5 разделов Торшера наверху + TorrServer + Расширения + нативный экран «Прочее» ---
  var cachedHiddenRightSettings = [];

  function getTopLevelRightSettingsOrder() {
    return [
      PLUGIN_ID + '_ui',
      PLUGIN_ID + '_torrents',
      PLUGIN_ID + '_lists',
      PLUGIN_ID + '_sync',
      PLUGIN_ID + '_maint',
      'server',
      'plugins',
      PLUGIN_ID + '_settings_other'
    ];
  }

  function isAllowedRightSettingsFolder(comp, title) {
    var c = String(comp || '').toLowerCase().trim();
    var p = PLUGIN_ID.toLowerCase();
    if (
      c === (p + '_ui') ||
      c === (p + '_torrents') ||
      c === (p + '_lists') ||
      c === (p + '_sync') ||
      c === (p + '_maint') ||
      c === (p + '_settings_other') ||
      c === 'server' ||
      c === 'plugins'
    ) return true;
    var t = String(title || '').toLowerCase().trim();
    if (/^(главная и интерфейс|торренты и парсеры|списки и просмотры|профили и синхронизация|обслуживание|torrserver|расширения|plugins|прочее)$/.test(t)) return true;
    return false;
  }

  function collectHiddenRightSettings($container) {
    var items = [];
    var seen = {};
    var p = PLUGIN_ID.toLowerCase();
    $container.find('.settings-folder[data-ru-hidden-setting="1"]').each(function () {
      var $el = $(this);
      var comp = String($el.attr('data-component') || '');
      if (comp.toLowerCase() === p) return; // старую обёртку Торшера в «Прочее» не дублируем
      var title = $.trim($el.find('.settings-folder__name').text() || $el.text() || comp);
      var key = (comp || title).toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = 1;
      items.push({ title: title || comp, comp: comp, $el: $el });
    });
    return items;
  }

  function populateNativeOtherSettingsScreen($body) {
    try {
      if (!$body || !$body.length || typeof window.$ !== 'function') return;
      var $target = $body.find('.scroll__body');
      if (!$target.length) $target = $body;
      $target.find('.ru-other-setting-param, .ru-other-setting-title').remove();

      // Обновляем список скрытых разделов перед рендером
      applyRightSettingsMenuSimplifier();
      var items = cachedHiddenRightSettings.slice();

      var $title = $('<div class="settings-param-title ru-other-setting-title"><span>Прочие настройки Lampa (' + items.length + ')</span></div>');
      $target.append($title);

      if (!items.length) {
        $target.append('<div class="settings-param selector ru-other-setting-param" data-type="button"><div class="settings-param__name">Скрытых разделов нет</div><div class="settings-param__descr">Все разделы сейчас отображаются в основном меню</div></div>');
      } else {
        for (var i = 0; i < items.length; i++) {
          (function (item) {
            var $row = $(
              '<div class="settings-param selector ru-other-setting-param" data-type="button">' +
                '<div class="settings-param__name">' + escapeHtmlSimple(item.title) + '</div>' +
                '<div class="settings-param__descr">Открыть раздел настроек Lampa</div>' +
              '</div>'
            );
            $row.on('hover:enter click', function (ev) {
              if (ev) { ev.preventDefault(); ev.stopPropagation(); }
              try {
                if (item.comp && window.Lampa && Lampa.Settings && typeof Lampa.Settings.create === 'function') {
                  Lampa.Settings.create(item.comp);
                } else if (item.$el && item.$el.length) {
                  item.$el.trigger('hover:enter');
                }
              } catch (eCr) {
                try { if (item.$el && item.$el.length) item.$el.trigger('hover:enter'); } catch (eCr2) {}
              }
            });
            $target.append($row);
          })(items[i]);
        }
      }

      try {
        if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.collectionSet === 'function') {
          Lampa.Controller.collectionSet($body);
          if (typeof Lampa.Controller.collectionFocus === 'function') {
            Lampa.Controller.collectionFocus(false, $body);
          }
        }
      } catch (eCtrl) {}
    } catch (ePop) {}
  }

  var isApplyingRightSettings = false;

  function ensureRightSettingsTouchCloseGuard() {
    try {
      if (typeof window.$ !== 'function') return;
      var isTv = !!(window.Lampa && Lampa.Platform && typeof Lampa.Platform.tv === 'function' && Lampa.Platform.tv());
      var $settings = $('.settings');
      if (!$settings.length) return;

      // 1) Кнопка «✕» в шапке правого меню на смартфонах/планшетах (для надёжного выхода при конфликте жестов Android)
      if (!isTv) {
        var $head = $settings.find('.settings__head').first();
        if ($head.length && !$head.find('.ru-settings-close-btn').length) {
          var $closeBtn = $('<div class="ru-settings-close-btn" role="button" aria-label="Закрыть настройки">✕</div>');
          var lastCloseTap = 0;
          $closeBtn.on('click touchend', function (ev) {
            if (ev) {
              if (typeof ev.preventDefault === 'function') ev.preventDefault();
              if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
            }
            var nowC = Date.now();
            if (nowC - lastCloseTap < 350) return;
            lastCloseTap = nowC;
            if (typeof closeSettingsCompletely === 'function') closeSettingsCompletely();
          });
          $head.append($closeBtn);
        }
      }

      // 2) Страховка тапа по затемнённому фону .settings__layer: если контроллер сбился на 'content', всё равно закрываем настройки
      var $layer = $settings.find('.settings__layer').first();
      if ($layer.length && !$layer.attr('data-ru-layer-guard')) {
        $layer.attr('data-ru-layer-guard', '1');
        $layer.on('click', function () {
          setTimeout(function () {
            try {
              if (typeof isRightSettingsDomOpen === 'function' && isRightSettingsDomOpen()) {
                var en = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') ? Lampa.Controller.enabled() : null;
                var enName = en && en.name ? String(en.name) : '';
                if (enName !== 'settings' && enName !== 'settings_component' && typeof closeSettingsCompletely === 'function') {
                  closeSettingsCompletely();
                }
              }
            } catch (eLg) {}
          }, 90);
        });
      }
    } catch (eGuard) {}
  }

  function applyRightSettingsMenuSimplifier($rootHint) {
    if (isApplyingRightSettings) return false;
    isApplyingRightSettings = true;
    try {
      if (typeof window.$ !== 'function') return false;
      var otherCompId = PLUGIN_ID + '_settings_other';
      var simplifyOn = getBool('simplify_lampa_menus', true);
      var orderList = getTopLevelRightSettingsOrder();

      // Чистим устаревший класс с body на случай обновления с v0.99.24
      try {
        if (document && document.body && document.body.classList) {
          document.body.classList.remove('ru-simplify-settings');
        }
      } catch (eBodyCls) {}

      // Собираем уникальные контейнеры с .settings-folder
      var roots = [];
      if ($rootHint && $rootHint.length) roots.push($rootHint);
      try {
        if (window.Lampa && Lampa.Settings && typeof Lampa.Settings.main === 'function') {
          var mainObj = Lampa.Settings.main();
          if (mainObj && typeof mainObj.render === 'function') {
            var $mr = $(mainObj.render());
            if ($mr.length) roots.push($mr);
          }
        }
      } catch (eMr) {}
      var $domSettings = $('.settings .settings-main, .settings .settings__body, .settings');
      if ($domSettings.length) roots.push($domSettings);

      var seenContainers = [];
      var touched = false;
      for (var rIdx = 0; rIdx < roots.length; rIdx++) {
        var $r = roots[rIdx];
        var $folders = $r.find('.settings-folder');
        if (!$folders.length) continue;

        var $container = $folders.first().parent();
        if (!$container || !$container.length) continue;
        var domCont = $container[0];
        if (seenContainers.indexOf(domCont) !== -1) continue;
        seenContainers.push(domCont);

        var $otherRow = $container.find('.settings-folder[data-component="' + otherCompId + '"]');
        var $oldWrapper = $container.find('.settings-folder[data-component="' + PLUGIN_ID + '"]');
        if ($oldWrapper.length && !$oldWrapper.hasClass('ru-settings-hidden')) {
          $oldWrapper.removeClass('selector').addClass('ru-settings-hidden hide');
        }

        if (!simplifyOn) {
          if ($otherRow.length && !$otherRow.hasClass('ru-settings-hidden')) {
            $otherRow.removeClass('selector').addClass('ru-settings-hidden hide');
          }
          $folders.filter('[data-ru-hidden-setting="1"]').each(function () {
            $(this)
              .removeAttr('data-ru-hidden-setting')
              .removeClass('ru-settings-hidden hide')
              .addClass('selector')
              .css('display', '');
          });
          cachedHiddenRightSettings = [];
          touched = true;
          continue;
        }

        var hiddenCount = 0;
        $folders.each(function () {
          var $f = $(this);
          var comp = String($f.attr('data-component') || '');
          if (comp === PLUGIN_ID) {
            if (!$f.hasClass('ru-settings-hidden')) {
              $f.removeClass('selector').addClass('ru-settings-hidden hide');
            }
            return;
          }
          var title = $.trim($f.find('.settings-folder__name').text() || $f.text() || comp);
          if (isAllowedRightSettingsFolder(comp, title)) {
            if ($f.attr('data-ru-hidden-setting') === '1' || $f.hasClass('ru-settings-hidden') || !$f.hasClass('selector')) {
              $f.removeAttr('data-ru-hidden-setting').removeClass('ru-settings-hidden hide').addClass('selector').css('display', '');
            }
            return;
          }
          if ($f.attr('data-ru-hidden-setting') !== '1' || !$f.hasClass('ru-settings-hidden') || $f.hasClass('selector')) {
            $f.attr('data-ru-hidden-setting', '1').removeClass('selector').addClass('ru-settings-hidden hide');
          }
          hiddenCount++;
        });

        cachedHiddenRightSettings = collectHiddenRightSettings($container);

        if ($otherRow.length) {
          if (hiddenCount > 0) {
            if ($otherRow.hasClass('ru-settings-hidden') || !$otherRow.hasClass('selector')) {
              $otherRow.removeClass('ru-settings-hidden hide').addClass('selector').css('display', '');
            }
          } else {
            if (!$otherRow.hasClass('ru-settings-hidden')) {
              $otherRow.removeClass('selector').addClass('ru-settings-hidden hide');
            }
          }
        }

        // Идемпотентная сортировка (по data-component ИЛИ по тексту заголовка): перемещаем узлы ТОЛЬКО если порядок реально нарушен
        var titleByKey = {};
        titleByKey[PLUGIN_ID + '_ui'] = 'главная и интерфейс';
        titleByKey[PLUGIN_ID + '_torrents'] = 'торренты и парсеры';
        titleByKey[PLUGIN_ID + '_lists'] = 'списки и просмотры';
        titleByKey[PLUGIN_ID + '_sync'] = 'профили и синхронизация';
        titleByKey[PLUGIN_ID + '_maint'] = 'обслуживание';
        titleByKey['server'] = 'torrserver';
        titleByKey['plugins'] = 'расширения';
        titleByKey[otherCompId] = 'прочее';

        var desiredDom = [];
        for (var oIdx = 0; oIdx < orderList.length; oIdx++) {
          var compKey = orderList[oIdx];
          if (compKey === otherCompId && hiddenCount <= 0) continue;
          var foundNode = null;
          $container.children('.settings-folder').each(function () {
            if (foundNode) return;
            var $c = $(this);
            var dc = String($c.attr('data-component') || '').toLowerCase().trim();
            var dt = $.trim($c.find('.settings-folder__name').text() || $c.text() || '').toLowerCase();
            if ((dc && dc === compKey.toLowerCase()) || (titleByKey[compKey] && dt === titleByKey[compKey])) {
              foundNode = this;
            }
          });
          if (foundNode && desiredDom.indexOf(foundNode) === -1) desiredDom.push(foundNode);
        }
        var currentVisibleDom = [];
        $container.children('.settings-folder').each(function () {
          if (!$(this).hasClass('ru-settings-hidden')) currentVisibleDom.push(this);
        });
        var needsReorder = desiredDom.length !== currentVisibleDom.length;
        if (!needsReorder) {
          for (var k = 0; k < desiredDom.length; k++) {
            if (desiredDom[k] !== currentVisibleDom[k]) { needsReorder = true; break; }
          }
        }
        if (needsReorder && desiredDom.length) {
          for (var mIdx = desiredDom.length - 1; mIdx >= 0; mIdx--) {
            $container.prepend(desiredDom[mIdx]);
          }
        }

        touched = true;
      }
      ensureRightSettingsTouchCloseGuard();
      return touched;
    } catch (eAp) {
      return false;
    } finally {
      setTimeout(function () { isApplyingRightSettings = false; }, 0);
    }
  }

  function installRightSettingsMenuSimplifier(opts) {
    try {
      if (window.__ru_right_settings_simplifier_ver && window.__ru_right_settings_simplifier_ver >= PLUGIN_VER_NUM) return;
      window.__ru_right_settings_simplifier_ver = PLUGIN_VER_NUM;
      var skipImmediate = !!(opts && opts.skipImmediate);

      var scheduleApply = function ($hint) {
        var done = applyRightSettingsMenuSimplifier($hint);
        if (!done) {
          setTimeout(function () { applyRightSettingsMenuSimplifier($hint); }, 80);
        }
      };

      // 1) При старте: сразу выставляем CSS-класс и применяем при наличии DOM (пропускаем при горячей установке внутри Расширений)
      if (!skipImmediate) {
        scheduleApply();
        setTimeout(function () { applyRightSettingsMenuSimplifier(); }, 1000);
      }

      // 2) Хук Lampa.Settings.listener('open') — в т.ч. наполняем нативный экран «Прочее» (Вариант П1)
      if (window.Lampa && Lampa.Settings && Lampa.Settings.listener && typeof Lampa.Settings.listener.follow === 'function') {
        Lampa.Settings.listener.follow('open', function (e) {
          if (e && e.name === (PLUGIN_ID + '_settings_other') && e.body) {
            populateNativeOtherSettingsScreen($(e.body));
            return;
          }
          if (e && e.name === (PLUGIN_ID + '_sync') && e.body) {
            updateSyncOnboardingParamVisibility($(e.body));
          }
          scheduleApply(e && e.body ? $(e.body) : null);
        });
      }

      // 3) Вызов applyRightSettingsMenuSimplifier при переходе в Настройки встроен в единый Lampa.Controller.toggle (04_ui_events_menu.js)

      // 4) MutationObserver: реагирует только на появление новых необработанных .settings-folder (игнорирует собственные правки)
      if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.body && !window.__ru_settings_mut_obs) {
        var mutTimer = null;
        var obs = new MutationObserver(function (mutations) {
          if (isApplyingRightSettings) return;
          var relevant = false;
          for (var i = 0; i < mutations.length; i++) {
            var m = mutations[i];
            if (m.addedNodes && m.addedNodes.length) {
              for (var j = 0; j < m.addedNodes.length; j++) {
                var n = m.addedNodes[j];
                if (n && n.nodeType === 1 && n.classList && (n.classList.contains('settings') || (n.classList.contains('settings-folder') && !n.hasAttribute('data-ru-hidden-setting')) || (typeof n.querySelector === 'function' && n.querySelector('.settings-folder:not([data-ru-hidden-setting])')))) {
                  relevant = true;
                  break;
                }
              }
            }
            if (relevant) break;
          }
          if (!relevant) return;
          if (mutTimer) clearTimeout(mutTimer);
          mutTimer = setTimeout(function () {
            mutTimer = null;
            applyRightSettingsMenuSimplifier();
          }, 30);
        });
        obs.observe(document.body, { childList: true, subtree: false });
        window.__ru_settings_mut_obs = obs;
      }
    } catch (eSimp) {}
  }

  function installTorsherSettingsBackGuard() {
    try {
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.back === 'function') {
        wrapLampaApi(Lampa.Controller, 'back', 'controller_settings_back_guard', function (origCtrlBack) {
          return function () {
            try {
              if (activeTorsherSettingsSub) {
                var ctrlEn = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') ? Lampa.Controller.enabled() : null;
                var ctrlName = ctrlEn && ctrlEn.name ? String(ctrlEn.name) : '';
                // Если открыт Select/Modal/Input поверх подменю — пусть Back сначала закроет его
                if (ctrlName && ctrlName !== 'settings_component' && ctrlName !== 'settings') {
                  return origCtrlBack.apply(this, arguments);
                }
                var isSettingsOpen = typeof window.$ === 'function' ? ($('.settings').length > 0 && !$('.settings').hasClass('hide')) : true;
                if (isSettingsOpen && window.Lampa && Lampa.Settings && typeof Lampa.Settings.create === 'function') {
                  activeTorsherSettingsSub = '';
                  Lampa.Settings.create(PLUGIN_ID);
                  return;
                }
                activeTorsherSettingsSub = '';
              }
            } catch (e) {
              logSilentError('settings:back_guard', e);
            }
            return origCtrlBack.apply(this, arguments);
          };
        }, { _ruSettingsGuarded: true });
      }
    } catch (e) {
      logWarn('installTorsherSettingsBackGuard', e);
    }
  }

  function openSettingsSubmenu(subId) {
    try {
      installRightSettingsMenuSimplifier({ skipImmediate: isHotInstall });
      torsherSettingsVisited = true;
      activeTorsherSettingsSub = '';
      if (window.Lampa && Lampa.Settings && typeof Lampa.Settings.create === 'function') {
        Lampa.Settings.create(subId);
      }
    } catch (e) {
      activeTorsherSettingsSub = '';
      logWarn('openSettingsSubmenu:' + subId, e);
    }
  }

  // Декларативные хелперы регистрации настроек (Этап 3, v0.90)
  function addSettingsTitle(component, name) {
    Lampa.SettingsApi.addParam({
      component: component,
      param: { type: 'title' },
      field: { name: name }
    });
  }

  function addSettingsButton(component, idSuffix, name, description, onChange) {
    Lampa.SettingsApi.addParam({
      component: component,
      param: { name: PLUGIN_ID + '_' + idSuffix, type: 'button' },
      field: { name: name, description: description || '' },
      onChange: onChange
    });
  }

  function addSettingsButtons(component, list) {
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      addSettingsButton(component, b.id, b.name, b.desc, b.onChange);
    }
  }

  var DEVICE_LOCAL_SETTING_KEYS = {
    lite_mode: true,
    local_home_per_device: true,
    splash_mode: true,
    dl_action_mode: true,
    force_builtin_player: true,
    travel_mode_preset: true,
    sync_ask_account: true,
    sync_hide_lampa_profile: true
  };

  function notifyProfileSettingChanged(key) {
    if (DEVICE_LOCAL_SETTING_KEYS[key]) return;
    if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
    if (typeof scheduleSyncPush === 'function') scheduleSyncPush('setting_' + key, 1500);
  }

  function addSettingsTrigger(component, key, name, description, defVal, onAfter) {
    Lampa.SettingsApi.addParam({
      component: component,
      param: { name: PLUGIN_ID + '_' + key, type: 'trigger', default: !!defVal },
      field: { name: name, description: description || '' },
      onChange: function (value) {
        var b = value === true || value === 'true';
        setBool(key, b);
        notifyProfileSettingChanged(key);
        if (typeof onAfter === 'function') onAfter(b);
      }
    });
  }

  function addSettingsSelect(component, key, name, description, values, defVal, onAfter) {
    Lampa.SettingsApi.addParam({
      component: component,
      param: { name: PLUGIN_ID + '_' + key, type: 'select', values: values, default: defVal },
      field: { name: name, description: description || '' },
      onChange: function (value) {
        Lampa.Storage.set(PLUGIN_ID + '_' + key, String(value));
        notifyProfileSettingChanged(key);
        if (typeof onAfter === 'function') onAfter(String(value));
      }
    });
  }

  function hasActiveCloudAccount() {
    try {
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      return !!(acc && (acc.token || acc.key));
    } catch (e) {
      return false;
    }
  }

  function updateSyncOnboardingParamVisibility($body) {
    try {
      if (!$body || !$body.length) return;
      var paramName = PLUGIN_ID + '_sync_onboarding_btn';
      var $item = $body.find('[data-name="' + paramName + '"]');
      if (!$item.length) return;
      if (hasActiveCloudAccount()) {
        $item.removeClass('selector focus').addClass('hide').css('display', 'none');
        try {
          if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.collectionSet === 'function') {
            Lampa.Controller.collectionSet($body);
            if (typeof Lampa.Controller.collectionFocus === 'function') {
              Lampa.Controller.collectionFocus(false, $body);
            }
          }
        } catch (eCtrl) {}
      } else {
        $item.removeClass('hide').addClass('selector').css('display', '');
      }
    } catch (e) {}
  }

  function addSettingsSection() {
    try {
      if (!window.Lampa || !Lampa.SettingsApi) return;

      var COMP_UI = PLUGIN_ID + '_ui';
      var COMP_TORRENTS = PLUGIN_ID + '_torrents';
      var COMP_LISTS = PLUGIN_ID + '_lists';
      var COMP_SYNC = PLUGIN_ID + '_sync';
      var COMP_MAINT = PLUGIN_ID + '_maint';
      var COMP_OTHER = PLUGIN_ID + '_settings_other';

      Lampa.SettingsApi.addComponent({
        component: PLUGIN_ID,
        name: 'Торшер',
        icon: getTorsherLampIconSvg('#f5c518')
      });

      // Вариант 3А: 5 разделов Торшера вынесены на верхний уровень правого меню Настройки с собственными иконками
      var subDefs = [
        {
          id: COMP_UI,
          name: 'Главная и интерфейс',
          icon: getTorsherLampIconSvg('#f5c518')
        },
        {
          id: COMP_TORRENTS,
          name: 'Торренты и парсеры',
          icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#f5c518" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>'
        },
        {
          id: COMP_LISTS,
          name: 'Списки и просмотры',
          icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#f5c518" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>'
        },
        {
          id: COMP_SYNC,
          name: 'Профили и синхронизация',
          icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#f5c518" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5"/><path d="M16 11.5a3 3 0 1 0 0-6"/><path d="M21 19c0-2.4-1.6-4.4-4-5"/></svg>'
        },
        {
          id: COMP_MAINT,
          name: 'Обслуживание',
          icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#f5c518" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6a1.8 1.8 0 0 0 2.6 2.6l5.6-5.6a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.6-2.6 2.3-2.3z"/></svg>'
        }
      ];
      subDefs.forEach(function (sd) {
        Lampa.SettingsApi.addComponent({
          component: sd.id,
          name: sd.name,
          icon: sd.icon
        });
      });

      // Вариант П1: Регистрируем «Прочее» как нативный компонент Lampa SettingsApi (исключает ошибку Template not found!)
      Lampa.SettingsApi.addComponent({
        component: COMP_OTHER,
        name: 'Прочее',
        icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none"><circle cx="5" cy="12" r="2" fill="currentColor"></circle><circle cx="12" cy="12" r="2" fill="currentColor"></circle><circle cx="19" cy="12" r="2" fill="currentColor"></circle></svg>'
      });

      // Разделы уже на верхнем уровне Настроек — кнопка «← Назад в Торшер» больше не нужна
      function addBackToMainParam() {}

      function applyAndRefreshHome() {
        settingsDirty = false;
        startModeDirty = false;
        clearCache();
        if (typeof requestBackgroundPull === 'function') requestBackgroundPull('refresh_main', 2000);
        if (currentMode === 'standard') {
          Lampa.Activity.replace({
            url: '',
            title: 'Главная',
            component: 'main',
            source: Lampa.Storage.field('source') || 'tmdb',
            page: 1
          });
        } else {
          reloadMain(currentMode, false);
        }
      }

      // === ГЛАВНОЕ КОМПАКТНОЕ МЕНЮ ТОРШЕРА (5 РАЗДЕЛОВ) ===
      addSettingsButtons(PLUGIN_ID, [
        { id: 'grp_ui', name: '🏠 Главная и интерфейс', desc: 'Старт, таймеры, «Моя комбинация», порядок рядов, золотой стиль, анимация, шапка', onChange: function () { openSettingsSubmenu(COMP_UI); } },
        { id: 'grp_torrents', name: '🎬 Торренты, парсеры и скачивание', desc: 'Публичные парсеры, автоподбор качества (локально), торрент-клиент, автозапуск', onChange: function () { openSettingsSubmenu(COMP_TORRENTS); } },
        { id: 'grp_lists', name: '📺 Списки и просмотры', desc: 'Смотрю сейчас, Избранное, Просмотрено, новые серии онгоингов, детский режим', onChange: function () { openSettingsSubmenu(COMP_LISTS); } },
        { id: 'grp_sync', name: '☁ Синхронизация и профили', desc: 'Сервер синхронизации, ключ, аккаунты Торшера, ручная синхронизация', onChange: function () { openSettingsSubmenu(COMP_SYNC); } },
        { id: 'grp_maint', name: '🛠 Обслуживание', desc: 'Применить главную, кэш, резервная копия, сброс · ' + PLUGIN_VER, onChange: function () { openSettingsSubmenu(COMP_MAINT); } },
        { id: 'apply_quick', name: '↻ Применить и обновить главную', desc: 'Торшер ' + PLUGIN_VER + ' — перерисовать главную с текущими настройками', onChange: applyAndRefreshHome }
      ]);

      // === 1. ГЛАВНАЯ И ИНТЕРФЕЙС (включая «Мою комбинацию») ===
      addBackToMainParam(COMP_UI);
      addSettingsTitle(COMP_UI, 'Запуск и оформление');

      function getStartModeDisplayLabel(val) {
        if (!val || val === 'ask') return 'Спрашивать при запуске (окно выбора)';
        if (val === 'standard') return 'Стандартная главная Lampa';
        return getTitleForMode(val);
      }

      function applyPickedStartMode(val) {
        Lampa.Storage.set(PLUGIN_ID + '_start_mode', val);
        if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
        if ((typeof isLocalHomePerDevice !== 'function' || !isLocalHomePerDevice()) && typeof scheduleSyncPush === 'function') {
          scheduleSyncPush('start_mode', 1200);
        }
        startModeDirty = true;
        if (val !== 'ask') {
          Lampa.Storage.set(PLUGIN_ID + '_last_mode', val);
          if (val !== 'standard') {
            currentMode = val;
            pendingMode = val;
            settingsDirty = true;
          } else {
            currentMode = 'standard';
            pendingMode = null;
          }
        }
        noty('Стартовый экран: ' + getStartModeDisplayLabel(val));
        openSettingsSubmenu(COMP_UI);
      }

      function getIdenticalSubmenuItems(groupKey) {
        var orderLabel = getBool('world_first', false) ? 'Мир → Наше' : 'Наше → Мир';
        var cartOrder = getBool('world_first', false) ? 'Мир → Наше → СССР' : 'Наше → СССР → Мир';
        if (groupKey === 'combo') {
          var arr = [{ title: 'Моя комбинация', subtitle: 'Настраиваемая витрина', mode: 'combo' }];
          for (var ci = 0; ci < COMBO_PRESETS.length; ci++) {
            arr.push({ title: COMBO_PRESETS[ci].title, subtitle: COMBO_PRESETS[ci].subtitle || 'Готовый пресет', mode: COMBO_PRESETS[ci].mode });
          }
          return arr;
        }
        if (groupKey === 'all_movies') {
          return [
            { title: 'Фильмы: Новые, лучшие и классика', subtitle: orderLabel + ' (7 рядов)', mode: 'all_movies' },
            { title: 'Фильмы по жанрам', subtitle: '12 жанров — ' + orderLabel + ' (48 рядов)', mode: 'all_movies_genres' }
          ];
        }
        if (groupKey === 'all_tv') {
          return [
            { title: 'Сериалы: Новые, лучшие и классика', subtitle: orderLabel + ' (6 рядов)', mode: 'all_tv' },
            { title: 'Сериалы по жанрам', subtitle: '9 жанров — ' + orderLabel + ' (36 рядов)', mode: 'all_tv_genres' }
          ];
        }
        if (groupKey === 'all_cartoons') {
          return [
            { title: 'Все мультфильмы (Наше + СССР + Мир)', subtitle: cartOrder + ' (12 рядов)', mode: 'all_cartoons' },
            { title: 'Полнометражные мультфильмы', subtitle: 'Новые, лучшие и советские', mode: 'all_cartoons_movie' },
            { title: 'Мультсериалы', subtitle: 'Новые, лучшие и классика', mode: 'all_cartoons_tv' },
            { title: 'Советские мультфильмы и детское (СССР)', subtitle: 'Мультфильмы, мультсериалы и детские фильмы', mode: 'ru_soviet_kids' },
            { title: 'Аниме-сказки и фильмы', subtitle: 'Полнометражное японское аниме', mode: 'anime_movies' }
          ];
        }
        if (groupKey === 'ru') {
          return [
            { title: 'Наше кино (главная)', subtitle: 'Новые и лучшие с 1992 г., советское (12 рядов)', mode: 'ru' },
            { title: 'Наше кино: Фильмы (жанры)', subtitle: '12 жанров — новые и лучшие с 1992 г.', mode: 'ru_movies' },
            { title: 'Наше кино: Сериалы (жанры)', subtitle: '9 жанров — новые и лучшие с 1992 г.', mode: 'ru_tv' },
            { title: 'Наше кино: Мультфильмы', subtitle: 'Новые, лучшие и советские (6 рядов)', mode: 'ru_cartoons' },
            { title: 'Советское кино (до 1991)', subtitle: 'Фильмы, сериалы, мультфильмы и детское (5 рядов)', mode: 'ru_soviet' }
          ];
        }
        if (groupKey === 'world') {
          return [
            { title: 'Мир (главная)', subtitle: 'Новые и лучшие с 2000 г., классика (12 рядов)', mode: 'world' },
            { title: 'Мир: Фильмы (жанры)', subtitle: '12 жанров — новые и лучшие с 2000 г.', mode: 'world_movies' },
            { title: 'Мир: Сериалы (жанры)', subtitle: '9 жанров — новые и лучшие с 2000 г.', mode: 'world_tv' },
            { title: 'Мир: Мультфильмы', subtitle: 'Новые, лучшие и классика 1960–1999 (6 рядов)', mode: 'world_cartoons' },
            { title: 'Мировая классика (1960–1999)', subtitle: 'Фильмы, сериалы, мультфильмы и мультсериалы (4 ряда)', mode: 'world_classic' },
            { title: 'Стандартная главная Lampa', subtitle: 'Оригинальная витрина Lampa без фильтров', mode: 'standard' }
          ];
        }
        if (groupKey === 'tr') {
          return [
            { title: 'Турецкое (главная)', subtitle: 'Новые и лучшие сериалы и фильмы (4 ряда)', mode: 'tr' },
            { title: 'Турецкие сериалы (жанры)', subtitle: '5 жанров — новые и лучшие с 2005 г.', mode: 'tr_tv' },
            { title: 'Турецкие фильмы (жанры)', subtitle: '5 жанров — новые и лучшие с 2005 г.', mode: 'tr_movies' }
          ];
        }
        if (groupKey === 'kr') {
          return [
            { title: 'Корейское (главная)', subtitle: 'Новые и лучшие сериалы и фильмы (4 ряда)', mode: 'kr' },
            { title: 'Корейские фильмы (жанры)', subtitle: '12 жанров — новые и лучшие с 2000 г.', mode: 'kr_movies' },
            { title: 'Корейские сериалы (жанры)', subtitle: '9 жанров — новые и лучшие с 2000 г.', mode: 'kr_tv' }
          ];
        }
        if (groupKey === 'in') {
          return [
            { title: 'Индийское (главная)', subtitle: 'Новинки, лучшее, Южная Индия, триллеры, классика и сериалы (6 рядов)', mode: 'in' },
            { title: 'Индийские фильмы по жанрам', subtitle: '8 жанров: масала-экшен, мелодрамы, триллеры, эпосы, музыкальные', mode: 'in_movies' },
            { title: 'Болливуд и Южная Индия', subtitle: 'Отдельно хинди (Болливуд) и телугу/тамильский/малаялам/каннада', mode: 'in_regions' },
            { title: 'Индийские сериалы', subtitle: 'Новинки, лучшие и жанры веб-сериалов (5 рядов)', mode: 'in_tv' }
          ];
        }
        if (groupKey === 'anime') {
          return [
            { title: 'Японское аниме (главная)', subtitle: 'Романтика, добрые сериалы и фильмы без 18+ (6 рядов)', mode: 'anime' },
            { title: 'Японское аниме: Сериалы (жанры)', subtitle: '5 жанров — романтика, фэнтези, повседневность (10 рядов)', mode: 'anime_tv' },
            { title: 'Японское аниме: Фильмы (жанры)', subtitle: '5 жанров — мелодрамы, сказки, драмы (10 рядов)', mode: 'anime_movies' },
            { title: 'Японское аниме: Экшен, фантастика и триллеры', subtitle: 'Сёнэн, киберпанк, детективы и фильмы (5 рядов)', mode: 'anime_action' }
          ];
        }
        if (groupKey === 'shows') {
          return [
            { title: 'ТВ-шоу (РФ) — главная', subtitle: 'Новинки, юмор, танцы/музыка, телеигры, реалити (10 рядов)', mode: 'shows' },
            { title: 'ТВ-шоу (РФ) по направлениям', subtitle: 'Юмор, музыка, викторины, реалити, ток-шоу, док и классика (12 рядов)', mode: 'shows_genres' }
          ];
        }
        return [];
      }

      function openStartModeHierarchyPicker() {
        var cur = getStartMode();
        var topItems = [
          { title: (cur === 'ask' ? '✓ ' : '') + 'Спрашивать при запуске (окно выбора)', subtitle: 'Показывать меню выбора при старте Lampa', directMode: 'ask', selected: cur === 'ask' },
          { title: 'Моя комбинация ▸', subtitle: 'Своя витрина и 6 тематических пресетов', groupKey: 'combo' },
          { title: 'Все фильмы ▸', subtitle: 'Новые, лучшие, классика и 12 жанров', groupKey: 'all_movies' },
          { title: 'Все сериалы ▸', subtitle: 'Новые, лучшие, классика и 9 жанров', groupKey: 'all_tv' },
          { title: 'Мультфильмы ▸', subtitle: 'Все мультфильмы, полнометражные, мультсериалы, СССР', groupKey: 'all_cartoons' },
          { title: 'Наше кино ▸', subtitle: 'Главная, фильмы, сериалы, мультфильмы, СССР', groupKey: 'ru' },
          { title: 'Мир ▸', subtitle: 'Главная, фильмы, сериалы, мультфильмы, классика', groupKey: 'world' },
          { title: 'Турецкое ▸', subtitle: 'Главная, сериалы и фильмы по жанрам', groupKey: 'tr' },
          { title: 'Корейское ▸', subtitle: 'Главная, фильмы и сериалы по жанрам', groupKey: 'kr' },
          { title: 'Индийское ▸', subtitle: 'Главная, жанры, Болливуд/Южная Индия и сериалы', groupKey: 'in' },
          { title: 'Японское аниме ▸', subtitle: 'Главная, сериалы, фильмы, экшен', groupKey: 'anime' },
          { title: 'ТВ-шоу (РФ) ▸', subtitle: 'Главная и по направлениям', groupKey: 'shows' },
          { title: (cur === 'standard' ? '✓ ' : '') + 'Стандартная главная Lampa', subtitle: 'Оригинальная витрина Lampa без фильтров', directMode: 'standard', selected: cur === 'standard' }
        ];
        Lampa.Select.show({
          title: 'Режим при запуске (' + getStartModeDisplayLabel(cur) + ')',
          _ru_custom_select: true,
          items: topItems,
          onSelect: function (sel) {
            if (!sel) return;
            if (sel.directMode) {
              applyPickedStartMode(sel.directMode);
              return;
            }
            if (sel.groupKey) {
              var subList = getIdenticalSubmenuItems(sel.groupKey).map(function (it) {
                var isCur = it.mode === cur;
                return {
                  title: (isCur ? '✓ ' : '') + it.title,
                  subtitle: it.subtitle,
                  mode: it.mode,
                  selected: isCur
                };
              });
              Lampa.Select.show({
                title: sel.title.replace(/\s*▸$/, '') + ' — выберите стартовый экран',
                _ru_custom_select: true,
                items: subList,
                onSelect: function (sub) {
                  if (sub && sub.mode) applyPickedStartMode(sub.mode);
                },
                onBack: function () { setTimeout(openStartModeHierarchyPicker, 40); }
              });
            }
          },
          onBack: function () { backToController('settings_component'); }
        });
      }

      function markDirty() { settingsDirty = true; }
      addSettingsButton(COMP_UI, 'start_mode_btn', 'Режим при запуске', 'Сейчас: ' + getStartModeDisplayLabel(getStartMode()) + ' (полная структура как в левом меню)', openStartModeHierarchyPicker);
      addSettingsTrigger(COMP_UI, 'local_home_per_device', 'Своя главная страница для этого устройства', 'По умолчанию главная страница профиля синхронизируется между устройствами. Включите, чтобы задавать свой стартовый экран отдельно', false);
      addSettingsTrigger(COMP_UI, 'disable_all_timers', '⏱ Выключить все таймеры', 'Отключает все таймеры обратного отсчёта и автопереходы (стартовое окно, «Кто смотрит?», меню долгого нажатия, советы друзей, Undo, превью Play). По умолчанию включено — выключите, чтобы вернуть таймеры', true);
      addSettingsSelect(COMP_UI, 'start_timer_sec', 'Таймер стартового окна', 'Через сколько секунд автоматически открыть последний режим (работает, если выключена опция «Выключить все таймеры»)', { '0': 'Выкл (без автозапуска)', '5': '5 секунд', '8': '8 секунд', '12': '12 секунд' }, '8');
      addSettingsSelect(COMP_UI, 'splash_mode', 'Анимация Торшера при запуске', 'Золотая заставка с версией ' + PLUGIN_VER + ' (автоотключение в лайт-режиме)', { splash: 'Заставка (абажур + цепочка)', icon: 'Только свечение иконки', off: 'Выкл' }, 'splash');
      var isTvKbLocked = (typeof isTrueTvPlatformForKeyboard === 'function' && isTrueTvPlatformForKeyboard());
      addSettingsButton(
        COMP_UI,
        'lampa_keyboard_type_btn',
        isTvKbLocked ? 'Клавиатура Lampa (ТВ — всегда для пульта)' : 'Тип штатной клавиатуры Lampa (пульт / Android)',
        isTvKbLocked ? 'На Android TV, LG WebOS/MSX и Tizen Торшер всегда использует экранную клавиатуру Lampa во всех полях ввода' : 'Переключить встроенную экранную клавиатуру Lampa для пульта (lampa) или системную Android (integrate)',
        function () {
          var tvNow = (typeof isTrueTvPlatformForKeyboard === 'function' && isTrueTvPlatformForKeyboard());
          if (tvNow) {
            if (typeof enforceTvLampaKeyboardType === 'function') enforceTvLampaKeyboardType();
            noty('На ТВ всегда активна экранная клавиатура Lampa (удобна с пульта)');
            backToController('settings_component');
            return;
          }
          var curKt = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('keyboard_type', 'lampa')) || 'lampa');
          Lampa.Select.show({
            title: 'Штатная клавиатура Lampa',
            items: [
              { title: (curKt === 'lampa' ? '✓ ' : '') + 'Встроенная Lampa (удобна с пульта)', subtitle: 'Стандартная экранная клавиатура Lampa с управлением стрелками', val: 'lampa', selected: curKt === 'lampa' },
              { title: (curKt === 'integrate' ? '✓ ' : '') + 'Системная Android / ОС', subtitle: 'Стандартная клавиатура операционной системы (для сенсорного экрана)', val: 'integrate', selected: curKt === 'integrate' }
            ],
            onSelect: function (a) {
              if (a && a.val && window.Lampa && Lampa.Storage) {
                Lampa.Storage.set('keyboard_type', a.val);
                noty(a.val === 'lampa' ? 'Включена встроенная клавиатура Lampa (для пульта)' : 'Включена системная клавиатура');
              }
              backToController('settings_component');
            },
            onBack: function () { backToController('settings_component'); }
          });
        }
      );
      addSettingsTrigger(COMP_UI, 'gold_accent', 'Золотой стиль Торшера', 'Золотистые акценты иконки, прогресс-баров и активных элементов', true, applyTorsherVisualPrefs);
      addSettingsTrigger(COMP_UI, 'hide_head_dots', 'Скрыть 3-точечный индикатор в шапке', 'Убирает узкую вертикальную иконку из 3 точек рядом с иконкой Торшера', true, applyTorsherVisualPrefs);
      addSettingsTrigger(COMP_UI, 'strict_clean_header', 'Чистая верхняя панель (скрывать чужие кнопки)', 'Скрывает рекламные, праздничные и сторонние кнопки Lampa в шапке, оставляя только Поиск, Настройки и кнопки Торшера', true, applyTorsherVisualPrefs);
      addSettingsTrigger(COMP_UI, 'lite_mode', 'Режим слабого устройства (Android TV)', 'Отключает заставку, фоновый опрос и облегчает ряды (локально для устройства)', false, markDirty);
      addSettingsButton(COMP_UI, 'combo_hub_btn', '🧩 Конструктор: Моя комбинация', 'Пресеты, выбор рядов, порядок и сброс — всё в одном меню', openComboHubMenu);

      addSettingsTitle(COMP_UI, 'Порядок и фильтрация рядов');
      addSettingsSelect(COMP_UI, 'best_position', 'Расположение «Лучших»', 'Где выводить подборки лучших фильмов и сериалов', {
        after_new: 'После новинок (по умолчанию)',
        top: 'Вверху (сразу после «Смотрю сейчас»)',
        bottom: 'Внизу экрана',
        hide: 'Скрыть ряды «Лучшие»'
      }, 'after_new', markDirty);
      addSettingsTrigger(COMP_UI, 'world_first', 'Сначала Мир, потом Наше', 'В режимах «Все фильмы» и «Все сериалы» сначала зарубежные, затем РФ', false, markDirty);
      addSettingsTrigger(COMP_UI, 'series_first', 'Сначала сериалы, потом фильмы', 'Поменять порядок сериалов и фильмов внутри разделов', false, markDirty);
      addSettingsTrigger(COMP_UI, 'hide_duplicates', 'Скрывать дубли между рядами', 'Не повторять уже показанные выше фильмы и сериалы на одной странице', false, markDirty);
      addSettingsTrigger(COMP_UI, 'exclude_anime', 'Исключать аниме из мультфильмов «Мир»', 'Убирать японскую анимацию из общих рядов зарубежных мультфильмов', true, function () { clearCache(); settingsDirty = true; });
      addSettingsTrigger(COMP_UI, 'cinema_movie_card', 'Лаконичная карточка фильма (ТВ/широкий экран)', 'Скрывать дублирующий постер слева на широком экране, поднимать оценки, кнопки и описание фильма выше', true, function () { if (typeof applyCinemaCardClass === 'function') applyCinemaCardClass(); });
      addSettingsTrigger(COMP_UI, 'card_buttons_scroll', 'Прокрутка кнопок в карточке фильма', 'Показывать все кнопки в 1 прокручиваемый ряд без сворачивания в «⋯ Ещё» (выключите для компактного вида)', true);

      // === 2. ТОРРЕНТЫ, ПАРСЕРЫ И СКАЧИВАНИЕ ===
      addBackToMainParam(COMP_TORRENTS);
      addSettingsTrigger(COMP_TORRENTS, 'force_builtin_player', 'Встроенный плеер Lampa (для IntroDB)', 'Принудительно использовать встроенный плеер Lampa (inner). По умолчанию выключено: на Android используется внешний плеер (android) для видео и торрентов', false, function (on) {
        if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
          try {
            if (on) {
              Lampa.Storage.set('player', 'inner');
              Lampa.Storage.set('player_torrent', 'inner');
              noty('Включён встроенный плеер Lampa (inner)');
            } else {
              var isAndroidDev = !!((Lampa.Platform && typeof Lampa.Platform.is === 'function' && Lampa.Platform.is('android')) || (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '')));
              if (isAndroidDev) {
                Lampa.Storage.set('player', 'android');
                Lampa.Storage.set('player_torrent', 'android');
                noty('Включён внешний плеер Android (для видео и торрентов)');
              }
            }
          } catch (ePl) {}
        }
      });
      addSettingsSelect(COMP_TORRENTS, 'introdb_skip_mode', '⏭ Пропуск заставок и титров (IntroDB)', 'Работает во встроенном плеере Lampa через ключ IntroDB на вашем сервере синхронизации', {
        button: 'Кнопка «Пропустить» (по умолчанию)',
        auto: 'Автоматический пропуск',
        off: 'Выключено'
      }, 'button');
      addSettingsTrigger(COMP_TORRENTS, 'torrents_quick_picks', 'Быстрый выбор торрентов (постеры)', 'Показывать ряд постеров-пресетов (Лучший, 4K SDR, 4K HDR/DV, 1080p, 720p) в торрентах и поиске', true);
      addSettingsTrigger(COMP_TORRENTS, 'kids_show_quick_torrents', 'Выбор лучших торрентов в детском профиле', 'Показывать кнопку «Торренты» и карточки быстрого выбора торрентов внутри детского профиля', false, function (on) { try { $('body').toggleClass('ru-kids-allow-torrents', !!on); } catch (e) {} });
      addSettingsButtons(COMP_TORRENTS, [
        { id: 'cloud_torrserver_btn', name: '☁️ Профили TorrServer (на сервере)', desc: 'Сохранить или применить в 1 клик зашифрованные настройки TorrServer (основной/доп. URL, авторизация)', onChange: function () { if (typeof openCloudTorrServerMenu === 'function') openCloudTorrServerMenu(); } },
        { id: 'public_parsers_btn', name: 'Публичные парсеры', desc: 'Выбор активного парсера, проверка доступности и авто-резерв без сервера', onChange: openPublicParsersMenu },
        { id: 'best_torrent_btn', name: 'Автоподбор лучшего торрента (Play)', desc: 'Пресеты качества, битрейт, русская дорожка, DV/HDR (локально для этого устройства)', onChange: openBestTorrentSettingsMenu }
      ]);
      addSettingsSelect(COMP_TORRENTS, 'travel_mode_preset', 'Пресет режима «В дороге» (кнопка качества в шапке)', 'Качество, которое включается на 24 ч при нажатии кнопки «В дороге» (по умолчанию SD для минимума ГБ и максимума сидов)', {
        lite_sd: 'SD / 480p (минимум ГБ + макс. сидов)',
        fast_720: '720p (до 5 Мбит/с + макс. сидов)',
        mobile_eco: '1080p Эконом (до 6 Мбит/с)',
        max_seeders: 'Максимум сидов (любое качество)'
      }, 'lite_sd', function () { if (typeof updateHeaderTravelButton === 'function') updateHeaderTravelButton(); });
      addSettingsSelect(COMP_TORRENTS, 'dl_action_mode', 'Скачивание торрента', 'Одиночный тап по «Скачать» (долгий тап всегда копирует magnet в буфер)', {
        app: 'Выбор приложения Android (по умолчанию)',
        copy: 'Копировать magnet-ссылку в буфер'
      }, 'app');
      addSettingsTrigger(COMP_TORRENTS, 'auto_play_single_file', 'Автозапуск торрента с 1 файлом', 'Если внутри торрента только 1 видеофайл — сразу запускать его в плеере', true);
      addSettingsTrigger(COMP_TORRENTS, 'auto_play_watching_episode', 'Автозапуск серии сериала из «Смотрю сейчас»', 'Сразу запускать серию, на которой остановились (или следующую, если досмотрена)', true);
      addSettingsSelect(COMP_TORRENTS, 'watching_click_mode', 'Запуск из «Смотрю сейчас»', 'Короткое нажатие на карточку (долгое нажатие всегда открывает меню)', {
        instant: 'Сразу запускать торрент (по умолчанию)',
        menu: 'Меню действий с таймером 5 сек'
      }, 'instant');
      addSettingsTrigger(COMP_TORRENTS, 'auto_torrent_timer', 'Автопереход по долгому тапу (5 сек)', 'В меню «Смотрю сейчас» и «Избранного» автоматически запускать первый пункт через 5 сек', true);
      addSettingsTrigger(COMP_TORRENTS, 'watching_prefetch_quality', 'Предподбор качества и плашки в «Смотрю сейчас»', 'Тихо подбирать торрент под настройки этого устройства и показывать плашку 4K/DV/1080p на карточке', true, function (on) {
        if (on && typeof scheduleWatchingQualityPrefetch === 'function') scheduleWatchingQualityPrefetch();
      });

      // === 3. СПИСКИ И ПРОСМОТРЫ ===
      addBackToMainParam(COMP_LISTS);
      addSettingsTrigger(COMP_LISTS, 'show_watching_now', 'Показывать ряд «Смотрю сейчас»', 'Верхняя полка с недосмотренными фильмами и сериалами', true, markDirty);
      addSettingsTrigger(COMP_LISTS, 'show_friends_recs', 'Показывать ряд «Друзья рекомендуют»', 'Полка с советами от друзей и групп (скрывается автоматически, если пуста)', true, markDirty);
      addSettingsSelect(COMP_LISTS, 'friends_startup_notify', 'Уведомления о советах друзей при запуске', 'Как показывать новые рекомендации от друзей', {
        popup_badge: 'Окно (1–3 совета) + бейдж в шапке',
        badge_only: 'Только бейдж в шапке',
        off: 'Выключено'
      }, 'popup_badge');
      addSettingsTrigger(COMP_LISTS, 'show_favorites_now', 'Показывать ряд «Избранное»', 'Выводить ваш список избранного на главной странице', true, markDirty);
      addSettingsTrigger(COMP_LISTS, 'track_ongoing_episodes', 'Новые серии онгоингов в «Смотрю сейчас»', 'Золотая плашка после досмотра последней серии торрента + автоподбор нового торрента', true, function (on) { if (on) checkWatchingNextEpisodes(true); });
      addSettingsTrigger(COMP_LISTS, 'auto_watch_new_seasons', 'Новые сезоны просмотренных → в «Смотрю сейчас»', 'Автоматически возвращать сериал на верхнюю полку при выходе нового сезона', true, function (on) { if (on) checkWatchedSeriesForUpdates(true); });
      addSettingsTrigger(COMP_LISTS, 'auto_watch_new_sequels', 'Новые фильмы в серии → в «Смотрю сейчас»', 'Автоматически добавлять вышедшие продолжения просмотренных кинофраншиз на верхнюю полку', true, function (on) { if (on) checkWatchedMovieSequelsForUpdates(true); });
      addSettingsTrigger(COMP_LISTS, 'hide_watched', 'Скрывать просмотренное с главной', 'Убирать отмеченные как просмотренные фильмы и сериалы из подборок', true, markDirty);
      addSettingsTrigger(COMP_LISTS, 'hide_watching', 'Скрывать «Смотрю сейчас» из подборок', 'Не дублировать фильмы и сериалы из «Смотрю сейчас» в остальных рядах главной', true, markDirty);
      addSettingsTrigger(COMP_LISTS, 'hide_favorites', 'Скрывать «Избранное» из подборок', 'Не дублировать фильмы и сериалы из «Избранного» в остальных рядах главной', true, markDirty);
      addSettingsTrigger(COMP_LISTS, 'auto_mark_watched', 'Автоматически отмечать просмотренным (≥90%)', 'Переносит фильм в «Просмотрено» при досмотре ≥90%, а сериал — после последней серии последнего сезона', true);
      addSettingsTrigger(COMP_LISTS, 'auto_unfav_on_watched', 'Убирать из «Избранного» при отметке «Просмотрено»', 'Автоматически удалять фильм/сериал из избранного после просмотра', false);
      addSettingsTrigger(COMP_LISTS, 'simplify_lampa_menus', 'Упрощать меню Lampa (убирать лишнее в «Прочее»)', 'Скрывает лишние пункты левого и правого меню Lampa в компактный раздел «Прочее»', true, function () { if (typeof addLeftMenuButtons === 'function') addLeftMenuButtons(); if (typeof applyRightSettingsMenuSimplifier === 'function') applyRightSettingsMenuSimplifier(); });
      addSettingsTrigger(COMP_LISTS, 'split_east_asia_menu', 'Разделять «Восток и Азия» на 4 пункта в меню', 'Вынести Турецкое, Корейское, Индийское и Аниме отдельными пунктами в левом меню', false, function () { if (typeof addLeftMenuButtons === 'function') addLeftMenuButtons(); });
      // Детский режим управляется на уровне профиля (acc.isKids) — старый глобальный тумблер kids_mode убран во избежание конфликтов

      addSettingsButtons(COMP_LISTS, [{ id: 'lists_onboarding_btn', name: '🔄 Запустить мастер первоначальной настройки', desc: 'Выбрать профиль, стартовую страницу и качество торрентов', onChange: function () { if (typeof closeSettingsCompletely === 'function') closeSettingsCompletely(); if (typeof openOnboardingWizard === 'function') setTimeout(function () { openOnboardingWizard({ mode: 'first_run' }); }, 220); } }]);
      addSettingsTitle(COMP_LISTS, 'Управление списками');
      addSettingsButtons(COMP_LISTS, [
        { id: 'favorites_list_btn', name: 'Список избранного', desc: 'Открыть и отредактировать сохранённые фильмы и сериалы', onChange: openFavoritesMenuSelect },
        { id: 'watched_list_btn', name: 'Список просмотренного', desc: 'Посмотреть отмеченные фильмы и вернуть нужные обратно', onChange: openWatchedMenuSelect },
        { id: 'watched_check_seasons_btn', name: '🔄 Проверить новые сезоны и продолжения фильмов', desc: 'Принудительно проверить просмотренные сериалы и кинофраншизы в TMDB и добавить новинки в «Смотрю сейчас»', onChange: function () { checkWatchedSeriesForUpdates(true, function () { checkWatchedMovieSequelsForUpdates(true); }); } },
        { id: 'watching_clear_btn', name: 'Очистить список «Смотрю сейчас»', desc: 'Удалить все карточки с верхней полки', onChange: confirmClearWatching },
        { id: 'favorites_clear_btn', name: 'Очистить список избранного', desc: 'Удалить все сохранённые карточки избранного', onChange: confirmClearFavorites },
        { id: 'watched_clear_btn', name: 'Очистить список просмотренного', desc: 'Удалить все отметки о просмотре', onChange: confirmClearWatched }
      ]);

      // === 4. СИНХРОНИЗАЦИЯ И ПРОФИЛИ ===
      addBackToMainParam(COMP_SYNC);
      Lampa.SettingsApi.addParam({
        component: COMP_SYNC,
        param: { name: PLUGIN_ID + '_sync_onboarding_btn', type: 'button' },
        field: {
          name: '🔄 Запустить мастер первоначальной настройки',
          description: 'Войти в сетевой аккаунт, выбрать профиль, стартовую страницу и качество торрентов'
        },
        onRender: function (item) {
          try {
            if (!item) return;
            if (hasActiveCloudAccount()) {
              item.removeClass('selector focus').addClass('hide').css('display', 'none');
            } else {
              item.removeClass('hide').addClass('selector').css('display', '');
            }
          } catch (e) {}
        },
        onChange: function () {
          if (typeof closeSettingsCompletely === 'function') closeSettingsCompletely();
          if (typeof openOnboardingWizard === 'function') {
            setTimeout(function () { openOnboardingWizard({ mode: 'first_run' }); }, 220);
          }
        }
      });
      addSettingsButtons(COMP_SYNC, [
        { id: 'sync_server_btn', name: 'Сервер синхронизации', desc: 'URL вашего сервера (https://...)', onChange: function () {
          openSyncServerInput(function () { setTimeout(function () { syncAllAccounts({ reason: 'manual', manual: true }); }, 150); });
        } },
        { id: 'sync_login_btn', name: '🔑 Войти по ключу', desc: 'Авторизация по ключу доступа для синхронизации, друзей и рекомендаций', onChange: function () { if (typeof openLoginByKeyFlow === 'function') openLoginByKeyFlow(getActiveAccount()); } },
        { id: 'sync_tv_code_login_btn', name: '📺 Войти по 6-значному коду (ТВ)', desc: 'Быстрый вход на телевизоре по одноразовому коду с телефона или админки', onChange: function () { if (typeof openTvCodeLoginFlow === 'function') openTvCodeLoginFlow(getActiveAccount()); } },
        { id: 'sync_tv_code_issue_btn', name: '📲 Получить код для входа на ТВ', desc: 'Сгенерировать одноразовый 6-значный код (действует 5 минут)', onChange: function () { if (typeof openIssueTvCodeModal === 'function') openIssueTvCodeModal(getActiveAccount()); } },
        { id: 'sync_linked_profiles_btn', name: '🔗 Связанные профили (подтянуть / отвязать)', desc: 'Добавить на это устройство профили с других устройств или отвязать лишние (только для взрослых)', onChange: function () { if (typeof openLinkedProfilesSettingsMenu === 'function') openLinkedProfilesSettingsMenu(getActiveAccount()); } },
        { id: 'accounts_manage_btn', name: 'Управление профилями Торшера', desc: 'Добавить, настроить, переключить или удалить профили на устройстве', onChange: function () { if (typeof openManageProfilesMenu === 'function') openManageProfilesMenu(); else openAccountQuickMenu(); } }
      ]);
      addSettingsTrigger(COMP_SYNC, 'sync_ask_account', 'Спрашивать профиль при запуске Lampa', 'Если выключить — Lampa сразу откроется в последнем профиле (удобно, если детский профиль нужен только иногда)', true);
      addSettingsTrigger(COMP_SYNC, 'sync_hide_lampa_profile', 'Иконка аккаунта Торшера вместо профиля Lampa', 'Скрывать стандартную иконку профиля Lampa в шапке', true, updateHeaderAccountIcon);
      addSettingsButton(COMP_SYNC, 'sync_now_btn', 'Синхронизировать сейчас', 'Запустить обмен списками, просмотрами и таймкодами с сервером', function () {
        syncAllAccounts({ reason: 'manual', manual: true });
      });

      // === 5. ОБСЛУЖИВАНИЕ ===
      addBackToMainParam(COMP_MAINT);
      addSettingsButtons(COMP_MAINT, [
        { id: 'apply_now', name: 'Применить и обновить главную', desc: 'Очистить кэш и перерисовать главную с текущими настройками', onChange: applyAndRefreshHome },
        { id: 'clear_cache', name: 'Очистить кэш подборок', desc: 'Загрузить свежие списки фильмов и сериалов с TMDB', onChange: function () { clearCache(); noty('Кэш подборок очищен'); } }
      ]);

      addSettingsButtons(COMP_MAINT, [
        { id: 'backup_btn', name: 'Резервная копия (Экспорт / Импорт)', desc: 'Сохранить или восстановить списки и настройки в JSON', onChange: openBackupMenu },
        { id: 'diagnostics_btn', name: 'Диагностика и лог ошибок', desc: 'Просмотр и копирование последних предупреждений и ошибок плагина', onChange: openDiagnosticsMenu },
        { id: 'reset_all', name: 'Сбросить настройки по умолчанию', desc: 'Вернуть все категории, комбинацию, порядок рядов и окно выбора', onChange: resetAllSettings }
      ]);
      addSettingsTitle(COMP_MAINT, 'О плагине: Торшер ' + PLUGIN_VER + ' (beta)');
    } catch (e) {
      logWarn('addSettingsSection', e);
    }
  }

  function applyInitialMode() {
    currentMode = getTargetStartMode();
  }

  function init() {
    if (initialized) return;
    initialized = true;

    try {
      loadDiagLogFromStorage();
      installGlobalErrorCapture();
      injectStyles();
      applyTorsherVisualPrefs();
      var isHotInstall = (typeof isLampaExtensionsOrSettingsOpen === 'function' && isLampaExtensionsOrSettingsOpen());
      if (isHotInstall) {
        if (typeof notifyTorsherSplashReady === 'function') notifyTorsherSplashReady();
      } else {
        playTorsherStartupAnimation();
      }
      repairStoredCardLists();
      cleanupOrphanedTvFileViewHashes();
      if (typeof cleanupLegacyDownloadClientStorage === 'function') cleanupLegacyDownloadClientStorage();
      applyInitialMode();
      getWatchingList();
      getWatchingMap();
      getFavoritesList();
      getFavoritesMap();
      getWatchedMap();
      ensureBlocksLoadedForMeta();
      registerCustomApiSource();
      addSettingsSection();
      patchMainScreen();
      ensureDefaultAccount();
      if (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) {
        currentMode = 'kids_home';
        try { if (typeof window.$ === 'function') $('body').addClass('ru-kids-profile'); } catch (eKidsInit) {}
      }
      setTimeout(function () { addLeftMenuButtons(); if (typeof installLeftMenuExitInterceptor === 'function') installLeftMenuExitInterceptor(); }, 500);
      setTimeout(function () { addLeftMenuButtons(); if (typeof installLeftMenuExitInterceptor === 'function') installLeftMenuExitInterceptor(); }, 1600);
      setTimeout(function () { if (typeof runServerBootstrap === 'function') runServerBootstrap(); }, 2600);
      setTimeout(function () { if (typeof scheduleWatchingQualityPrefetch === 'function') scheduleWatchingQualityPrefetch(); }, 3200);
      setTimeout(function () { injectHeaderAccountButton(); if (typeof injectHeaderFriendsButton === 'function') injectHeaderFriendsButton(); applyTorsherVisualPrefs(); }, 600);
      setTimeout(function () { injectHeaderAccountButton(); if (typeof injectHeaderFriendsButton === 'function') injectHeaderFriendsButton(); applyTorsherVisualPrefs(); }, 1800);
      setTimeout(function () { if (typeof refreshFriendsAndRecs === 'function') refreshFriendsAndRecs({ allowPopup: true }); if (typeof isSocialConfigured === 'function' && !isSocialConfigured() && typeof maybeShowStartupRecsPopup === 'function') maybeShowStartupRecsPopup(); }, 2600);
      setTimeout(function () { if (typeof linkDeviceAccountsOnServer === 'function' && getAccountsList().length >= 2) linkDeviceAccountsOnServer(); if (typeof syncLinkedProfilesToServer === 'function' && getAccountsList().length >= 2) syncLinkedProfilesToServer(); }, 4500);
      setTimeout(function () { tagThreeDotHeaderIndicator(); syncMainHeaderTitle(); }, 1200);
      setTimeout(function () { tagThreeDotHeaderIndicator(); syncMainHeaderTitle(); }, 3200);
      hookAppEvents();
      hookPlaybackAndCardEvents();
      loadSeasonMetaCacheFromStorage();
      hookTimelineGoldenHighlight();
      initPublicParsers();
      patchSafeTmdbSeasons();
      patchParserFallback();
      registerTorrentSearchTab();
      // Гарантируем, что ключ disable_all_timers явно записан как true при первом запуске, чтобы тумблер в Настройках всегда отображался включённым
      try {
        var rawDat = (typeof localStorage !== 'undefined' && localStorage.getItem) ? localStorage.getItem(PLUGIN_ID + '_disable_all_timers') : null;
        if (rawDat === null || rawDat === undefined || rawDat === '') {
          setBool('disable_all_timers', true);
        }
      } catch (eDat) {}
      if (typeof installGlobalTvLampaKeyboardEnforcer === 'function') installGlobalTvLampaKeyboardEnforcer();
      try {
        if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
          var forceInner = getBool('force_builtin_player', false);
          var isAndroidDevBoot = !!((Lampa.Platform && typeof Lampa.Platform.is === 'function' && Lampa.Platform.is('android')) || (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '')));
          if (forceInner) {
            if (Lampa.Storage.get('player', 'inner') !== 'inner') Lampa.Storage.set('player', 'inner');
            if (Lampa.Storage.get('player_torrent', 'inner') !== 'inner') Lampa.Storage.set('player_torrent', 'inner');
          } else if (isAndroidDevBoot) {
            // По умолчанию на Android (ТВ, телефон, планшет) всегда внешний плеер Android — и для видео, и для торрентов
            if (Lampa.Storage.get('player', '') !== 'android') Lampa.Storage.set('player', 'android');
            if (Lampa.Storage.get('player_torrent', '') !== 'android') Lampa.Storage.set('player_torrent', 'android');
          }
        }
      } catch (ePlBoot) {}
      installTorsherSettingsBackGuard();
      installRightSettingsMenuSimplifier();
      if (typeof installExitModalProfileSwitcher === 'function') installExitModalProfileSwitcher();
      function scheduleIdleWhenNotTouching(fn, delayMs) {
        setTimeout(function runWhenIdle() {
          if (isUserTouching || (Date.now() - lastScrollAt < 600)) {
            setTimeout(runWhenIdle, 1500);
            return;
          }
          if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(function () { try { fn(); } catch (eIdle) {} }, { timeout: 3000 });
          } else {
            try { fn(); } catch (eIdle) {}
          }
        }, delayMs);
      }
      scheduleIdleWhenNotTouching(function () { checkWatchedSeriesForUpdates(false); }, 15000);
      scheduleIdleWhenNotTouching(function () { checkWatchedMovieSequelsForUpdates(false); }, 38000);
      if (!isLiteMode()) {
        scheduleIdleWhenNotTouching(checkWatchingNextEpisodes, 26000);
      }
      if (!window.__ru_periodic_sync_timer) {
        window.__ru_periodic_sync_timer = setInterval(function () {
          try {
            if (document.hidden || isUserTouching || (Date.now() - lastScrollAt < 1000)) return;
            if (isBlockingOverlayActive()) return;
            if (typeof requestBackgroundPull === 'function') requestBackgroundPull('periodic_idle', 180000);
            if (typeof refreshFriendsAndRecs === 'function') refreshFriendsAndRecs({ allowPopup: true, minIntervalMs: 180000 });
            if (typeof checkWatchedSeriesForUpdates === 'function') checkWatchedSeriesForUpdates(false);
            if (typeof checkWatchedMovieSequelsForUpdates === 'function') checkWatchedMovieSequelsForUpdates(false);
          } catch (ePer) {}
        }, 4 * 60 * 1000);
      }

      function continueAfterAccountPick(profileChanged) {
        if (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) {
          currentMode = 'kids_home';
          scheduleEnsureCustomMainRetries({ initialDelayMs: 180, forceProfileRefresh: !!profileChanged });
          if (startupSyncPending) {
            startupSyncPending = false;
            setTimeout(function () { syncAllAccounts({ reason: 'startup', manual: false }); }, 450);
          }
          return;
        }
        var sm = getStartMode();
        if (sm === 'ask') {
          startupSyncPending = true;
          scheduleStartupModeModal(550);
        } else {
          if (sm !== 'standard' || profileChanged) {
            scheduleEnsureCustomMainRetries({ initialDelayMs: 180, forceProfileRefresh: !!profileChanged });
          }
          if (startupSyncPending) {
            startupSyncPending = false;
            setTimeout(function () { syncAllAccounts({ reason: 'startup', manual: false }); }, 450);
          }
        }
      }

      function runStartupUiFlow() {
        var accs = getAccountsList();
        var runAfterSplash = function (fn) {
          if (typeof whenTorsherSplashReady === 'function') {
            whenTorsherSplashReady(fn);
          } else {
            setTimeout(fn, 1100);
          }
        };
        if (typeof shouldRunFirstOnboarding === 'function' && shouldRunFirstOnboarding()) {
          startupSyncPending = true;
          runAfterSplash(function () {
            openOnboardingWizard({ mode: 'first_run' });
          });
        } else if (accs.length >= 2 && getBool('sync_ask_account', true)) {
          // Не показываем главную и не перебиваем анимацию Торшера:
          // сразу после .welcome идёт заставка Торшера, а из-под неё бесшовно открывается «Кто смотрит?»
          startupSyncPending = true;
          runAfterSplash(function () {
            showAccountStartupModal(continueAfterAccountPick);
          });
        } else {
          var isKidsBoot = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
          var sm = isKidsBoot ? 'kids_home' : getStartMode();
          if (!isKidsBoot && sm === 'ask') {
            // Защита 1: не запускаем фоновую синхронизацию, пока открыто стартовое окно —
            // она стартует тихо сразу ПОСЛЕ выбора режима или истечения таймера.
            startupSyncPending = true;
            runAfterSplash(function () {
              scheduleStartupModeModal(120);
            });
          } else {
            if (isKidsBoot) currentMode = 'kids_home';
            if (isKidsBoot || sm !== 'standard') {
              // Запускаем серию проверок ПОСЛЕ начала закрытия заставки #ru-torsher-splash
              runAfterSplash(function () {
                scheduleEnsureCustomMainRetries({ initialDelayMs: 180 });
              });
            }
            runAfterSplash(function () {
              setTimeout(function () {
                syncAllAccounts({ reason: 'startup', manual: false });
              }, 500);
            });
          }
        }
      }

      if (isHotInstall) {
        // v0.99.124: Горячая установка через Настройки -> Расширения:
        // не перехватываем контроллер и не перекрываем экран Расширений заставкой/мастером,
        // а плавно запускаем стартовый поток сразу после выхода пользователя на главный экран.
        pendingHotInstallStartupFn = runStartupUiFlow;
        pendingHotInstallStartup = true;
        if (pendingHotInstallPollTimer) clearInterval(pendingHotInstallPollTimer);
        var hotPollCount = 0;
        pendingHotInstallPollTimer = setInterval(function () {
          hotPollCount++;
          if (!pendingHotInstallStartup || hotPollCount > 240) {
            clearInterval(pendingHotInstallPollTimer);
            pendingHotInstallPollTimer = null;
            return;
          }
          if (typeof consumePendingHotInstallStartup === 'function') {
            consumePendingHotInstallStartup();
          }
        }, 500);
      } else {
        runStartupUiFlow();
      }
    } catch (e) {
      logWarn('init', e);
    }
  }

  applyInitialMode();
  registerCustomApiSource();
  patchMainScreen();

  try {
    if (window.appready) {
      if (typeof isLampaExtensionsOrSettingsOpen === 'function' && isLampaExtensionsOrSettingsOpen()) {
        // Отдаём управление UI-потоку Lampa, чтобы экран Расширений корректно закрыл ввод URL без фриза
        setTimeout(init, 140);
      } else {
        init();
      }
    }
    else if (window.Lampa && Lampa.Listener) {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') init();
      });
    }
    // Страховочный watchdog запуска на Android TV: если torsher.js догрузился уже после события app:ready
    if (!initialized) {
      var bootPolls = 0;
      var bootPollTimer = setInterval(function () {
        bootPolls++;
        if (initialized || bootPolls > 60) {
          clearInterval(bootPollTimer);
          return;
        }
        try {
          var actReady = !!(window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function' && Lampa.Activity.active());
          var domReady = !!(typeof document !== 'undefined' && document.querySelector && document.querySelector('.head__actions'));
          if (window.appready || actReady || domReady) {
            clearInterval(bootPollTimer);
            init();
          }
        } catch (eBoot) {}
      }, 350);
    }
  } catch (e) {
    logWarn('bootstrap', e);
  }

})();
