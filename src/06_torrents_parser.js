// === MODULE: 06_torrents_parser.js — Единый перехватчик Parser.get, автовыбор торрента, меню «Действие», клиенты ===
  function initPublicParsers() {
    try {
      loadParserHealthCache();
      ensureParserConfigured();
      ensureTorrserverConfigured();
      // 1) Тихая проверка основного парсера (только если кэш устарел или пуст): если мёртв — автоподбор живого запасного
      setTimeout(function () {
        if (isPlayerCurrentlyActive()) return;
        var primary = getPrimaryParser();
        function handlePrimaryResult(rec) {
          if (rec && (rec.status === 'ok' || rec.status === 'slow')) return;
          if (!isParserAutoFallbackEnabled()) return;
          var backups = getBackupParserIds();
          function tryNextBackup(idx) {
            if (idx >= backups.length) return;
            var bp = getParserById(backups[idx]);
            if (!bp) { tryNextBackup(idx + 1); return; }
            checkParserHealth(bp, function (brec) {
              if (brec && (brec.status === 'ok' || brec.status === 'slow')) {
                applyParserToLampa(bp);
              } else {
                tryNextBackup(idx + 1);
              }
            });
          }
          tryNextBackup(0);
        }
        if (primary && isParserHealthFresh(primary.id)) {
          handlePrimaryResult(parserHealthMap[primary.id]);
        } else {
          checkParserHealth(primary, handlePrimaryResult);
        }
      }, 2800);

      // 2) Щадящий последовательный фоновый прогрев остальных парсеров через 10 с (по 1 запросу, пропуск при открытом плеере, TTL 30 мин)
      setTimeout(function () {
        if (!isPlayerCurrentlyActive()) {
          runGentleParsersWarmup(false);
        }
      }, 10000);
    } catch (e) {
      logWarn('initPublicParsers', e);
    }
  }

  function buildParserFallbackChain() {
    var chain = [];
    var primary = getPrimaryParser();
    if (primary) chain.push(primary);
    if (isParserAutoFallbackEnabled()) {
      var bIds = getBackupParserIds();
      var now = Date.now();
      var healthyBackups = [];
      var cooledBackups = [];
      for (var i = 0; i < bIds.length; i++) {
        var bp = getParserById(bIds[i]);
        if (!bp || (primary && bp.id === primary.id)) continue;
        var h = parserHealthMap[bp.id];
        if (h && h.failUntil && h.failUntil > now) cooledBackups.push(bp);
        else healthyBackups.push(bp);
      }
      chain = chain.concat(healthyBackups, cooledBackups);
    }
    return chain;
  }

  function captureParserTorrentResults(data) {
    try {
      var arr = Array.isArray(data) ? data : (data && Array.isArray(data.Results) ? data.Results : []);
      lastParserTorrentResults = arr.slice();
      if (arr.length && typeof injectQuickPickRowIntoTorrentsScreen === 'function') {
        scheduleUiTask('tor_quick_row_1', injectQuickPickRowIntoTorrentsScreen, 130);
        scheduleUiTask('tor_quick_row_2', injectQuickPickRowIntoTorrentsScreen, 480);
      }
    } catch (eCap) {
      logWarn('captureParserTorrentResults', eCap);
    }
  }

  var tmdbSearchHintsCache = {};

  function resolveTmdbSearchHints(queryText, onDone) {
    var q = String(queryText || '').trim();
    var key = q.toLowerCase();
    if (!q || q.length < 2) { onDone([]); return; }
    if (tmdbSearchHintsCache[key] && (Date.now() - tmdbSearchHintsCache[key].ts) < 15 * 60 * 1000) {
      onDone(tmdbSearchHintsCache[key].hints);
      return;
    }
    if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb || typeof Lampa.Api.sources.tmdb.get !== 'function') {
      onDone([]);
      return;
    }
    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      onDone([]);
    }, 2200);

    function finish(hints) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      var arr = Array.isArray(hints) ? hints : [];
      if (arr.length) tmdbSearchHintsCache[key] = { ts: Date.now(), hints: arr };
      onDone(arr);
    }

    try {
      Lampa.Api.sources.tmdb.get(
        'search/multi?query=' + encodeURIComponent(q),
        { page: 1 },
        function (json) {
          try {
            var raw = (json && Array.isArray(json.results)) ? json.results : [];
            var media = raw.filter(function (it) {
              if (!it || it.media_type === 'person') return false;
              return !!(it.title || it.name || it.original_title || it.original_name);
            });
            var qLow = q.toLowerCase();
            media.sort(function (a, b) {
              var at = String(a.title || a.name || '').toLowerCase();
              var bt = String(b.title || b.name || '').toLowerCase();
              var aPref = at.indexOf(qLow) === 0 ? 2 : (at.indexOf(qLow) !== -1 ? 1 : 0);
              var bPref = bt.indexOf(qLow) === 0 ? 2 : (bt.indexOf(qLow) !== -1 ? 1 : 0);
              if (bPref !== aPref) return bPref - aPref;
              return (Number(b.popularity) || 0) - (Number(a.popularity) || 0);
            });
            var hints = [];
            var seenT = {};
            for (var i = 0; i < media.length && hints.length < 2; i++) {
              var m = media[i];
              var mTitle = String(m.title || m.name || '').trim();
              var mOrig = String(m.original_title || m.original_name || mTitle).trim();
              var dateStr = String(m.release_date || m.first_air_date || '');
              var ym = dateStr.match(/^(\d{4})/);
              var mYear = ym ? ym[1] : '';
              var isTv = m.media_type === 'tv' || !!m.first_air_date || !!m.name && !m.title;
              var sig = (mTitle.toLowerCase() + '|' + mYear);
              if (!mTitle || seenT[sig]) continue;
              seenT[sig] = true;
              var cleanTmdbCard = {
                id: Number(m.id) || 0,
                media_type: isTv ? 'tv' : 'movie',
                title: isTv ? undefined : mTitle,
                name: isTv ? mTitle : undefined,
                original_title: isTv ? undefined : mOrig,
                original_name: isTv ? mOrig : undefined,
                release_date: isTv ? undefined : String(m.release_date || ''),
                first_air_date: isTv ? String(m.first_air_date || '') : undefined,
                poster_path: String(m.poster_path || ''),
                backdrop_path: String(m.backdrop_path || ''),
                vote_average: Number(m.vote_average) || 0,
                overview: String(m.overview || ''),
                genre_ids: Array.isArray(m.genre_ids) ? m.genre_ids.slice() : [],
                number_of_seasons: isTv ? (Number(m.number_of_seasons) || 1) : undefined,
                source: 'tmdb'
              };
              hints.push({
                title: mTitle,
                original_title: mOrig,
                year: mYear,
                is_serial: isTv ? 2 : 1,
                card: cleanTmdbCard
              });
            }
            finish(hints);
          } catch (eParse) {
            finish([]);
          }
        },
        function () { finish([]); }
      );
    } catch (eReq) {
      finish([]);
    }
  }

  function resolveTmdbPosterUrl(tmdbCard) {
    try {
      if (!tmdbCard) return '';
      var pp = String(tmdbCard.poster_path || '').trim();
      if (!pp) {
        var direct = String(tmdbCard.img || tmdbCard.poster || '').trim();
        return /^https?:\/\//i.test(direct) ? direct : '';
      }
      if (/^https?:\/\//i.test(pp)) return pp;
      if (pp.charAt(0) !== '/') pp = '/' + pp;
      if (window.Lampa && Lampa.TMDB && typeof Lampa.TMDB.image === 'function') {
        return Lampa.TMDB.image('t/p/w300' + pp);
      }
      return 'https://image.tmdb.org/t/p/w300' + pp;
    } catch (e) {
      return '';
    }
  }

  function getCachedTmdbCardForQuery(queryText, torrentTitle) {
    try {
      var key = String(queryText || '').trim().toLowerCase();
      var entry = tmdbSearchHintsCache[key];
      if (!entry || !Array.isArray(entry.hints) || !entry.hints.length) return null;
      var tl = String(torrentTitle || '').toLowerCase();
      if (tl && entry.hints.length > 1) {
        for (var i = 0; i < entry.hints.length; i++) {
          var h = entry.hints[i];
          if (!h || !h.card) continue;
          var ht = String(h.title || '').toLowerCase();
          var ho = String(h.original_title || '').toLowerCase();
          if ((ht && tl.indexOf(ht) !== -1) || (ho && tl.indexOf(ho) !== -1)) {
            return Object.assign({}, h.card);
          }
        }
      }
      return entry.hints[0] && entry.hints[0].card ? Object.assign({}, entry.hints[0].card) : null;
    } catch (e) {
      return null;
    }
  }

  var tmdbFullTvCache = {};

  function enrichTvCardBeforeTorrentStart(card, onReady) {
    try {
      if (!card || !card.id || !isCardTv(card)) {
        onReady(card);
        return;
      }
      if (Array.isArray(card.seasons) && card.seasons.length > 0) {
        onReady(card);
        return;
      }
      var cid = String(card.id);
      if (tmdbFullTvCache[cid]) {
        onReady(Object.assign({}, card, tmdbFullTvCache[cid]));
        return;
      }
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb || typeof Lampa.Api.sources.tmdb.get !== 'function') {
        var safeNoApi = Object.assign({}, card);
        safeNoApi.seasons = Array.isArray(safeNoApi.seasons) ? safeNoApi.seasons : [];
        onReady(safeNoApi);
        return;
      }
      var settled = false;
      var guard = setTimeout(function () {
        if (settled) return;
        settled = true;
        var fb = Object.assign({}, card);
        fb.seasons = Array.isArray(fb.seasons) ? fb.seasons : [];
        onReady(fb);
      }, 2500);

      Lampa.Api.sources.tmdb.get(
        'tv/' + cid,
        {},
        function (json) {
          if (settled) return;
          settled = true;
          clearTimeout(guard);
          if (json && json.id) {
            var full = Object.assign({}, card, json, { source: 'tmdb', media_type: 'tv' });
            if (!Array.isArray(full.seasons)) full.seasons = [];
            tmdbFullTvCache[cid] = full;
            onReady(Object.assign({}, full));
          } else {
            var fb2 = Object.assign({}, card);
            fb2.seasons = Array.isArray(fb2.seasons) ? fb2.seasons : [];
            onReady(fb2);
          }
        },
        function () {
          if (settled) return;
          settled = true;
          clearTimeout(guard);
          var fb3 = Object.assign({}, card);
          fb3.seasons = Array.isArray(fb3.seasons) ? fb3.seasons : [];
          onReady(fb3);
        }
      );
    } catch (e) {
      logWarn('enrichTvCardBeforeTorrentStart', e);
      onReady(card);
    }
  }

  function dedupeAndSortTorrentResults(list) {
    var out = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (!t || typeof t !== 'object') continue;
      var mag = String(t.MagnetUri || t.magnet || '').trim().toLowerCase();
      var hm = mag.match(/btih:([a-f0-9]{32,40})/i);
      var hash = String(t.Hash || t.hash || (hm ? hm[1] : '')).trim().toLowerCase();
      var titleKey = String(t.Title || t.title || '').trim().toLowerCase() + '|' + String(t.Size || t.size || '');
      var k = hash || mag || String(t.Guid || t.Link || '') || titleKey;
      if (!k || seen[k]) continue;
      seen[k] = true;
      out.push(t);
    }
    out.sort(function (a, b) {
      return (Number(b.Seeders || b.seeders || 0) || 0) - (Number(a.Seeders || a.seeders || 0) || 0);
    });
    return out;
  }

  function queryFreeTextTorrentsFromParsers(queryText, onSuccess, onFail) {
    try {
      var q = String(queryText || '').trim();
      if (!q) { if (typeof onFail === 'function') onFail(); return; }
      var chain = isParserAutoFallbackEnabled() ? buildParserFallbackChain() : [getPrimaryParser()].filter(Boolean);
      var customUrl = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('jackett_url', '')) || '').trim();
      var customKey = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('jackett_key', '')) || '').trim();
      if (!chain.length && customUrl) {
        chain = [{ id: 'custom', name: 'Текущий парсер', url: customUrl, key: customKey }];
      }
      if (!chain.length) { if (typeof onFail === 'function') onFail(); return; }

      function fetchJsonArray(u, cb) {
        var doneCalled = false;
        function finishArr(arr) {
          if (doneCalled) return;
          doneCalled = true;
          cb(Array.isArray(arr) ? arr : []);
        }
        var tmr = setTimeout(function () { finishArr([]); }, 6500);
        function handleRaw(rawText) {
          clearTimeout(tmr);
          try {
            var parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
            var arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.Results) ? parsed.Results : []);
            finishArr(arr);
            return;
          } catch (eP) {}
          finishArr([]);
        }
        try {
          if (window.Lampa && typeof Lampa.Reguest === 'function') {
            var req = new Lampa.Reguest();
            req.silent(u, handleRaw, function () { clearTimeout(tmr); finishArr([]); }, false, { dataType: 'text' });
            return;
          }
          var xhr = new XMLHttpRequest();
          xhr.open('GET', u, true);
          xhr.timeout = 6500;
          xhr.onload = function () {
            if (xhr.status >= 200 && xhr.status < 300) handleRaw(xhr.responseText || '{}');
            else { clearTimeout(tmr); finishArr([]); }
          };
          xhr.onerror = function () { clearTimeout(tmr); finishArr([]); };
          xhr.ontimeout = function () { clearTimeout(tmr); finishArr([]); };
          xhr.send();
        } catch (eF) {
          clearTimeout(tmr);
          finishArr([]);
        }
      }

      // Обогащаем короткий запрос («Слово пацана») полным названием из TMDB («Слово пацана. Кровь на асфальте», год, тип),
      // т.к. JacRed/FileDB индексирует раздачи по полному каноническому названию и на короткий текст отдаёт 0–1 случайную запись.
      resolveTmdbSearchHints(q, function (hints) {
        function tryParserIdx(idx) {
          if (idx >= chain.length) {
            if (typeof onFail === 'function') onFail();
            return;
          }
          var p = chain[idx];
          var base = String((p && p.url) || '').trim().replace(/\/+$/, '');
          if (!base) { tryParserIdx(idx + 1); return; }
          if (!/^https?:\/\//i.test(base)) base = 'https://' + base;
          var apiKey = String((p && p.key) || customKey || '').trim();
          var reqStart = Date.now();

          var primaryUrls = [];
          for (var hIdx = 0; hIdx < hints.length; hIdx++) {
            var h = hints[hIdx];
            var cardUrl = base + '/api/v2.0/indexers/all/results?apikey=' + encodeURIComponent(apiKey) +
              '&Query=' + encodeURIComponent(h.title) +
              '&title=' + encodeURIComponent(h.title) +
              (h.original_title ? '&title_original=' + encodeURIComponent(h.original_title) : '') +
              (h.year ? '&year=' + encodeURIComponent(h.year) : '') +
              (h.is_serial ? '&is_serial=' + encodeURIComponent(String(h.is_serial)) : '');
            primaryUrls.push(cardUrl);
          }
          // Всегда добавляем и прямой текстовый запрос (для концертов, докфильмов и раздач вне TMDB)
          primaryUrls.push(
            base + '/api/v2.0/indexers/all/results?apikey=' + encodeURIComponent(apiKey) +
            '&Query=' + encodeURIComponent(q) + '&query=' + encodeURIComponent(q)
          );

          var collected = [];
          var pending = primaryUrls.length;
          primaryUrls.forEach(function (u) {
            fetchJsonArray(u, function (arr) {
              if (arr.length) collected = collected.concat(arr);
              pending -= 1;
              if (pending <= 0) {
                var merged = dedupeAndSortTorrentResults(collected);
                if (merged.length) {
                  if (p && p.id && typeof markParserHealth === 'function') markParserHealth(p.id, true, Date.now() - reqStart);
                  var payload = { Results: merged };
                  captureParserTorrentResults(payload);
                  if (typeof onSuccess === 'function') onSuccess(payload, p);
                  return;
                }
                // Резервный Native API v1.0, если v2.0 ничего не вернул
                var v1Url = base + '/api/v1.0/torrents?search=' + encodeURIComponent(q) + '&exact=false';
                fetchJsonArray(v1Url, function (v1Arr) {
                  var v1Merged = dedupeAndSortTorrentResults(v1Arr);
                  if (v1Merged.length) {
                    if (p && p.id && typeof markParserHealth === 'function') markParserHealth(p.id, true, Date.now() - reqStart);
                    var payload2 = { Results: v1Merged };
                    captureParserTorrentResults(payload2);
                    if (typeof onSuccess === 'function') onSuccess(payload2, p);
                    return;
                  }
                  if (p && p.id && typeof markParserHealth === 'function') markParserHealth(p.id, false, 0);
                  tryParserIdx(idx + 1);
                });
              }
            });
          });
        }
        tryParserIdx(0);
      });
    } catch (e) {
      logWarn('queryFreeTextTorrentsFromParsers', e);
      if (typeof onFail === 'function') onFail();
    }
  }

  function openInlineParserPicker(onPicked) {
    if (!window.Lampa || !Lampa.Select) return;
    // Если остались непроверенные парсеры — тихо допроверим их в фоне
    if (typeof runGentleParsersWarmup === 'function' && !_gentleParserWarmupRunning) {
      runGentleParsersWarmup(false);
    }
    var activeId = getPrimaryParserId();
    var items = PUBLIC_PARSERS.map(function (p) {
      var isCur = p.id === activeId;
      return {
        title: (isCur ? '✓ ' : '') + p.name,
        subtitle: p.url + ' · ' + formatParserHealthLabel(p.id),
        parser: p
      };
    });
    items.push({
      title: '🔄 Проверить все парсеры сейчас',
      subtitle: 'Обновить статус доступности и скорость ответа',
      _action: 'recheck_all'
    });
    Lampa.Select.show({
      title: 'Выбор парсера торрентов',
      _ru_custom_select: true,
      items: items,
      onSelect: function (a) {
        if (a && a._action === 'recheck_all') {
          noty('Проверяю все парсеры…');
          checkAllParsersHealth(function () {
            openInlineParserPicker(onPicked);
          });
          return;
        }
        if (a && a.parser) {
          setPrimaryParserId(a.parser.id);
          applyParserToLampa(a.parser);
          noty('Парсер: ' + a.parser.name);
          if (typeof onPicked === 'function') {
            setTimeout(function () { onPicked(a.parser); }, 80);
            return;
          }
        }
        backToController('content');
      },
      onBack: function () { backToController('content'); }
    });
  }

  function injectParserPickerButtonIntoTorrentsBar() {
    try {
      if (typeof window.$ !== 'function') return;
      var active = getActiveAct();
      if (!active || active.component !== 'torrents') return;
      var $render = active.activity && typeof active.activity.render === 'function' ? active.activity.render() : $('.activity--active');
      if (!$render || !$render.length) return;
      var $bar = $render.find('.torrent-filter').first();
      if (!$bar.length) $bar = $('.torrent-filter:not(.hide)').first();
      if (!$bar.length) return;
      var curP = getPrimaryParser();
      var label = '⚡ Парсер: ' + ((curP && curP.name) ? curP.name : 'Авто');
      var $existing = $bar.find('.ru-parser-picker-btn');
      if ($existing.length) {
        $existing.find('span').text(label);
        return;
      }
      var $btn = $('<div class="simple-button simple-button--filter selector ru-parser-picker-btn"><span></span></div>');
      $btn.find('span').text(label);
      $btn.on('hover:enter click', function () {
        openInlineParserPicker(function () {
          var actNow = getActiveAct();
          if (actNow && actNow.component === 'torrents' && typeof Lampa.Activity.replace === 'function') {
            Lampa.Activity.replace({
              url: actNow.url || '',
              title: actNow.title || 'Торренты',
              component: 'torrents',
              search: actNow.search || '',
              search_one: actNow.search_one || '',
              search_two: actNow.search_two || '',
              clarification: actNow.clarification,
              movie: actNow.movie,
              page: 1
            });
          } else {
            backToController('content');
          }
        });
      });
      $bar.append($btn);
      if (typeof injectQuickPickRowIntoTorrentsScreen === 'function') {
        injectQuickPickRowIntoTorrentsScreen();
      }
      // Обновляем коллекцию пульта на всём экране $render (фильтры + быстрый выбор + список торрентов)
      try {
        var ctrlBar = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') ? Lampa.Controller.enabled() : null;
        if ((!ctrlBar || ctrlBar.name === 'content') && window.Lampa && Lampa.Controller && typeof Lampa.Controller.collectionSet === 'function' && isElementInActiveActivity($bar[0])) {
          var $torRoot = $render;
          var curBarFoc = $torRoot.find('.focus')[0] || null;
          Lampa.Controller.collectionSet($torRoot);
          if (curBarFoc && $torRoot[0] && $torRoot[0].contains(curBarFoc) && typeof Lampa.Controller.collectionFocus === 'function') {
            Lampa.Controller.collectionFocus(curBarFoc, $torRoot[0]);
          }
        }
      } catch (eBarNav) {}
    } catch (e) {
      logWarn('injectParserPickerButtonIntoTorrentsBar', e);
    }
  }

  function patchSafeTmdbSeasons() {
    try {
      function sanitizeSeasonsPayload(data, requestedList) {
        var out = (data && typeof data === 'object') ? data : {};
        var keys = Object.keys(out);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var val = out[k];
          if (!val || typeof val !== 'object') {
            out[k] = { season_number: Number(k) || 1, episodes: [] };
          } else if (!Array.isArray(val.episodes)) {
            val.episodes = [];
          }
        }
        if (Array.isArray(requestedList)) {
          for (var j = 0; j < requestedList.length; j++) {
            var sn = String(requestedList[j]);
            if (!out[sn] || typeof out[sn] !== 'object') {
              out[sn] = { season_number: Number(sn) || 1, episodes: [] };
            } else if (!Array.isArray(out[sn].episodes)) {
              out[sn].episodes = [];
            }
          }
        }
        return out;
      }

      function wrapSeasonsFn(holder, label) {
        if (!holder || typeof holder.seasons !== 'function' || holder.seasons._ruSafeSeasonsWrapped) return;
        var origSeasons = holder.seasons;
        var wrapped = function (tv, from, oncomplite) {
          var safeTv = tv;
          if (tv && typeof tv === 'object' && (!Array.isArray(tv.seasons) || !tv.seasons.length)) {
            safeTv = Object.assign({}, tv);
            var ns = Number(safeTv.number_of_seasons || 1) || 1;
            safeTv.seasons = [];
            for (var sIdx = 1; sIdx <= Math.min(ns, 20); sIdx++) {
              safeTv.seasons.push({ season_number: sIdx, episode_count: 1 });
            }
          }
          var safeCb = typeof oncomplite === 'function'
            ? function (data) {
                try {
                  return oncomplite.call(this, sanitizeSeasonsPayload(data, from));
                } catch (eCb) {
                  logWarn('safeSeasons:' + label, eCb);
                  throw eCb;
                }
              }
            : oncomplite;
          return origSeasons.call(this, safeTv, from, safeCb);
        };
        wrapped._ruSafeSeasonsWrapped = true;
        holder.seasons = wrapped;
      }

      if (window.Lampa && Lampa.Api) {
        wrapSeasonsFn(Lampa.Api, 'api');
        if (Lampa.Api.sources && Lampa.Api.sources.tmdb) {
          wrapSeasonsFn(Lampa.Api.sources.tmdb, 'tmdb');
        }
      }
    } catch (e) {
      logWarn('patchSafeTmdbSeasons', e);
    }
  }

  function patchParserFallback() {
    try {
      if (!window.Lampa || !Lampa.Parser || typeof Lampa.Parser.get !== 'function' || Lampa.Parser.get._ruUnifiedPatched) return;
      var origGet = Lampa.Parser.get;

      var wrappedGet = function (params, oncomplite, onerror) {
        lastParserTorrentResults = [];
        var wrappedDirectOk = function (data) {
          captureParserTorrentResults(data);
          if (typeof oncomplite === 'function') return oncomplite.apply(this, arguments);
        };

        // Свободный поиск по строке (без TMDB-карточки, movie.id === 0):
        // Штатный Parser.jackett в Lampa без first_air_date принудительно шлёт is_serial=1 (только фильмы),
        // отрезая все сериалы. Ищем напрямую по всем типам раздач (фильмы + сериалы) через выбранный парсер!
        var isFreeTextQuery = !!(
          params &&
          params.movie &&
          (params.movie._ru_free_text_search || !params.movie.id || Number(params.movie.id) === 0) &&
          (params.search || params.search_one)
        );
        if (isFreeTextQuery) {
          var freeQ = String(params.search || params.search_one || '').trim();
          if (freeQ) {
            queryFreeTextTorrentsFromParsers(
              freeQ,
              function (payload) {
                if (typeof oncomplite === 'function') oncomplite(payload);
              },
              function () {
                origGet.call(this, params, wrappedDirectOk, onerror);
              }
            );
            return;
          }
        }

        if (!isParserAutoFallbackEnabled()) {
          ensureParserConfigured();
          return origGet.call(this, params, wrappedDirectOk, onerror);
        }

        var self = this;
        var chain = buildParserFallbackChain();
        if (!chain.length) return origGet.call(self, params, wrappedDirectOk, onerror);

        var lastEmptyData = null;
        var lastError = null;
        var finished = false;

        function finishSuccess(data) {
          if (finished) return;
          finished = true;
          captureParserTorrentResults(data);
          if (typeof oncomplite === 'function') oncomplite(data);
        }

        function finishFailure() {
          if (finished) return;
          finished = true;
          applyParserToLampa(getPrimaryParser());
          if (lastEmptyData && typeof oncomplite === 'function') oncomplite(lastEmptyData);
          else if (typeof onerror === 'function') onerror(lastError || 'Парсеры не ответили');
          else if (typeof oncomplite === 'function') oncomplite({ Results: [] });
        }

        function tryIndex(idx) {
          if (finished) return;
          if (idx >= chain.length) {
            finishFailure();
            return;
          }
          var candidate = chain[idx];
          applyParserToLampa(candidate);
          var attemptDone = false;
          var timer = setTimeout(function () {
            if (attemptDone || finished) return;
            attemptDone = true;
            parserHealthMap[candidate.id] = {
              status: 'fail',
              ms: PARSER_SEARCH_TIMEOUT_MS,
              checkedAt: Date.now(),
              failUntil: Date.now() + PARSER_FAIL_COOLDOWN_MS
            };
            if (idx + 1 < chain.length && Lampa.Noty) {
              Lampa.Noty.show('Торшер: ' + candidate.name + ' не отвечает → ' + chain[idx + 1].name);
            }
            tryIndex(idx + 1);
          }, PARSER_SEARCH_TIMEOUT_MS);

          var startedAt = Date.now();
          try {
            origGet.call(
              self,
              params,
              function (data) {
                if (attemptDone || finished) return;
                attemptDone = true;
                clearTimeout(timer);
                var results = data && Array.isArray(data.Results) ? data.Results : [];
                var elapsed = Math.max(1, Date.now() - startedAt);
                parserHealthMap[candidate.id] = {
                  status: elapsed > 2500 ? 'slow' : 'ok',
                  ms: elapsed,
                  checkedAt: Date.now(),
                  failUntil: 0
                };
                if (results.length > 0) {
                  finishSuccess(data);
                } else {
                  lastEmptyData = data;
                  if (idx + 1 < chain.length) {
                    noty('Торшер: ' + candidate.name + ' пуст → ' + chain[idx + 1].name);
                    tryIndex(idx + 1);
                  } else {
                    finishFailure();
                  }
                }
              },
              function (err) {
                if (attemptDone || finished) return;
                attemptDone = true;
                clearTimeout(timer);
                lastError = err;
                parserHealthMap[candidate.id] = {
                  status: 'fail',
                  ms: Math.max(1, Date.now() - startedAt),
                  checkedAt: Date.now(),
                  failUntil: Date.now() + PARSER_FAIL_COOLDOWN_MS
                };
                if (idx + 1 < chain.length) {
                  noty('Торшер: ошибка ' + candidate.name + ' → ' + chain[idx + 1].name);
                  tryIndex(idx + 1);
                } else {
                  finishFailure();
                }
              }
            );
          } catch (callErr) {
            if (attemptDone || finished) return;
            attemptDone = true;
            clearTimeout(timer);
            lastError = callErr;
            tryIndex(idx + 1);
          }
        }

        tryIndex(0);
      };

      wrappedGet._ruFallbackPatched = true;
      wrappedGet._ruCacheWrapped = true;
      wrappedGet._ruUnifiedPatched = true;
      Lampa.Parser.get = wrappedGet;
    } catch (e) {
      logWarn('patchParserFallback', e);
    }
  }

  function openDirectTorrentSearch(card) {
    try {
      if (!card) return;
      if (typeof pauseWatchingQualityPrefetch === 'function') pauseWatchingQualityPrefetch();
      ensureParserConfigured();
      var title = card.title || card.name || card.original_title || card.original_name || '';
      var safeCard = Object.assign({}, card);
      if (isCardTv(safeCard) && !safeCard.number_of_seasons) {
        safeCard.number_of_seasons = Number(safeCard.watched_seasons || 1) || 1;
      }
      var isFreeSearch = !safeCard.id || Number(safeCard.id) === 0;
      if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.push === 'function') {
        Lampa.Activity.push({
          url: '',
          title: 'Торренты' + (title ? ' — ' + title : ''),
          component: 'torrents',
          search: title,
          search_one: isFreeSearch ? title : (card.title || card.name || ''),
          search_two: isFreeSearch ? '' : (card.original_title || card.original_name || ''),
          clarification: isFreeSearch ? true : undefined,
          movie: safeCard,
          page: 1
        });
      }
    } catch (e) {
      logWarn('openDirectTorrentSearch', e);
    }
  }

  function openPrimaryParserPicker(onBack) {
    if (!window.Lampa || !Lampa.Select) return;
    var activeId = getPrimaryParserId();
    var items = PUBLIC_PARSERS.map(function (p) {
      var isCurrent = p.id === activeId;
      return {
        title: (isCurrent ? '✓ ' : '') + p.name,
        subtitle: p.url + ' · ' + formatParserHealthLabel(p.id),
        selected: isCurrent,
        parser: p
      };
    });

    Lampa.Select.show({
      title: 'Основной парсер',
      items: items,
      onSelect: function (a) {
        if (a && a.parser) {
          setPrimaryParserId(a.parser.id);
          noty('Основной парсер: ' + a.parser.name);
        }
        if (typeof onBack === 'function') setTimeout(onBack, 60);
      },
      onBack: function () {
        if (typeof onBack === 'function') onBack();
        else backToController('settings_component');
      }
    });
  }

  function openBackupParsersMenu(onBack) {
    if (!window.Lampa || !Lampa.Select) return;
    var primaryId = getPrimaryParserId();
    var backupIds = getBackupParserIds();
    var items = [];

    // Сначала активные запасные в порядке приоритета
    for (var i = 0; i < backupIds.length; i++) {
      var bp = getParserById(backupIds[i]);
      if (!bp) continue;
      items.push({
        title: '[✓ #' + (i + 1) + '] ' + bp.name,
        subtitle: bp.url + ' · ' + formatParserHealthLabel(bp.id),
        parserId: bp.id,
        enabled: true,
        orderIdx: i
      });
    }
    // Затем выключенные запасные
    for (var j = 0; j < PUBLIC_PARSERS.length; j++) {
      var p = PUBLIC_PARSERS[j];
      if (p.id === primaryId || backupIds.indexOf(p.id) !== -1) continue;
      items.push({
        title: '[ ] ' + p.name,
        subtitle: p.url + ' · ' + formatParserHealthLabel(p.id) + ' · отключён',
        parserId: p.id,
        enabled: false,
        orderIdx: -1
      });
    }

    Lampa.Select.show({
      title: 'Запасные парсеры (порядок резерва)',
      items: items,
      onSelect: function (a) {
        if (!a || !a.parserId) return;
        var cur = getBackupParserIds();
        var subItems = [];
        if (a.enabled) {
          if (a.orderIdx > 0) subItems.push({ title: '⬆ Поднять выше в очереди', action: 'up' });
          if (a.orderIdx < cur.length - 1) subItems.push({ title: '⬇ Опустить ниже в очереди', action: 'down' });
          subItems.push({ title: '⭐ Сделать основным парсером', action: 'primary' });
          subItems.push({ title: '✕ Исключить из запасных', action: 'disable' });
        } else {
          subItems.push({ title: '✓ Включить в запасные', action: 'enable' });
          subItems.push({ title: '⭐ Сделать основным парсером', action: 'primary' });
        }
        Lampa.Select.show({
          title: (getParserById(a.parserId) || {}).name || 'Парсер',
          items: subItems,
          onSelect: function (sa) {
            var next = getBackupParserIds();
            var idx = next.indexOf(a.parserId);
            if (sa.action === 'up' && idx > 0) {
              var tmp = next[idx - 1]; next[idx - 1] = next[idx]; next[idx] = tmp;
              setBackupParserIds(next);
            } else if (sa.action === 'down' && idx !== -1 && idx < next.length - 1) {
              var tmp2 = next[idx + 1]; next[idx + 1] = next[idx]; next[idx] = tmp2;
              setBackupParserIds(next);
            } else if (sa.action === 'disable' && idx !== -1) {
              next.splice(idx, 1);
              setBackupParserIds(next);
            } else if (sa.action === 'enable' && idx === -1) {
              next.push(a.parserId);
              setBackupParserIds(next);
            } else if (sa.action === 'primary') {
              var oldPrimary = getPrimaryParserId();
              setPrimaryParserId(a.parserId);
              next = next.filter(function (x) { return x !== a.parserId; });
              if (oldPrimary && oldPrimary !== a.parserId && next.indexOf(oldPrimary) === -1) {
                next.unshift(oldPrimary);
              }
              setBackupParserIds(next);
            }
            setTimeout(function () { openBackupParsersMenu(onBack); }, 60);
          },
          onBack: function () { openBackupParsersMenu(onBack); }
        });
      },
      onBack: function () {
        if (typeof onBack === 'function') onBack();
        else backToController('settings_component');
      }
    });
  }


  // --- Автоподбор лучшего торрента (пресеты устройства, скоринг, сезоны, вариант А/Б) ---

  var BEST_TORRENT_PRESETS = _TCI.BEST_TORRENT_PRESETS;
  var getBestPresetById = _TCI.getBestPresetById;
  var TRAVEL_MODE_PRESETS = _TCI.TRAVEL_MODE_PRESETS;
  function getTravelModePresetId() {
    try {
      var id = String(Lampa.Storage.get(PLUGIN_ID + '_travel_mode_preset', 'lite_sd') || 'lite_sd');
      return TRAVEL_MODE_PRESETS[id] ? id : 'lite_sd';
    } catch (e) {
      return 'lite_sd';
    }
  }

  function getTravelModePresetInfo() {
    return TRAVEL_MODE_PRESETS[getTravelModePresetId()] || TRAVEL_MODE_PRESETS.lite_sd;
  }

  function getTravelModeUntil() {
    try {
      var v = Number(Lampa.Storage.get(PLUGIN_ID + '_travel_mode_until', 0)) || 0;
      if (v > Date.now()) return v;
      return 0;
    } catch (e) {
      return 0;
    }
  }

  function isTravelModeActive() {
    return getTravelModeUntil() > Date.now();
  }

  function getTravelModeRemainingText() {
    var leftMs = Math.max(0, getTravelModeUntil() - Date.now());
    if (leftMs <= 0) return '';
    var hrs = Math.floor(leftMs / 3600000);
    var mins = Math.floor((leftMs % 3600000) / 60000);
    if (hrs > 0) return 'осталось ' + hrs + ' ч ' + mins + ' мин';
    return 'осталось ' + Math.max(1, mins) + ' мин';
  }

  function setTravelMode24h(enable) {
    try {
      var until = enable ? (Date.now() + 24 * 3600 * 1000) : 0;
      Lampa.Storage.set(PLUGIN_ID + '_travel_mode_until', until);
      if (typeof updateHeaderTravelButton === 'function') updateHeaderTravelButton();
      if (typeof decorateVisibleCardBadges === 'function') {
        setTimeout(function () { decorateVisibleCardBadges(false); }, 100);
      }
      if (typeof scheduleWatchingQualityPrefetch === 'function') {
        watchingPrefetchQueue = [];
        setTimeout(function () { scheduleWatchingQualityPrefetch(); }, 450);
      }
      return until;
    } catch (e) {
      logWarn('setTravelMode24h', e);
      return 0;
    }
  }

  function getBestTorrentConfig(ignoreTravel) {
    var def = BEST_TORRENT_PRESETS[0].cfg;
    var baseCfg = null;
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_best_torrent_cfg', null);
      if (typeof raw === 'string') {
        try { raw = JSON.parse(raw); } catch (e) { raw = null; }
      }
      if (raw && typeof raw === 'object') {
        baseCfg = {
          preset: String(raw.preset || 'optimal_1080'),
          resolution: String(raw.resolution || def.resolution),
          maxBitrate: Math.max(0, Number(raw.maxBitrate) || 0),
          rusAudio: String(raw.rusAudio || def.rusAudio),
          dvMode: String(raw.dvMode || def.dvMode),
          hdrMode: String(raw.hdrMode || def.hdrMode),
          excludeCam: raw.excludeCam !== undefined ? !!raw.excludeCam : def.excludeCam,
          minSeeders: Math.max(0, Number(raw.minSeeders !== undefined ? raw.minSeeders : def.minSeeders) || 0),
          sortBy: String(raw.sortBy || ''),
          priorityMode: raw.priorityMode === 'quality' ? 'quality' : 'seeders',
          previewSec: Math.max(0, Math.min(10, Number(raw.previewSec) || 0))
        };
      }
    } catch (e) {}
    if (!baseCfg) {
      baseCfg = Object.assign({ preset: 'optimal_1080', sortBy: '', priorityMode: 'seeders', previewSec: 0 }, def);
    }
    if (!ignoreTravel && isTravelModeActive()) {
      var trPreset = getTravelModePresetInfo();
      return Object.assign({}, baseCfg, trPreset.cfg, {
        preset: trPreset.id,
        _travelActive: true
      });
    }
    return baseCfg;
  }

  function saveBestTorrentConfig(cfg) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_best_torrent_cfg', cfg);
      if (typeof updateHeaderTravelButton === 'function') {
        try { updateHeaderTravelButton(); } catch (eTrUpd) {}
      }
      if (typeof decorateVisibleCardBadges === 'function') {
        setTimeout(function () { decorateVisibleCardBadges(true); }, 100);
      }
      if (typeof scheduleWatchingQualityPrefetch === 'function') {
        watchingPrefetchQueue = [];
        setTimeout(function () { scheduleWatchingQualityPrefetch(); }, 450);
      }
    } catch (e) {
      logWarn('saveBestTorrentConfig', e);
    }
  }

  function applyBestTorrentPreset(presetId) {
    var p = getBestPresetById(presetId);
    if (!p) return;
    var cur = getBestTorrentConfig(true);
    var next = Object.assign({}, p.cfg, { preset: p.id, priorityMode: cur.priorityMode || 'seeders', previewSec: cur.previewSec });
    saveBestTorrentConfig(next);
  }

  function updateBestTorrentField(patch) {
    var cur = getBestTorrentConfig(true);
    var next = Object.assign({}, cur, patch);
    if (!patch.preset && (
      patch.resolution !== undefined ||
      patch.maxBitrate !== undefined ||
      patch.rusAudio !== undefined ||
      patch.dvMode !== undefined ||
      patch.hdrMode !== undefined ||
      patch.excludeCam !== undefined ||
      patch.minSeeders !== undefined
    )) {
      next.preset = 'custom';
    }
    saveBestTorrentConfig(next);
    return next;
  }

  var formatSizeGb = _TCI.formatSizeGb;
  var extractTorrentVoiceStudio = _TCI.extractTorrentVoiceStudio;
  function getPreferredVoiceForCard(card) {
    try {
      if (!card || typeof getWatchingList !== 'function' || typeof getCardKey !== 'function') return '';
      var key = getCardKey(card);
      if (!key) return '';
      var list = getWatchingList();
      for (var i = 0; i < list.length; i++) {
        if (getCardKey(list[i]) === key && list[i]._ru_voice_studio) {
          return String(list[i]._ru_voice_studio);
        }
      }
    } catch (e) {}
    return '';
  }

  var parseTorrentEpisodeInfo = _TCI.parseTorrentEpisodeInfo;
  var detectTvFromTorrentResults = _TCI.detectTvFromTorrentResults;
  function parseTorrentMeta(item, card, isTv) {
    var dynStops = getDynamicStopWords();
    return _TCI.parseTorrentMeta(item, card, isTv, dynStops);
  }

  function scoreTorrentCandidate(meta, cfg, targetSeason, isTv, strict, minEpisode) {
    var preferredVoice = arguments.length > 6 ? arguments[6] : '';
    return _TCI.scoreTorrentCandidate(meta, cfg, targetSeason, isTv, strict, minEpisode, preferredVoice, (typeof isBadDvHash === 'function') ? isBadDvHash : null);
  }
  function pickBestTorrentFromResults(card, results, targetSeason, cfg, opts) {
    if (!Array.isArray(results) || !results.length) return null;
    var isTv = (typeof detectTvFromTorrentResults === 'function') ? detectTvFromTorrentResults(card, results) : isCardTv(card);
    var minEpisode = Number(opts && opts.minEpisode) || 0;
    var isDownload = !!(opts && opts.isDownload);
    var effectivePriority = isDownload ? 'quality' : ((cfg && cfg.priorityMode === 'quality') ? 'quality' : 'seeders');
    var preferredVoice = (opts && opts.preferredVoice) ? String(opts.preferredVoice) : (typeof getPreferredVoiceForCard === 'function' ? getPreferredVoiceForCard(card) : '');
    var metas = [];
    var hasCompleteOrStartPack = false;
    for (var i = 0; i < results.length; i++) {
      var pm = parseTorrentMeta(results[i], card, isTv);
      metas.push(pm);
      if (isTv && pm.seeders > 0 && !pm.isCam && !pm.isPartialTail && !pm.isSingleEp && (pm.isComplete || pm.epFrom <= 1)) {
        hasCompleteOrStartPack = true;
      }
    }

    function runPass(strict, cfgOverride) {
      var activeCfg = Object.assign({}, cfgOverride || cfg, { _effectivePriority: effectivePriority, _isDownload: isDownload, _hasCompleteOrStartPack: hasCompleteOrStartPack });
      var best = null;
      var bestScore = -Infinity;
      for (var j = 0; j < metas.length; j++) {
        var sc = scoreTorrentCandidate(metas[j], activeCfg, targetSeason, isTv, strict, minEpisode, preferredVoice);
        if (sc > bestScore) {
          bestScore = sc;
          best = metas[j];
        }
      }
      return bestScore > -500 ? best : null;
    }

    var winner = runPass(true, cfg);
    var usedFallback = false;

    // Если задано 4K (2160p), но 4K-раздач нет вообще — НЕ падаем сразу в мягкий проход без фильтров:
    // сначала строго подбираем ЛУЧШИЙ 1080p (с сохранением сидов, русской дорожки и без перекоса в слабый HDR/DV 1080p),
    // и только если нет 1080p — пробуем строгий 720p, а затем уже мягкий проход.
    if (!winner && cfg && String(cfg.resolution) === '2160') {
      var step1080Cfg = Object.assign({}, cfg, {
        resolution: '1080',
        dvMode: cfg.dvMode === 'exclude' ? 'exclude' : 'any',
        hdrMode: cfg.hdrMode === 'exclude' ? 'exclude' : 'any'
      });
      winner = runPass(true, step1080Cfg);
      if (winner) usedFallback = true;
    }
    if (!winner && cfg && (String(cfg.resolution) === '2160' || String(cfg.resolution) === '1080' || String(cfg.resolution) === '480')) {
      var step720Cfg = Object.assign({}, cfg, {
        resolution: '720',
        dvMode: cfg.dvMode === 'exclude' ? 'exclude' : 'any',
        hdrMode: cfg.hdrMode === 'exclude' ? 'exclude' : 'any'
      });
      winner = runPass(true, step720Cfg);
      if (winner) usedFallback = true;
    }
    if (!winner) {
      winner = runPass(false, cfg);
      usedFallback = true;
    }
    if (!winner) return null;

    // v0.99.65: Умная корректировка в режиме «Приоритет раздачи» (онлайн) при < 10 сидов:
    // - 1080p НИКОГДА не уходит вверх на 4K, но может спускаться на 720p (1 шаг) и SD (2 шага);
    // - 720p и SD могут подниматься в 1080p (Full HD), если разница в размере небольшая, а сидов намного больше.
    var isMaxSeedPreset = !!(cfg && (cfg.sortBy === 'seeders' || cfg.preset === 'max_seeders'));
    if (effectivePriority === 'seeders' && !isMaxSeedPreset && winner.seeders < 10 && cfg && cfg.resolution !== 'any') {
      var wantResStr = String(cfg.resolution);
      var baseSeeders = Math.max(1, Number(winner.seeders) || 0);
      var baseSize = Number(winner.sizeBytes) || 0;
      var GB = 1024 * 1024 * 1024;

      function tryStepCandidate(targetRes, minSeeds, mult, maxSizeRatio, maxSizeExtraGb, relaxBitrate) {
        var stepCfg = Object.assign({}, cfg, {
          resolution: String(targetRes),
          dvMode: cfg.dvMode === 'exclude' ? 'exclude' : 'any',
          hdrMode: cfg.hdrMode === 'exclude' ? 'exclude' : 'any'
        });
        if (relaxBitrate && stepCfg.maxBitrate > 0) {
          stepCfg.maxBitrate = Math.round(stepCfg.maxBitrate * 1.45);
        }
        var cand = runPass(true, stepCfg);
        if (!cand || cand.seeders < minSeeds || cand.seeders < baseSeeders * mult) return null;
        if (maxSizeRatio > 0) {
          var cSize = Number(cand.sizeBytes) || 0;
          if (baseSize > 0 && cSize > 0) {
            var withinRatio = cSize <= baseSize * maxSizeRatio;
            var withinExtra = cSize <= baseSize + (maxSizeExtraGb * GB);
            if (!withinRatio && !withinExtra) return null;
          } else if (cSize > 6.5 * GB) {
            return null;
          }
        }
        return cand;
      }

      var seedAlt = null;
      if (wantResStr === '2160') {
        seedAlt = tryStepCandidate('1080', 20, 2.5, 0, 0, false) ||
                  tryStepCandidate('720', 30, 4.0, 0, 0, false);
      } else if (wantResStr === '1080') {
        seedAlt = tryStepCandidate('720', 20, 2.5, 0, 0, false) ||
                  tryStepCandidate('480', 30, 4.0, 0, 0, false);
      } else if (wantResStr === '720') {
        seedAlt = tryStepCandidate('1080', 20, 2.5, 1.6, 2.5, true) ||
                  tryStepCandidate('480', 20, 2.5, 0, 0, false);
      } else if (wantResStr === '480') {
        seedAlt = tryStepCandidate('720', 20, 2.5, 1.6, 2.0, true) ||
                  tryStepCandidate('1080', 25, 3.0, 1.75, 2.5, true);
      }

      if (seedAlt) {
        seedAlt._ru_seed_fallback = true;
        seedAlt._ru_seed_fallback_from = winner.seeders;
        winner = seedAlt;
        usedFallback = true;
      }
    }

    winner._softFallback = usedFallback;
    return winner;
  }

  function detectNewSeasonForWatchedSeries(card) {
    try {
      if (!card || !isCardTv(card)) return 0;
      var key = getCardKey(card);
      if (!key) return 0;

      // Проверяем список «Просмотрено» на наличие нового сезона

      // 2. Проверяем список «Просмотрено» на наличие нового сезона
      var watchedList = getWatchedList();
      for (var i = 0; i < watchedList.length; i++) {
        if (getCardKey(watchedList[i]) === key) {
          var wSeas = Number(watchedList[i].watched_seasons || 0) || 0;
          var curSeas = Number((card.last_episode_to_air && card.last_episode_to_air.season_number) || card.number_of_seasons || 0) || 0;
          if (wSeas > 0 && curSeas > wSeas) {
            return wSeas + 1;
          }
          break;
        }
      }
    } catch (e) {}
    return 0;
  }

  function doesTorrentMissTargetSeason(torrent, card, targetSeason) {
    try {
      var ts = Number(targetSeason) || 0;
      if (!torrent || !card || !isCardTv(card) || ts < 2) return false;
      var meta = typeof parseTorrentMeta === 'function' ? parseTorrentMeta(torrent, card, true) : null;
      if (meta && Array.isArray(meta.seasons) && meta.seasons.length > 0) {
        return meta.seasons.indexOf(ts) === -1;
      }
      var savedS = Number(torrent._season || 0) || 0;
      if (savedS > 0 && savedS < ts) return true;
    } catch (e) {}
    return false;
  }

  function buildBestTorrentSummaryLine(meta) {
    var parts = [];
    if (meta.res) parts.push(meta.res + 'p');
    if (meta.isDV) parts.push('DV');
    else if (meta.isHDR) parts.push('HDR');
    var sz = formatSizeGb(meta.sizeBytes);
    if (sz) parts.push(sz);
    if (meta.estMbps > 0.5) parts.push('~' + Math.round(meta.estMbps) + ' Мбит/с');
    parts.push(meta.seeders + ' сид.');
    return parts.join(' · ');
  }

  // --- v0.99.37 / v0.99.166: Локальный кэш качества торрентов устройства (изолирован по профилю, v3) ---
  var DEVICE_WATCHING_TORRENTS_KEY = PLUGIN_ID + '_device_watching_torrents_v3';
  var watchingPrefetchQueue = [];
  var watchingPrefetchActive = false;
  var watchingPrefetchTimer = null;

  function resetWatchingPrefetchQueue() {
    watchingPrefetchQueue = [];
    watchingPrefetchActive = false;
    if (watchingPrefetchTimer) {
      clearTimeout(watchingPrefetchTimer);
      watchingPrefetchTimer = null;
    }
  }

  function getDeviceWatchingTorrentsStorageKey() {
    try {
      var acc = (typeof getActiveAccount === 'function') ? getActiveAccount() : null;
      return DEVICE_WATCHING_TORRENTS_KEY + '_' + (acc && acc.id ? acc.id : 'default');
    } catch (e) {
      return DEVICE_WATCHING_TORRENTS_KEY + '_default';
    }
  }

  function getCurrentTorrentPresetSig() {
    try {
      var c = getBestTorrentConfig();
      return [c.resolution, c.maxBitrate, c.rusAudio, c.dvMode, c.hdrMode, c.excludeCam ? '1' : '0', c.minSeeders].join('|');
    } catch (e) {
      return 'default';
    }
  }

  function loadDeviceWatchingTorrentsMap() {
    try {
      var raw = Lampa.Storage.get(getDeviceWatchingTorrentsStorageKey(), {});
      return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    } catch (e) {
      return {};
    }
  }

  function saveDeviceWatchingTorrentsMap(map) {
    try {
      var keys = Object.keys(map || {});
      if (keys.length > 45) {
        keys.sort(function (a, b) { return ((map[a] && map[a].ts) || 0) - ((map[b] && map[b].ts) || 0); });
        for (var i = 0; i < keys.length - 40; i++) delete map[keys[i]];
      }
      Lampa.Storage.set(getDeviceWatchingTorrentsStorageKey(), map);
    } catch (e) {}
  }

  function extractQualityBadgeFromTorrent(torrent, card) {
    try {
      if (!torrent) return null;
      var meta = parseTorrentMeta(torrent, card, isCardTv(card));
      if (!meta) return null;
      if (meta.res >= 2160) {
        if (meta.isDV) return { text: '4K · DV', cls: 'dv' };
        if (meta.isHDR) return { text: '4K · HDR', cls: 'hdr' };
        return { text: '4K', cls: '4k' };
      }
      if (meta.res >= 1080) {
        if (meta.isDV) return { text: '1080p · DV', cls: 'dv' };
        if (meta.isHDR) return { text: '1080p · HDR', cls: 'hdr' };
        return { text: '1080p', cls: '1080' };
      }
      if (meta.res >= 720) return { text: '720p', cls: '720' };
      if (meta.res > 0) return { text: '480p · SD', cls: '720' };
      if (meta.res > 0) return { text: meta.res + 'p', cls: '720' };
      return null;
    } catch (e) {
      return null;
    }
  }

  function doesTorrentMatchDevicePreset(torrent, card, cfgOverride) {
    try {
      if (!torrent) return false;
      var cfg = cfgOverride || getBestTorrentConfig();
      var meta = parseTorrentMeta(torrent, card, isCardTv(card));
      if (!meta) return false;
      if (cfg.dvMode === 'exclude' && (meta.isDV || meta.isSuspectDV)) return false;
      if (cfg.hdrMode === 'exclude' && (meta.isHDR || meta.isDV)) return false;
      if (cfg.resolution === '2160') {
        if (meta.res !== 2160) return false;
      } else if (cfg.resolution === '1080') {
        if (meta.res !== 1080) return false;
      } else if (cfg.resolution === '720') {
        if (meta.res !== 720) return false;
      } else if (cfg.resolution === '480') {
        if (meta.res >= 720) return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveDeviceLocalTorrentForCard(card, torrent, saveOpts) {
    try {
      if (!card || !torrent) return;
      var key = getCardKey(card);
      if (!key) return;
      var badge = extractQualityBadgeFromTorrent(torrent, card);
      var compactTor = {
        Title: torrent.Title || torrent.title || '',
        MagnetUri: torrent.MagnetUri || torrent.magnet || '',
        Link: torrent.Link || torrent.link || '',
        Hash: torrent.Hash || torrent.hash || '',
        Size: torrent.Size || torrent.size || '',
        Seeders: torrent.Seeders || torrent.seeders || 0,
        quality: torrent.quality || 0,
        videotype: torrent.videotype || '',
        ffprobe: torrent.ffprobe || null,
        _season: torrent._season || 0,
        _maxEp: torrent._maxEp || 0
      };
      var map = loadDeviceWatchingTorrentsMap();
      map[key] = {
        torrent: compactTor,
        badge: badge,
        presetSig: getCurrentTorrentPresetSig(),
        manualPick: !!(saveOpts && saveOpts.manualPick),
        bestAvailable: !!(saveOpts && saveOpts.bestAvailable),
        userApproved: !!(saveOpts && saveOpts.userApproved),
        ts: Date.now()
      };
      saveDeviceWatchingTorrentsMap(map);
      if (typeof scheduleCardBadges === 'function') {
        scheduleCardBadges(true);
      }
    } catch (e) {}
  }

  function getDeviceLocalTorrentForCard(card) {
    try {
      if (!card) return null;
      var key = getCardKey(card);
      if (!key) return null;
      var map = loadDeviceWatchingTorrentsMap();
      var entry = map[key];
      if (!entry || !entry.torrent) return null;
      if (entry.presetSig !== getCurrentTorrentPresetSig()) return null;
      if (!entry.manualPick && !entry.bestAvailable && !entry.userApproved && !doesTorrentMatchDevicePreset(entry.torrent, card)) return null;
      var ttl = isCardTv(card) ? (6 * 3600 * 1000) : (24 * 3600 * 1000);
      if ((Date.now() - (entry.ts || 0)) > ttl) return null;
      return entry;
    } catch (e) {
      return null;
    }
  }

  function getDeviceWatchingQualityBadge(card) {
    try {
      if (!card) return null;
      var entry = getDeviceLocalTorrentForCard(card);
      if (entry && entry.badge && entry.badge.text) return entry.badge;
      var eff = (typeof getEffectiveTorrentForCard === 'function') ? getEffectiveTorrentForCard(card) : card._ru_torrent;
      if (eff && doesTorrentMatchDevicePreset(eff, card)) {
        return extractQualityBadgeFromTorrent(eff, card);
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  function normalizeCardForParser(card, targetSeason) {
    var safeCard = Object.assign({}, card || {});
    var tv = isCardTv(safeCard);
    var ruTitle = String(safeCard.title || safeCard.name || '').trim();
    var origTitle = String(safeCard.original_title || safeCard.original_name || ruTitle).trim();
    if (tv) {
      if (!safeCard.name) safeCard.name = ruTitle || origTitle;
      if (!safeCard.original_name) safeCard.original_name = origTitle || ruTitle;
      if (!safeCard.first_air_date) safeCard.first_air_date = String(safeCard.release_date || safeCard.year || '');
      if (!safeCard.number_of_seasons) safeCard.number_of_seasons = Number(safeCard.watched_seasons || targetSeason || 1) || 1;
    } else {
      if (!safeCard.title) safeCard.title = ruTitle || origTitle;
      if (!safeCard.original_title) safeCard.original_title = origTitle || ruTitle;
      if (!safeCard.release_date) safeCard.release_date = String(safeCard.first_air_date || safeCard.year || '');
    }
    if (!Array.isArray(safeCard.genres)) safeCard.genres = [];
    return safeCard;
  }

  function queryCardTorrentsDirect(card, targetSeason, onSuccess, onFail) {
    try {
      ensureParserConfigured();
      var safeCard = normalizeCardForParser(card, targetSeason);
      var tv = isCardTv(safeCard);
      var title = String(safeCard.title || safeCard.name || safeCard.original_title || safeCard.original_name || '').trim();
      var origTitle = String(safeCard.original_title || safeCard.original_name || '').trim();
      if (!title) { if (typeof onFail === 'function') onFail(); return; }
      var dateStr = String(safeCard.release_date || safeCard.first_air_date || safeCard.year || '');
      var ym = dateStr.match(/^(\d{4})/);
      var year = ym ? ym[1] : '';
      var isSerialParam = tv ? '2' : '1';
      var qText = (tv && targetSeason > 0) ? (title + ' сезон ' + targetSeason) : title;

      var chain = [];
      var seenUrls = {};
      var customUrl = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('jackett_url', '')) || '').trim();
      var customKey = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('jackett_key', '')) || '').trim();
      function pushParser(p) {
        if (!p || !p.url) return;
        var normU = String(p.url).trim().replace(/\/+$/, '').toLowerCase();
        if (!normU || seenUrls[normU]) return;
        seenUrls[normU] = true;
        chain.push(p);
      }
      if (customUrl) pushParser({ id: 'custom_active', name: 'Текущий парсер', url: customUrl, key: customKey });
      var fbChain = isParserAutoFallbackEnabled() ? buildParserFallbackChain() : [getPrimaryParser()].filter(Boolean);
      for (var i = 0; i < fbChain.length; i++) pushParser(fbChain[i]);
      if (!chain.length) { if (typeof onFail === 'function') onFail(); return; }

      function fetchDirectArray(u, cb) {
        var settled = false;
        function done(arr) {
          if (settled) return;
          settled = true;
          cb(Array.isArray(arr) ? arr : []);
        }
        var tmr = setTimeout(function () { done([]); }, 6500);
        function parseRaw(raw) {
          clearTimeout(tmr);
          try {
            var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            var arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.Results) ? parsed.Results : []);
            done(arr);
            return;
          } catch (eP) {}
          done([]);
        }
        try {
          if (window.Lampa && typeof Lampa.Reguest === 'function') {
            var req = new Lampa.Reguest();
            req.silent(u, parseRaw, function () { clearTimeout(tmr); done([]); }, false, { dataType: 'text' });
            return;
          }
          var xhr = new XMLHttpRequest();
          xhr.open('GET', u, true);
          xhr.timeout = 6500;
          xhr.onload = function () {
            if (xhr.status >= 200 && xhr.status < 300) parseRaw(xhr.responseText || '{}');
            else { clearTimeout(tmr); done([]); }
          };
          xhr.onerror = function () { clearTimeout(tmr); done([]); };
          xhr.ontimeout = function () { clearTimeout(tmr); done([]); };
          xhr.send();
        } catch (eReq) {
          clearTimeout(tmr);
          done([]);
        }
      }

      function tryParser(idx) {
        if (idx >= chain.length) {
          if (typeof onFail === 'function') onFail();
          return;
        }
        var p = chain[idx];
        var base = String((p && p.url) || '').trim().replace(/\/+$/, '');
        if (!base) { tryParser(idx + 1); return; }
        if (!/^https?:\/\//i.test(base)) base = 'https://' + base;
        var apiKey = String((p && p.key) || customKey || '').trim();
        var v2Url = base + '/api/v2.0/indexers/all/results?apikey=' + encodeURIComponent(apiKey) +
          '&Query=' + encodeURIComponent(title) +
          '&title=' + encodeURIComponent(title) +
          (origTitle ? '&title_original=' + encodeURIComponent(origTitle) : '') +
          (year ? '&year=' + encodeURIComponent(year) : '') +
          '&is_serial=' + isSerialParam;

        fetchDirectArray(v2Url, function (arr1) {
          var merged1 = dedupeAndSortTorrentResults(arr1);
          if (merged1.length) {
            if (typeof onSuccess === 'function') onSuccess({ Results: merged1 }, p);
            return;
          }
          // Резерв 1: упрощённый v2.0 запрос без year/is_serial
          var v2Simple = base + '/api/v2.0/indexers/all/results?apikey=' + encodeURIComponent(apiKey) +
            '&Query=' + encodeURIComponent(qText) + '&query=' + encodeURIComponent(qText);
          fetchDirectArray(v2Simple, function (arr2) {
            var merged2 = dedupeAndSortTorrentResults(arr2);
            if (merged2.length) {
              if (typeof onSuccess === 'function') onSuccess({ Results: merged2 }, p);
              return;
            }
            // Резерв 2: JacRed Native API v1.0
            var v1Url = base + '/api/v1.0/torrents?search=' + encodeURIComponent(title) + '&exact=false';
            fetchDirectArray(v1Url, function (arr3) {
              var merged3 = dedupeAndSortTorrentResults(arr3);
              if (merged3.length) {
                if (typeof onSuccess === 'function') onSuccess({ Results: merged3 }, p);
                return;
              }
              tryParser(idx + 1);
            });
          });
        });
      }
      tryParser(0);
    } catch (e) {
      logWarn('queryCardTorrentsDirect', e);
      if (typeof onFail === 'function') onFail();
    }
  }

  function runNextWatchingPrefetch() {
    if (watchingPrefetchActive) return;
    if (!watchingPrefetchQueue.length) return;
    if (!getBool('watching_prefetch_quality', true)) {
      watchingPrefetchQueue = [];
      return;
    }
    if (typeof isScrollBusy === 'function' && isScrollBusy(2500)) {
      if (watchingPrefetchTimer) clearTimeout(watchingPrefetchTimer);
      watchingPrefetchTimer = setTimeout(runNextWatchingPrefetch, 1800);
      return;
    }
    var card = watchingPrefetchQueue.shift();
    if (!card || getDeviceLocalTorrentForCard(card)) {
      watchingPrefetchTimer = setTimeout(runNextWatchingPrefetch, 150);
      return;
    }
    watchingPrefetchActive = true;
    var cfg = getBestTorrentConfig();
    var safeCard = normalizeCardForParser(card, 0);
    var isTv = isCardTv(safeCard);
    var targetSeason = 0;
    if (isTv) {
      var st = typeof resolveWatchingCardProgress === 'function' ? resolveWatchingCardProgress(safeCard) : null;
      targetSeason = (st && st.season) || Number(safeCard._ru_torrent && safeCard._ru_torrent._season) || 1;
    }
    var title = safeCard.title || safeCard.name || safeCard.original_title || safeCard.original_name || '';
    if (!title) {
      watchingPrefetchActive = false;
      watchingPrefetchTimer = setTimeout(runNextWatchingPrefetch, 200);
      return;
    }
    var finished = false;
    var doneStep = function () {
      if (finished) return;
      finished = true;
      watchingPrefetchActive = false;
      if (watchingPrefetchQueue.length) {
        watchingPrefetchTimer = setTimeout(runNextWatchingPrefetch, 1200);
      }
    };
    setTimeout(doneStep, 9000);
    // Используем изолированный queryCardTorrentsDirect, чтобы фоновый предподбор НИКОГДА не мешал Lampa.Parser
    queryCardTorrentsDirect(
      safeCard,
      targetSeason,
      function (data) {
        var applyPrefetchResult = function () {
          if (typeof isScrollBusy === 'function' && isScrollBusy(1200)) {
            setTimeout(applyPrefetchResult, 900);
            return;
          }
          var tPf0 = Date.now();
          try {
            var rawResults = data && Array.isArray(data.Results) ? data.Results : [];
            var results = rawResults.length > 90 ? rawResults.slice(0, 90) : rawResults;
            var best = pickBestTorrentFromResults(safeCard, results, targetSeason, cfg, {});
            if (best && best.item) {
              var winItem = Object.assign({}, best.item);
              if (isTv && targetSeason > 0) winItem._season = targetSeason;
              saveDeviceLocalTorrentForCard(safeCard, winItem, { manualPick: false, bestAvailable: true });
            }
          } catch (eP) {}
          if (typeof recordPerfTask === 'function') recordPerfTask('prefetch', Date.now() - tPf0);
          doneStep();
        };
        applyPrefetchResult();
      },
      function () { doneStep(); }
    );
  }

  function scheduleWatchingQualityPrefetch(priorityCard) {
    try {
      if (!getBool('watching_prefetch_quality', true)) return;
      if (!window.Lampa || !Lampa.Parser || typeof Lampa.Parser.get !== 'function') return;
      var list = typeof getWatchingList === 'function' ? getWatchingList() : [];
      if (!list.length) return;
      var slice = list.slice(0, 8);
      if (priorityCard) {
        var pk = getCardKey(priorityCard);
        watchingPrefetchQueue = watchingPrefetchQueue.filter(function (c) { return getCardKey(c) !== pk; });
        if (!getDeviceLocalTorrentForCard(priorityCard)) watchingPrefetchQueue.unshift(priorityCard);
      }
      for (var i = 0; i < slice.length; i++) {
        var item = slice[i];
        if (!item || getDeviceLocalTorrentForCard(item)) continue;
        var ik = getCardKey(item);
        var inQ = watchingPrefetchQueue.some(function (c) { return getCardKey(c) === ik; });
        if (!inQ) watchingPrefetchQueue.push(item);
      }
      if (!watchingPrefetchActive && watchingPrefetchQueue.length) {
        if (watchingPrefetchTimer) clearTimeout(watchingPrefetchTimer);
        watchingPrefetchTimer = setTimeout(runNextWatchingPrefetch, priorityCard ? 350 : 1200);
      }
    } catch (e) {}
  }

  function pauseWatchingQualityPrefetch() {
    try {
      if (watchingPrefetchTimer) {
        clearTimeout(watchingPrefetchTimer);
        watchingPrefetchTimer = null;
      }
      watchingPrefetchQueue = [];
      watchingPrefetchActive = false;
    } catch (e) {}
  }

  function runBestTorrentSearch(card, targetSeason, actionMode, searchOpts) {
    if (typeof debugTrace === 'function') debugTrace('TORRENT', 'runBestTorrentSearch', { id: card && card.id, title: card && (card.title || card.name || ''), season: targetSeason || 0, mode: actionMode || 'watch' });
    pauseWatchingQualityPrefetch();
    var isDownload = actionMode === 'download' || actionMode === 'copy_magnet';
    var minEpReq = Number(searchOpts && searchOpts.minEpisode) || 0;
    var autoPlayEpNum = Number(searchOpts && searchOpts.autoPlayEpisodeNum) || 0;
    var autoPlaySNum = Number(searchOpts && searchOpts.autoPlaySeason) || targetSeason || 0;
    ensureParserConfigured();
    if (!isDownload) ensureTorrserverConfigured();
    var cfg = getBestTorrentConfig();
    var safeCard = normalizeCardForParser(card, targetSeason);
    var title = safeCard.title || safeCard.name || safeCard.original_title || safeCard.original_name || '';

    var searchQuery = title;
    if (isCardTv(safeCard) && targetSeason > 0) {
      searchQuery = title + ' сезон ' + targetSeason;
    }

    if (Lampa.Noty) {
      var msg = actionMode === 'copy_magnet'
        ? '📋 Ищу раздачу для копирования magnet'
        : (isDownload ? 'Торшер: подбираю лучший торрент для скачивания' : 'Торшер: подбираю лучший торрент');
      if (isCardTv(safeCard) && targetSeason > 0) msg += ' (Сезон ' + targetSeason + ')';
      Lampa.Noty.show(msg + '…');
    }

    function handleParserResults(data) {
        var results = data && Array.isArray(data.Results) ? data.Results : [];
        var effRunCfg = (searchOpts && searchOpts.forceMaxSeeders) ? Object.assign({}, cfg, { sortBy: 'seeders' }) : cfg;
        var best = pickBestTorrentFromResults(safeCard, results, targetSeason, effRunCfg, { minEpisode: minEpReq, isDownload: isDownload });
        if (!best && isDownload && results.length) {
          var fallbackPick = null;
          var fallbackScore = -Infinity;
          for (var fi = 0; fi < results.length; fi++) {
            var cand = results[fi];
            var candInfo = resolveTorrentMagnetAndFile(cand, safeCard);
            if (!candInfo || !candInfo.uri) continue;
            var candMeta = parseTorrentMeta(cand, safeCard, isCardTv(safeCard));
            var fSc = (candInfo.magnet ? 10000 : 0) + (candMeta.hasRusAudio ? 500 : 0) + Math.min(2000, candMeta.seeders * 10) + (candMeta.res || 0);
            if (fSc > fallbackScore) {
              fallbackScore = fSc;
              fallbackPick = candMeta;
            }
          }
          if (fallbackPick) {
            fallbackPick._softFallback = true;
            best = fallbackPick;
          }
        }
        if (!best) {
          if (Lampa.Noty) {
            if (minEpReq > 0) {
              Lampa.Noty.show('Торшер: ' + minEpReq + '-я серия ещё не появилась на трекерах — открываю список');
            } else {
              Lampa.Noty.show('Торшер: подходящая раздача не найдена — открываю список');
            }
          }
          openDirectTorrentSearch(safeCard);
          return;
        }

        function launchWinner() {
          var summary = buildBestTorrentSummaryLine(best);
          if (isDownload) {
            if (actionMode === 'copy_magnet') {
              var cpInfo = resolveTorrentMagnetAndFile(best.item, safeCard);
              var cpUri = (cpInfo && (cpInfo.magnet || cpInfo.fileUrl)) || '';
              if (cpUri && copyTextToClipboardSafe(cpUri)) {
                noty('📋 Magnet-ссылка скопирована в буфер (' + summary + ')');
              } else if (Lampa.Noty) {
                Lampa.Noty.show('Не удалось скопировать magnet-ссылку');
              }
              return;
            }
            if (Lampa.Noty) {
              Lampa.Noty.show('⬇ ' + summary + (best._softFallback ? ' (мягкий подбор)' : ''));
            }
            downloadTorrentItem(best.item, safeCard);
            return;
          }
          var winItem = Object.assign({}, best.item);
          if (isCardTv(safeCard)) {
            if (targetSeason > 0) winItem._season = targetSeason;
            if (best.epGot > 0) winItem._maxEp = best.epGot;
            else if (best.isComplete && best.epTotal > 0) winItem._maxEp = best.epTotal;
          }
          if (Lampa.Noty) {
            Lampa.Noty.show('▶ ' + summary + (best._softFallback ? ' (мягкий подбор)' : ''));
          }
          saveDeviceLocalTorrentForCard(safeCard, winItem, { manualPick: false, bestAvailable: true });
          var openOpts = autoPlayEpNum > 0
            ? { autoPlayEpisode: true, autoPlaySeason: autoPlaySNum, autoPlayEpisodeNum: autoPlayEpNum }
            : null;
          if (!openSavedTorrent(winItem, safeCard, openOpts)) {
            openDirectTorrentSearch(safeCard);
          }
        }

        // Боковая плашка с 3-секундным таймером для автообновлённого торрента онгоинга (или при sidePreview)
        if (!isDownload && searchOpts && searchOpts.sidePreview) {
          showSideCountdownToast({
            title: 'Новая ' + (autoPlayEpNum || minEpReq) + '-я серия найдена',
            subtitle: buildBestTorrentSummaryLine(best),
            actionLabel: 'Список',
            seconds: 3,
            onAction: function () { openDirectTorrentSearch(safeCard); },
            onTimeout: launchWinner
          });
          return;
        }

        // Вариант А (по умолчанию): мгновенный запуск
        if (!cfg.previewSec || cfg.previewSec <= 0 || !Lampa.Select) {
          launchWinner();
          return;
        }

        // Вариант Б (если включено превью 3с / 5с в настройках)
        var closed = false;
        var cancelled = false;
        var countdown = null;
        var baseTitle = isDownload ? 'Лучший вариант (скачивание)' : 'Лучший вариант';
        var keyNs = '.ruBestPreview';

        function cleanup() {
          closed = true;
          if (countdown) { countdown.stop(); countdown = null; }
          if (typeof window.$ === 'function') $(document).off(keyNs);
        }

        var summaryLine = buildBestTorrentSummaryLine(best);
        Lampa.Select.show({
          title: (typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) ? baseTitle : (baseTitle + ' (' + cfg.previewSec + 'с)'),
          _ru_custom_select: true,
          items: [
            {
              title: isDownload ? '⬇ Скачать сейчас' : '▶ Запустить сейчас',
              subtitle: summaryLine + ' · ' + best.title.slice(0, 72),
              selected: true,
              action: 'play'
            },
            {
              title: '📋 Открыть весь список торрентов',
              subtitle: 'Найдено раздач: ' + results.length,
              action: 'list'
            },
            {
              title: '⚙ Настроить автоподбор',
              subtitle: 'Изменить разрешение, битрейт или таймер превью',
              action: 'settings'
            }
          ],
          onSelect: function (a) {
            cleanup();
            if (!a || a.action === 'play') launchWinner();
            else if (a.action === 'list') openDirectTorrentSearch(safeCard);
            else if (a.action === 'settings') openBestTorrentSettingsMenu();
          },
          onBack: function () {
            cleanup();
            backToController('content');
          }
        });

        var openedAt = Date.now();
        if (typeof window.$ === 'function') {
          $(document).on('keydown' + keyNs + ' pointerdown' + keyNs, function () {
            if (Date.now() - openedAt > 250 && !cancelled) {
              cancelled = true;
              if (countdown) { countdown.stop(); countdown = null; }
              $('.selectbox__title').text(baseTitle);
            }
          });
        }

        countdown = createCountdown(
          cfg.previewSec,
          function (left) {
            if (!closed && !cancelled && typeof window.$ === 'function') {
              $('.selectbox__title').text(baseTitle + ' (' + left + 'с)');
            }
          },
          function () {
            if (closed || cancelled) return;
            cleanup();
            closeSelectOnly();
            launchWinner();
          },
          function () {
            if (typeof window.$ !== 'function') return !closed;
            var alive = $('.selectbox').length > 0;
            if (!alive) cleanup();
            return alive;
          },
          null
        );
    }

    var parserType = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('parser_torrent_type', 'jackett')) || 'jackett').toLowerCase();
    function callLampaParserFallback(onFallbackFail) {
      if (!window.Lampa || !Lampa.Parser || typeof Lampa.Parser.get !== 'function') {
        if (typeof onFallbackFail === 'function') onFallbackFail();
        return;
      }
      Lampa.Parser.get(
        {
          search: searchQuery,
          search_one: safeCard.title || safeCard.name || '',
          search_two: safeCard.original_title || safeCard.original_name || '',
          movie: safeCard,
          page: 1
        },
        handleParserResults,
        function () {
          if (typeof onFallbackFail === 'function') onFallbackFail();
        }
      );
    }

    function finalParserFail() {
      noty('Торшер: ошибка парсера — открываю список торрентов');
      openDirectTorrentSearch(safeCard);
    }

    // Для Jackett/JacRed (99% пользователей и все публичные парсеры) сначала идём напрямую через изолированный Lampa.Reguest —
    // это полностью исключает «ошибку парсера» из-за конфликтов Lampa.Parser или неполных полей карточки из «Смотрю сейчас».
    if (parserType === 'jackett' || !parserType) {
      queryCardTorrentsDirect(
        safeCard,
        targetSeason,
        handleParserResults,
        function () {
          callLampaParserFallback(finalParserFail);
        }
      );
    } else {
      callLampaParserFallback(function () {
        queryCardTorrentsDirect(safeCard, targetSeason, handleParserResults, finalParserFail);
      });
    }
  }

  function launchBestTorrentFlow(card, actionMode) {
    var mode = (actionMode === 'download' || actionMode === 'copy_magnet') ? actionMode : 'watch';
    try {
      if (!card) return;
      var isTv = isCardTv(card);
      if (isTv) {
        // 1. Если сериал был в «Просмотрено» и вылез снова с новым сезоном — сразу берём новый сезон!
        var newSeason = detectNewSeasonForWatchedSeries(card);
        if (newSeason > 0) {
          noty('Новый сезон (Сезон ' + newSeason + ') — подбираю лучший торрент…');
          runBestTorrentSearch(card, newSeason, mode);
          return;
        }

        // 2. Если сезонов больше одного — быстрый выбор сезона
        var totalSeasons = Number(card.number_of_seasons || (card.last_episode_to_air && card.last_episode_to_air.season_number) || 0) || 0;
        if (totalSeasons > 1 && window.Lampa && Lampa.Select) {
          var sItems = [];
          for (var s = 1; s <= Math.min(totalSeasons, 40); s++) {
            sItems.push({
              title: 'Сезон ' + s,
              subtitle: (mode === 'copy_magnet' ? 'Скопировать magnet для ' : (mode === 'download' ? 'Скачать лучший торрент для ' : 'Подобрать лучший торрент для ')) + s + '-го сезона',
              season: s
            });
          }
          sItems.push({
            title: 'Все сезоны сразу',
            subtitle: 'Искать полную раздачу без фильтра по сезону',
            season: 0
          });
          sItems.push({
            title: '📋 Открыть список торрентов',
            subtitle: 'Выбрать раздачу вручную',
            season: -1
          });
          Lampa.Select.show({
            title: (mode === 'copy_magnet' ? 'Скопировать magnet — ' : (mode === 'download' ? 'Скачать сезон — ' : 'Выберите сезон — ')) + getCardTitle(card),
            _ru_custom_select: true,
            items: sItems,
            onSelect: function (a) {
              if (!a) return;
              if (a.season === -1) openDirectTorrentSearch(card);
              else runBestTorrentSearch(card, a.season, mode);
            },
            onBack: function () { backToController('content'); }
          });
          return;
        }
      }

      runBestTorrentSearch(card, isTv ? 1 : 0, mode);
    } catch (e) {
      logWarn('launchBestTorrentFlow', e);
      openDirectTorrentSearch(card);
    }
  }

  function openBestTorrentSettingsMenu(onBack) {
    if (!window.Lampa || !Lampa.Select) return;
    var cfg = getBestTorrentConfig(true);
    var travelOn = isTravelModeActive();
    var presetObj = getBestPresetById(cfg.preset);
    var presetLabel = presetObj ? presetObj.name : 'Свой профиль';
    var resLabels = { '1080': '1080p (Full HD)', '2160': '2160p (4K)', '720': '720p (HD)', '480': '480p / SD (WEB-DLRip / BDRip / DVDRip)', 'any': 'Любое' };
    var brLabel = cfg.maxBitrate > 0 ? ('До ' + cfg.maxBitrate + ' Мбит/с') : 'Максимальный';
    var rusLabels = { required: 'Обязательно', prefer: 'Предпочтительно', any: 'Не важно' };
    var dvLabels = { exclude: 'Исключить', any: 'Любой', prefer: 'Предпочитать DV' };
    var hdrLabels = { any: 'Любой', prefer: 'Предпочитать HDR', exclude: 'Исключить' };
    var modeLabel = cfg.previewSec > 0 ? ('Превью ' + cfg.previewSec + ' сек (вариант Б)') : 'Сразу запускать (вариант А)';

    var items = [
      { title: '🚗 Режим «В дороге» (' + getTravelModePresetInfo().shortName + '): ' + (travelOn ? ('ВКЛ · ' + getTravelModeRemainingText()) : 'Выкл'), subtitle: 'Временно включает мобильный пресет на 24 ч (пресет меняется в Настройках → Торренты)', action: 'travel' },
      { title: 'Профиль устройства: ' + presetLabel, subtitle: 'Готовые пресеты (локально для этого устройства)', action: 'preset' },
      { title: 'Стратегия подбора (онлайн): ' + (cfg.priorityMode === 'quality' ? 'Приоритет качества' : 'Приоритет раздачи'), subtitle: 'Онлайн: стабильность сидов или макс. качество · При скачивании всегда качество', action: 'priority_mode' },
      { title: 'Режим кнопки Play: ' + modeLabel, subtitle: 'Мгновенный запуск или превью раздачи с таймером', action: 'preview' },
      { title: 'Разрешение: ' + (resLabels[cfg.resolution] || cfg.resolution), subtitle: 'Целевое качество видео', action: 'resolution' },
      { title: 'Битрейт: ' + brLabel, subtitle: 'Ограничение под скорость интернета', action: 'bitrate' },
      { title: 'Русская аудиодорожка: ' + (rusLabels[cfg.rusAudio] || cfg.rusAudio), subtitle: 'Требование русской озвучки', action: 'rus' },
      { title: 'Dolby Vision (для 4K): ' + (dvLabels[cfg.dvMode] || cfg.dvMode), subtitle: 'Исключить, если на экране фиолетовые цвета', action: 'dv' },
      { title: 'HDR (для 4K): ' + (hdrLabels[cfg.hdrMode] || cfg.hdrMode), subtitle: 'Учёт HDR10 / HLG', action: 'hdr' },
      { title: 'Исключать экранки (CAM/TS): ' + (cfg.excludeCam ? 'Да' : 'Нет'), subtitle: 'Отсеивать CAMRip / TS / Telesync', action: 'cam' },
      { title: 'Минимум раздающих: ' + (cfg.minSeeders > 0 ? ('от ' + cfg.minSeeders) : 'Любое'), subtitle: 'Для быстрого старта без буферизации', action: 'seeders' },
      { title: 'Автозапуск, если 1 файл в торренте: ' + (isAutoPlaySingleFileEnabled() ? 'Да' : 'Нет'), subtitle: 'Сразу запускать фильм в плеере без окна списка файлов', action: 'single_file' },
      { title: 'Автозапуск серии из «Смотрю сейчас»: ' + (isAutoPlayWatchingEpisodeEnabled() ? 'Да' : 'Нет'), subtitle: 'Сразу запускать текущую (или следующую) серию сериала', action: 'watching_ep' }
    ];

    function reopen() { setTimeout(function () { openBestTorrentSettingsMenu(onBack); }, 60); }

    Lampa.Select.show({
      title: 'Автоподбор лучшего торрента',
      _ru_custom_select: true,
      items: items,
      onSelect: function (a) {
        if (!a) return;
        if (a.action === 'travel') {
          var nextOn = !isTravelModeActive();
          setTravelMode24h(nextOn);
          noty(nextOn ? ('Режим «В дороге» включён на 24 ч (' + getTravelModePresetInfo().shortName + ')') : 'Режим «В дороге» выключен (возвращён домашний профиль)');
          reopen();
          return;
        }
        if (a.action === 'priority_mode') {
          Lampa.Select.show({
            title: 'Стратегия подбора (онлайн)',
            _ru_custom_select: true,
            items: [
              { title: (cfg.priorityMode !== 'quality' ? '✓ ' : '') + 'Приоритет раздачи (по умолчанию)', subtitle: 'При < 10 сидов подбирает более сидовую раздачу без ухода в 4K', val: 'seeders' },
              { title: (cfg.priorityMode === 'quality' ? '✓ ' : '') + 'Приоритет качества', subtitle: 'Максимум качества и битрейта в рамках профиля (как при скачивании)', val: 'quality' }
            ],
            onSelect: function (sa) {
              if (sa && sa.val) {
                updateBestTorrentField({ priorityMode: sa.val });
                noty('Стратегия: ' + (sa.val === 'quality' ? 'Приоритет качества' : 'Приоритет раздачи'));
              }
              reopen();
            },
            onBack: reopen
          });
          return;
        }
        if (a.action === 'preset') {
          Lampa.Select.show({
            title: 'Выберите готовый профиль',
            _ru_custom_select: true,
            items: BEST_TORRENT_PRESETS.map(function (p) {
              return { title: (cfg.preset === p.id ? '✓ ' : '') + p.name, subtitle: p.desc, id: p.id };
            }),
            onSelect: function (pa) {
              if (pa && pa.id) {
                applyBestTorrentPreset(pa.id);
                noty('Профиль применён: ' + (getBestPresetById(pa.id) || {}).name);
              }
              reopen();
            },
            onBack: reopen
          });
        } else if (a.action === 'preview') {
          Lampa.Select.show({
            title: 'Режим запуска с кнопки Play',
            _ru_custom_select: true,
            items: [
              { title: (cfg.previewSec === 0 ? '✓ ' : '') + 'Сразу запускать (вариант А)', subtitle: 'Мгновенный старт лучшей раздачи', val: 0 },
              { title: (cfg.previewSec === 3 ? '✓ ' : '') + 'Превью 3 секунды (вариант Б)', subtitle: 'Показать выбранную раздачу перед стартом', val: 3 },
              { title: (cfg.previewSec === 5 ? '✓ ' : '') + 'Превью 5 секунд (вариант Б)', subtitle: 'Показать выбранную раздачу перед стартом', val: 5 }
            ],
            onSelect: function (sa) { updateBestTorrentField({ previewSec: sa.val }); reopen(); },
            onBack: reopen
          });
        } else if (a.action === 'resolution') {
          Lampa.Select.show({
            title: 'Целевое разрешение',
            _ru_custom_select: true,
            items: [
              { title: '1080p (Full HD)', val: '1080' },
              { title: '2160p (4K)', val: '2160' },
              { title: '720p (HD)', val: '720' },
              { title: '480p / SD (WEB-DLRip / BDRip / DVDRip)', val: '480' },
              { title: 'Любое', val: 'any' }
            ],
            onSelect: function (sa) { updateBestTorrentField({ resolution: sa.val }); reopen(); },
            onBack: reopen
          });
        } else if (a.action === 'bitrate') {
          Lampa.Select.show({
            title: 'Ограничение битрейта',
            _ru_custom_select: true,
            items: [
              { title: 'Максимальный (без лимита)', val: 0 },
              { title: 'Высокий (до 20 Мбит/с)', val: 20 },
              { title: 'Средний (до 10 Мбит/с)', val: 10 },
              { title: 'Эконом / мобильный (до 6 Мбит/с)', val: 6 },
              { title: 'Минимум (до 3 Мбит/с)', val: 3 }
            ],
            onSelect: function (sa) { updateBestTorrentField({ maxBitrate: sa.val }); reopen(); },
            onBack: reopen
          });
        } else if (a.action === 'rus') {
          Lampa.Select.show({
            title: 'Русская аудиодорожка',
            _ru_custom_select: true,
            items: [
              { title: 'Обязательно', val: 'required' },
              { title: 'Предпочтительно', val: 'prefer' },
              { title: 'Не важно (оригинал / любая)', val: 'any' }
            ],
            onSelect: function (sa) { updateBestTorrentField({ rusAudio: sa.val }); reopen(); },
            onBack: reopen
          });
        } else if (a.action === 'dv') {
          Lampa.Select.show({
            title: 'Dolby Vision (для 4K)',
            _ru_custom_select: true,
            items: [
              { title: 'Исключить Dolby Vision', val: 'exclude' },
              { title: 'Любой (без разницы)', val: 'any' },
              { title: 'Предпочитать Dolby Vision', val: 'prefer' }
            ],
            onSelect: function (sa) { updateBestTorrentField({ dvMode: sa.val }); reopen(); },
            onBack: reopen
          });
        } else if (a.action === 'hdr') {
          Lampa.Select.show({
            title: 'HDR (для 4K)',
            _ru_custom_select: true,
            items: [
              { title: 'Любой', val: 'any' },
              { title: 'Предпочитать HDR', val: 'prefer' },
              { title: 'Исключить HDR', val: 'exclude' }
            ],
            onSelect: function (sa) { updateBestTorrentField({ hdrMode: sa.val }); reopen(); },
            onBack: reopen
          });
        } else if (a.action === 'cam') {
          updateBestTorrentField({ excludeCam: !cfg.excludeCam });
          reopen();
        } else if (a.action === 'single_file') {
          setBool('auto_play_single_file', !isAutoPlaySingleFileEnabled());
          reopen();
        } else if (a.action === 'watching_ep') {
          setBool('auto_play_watching_episode', !isAutoPlayWatchingEpisodeEnabled());
          reopen();
        } else if (a.action === 'seeders') {
          Lampa.Select.show({
            title: 'Минимум раздающих (сидов)',
            _ru_custom_select: true,
            items: [
              { title: 'Любое количество', val: 0 },
              { title: 'От 3 сидов', val: 3 },
              { title: 'От 5 сидов (по умолчанию)', val: 5 },
              { title: 'От 10 сидов', val: 10 },
              { title: 'От 20 сидов', val: 20 }
            ],
            onSelect: function (sa) { updateBestTorrentField({ minSeeders: sa.val }); reopen(); },
            onBack: reopen
          });
        }
      },
      onBack: function () {
        if (typeof onBack === 'function') onBack();
        else backToController('settings_component');
      }
    });
  }


  // --- Скачивание торрентов: системный выбор приложения (magnet) и копирование magnet ---

  function getDownloadActionMode() {
    var v = getStr('dl_action_mode', 'app');
    return v === 'copy' ? 'copy' : 'app';
  }

  function cleanupLegacyDownloadClientStorage() {
    try {
      var legacyKey = PLUGIN_ID + '_dl_' + 'client_cfg';
      if (window.Lampa && Lampa.Storage && Lampa.Storage.get(legacyKey, null)) {
        Lampa.Storage.set(legacyKey, '');
      }
    } catch (e) {}
  }

  var lastParserTorrentResults = [];

  function hookParserResultsCache() {
    // Единая точка перехвата Lampa.Parser.get (кэш результатов + авто-фолбэк)
    patchParserFallback();
  }

  function normalizeTorrentTitleForMatch(str) {
    return String(str || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function findFocusedTorrentItem() {
    try {
      if (typeof window.$ !== 'function') return null;
      var $el = lastFocusedTorrentEl && $(lastFocusedTorrentEl).closest('.torrent-item').length
        ? $(lastFocusedTorrentEl).closest('.torrent-item').first()
        : $('.torrent-item.focus:not(.hide)').first();
      if (!$el.length) $el = $('.torrent-item.focus').first();
      if (!$el.length) return null;
      var raw = $el[0]._ru_tor_item || $el[0].torrent_data || $el.data('item') || $el.data('torrent') || $el.data('data') || null;
      if (raw && typeof raw === 'object' && (raw.MagnetUri || raw.Link || raw.Hash || raw.magnet || raw.link)) {
        return raw;
      }
      if (lastParserTorrentResults.length) {
        var domTitle = normalizeTorrentTitleForMatch($el.find('.torrent-item__title').text() || '');
        var domSize = normalizeTorrentTitleForMatch($el.find('.torrent-item__size').text() || '');
        if (domTitle) {
          var exactMatches = [];
          for (var i = 0; i < lastParserTorrentResults.length; i++) {
            var it = lastParserTorrentResults[i];
            var tTitle = normalizeTorrentTitleForMatch(it && (it.Title || it.title));
            if (tTitle && tTitle === domTitle) exactMatches.push(it);
          }
          if (exactMatches.length === 1) return exactMatches[0];
          if (exactMatches.length > 1) {
            if (domSize) {
              for (var j = 0; j < exactMatches.length; j++) {
                var sVal = normalizeTorrentTitleForMatch(exactMatches[j].Size || exactMatches[j].size || '');
                if (sVal && (domSize.indexOf(sVal) !== -1 || sVal.indexOf(domSize) !== -1)) return exactMatches[j];
              }
            }
            return exactMatches[0];
          }
          var bestSub = null;
          var bestSubLen = 0;
          for (var k = 0; k < lastParserTorrentResults.length; k++) {
            var it2 = lastParserTorrentResults[k];
            var tTitle2 = normalizeTorrentTitleForMatch(it2 && (it2.Title || it2.title));
            if (!tTitle2) continue;
            if (domTitle.indexOf(tTitle2) !== -1 || tTitle2.indexOf(domTitle) !== -1) {
              var mLen = Math.min(domTitle.length, tTitle2.length);
              if (mLen > bestSubLen) {
                bestSubLen = mLen;
                bestSub = it2;
              }
            }
          }
          if (bestSub) return bestSub;
        }
        var $allVis = $('.torrent-item:not(.hide)');
        if ($allVis.length === lastParserTorrentResults.length) {
          var idx = $allVis.index($el);
          if (idx >= 0 && idx < lastParserTorrentResults.length) {
            return lastParserTorrentResults[idx];
          }
        }
      }
    } catch (e) {}
    return null;
  }

  function resolveTorrentMagnetAndFile(torrentItem, card) {
    var t = torrentItem || {};
    var link = String(t.Link || t.link || t.url || '').trim();
    var magnet = String(t.MagnetUri || t.magnet || '').trim();
    var hash = extractTorrentInfoHash(t.Hash || t.hash || '') || extractTorrentInfoHash(magnet) || extractTorrentInfoHash(link);
    var title = String(t.Title || t.title || (card ? getCardTitle(card) : '') || 'torrent');
    if (!magnet && hash) magnet = buildPortableMagnet(hash, title);
    var fileUrl = (/^https?:\/\//i.test(link) && link.indexOf('magnet:') !== 0) ? link : '';
    return {
      title: title,
      hash: hash,
      magnet: magnet,
      fileUrl: fileUrl,
      uri: magnet || fileUrl
    };
  }

  function copyTextToClipboardSafe(txt) {
    try {
      if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(txt);
        return true;
      }
      var ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function sendToLocalTorrentClient(info, card) {
    var magnet = info && info.magnet ? String(info.magnet) : '';
    var fileUrl = info && info.fileUrl ? String(info.fileUrl) : '';
    var uri = magnet || fileUrl;
    if (!uri) {
      noty('У раздачи нет magnet-ссылки или файла');
      return;
    }
    try {
      var isAndroid = !!((window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function' && Lampa.Platform.is('android')) || (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '')));
      if (isAndroid) {
        // 1. Нативный мост AndroidJS.openTorrentLink — открывает системный Intent.ACTION_VIEW (выбор между всеми торрент-клиентами без WebView ERR_UNKNOWN_URL_SCHEME)
        if (window.AndroidJS && typeof window.AndroidJS.openTorrentLink === 'function') {
          try {
            var metaJson = JSON.stringify({
              title: (info && info.title) || (card && getCardTitle(card)) || '',
              poster: (card && card.poster_path) || ''
            });
            window.AndroidJS.openTorrentLink(uri, metaJson);
            noty('Открываю выбор торрент-клиента…');
            return;
          } catch (errJs) {
            logWarn('sendToLocalTorrentClient:AndroidJS', errJs);
          }
        }
        // 2. Обёртка Lampa.Android.openTorrent(SERVER) — передаём структурированный объект, как требует Lampa
        if (window.Lampa && Lampa.Android && typeof Lampa.Android.openTorrent === 'function') {
          try {
            Lampa.Android.openTorrent({
              object: { MagnetUri: magnet || uri, Link: fileUrl || uri, Title: (info && info.title) || '' },
              movie: card || {}
            });
            noty('Передано в системный торрент-клиент');
            return;
          } catch (errOt) {
            logWarn('sendToLocalTorrentClient:openTorrentObj', errOt);
          }
        }
        // 3. Если есть прямой http(s) .torrent файл — WebView скачает его без ERR_UNKNOWN_URL_SCHEME
        if (fileUrl && /^https?:\/\//i.test(fileUrl) && window.Lampa && Lampa.Android && typeof Lampa.Android.openLink === 'function') {
          Lampa.Android.openLink(fileUrl);
          noty('Скачивание .torrent-файла для открытия в клиенте…');
          return;
        }
        // 4. Никогда не отдаём magnet: в Android WebView openLink (вызывает ERR_UNKNOWN_URL_SCHEME) — копируем в буфер
        if (copyTextToClipboardSafe(uri)) {
          noty('Magnet-ссылка скопирована в буфер (вставьте в торрент-клиент)');
          return;
        }
      }
      // Десктоп / браузер: стандартный переход по magnet:
      var a = document.createElement('a');
      a.href = uri;
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { document.body.removeChild(a); } catch (e) {} }, 250);
      noty('Открываю magnet-ссылку в торрент-клиенте…');
    } catch (e) {
      logWarn('sendToLocalTorrentClient', e);
      noty('Не удалось передать торрент в локальный клиент');
    }
  }

  function resolveMagnetFromHttpUrl(fileUrl, title, cb) {
    if (!fileUrl || !/^https?:\/\//i.test(fileUrl)) { cb(''); return; }
    var settled = false;
    function done(m) {
      if (settled) return;
      settled = true;
      cb(m || '');
    }
    var tmr = setTimeout(function () { done(''); }, 3500);
    function inspectText(txt) {
      clearTimeout(tmr);
      try {
        var str = String(txt || '');
        var mm = str.match(/magnet:\?xt=urn:btih:[a-zA-Z0-9]{32,40}[^"'\s<>]*/i);
        if (mm && mm[0]) { done(mm[0].replace(/&amp;/g, '&')); return; }
        var h = extractTorrentInfoHash(str);
        if (h) { done(buildPortableMagnet(h, title || 'torrent')); return; }
      } catch (eM) {}
      done('');
    }
    try {
      if (window.Lampa && typeof Lampa.Reguest === 'function') {
        var req = new Lampa.Reguest();
        req.silent(fileUrl, inspectText, function () { clearTimeout(tmr); done(''); }, false, { dataType: 'text' });
        return;
      }
      var xhr = new XMLHttpRequest();
      xhr.open('GET', fileUrl, true);
      xhr.timeout = 3500;
      xhr.onload = function () {
        if (xhr.responseURL && xhr.responseURL.indexOf('magnet:') === 0) { clearTimeout(tmr); done(xhr.responseURL); return; }
        inspectText(xhr.responseText || '');
      };
      xhr.onerror = function () { clearTimeout(tmr); done(''); };
      xhr.ontimeout = function () { clearTimeout(tmr); done(''); };
      xhr.send();
    } catch (eR) {
      clearTimeout(tmr);
      done('');
    }
  }

  function downloadTorrentItem(torrentItem, card, forcedMode) {
    try {
      var info = resolveTorrentMagnetAndFile(torrentItem, card);
      if (!info || !info.uri) {
        noty('У этой раздачи нет magnet-ссылки');
        return;
      }
      function finishDownload(finalInfo) {
        var mode = forcedMode || getDownloadActionMode();
        if (mode === 'copy') {
          var uri = finalInfo.magnet || finalInfo.fileUrl || '';
          if (uri && copyTextToClipboardSafe(uri)) {
            noty('📋 Magnet-ссылка скопирована в буфер');
          } else {
            noty('Не удалось скопировать magnet-ссылку');
          }
          return;
        }
        try {
          var rawCardId = Number(card && card.id) || 0;
          var isRealCard = rawCardId > 0 && rawCardId < 900000000;
          var watchCard = isRealCard ? card : ((typeof lastOpenedCard !== 'undefined' && lastOpenedCard && Number(lastOpenedCard.id) > 0 && Number(lastOpenedCard.id) < 900000000 && card && getCardTitle(lastOpenedCard) === getCardTitle(card)) ? lastOpenedCard : null);
          var applyWatchingNow = function (resolvedCard) {
            if (!resolvedCard || !resolvedCard.id || typeof addToWatching !== 'function') return;
            addToWatching(resolvedCard, torrentItem || finalInfo);
            if (typeof refreshTopPersonalRowsInPlace === 'function') {
              var actW = getActiveAct();
              if (actW && actW.component === 'main') refreshTopPersonalRowsInPlace();
            }
          };
          if (watchCard) {
            applyWatchingNow(watchCard);
          } else if (window.Lampa && Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb && typeof Lampa.Api.sources.tmdb.get === 'function') {
            var qGuess = String((card && (card._ru_search_query || card.title || card.name)) || (torrentItem && (torrentItem.Title || torrentItem.title)) || (finalInfo && finalInfo.title) || '').trim();
            var cleanQ = qGuess.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\b(19\d{2}|20\d{2}|2160p|1080p|720p|480p|4k|uhd|hdr|dv|bdrip|web-dl|webdl|webrip|hdtv|remux|hevc|x265|x264|avc|rus|eng|sub|dub|mvo|avo|season|сезон|серии).*$/i, '').replace(/[\/|_]+/g, ' ').replace(/\s+/g, ' ').trim();
            if (cleanQ && cleanQ.length >= 2) {
              Lampa.Api.sources.tmdb.get('search/multi', { query: cleanQ, page: 1 }, function (res) {
                try {
                  var arr = (res && Array.isArray(res.results)) ? res.results : [];
                  for (var ri = 0; ri < arr.length; ri++) {
                    var cand = arr[ri];
                    if (cand && cand.id && (cand.media_type === 'movie' || cand.media_type === 'tv')) {
                      applyWatchingNow(cand);
                      break;
                    }
                  }
                } catch (eRes) {}
              }, function () {});
            }
          }
        } catch (eWatch) {}
        sendToLocalTorrentClient(finalInfo, card);
      }
      if (!info.magnet && info.fileUrl) {
        resolveMagnetFromHttpUrl(info.fileUrl, info.title, function (resolvedMagnet) {
          if (resolvedMagnet) {
            info = Object.assign({}, info, { magnet: resolvedMagnet, uri: resolvedMagnet });
          }
          finishDownload(info);
        });
        return;
      }
      finishDownload(info);
    } catch (e) {
      logWarn('downloadTorrentItem', e);
    }
  }

  function openPublicParsersMenu() {
    if (!window.Lampa || !Lampa.Select) return;
    var primary = getPrimaryParser();
    var backups = getBackupParserIds();
    var autoFb = isParserAutoFallbackEnabled();
    var directPlay = isPlayDirectTorrentsEnabled();

    var items = [
      {
        title: 'Основной парсер: ' + primary.name,
        subtitle: primary.url + ' · ' + formatParserHealthLabel(primary.id),
        action: 'primary'
      },
      {
        title: 'Запасные парсеры (' + backups.length + ' активных)',
        subtitle: 'Настроить очередь резерва и приоритет',
        action: 'backups'
      },
      {
        title: 'Проверить доступность всех парсеров',
        subtitle: 'Пинг всех ' + PUBLIC_PARSERS.length + ' публичных серверов',
        action: 'check_all'
      },
      {
        title: 'Автовыбор самого быстрого парсера',
        subtitle: 'Проверить все и поставить быстрейший основным',
        action: 'pick_fastest'
      },
      {
        title: 'Автопереключение при пустом поиске: ' + (autoFb ? 'Вкл' : 'Выкл'),
        subtitle: 'Если основной парсер пуст или не отвечает — искать в запасных',
        action: 'toggle_fallback'
      },
      {
        title: 'Кнопка Play → лучший торрент: ' + (directPlay ? 'Вкл' : 'Выкл'),
        subtitle: 'Play запускает лучший торрент, рядом — кнопка «Список торрентов»',
        action: 'toggle_direct_play'
      },
      {
        title: 'Применить настройки TorrServer (localhost:8090)',
        subtitle: 'Встроенный клиент, база, буфер предзагрузки и TrackTimecode',
        action: 'apply_torrserver_defaults'
      }
    ];

    Lampa.Select.show({
      title: 'Публичные парсеры',
      items: items,
      onSelect: function (a) {
        if (!a) return;
        if (a.action === 'primary') {
          openPrimaryParserPicker(openPublicParsersMenu);
        } else if (a.action === 'backups') {
          openBackupParsersMenu(openPublicParsersMenu);
        } else if (a.action === 'check_all') {
          noty('Проверяю доступность ' + PUBLIC_PARSERS.length + ' парсеров…');
          pickFastestLiveParser(function (best, liveCount, total) {
            if (Lampa.Noty) {
              var msg = 'Доступно парсеров: ' + liveCount + ' из ' + total;
              if (best) msg += ' (быстрейший: ' + best.name + ', ' + parserHealthMap[best.id].ms + ' мс)';
              Lampa.Noty.show(msg);
            }
            setTimeout(openPublicParsersMenu, 80);
          });
        } else if (a.action === 'pick_fastest') {
          noty('Ищу самый быстрый живой парсер…');
          pickFastestLiveParser(function (best, liveCount) {
            if (best) {
              var oldPrimary = getPrimaryParserId();
              setPrimaryParserId(best.id);
              if (oldPrimary && oldPrimary !== best.id) {
                var nextB = getBackupParserIds().filter(function (x) { return x !== best.id; });
                if (nextB.indexOf(oldPrimary) === -1) nextB.unshift(oldPrimary);
                setBackupParserIds(nextB);
              }
              noty('Выбран: ' + best.name + ' (' + parserHealthMap[best.id].ms + ' мс)');
            } else if (Lampa.Noty) {
              Lampa.Noty.show('Ни один публичный парсер не ответил (' + liveCount + ')');
            }
            setTimeout(openPublicParsersMenu, 80);
          });
        } else if (a.action === 'toggle_fallback') {
          setBool('parser_auto_fallback', !autoFb);
          setTimeout(openPublicParsersMenu, 60);
        } else if (a.action === 'toggle_direct_play') {
          setBool('play_direct_torrents', !directPlay);
          setTimeout(openPublicParsersMenu, 60);
        } else if (a.action === 'apply_torrserver_defaults') {
          applyTorrserverDefaults();
          noty('TorrServer настроен: встроенный клиент, localhost:8090');
          setTimeout(openPublicParsersMenu, 80);
        }
      },
      onBack: function () { backToController('settings_component'); }
    });
  }


  // --- Золотой стиль, скрытие 3-точечного индикатора и заставка Торшера v0.80 ---

  function getSplashAnimMode() {
    var m = String(Lampa.Storage.get(PLUGIN_ID + '_splash_mode', 'splash') || 'splash');
    return (m === 'splash' || m === 'icon' || m === 'off') ? m : 'splash';
  }

  function tagThreeDotHeaderIndicator() {
    try {
      if (typeof window.$ !== 'function') return;
      $('.head__markers, .head__marker, .head__status').addClass('ru-head-three-dots');
      $('.ru-head-cfg, .ru-head-account, .ru-head-traffic, .ru-head-best12m, .ru-head-friends, .ru-head-help, .ru-head-travel, .ru-head-exit').removeClass('ru-head-three-dots');
      $('.head .head__action, .head__body > div').each(function () {
        var $el = $(this);
        if ($el.hasClass('ru-head-cfg') || $el.hasClass('ru-head-account') || $el.hasClass('ru-head-traffic') || $el.hasClass('ru-head-best12m') || $el.hasClass('ru-head-friends') || $el.hasClass('ru-head-help') || $el.hasClass('ru-head-travel') || $el.hasClass('ru-head-exit')) return;
        if ($el.hasClass('head__logo') || $el.hasClass('head__title') || $el.hasClass('head__time') || $el.hasClass('head__actions') || $el.hasClass('head__menu-icon')) return;
        if ($el.hasClass('open--search') || $el.hasClass('open--settings') || $el.hasClass('open--profile') || $el.hasClass('full--screen') || $el.hasClass('open--feed')) return;
        var cls = String(this.className || '');
        var circles = $el.find('circle').length;
        var childSpans = $el.children('span, i, div').length;
        var w = $el.outerWidth ? ($el.outerWidth() || 0) : 0;
        var isMarkerCls = /marker|server|status|torr|dot|ping|socket|online/i.test(cls);
        if (isMarkerCls || circles === 3 || (w > 0 && w <= 24 && (circles >= 2 || childSpans === 3))) {
          $el.addClass('ru-head-three-dots');
        }
      });
    } catch (e) {}
  }

  function applyTorsherVisualPrefs() {
    try {
      if (typeof window.$ !== 'function') return;
      $('body').toggleClass('ru-gold-theme', getBool('gold_accent', true));
      $('body').toggleClass('ru-hide-head-dots', getBool('hide_head_dots', true));
      $('body').toggleClass('ru-clean-header', getBool('strict_clean_header', true));
      tagThreeDotHeaderIndicator();
      if (typeof enforceCleanHeaderActions === 'function') enforceCleanHeaderActions();
    } catch (e) {}
  }

  var splashPlayedOnce = false;

  function getLampaLogoSvgMarkup() {
    // Точная векторная копия официальной эмблемы Lampa (2 верхних полумесяца + нижний перевёрнутый полумесяц + круг)
    return (
      '<svg viewBox="8.5 15.25 183 169.5" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M 54.69 186.24 A 91.50 91.50 0 1 1 145.31 186.24 A 81.50 81.50 0 1 0 54.69 186.24 Z" fill="#ffffff"/>' +
        '<path d="M 36.39 146.86 A 69.75 69.75 0 1 1 163.61 146.86 A 65.00 65.00 0 1 0 36.39 146.86 Z" fill="#ffffff"/>' +
        '<path d="M 62.88 97.30 A 51.50 51.50 0 1 0 137.12 97.30 A 43.25 43.25 0 1 1 62.88 97.30 Z" fill="#ffffff"/>' +
        '<circle cx="100" cy="119.75" r="30.00" fill="#ffffff"/>' +
      '</svg>'
    );
  }

  var torsherSplashRunning = false;
  var torsherSplashFinished = false;
  var torsherSplashWaiters = [];

  function notifyTorsherSplashReady() {
    if (torsherSplashFinished) return;
    torsherSplashFinished = true;
    torsherSplashRunning = false;
    var q = torsherSplashWaiters.slice();
    torsherSplashWaiters = [];
    for (var i = 0; i < q.length; i++) {
      try { q[i](); } catch (eCb) {}
    }
  }

  function whenTorsherSplashReady(cb) {
    if (typeof cb !== 'function') return;
    if (torsherSplashFinished || !torsherSplashRunning) {
      cb();
      return;
    }
    torsherSplashWaiters.push(cb);
  }

  function playTorsherStartupAnimation() {
    try {
      if (splashPlayedOnce) return;
      splashPlayedOnce = true;
      if (isLiteMode()) { notifyTorsherSplashReady(); return; }
      var mode = getSplashAnimMode();
      if (mode === 'off') { notifyTorsherSplashReady(); return; }
      if (typeof window.$ !== 'function') { notifyTorsherSplashReady(); return; }

      if (mode === 'icon') {
        notifyTorsherSplashReady();
        setTimeout(function () {
          var $ico = $('.head__actions .ru-head-account');
          if ($ico.length) {
            $ico.removeClass('ru-icon-anim');
            setTimeout(function () { $ico.addClass('ru-icon-anim'); }, 20);
          }
        }, 700);
        return;
      }

      if ($('#ru-torsher-splash').length) return;
      torsherSplashRunning = true;
      var snap = (typeof captureLampaWelcomeGeometry === 'function') ? captureLampaWelcomeGeometry() : null;

      var liveHeadSvg = (!snap || !snap.svgHtml) && typeof document !== 'undefined' && document.querySelector
        ? document.querySelector('.head__logo-icon svg, .head__logo svg')
        : null;
      var lampaSvgHtml = (snap && snap.svgHtml) ? snap.svgHtml : (liveHeadSvg ? liveHeadSvg.outerHTML : getLampaLogoSvgMarkup());
      var torsherSvg =
        '<svg class="ru-splash-svg" viewBox="0 0 160 200" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<radialGradient id="ruSpLightCone" cx="50%" cy="0%" r="100%">' +
              '<stop offset="0%" stop-color="#facc15" stop-opacity="0.54"/>' +
              '<stop offset="55%" stop-color="#f5c518" stop-opacity="0.18"/>' +
              '<stop offset="100%" stop-color="#f5c518" stop-opacity="0"/>' +
            '</radialGradient>' +
            '<clipPath id="ruSpChainClip">' +
              '<rect x="86" y="86" width="36" height="68"/>' +
            '</clipPath>' +
          '</defs>' +
          '<polygon class="ru-sp-glow" points="44,86 116,86 150,190 10,190" fill="url(#ruSpLightCone)"/>' +
          '<path class="ru-sp-stand" d="M80 90 V176 M52 176 H108" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>' +
          '<path class="ru-sp-shade" d="M50 42 H110 L122 86 H38 Z" stroke="#e2e8f0" stroke-width="4.5" stroke-linejoin="round" fill="rgba(255,255,255,0.06)"/>' +
          '<g clip-path="url(#ruSpChainClip)">' +
            '<g class="ru-sp-chain">' +
              '<line x1="104" y1="62" x2="104" y2="114" stroke="#facc15" stroke-width="2.2" stroke-dasharray="2.5 2.5"/>' +
              '<circle cx="104" cy="118" r="4.2" fill="#facc15"/>' +
            '</g>' +
          '</g>' +
        '</svg>';

      var $ov = $(
        '<div id="ru-torsher-splash" class="ru-splash-overlay">' +
          '<div class="ru-splash-stage">' +
            '<div class="ru-sp-lampa-logo">' + lampaSvgHtml + '</div>' +
            torsherSvg +
          '</div>' +
          '<div class="ru-splash-brand">' +
            '<div class="ru-splash-title">ТОРШЕР</div>' +
            '<div class="ru-splash-ver">' + PLUGIN_VER + '</div>' +
          '</div>' +
        '</div>'
      );

      if (snap && snap.bgColor) $ov.css('background-color', snap.bgColor);
      if (snap && snap.bgImage) $ov.css('background-image', snap.bgImage);

      var dismissed = false;
      function dismiss() {
        if (dismissed) return;
        dismissed = true;
        try { $(document).off('keydown.ruSplash'); } catch (eSpOff) {}
        // Монтируем «Кто смотрит?» или мастер настройки СРАЗУ под заставкой Торшера,
        // чтобы при затухании #ru-torsher-splash не было ни кадра проскакивания главной страницы
        notifyTorsherSplashReady();
        $ov.addClass('is-hiding');
        setTimeout(function () {
          try { $ov.remove(); } catch (e) {}
          try {
            if (typeof document !== 'undefined' && document.querySelector('.ru-picker-overlay') && window.Lampa && Lampa.Controller) {
              Lampa.Controller.toggle('ru_profile_picker');
            }
          } catch (eCtrl) {}
        }, 450);
      }

      $ov.on('click', dismiss);
      try {
        $(document).off('keydown.ruSplash').on('keydown.ruSplash', function (ev) {
          if (dismissed || !ev) return;
          var kc = ev.keyCode || ev.which || 0;
          if (kc === 13 || kc === 23 || kc === 96 || kc === 27 || kc === 4 || kc === 97 || kc === 111 || kc === 461 || kc === 10009) {
            try { ev.preventDefault(); ev.stopPropagation(); } catch (eEv) {}
            dismiss();
          }
        });
      } catch (eSpK) {}
      $('body').append($ov);

      // Точный FLIP-расчёт: ставим нашу иконку Lampa пиксел-в-пиксел на место родной иконки .welcome
      try {
        var logoEl = $ov.find('.ru-sp-lampa-logo')[0];
        if (logoEl && typeof logoEl.getBoundingClientRect === 'function') {
          logoEl.style.transform = 'none';
          var targetRect = logoEl.getBoundingClientRect();
          logoEl.style.transform = '';
          if (targetRect && targetRect.width > 8) {
            var vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 0;
            var vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 0;
            var srcCx = (snap && snap.cx > 0) ? snap.cx : (vw / 2);
            var srcCy = (snap && snap.cy > 0) ? snap.cy : (vh / 2);
            // Если DOM .welcome уже закрыт — калибровка по реальному экрану Lampa (40% vw портрет, 22.3% vh альбом)
            var srcW = (snap && snap.width > 20) ? snap.width : (vh > vw ? vw * 0.40 : vh * 0.223);
            if (srcW > 20) {
              var tCx = targetRect.left + targetRect.width / 2;
              var tCy = targetRect.top + targetRect.height / 2;
              var dx = Math.round((srcCx - tCx) * 10) / 10;
              var dy = Math.round((srcCy - tCy) * 10) / 10;
              var sc = Math.max(1.1, Math.min(10.0, srcW / targetRect.width));
              $ov[0].style.setProperty('--ru-sp-dx', dx + 'px');
              $ov[0].style.setProperty('--ru-sp-dy', dy + 'px');
              $ov[0].style.setProperty('--ru-sp-scale', sc.toFixed(3));
            }
          }
        }
      } catch (eFlip) {}

      // Запускаем анимацию на следующем кадре, чтобы стартовая позиция отрисовалась без скачка
      var startAnim = function () {
        $ov.addClass('is-running');
        setTimeout(function () {
          if (!dismissed) $ov.addClass('is-lit');
        }, 1320);
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(startAnim);
        });
      } else {
        setTimeout(startAnim, 20);
      }

      setTimeout(dismiss, 2350);
    } catch (e) {
      logWarn('playTorsherStartupAnimation', e);
      notifyTorsherSplashReady();
    }
  }


  // --- Меню действий скачивания (долгий тап по конкретной раздаче) ---

  function openDownloadChoiceMenu(torrentItem, card, isBestFlow, extraLampaItems, extraLampaOnSelect) {
    try {
      if (!window.Lampa || !Lampa.Select) {
        if (isBestFlow) runBestTorrentSearch(card, 0, 'download');
        else if (torrentItem) downloadTorrentItem(torrentItem, card, 'app');
        return;
      }

      var baseTitle = (torrentItem && (torrentItem.Title || torrentItem.title)) || (card && getCardTitle(card)) || 'Скачивание торрента';
      if (baseTitle.length > 44) baseTitle = baseTitle.slice(0, 44) + '…';

      var items = [
        {
          title: '⬇ Скачать (выбрать приложение)',
          subtitle: 'Открыть системный выбор торрент-клиента (magnet)',
          _ru_dl6a: 'client',
          selected: true
        },
        {
          title: '📋 Скопировать magnet-ссылку',
          subtitle: 'Скопировать magnet-ссылку в буфер обмена',
          _ru_dl6a: 'copy'
        }
      ];

      if (Array.isArray(extraLampaItems) && extraLampaItems.length) {
        for (var i = 0; i < extraLampaItems.length; i++) {
          var ex = extraLampaItems[i];
          if (ex && ex.title) items.push(ex);
        }
      }

      function executeAction(kind) {
        if (isBestFlow) {
          if (kind === 'copy') runBestTorrentSearch(card, 0, 'copy_magnet');
          else launchBestTorrentFlow(card, 'download');
          return;
        }
        if (!torrentItem) return;
        downloadTorrentItem(torrentItem, card, kind === 'copy' ? 'copy' : 'app');
      }

      var prevCtrlObj = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') ? Lampa.Controller.enabled() : null;
      var prevCtrlName = (prevCtrlObj && prevCtrlObj.name && prevCtrlObj.name !== 'select') ? prevCtrlObj.name : 'content';
      Lampa.Select.show({
        title: baseTitle,
        items: items,
        _ru_custom_select: true,
        onSelect: function (item) {
          if (item && item._ru_dl6a) {
            closeSelectOnly();
            try {
              if (prevCtrlName && prevCtrlName !== 'content' && window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
                Lampa.Controller.toggle(prevCtrlName);
              }
            } catch (eCtrl) {}
            executeAction(item._ru_dl6a);
            return;
          }
          if (typeof extraLampaOnSelect === 'function') {
            return extraLampaOnSelect.apply(this, arguments);
          }
        },
        onBack: function () {
          backToController(prevCtrlName);
        }
      });
    } catch (e) {
      logWarn('openDownloadChoiceMenu', e);
    }
  }

  // --- Вариант 4Б: Единый конструктор «Моей комбинации» ---

  function openComboHubMenu() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var curRows = typeof getCustomComboRowIds === 'function' ? getCustomComboRowIds() : [];
      var cnt = Array.isArray(curRows) ? curRows.length : 0;
      Lampa.Select.show({
        title: 'Конструктор: Моя комбинация (' + cnt + ' рядов)',
        items: [
          {
            title: '⚡ Готовые пресеты',
            subtitle: 'Выбрать базовый набор подборок в 1 клик',
            action: 'preset',
            selected: true
          },
          {
            title: '☑ Выбрать ряды (по одному)',
            subtitle: 'Добавить, убрать или переставить любой отдельный ряд из любого раздела (' + cnt + ' выбрано)',
            action: 'rows'
          },
          {
            title: '↕ Порядок рядов',
            subtitle: 'Переместить выбранные подборки выше или ниже',
            action: 'order'
          },
          {
            title: '👁 Применить и открыть «Мою комбинацию»',
            subtitle: 'Сразу перейти на экран с текущими рядами',
            action: 'apply'
          },
          {
            title: '↺ Сбросить по умолчанию',
            subtitle: 'Вернуть стартовый набор рядов',
            action: 'reset'
          }
        ],
        _ru_custom_select: true,
        onSelect: function (item) {
          if (!item) return;
          if (item.action === 'preset') openComboPresetLoader();
          else if (item.action === 'rows') openUniversalRowEditor('combo', openComboHubMenu);
          else if (item.action === 'order') openComboOrderSelect();
          else if (item.action === 'apply') {
            closeSelectOnly();
            if (typeof closeSettingsCompletely === 'function') closeSettingsCompletely();
            clearCache();
            settingsDirty = false;
            reloadMain('combo', false);
          } else if (item.action === 'reset') {
            Lampa.Storage.set(PLUGIN_ID + '_combo_rows', []);
            clearCache();
            settingsDirty = true;
            noty('«Моя комбинация» сброшена по умолчанию');
            setTimeout(openComboHubMenu, 120);
          }
        },
        onBack: function () {
          if (typeof isRightSettingsDomOpen === 'function' && isRightSettingsDomOpen()) {
            backToSettings();
          } else {
            backToController('content');
          }
        }
      });
    } catch (e) {
      logWarn('openComboHubMenu', e);
    }
  }

  // --- Пункт #3: Вкладка «Торренты» в поиске + скрытие вкладки AI ---

  function hideAiSearchTabInDom() {
    try {
      if (typeof window.$ !== 'function') return;
      $('.search-sources .search-source, .search__sources .search-source, .search-sources .selector, .search__sources .selector, .search-box .selector, .search .selector, .search .search-source').each(function () {
        var $el = $(this);
        var txt = String($el.text() || '').trim().toLowerCase();
        var src = String($el.attr('data-source') || '').trim().toLowerCase();
        if (txt.length > 36) return;
        if (
          src === 'ai' ||
          src.indexOf('ai') === 0 ||
          txt === 'ai' ||
          txt === 'ии' ||
          txt.indexOf('ai-') === 0 ||
          txt.indexOf('ai ') === 0 ||
          txt.indexOf('ассистент') !== -1 ||
          txt.indexOf('assistant') !== -1
        ) {
          var hadFocus = $el.hasClass('focus');
          $el.addClass('ru-hide-ai-tab').removeClass('selector focus').hide();
          if (hadFocus) {
            var $sib = $el.parent().find('.selector:not(.ru-hide-ai-tab)').first();
            if ($sib.length && window.Lampa && Lampa.Controller && typeof Lampa.Controller.collectionFocus === 'function') {
              Lampa.Controller.collectionFocus($sib[0], $el.parent()[0]);
            }
          }
        }
      });
    } catch (e) {}
  }

  function openCategorySubmenuForMode(mode) {
    var m = String(mode || '');
    if (m.indexOf('all_movies') === 0) { openAllMoviesMenuSelect(); return true; }
    if (m.indexOf('all_tv') === 0) { openAllTvMenuSelect(); return true; }
    if (m.indexOf('all_cartoons') === 0) { openAllCartoonsMenuSelect(); return true; }
    if (m === 'ru' || m.indexOf('ru_') === 0) { openRuMenuSelect(); return true; }
    if (m === 'world' || m.indexOf('world_') === 0) { openWorldMenuSelect(); return true; }
    if (m === 'tr' || m.indexOf('tr_') === 0) { openTrMenuSelect(); return true; }
    if (m === 'kr' || m.indexOf('kr_') === 0) { openKrMenuSelect(); return true; }
    if (m === 'in' || m.indexOf('in_') === 0) { openInMenuSelect(); return true; }
    if (m === 'anime' || m.indexOf('anime_') === 0) { openAnimeMenuSelect(); return true; }
    if (m === 'shows' || m.indexOf('shows_') === 0) { openShowsMenuSelect(); return true; }
    return false;
  }

  var lastDefaultRowIdsByMode = {};

  function getCategoryCustomRowIds(mode) {
    if (mode === 'combo') return getCustomComboRowIds();
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_cat_layout_' + mode, null);
      if (typeof raw === 'string') raw = JSON.parse(raw);
      if (Array.isArray(raw) && raw.length) return raw;
    } catch (e) {}
    return null;
  }

  function saveCategoryCustomRowIds(mode, ids) {
    if (mode === 'combo') {
      saveCustomComboRowIds(ids);
      return;
    }
    try {
      if (!ids || !ids.length) Lampa.Storage.set(PLUGIN_ID + '_cat_layout_' + mode, '');
      else Lampa.Storage.set(PLUGIN_ID + '_cat_layout_' + mode, ids);
      markSettingsUpdated();
      scheduleSyncPush('settings');
    } catch (e) {
      logWarn('saveCategoryCustomRowIds', e);
    }
  }

  function applyCustomCategoryLayout(mode, parts, gen) {
    try {
      if (!Array.isArray(parts) || !mode || mode === 'standard') return parts;
      var defIds = [];
      var headParts = [];
      for (var i = 0; i < parts.length; i++) {
        if (parts[i] && parts[i]._ru_row_id) defIds.push(parts[i]._ru_row_id);
        else headParts.push(parts[i]);
      }
      if (defIds.length) lastDefaultRowIdsByMode[mode] = defIds.slice();
      if (mode === 'combo') return parts; // combo уже использует getCustomComboRowIds()
      var customIds = getCategoryCustomRowIds(mode);
      if (!customIds || !customIds.length) return parts;
      var index = getAllRowsIndex();
      var rows = collectLabeledRowsByIds(customIds, index, false);
      if (!rows.length) return parts;
      var batch = createScreenBatch(gen);
      var out = headParts.slice();
      for (var r = 0; r < rows.length; r++) {
        out.push(makeTmdbPart(rows[r], batch));
      }
      return out;
    } catch (e) {
      logWarn('applyCustomCategoryLayout', e);
      return parts;
    }
  }

  function openUniversalRowEditor(mode, onBack, focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var index = getAllRowsIndex();
      var curIds = (mode === 'combo' ? getCustomComboRowIds() : getCategoryCustomRowIds(mode)) || (lastDefaultRowIdsByMode[mode] ? lastDefaultRowIdsByMode[mode].slice() : []);
      var saveIdsFn = function (nextIds) {
        if (mode === 'combo') saveCustomComboRowIds(nextIds);
        else saveCategoryCustomRowIds(mode, nextIds);
      };
      var items = [
        { title: '➕ Добавить любой ряд из любого раздела', subtitle: 'Выбрать отдельный ряд из Наше кино, Мир, Турция, Корея, Аниме, ТВ-шоу', action: 'add_row' }
      ];
      if (settingsDirty) {
        items.push({ title: '✓ Применить изменения сейчас', subtitle: 'Обновить страницу с выбранным составом рядов', action: 'apply_now' });
      }
      for (var i = 0; i < curIds.length; i++) {
        var rid = curIds[i];
        var meta = index[rid];
        var rTitle = meta ? (meta.labeledTitle || (meta.row && meta.row.title) || rid) : rid;
        items.push({
          title: (i + 1) + '. ' + rTitle,
          subtitle: 'Нажмите, чтобы подвинуть ⬆/⬇ или убрать ряд',
          rowIdx: i,
          rowId: rid,
          selected: !!(focusRowId && rid === focusRowId)
        });
      }
      function openAddAnyRowPicker(scopeFilter, focusAddId) {
        if (!scopeFilter) {
          Lampa.Select.show({
            title: '➕ Добавить ряд — выберите раздел',
            _ru_custom_select: true,
            items: [
              { title: 'Наше кино', subtitle: 'Фильмы, сериалы, СССР, жанры и подборки', scope: 'ru' },
              { title: 'Мир', subtitle: 'Зарубежные новинки, лучшее, классика и жанры', scope: 'world' },
              { title: 'Турецкое', subtitle: 'Турецкие сериалы и фильмы', scope: 'tr' },
              { title: 'Корейское', subtitle: 'Корейские дорамы и фильмы', scope: 'kr' },
              { title: '🇮🇳 Индийское', subtitle: 'Болливуд, Южная Индия, классика, жанры и сериалы', scope: 'in' },
              { title: 'Аниме', subtitle: 'Романтика, сказки и повседневность', scope: 'anime' },
              { title: 'ТВ-шоу', subtitle: 'Российские шоу, юмор, музыка и телеигры', scope: 'shows' },
              { title: '📚 Все доступные ряды одним списком', subtitle: 'Показать все ряды со всех разделов', scope: '__all__' }
            ],
            onSelect: function (sc) {
              if (!sc || !sc.scope) return;
              openAddAnyRowPicker(sc.scope);
            },
            onBack: function () { setTimeout(function () { openUniversalRowEditor(mode, onBack); }, 40); }
          });
          return;
        }
        var allKeys = Object.keys(index);
        var addItems = [];
        for (var k = 0; k < allKeys.length; k++) {
          var idK = allKeys[k];
          var mK = index[idK];
          if (!mK) continue;
          if (scopeFilter !== '__all__' && mK.scope !== scopeFilter) continue;
          var labelK = mK.labeledTitle || (mK.row && mK.row.title) || idK;
          var alreadyIn = curIds.indexOf(idK) !== -1;
          addItems.push({
            title: (alreadyIn ? '✓ ' : '+ ') + labelK,
            subtitle: (mK.blockTitle ? (mK.blockTitle + ' · ') : '') + (alreadyIn ? 'Уже на странице (нажмите, чтобы убрать)' : 'Нажмите, чтобы добавить на страницу'),
            addId: idK,
            alreadyIn: alreadyIn,
            selected: !!(focusAddId && idK === focusAddId)
          });
        }
        if (!addItems.length) {
          noty('В этом разделе нет рядов');
          openAddAnyRowPicker(null);
          return;
        }
        Lampa.Select.show({
          title: '➕ Выберите ряд (' + addItems.length + ')',
          _ru_custom_select: true,
          items: addItems,
          onSelect: function (a) {
            if (a && a.addId) {
              var posA = curIds.indexOf(a.addId);
              if (posA !== -1) {
                if (curIds.length <= 1) {
                  noty('На странице должен остаться хотя бы 1 ряд');
                } else {
                  curIds.splice(posA, 1);
                  saveIdsFn(curIds);
                  settingsDirty = true;
                  noty('Ряд убран');
                }
              } else {
                curIds.push(a.addId);
                saveIdsFn(curIds);
                settingsDirty = true;
                noty('Ряд добавлен');
              }
            }
            setTimeout(function () { openAddAnyRowPicker(scopeFilter, a && a.addId); }, 40);
          },
          onBack: function () { setTimeout(function () { openAddAnyRowPicker(null); }, 40); }
        });
      }

      Lampa.Select.show({
        title: '📋 Ряды: ' + getTitleForMode(mode) + ' (' + curIds.length + ')',
        _ru_custom_select: true,
        items: items,
        onSelect: function (sel) {
          if (!sel) return;
          if (sel.action === 'add_row') {
            openAddAnyRowPicker(null);
            return;
          }
          if (sel.action === 'apply_now') {
            settingsDirty = false;
            closeSelectOnly();
            if (typeof closeSettingsCompletely === 'function') closeSettingsCompletely();
            reloadMain(mode, false);
            return;
          }
          if (typeof sel.rowIdx === 'number' && sel.rowId) {
            function openRowMoveSubmenu(targetRowId, focusMove) {
              var idx = curIds.indexOf(targetRowId);
              if (idx === -1) {
                setTimeout(function () { openUniversalRowEditor(mode, onBack); }, 40);
                return;
              }
              var mRow = index[targetRowId];
              var rowLabel = mRow ? (mRow.labeledTitle || (mRow.row && mRow.row.title) || targetRowId) : targetRowId;
              var actItems = [];
              if (idx > 0) actItems.push({ title: '⬆ Поднять выше', move: -1, selected: focusMove === -1 });
              if (idx < curIds.length - 1) actItems.push({ title: '⬇ Опустить ниже', move: 1, selected: focusMove === 1 });
              if (idx > 0) actItems.push({ title: '⏫ В самый верх (1-е место)', move: 'top', selected: focusMove === 'top' });
              if (idx < curIds.length - 1) actItems.push({ title: '⏬ В самый низ', move: 'bottom', selected: focusMove === 'bottom' });
              if (curIds.length > 1) actItems.push({ title: '🗑 Убрать ряд со страницы', move: 'remove' });
              actItems.push({ title: '← Вернуться к списку рядов', move: 'back' });
              Lampa.Select.show({
                title: (idx + 1) + '/' + curIds.length + ' — ' + rowLabel,
                _ru_custom_select: true,
                items: actItems,
                onSelect: function (ma) {
                  if (!ma || ma.move === 'back') {
                    setTimeout(function () { openUniversalRowEditor(mode, onBack, targetRowId); }, 40);
                    return;
                  }
                  if (ma.move === -1 && idx > 0) {
                    var tmp = curIds[idx - 1]; curIds[idx - 1] = curIds[idx]; curIds[idx] = tmp;
                    saveIdsFn(curIds);
                    settingsDirty = true;
                    setTimeout(function () { openRowMoveSubmenu(targetRowId, -1); }, 30);
                    return;
                  }
                  if (ma.move === 1 && idx < curIds.length - 1) {
                    var tmp2 = curIds[idx + 1]; curIds[idx + 1] = curIds[idx]; curIds[idx] = tmp2;
                    saveIdsFn(curIds);
                    settingsDirty = true;
                    setTimeout(function () { openRowMoveSubmenu(targetRowId, 1); }, 30);
                    return;
                  }
                  if (ma.move === 'top' && idx > 0) {
                    var el = curIds.splice(idx, 1)[0]; curIds.unshift(el);
                    saveIdsFn(curIds);
                    settingsDirty = true;
                    setTimeout(function () { openUniversalRowEditor(mode, onBack, targetRowId); }, 40);
                    return;
                  }
                  if (ma.move === 'bottom' && idx < curIds.length - 1) {
                    var elB = curIds.splice(idx, 1)[0]; curIds.push(elB);
                    saveIdsFn(curIds);
                    settingsDirty = true;
                    setTimeout(function () { openUniversalRowEditor(mode, onBack, targetRowId); }, 40);
                    return;
                  }
                  if (ma.move === 'remove' && curIds.length > 1) {
                    curIds.splice(idx, 1);
                    var nextFocus = curIds[Math.min(idx, curIds.length - 1)] || '';
                    saveIdsFn(curIds);
                    settingsDirty = true;
                    setTimeout(function () { openUniversalRowEditor(mode, onBack, nextFocus); }, 40);
                    return;
                  }
                  setTimeout(function () { openUniversalRowEditor(mode, onBack, targetRowId); }, 40);
                },
                onBack: function () { setTimeout(function () { openUniversalRowEditor(mode, onBack, targetRowId); }, 40); }
              });
            }
            openRowMoveSubmenu(sel.rowId, -1);
          }
        },
        onBack: function () {
          if (typeof onBack === 'function') {
            onBack();
          } else if (settingsDirty) {
            settingsDirty = false;
            reloadMain(mode, false);
          } else {
            backToController('content');
          }
        }
      });
    } catch (e) {
      logWarn('openUniversalRowEditor', e);
      backToController('content');
    }
  }

  function openCategoryManageMenu(mode) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var m = String(mode || currentMode || 'ru');
      var title = getTitleForMode(m);
      var isCombo = (m === 'combo' || m.indexOf('combo_') === 0);
      var isBest12m = isBest12mEnabled();
      var isWorldFirst = getBool('world_first', false);
      var isSeriesFirst = getBool('series_first', false);
      var isHideWatched = getBool('hide_watched', false);
      var isCurStart = getStartMode() === m;
      var curRowIds = getCategoryCustomRowIds(m) || lastDefaultRowIdsByMode[m] || [];
      var hasCustomLayout = !!(m !== 'combo' && getCategoryCustomRowIds(m));

      var items = [
        {
          title: '📋 Ряды страницы: состав и порядок (' + curRowIds.length + ')',
          subtitle: 'Включить, убрать, добавить или передвинуть ⬆/⬇ любые ряды',
          action: 'rows'
        },
        {
          title: isCombo ? '🎭 Готовые пресеты комбинации' : '📂 Подразделы и жанры категории',
          subtitle: isCombo ? 'Выбрать тематический пресет' : 'Перейти в подраздел «' + title + '»',
          action: 'sub'
        },
        {
          title: '🌍 Сначала Мир, потом Наше: ' + (isWorldFirst ? 'ВКЛ' : 'ВЫКЛ'),
          subtitle: 'Порядок зарубежных и наших рядов',
          action: 'toggle_world_first'
        },
        {
          title: '📺 Сначала сериалы, потом кино: ' + (isSeriesFirst ? 'ВКЛ' : 'ВЫКЛ'),
          subtitle: 'Порядок сериалов и фильмов на экране',
          action: 'toggle_series_first'
        },
        {
          title: '👍 Лучшее за 12 месяцев: ' + (isBest12m ? 'ВКЛ' : 'ВЫКЛ'),
          subtitle: 'Сортировка рядов по лучшим оценкам за год',
          action: 'toggle_best12m'
        },
        {
          title: '👁 Скрывать просмотренные: ' + (isHideWatched ? 'ВКЛ' : 'ВЫКЛ'),
          subtitle: 'Убирать просмотренные карточки из рядов',
          action: 'toggle_hide_watched'
        },
        {
          title: (isCurStart ? '✓ ' : '📌 ') + 'Сделать домашней страницей',
          subtitle: isCurStart ? 'Уже выбрана стартовой на этом устройстве' : 'Открывать «' + title + '» при запуске Lampa',
          action: 'set_start'
        }
      ];

      if (hasCustomLayout || m === 'combo') {
        items.push({
          title: '↺ Сбросить ряды по умолчанию',
          subtitle: 'Вернуть стандартный набор и порядок рядов этой страницы',
          action: 'reset_rows'
        });
      }
      items.push({
        title: '⚙ Все настройки Торшера',
        subtitle: 'Открыть правое меню настроек Торшера',
        action: 'open_settings'
      });

      Lampa.Select.show({
        title: '⚙ Конструктор: ' + title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (a) {
          if (!a || !a.action) return;
          if (a.action === 'rows') {
            if (m === 'combo' && typeof openComboHubMenu === 'function') {
              openUniversalRowEditor('combo', function () { openCategoryManageMenu(m); });
            } else {
              openUniversalRowEditor(m, function () { openCategoryManageMenu(m); });
            }
          } else if (a.action === 'sub') {
            if (isCombo) {
              openComboMenuSelect();
            } else if (!openCategorySubmenuForMode(m)) {
              backToController('content');
            }
          } else if (a.action === 'set_start') {
            Lampa.Storage.set(PLUGIN_ID + '_start_mode', m);
            Lampa.Storage.set(PLUGIN_ID + '_last_mode', m);
            if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
            if ((typeof isLocalHomePerDevice !== 'function' || !isLocalHomePerDevice()) && typeof scheduleSyncPush === 'function') {
              scheduleSyncPush('start_mode', 1200);
            }
            noty('Домашняя страница: ' + title);
            backToController('content');
          } else if (a.action === 'toggle_best12m') {
            setBest12mEnabled(!isBest12m);
            if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
            if (typeof scheduleSyncPush === 'function') scheduleSyncPush('best_12m', 1200);
            backToController('content');
            reloadMain(m, false);
          } else if (a.action === 'toggle_world_first') {
            setBool('world_first', !isWorldFirst);
            markSettingsUpdated();
            scheduleSyncPush('settings');
            backToController('content');
            reloadMain(m, false);
          } else if (a.action === 'toggle_series_first') {
            setBool('series_first', !isSeriesFirst);
            markSettingsUpdated();
            scheduleSyncPush('settings');
            backToController('content');
            reloadMain(m, false);
          } else if (a.action === 'toggle_hide_watched') {
            setBool('hide_watched', !isHideWatched);
            markSettingsUpdated();
            scheduleSyncPush('settings');
            backToController('content');
            reloadMain(m, false);
          } else if (a.action === 'reset_rows') {
            if (m === 'combo') saveCustomComboRowIds(DEFAULT_COMBO_ROW_IDS.slice());
            else saveCategoryCustomRowIds(m, null);
            noty('Ряды сброшены по умолчанию');
            backToController('content');
            reloadMain(m, false);
          } else if (a.action === 'open_settings') {
            openTorsherSettingsPanel(PLUGIN_ID);
          }
        },
        onBack: function () {
          if (settingsDirty) {
            settingsDirty = false;
            reloadMain(m, false);
          } else {
            backToController('content');
          }
        }
      });
    } catch (e) {
      logWarn('openCategoryManageMenu', e);
      backToController('content');
    }
  }

  function escSvgText(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function truncSvgText(str, maxLen) {
    var s = String(str || '').trim();
    return s.length > maxLen ? (s.slice(0, maxLen - 1) + '…') : s;
  }

  function buildTorrentPosterSvg(t, presetInfo, hasBgPoster) {
    var meta = (typeof parseTorrentMeta === 'function') ? parseTorrentMeta(t, { id: 0 }, false) : null;
    var rawTitle = String((t && (t.Title || t.title || t.Name)) || '');
    var tl = rawTitle.toLowerCase();
    var res = meta ? meta.res : 0;
    var qLabel = res >= 2160 ? '4K' : (res >= 1080 ? '1080p' : (res >= 720 ? '720p' : 'SD'));
    var isBest = !!(presetInfo && presetInfo.isBest);
    var ribbonText = (presetInfo && presetInfo.ribbonText) ? String(presetInfo.ribbonText) : '';

    var bg = '#151922';
    var accent = '#64748b';
    var accentSoft = 'rgba(100,116,139,0.22)';
    if (presetInfo && presetInfo.accent) {
      accent = presetInfo.accent;
      bg = presetInfo.bg || bg;
      accentSoft = presetInfo.accentSoft || 'rgba(255,255,255,0.12)';
    } else if (res >= 2160) {
      bg = '#181424';
      accent = (meta && (meta.isHDR || meta.isDV)) ? '#f43f5e' : '#a855f7';
      accentSoft = (meta && (meta.isHDR || meta.isDV)) ? 'rgba(244,63,94,0.22)' : 'rgba(168,85,247,0.20)';
    } else if (res >= 1080) {
      bg = '#111a24';
      accent = '#38bdf8';
      accentSoft = 'rgba(56,189,248,0.20)';
    } else if (res >= 720) {
      bg = '#101d1e';
      accent = '#2dd4bf';
      accentSoft = 'rgba(45,212,191,0.18)';
    }

    // Видео-теги (SDR / DV / HDR / CAM / источник)
    var vTags = [];
    if (meta && meta.isCam) vTags.push('CAM/SCR');
    else {
      if (meta && meta.isDV) vTags.push('DV');
      if (meta && meta.isHDR) vTags.push('HDR');
      if (res >= 2160 && !(meta && (meta.isHDR || meta.isDV))) vTags.push('SDR');
      if (/\b(bdremux|remux)\b/i.test(tl)) vTags.push('REMUX');
      else if (/\bweb-?dl\b/i.test(tl)) vTags.push('WEB-DL');
      else if (/\b(bluray|blu-?ray)\b/i.test(tl)) vTags.push('BluRay');
      else if (/\bbdrip\b/i.test(tl)) vTags.push('BDRip');
      else if (/\bwebrip\b/i.test(tl)) vTags.push('WEBRip');
      else if (/\b(hevc|h\.?265|x265)\b/i.test(tl)) vTags.push('HEVC');
    }
    var voiceStudioLabel = (meta && meta.voiceStudio) ? ('🎙 ' + meta.voiceStudio) : '';
    var vTagParts = vTags.slice(0, 2);
    if (voiceStudioLabel) vTagParts.push(voiceStudioLabel);
    var vTagLine = vTagParts.join(' · ');

    // Размер и сиды
    var sizeNum = Number((t && (t.Size || t.size)) || 0) || 0;
    var sizeStr = sizeNum > 0 ? formatSizeGb(sizeNum) : '—';
    var seeders = Number((t && (t.Seeders || t.seeders)) || 0) || 0;
    var seedColor = seeders >= 10 ? '#4ade80' : (seeders > 0 ? '#facc15' : '#f87171');
    var seedStr = '▲ ' + seeders + ' сид.';

    // Дизайн 1: Крупный блок сезона и полоса полноты (единый парсер parseTorrentEpisodeInfo)
    var epInfoSvg = parseTorrentEpisodeInfo(rawTitle);
    var seasonsArr = (meta && Array.isArray(meta.seasons)) ? meta.seasons : [];
    var isMultiSeason = seasonsArr.length > 1 || /(все\s*сезоны|complete\s*series)/i.test(tl);
    var isSeriesTor = isMultiSeason || seasonsArr.length > 0 || epInfoSvg.hasEpInfo || epInfoSvg.isComplete;

    var seasonBlockSvg = '';
    if (isSeriesTor) {
      var sDisp = seasonsArr.length ? seasonsArr[0] : 1;
      var barTitle = 'СЕЗОН ' + sDisp;
      var barSub = '✓ ПОЛНЫЙ';
      var barColor = '#4ade80';
      var barPct = 100;

      if (isMultiSeason) {
        barTitle = seasonsArr.length > 1
          ? ('СЕЗОНЫ ' + seasonsArr[0] + '–' + seasonsArr[seasonsArr.length - 1])
          : 'ВСЕ СЕЗОНЫ';
        barSub = '★ ВСЕ СЕЗОНЫ';
        barColor = '#60a5fa';
        barPct = 100;
      } else if (epInfoSvg.isSingleEp) {
        barSub = epInfoSvg.epTotal > 0
          ? ('Только ' + epInfoSvg.singleEpNum + ' из ' + epInfoSvg.epTotal)
          : ('Только ' + epInfoSvg.singleEpNum + ' сер.');
        barColor = '#fb923c';
        barPct = 18;
      } else if (epInfoSvg.isComplete) {
        barSub = epInfoSvg.epTotal > 0 ? ('✓ ПОЛНЫЙ · ' + epInfoSvg.epTotal + ' сер.') : '✓ ПОЛНЫЙ';
        barColor = '#4ade80';
        barPct = 100;
      } else if (epInfoSvg.hasEpInfo && epInfoSvg.epFrom > 0 && epInfoSvg.epTo >= epInfoSvg.epFrom) {
        if (epInfoSvg.epTotal > 0) {
          barPct = Math.max(14, Math.min(94, Math.round((epInfoSvg.epCount / Math.max(1, epInfoSvg.epTotal)) * 100)));
          barSub = '◷ ' + epInfoSvg.epFrom + '–' + epInfoSvg.epTo + ' из ' + epInfoSvg.epTotal + ' сер.';
        } else {
          barPct = epInfoSvg.isPartialTail ? 35 : 85;
          barSub = '◷ ' + epInfoSvg.epFrom + '–' + epInfoSvg.epTo + ' сер.';
        }
        barColor = '#facc15';
      }
      var fillW = Math.max(12, Math.round((148 * barPct) / 100));
      seasonBlockSvg =
        '<rect x="18" y="106" width="164" height="50" rx="10" fill="rgba(10,14,22,0.72)" stroke="' + barColor + '" stroke-opacity="0.55" stroke-width="1.2"/>' +
        '<text x="100" y="123" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="13" font-weight="800">' + escSvgText(truncSvgText(barTitle, 18)) + '</text>' +
        '<rect x="26" y="129" width="148" height="7" rx="3.5" fill="rgba(255,255,255,0.16)"/>' +
        '<rect x="26" y="129" width="' + fillW + '" height="7" rx="3.5" fill="' + barColor + '"/>' +
        '<text x="100" y="150" text-anchor="middle" fill="' + barColor + '" font-family="sans-serif" font-size="11.5" font-weight="800">' + escSvgText(truncSvgText(barSub, 21)) + '</text>';
    }

    var audioTag = '';
    if (meta && meta.isDub) audioTag = 'ДУБЛЯЖ';
    else if (/\b5\.1\b/.test(tl)) audioTag = 'RUS 5.1';
    else if (meta && meta.hasRusAudio) audioTag = 'RUS';
    else if (meta && meta.isSubOnly) audioTag = 'SUB';
    if (meta && meta.isCam) audioTag = 'ЭКРАНКА';

    var trackerRaw = String((t && (t.Tracker || t.tracker)) || '').split(',')[0].trim();
    var footerParts = [];
    if (audioTag) footerParts.push(audioTag);
    if (trackerRaw) footerParts.push(trackerRaw);
    var footerLine = truncSvgText(footerParts.join(' · ') || 'torrent', 21);

    // Без url(#...) внутри data-URI SVG: на части Android TV WebView ссылки на #id внутри <img> ломают отрисовку постера
    var bgLayer = hasBgPoster
      ? '<rect width="200" height="300" rx="14" fill="' + bg + '" fill-opacity="0.62"/>' +
        '<rect x="0" y="180" width="200" height="120" rx="14" fill="' + bg + '" fill-opacity="0.48"/>'
      : '<rect width="200" height="300" rx="14" fill="' + bg + '"/>';

    var topRibbon = ribbonText
      ? '<path d="M2,16 Q2,2 16,2 H184 Q198,2 198,16 V34 H2 Z" fill="' + accent + '"/>' +
        '<text x="100" y="23" text-anchor="middle" fill="' + (isBest ? '#141108' : '#ffffff') + '" font-family="sans-serif" font-size="12.5" font-weight="900">' + escSvgText(truncSvgText(ribbonText, 19)) + '</text>'
      : '<path d="M2,12 Q2,2 12,2 H188 Q198,2 198,12 V14 H2 Z" fill="' + accent + '" fill-opacity="0.92"/>';

    var qY = ribbonText ? 76 : 68;
    var vY = ribbonText ? 96 : 90;
    var sizeY = isSeriesTor ? 194 : 168;
    var seedY = isSeriesTor ? 226 : 204;

    var movieDivider = isSeriesTor
      ? ''
      : '<line x1="26" y1="120" x2="174" y2="120" stroke="' + accent + '" stroke-opacity="0.32" stroke-width="1.2"/>';

    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" viewBox="0 0 200 300" preserveAspectRatio="none">' +
      bgLayer +
      topRibbon +
      '<rect x="1.5" y="1.5" width="197" height="297" rx="13.5" fill="none" stroke="' + accent + '" stroke-opacity="' + (ribbonText ? '0.96' : '0.72') + '" stroke-width="' + (ribbonText ? '3.5' : '2.6') + '"/>' +
      '<text x="100" y="' + qY + '" text-anchor="middle" fill="' + (isBest ? '#fde047' : '#ffffff') + '" font-family="sans-serif" font-size="38" font-weight="900">' + escSvgText(qLabel) + '</text>' +
      (vTagLine
        ? '<text x="100" y="' + vY + '" text-anchor="middle" fill="' + accent + '" font-family="sans-serif" font-size="12.5" font-weight="800">' + escSvgText(truncSvgText(vTagLine, 21)) + '</text>'
        : '') +
      movieDivider +
      seasonBlockSvg +
      '<text x="100" y="' + sizeY + '" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="27" font-weight="800">' + escSvgText(sizeStr) + '</text>' +
      '<text x="100" y="' + seedY + '" text-anchor="middle" fill="' + seedColor + '" font-family="sans-serif" font-size="18" font-weight="800">' + escSvgText(seedStr) + '</text>' +
      '<rect x="20" y="250" width="160" height="28" rx="14" fill="rgba(10,14,22,0.72)"/>' +
      '<text x="100" y="269" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="12" font-weight="700">' + escSvgText(footerLine) + '</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function resolveTargetSeasonForQuickPicks(card, explicitSeason) {
    if (Number(explicitSeason) > 0) return Number(explicitSeason);
    if (!card || !isCardTv(card)) return 0;
    try {
      if (typeof isCardWatching === 'function' && isCardWatching(card) && typeof resolveWatchingCardProgress === 'function') {
        var wp = resolveWatchingCardProgress(card);
        if (wp && wp.season > 0) return Number(wp.season);
      }
      if (typeof isCardWatched === 'function' && isCardWatched(card) && typeof detectNewSeasonForWatchedSeries === 'function') {
        var ns = detectNewSeasonForWatchedSeries(card);
        if (ns > 0) return Number(ns);
      }
    } catch (e) {}
    return 1;
  }

  function getTorrentIdentityKey(t) {
    if (!t || typeof t !== 'object') return '';
    var mag = String(t.MagnetUri || t.magnet || '').trim().toLowerCase();
    var hm = mag.match(/btih:([a-f0-9]{32,40})/i);
    var hash = String(t.Hash || t.hash || (hm ? hm[1] : '')).trim().toLowerCase();
    return hash || mag || String(t.Guid || t.Link || '') || (String(t.Title || t.title || '').trim().toLowerCase() + '|' + String(t.Size || t.size || ''));
  }

  function buildQuickPickPresets(card, results, explicitSeason) {
    try {
      if (!Array.isArray(results) || !results.length) return [];
      var safeCard = card || { id: 0 };
      var isTv = (typeof detectTvFromTorrentResults === 'function') ? detectTvFromTorrentResults(safeCard, results) : isCardTv(safeCard);
      var targetSeason = resolveTargetSeasonForQuickPicks(safeCard, explicitSeason);
      var cfg = (typeof getBestTorrentConfig === 'function') ? getBestTorrentConfig() : { quality: '1080', hdr: 'any' };

      var metas = [];
      for (var i = 0; i < results.length; i++) {
        metas.push(parseTorrentMeta(results[i], safeCard, isTv));
      }

      var presets = [];
      var used = {};
      function markUsed(item) {
        var k = getTorrentIdentityKey(item);
        if (k) used[k] = true;
      }
      function isUsed(item) {
        var k = getTorrentIdentityKey(item);
        return !!(k && used[k]);
      }

      function scorePresetCandidate(m, mode, bestSizeBytes) {
        var sc = 0;
        if (m.seeders > 0) sc += Math.min(45, Math.log(m.seeders + 1) * 10);
        else sc -= 40;
        sc += (m.releaseScore || 0);
        if (m.hasRusAudio) sc += 14;
        if (m.isDub) sc += 6;
        if (isTv && mode !== 'all_seasons') {
          if (m.seasons && m.seasons.length === 1 && m.seasons[0] === targetSeason) sc += 28;
          else if (m.seasons && m.seasons.indexOf(targetSeason) !== -1) sc += 16;
          if (m.isComplete) sc += 48;
          else if (m.isPartialTail) sc -= 110;
          else if (m.isSingleEp && m.epTotal > 1) sc -= 120;
          else if (m.epCount > 1 && m.epTotal > 0) sc += Math.min(24, Math.round((m.epCount / m.epTotal) * 24));
        }
        if (mode === '4k_sdr') {
          if (/\bsdr\b/i.test(String((m.item && m.item.Title) || ''))) sc += 10;
        } else if (mode === '4k_hdr') {
          if (m.isDV) sc += 8;
          if (m.isHDR) sc += 6;
        } else if (mode === '1080_mid') {
          var gb = (m.sizeBytes || 0) / (1024 * 1024 * 1024);
          if (/\b(remux|bdremux)\b/i.test(String((m.item && m.item.Title) || ''))) sc -= 22;
          if (bestSizeBytes > 0 && m.sizeBytes > 0 && m.sizeBytes < bestSizeBytes * 0.8) sc += 18;
          if (isTv) {
            if (gb >= 2.5 && gb <= 18) sc += 14;
            else if (gb > 28) sc -= 12;
          } else {
            if (gb >= 2 && gb <= 11) sc += 16;
            else if (gb > 18) sc -= 14;
          }
        } else if (mode === 'max_seeders') {
          var sSc = (m.seeders * 1000) + (m.hasRusAudio ? 200 : 0) + (m.isComplete ? 100 : 0) + (m.res >= 1080 ? 20 : 0);
          if (isTv && (m.isPartialTail || (m.isSingleEp && m.epTotal > 1))) sSc -= 500000;
          if (isTv && targetSeason > 0 && m.seasons && m.seasons.length === 1 && m.seasons[0] === targetSeason) sSc += 50;
          return sSc;
        } else if (mode === 'all_seasons') {
          sc += Math.min(35, (m.seasons ? m.seasons.length : 0) * 10);
          if (m.res >= 1080) sc += 12;
          else if (m.res >= 720) sc += 6;
        }
        return sc;
      }

      function pickByFilter(mode, filterFn, bestSizeBytes) {
        var cands = metas.filter(function (m) {
          return m && m.item && !isUsed(m.item) && !m.isCam && filterFn(m);
        });
        if (!cands.length) return null;
        var withSeeds = cands.filter(function (m) { return m.seeders > 0; });
        var pool = withSeeds.length ? withSeeds : cands;
        var win = null;
        var winSc = -Infinity;
        for (var j = 0; j < pool.length; j++) {
          var s = scorePresetCandidate(pool[j], mode, bestSizeBytes);
          if (s > winSc) { winSc = s; win = pool[j]; }
        }
        return win;
      }

      // 1. ★ ЛУЧШИЙ ВЫБОР (по настройкам по умолчанию)
      var bestMeta = (typeof pickBestTorrentFromResults === 'function')
        ? pickBestTorrentFromResults(safeCard, results, targetSeason, cfg, {})
        : null;
      var bestSizeBytes = (bestMeta && bestMeta.sizeBytes) ? bestMeta.sizeBytes : 0;
      var bestIs1080 = !!(bestMeta && bestMeta.res === 1080);
      var isMaxSeedersDefault = !!(cfg && (cfg.sortBy === 'seeders' || cfg.preset === 'max_seeders'));
      if (bestMeta && bestMeta.item) {
        markUsed(bestMeta.item);
        var bestRibbon = isMaxSeedersDefault
          ? '★ МАКС. СИДОВ'
          : (bestMeta._ru_seed_fallback ? '★ ЛУЧШИЙ · ⚡ СИДЫ' : '★ ЛУЧШИЙ ВЫБОР');
        presets.push({
          key: 'best',
          isBest: true,
          ribbonText: bestRibbon,
          accent: '#facc15',
          bg: '#1c180e',
          item: bestMeta.item,
          meta: bestMeta,
          targetSeason: targetSeason
        });
      }

      // 1b. 🔥 МАКС. СИДОВ (сначала ищем максимум среди HD/720p+, и только если нет — среди всех, включая SD)
      if (!isMaxSeedersDefault) {
        var bestSeedsFloor = (bestMeta && bestMeta.seeders) ? bestMeta.seeders : 0;
        var maxSeedMeta = pickByFilter('max_seeders', function (m) {
          if (m.seeders <= bestSeedsFloor) return false;
          if (m.res < 720) return false;
          if (isTv && targetSeason > 0 && m.seasons && m.seasons.length > 0 && m.seasons.indexOf(targetSeason) === -1) return false;
          return true;
        }, bestSizeBytes);
        if (!maxSeedMeta) {
          maxSeedMeta = pickByFilter('max_seeders', function (m) {
            if (m.seeders <= bestSeedsFloor) return false;
            if (isTv && targetSeason > 0 && m.seasons && m.seasons.length > 0 && m.seasons.indexOf(targetSeason) === -1) return false;
            return true;
          }, bestSizeBytes);
        }
        if (maxSeedMeta && maxSeedMeta.item && (!bestMeta || maxSeedMeta.seeders > bestSeedsFloor)) {
          markUsed(maxSeedMeta.item);
          presets.push({
            key: 'max_seeders',
            isBest: false,
            ribbonText: '🔥 МАКС. СИДОВ',
            accent: '#22c55e',
            bg: '#0f1f17',
            item: maxSeedMeta.item,
            meta: maxSeedMeta,
            targetSeason: targetSeason
          });
        }
      }

      // 2. 4K SDR
      var sdr4k = pickByFilter('4k_sdr', function (m) { return m.res >= 2160 && !m.isHDR && !m.isDV; }, bestSizeBytes);
      if (sdr4k && sdr4k.item) {
        markUsed(sdr4k.item);
        presets.push({
          key: '4k_sdr',
          isBest: false,
          ribbonText: '4K SDR',
          accent: '#a855f7',
          bg: '#181424',
          item: sdr4k.item,
          meta: sdr4k,
          targetSeason: targetSeason
        });
      }

      // 3. 4K HDR / DV
      var hdr4k = pickByFilter('4k_hdr', function (m) { return m.res >= 2160 && (m.isHDR || m.isDV); }, bestSizeBytes);
      if (hdr4k && hdr4k.item) {
        markUsed(hdr4k.item);
        presets.push({
          key: '4k_hdr',
          isBest: false,
          ribbonText: '4K HDR / DV',
          accent: '#f43f5e',
          bg: '#22131b',
          item: hdr4k.item,
          meta: hdr4k,
          targetSeason: targetSeason
        });
      }

      // 4. 1080p СРЕДНИЙ (или просто 1080p, если по умолчанию выбран не 1080p)
      var mid1080 = pickByFilter('1080_mid', function (m) { return m.res === 1080; }, bestSizeBytes);
      if (mid1080 && mid1080.item) {
        markUsed(mid1080.item);
        presets.push({
          key: '1080_mid',
          isBest: false,
          ribbonText: bestIs1080 ? '1080p СРЕДНИЙ' : '1080p',
          accent: '#38bdf8',
          bg: '#111a24',
          item: mid1080.item,
          meta: mid1080,
          targetSeason: targetSeason
        });
      }

      // 5. 720p
      var p720 = pickByFilter('720', function (m) { return m.res === 720; }, bestSizeBytes);
      if (p720 && p720.item) {
        markUsed(p720.item);
        presets.push({
          key: '720',
          isBest: false,
          ribbonText: '720p',
          accent: '#2dd4bf',
          bg: '#101d1e',
          item: p720.item,
          meta: p720,
          targetSeason: targetSeason
        });
      }

      // 5b. SD / 480p (WEB-DLRip / BDRip / DVDRip для мобильного интернета)
      var p480 = pickByFilter('480', function (m) { return m.res > 0 && m.res <= 576; }, bestSizeBytes);
      if (p480 && p480.item) {
        markUsed(p480.item);
        presets.push({
          key: '480',
          isBest: false,
          ribbonText: 'SD / 480p',
          accent: '#fb923c',
          bg: '#1c1712',
          item: p480.item,
          meta: p480,
          targetSeason: targetSeason
        });
      }

      // 6. ВСЕ СЕЗОНЫ (для многосезонных сериалов)
      var hasMultiSeason = isTv && (Number(safeCard.number_of_seasons) > 1 || metas.some(function (m) { return m.seasons && m.seasons.length > 1; }));
      if (hasMultiSeason) {
        var allS = pickByFilter('all_seasons', function (m) {
          return (m.seasons && m.seasons.length > 1) || /(все\s*сезоны|complete\s*series)/i.test(String((m.item && m.item.Title) || ''));
        }, bestSizeBytes);
        if (allS && allS.item) {
          markUsed(allS.item);
          presets.push({
            key: 'all_seasons',
            isBest: false,
            ribbonText: '★ ВСЕ СЕЗОНЫ',
            accent: '#60a5fa',
            bg: '#111827',
            item: allS.item,
            meta: allS,
            targetSeason: targetSeason
          });
        }
      }

      return presets;
    } catch (e) {
      logWarn('buildQuickPickPresets', e);
      return [];
    }
  }

  function injectQuickPickRowIntoTorrentsScreen() {
    try {
      if (typeof window.$ !== 'function') return;
      var active = getActiveAct();
      if (!active || active.component !== 'torrents') return;
      var $render = active.activity && typeof active.activity.render === 'function' ? active.activity.render() : $('.activity--active');
      if (!$render || !$render.length) return;

      // Приглушаем экранки в стандартном списке ниже и привязываем исходные данные раздачи + долгий тап
      var movieForList = active.movie || lastOpenedCard || null;
      $render.find('.torrent-item').each(function (domIdx) {
        var el = this;
        var $it = $(el);
        if (!el._ru_tor_item && lastParserTorrentResults && lastParserTorrentResults.length) {
          var dTitle = normalizeTorrentTitleForMatch($it.find('.torrent-item__title').text() || '');
          var matchedTor = null;
          if (dTitle) {
            for (var ti = 0; ti < lastParserTorrentResults.length; ti++) {
              var cand = lastParserTorrentResults[ti];
              var cTitle = normalizeTorrentTitleForMatch(cand && (cand.Title || cand.title));
              if (cTitle && (cTitle === dTitle || dTitle.indexOf(cTitle) !== -1 || cTitle.indexOf(dTitle) !== -1)) {
                matchedTor = cand;
                break;
              }
            }
          }
          if (!matchedTor && domIdx >= 0 && domIdx < lastParserTorrentResults.length) {
            matchedTor = lastParserTorrentResults[domIdx];
          }
          if (matchedTor) el._ru_tor_item = matchedTor;
        }
        if ($it.attr('data-ru-styled')) return;
        $it.attr('data-ru-styled', '1');
        var txt = $it.find('.torrent-item__title').text() || '';
        if (/\b(camrip|cam|ts|hdts|telesync|screener|dvdscr|экранка|камрип)\b/i.test(txt)) {
          $it.addClass('ru-tor-cam-dim');
        }
        var torLongTimer = null;
        var torTouchX = 0;
        var torTouchY = 0;
        var torSuppressClickUntil = 0;
        var openTorItemDownloadMenu = function (ev) {
          if (ev) {
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
          }
          lastFocusedTorrentEl = el;
          var itemObj = el._ru_tor_item || findFocusedTorrentItem();
          if (!itemObj) return;
          torSuppressClickUntil = Date.now() + 750;
          openDownloadChoiceMenu(itemObj, movieForList, false);
        };
        $it.on('contextmenu', function (ev) {
          openTorItemDownloadMenu(ev);
        });
        $it.on('touchstart', function (ev) {
          try {
            lastFocusedTorrentEl = el;
            var orig = ev && ev.originalEvent;
            var pt = orig && orig.touches && orig.touches[0];
            if (!pt) return;
            torTouchX = pt.clientX || 0;
            torTouchY = pt.clientY || 0;
            if (torLongTimer) clearTimeout(torLongTimer);
            torLongTimer = setTimeout(function () {
              torLongTimer = null;
              if ($('.selectbox').length) return;
              openTorItemDownloadMenu(null);
            }, 520);
          } catch (eTs) {}
        });
        $it.on('touchmove', function (ev) {
          if (!torLongTimer) return;
          try {
            var orig = ev && ev.originalEvent;
            var pt = orig && orig.touches && orig.touches[0];
            if (pt && (Math.abs((pt.clientX || 0) - torTouchX) > 12 || Math.abs((pt.clientY || 0) - torTouchY) > 12)) {
              clearTimeout(torLongTimer);
              torLongTimer = null;
            }
          } catch (eTm) {}
        });
        $it.on('touchend touchcancel', function () {
          if (torLongTimer) { clearTimeout(torLongTimer); torLongTimer = null; }
        });
        $it.on('click', function (ev) {
          if (Date.now() < torSuppressClickUntil) {
            if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
            if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
            return false;
          }
        });
      });

      if (!getBool('torrents_quick_picks', true)) return;
      if (!lastParserTorrentResults || !lastParserTorrentResults.length) return;
      var movie = active.movie || lastOpenedCard || { id: 0, title: active.search || '' };
      var sig = String((movie && movie.id) || active.search || '') + '|' + lastParserTorrentResults.length + '|' + getTorrentIdentityKey(lastParserTorrentResults[0]);
      var $existing = $render.find('.ru-tor-quick-wrap');
      if ($existing.length && $existing.attr('data-ru-qsig') === sig) return;
      $existing.remove();

      var presets = buildQuickPickPresets(movie, lastParserTorrentResults, 0);
      if (!presets.length) return;

      var tSeason = presets[0].targetSeason || 0;
      var headSub = (isCardTv(movie) && tSeason > 0) ? ('Сезон ' + tSeason) : (lastParserTorrentResults.length + ' раздач');
      var $wrap = buildQuickPickRowElement(movie, presets, headSub);
      if (!$wrap) return;
      $wrap.attr('data-ru-qsig', sig);

      var $anchor = $render.find('.torrent-item').first();
      if ($anchor.length) {
        $wrap.insertBefore($anchor);
      } else {
        var $body = $render.find('.scroll__body').first();
        if ($body.length) $body.prepend($wrap);
      }

      // v0.99.129: Регистрируем коллекцию пульта строго на всём $render (а не только на .scroll),
      // чтобы верхняя панель .torrent-filter, ряд .ru-tor-quick-card и список .torrent-item
      // находились в одной коллекции и стрелки пульта свободно ходили вниз к торрентам.
      try {
        var $scrollHost = $wrap.closest('.scroll');
        var $ctrlTarget = $render;
        var $scrollBody = $wrap.closest('.scroll__body');
        var $firstQuickCard = $wrap.find('.ru-tor-quick-card').first();
        var curFocused = $render.find('.focus')[0] || null;
        var isOnFirstItem = !curFocused || ($anchor.length && curFocused === $anchor[0]);
        var ctrlNow = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function')
          ? Lampa.Controller.enabled()
          : null;
        if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.collectionSet === 'function') {
          if ((!ctrlNow || ctrlNow.name === 'content') && isElementInActiveActivity($wrap[0])) {
            Lampa.Controller.collectionSet($ctrlTarget);
            if ($firstQuickCard.length && isOnFirstItem && typeof Lampa.Controller.collectionFocus === 'function') {
              Lampa.Controller.collectionFocus($firstQuickCard[0], $ctrlTarget[0]);
              if ($scrollBody.length) $scrollBody.css('transform', 'translate3d(0, 0, 0)');
              if ($scrollHost.length && $scrollHost[0]) $scrollHost[0].scrollTop = 0;
            } else if (curFocused && $ctrlTarget[0] && $ctrlTarget[0].contains(curFocused) && typeof Lampa.Controller.collectionFocus === 'function') {
              Lampa.Controller.collectionFocus(curFocused, $ctrlTarget[0]);
            } else if ($firstQuickCard.length && typeof Lampa.Controller.collectionFocus === 'function') {
              Lampa.Controller.collectionFocus($firstQuickCard[0], $ctrlTarget[0]);
            }
          }
        }
      } catch (eNav) {}
    } catch (e) {
      logWarn('injectQuickPickRowIntoTorrentsScreen', e);
    }
  }

  function buildQuickPickRowElement(movie, presets, headSub) {
    if (!presets || !presets.length || typeof window.$ !== 'function') return null;
    var bgPosterUrl = (typeof resolveTmdbPosterUrl === 'function') ? resolveTmdbPosterUrl(movie) : '';
    var $wrap = $('<div class="ru-tor-quick-wrap"></div>');
    $wrap.append('<div class="ru-tor-quick-head"><span>⚡ Быстрый выбор Торшера</span><span class="ru-tor-quick-sub">· ' + escSvgText(headSub || '') + '</span></div>');
    var $row = $('<div class="ru-tor-quick-row"></div>');

    presets.forEach(function (pr) {
      var svgUri = buildTorrentPosterSvg(pr.item, pr, !!bgPosterUrl);
      var $card = $('<div class="ru-tor-quick-card selector"><img alt=""/></div>');
      $card.find('img').attr('src', svgUri);
      if (bgPosterUrl) {
        $card.css('background-image', 'url("' + bgPosterUrl + '")');
      }
      var launchBusy = false;
      var suppressQuickClickUntil = 0;
      var quickLongTimer = null;
      var quickTouchX = 0;
      var quickTouchY = 0;
      if ($card[0]) {
        $card[0]._ru_tor_item = pr.item;
        $card[0]._ru_tor_card = movie;
      }
      $card.on('hover:enter click', function (ev) {
        if (Date.now() < suppressQuickClickUntil) {
          if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
          if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
          return false;
        }
        if (ev && ev.stopPropagation) ev.stopPropagation();
        if (launchBusy) return;
        launchBusy = true;
        setTimeout(function () { launchBusy = false; }, 600);
        var rawT = pr.item;
        var cleanTitle = String(rawT.Title || rawT.title || 'Торрент');
        var resolved = resolveTorrentMagnetAndFile(rawT, movie);
        var normTor = Object.assign({}, rawT, {
          Title: cleanTitle,
          title: cleanTitle,
          MagnetUri: resolved.magnet || rawT.MagnetUri || rawT.magnet || '',
          Link: resolved.magnet || resolved.fileUrl || rawT.Link || rawT.link || '',
          Hash: resolved.hash || rawT.Hash || rawT.hash || ''
        });
        var launchNow = function (readyCard) {
          var tc = readyCard || movie;
          if (tc && tc.id && typeof addToWatching === 'function') addToWatching(tc, normTor);
          openSavedTorrent(normTor, tc);
        };
        if (typeof enrichTvCardBeforeTorrentStart === 'function' && isCardTv(movie) && movie.id) {
          enrichTvCardBeforeTorrentStart(movie, launchNow);
        } else {
          launchNow(movie);
        }
      });
      $card.on('hover:focus', function () {
        try {
          var cardEl = $card[0];
          var rowEl = $row[0];
          if (cardEl && rowEl && rowEl.scrollWidth > rowEl.clientWidth) {
            var targetLeft = cardEl.offsetLeft - Math.max(0, (rowEl.clientWidth - cardEl.offsetWidth) / 2);
            rowEl.scrollLeft = Math.max(0, targetLeft);
          }
          var $scrollBody = $card.closest('.scroll__body');
          var $scrollHost = $card.closest('.scroll');
          if ($scrollBody.length && !$card.closest('.ru-card-quick-torrents').length) {
            $scrollBody.css('transform', 'translate3d(0, 0, 0)');
            if ($scrollHost.length && $scrollHost[0]) $scrollHost[0].scrollTop = 0;
          }
        } catch (eFoc) {}
      });
      var openQuickDownloadMenu = function (ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        suppressQuickClickUntil = Date.now() + 750;
        openDownloadChoiceMenu(pr.item, movie, false);
      };
      $card.on('hover:long contextmenu', function (ev) {
        openQuickDownloadMenu(ev);
      });
      $card.on('touchstart', function (ev) {
        try {
          var orig = ev && ev.originalEvent;
          var pt = orig && orig.touches && orig.touches[0];
          if (!pt) return;
          quickTouchX = pt.clientX || 0;
          quickTouchY = pt.clientY || 0;
          if (quickLongTimer) clearTimeout(quickLongTimer);
          quickLongTimer = setTimeout(function () {
            quickLongTimer = null;
            openQuickDownloadMenu(null);
          }, 500);
        } catch (eQts) {}
      });
      $card.on('touchmove', function (ev) {
        if (!quickLongTimer) return;
        try {
          var orig = ev && ev.originalEvent;
          var pt = orig && orig.touches && orig.touches[0];
          if (pt && (Math.abs((pt.clientX || 0) - quickTouchX) > 12 || Math.abs((pt.clientY || 0) - quickTouchY) > 12)) {
            clearTimeout(quickLongTimer);
            quickLongTimer = null;
          }
        } catch (eQtm) {}
      });
      $card.on('touchend touchcancel', function () {
        if (quickLongTimer) { clearTimeout(quickLongTimer); quickLongTimer = null; }
      });
      $row.append($card);
    });
    $wrap.append($row);
    return $wrap;
  }

  var cardQuickTorrentsCache = {};
  var CARD_QUICK_CACHE_TTL_MS = 10 * 60 * 1000;

  function pruneCardQuickCache() {
    var keys = Object.keys(cardQuickTorrentsCache);
    if (keys.length <= 30) return;
    keys.sort(function (a, b) { return (cardQuickTorrentsCache[a].ts || 0) - (cardQuickTorrentsCache[b].ts || 0); });
    for (var i = 0; i < keys.length - 24; i++) delete cardQuickTorrentsCache[keys[i]];
  }

  function injectQuickPickRowIntoMovieCard($render, $buttons, card) {
    try {
      if (!getBool('torrents_quick_picks', true)) return;
      if (!$render || !$render.length || !$buttons || !$buttons.length || !card) return;
      if ($render.find('.ru-card-quick-torrents').length) return;
      if (!window.Lampa || !Lampa.Parser || typeof Lampa.Parser.get !== 'function') return;

      var cKey = getCardKey(card) || String(card.id || card.title || card.name || '');
      if (!cKey) return;

      var $host = $('<div class="ru-card-quick-torrents"></div>');
      var $cardBody = $render.find('.full-start-new__body, .full-start__body').first();
      var $cardLeft = $render.find('.full-start-new__left, .full-start__left').first();
      var isPosterShownNow = false;
      try {
        if ($cardLeft.length && $cardLeft[0]) {
          var csLeftNow = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function')
            ? window.getComputedStyle($cardLeft[0])
            : null;
          isPosterShownNow = (!csLeftNow || csLeftNow.display !== 'none') && (($cardLeft[0].offsetWidth || 0) > 20);
        }
      } catch (ePL) {}
      if (isPosterShownNow && $cardBody.length) {
        $host.addClass('ru-quick-fullwidth');
        try {
          var csBodyNow = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && $cardBody[0])
            ? window.getComputedStyle($cardBody[0])
            : null;
          if (csBodyNow && parseFloat(csBodyNow.paddingLeft) > 0) {
            $host.css({ paddingLeft: csBodyNow.paddingLeft, paddingRight: csBodyNow.paddingRight });
          }
        } catch (ePB) {}
        $cardBody.after($host);
      } else {
        $buttons.after($host);
      }

      function renderFromResults(results) {
        try {
          if (!$host[0] || (typeof document !== 'undefined' && document.body && !document.body.contains($host[0]))) return;
          var list = Array.isArray(results) ? results : [];
          if (!list.length) {
            $host.remove();
            return;
          }
          var presets = buildQuickPickPresets(card, list, 0);
          if (!presets.length) {
            $host.remove();
            return;
          }
          var tSeason = presets[0].targetSeason || 0;
          var headSub = (isCardTv(card) && tSeason > 0) ? ('Сезон ' + tSeason) : (list.length + ' раздач');
          var $wrap = buildQuickPickRowElement(card, presets, headSub);
          if (!$wrap) {
            $host.remove();
            return;
          }
          $host.empty().append($wrap);
          try {
            var ctrlM = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function')
              ? Lampa.Controller.enabled()
              : null;
            var $startBlock = $host.closest('.full-start-new, .full-start');
            // Перерегистрируем коллекцию пульта ТОЛЬКО если эта карточка фильма сейчас активна на экране (защита от зависания пульта при переходе в актёра / другой фильм)
            if ($startBlock.length && isElementInActiveActivity($host[0]) && window.Lampa && Lampa.Controller && typeof Lampa.Controller.collectionSet === 'function' && ctrlM && ctrlM.name === 'full_start') {
              var curF = $startBlock.find('.focus')[0] || null;
              Lampa.Controller.collectionSet($startBlock);
              if (curF && typeof Lampa.Controller.collectionFocus === 'function') {
                Lampa.Controller.collectionFocus(curF, $startBlock[0]);
              }
            }
          } catch (eNavM) {}
        } catch (eR) {
          $host.remove();
        }
      }

      var cached = cardQuickTorrentsCache[cKey];
      if (cached && (Date.now() - cached.ts) < CARD_QUICK_CACHE_TTL_MS) {
        renderFromResults(cached.results);
        return;
      }

      $host.html('<div class="ru-card-quick-loading">⚡ Торшер подбирает лучшие торренты…</div>');

      setTimeout(function () {
        try {
          if (!$host[0] || (typeof document !== 'undefined' && document.body && !document.body.contains($host[0]))) return;
          ensureParserConfigured();
          var safeCard = Object.assign({}, card);
          if (isCardTv(safeCard) && !safeCard.number_of_seasons) {
            safeCard.number_of_seasons = Number(safeCard.watched_seasons || 1) || 1;
          }
          var qTitle = safeCard.title || safeCard.name || safeCard.original_title || safeCard.original_name || '';
          if (!qTitle) {
            $host.remove();
            return;
          }
          Lampa.Parser.get(
            {
              search: qTitle,
              search_one: safeCard.title || safeCard.name || '',
              search_two: safeCard.original_title || safeCard.original_name || '',
              movie: safeCard,
              page: 1
            },
            function (data) {
              var res = data && Array.isArray(data.Results) ? data.Results : [];
              cardQuickTorrentsCache[cKey] = { ts: Date.now(), results: res };
              pruneCardQuickCache();
              renderFromResults(res);
            },
            function () {
              try { $host.remove(); } catch (eRm) {}
            }
          );
        } catch (eQ) {
          try { $host.remove(); } catch (eRm2) {}
        }
      }, 240);
    } catch (e) {
      logWarn('injectQuickPickRowIntoMovieCard', e);
    }
  }


  function pingUrlLatency(url, timeoutMs, cb) {
    if (!url) { cb({ ok: false, status: 0, ms: 0, data: null, reason: 'not_set' }); return; }
    var t0 = Date.now();
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.timeout = timeoutMs || 3500;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var ms = Math.max(1, Date.now() - t0);
        var parsed = null;
        try { if (xhr.responseText) parsed = JSON.parse(xhr.responseText); } catch (e) {}
        var ok = xhr.status >= 200 && xhr.status < 500;
        cb({ ok: ok, status: xhr.status, ms: ms, data: parsed, reason: ok ? 'ok' : ('http_' + xhr.status) });
      };
      xhr.onerror = function () { cb({ ok: false, status: 0, ms: Math.max(1, Date.now() - t0), data: null, reason: 'network' }); };
      xhr.ontimeout = function () { cb({ ok: false, status: 0, ms: Math.max(1, Date.now() - t0), data: null, reason: 'timeout' }); };
      xhr.send(null);
    } catch (e) {
      cb({ ok: false, status: 0, ms: 0, data: null, reason: 'error' });
    }
  }

  var headerTrafficLightState = {
    nodes: {
      sync: { status: 'unconfigured', ms: 0, shortLabel: 'NAS' },
      torr: { status: 'unconfigured', ms: 0, shortLabel: 'TorrServer' },
      parser: { status: 'unconfigured', ms: 0, shortLabel: 'Парсер' },
      tmdb: { status: 'unconfigured', ms: 0, shortLabel: 'TMDB' }
    },
    inFlight: false,
    lastCheckAt: 0
  };

  function buildTrafficLightChecks() {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    var syncUrl = acc && typeof getEffectiveServerUrl === 'function' ? getEffectiveServerUrl(acc) : '';
    var torrUseTwo = String((window.Lampa && Lampa.Storage) ? (Lampa.Storage.get('torrserver_use_link', 'one') || 'one') : 'one') === 'two';
    var torrUrlRaw = torrUseTwo
      ? String((window.Lampa && Lampa.Storage) ? (Lampa.Storage.get('torrserver_url_two', '') || '') : '').trim()
      : String((window.Lampa && Lampa.Storage) ? (Lampa.Storage.get('torrserver_url', '') || '') : '').trim();
    if (!torrUrlRaw && torrUseTwo && window.Lampa && Lampa.Storage) torrUrlRaw = String(Lampa.Storage.get('torrserver_url', '') || '').trim();
    var torrUrl = torrUrlRaw.replace(/\/+$/, '');
    if (torrUrl && !/^https?:\/\//i.test(torrUrl)) torrUrl = 'http://' + torrUrl;
    var torrLabel = torrUseTwo ? 'TorrServer (доп. ссылка)' : 'TorrServer (осн. ссылка)';
    var jackUrl = String((window.Lampa && Lampa.Storage) ? (Lampa.Storage.get('jackett_url', '') || '') : '').replace(/\/+$/, '');
    if (jackUrl && !/^https?:\/\//i.test(jackUrl)) jackUrl = 'http://' + jackUrl;
    var hasLampaTmdbSource = !!(window.Lampa && Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb && typeof Lampa.Api.sources.tmdb.get === 'function');
    var tmdbCheckLabel = hasLampaTmdbSource ? 'Lampa.Api.sources.tmdb (movie/550)' : 'https://api.themoviedb.org/3/configuration';

    return {
      acc: acc,
      syncUrl: syncUrl,
      checks: [
        { id: 'sync', shortLabel: 'NAS', label: 'Сервер синхронизации (NAS)', url: syncUrl ? (syncUrl + '/api/health') : '' },
        { id: 'torr', shortLabel: 'TorrServer', label: torrLabel, url: torrUrl ? (torrUrl + '/echo') : '' },
        { id: 'parser', shortLabel: 'Парсер', label: 'Парсер торрентов (Jackett / Torznab)', url: jackUrl ? (jackUrl + '/api/v2.0/indexers/all/results/torznab?t=caps') : '' },
        { id: 'tmdb', shortLabel: 'TMDB', label: 'TMDB API (источник Lampa)', url: tmdbCheckLabel, viaTmdbApi: hasLampaTmdbSource }
      ]
    };
  }

  function pingTmdbViaLampaApi(timeoutMs, cb) {
    if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb || typeof Lampa.Api.sources.tmdb.get !== 'function') {
      pingUrlLatency('https://api.themoviedb.org/3/configuration', timeoutMs, cb);
      return;
    }
    var t0 = Date.now();
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      cb({ ok: false, status: 0, ms: Date.now() - t0, data: null, reason: 'timeout' });
    }, timeoutMs || 5000);
    var finish = function (res) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cb(res);
    };
    try {
      // Используем тот же живой TMDB-источник, что и карточки/подборки Lampa (без Cube-прокси с пустым email)
      Lampa.Api.sources.tmdb.get('movie/550', {}, function (data) {
        var ok = !!(data && (data.id || data.title || data.original_title));
        finish({ ok: ok, status: ok ? 200 : 0, ms: Math.max(1, Date.now() - t0), data: data || null, reason: ok ? 'ok' : 'empty' });
      }, function (a, b) {
        var st = (a && a.status) || (b && b.status) || 0;
        finish({ ok: false, status: st, ms: Math.max(1, Date.now() - t0), data: null, reason: st ? ('http_' + st) : 'network' });
      });
    } catch (eApi) {
      finish({ ok: false, status: 0, ms: Math.max(1, Date.now() - t0), data: null, reason: 'error' });
    }
  }

  function trafficLightStatusFromResult(chk, res) {
    if (!chk || !chk.url) return 'unconfigured';
    if (!res) return 'checking';
    if (!res.ok) return 'err';
    return res.ms <= 800 ? 'ok' : 'slow';
  }

  function updateHeaderTrafficLightUI() {
    try {
      if (typeof window.$ !== 'function') return;
      var $acc = $('.head__actions .ru-head-account');
      var $tl = $acc.find('.ru-head-traffic');
      if (!$tl.length) $tl = $('.head__actions .ru-head-traffic');
      if (!$tl.length) return;
      var kidsMode = typeof isActiveProfileKids === 'function' && isActiveProfileKids();
      if ($acc.length) $acc.toggleClass('ru-head-account--kids', !!kidsMode);
      if (kidsMode) {
        $tl.css('display', 'none');
        return;
      }
      $tl.css('display', '');
      var order = ['sync', 'torr', 'parser', 'tmdb'];
      var statusTextMap = {
        ok: 'OK',
        slow: 'медленно',
        err: 'ошибка',
        checking: 'проверка...',
        unconfigured: 'не настроен'
      };
      var parts = [];
      for (var i = 0; i < order.length; i++) {
        var id = order[i];
        var node = headerTrafficLightState.nodes[id] || { status: 'unconfigured', ms: 0, shortLabel: id };
        var st = node.status || 'unconfigured';
        var $led = $tl.find('.ru-tl-led[data-node="' + id + '"]');
        if ($led.length) {
          $led.removeClass('ru-tl-led--ok ru-tl-led--slow ru-tl-led--err ru-tl-led--checking ru-tl-led--unconfigured');
          $led.addClass('ru-tl-led--' + st);
        }
        var labelTxt = node.shortLabel || id;
        var stTxt = statusTextMap[st] || st;
        if ((st === 'ok' || st === 'slow') && node.ms > 0) stTxt += ' ' + node.ms + ' мс';
        parts.push(labelTxt + ': ' + stTxt);
      }
      $tl.attr('title', 'Светофор системы — ' + parts.join(' · ') + ' (нажмите для диагностики)');
    } catch (e) {}
  }

  function syncHeaderTrafficLightFromSyncStatus(syncStatus) {
    try {
      var node = headerTrafficLightState.nodes.sync;
      if (!node) return;
      if (syncStatus === 'syncing') {
        node.status = 'checking';
      } else if (syncStatus === 'local') {
        node.status = 'unconfigured';
        node.ms = 0;
      } else if (syncStatus === 'offline' || syncStatus === 'auth_error') {
        node.status = 'err';
      } else if (syncStatus === 'ok') {
        if (node.status !== 'slow') node.status = 'ok';
      }
      updateHeaderTrafficLightUI();
    } catch (e) {}
  }

  function refreshHeaderTrafficLight(force) {
    try {
      if (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) {
        updateHeaderTrafficLightUI();
        return;
      }
      var now = Date.now();
      if (!force) {
        if (headerTrafficLightState.inFlight) return;
        if (headerTrafficLightState.lastCheckAt && (now - headerTrafficLightState.lastCheckAt) < 180000) {
          updateHeaderTrafficLightUI();
          return;
        }
        if (typeof getBool === 'function' && getBool('lite_mode', false)) {
          updateHeaderTrafficLightUI();
          return;
        }
      }
      var ctx = buildTrafficLightChecks();
      var checks = ctx.checks;
      headerTrafficLightState.inFlight = true;
      headerTrafficLightState.lastCheckAt = now;

      var remaining = 0;
      for (var i = 0; i < checks.length; i++) {
        var c = checks[i];
        if (!c.url) {
          headerTrafficLightState.nodes[c.id] = { status: 'unconfigured', ms: 0, shortLabel: c.shortLabel };
        } else {
          headerTrafficLightState.nodes[c.id] = { status: 'checking', ms: 0, shortLabel: c.shortLabel };
          remaining++;
        }
      }
      updateHeaderTrafficLightUI();
      if (remaining === 0) {
        headerTrafficLightState.inFlight = false;
        return;
      }

      var onOneDone = function (chk, res) {
        headerTrafficLightState.nodes[chk.id] = {
          status: trafficLightStatusFromResult(chk, res),
          ms: (res && res.ms) ? res.ms : 0,
          shortLabel: chk.shortLabel
        };
        remaining--;
        if (remaining <= 0) headerTrafficLightState.inFlight = false;
        updateHeaderTrafficLightUI();
      };

      for (var j = 0; j < checks.length; j++) {
        (function (chk) {
          if (!chk.url) return;
          if (chk.viaTmdbApi) {
            pingTmdbViaLampaApi(5000, function (res) { onOneDone(chk, res); });
          } else {
            pingUrlLatency(chk.url, 3500, function (res) { onOneDone(chk, res); });
          }
        })(checks[j]);
      }
    } catch (e) {
      headerTrafficLightState.inFlight = false;
    }
  }

  function openSystemTrafficLightModal(onBack) {
    if (!window.Lampa || !Lampa.Select) return;
    var ctx = buildTrafficLightChecks();
    var acc = ctx.acc;
    var syncUrl = ctx.syncUrl;
    var checks = ctx.checks;

    var results = {};
    var doneCount = 0;
    headerTrafficLightState.lastCheckAt = Date.now();

    function formatRow(c, r) {
      var maskSyncUrl = c.id === 'sync' && typeof isSyncServerViaCode === 'function' && isSyncServerViaCode();
      var displayUrl = maskSyncUrl ? 'Торшер Sync' : c.url;
      if (!c.url) return { title: '⚪ ' + c.label + ': не настроен', subtitle: 'Адрес не указан в настройках', action: 'noop' };
      if (!r) return { title: '⏳ ' + c.label + ': проверка...', subtitle: displayUrl, action: 'noop' };
      var icon = !r.ok ? '🔴' : (r.ms <= 800 ? '🟢' : '🟡');
      var stateTxt = !r.ok
        ? (r.reason === 'timeout' ? 'Таймаут' : ('Нет ответа (' + (r.status || r.reason) + ')'))
        : ('OK · ' + r.ms + ' мс');
      var sub = displayUrl;
      if (c.id === 'sync' && r.ok && r.data && r.data.ramCache) {
        var rc = r.data.ramCache;
        sub = 'v' + (r.data.version || '?') + ' · RAM-кеш: сброс каждые ' + (rc.flushIntervalHours || 0) + ' ч · ожидают записи: ' + (rc.dirtyUsers || 0);
      }
      return { title: icon + ' ' + c.label + ': ' + stateTxt, subtitle: sub, action: 'noop' };
    }

    function formatLastSyncRow() {
      var ts = Math.max(Number(acc && acc.lastSyncAt) || 0, typeof lastSyncPullAt === 'number' ? lastSyncPullAt : 0);
      var whenTxt = 'ещё не выполнялась';
      if (ts > 0) {
        var diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diffSec < 60) whenTxt = 'только что';
        else if (diffSec < 3600) whenTxt = Math.floor(diffSec / 60) + ' мин назад';
        else if (diffSec < 86400) whenTxt = Math.floor(diffSec / 3600) + ' ч назад';
        else whenTxt = Math.floor(diffSec / 86400) + ' дн назад';
      }
      var accName = (acc && (acc.name || acc.login)) ? String(acc.name || acc.login) : 'Локальный профиль';
      var syncState = !syncUrl ? 'локальный режим' : (acc && acc.dirty ? 'есть несинхр. изменения' : 'данные актуальны');
      return {
        title: '🕒 Последняя синхронизация: ' + whenTxt,
        subtitle: 'Профиль: ' + accName + ' · ' + syncState,
        action: 'noop'
      };
    }

    function renderModal() {
      var items = checks.map(function (c) { return formatRow(c, results[c.id]); });
      items.push(formatLastSyncRow());
      items.push({ title: '🔄 Проверить заново', subtitle: 'Повторить замер задержки всех узлов', action: 'retry' });
      Lampa.Select.show({
        title: '🚦 Статус системы (светофор)',
        _ru_custom_select: true,
        items: items,
        onSelect: function (a) {
          if (a && a.action === 'retry') {
            openSystemTrafficLightModal(onBack);
          } else {
            renderModal();
          }
        },
        onBack: function () {
          if (typeof onBack === 'function') onBack();
          else if (typeof openDiagnosticsMenu === 'function') openDiagnosticsMenu();
        }
      });
    }

    noty('Торшер: проверяем связь со всеми узлами...');
    for (var k = 0; k < checks.length; k++) {
      headerTrafficLightState.nodes[checks[k].id] = {
        status: checks[k].url ? 'checking' : 'unconfigured',
        ms: 0,
        shortLabel: checks[k].shortLabel
      };
    }
    updateHeaderTrafficLightUI();

    for (var i = 0; i < checks.length; i++) {
      (function (chk) {
        if (!chk.url) {
          results[chk.id] = { ok: false, status: 0, ms: 0, data: null, reason: 'unconfigured' };
          doneCount++;
          if (doneCount === checks.length) renderModal();
          return;
        }
        var onRes = function (res) {
          results[chk.id] = res;
          headerTrafficLightState.nodes[chk.id] = {
            status: trafficLightStatusFromResult(chk, res),
            ms: (res && res.ms) ? res.ms : 0,
            shortLabel: chk.shortLabel
          };
          updateHeaderTrafficLightUI();
          doneCount++;
          if (doneCount === checks.length) renderModal();
        };
        if (chk.viaTmdbApi) {
          pingTmdbViaLampaApi(5000, onRes);
        } else {
          pingUrlLatency(chk.url, 3500, onRes);
        }
      })(checks[i]);
    }
  }

  function offerDeadTorrentReplacement(card, epTarget) {
    try {
      if (!card || !window.Lampa || !Lampa.Select) return false;
      var isTv = isCardTv(card);
      var seasonNum = isTv ? (Number(epTarget && epTarget.season) || 1) : 0;
      var epNum = isTv ? (Number(epTarget && epTarget.episode) || 0) : 0;
      var prefVoice = typeof getPreferredVoiceForCard === 'function' ? getPreferredVoiceForCard(card) : '';
      var subHint = prefVoice
        ? ('Поиск самой сидовой живой раздачи (озвучка: ' + prefVoice + ')')
        : 'Автоподбор рабочей раздачи с максимумом раздающих';

      Lampa.Select.show({
        title: '⚠ Торрент не отвечает (0 пиров / ошибка)',
        _ru_custom_select: true,
        items: [
          { title: '🔄 Найти живую замену (макс. сидов)', subtitle: subHint, action: 'replace' },
          { title: '📋 Открыть все торренты', subtitle: 'Выбрать другую раздачу вручную', action: 'list' },
          { title: '⏳ Подождать ещё', subtitle: 'Оставить текущее окно открытым', action: 'wait' }
        ],
        onSelect: function (a) {
          if (!a || a.action === 'wait') return;
          if (a.action === 'replace') {
            runBestTorrentSearch(card, seasonNum, 'watch', {
              minEpisode: epNum,
              autoPlayEpisodeNum: epNum,
              autoPlaySeason: seasonNum,
              forceMaxSeeders: true
            });
          } else if (a.action === 'list') {
            openDirectTorrentSearch(card);
          }
        },
        onBack: function () {}
      });
      return true;
    } catch (e) {
      logWarn('offerDeadTorrentReplacement', e);
      return false;
    }
  }

  function offerOngoingUpdatedPackModal(card, epTarget) {
    try {
      if (!card || !epTarget || !epTarget.episode || !window.Lampa || !Lampa.Select) return false;
      var targetSeason = Number(epTarget.season) || 1;
      var targetEp = Number(epTarget.episode) || 0;
      var safeCard = normalizeCardForParser(card, targetSeason);
      var cfg = getBestTorrentConfig();

      function handleFreshResults(results) {
        var fresh = pickBestTorrentFromResults(safeCard, results || [], targetSeason, cfg, { minEpisode: targetEp });
        if (!fresh || !fresh.item) {
          noty('Торшер: ' + targetEp + '-я серия пока не появилась на трекерах');
          return;
        }
        var summary = buildBestTorrentSummaryLine(fresh);
        Lampa.Select.show({
          title: '🆕 Найден обновлённый пак (' + (epTarget.label || ('S' + targetSeason + 'E' + targetEp)) + ')',
          _ru_custom_select: true,
          items: [
            { title: '🚀 Переключиться на обновлённый торрент', subtitle: summary, action: 'switch' },
            { title: '🔍 Открыть все торренты', subtitle: 'Выбрать другую раздачу вручную', action: 'list' },
            { title: 'Остаться в текущем списке', subtitle: 'Не менять привязанный торрент', action: 'stay' }
          ],
          onSelect: function (a) {
            if (!a || a.action === 'stay') return;
            if (a.action === 'switch') {
              if (typeof addToWatching === 'function') addToWatching(safeCard, fresh.item);
              if (typeof saveDeviceTorrentForCard === 'function') saveDeviceTorrentForCard(safeCard, fresh.item, { userApproved: true });
              openSavedTorrent(fresh.item, safeCard, {
                autoPlayEpisode: true,
                autoPlaySeason: targetSeason,
                autoPlayEpisodeNum: targetEp,
                autoMatched: true
              });
            } else if (a.action === 'list') {
              openDirectTorrentSearch(safeCard);
            }
          },
          onBack: function () {}
        });
      }

      function fallbackParserQuery() {
        if (Lampa.Parser && typeof Lampa.Parser.get === 'function') {
          ensureParserConfigured();
          var qTitle = safeCard.title || safeCard.name || safeCard.original_title || safeCard.original_name || '';
          Lampa.Parser.get(
            { search: qTitle + ' сезон ' + targetSeason, movie: safeCard, page: 1 },
            function (d) { handleFreshResults(d && Array.isArray(d.Results) ? d.Results : []); },
            function () { handleFreshResults([]); }
          );
        } else {
          handleFreshResults([]);
        }
      }

      if (typeof queryCardTorrentsDirect === 'function') {
        queryCardTorrentsDirect(
          safeCard,
          targetSeason,
          function (d) {
            var arr = Array.isArray(d) ? d : (d && Array.isArray(d.Results) ? d.Results : []);
            if (arr.length) handleFreshResults(arr);
            else fallbackParserQuery();
          },
          fallbackParserQuery
        );
      } else {
        fallbackParserQuery();
      }
      return true;
    } catch (e) {
      logWarn('offerOngoingUpdatedPackModal', e);
      return false;
    }
  }
