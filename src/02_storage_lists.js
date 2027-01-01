// === MODULE: 02_storage_lists.js — Хранилище, кэши списков, «Смотрю сейчас», запуск сохранённых торрентов ===
  function getBool(key, defaultVal) {
    if (Object.prototype.hasOwnProperty.call(boolCache, key)) {
      return boolCache[key];
    }
    var res = defaultVal;
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_' + key, defaultVal);
      if (val === false || val === 'false') res = false;
      else if (val === true || val === 'true') res = true;
    } catch (e) {
      logWarn('getBool', e);
    }
    boolCache[key] = res;
    return res;
  }

  function getStr(key, defaultVal) {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_' + key, defaultVal);
      if (val === undefined || val === null || val === '') return defaultVal !== undefined ? String(defaultVal) : '';
      return String(val);
    } catch (e) {
      return defaultVal !== undefined ? String(defaultVal) : '';
    }
  }

  function isLiteMode() {
    return getBool('lite_mode', false);
  }

  function applyLiteModeClass() {
    try {
      if (document && document.body && document.body.classList) {
        if (isLiteMode()) document.body.classList.add('torsher-lite-mode');
        else document.body.classList.remove('torsher-lite-mode');
      }
    } catch (e) {}
  }

  function applyCinemaCardClass() {
    try {
      if (document && document.body && document.body.classList) {
        if (getBool('cinema_movie_card', true)) document.body.classList.add('ru-cinema-card');
        else document.body.classList.remove('ru-cinema-card');
      }
    } catch (e) {}
  }

  function notifySettingChanged(reason) {
    if (typeof suppressSyncHooks !== 'undefined' && suppressSyncHooks) return;
    try {
      if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
      if (typeof scheduleSyncPush === 'function') scheduleSyncPush(reason || 'settings');
    } catch (e) {}
  }

  function setBool(key, val) {
    var b = !!val;
    boolCache[key] = b;
    safeStorageSet(PLUGIN_ID + '_' + key, b);
    if (key !== 'lite_mode' && key !== 'sync_ask_account') {
      notifySettingChanged('settings');
    }
  }

  function clearBoolCache() {
    boolCache = {};
  }

  // --- Локальные списки с кэшем в памяти ---

  function isCardTv(card) {
    if (!card) return false;
    if (card.media_type === 'tv') return true;
    if (card.media_type === 'movie') return false;
    if (card.first_air_date || card.number_of_seasons) return true;
    if (card.release_date || card.title || card.original_title) return false;
    return !!(card.name || card.original_name);
  }

  function getCardKey(card) {
    if (!card || !card.id) return '';
    return (isCardTv(card) ? 'tv' : 'movie') + '_' + card.id;
  }

  function getCardTitle(card) {
    if (!card) return 'Без названия';
    return card.title || card.name || card.original_title || card.original_name || ('ID ' + card.id);
  }

  function normalizeTitle(str) {
    return String(str || '').trim().toLowerCase();
  }

  var extractTorrentInfoHash = _TCI.extractTorrentInfoHash;
  function isLocalNetworkUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i.test(url);
  }

  function buildPortableMagnet(hash, title) {
    if (!hash) return '';
    var m = 'magnet:?xt=urn:btih:' + hash;
    if (title) {
      try { m += '&dn=' + encodeURIComponent(String(title).slice(0, 120)); } catch (e) {}
    }
    return m;
  }

  function compactTorrent(el) {
    if (!el) return null;
    if (typeof el === 'string') {
      var strHash = extractTorrentInfoHash(el);
      var strMag = el.indexOf('magnet:') === 0 ? el : buildPortableMagnet(strHash, '');
      var strLink = (isLocalNetworkUrl(el) && strMag) ? '' : el;
      if (!strLink && !strMag && !strHash) return null;
      return { Link: strLink, MagnetUri: strMag, Hash: strHash };
    }
    if (typeof el !== 'object') return null;

    var title = el.Title || el.title || el.Name || el.name || '';
    var link = el.Link || el.link || el.url || '';
    var magnet = el.MagnetUri || el.magnet || '';
    var hash = extractTorrentInfoHash(el.Hash || el.hash || '') || extractTorrentInfoHash(magnet) || extractTorrentInfoHash(link);
    if (!magnet && hash) magnet = buildPortableMagnet(hash, title);
    if (isLocalNetworkUrl(link) && magnet) link = '';
    if (!link && !magnet && !hash) return null;

    return {
      Title: title,
      MagnetUri: magnet,
      Link: link,
      Hash: hash,
      Size: el.Size || el.size || '',
      Tracker: el.Tracker || el.tracker || '',
      PublishDate: el.PublishDate || '',
      _android: !!el._android,
      _season: Number(el._season || 0) || 0,
      _maxEp: Number(el._maxEp || 0) || 0
    };
  }

  function compactCard(card, torrent, slim) {
    if (!card || !card.id) return null;
    var isTv = isCardTv(card);
    var res = {
      id: card.id,
      media_type: isTv ? 'tv' : 'movie',
      source: 'tmdb',
      original_language: card.original_language || '',
      genre_ids: Array.isArray(card.genre_ids) ? card.genre_ids.slice(0, 8) : [],
      poster_path: card.poster_path || '',
      backdrop_path: card.backdrop_path || '',
      overview: slim ? '' : (card.overview || ''),
      vote_average: card.vote_average || 0
    };
    if (isTv) {
      res.name = card.name || card.title || '';
      res.original_name = card.original_name || card.original_title || res.name || ('tv_' + card.id);
      res.original_title = res.original_name;
      res.first_air_date = card.first_air_date || card.release_date || '';
      var wSeas = Number(card.watched_seasons || (card.last_episode_to_air && card.last_episode_to_air.season_number) || card.number_of_seasons || 0) || 0;
      var wEps = Number(card.watched_episodes || card.number_of_episodes || 0) || 0;
      var wAir = String(card.watched_last_air || (card.last_episode_to_air && card.last_episode_to_air.air_date) || card.last_air_date || '');
      var tvSt = String(card.tv_status || card.status || '');
      // Обязательно сохраняем number_of_seasons для сериалов, иначе Lampa считает торрент фильмом и ставит один хэш таймлайна на все серии
      res.number_of_seasons = wSeas > 0 ? wSeas : 1;
      if (Array.isArray(card.seasons) && card.seasons.length) {
        res.seasons = card.seasons.slice(0, 30).map(function (s) {
          return {
            season_number: Number(s && s.season_number) || 0,
            episode_count: Number(s && s.episode_count) || 0
          };
        });
      }
      if (wEps > 0) res.number_of_episodes = wEps;
      if (wSeas > 0) res.watched_seasons = wSeas;
      if (wEps > 0) res.watched_episodes = wEps;
      if (wAir) res.watched_last_air = wAir;
      if (tvSt) res.tv_status = tvSt;
      if (card._tvCheckedAt) res._tvCheckedAt = Number(card._tvCheckedAt) || 0;
      if (card._season_ep_count) res._season_ep_count = Number(card._season_ep_count) || 0;
      if (typeof card._is_ongoing === 'boolean') res._is_ongoing = card._is_ongoing;
    } else {
      res.title = card.title || card.name || '';
      res.original_title = card.original_title || card.original_name || '';
      res.release_date = card.release_date || card.first_air_date || '';
      if (card._collectionId !== undefined && card._collectionId !== null) res._collectionId = Number(card._collectionId) || 0;
      else if (card.belongs_to_collection && Number(card.belongs_to_collection.id) > 0) res._collectionId = Number(card.belongs_to_collection.id);
      if (card._collectionName) res._collectionName = String(card._collectionName);
      else if (card.belongs_to_collection && card.belongs_to_collection.name) res._collectionName = String(card.belongs_to_collection.name);
      if (card._colCheckedAt) res._colCheckedAt = Number(card._colCheckedAt) || 0;
    }
    if (card._addedAt) res._addedAt = Number(card._addedAt) || 0;
    if (card._updatedAt) res._updatedAt = Number(card._updatedAt) || 0;
    if (card._watchedAt) res._watchedAt = Number(card._watchedAt) || 0;
    if (card._wasWatching === true) res._wasWatching = true;
    var prevTor = compactTorrent(card._prevTorrent);
    if (prevTor) res._prevTorrent = prevTor;
    var cleanTorrent = compactTorrent(torrent || card._ru_torrent);
    if (cleanTorrent) res._ru_torrent = cleanTorrent;
    if (card._ru_torrents_by_tier && typeof card._ru_torrents_by_tier === 'object') {
      var tiersOut = {};
      for (var tk in card._ru_torrents_by_tier) {
        if (Object.prototype.hasOwnProperty.call(card._ru_torrents_by_tier, tk)) {
          var ct = compactTorrent(card._ru_torrents_by_tier[tk]);
          if (ct) tiersOut[tk] = ct;
        }
      }
      if (Object.keys(tiersOut).length) res._ru_torrents_by_tier = tiersOut;
    }
    return res;
  }

  function readStorageArray(key) {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_' + key, []);
      if (typeof val === 'string') val = JSON.parse(val);
      return Array.isArray(val) ? val : [];
    } catch (e) {
      logWarn('readStorageArray:' + key, e);
      return [];
    }
  }

  function writeStorageArray(key, arr) {
    safeStorageSet(PLUGIN_ID + '_' + key, Array.isArray(arr) ? arr.slice() : []);
  }

  function createCardListStore(storageKey) {
    var listMem = null;
    var mapMem = null;

    function rebuildMap() {
      var map = {};
      var arr = getList();
      for (var i = 0; i < arr.length; i++) {
        var k = getCardKey(arr[i]);
        if (k) map[k] = true;
      }
      mapMem = map;
      return map;
    }

    function getList() {
      if (!listMem) listMem = readStorageArray(storageKey);
      return listMem;
    }

    function invalidate() {
      listMem = null;
      mapMem = null;
    }

    function buildOrderSig(arr) {
      if (!Array.isArray(arr) || !arr.length) return '';
      var out = [];
      for (var i = 0; i < arr.length; i++) {
        var k = getCardKey(arr[i]);
        if (k) out.push(k);
      }
      return out.join(',');
    }

    function setList(arr) {
      var prevArr = listMem || readStorageArray(storageKey);
      var prevSig = buildOrderSig(prevArr);
      var copy = Array.isArray(arr) ? arr.slice() : [];
      var nextSig = buildOrderSig(copy);
      listMem = copy;
      rebuildMap();
      writeStorageArray(storageKey, copy);
      if (prevSig !== nextSig) listDataRev += 1;
      if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
      if (!suppressSyncHooks && typeof scheduleSyncPush === 'function') scheduleSyncPush('list');
    }

    function getMap() {
      if (!mapMem) return rebuildMap();
      return mapMem;
    }

    function hasCard(card) {
      var key = getCardKey(card);
      return !!(key && getMap()[key]);
    }

    function removeCard(card) {
      if (!card || !card.id) return false;
      var key = getCardKey(card);
      var arr = getList();
      var filtered = filterOutCard(arr, card);
      if (filtered.length !== arr.length) {
        if (!suppressSyncHooks && key && typeof recordCardTombstone === 'function') {
          recordCardTombstone(storageKey, key);
        }
        setList(filtered);
        return true;
      }
      return false;
    }

    return {
      getList: getList,
      setList: setList,
      getMap: getMap,
      hasCard: hasCard,
      removeCard: removeCard,
      invalidate: invalidate
    };
  }

  var suppressSyncHooks = false;
  var watchedStore = createCardListStore('watched_list');
  var watchingStore = createCardListStore('watching_list');
  var favoritesStore = createCardListStore('favorites_list');
  var hiddenStore = createCardListStore('hidden_list');

  function isBest12mEnabled() {
    return getBool('best_12m_mode', false);
  }

  function setBest12mEnabled(val) {
    setBool('best_12m_mode', !!val);
    updateHeaderBest12mIcon();
  }

  function getWatchedList() { return watchedStore.getList(); }
  function setWatchedList(arr) { watchedStore.setList(arr); }
  function getWatchedMap() { return watchedStore.getMap(); }
  function isCardWatched(card) { return watchedStore.hasCard(card); }

  function getHiddenList() { return hiddenStore.getList(); }
  function setHiddenList(arr) { hiddenStore.setList(arr); }
  function getHiddenMap() { return hiddenStore.getMap(); }
  function isCardHidden(card) { return hiddenStore.hasCard(card); }

  function getWatchingList() { return watchingStore.getList(); }
  function setWatchingList(arr) { watchingStore.setList(arr); }
  function getWatchingMap() { return watchingStore.getMap(); }
  function isCardWatching(card) { return watchingStore.hasCard(card); }

  function getFavoritesList() {
    var list = favoritesStore.getList();
    if (!Array.isArray(list) || !list.length) return [];
    return list.filter(function (c) { return !isCardWatching(c); });
  }
  function setFavoritesList(arr) { favoritesStore.setList(arr); }
  function getFavoritesMap() { return favoritesStore.getMap(); }
  function isCardFavorite(card) { return favoritesStore.hasCard(card); }

  function repairCardList(list, slim) {
    var dirty = false;
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || !it.id) {
        dirty = true;
        continue;
      }
      var hasRelease = !!(it.release_date && String(it.release_date).trim());
      var hasFirstAir = !!(it.first_air_date && String(it.first_air_date).trim());
      var wasCorruptedMovie = (it.media_type === 'tv' && hasRelease && !hasFirstAir && !it.number_of_seasons);
      var hasMixedFields = (it.media_type === 'movie' && (it.name !== undefined || it.original_name !== undefined)) ||
        (it.media_type === 'tv' && (it.title !== undefined || it.original_title !== undefined));
      var needsSlim = slim && typeof it.overview === 'string' && it.overview.length > 0;

      var normalized = it;
      if (wasCorruptedMovie) {
        var fixed = Object.assign({}, it, { media_type: 'movie' });
        delete fixed.name;
        delete fixed.original_name;
        delete fixed.first_air_date;
        normalized = compactCard(fixed, it._ru_torrent, slim);
        dirty = true;
      } else if (hasMixedFields || needsSlim || !it.media_type || (it.media_type === 'tv' && !it.number_of_seasons)) {
        normalized = compactCard(it, it._ru_torrent, slim);
        dirty = true;
      }

      if (!normalized) {
        dirty = true;
        continue;
      }
      var k = getCardKey(normalized);
      if (k && !seen[k]) {
        seen[k] = true;
        out.push(normalized);
      } else {
        dirty = true;
      }
    }
    return { list: out, dirty: dirty };
  }

  function dedupeCollidingWatchingTorrents(list) {
    if (!Array.isArray(list) || list.length < 2) return { list: list, dirty: false };
    var seenHash = {};
    var dirty = false;
    var out = list.map(function (c) {
      if (!c || !c._ru_torrent) return c;
      var h = extractTorrentInfoHash(c._ru_torrent.Hash || '') ||
              extractTorrentInfoHash(c._ru_torrent.MagnetUri || '') ||
              extractTorrentInfoHash(c._ru_torrent.Link || '');
      if (!h) return c;
      var key = getCardKey(c);
      if (seenHash[h] && seenHash[h] !== key) {
        var copy = Object.assign({}, c);
        delete copy._ru_torrent;
        dirty = true;
        return copy;
      }
      seenHash[h] = key;
      return c;
    });
    return { list: out, dirty: dirty };
  }

  function repairStoredCardLists() {
    if (listsRepaired) return;
    listsRepaired = true;
    try {
      var wRes = repairCardList(getWatchingList(), false);
      var dDup = dedupeCollidingWatchingTorrents(wRes.list);
      if (wRes.dirty || dDup.dirty) setWatchingList(dDup.list);

      var dRes = repairCardList(getWatchedList(), true);
      if (dRes.dirty) setWatchedList(dRes.list);

      var fRes = repairCardList(getFavoritesList(), false);
      if (fRes.dirty) setFavoritesList(fRes.list);

      var hRes = repairCardList(getHiddenList(), true);
      if (hRes.dirty) setHiddenList(hRes.list);
    } catch (e) {
      logWarn('repairStoredCardLists', e);
    }
  }

  function filterOutCard(list, card) {
    var key = getCardKey(card);
    if (!key) return list;
    var filtered = list.filter(function (item) { return getCardKey(item) !== key; });
    if (filtered.length !== list.length) return filtered;

    // Страховка на случай повреждённого media_type из старых версий
    var targetId = String(card.id);
    var targetTitle = normalizeTitle(getCardTitle(card));
    return list.filter(function (item) {
      if (!item || String(item.id) !== targetId) return true;
      if (!targetTitle) return false;
      var itemTitle = normalizeTitle(getCardTitle(item));
      return itemTitle && itemTitle !== targetTitle;
    });
  }

  function removeFromWatching(card) {
    var r = watchingStore.removeCard(card);
    watchingRowDirty = true;
    if (r && typeof syncRecStatusFromLists === 'function') syncRecStatusFromLists(card);
    return r;
  }
  function removeFromWatched(card) { var r = watchedStore.removeCard(card); if (r && typeof syncRecStatusFromLists === 'function') syncRecStatusFromLists(card); return r; }
  function removeFromFavorites(card) { var r = favoritesStore.removeCard(card); if (r && typeof syncRecStatusFromLists === 'function') syncRecStatusFromLists(card); return r; }
  function removeFromHidden(card) { return hiddenStore.removeCard(card); }

  var sideToastTimer = null;
  var sideToastInterval = null;
  var sideToastEl = null;

  function dismissSideCountdownToast() {
    if (sideToastTimer) { clearTimeout(sideToastTimer); sideToastTimer = null; }
    if (sideToastInterval) { clearInterval(sideToastInterval); sideToastInterval = null; }
    if (sideToastEl) {
      var el = sideToastEl;
      sideToastEl = null;
      try {
        el.removeClass('is-open');
        setTimeout(function () { try { el.remove(); } catch (e) {} }, 280);
      } catch (e) {}
    }
  }

  function showSideCountdownToast(opts) {
    try {
      dismissSideCountdownToast();
      if (!opts) return;
      var sec = Math.max(1, Number(opts.seconds) || 4);
      var title = String(opts.title || '');
      var sub = String(opts.subtitle || '');
      var actLabel = String(opts.actionLabel || 'Отменить');
      var hasTimeoutAction = typeof opts.onTimeout === 'function';
      var done = false;
      var leftSec = sec;

      function stopTimers() {
        if (sideToastTimer) { clearTimeout(sideToastTimer); sideToastTimer = null; }
        if (sideToastInterval) { clearInterval(sideToastInterval); sideToastInterval = null; }
      }

      if (window.Lampa && Lampa.Select && typeof Lampa.Select.show === 'function') {
        var items = [
          {
            title: (hasTimeoutAction ? '☰ ' : '↩ ') + actLabel,
            subtitle: sub || (hasTimeoutAction ? 'Открыть выбор вручную' : 'Вернуть обратно'),
            act: 'action'
          },
          {
            title: hasTimeoutAction ? '▶ Запустить сейчас' : '✓ Готово',
            subtitle: hasTimeoutAction ? 'Не ждать таймер' : 'Закрыть окно',
            act: 'confirm'
          }
        ];
        Lampa.Select.show({
          title: (typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) ? title : (title + ' (' + leftSec + 'с)'),
          _ru_custom_select: true,
          items: items,
          onSelect: function (sel) {
            if (done) return;
            done = true;
            stopTimers();
            if (sel && sel.act === 'action') {
              if (typeof opts.onAction === 'function') opts.onAction();
              else if (typeof backToController === 'function') backToController('content');
            } else if (sel && sel.act === 'confirm' && hasTimeoutAction) {
              opts.onTimeout();
            } else {
              if (typeof backToController === 'function') backToController('content');
            }
          },
          onBack: function () {
            if (done) return;
            done = true;
            stopTimers();
            if (typeof backToController === 'function') backToController('content');
          }
        });

        if (typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) return;
        sideToastInterval = setInterval(function () {
          if (done) { stopTimers(); return; }
          leftSec--;
          if (leftSec <= 0) {
            done = true;
            stopTimers();
            try { if (typeof closeSelectOnly === 'function') closeSelectOnly(); } catch (eCl) {}
            if (hasTimeoutAction) {
              opts.onTimeout();
            } else {
              if (typeof backToController === 'function') backToController('content');
            }
            return;
          }
          try {
            if (typeof window.$ === 'function') {
              $('.selectbox__title').text(title + ' (' + leftSec + 'с)');
            }
          } catch (eT) {}
        }, 1000);
        return;
      }

      if (typeof noty === 'function') noty(title + (sub ? (': ' + sub) : ''));
      if (hasTimeoutAction && !(typeof areAllTimersDisabled === 'function' && areAllTimersDisabled())) {
        sideToastTimer = setTimeout(function () {
          if (done) return;
          done = true;
          opts.onTimeout();
        }, sec * 1000);
      }
    } catch (e) {
      logWarn('showSideCountdownToast', e);
    }
  }

  var lastHiddenCard = null;

  function toggleHidden(card) {
    watchingRowDirty = true;
    recordPendingInPlaceCard(card);
    var clean = compactCard(card, null, true);
    if (!clean) return false;
    var key = getCardKey(clean);
    if (!key) return false;

    if (isCardHidden(clean)) {
      removeFromHidden(clean);
      if (lastHiddenCard && getCardKey(lastHiddenCard) === key) lastHiddenCard = null;
      if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
      if (typeof decorateVisibleCardBadges === 'function') setTimeout(decorateVisibleCardBadges, 100);
      noty('Возвращено из скрытых: ' + getCardTitle(clean));
      if (typeof syncRecStatusFromLists === 'function') syncRecStatusFromLists(clean);
      return false;
    } else {
      removeFromWatching(clean);
      removeFromFavorites(clean);
      clearTvUpdateFlag(key);
      clean._addedAt = Date.now();
      clean._updatedAt = clean._addedAt;
      if (typeof clearCardTombstone === 'function') clearCardTombstone('hidden_list', key);
      lastHiddenCard = clean;
      var list = filterOutCard(getHiddenList(), clean);
      list.unshift(clean);
      setHiddenList(list);
      if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
      if (typeof decorateVisibleCardBadges === 'function') setTimeout(decorateVisibleCardBadges, 100);
      showSideCountdownToast({
        title: 'Скрыто (неинтересно)',
        subtitle: getCardTitle(clean),
        actionLabel: 'Отменить',
        seconds: 4,
        onAction: function () {
          removeFromHidden(clean);
          markInPlaceListEditComplete();
          if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
          noty('Возвращено из скрытых: ' + getCardTitle(clean));
          setTimeout(function () { updateCardInPlaceOnPage(clean, 'toggle_hidden'); }, 40);
        }
      });
      return true;
    }
  }

  function addToWatching(card, torrent) {
    var key = getCardKey(card);
    if (!key) return;

    var existingList = getWatchingList();
    var existingTorrent = null;
    var existingTiers = null;
    var existingVoice = '';
    for (var i = 0; i < existingList.length; i++) {
      if (getCardKey(existingList[i]) === key) {
        if (existingList[i]._ru_torrent) existingTorrent = existingList[i]._ru_torrent;
        if (existingList[i]._ru_torrents_by_tier) existingTiers = existingList[i]._ru_torrents_by_tier;
        if (existingList[i]._ru_voice_studio) existingVoice = String(existingList[i]._ru_voice_studio);
        break;
      }
    }

    var clean = compactCard(card, torrent || existingTorrent, false);
    if (!clean) return;
    if (existingTiers) {
      clean._ru_torrents_by_tier = Object.assign({}, existingTiers, clean._ru_torrents_by_tier || {});
    }
    var detectedVoice = (torrent && typeof extractTorrentVoiceStudio === 'function')
      ? extractTorrentVoiceStudio(torrent)
      : '';
    if (detectedVoice) clean._ru_voice_studio = detectedVoice;
    else if (existingVoice) clean._ru_voice_studio = existingVoice;
    if (torrent && typeof saveDeviceTorrentForCard === 'function') {
      saveDeviceTorrentForCard(clean, torrent);
    }

    var hadInOther = isCardWatched(clean) || isCardHidden(clean) || isCardFavorite(clean);
    var wasAlreadyFirst = !hadInOther && existingList.length > 0 && getCardKey(existingList[0]) === key;
    removeFromWatched(clean);
    removeFromHidden(clean);
    removeFromFavorites(clean);
    var nowTs = Date.now();
    clean._addedAt = nowTs;
    clean._updatedAt = nowTs;
    if (typeof clearCardTombstone === 'function') clearCardTombstone('watching_list', key);

    var list = filterOutCard(existingList, clean);
    list.unshift(clean);
    if (list.length > 30) list = list.slice(0, 30);
    setWatchingList(list);
    if (typeof recordPendingInPlaceCard === 'function') recordPendingInPlaceCard(clean);
    if (!wasAlreadyFirst) {
      watchingRowDirty = true;
    }
    return !wasAlreadyFirst;
  }

  function toggleWatching(card) {
    var clean = compactCard(card, null, false);
    if (!clean) return false;
    recordPendingInPlaceCard(clean);

    if (isCardWatching(clean)) {
      removeFromWatching(clean);
      noty('Убрано из «Смотрю сейчас»: ' + getCardTitle(clean));
      return false;
    } else {
      addToWatching(clean, null);
      noty('Добавлено в «Смотрю сейчас»: ' + getCardTitle(clean));
      return true;
    }
  }

  function findStoredListItemByKey(list, key) {
    if (!Array.isArray(list) || !key) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && getCardKey(list[i]) === key) return list[i];
    }
    return null;
  }

  function toggleWatched(card) {
    watchingRowDirty = true;
    recordPendingInPlaceCard(card);
    var clean = compactCard(card, null, true);
    if (!clean) return false;
    var key = getCardKey(clean);
    if (!key) return false;

    if (isCardWatched(clean)) {
      var prevWatched = findStoredListItemByKey(getWatchedList(), key);
      removeFromWatched(clean);
      if (prevWatched && prevWatched._wasWatching === true) {
        var restoreCard = compactCard(card, prevWatched._prevTorrent || clean._ru_torrent || null, false) || clean;
        delete restoreCard._wasWatching;
        delete restoreCard._prevTorrent;
        addToWatching(restoreCard, prevWatched._prevTorrent || restoreCard._ru_torrent || null);
        noty('Возвращено в «Смотрю сейчас»: ' + getCardTitle(clean));
      } else {
        noty('Убрано из просмотренного: ' + getCardTitle(clean));
      }
      return false;
    } else {
      var prevWatching = findStoredListItemByKey(getWatchingList(), key);
      if (prevWatching) {
        clean._wasWatching = true;
        var prevTor = compactTorrent(prevWatching._ru_torrent);
        if (prevTor) clean._prevTorrent = prevTor;
      } else {
        delete clean._wasWatching;
        delete clean._prevTorrent;
      }
      removeFromWatching(clean);
      removeFromHidden(clean);
      clearTvUpdateFlag(key);
      if (getBool('auto_unfav_on_watched', false)) {
        removeFromFavorites(clean);
      }
      var nowTs = Date.now();
      clean._watchedAt = nowTs;
      clean._addedAt = nowTs;
      clean._updatedAt = nowTs;
      if (typeof clearCardTombstone === 'function') clearCardTombstone('watched_list', key);
      var list = filterOutCard(getWatchedList(), clean);
      list.unshift(clean);
      setWatchedList(list);
      if (clean.media_type === 'tv' && !clean.watched_seasons) {
        hydrateWatchedTvMeta(clean.id);
      }
      if (typeof decorateVisibleCardBadges === 'function') setTimeout(decorateVisibleCardBadges, 120);
      noty('Отмечено как просмотренное: ' + getCardTitle(clean));
      return true;
    }
  }

  // --- Автоматическая отметка «Просмотрено» (фильмы >= 90%, сериалы — финал последнего сезона >= 90%) ---
  var activePlaybackMeta = null;
  var tvFinaleMetaCache = {};
  var tvFinalePendingIds = {};

  function parsePlaybackSeasonEpisode(obj) {
    if (!obj || typeof obj !== 'object') return null;
    var sNum = Number(obj.season || (obj.episode_data && obj.episode_data.season_number) || 0) || 0;
    var eNum = Number(obj.episode || (obj.episode_data && obj.episode_data.episode_number) || 0) || 0;
    if (sNum > 0 && eNum > 0) return { season: sNum, episode: eNum };

    var texts = [obj.title, obj.name, obj.file, obj.url];
    for (var i = 0; i < texts.length; i++) {
      var str = String(texts[i] || '');
      if (!str) continue;
      var m = str.match(/S(\d{1,2})[\s._-]*E(\d{1,3})/i);
      if (m) return { season: parseInt(m[1], 10), episode: parseInt(m[2], 10) };
      m = str.match(/(?:^|[^\d])(\d{1,2})x(\d{1,3})(?:[^\d]|$)/i);
      if (m) return { season: parseInt(m[1], 10), episode: parseInt(m[2], 10) };
      m = str.match(/(?:сезон|season)\s*(\d{1,2})[^\d]{0,16}(?:серия|эпизод|episode|ep\.?)\s*(\d{1,3})/i);
      if (m) return { season: parseInt(m[1], 10), episode: parseInt(m[2], 10) };
      m = str.match(/(?:серия|эпизод|episode|ep\.?)\s*(\d{1,3})[^\d]{0,16}(?:сезон|season)\s*(\d{1,2})/i);
      if (m) return { season: parseInt(m[2], 10), episode: parseInt(m[1], 10) };
    }
    return null;
  }

  function extractTvFinaleFromDetails(details) {
    if (!details || typeof details !== 'object') return null;
    var le = details.last_episode_to_air || null;
    var ne = details.next_episode_to_air || null;
    var targetSeason = 0;
    var targetEpisode = 0;

    if (le && Number(le.season_number) > 0 && Number(le.episode_number) > 0) {
      targetSeason = Number(le.season_number);
      targetEpisode = Number(le.episode_number);
    } else if (Array.isArray(details.seasons) && details.seasons.length) {
      for (var i = 0; i < details.seasons.length; i++) {
        var s = details.seasons[i];
        var sn = Number(s && s.season_number) || 0;
        var ec = Number(s && s.episode_count) || 0;
        if (sn > 0 && ec > 0 && sn >= targetSeason) {
          targetSeason = sn;
          targetEpisode = ec;
        }
      }
    }
    if (targetSeason < 1 || targetEpisode < 1) return null;

    // Если в этом же сезоне ожидается следующая серия (онгоинг не закончен) — сериал ещё не завершён
    var seasonOngoing = !!(ne && Number(ne.season_number) === targetSeason && Number(ne.episode_number) > targetEpisode);
    return { season: targetSeason, episode: targetEpisode, seasonOngoing: seasonOngoing };
  }

  function isTvFinaleEpisode(season, episode, finaleInfo) {
    if (!finaleInfo || finaleInfo.season < 1 || finaleInfo.episode < 1) return false;
    if (finaleInfo.seasonOngoing) return false;
    var s = Number(season) || 0;
    var e = Number(episode) || 0;
    if (s < 1 || e < 1) return false;
    return s >= finaleInfo.season && e >= finaleInfo.episode;
  }

  function markCardAutoWatched(card, isTvFinale) {
    try {
      if (!card || isCardWatched(card)) return false;
      watchingRowDirty = true;
      recordPendingInPlaceCard(card);
      var clean = compactCard(card, null, true);
      if (!clean) return false;
      var key = getCardKey(clean);
      if (!key || isCardWatched(clean)) return false;

      var prevWatching = (typeof findStoredListItemByKey === 'function' && typeof getWatchingList === 'function')
        ? findStoredListItemByKey(getWatchingList(), key)
        : null;
      if (prevWatching) {
        clean._wasWatching = true;
        var prevTor = (typeof compactTorrent === 'function') ? compactTorrent(prevWatching._ru_torrent) : prevWatching._ru_torrent;
        if (prevTor) clean._prevTorrent = prevTor;
      } else {
        delete clean._wasWatching;
        delete clean._prevTorrent;
      }
      removeFromWatching(clean);
      removeFromHidden(clean);
      clearTvUpdateFlag(key);
      if (getBool('auto_unfav_on_watched', false)) {
        removeFromFavorites(clean);
      }
      var nowTs = Date.now();
      clean._watchedAt = nowTs;
      clean._addedAt = nowTs;
      clean._updatedAt = nowTs;
      if (typeof clearCardTombstone === 'function') clearCardTombstone('watched_list', key);
      var list = filterOutCard(getWatchedList(), clean);
      list.unshift(clean);
      setWatchedList(list);
      if (clean.media_type === 'tv' && !clean.watched_seasons) {
        hydrateWatchedTvMeta(clean.id);
      }
      if (typeof decorateVisibleCardBadges === 'function') setTimeout(decorateVisibleCardBadges, 120);
      if (typeof scheduleSync === 'function') scheduleSync('auto_watched');
      noty((isTvFinale ? '✅ Сериал отмечен как просмотренный (финал): ' : '✅ Фильм отмечен как просмотренный: ') + getCardTitle(clean));
      return true;
    } catch (e) {
      return false;
    }
  }

  function setActivePlaybackContext(e) {
    try {
      var pCard = (e && (e.card || e.movie || (e.data && e.data.card))) ||
        (typeof activeTorrentSessionCard !== 'undefined' ? activeTorrentSessionCard : null) ||
        (typeof lastOpenedCard !== 'undefined' ? lastOpenedCard : null);
      if (!pCard || !pCard.id) return;
      var isTv = isCardTv(pCard);
      var se = isTv ? parsePlaybackSeasonEpisode(e) : null;
      var hash = String((e && e.timeline && e.timeline.hash) || '');
      activePlaybackMeta = {
        card: pCard,
        cardId: String(pCard.id),
        isTv: isTv,
        season: se ? se.season : 0,
        episode: se ? se.episode : 0,
        timelineHash: hash,
        title: String((e && (e.title || e.name)) || getCardTitle(pCard) || ''),
        startedAt: Date.now(),
        autoMarked: false
      };
      // Если в карточке сериала уже есть полные данные о последнем эпизоде — кэшируем сразу
      if (isTv) {
        var directFinale = extractTvFinaleFromDetails(pCard);
        if (directFinale) tvFinaleMetaCache[String(pCard.id)] = directFinale;
      }
    } catch (err) {}
  }

  function evaluateAutoMarkWatched(progressObj) {
    try {
      if (!getBool('auto_mark_watched', true)) return false;
      if (!activePlaybackMeta || activePlaybackMeta.autoMarked) return false;
      var card = activePlaybackMeta.card;
      if (!card || !card.id || isCardWatched(card)) {
        activePlaybackMeta.autoMarked = true;
        return false;
      }

      var p = progressObj || {};
      var time = Number(p.time || 0) || 0;
      var duration = Number(p.duration || 0) || 0;
      var pct = Number(p.percent || 0) || 0;
      if (duration > 0 && time > 0) {
        var calcPct = Math.round((time / duration) * 100);
        if (calcPct > pct) pct = calcPct;
      }
      if (pct < 90) return false;

      // Защита от коротких трейлеров и превью
      var minDur = activePlaybackMeta.isTv ? 300 : 600;
      if (duration > 0 && duration < minDur) return false;
      if (duration === 0 && time > 0 && time < minDur) return false;

      // 1. Фильм: >= 90% и длительность >= 10 мин -> сразу отмечаем просмотренным
      if (!activePlaybackMeta.isTv) {
        activePlaybackMeta.autoMarked = true;
        return markCardAutoWatched(card, false);
      }

      // 2. Сериал: только последняя серия последнего вышедшего сезона
      var sNum = activePlaybackMeta.season;
      var eNum = activePlaybackMeta.episode;
      if (sNum < 1 || eNum < 1) return false;

      var cid = String(card.id);
      var cachedFinale = tvFinaleMetaCache[cid] || extractTvFinaleFromDetails(card);
      if (cachedFinale) {
        tvFinaleMetaCache[cid] = cachedFinale;
        if (isTvFinaleEpisode(sNum, eNum, cachedFinale)) {
          activePlaybackMeta.autoMarked = true;
          return markCardAutoWatched(card, true);
        }
        return false;
      }

      // Если в компактной карточке нет last_episode_to_air — один раз запрашиваем TMDB
      if (tvFinalePendingIds[cid]) return false;
      if (window.Lampa && Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb && typeof Lampa.Api.sources.tmdb.get === 'function') {
        tvFinalePendingIds[cid] = true;
        var snapCard = card;
        var snapMeta = activePlaybackMeta;
        Lampa.Api.sources.tmdb.get('tv/' + cid, {}, function (details) {
          delete tvFinalePendingIds[cid];
          try {
            var fin = extractTvFinaleFromDetails(details);
            if (!fin) return;
            tvFinaleMetaCache[cid] = fin;
            if (!snapMeta.autoMarked && !isCardWatched(snapCard) && isTvFinaleEpisode(sNum, eNum, fin)) {
              snapMeta.autoMarked = true;
              markCardAutoWatched(snapCard, true);
            }
          } catch (eFin) {}
        }, function () {
          delete tvFinalePendingIds[cid];
        });
      }
      return false;
    } catch (err) {
      return false;
    }
  }

  // --- Отслеживание новых сезонов и серий у просмотренных сериалов (Вариант А) ---

  var tvUpdatesMem = null;
  var tvCheckRunning = false;

  function getNextEpMap() {
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_tv_next_ep', {});
      return (raw && typeof raw === 'object') ? raw : {};
    } catch (e) { return {}; }
  }

  function setNextEpMap(map) {
    try { Lampa.Storage.set(PLUGIN_ID + '_tv_next_ep', map || {}); } catch (e) {}
  }

  function formatShortRuDate(dateStr) {
    if (!dateStr || dateStr.length < 10) return '';
    var today = formatToday();
    if (dateStr === today) return 'СЕГОДНЯ';
    if (dateStr === formatDateOffset(1)) return 'ЗАВТРА';
    var months = ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'];
    var m = parseInt(dateStr.slice(5, 7), 10) - 1;
    var d = parseInt(dateStr.slice(8, 10), 10);
    if (isNaN(m) || isNaN(d) || !months[m]) return '';
    return 'СЕРИЯ ' + d + ' ' + months[m];
  }

  function isTrackOngoingEpisodesEnabled() {
    return getBool('track_ongoing_episodes', true);
  }

  function getSavedTorrentMaxEp(card) {
    if (!card || !card._ru_torrent) return { season: 0, maxEp: 0 };
    var t = card._ru_torrent;
    var s = Number(t._season || 0) || 0;
    var m = Number(t._maxEp || 0) || 0;
    if (m > 0) return { season: s, maxEp: m };
    try {
      if (typeof parseTorrentMeta === 'function' && t.Title) {
        var meta = parseTorrentMeta(t, card, true);
        if (meta) {
          if (!s && meta.seasons && meta.seasons.length === 1) s = meta.seasons[0];
          if (meta.epGot > 0) m = meta.epGot;
        }
      }
    } catch (e) {}
    return { season: s, maxEp: m };
  }

  function updateWatchingTorrentEpBounds(card, season, maxEp) {
    try {
      if (!card || !card.id || !isCardTv(card) || !maxEp || maxEp <= 0) return;
      var key = getCardKey(card);
      if (!key) return;
      var list = getWatchingList();
      var changed = false;
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (it && getCardKey(it) === key && it._ru_torrent) {
          var prevMax = Number(it._ru_torrent._maxEp || 0) || 0;
          var prevS = Number(it._ru_torrent._season || 0) || 0;
          if (maxEp !== prevMax || (season > 0 && season !== prevS)) {
            it._ru_torrent._maxEp = maxEp;
            if (season > 0) it._ru_torrent._season = season;
            changed = true;
          }
          break;
        }
      }
      if (changed) {
        setWatchingList(list);
        if (typeof scheduleCardBadges === 'function') scheduleCardBadges(false);
      }
    } catch (e) {}
  }

  function getOngoingNewEpisodeState(card) {
    try {
      if (!card || !card.id || !isCardTv(card) || !isTrackOngoingEpisodesEnabled()) return null;
      var key = getCardKey(card);
      if (!key) return null;
      var map = getNextEpMap();
      var epInfo = map[key];
      if (!epInfo || !epInfo.airedEp || epInfo.airedEp <= 0) return null;
      var today = getTodayIsoDate();
      if (epInfo.airedDate && epInfo.airedDate > today) return null;

      var prog = typeof resolveWatchingCardProgress === 'function' ? resolveWatchingCardProgress(card) : null;
      if (!prog || !prog.isTv) return null;

      // Вариант 6Б: плашка и автоподбор нового торрента срабатывают ТОЛЬКО когда пользователь досмотрел последнюю доступную серию в текущем торренте
      if (!prog.isNext) return null;

      var tBounds = getSavedTorrentMaxEp(card);
      var curMaxEp = tBounds.maxEp || 0;
      var curSeason = tBounds.season || prog.lastSeason || epInfo.airedSeason || 1;
      var lastWatchedEp = prog.lastEp || 0;

      // Если в текущем торренте известно число серий — проверяем, что досмотрена именно последняя доступная
      var ceilingEp = curMaxEp > 0 ? curMaxEp : lastWatchedEp;
      if (ceilingEp <= 0) return null;
      if (curMaxEp > 0 && lastWatchedEp < curMaxEp) return null;
      if (epInfo.airedSeason !== curSeason) return null;
      if (epInfo.airedEp <= ceilingEp) return null;

      var nextEp = ceilingEp + 1;
      var label = epInfo.airedEp > nextEp
        ? ('Новые: ' + nextEp + '–' + epInfo.airedEp + ' серии')
        : ('Новая: ' + nextEp + ' серия');

      return {
        hasNew: true,
        season: curSeason,
        nextEp: nextEp,
        airedEp: epInfo.airedEp,
        label: label
      };
    } catch (e) {
      return null;
    }
  }

  function checkWatchingNextEpisodes(force) {
    try {
      if (!isTrackOngoingEpisodesEnabled()) return;
      var lastTs = Number(Lampa.Storage.get(PLUGIN_ID + '_tv_next_ep_ts', 0)) || 0;
      if (!force && Date.now() - lastTs < 12 * 60 * 60 * 1000) return;
      var watchingAll = getWatchingList();
      var watching = watchingAll.filter(function (c) {
        if (!c || !isCardTv(c) || !c.id) return false;
        // Пропускаем завершённые и закрытые сериалы
        if (c.tv_status === 'Ended' || c.tv_status === 'Canceled') return false;
        // Пропускаем, если сезон уже полностью есть в сохранённом торренте и не онгоинг
        var tb = getSavedTorrentMaxEp(c);
        if (tb.maxEp > 0 && Number(c._season_ep_count || 0) > 0 && tb.maxEp >= Number(c._season_ep_count) && !c._is_ongoing) {
          return false;
        }
        return true;
      }).slice(0, 15);
      if (!watching.length) return;
      Lampa.Storage.set(PLUGIN_ID + '_tv_next_ep_ts', Date.now());
      var map = getNextEpMap();
      var today = formatToday();
      var todayIso = getTodayIsoDate();
      var idx = 0;
      var listDirty = false;
      function step() {
        if (idx >= watching.length) {
          setNextEpMap(map);
          if (listDirty) setWatchingList(watchingAll);
          if (typeof scheduleCardBadges === 'function') scheduleCardBadges(false);
          return;
        }
        var c = watching[idx++];
        var key = getCardKey(c);
        fetchTmdbEndpoint('tv/' + c.id, {}, function (info) {
          if (info && typeof info === 'object') {
            var status = String(info.status || '');
            var ne = info.next_episode_to_air || null;
            var le = info.last_episode_to_air || null;
            var airedSeason = (le && Number(le.season_number) > 0) ? Number(le.season_number) : (Number(info.number_of_seasons) || 1);
            var airedEp = (le && Number(le.episode_number) > 0) ? Number(le.episode_number) : 0;
            var airedDate = String((le && le.air_date) || info.last_air_date || '');
            var seasonTotal = 0;
            if (Array.isArray(info.seasons)) {
              for (var si = 0; si < info.seasons.length; si++) {
                if (info.seasons[si] && Number(info.seasons[si].season_number) === airedSeason) {
                  seasonTotal = Number(info.seasons[si].episode_count) || 0;
                  break;
                }
              }
            }
            if (status && c.tv_status !== status) { c.tv_status = status; listDirty = true; }
            if (seasonTotal > 0 && c._season_ep_count !== seasonTotal) { c._season_ep_count = seasonTotal; listDirty = true; }
            var isOngoing = !!(ne && ne.air_date && ne.air_date >= todayIso);
            if (!!c._is_ongoing !== isOngoing) { c._is_ongoing = isOngoing; listDirty = true; }

            var entry = {};
            if (ne && ne.air_date && ne.air_date >= today) {
              var lbl = formatShortRuDate(ne.air_date);
              if (lbl) {
                entry.date = ne.air_date;
                entry.label = lbl;
              }
            }
            if (airedEp > 0) {
              entry.airedSeason = airedSeason;
              entry.airedEp = airedEp;
              entry.airedDate = airedDate;
              entry.seasonTotal = seasonTotal;
              entry.status = status;
            }
            if (Object.keys(entry).length) map[key] = entry;
            else if (map[key]) delete map[key];
          }
          setTimeout(step, 350);
        }, function () { setTimeout(step, 350); });
      }
      step();
    } catch (e) {}
  }

  function getTvUpdatesMap() {
    if (tvUpdatesMem) return tvUpdatesMem;
    try {
      var raw = Lampa.Storage.get(PLUGIN_ID + '_tv_updates', {});
      if (typeof raw === 'string') raw = JSON.parse(raw);
      tvUpdatesMem = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    } catch (e) {
      tvUpdatesMem = {};
    }
    return tvUpdatesMem;
  }

  function saveTvUpdatesMap(map) {
    tvUpdatesMem = map || {};
    try {
      Lampa.Storage.set(PLUGIN_ID + '_tv_updates', tvUpdatesMem);
    } catch (e) {}
  }

  function setTvUpdateFlag(key, info) {
    if (!key) return;
    var map = getTvUpdatesMap();
    map[key] = info;
    saveTvUpdatesMap(map);
  }

  function clearTvUpdateFlag(key) {
    if (!key) return;
    var map = getTvUpdatesMap();
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      delete map[key];
      saveTvUpdatesMap(map);
    }
  }

  function getTodayIsoDate() {
    var d = new Date();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }

  function tsToIsoDate(ts) {
    if (!ts) return '';
    try {
      var d = new Date(Number(ts));
      if (isNaN(d.getTime())) return '';
      var m = String(d.getMonth() + 1);
      var day = String(d.getDate());
      return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
    } catch (e) { return ''; }
  }

  function hydrateWatchedTvMeta(tvId) {
    try {
      if (!tvId || !window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb || typeof Lampa.Api.sources.tmdb.get !== 'function') return;
      Lampa.Api.sources.tmdb.get('tv/' + tvId, {}, function (details) {
        try {
          if (!details || typeof details !== 'object') return;
          var list = getWatchedList();
          var changed = false;
          for (var i = 0; i < list.length; i++) {
            var it = list[i];
            if (it && it.media_type === 'tv' && String(it.id) === String(tvId)) {
              var lastEp = details.last_episode_to_air || null;
              var seas = (lastEp && Number(lastEp.season_number) > 0) ? Number(lastEp.season_number) : (Number(details.number_of_seasons) || 1);
              it.watched_seasons = seas;
              it.watched_episodes = Number(details.number_of_episodes) || 0;
              it.watched_last_air = String((lastEp && lastEp.air_date) || details.last_air_date || '');
              it.tv_status = String(details.status || '');
              it._tvCheckedAt = Date.now();
              changed = true;
              break;
            }
          }
          if (changed) setWatchedList(list);
        } catch (err) {}
      }, function () {});
    } catch (e) {}
  }

  function evaluateTvUpdate(item, details, todayStr) {
    if (!item || !details || typeof details !== 'object') return { action: 'none' };
    var lastEp = details.last_episode_to_air || null;
    var nextEp = details.next_episode_to_air || null;
    // Если next_episode_to_air уже вышел по локальной дате, но TMDB ещё не перенёс его в last_episode_to_air
    if (nextEp && nextEp.air_date && String(nextEp.air_date) <= todayStr) {
      if (!lastEp || !lastEp.air_date || String(nextEp.air_date) >= String(lastEp.air_date)) {
        lastEp = nextEp;
      }
    }
    var airedSeason = (lastEp && Number(lastEp.season_number) > 0)
      ? Number(lastEp.season_number)
      : (Number(details.number_of_seasons) || 1);
    var airedEpisodes = Number(details.number_of_episodes) || 0;
    var airedDate = String((lastEp && lastEp.air_date) || details.last_air_date || '');

    // Дополнительно проверяем массив seasons на случай, если last_episode_to_air отстаёт от вышедшего нового сезона
    if (Array.isArray(details.seasons)) {
      for (var si = 0; si < details.seasons.length; si++) {
        var sObj = details.seasons[si];
        if (!sObj) continue;
        var sNum = Number(sObj.season_number || 0) || 0;
        var sAir = String(sObj.air_date || '');
        var sEps = Number(sObj.episode_count || 0) || 0;
        if (sNum > 0 && sEps > 0 && sAir && sAir <= todayStr) {
          if (sNum > airedSeason) airedSeason = sNum;
          if (!airedDate || sAir > airedDate) airedDate = sAir;
        }
      }
    }

    var status = String(details.status || '');
    var hasAired = !!(airedDate && airedDate <= todayStr);

    var baseSeasons = Number(item.watched_seasons || 0) || 0;
    var baseEpisodes = Number(item.watched_episodes || 0) || 0;
    var baseAir = String(item.watched_last_air || '');

    if (baseSeasons > 0) {
      if (hasAired) {
        if (airedSeason > baseSeasons) {
          return {
            action: 'update',
            info: {
              type: 'season',
              season: airedSeason,
              episodes: airedEpisodes,
              label: airedSeason + ' СЕЗОН',
              detectedAt: Date.now()
            }
          };
        }
        if ((baseEpisodes > 0 && airedEpisodes > baseEpisodes) || (baseAir && airedDate > baseAir)) {
          return {
            action: 'update',
            info: {
              type: 'episode',
              season: airedSeason,
              episodes: airedEpisodes,
              label: '+ СЕРИЯ',
              detectedAt: Date.now()
            }
          };
        }
      }
      return {
        action: 'baseline',
        meta: {
          watched_seasons: baseSeasons,
          watched_episodes: baseEpisodes || airedEpisodes,
          watched_last_air: baseAir || airedDate,
          tv_status: status
        }
      };
    }

    // Для старых записей (отмеченных до v62): сравниваем дату последней вышедшей серии с датой отметки
    var watchedDateStr = tsToIsoDate(item._watchedAt || item._addedAt || item._updatedAt);
    if (hasAired && watchedDateStr && airedDate > watchedDateStr) {
      var isNewSeason = airedSeason > 1 && (!lastEp || Number(lastEp.episode_number || 1) <= 3);
      return {
        action: 'update',
        info: {
          type: isNewSeason ? 'season' : 'episode',
          season: airedSeason,
          episodes: airedEpisodes,
          label: isNewSeason ? (airedSeason + ' СЕЗОН') : '+ СЕРИЯ',
          detectedAt: Date.now()
        }
      };
    }

    return {
      action: 'baseline',
      meta: {
        watched_seasons: airedSeason,
        watched_episodes: airedEpisodes,
        watched_last_air: airedDate,
        tv_status: status
      }
    };
  }

  function checkWatchedSeriesForUpdates(force, onDone) {
    try {
      if (tvCheckRunning) {
        if (force) noty('Проверка новых сезонов уже выполняется...');
        if (typeof onDone === 'function') onDone({ busy: true });
        return;
      }
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb || typeof Lampa.Api.sources.tmdb.get !== 'function') {
        if (typeof onDone === 'function') onDone({ checked: 0, returned: 0 });
        return;
      }
      // Не запускаем автопроверку и не ставим кулдаун, пока открыт экран выбора профиля или мастер настройки
      if (!force && typeof isBlockingOverlayActive === 'function' && isBlockingOverlayActive()) {
        if (typeof onDone === 'function') onDone({ deferred: true });
        return;
      }

      var now = Date.now();
      var COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 часов для активных сериалов
      var ENDED_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 дней для Ended/Canceled (на случай возрождения сериала)
      var accObj = (typeof getActiveAccount === 'function') ? getActiveAccount() : null;
      var accKeySuffix = (accObj && accObj.id) ? ('_' + accObj.id) : '_default';
      var lastRunKey = PLUGIN_ID + '_tv_check_last_at' + accKeySuffix;
      var lastRun = Number(Lampa.Storage.get(lastRunKey, 0)) || 0;
      if (!force && lastRun && (now - lastRun < COOLDOWN_MS)) {
        if (typeof onDone === 'function') onDone({ cooldown: true });
        return;
      }

      var list = getWatchedList();
      var stale = [];
      var totalTv = 0;
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (!it || it.media_type !== 'tv' || !it.id) continue;
        totalTv++;
        var isEnded = (it.tv_status === 'Ended' || it.tv_status === 'Canceled');
        var itemCooldown = isEnded ? ENDED_COOLDOWN_MS : COOLDOWN_MS;
        if (!force && it._tvCheckedAt && (now - Number(it._tvCheckedAt) < itemCooldown)) continue;
        stale.push(it);
      }

      if (!stale.length) {
        // Ставим кулдаун профиля только если в списке реально есть сериалы и все они свежо проверены
        if (totalTv > 0) {
          try { Lampa.Storage.set(lastRunKey, now); } catch (e) {}
        }
        if (force) noty(totalTv > 0 ? 'Все сериалы уже проверены — новых сезонов нет' : 'В списке «Просмотрено» нет сериалов');
        if (typeof onDone === 'function') onDone({ checked: 0, returned: 0 });
        return;
      }

      // Сортируем от самых давно не проверявшихся к недавним (устраняет «ловушку первых 25 сериалов»)
      stale.sort(function (a, b) {
        return (Number(a._tvCheckedAt || 0) || 0) - (Number(b._tvCheckedAt || 0) || 0);
      });

      var batchLimit = force ? 60 : ((typeof isLiteMode === 'function' && isLiteMode()) ? 15 : 25);
      var hasMoreBatches = stale.length > batchLimit;
      var candidates = stale.slice(0, batchLimit);

      // Если после этой пачки больше нет непроверенных сериалов — фиксируем кулдаун профиля
      if (!hasMoreBatches) {
        try { Lampa.Storage.set(lastRunKey, now); } catch (e) {}
      }
      if (force) noty('Проверяем новые сезоны (' + candidates.length + ' из ' + totalTv + ')...');

      tvCheckRunning = true;
      var todayStr = getTodayIsoDate();
      var idx = 0;
      var returnedTitles = [];
      var anyMetaChanged = false;

      function next() {
        if (idx >= candidates.length) {
          tvCheckRunning = false;
          if (anyMetaChanged) {
            setWatchedList(getWatchedList());
          }
          if (returnedTitles.length) {
            if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
            if (typeof scheduleCardBadges === 'function') scheduleCardBadges(false);
            if (typeof refreshTopPersonalRowsInPlace === 'function') refreshTopPersonalRowsInPlace();
            noty('Новый сезон / серия → «Смотрю сейчас»: ' + returnedTitles.slice(0, 3).join(', ') + (returnedTitles.length > 3 ? ' (+' + (returnedTitles.length - 3) + ')' : ''));
          } else if (force) {
            noty('Проверено сериалов: ' + candidates.length + ' — новых сезонов пока нет');
          }
          if (typeof onDone === 'function') onDone({ checked: candidates.length, returned: returnedTitles.length });
          return;
        }

        var item = candidates[idx++];
        Lampa.Api.sources.tmdb.get('tv/' + item.id, {}, function (details) {
          try {
            var res = evaluateTvUpdate(item, details, todayStr);
            if (res.action === 'update') {
              var key = getCardKey(item);
              removeFromWatched(item);
              setTvUpdateFlag(key, res.info);
              if (getBool('auto_watch_new_seasons', true)) {
                var cardForWatch = Object.assign({}, item);
                if (details && details.poster_path) cardForWatch.poster_path = details.poster_path;
                if (details && details.backdrop_path) cardForWatch.backdrop_path = details.backdrop_path;
                if (details && details.vote_average) cardForWatch.vote_average = details.vote_average;
                if (details && details.name) cardForWatch.name = details.name;
                if (res.info && Number(res.info.season) > 0) {
                  cardForWatch.number_of_seasons = Math.max(Number(cardForWatch.number_of_seasons || 1), Number(res.info.season));
                }
                addToWatching(cardForWatch, null);
              }
              returnedTitles.push(getCardTitle(details && details.name ? details : item));
            } else if (res.action === 'baseline' && res.meta) {
              var curList = getWatchedList();
              for (var j = 0; j < curList.length; j++) {
                if (curList[j] && curList[j].media_type === 'tv' && String(curList[j].id) === String(item.id)) {
                  curList[j].watched_seasons = res.meta.watched_seasons;
                  curList[j].watched_episodes = res.meta.watched_episodes;
                  curList[j].watched_last_air = res.meta.watched_last_air;
                  curList[j].tv_status = res.meta.tv_status;
                  curList[j]._tvCheckedAt = Date.now();
                  anyMetaChanged = true;
                  break;
                }
              }
            }
          } catch (err) {}
          setTimeout(next, force ? 220 : 450);
        }, function () {
          setTimeout(next, force ? 220 : 450);
        });
      }

      next();
    } catch (e) {
      tvCheckRunning = false;
      logWarn('checkWatchedSeriesForUpdates', e);
      if (typeof onDone === 'function') onDone({ error: true });
    }
  }


  var movieSeqCheckRunning = false;

  function getAnnouncedSequelsKey() {
    var accObj = (typeof getActiveAccount === 'function') ? getActiveAccount() : null;
    return PLUGIN_ID + '_announced_sequels' + ((accObj && accObj.id) ? ('_' + accObj.id) : '_default');
  }

  function getAnnouncedSequelsMap() {
    try {
      var raw = Lampa.Storage.get(getAnnouncedSequelsKey(), {});
      return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    } catch (e) { return {}; }
  }

  function markSequelAnnounced(movieId) {
    if (!movieId) return;
    try {
      var map = getAnnouncedSequelsMap();
      map[String(movieId)] = Date.now();
      var keys = Object.keys(map);
      if (keys.length > 500) {
        keys.sort(function (a, b) { return (Number(map[a]) || 0) - (Number(map[b]) || 0); });
        for (var i = 0; i < keys.length - 400; i++) delete map[keys[i]];
      }
      Lampa.Storage.set(getAnnouncedSequelsKey(), map);
    } catch (e) {}
  }

  function evaluateCollectionSequels(watchedMoviesInCol, collectionDetails, excludeMaps, todayStr) {
    if (!Array.isArray(watchedMoviesInCol) || !watchedMoviesInCol.length) return [];
    if (!collectionDetails || !Array.isArray(collectionDetails.parts) || !collectionDetails.parts.length) return [];
    var ex = excludeMaps || {};
    var watchedMap = ex.watched || {};
    var watchingMap = ex.watching || {};
    var hiddenMap = ex.hidden || {};
    var announcedMap = ex.announced || {};

    // Находим самую свежую дату релиза среди просмотренных фильмов этой серии (чтобы не предлагать старые приквелы/первые части)
    var maxWatchedRel = '';
    for (var i = 0; i < watchedMoviesInCol.length; i++) {
      var wm = watchedMoviesInCol[i];
      if (!wm) continue;
      var rel = String(wm.release_date || '');
      if (!rel) rel = tsToIsoDate(wm._watchedAt || wm._addedAt || wm._updatedAt);
      if (rel && (!maxWatchedRel || rel > maxWatchedRel)) maxWatchedRel = rel;
    }

    var found = [];
    for (var j = 0; j < collectionDetails.parts.length; j++) {
      var part = collectionDetails.parts[j];
      if (!part || !part.id) continue;
      var pRel = String(part.release_date || '');
      if (!pRel || pRel > todayStr) continue; // ещё не вышел
      if (maxWatchedRel && pRel <= maxWatchedRel) continue; // старше или ровесник уже просмотренного фильма серии
      var key = 'movie_' + part.id;
      if (watchedMap[key] || watchingMap[key] || hiddenMap[key] || announcedMap[String(part.id)]) continue;
      found.push(part);
    }

    found.sort(function (a, b) {
      return String(a.release_date || '').localeCompare(String(b.release_date || ''));
    });
    return found;
  }

  function checkWatchedMovieSequelsForUpdates(force, onDone) {
    try {
      if (movieSeqCheckRunning) {
        if (typeof onDone === 'function') onDone({ busy: true });
        return;
      }
      if (!force && !getBool('auto_watch_new_sequels', true)) {
        if (typeof onDone === 'function') onDone({ disabled: true });
        return;
      }
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb || typeof Lampa.Api.sources.tmdb.get !== 'function') {
        if (typeof onDone === 'function') onDone({ checked: 0, added: 0 });
        return;
      }
      if (!force && typeof isBlockingOverlayActive === 'function' && isBlockingOverlayActive()) {
        if (typeof onDone === 'function') onDone({ deferred: true });
        return;
      }

      var now = Date.now();
      var COL_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 часа для коллекций
      var STANDALONE_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 дней для одиночных фильмов без франшизы
      var accObj = (typeof getActiveAccount === 'function') ? getActiveAccount() : null;
      var accKeySuffix = (accObj && accObj.id) ? ('_' + accObj.id) : '_default';
      var lastRunKey = PLUGIN_ID + '_movie_seq_check_last_at' + accKeySuffix;
      var lastRun = Number(Lampa.Storage.get(lastRunKey, 0)) || 0;
      if (!force && lastRun && (now - lastRun < COL_COOLDOWN_MS)) {
        if (typeof onDone === 'function') onDone({ cooldown: true });
        return;
      }

      var list = getWatchedList();
      var needMeta = [];
      var colGroups = {};
      var totalMovies = 0;

      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (!it || it.media_type !== 'movie' || !it.id) continue;
        totalMovies++;
        var cid = Number(it._collectionId || 0) || 0;
        var lastChk = Number(it._colCheckedAt || 0) || 0;
        if (cid > 0) {
          if (!colGroups[cid]) colGroups[cid] = { id: cid, name: it._collectionName || '', items: [], oldestCheck: lastChk };
          colGroups[cid].items.push(it);
          if (lastChk < colGroups[cid].oldestCheck) colGroups[cid].oldestCheck = lastChk;
        } else if (cid === 0 || (cid === -1 && (force || !lastChk || (now - lastChk >= STANDALONE_COOLDOWN_MS)))) {
          needMeta.push(it);
        }
      }

      needMeta.sort(function (a, b) {
        return (Number(a._colCheckedAt || 0) || 0) - (Number(b._colCheckedAt || 0) || 0);
      });
      var metaLimit = force ? 35 : ((typeof isLiteMode === 'function' && isLiteMode()) ? 10 : 15);
      var metaBatch = needMeta.slice(0, metaLimit);
      var hasMoreMeta = needMeta.length > metaLimit;

      movieSeqCheckRunning = true;
      var todayStr = getTodayIsoDate();
      var anyMetaChanged = false;
      var addedTitles = [];
      var isKids = (typeof isKidsProfileActive === 'function') ? isKidsProfileActive() : false;

      function finishRun(checkedColsCount) {
        movieSeqCheckRunning = false;
        if (anyMetaChanged) {
          setWatchedList(getWatchedList());
        }
        if (!hasMoreMeta && totalMovies > 0) {
          try { Lampa.Storage.set(lastRunKey, Date.now()); } catch (e) {}
        }
        if (addedTitles.length) {
          if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
          if (typeof scheduleCardBadges === 'function') scheduleCardBadges(false);
          if (typeof refreshTopPersonalRowsInPlace === 'function') refreshTopPersonalRowsInPlace();
          noty('Новый фильм в серии → «Смотрю сейчас»: ' + addedTitles.slice(0, 3).join(', ') + (addedTitles.length > 3 ? ' (+' + (addedTitles.length - 3) + ')' : ''));
        } else if (force && checkedColsCount >= 0) {
          noty('Проверено киносерий: ' + checkedColsCount + ' — новых продолжений пока нет');
        }
        if (typeof onDone === 'function') onDone({ checkedCollections: checkedColsCount, added: addedTitles.length });
      }

      function runCollectionsPhase() {
        var staleCols = [];
        var colKeys = Object.keys(colGroups);
        for (var k = 0; k < colKeys.length; k++) {
          var g = colGroups[colKeys[k]];
          if (!force && g.oldestCheck && (now - g.oldestCheck < COL_COOLDOWN_MS)) continue;
          staleCols.push(g);
        }
        staleCols.sort(function (a, b) { return (a.oldestCheck || 0) - (b.oldestCheck || 0); });
        var colLimit = force ? 25 : 12;
        if (staleCols.length > colLimit) hasMoreMeta = true;
        var colBatch = staleCols.slice(0, colLimit);
        if (!colBatch.length) {
          finishRun(0);
          return;
        }

        var cIdx = 0;
        var exMaps = {
          watched: getWatchedMap(),
          watching: getWatchingMap(),
          hidden: getHiddenMap(),
          announced: getAnnouncedSequelsMap()
        };

        function nextCol() {
          if (cIdx >= colBatch.length) {
            finishRun(colBatch.length);
            return;
          }
          var grp = colBatch[cIdx++];
          Lampa.Api.sources.tmdb.get('collection/' + grp.id, {}, function (colDetails) {
            try {
              var newParts = evaluateCollectionSequels(grp.items, colDetails, exMaps, todayStr);
              var colName = (colDetails && colDetails.name) || grp.name || '';
              for (var p = 0; p < newParts.length; p++) {
                var part = newParts[p];
                if (isKids) {
                  var gids = Array.isArray(part.genre_ids) ? part.genre_ids : [];
                  var hasKidGenre = gids.indexOf(16) !== -1 || gids.indexOf(10751) !== -1;
                  var hasBadGenre = gids.indexOf(27) !== -1 || gids.indexOf(80) !== -1 || gids.indexOf(53) !== -1;
                  if (!hasKidGenre || hasBadGenre) continue;
                }
                var seqCard = {
                  id: part.id,
                  media_type: 'movie',
                  title: part.title || part.original_title || '',
                  original_title: part.original_title || part.title || '',
                  release_date: part.release_date || '',
                  poster_path: part.poster_path || '',
                  backdrop_path: part.backdrop_path || '',
                  overview: part.overview || '',
                  vote_average: part.vote_average || 0,
                  genre_ids: Array.isArray(part.genre_ids) ? part.genre_ids : [],
                  _collectionId: grp.id,
                  _collectionName: colName
                };
                var sk = 'movie_' + part.id;
                markSequelAnnounced(part.id);
                exMaps.announced[String(part.id)] = Date.now();
                exMaps.watching[sk] = true;
                setTvUpdateFlag(sk, {
                  type: 'sequel',
                  label: 'НОВЫЙ В СЕРИИ',
                  collection: colName,
                  detectedAt: Date.now()
                });
                if (getBool('auto_watch_new_sequels', true)) {
                  addToWatching(seqCard, null);
                }
                addedTitles.push(seqCard.title || ('#' + part.id));
              }

              // Помечаем фильмы этой коллекции как проверенные
              var curList = getWatchedList();
              var nowCol = Date.now();
              for (var u = 0; u < curList.length; u++) {
                if (curList[u] && curList[u].media_type === 'movie' && Number(curList[u]._collectionId) === grp.id) {
                  curList[u]._colCheckedAt = nowCol;
                  if (colName) curList[u]._collectionName = colName;
                  anyMetaChanged = true;
                }
              }
            } catch (err) {}
            setTimeout(nextCol, force ? 220 : 450);
          }, function () {
            setTimeout(nextCol, force ? 220 : 450);
          });
        }

        nextCol();
      }

      if (!metaBatch.length) {
        runCollectionsPhase();
        return;
      }

      var mIdx = 0;
      function nextMeta() {
        if (mIdx >= metaBatch.length) {
          runCollectionsPhase();
          return;
        }
        var mItem = metaBatch[mIdx++];
        Lampa.Api.sources.tmdb.get('movie/' + mItem.id, {}, function (details) {
          try {
            var btc = details && details.belongs_to_collection;
            var newCid = (btc && Number(btc.id) > 0) ? Number(btc.id) : -1;
            var newCname = (btc && btc.name) ? String(btc.name) : '';
            var curList = getWatchedList();
            for (var j = 0; j < curList.length; j++) {
              if (curList[j] && curList[j].media_type === 'movie' && String(curList[j].id) === String(mItem.id)) {
                curList[j]._collectionId = newCid;
                if (newCname) curList[j]._collectionName = newCname;
                curList[j]._colCheckedAt = newCid > 0 ? 0 : Date.now();
                anyMetaChanged = true;
                if (newCid > 0) {
                  if (!colGroups[newCid]) colGroups[newCid] = { id: newCid, name: newCname, items: [], oldestCheck: 0 };
                  colGroups[newCid].items.push(curList[j]);
                  colGroups[newCid].oldestCheck = 0;
                }
                break;
              }
            }
          } catch (err) {}
          setTimeout(nextMeta, force ? 180 : 380);
        }, function () {
          setTimeout(nextMeta, force ? 180 : 380);
        });
      }

      nextMeta();
    } catch (e) {
      movieSeqCheckRunning = false;
      logWarn('checkWatchedMovieSequelsForUpdates', e);
      if (typeof onDone === 'function') onDone({ error: true });
    }
  }

  function getFavoritesSort() {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_favorites_sort', 'added');
      if (val === 'rating' || val === 'year') return val;
    } catch (e) {}
    return 'added';
  }

  function setFavoritesSort(val) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_favorites_sort', val);
    notifySettingChanged('settings');
    } catch (e) {}
  }

  function getFavoritesSortLabel(val) {
    if (val === 'rating') return 'По рейтингу TMDB';
    if (val === 'year') return 'По году выхода';
    return 'По дате добавления';
  }

  function getCardYearNum(card) {
    var d = (card && (card.release_date || card.first_air_date)) || '';
    var y = parseInt(String(d).slice(0, 4), 10);
    return isNaN(y) ? 0 : y;
  }

  function getCardGenreIdsSafe(card) {
    var out = [];
    if (!card || typeof card !== 'object') return out;
    if (Array.isArray(card.genre_ids)) {
      for (var i = 0; i < card.genre_ids.length; i++) {
        var id1 = Number(card.genre_ids[i]);
        if (id1 > 0 && out.indexOf(id1) === -1) out.push(id1);
      }
    }
    if (Array.isArray(card.genres)) {
      for (var j = 0; j < card.genres.length; j++) {
        var g = card.genres[j];
        var id2 = Number(g && typeof g === 'object' ? g.id : g);
        if (id2 > 0 && out.indexOf(id2) === -1) out.push(id2);
      }
    }
    return out;
  }

  function matchesPersonalListFilter(card, filterType) {
    if (!card || typeof card !== 'object') return false;
    if (!filterType || filterType === 'all') return true;
    var genres = getCardGenreIdsSafe(card);
    var isAnim = genres.indexOf(16) !== -1;
    var lang = String(card.original_language || '').toLowerCase();
    var isAnime = isAnim && lang === 'ja';
    var isDoc = genres.indexOf(99) !== -1;
    if (filterType === 'movie') return !isCardTv(card) && !isAnim;
    if (filterType === 'tv') return isCardTv(card) && !isAnim;
    if (filterType === 'cartoon') return isAnim && !isAnime;
    if (filterType === 'anime') return isAnime;
    if (filterType === 'doc') return isDoc;
    return true;
  }

  function isWatchedListUrl(url) {
    return /^watched(?:_(?:movie|tv|cartoon|anime|doc))?$/.test(String(url || ''));
  }

  function isFavoritesListUrl(url) {
    return /^favorites(?:_(?:movie|tv|cartoon|anime|doc))?$/.test(String(url || ''));
  }

  function isHiddenListUrl(url) {
    return /^hidden(?:_(?:movie|tv|cartoon|anime|doc))?$/.test(String(url || ''));
  }

  function isPersonalListUrl(url) {
    return url === 'watching' || isWatchedListUrl(url) || isFavoritesListUrl(url) || isHiddenListUrl(url);
  }

  function extractPersonalListFilter(url, prefix) {
    var s = String(url || '');
    var p = prefix + '_';
    if (s.indexOf(p) === 0 && s.length > p.length) return s.slice(p.length);
    return 'all';
  }

  function getFilteredSortedFavorites(filterType) {
    var list = getFavoritesList().slice();
    if (filterType && filterType !== 'all') {
      list = list.filter(function (it) { return matchesPersonalListFilter(it, filterType); });
    }
    var sort = getFavoritesSort();
    if (sort === 'rating') {
      list.sort(function (a, b) {
        return (parseFloat(b && b.vote_average) || 0) - (parseFloat(a && a.vote_average) || 0);
      });
    } else if (sort === 'year') {
      list.sort(function (a, b) {
        return getCardYearNum(b) - getCardYearNum(a);
      });
    }
    return list;
  }

  function getListSort(listName) {
    try {
      var val = Lampa.Storage.get(PLUGIN_ID + '_' + listName + '_sort', 'added');
      if (val === 'rating' || val === 'year') return val;
    } catch (e) {}
    return 'added';
  }

  function setListSort(listName, val) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_' + listName + '_sort', val);
    } catch (e) {}
  }

  function getFilteredSortedList(listName, filterType) {
    var raw = listName === 'hidden' ? getHiddenList() : getWatchedList();
    var list = raw.slice();
    if (filterType && filterType !== 'all') {
      list = list.filter(function (it) { return matchesPersonalListFilter(it, filterType); });
    }
    var sort = getListSort(listName);
    if (sort === 'rating') {
      list.sort(function (a, b) {
        return (parseFloat(b && b.vote_average) || 0) - (parseFloat(a && a.vote_average) || 0);
      });
    } else if (sort === 'year') {
      list.sort(function (a, b) {
        return getCardYearNum(b) - getCardYearNum(a);
      });
    }
    return list;
  }

  function toggleFavorite(card) {
    watchingRowDirty = true;
    recordPendingInPlaceCard(card);
    var clean = compactCard(card, null, false);
    if (!clean) return false;
    var key = getCardKey(clean);
    if (!key) return false;

    if (isCardFavorite(clean)) {
      removeFromFavorites(clean);
      noty('Убрано из избранного: ' + getCardTitle(clean));
      return false;
    } else {
      removeFromHidden(clean);
      var nowTs = Date.now();
      clean._addedAt = nowTs;
      clean._updatedAt = nowTs;
      if (typeof clearCardTombstone === 'function') clearCardTombstone('favorites_list', key);
      var list = filterOutCard(getFavoritesList(), clean);
      list.unshift(clean);
      setFavoritesList(list);
      noty('Добавлено в избранное: ' + getCardTitle(clean));
      return true;
    }
  }

  var activeTorrentSessionCard = null;
  var activeTorrentSessionAt = 0;

  function openSavedTorrent(torrent, card, opts) {
    try {
      if (!torrent) return false;
      var autoPlayEp = !!(opts && opts.autoPlayEpisode);
      var explicitSeason = Number(opts && opts.autoPlaySeason) || 0;
      var explicitEp = Number(opts && opts.autoPlayEpisodeNum) || 0;
      if (typeof applyCardProgressBridgeBeforePlay === 'function') {
        applyCardProgressBridgeBeforePlay(card, torrent, explicitSeason, explicitEp);
      }
      lastOpenedCard = card;
      activeTorrentSessionCard = card || null;
      activeTorrentSessionAt = Date.now();
      if (card && torrent && !(opts && opts.skipDeviceCache) && typeof saveDeviceLocalTorrentForCard === 'function') {
        try { saveDeviceLocalTorrentForCard(card, torrent, { manualPick: !(opts && opts.autoMatched) }); } catch (eDevSave) {}
      }
      var tObj = Object.assign({}, torrent);
      var h = extractTorrentInfoHash(tObj.Hash || '') || extractTorrentInfoHash(tObj.MagnetUri || '') || extractTorrentInfoHash(tObj.Link || '');
      if (h) {
        tObj.Hash = h;
        if (!tObj.MagnetUri) tObj.MagnetUri = buildPortableMagnet(h, tObj.Title || getCardTitle(card));
      }
      if (tObj.MagnetUri && (!tObj.Link || isLocalNetworkUrl(tObj.Link))) {
        tObj.Link = tObj.MagnetUri;
      }

      var isAndroidDevice = !!(window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function' && Lampa.Platform.is('android'));
      if (tObj._android && isAndroidDevice && window.Lampa && Lampa.Android && typeof Lampa.Android.openTorrent === 'function') {
        Lampa.Android.openTorrent(tObj.MagnetUri || tObj.Link);
        return true;
      }
      var safeCard = card ? Object.assign({}, card) : card;
      if (safeCard && isCardTv(safeCard)) {
        safeCard.number_of_seasons = Number(safeCard.number_of_seasons || safeCard.watched_seasons || 1) || 1;
        safeCard.name = safeCard.name || safeCard.title || safeCard.original_name || '';
        safeCard.original_name = safeCard.original_name || safeCard.original_title || safeCard.name || ('tv_' + safeCard.id);
        // Lampa torrent.js хэширует [season, episode, movie.original_title] — без original_title все сериалы получают один общий хэш "19"!
        safeCard.original_title = safeCard.original_name;
        if (!Array.isArray(safeCard.seasons) || !safeCard.seasons.length) {
          safeCard.seasons = [];
          for (var si = 1; si <= Math.min(safeCard.number_of_seasons, 20); si++) {
            safeCard.seasons.push({ season_number: si, episode_count: 1 });
          }
        }
        delete safeCard.title;
      } else if (safeCard) {
        safeCard.title = safeCard.title || safeCard.name || safeCard.original_title || '';
        safeCard.original_title = safeCard.original_title || safeCard.title || ('movie_' + safeCard.id);
      }
      function armAutoPlayEpisodeIfNeeded() {
        pendingAutoPlayEpisodeTarget = null;
        pendingAutoPlayEpisodeGen = -1;
        pendingAutoPlayEpisodeArmed = false;
        pendingAutoPlayMovieArmed = false;
        pendingAutoPlayMovieGen = -1;
        if (!autoPlayEp || !safeCard) return;
        if (!isCardTv(safeCard)) {
          // Для отдельного фильма из «Смотрю сейчас» — мгновенный запуск видеофайла с сохранённого тайминга без ожидания списка файлов
          pendingAutoPlayMovieArmed = true;
          return;
        }
        if (!isAutoPlayWatchingEpisodeEnabled()) return;
        var target = null;
        if (explicitEp > 0) {
          var sNum = explicitSeason > 0 ? explicitSeason : 1;
          var oName = safeCard.original_name || safeCard.name || ('tv_' + safeCard.id);
          var eHash = (window.Lampa && Lampa.Utils && typeof Lampa.Utils.hash === 'function')
            ? String(Lampa.Utils.hash([sNum, explicitEp, oName].join('')))
            : '';
          target = {
            hash: eHash,
            season: sNum,
            episode: explicitEp,
            isNext: true,
            label: 'Запускаю новую серию: S' + pad2Num(sNum) + 'E' + pad2Num(explicitEp)
          };
        } else {
          target = resolveTargetEpisodeForAutoPlay(safeCard);
        }
        if (target && (target.hash || target.episode > 0)) {
          pendingAutoPlayEpisodeTarget = target;
          pendingAutoPlayEpisodeArmed = true;
        }
      }

      function tryDirectTorrserverMoviePlay(onFallback) {
        try {
          if (!autoPlayEp || !safeCard || isCardTv(safeCard)) { onFallback(); return; }
          if (!window.Lampa || !Lampa.Player || typeof Lampa.Player.play !== 'function') { onFallback(); return; }
          var tHash = String(tObj.Hash || h || '').trim();
          var tsBase = String(getActiveTorrserverUrl() || '').trim().replace(/\/+$/, '');
          if (!tHash || !tsBase || !/^https?:\/\//i.test(tsBase)) { onFallback(); return; }

          var done = false;
          function fallbackOnce() {
            if (done) return;
            done = true;
            onFallback();
          }

          var xhr = new XMLHttpRequest();
          xhr.open('POST', tsBase + '/torrents', true);
          xhr.timeout = 650;
          xhr.setRequestHeader('Content-Type', 'application/json');
          xhr.onload = function () {
            if (done) return;
            try {
              if (xhr.status < 200 || xhr.status >= 300) { fallbackOnce(); return; }
              var resp = JSON.parse(xhr.responseText || '{}');
              var files = Array.isArray(resp.file_stats) ? resp.file_stats : [];
              if (!files.length && resp && typeof resp.data === 'string') {
                try {
                  var parsedData = JSON.parse(resp.data);
                  if (parsedData && parsedData.TorrServer && Array.isArray(parsedData.TorrServer.Files)) {
                    files = parsedData.TorrServer.Files;
                  }
                } catch (eD) {}
              }
              var videoRe = /\.(mkv|mp4|avi|mov|m4v|ts|m2ts|webm|mpg|mpeg)$/i;
              var vids = files.filter(function (f) {
                var p = String((f && (f.path || f.Path)) || '');
                if (!videoRe.test(p)) return false;
                var lp = p.toLowerCase();
                return lp.indexOf('sample') === -1 && lp.indexOf('trailer') === -1;
              });
              if (!vids.length) vids = files.filter(function (f) { return f && (f.path || f.Path); });
              if (!vids.length) { fallbackOnce(); return; }

              vids.sort(function (a, b) {
                return (Number(b.length || b.Length || 0) || 0) - (Number(a.length || a.Length || 0) || 0);
              });
              var bestFile = vids[0];
              var fileId = Number(bestFile.id != null ? bestFile.id : bestFile.Id) || 1;
              var rawPath = String(bestFile.path || bestFile.Path || 'video.mkv');
              var fileName = rawPath.split('/').pop() || 'video.mkv';
              var streamUrl = tsBase + '/stream/' + encodeURIComponent(fileName) + '?link=' + encodeURIComponent(tHash) + '&index=' + fileId + '&play';

              var tlKey = safeCard.original_title || safeCard.title || fileName;
              var tlHash = (Lampa.Utils && typeof Lampa.Utils.hash === 'function') ? String(Lampa.Utils.hash(tlKey)) : '';
              var tlObj = (Lampa.Timeline && typeof Lampa.Timeline.view === 'function' && tlHash) ? Lampa.Timeline.view(tlHash) : null;
              if ((!tlObj || !tlObj.time) && Lampa.Utils && typeof Lampa.Utils.hash === 'function' && Lampa.Timeline && typeof Lampa.Timeline.view === 'function') {
                var altHash = String(Lampa.Utils.hash(fileName));
                var altTl = Lampa.Timeline.view(altHash);
                if (altTl && altTl.time > 0) tlObj = altTl;
              }

              var playObj = {
                title: safeCard.title || fileName,
                url: streamUrl,
                card: safeCard,
                timeline: tlObj || undefined,
                torrent_hash: tHash
              };
              done = true;
              lastTorrserverAliveAt = Date.now();
              if (Lampa.Player.playlist) Lampa.Player.playlist([playObj]);
              Lampa.Player.play(playObj);
              markCardAsWatching(safeCard, tObj);
            } catch (eParse) {
              fallbackOnce();
            }
          };
          xhr.onerror = fallbackOnce;
          xhr.ontimeout = fallbackOnce;
          xhr.send(JSON.stringify({ action: 'get', hash: tHash }));
        } catch (eDir) {
          onFallback();
        }
      }

      function pullFreshTimelineBeforePlayThen(proceed) {
        var called = false;
        function go() {
          if (called) return;
          called = true;
          try {
            if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
            if (typeof applyCardProgressBridgeBeforePlay === 'function') {
              applyCardProgressBridgeBeforePlay(safeCard || card, tObj, explicitSeason, explicitEp);
            }
          } catch (ePreApp) {}
          proceed();
        }
        try {
          if (typeof syncActiveAccount === 'function' && typeof getActiveAccount === 'function') {
            var accNow = getActiveAccount();
            var hasSrv = !!(accNow && (accNow.token || accNow.key) && typeof getEffectiveServerUrl === 'function' && getEffectiveServerUrl(accNow));
            if (hasSrv) {
              var preTimer = setTimeout(go, 1200);
              syncActiveAccount({
                manual: false,
                reason: 'pre_play',
                _onDone: function () {
                  clearTimeout(preTimer);
                  go();
                }
              });
              return;
            }
          }
        } catch (ePreSync) {}
        go();
      }

      function invokeTorrentLaunch(fnName) {
        pullFreshTimelineBeforePlayThen(function () {
          ensureTorrserverReadyThen(function () {
            tryDirectTorrserverMoviePlay(function () {
              armAutoPlayEpisodeIfNeeded();
              var fnRef = Lampa.Torrent[fnName];
              if (!fnRef._ruWrapped) {
                singleFileAutoPlayGen += 1;
                if (pendingAutoPlayEpisodeArmed) {
                  pendingAutoPlayEpisodeGen = singleFileAutoPlayGen;
                  pendingAutoPlayEpisodeArmed = false;
                }
                if (pendingAutoPlayMovieArmed) {
                  pendingAutoPlayMovieGen = singleFileAutoPlayGen;
                  pendingAutoPlayMovieArmed = false;
                }
              }
              fnRef.call(Lampa.Torrent, tObj, safeCard);
            });
          });
        });
      }

      if (window.Lampa && Lampa.Torrent) {
        if (typeof Lampa.Torrent.start === 'function') {
          invokeTorrentLaunch('start');
          return true;
        }
        if (typeof Lampa.Torrent.open === 'function') {
          invokeTorrentLaunch('open');
          return true;
        }
      }
    } catch (e) {
      logWarn('openSavedTorrent', e);
    }
    return false;
  }

  function openCardFullForced(card) {
    try {
      Lampa.Activity.push({
        url: '',
        component: 'full',
        id: card.id,
        method: isCardTv(card) ? 'tv' : 'movie',
        card: card,
        source: 'tmdb',
        _ru_force_full: true
      });
    } catch (e) {
      logWarn('openCardFullForced', e);
    }
  }

  function openTorrentSearchForCard(card) {
    try {
      if (!card) return;
      if (card.id) lastOpenedCard = card;
      var mainTitle = card.title || card.name || '';
      var origTitle = card.original_title || card.original_name || mainTitle;
      Lampa.Activity.push({
        url: '',
        title: 'Торренты',
        component: 'torrents',
        search: mainTitle,
        search_one: mainTitle,
        search_two: origTitle,
        movie: card,
        page: 1
      });
    } catch (e) {
      logWarn('openTorrentSearchForCard', e);
    }
  }

  // --- Полноэкранный источник («Смотрю сейчас», «Просмотрено» и фильтрованное «Ещё») ---

  function stripInternalEndpointParams(endpoint) {
    return String(endpoint || '').replace(/([?&])_ru_sf=[^&]*/g, function (m, sep) {
      return sep === '?' ? '?' : '';
    }).replace(/\?&/, '?').replace(/\?$/, '');
  }

  function isPersonalListGrid(active) {
    return !!(
      active &&
      active.component === 'category_full' &&
      active.source === PLUGIN_ID &&
      (active.url === 'watching' || active.url === 'watched' || active.url === 'watched_movie' || active.url === 'watched_tv' || active.url === 'favorites' || active.url === 'favorites_movie' || active.url === 'favorites_tv' || active.url === 'hidden' || active.url === 'hidden_movie' || active.url === 'hidden_tv')
    );
  }

  function fetchFilteredGridPage(endpoint, requestedPage, meta, onDone) {
    if (requestedPage <= 1) {
      gridPageCursor[endpoint] = 0;
    }

    var cleanEndpoint = stripInternalEndpointParams(endpoint);
    var startPage = Math.max(requestedPage, (gridPageCursor[endpoint] || 0) + 1);
    var collected = [];
    var seenKeys = {};
    var attempts = 0;
    var maxAttempts = meta.subFilter ? 12 : 10;
    var lastTotalPages = requestedPage;
    var lastFetchedPage = startPage;
    var finishedAll = false;

    function finishAll(payload) {
      if (finishedAll) return;
      finishedAll = true;
      onDone(payload);
    }

    function step(p) {
      if (finishedAll) return;
      attempts += 1;
      lastFetchedPage = p;
      var settled = false;
      var guardTimer = setTimeout(function () {
        if (settled) return;
        settled = true;
        logWarn('fetchFilteredGridPage.timeout', endpoint);
        finishAll({
          results: collected,
          page: requestedPage,
          total_pages: collected.length ? Math.max(requestedPage + 1, lastTotalPages) : requestedPage
        });
      }, REQUEST_TIMEOUT_MS);

      function finishStep(fn) {
        if (settled) return;
        settled = true;
        clearTimeout(guardTimer);
        fn();
      }

      try {
        fetchTmdbEndpoint(
          cleanEndpoint,
          { page: p },
          function (json) {
            finishStep(function () {
              json = json || {};
              lastTotalPages = json.total_pages || p;
              var cleaned = filterCards(
                json.results,
                !!meta.excludeOwn,
                !!meta.requireRuLoc,
                !!meta.isWorldAnimation,
                meta.subFilter || ''
              );
              var processed = postProcessResults(cleaned, null, !!meta.isWorldAnimation);
              for (var i = 0; i < processed.length; i++) {
                var item = processed[i];
                if (!item) continue;
                item.source = 'tmdb';
                var k = getCardKey(item);
                if (k && !seenKeys[k]) {
                  seenKeys[k] = true;
                  collected.push(item);
                }
              }

              gridPageCursor[endpoint] = p;

              if (collected.length < 18 && p < lastTotalPages && attempts < maxAttempts) {
                step(p + 1);
              } else {
                var hasMore = lastFetchedPage < lastTotalPages;
                finishAll({
                  results: collected,
                  page: requestedPage,
                  total_pages: hasMore ? Math.max(requestedPage + 1, lastTotalPages) : requestedPage
                });
              }
            });
          },
          function () {
            finishStep(function () {
              finishAll({
                results: collected,
                page: requestedPage,
                total_pages: collected.length ? Math.max(requestedPage + 1, lastTotalPages) : requestedPage
              });
            });
          }
        );
      } catch (e) {
        finishStep(function () {
          logWarn('fetchFilteredGridPage', e);
          finishAll({ results: collected, page: requestedPage, total_pages: requestedPage });
        });
      }
    }

    step(startPage);
  }

  function registerCustomApiSource() {
    try {
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources) return;
      if (Lampa.Api.sources[PLUGIN_ID] && Lampa.Api.sources[PLUGIN_ID]._ruSourceVer >= PLUGIN_VER_NUM) return;
      var tmdb = Lampa.Api.sources.tmdb;

      var sourceObj = {
        list: function (params, oncomplite, onerror) {
          var url = (params && params.url) || '';
          if (url === 'friends_recs') {
            var rList = typeof getFriendsRecsShelfCards === 'function' ? getFriendsRecsShelfCards(friendsActiveFilter) : [];
            oncomplite({ results: rList, page: 1, total_pages: 1, total_results: rList.length });
            return;
          }
          if (isPersonalListUrl(url)) {
            repairStoredCardLists();
            var list = [];
            if (url === 'watching') {
              list = getWatchingList().map(function (item) {
                var copy = compactCard(item, item._ru_torrent, false);
                if (copy) copy._ru_watching_row = true;
                return copy;
              }).filter(Boolean);
            } else if (isFavoritesListUrl(url)) {
              var fType = extractPersonalListFilter(url, 'favorites');
              list = getFilteredSortedFavorites(fType).map(function (item) {
                var copy = compactCard(item, null, false);
                if (copy) copy._ru_favorite_row = true;
                return copy;
              }).filter(Boolean);
            } else if (isHiddenListUrl(url)) {
              var hType = extractPersonalListFilter(url, 'hidden');
              list = getFilteredSortedList('hidden', hType).map(function (item) {
                var copy = compactCard(item, null, true);
                if (copy) copy._ru_hidden_row = true;
                return copy;
              }).filter(Boolean);
            } else {
              var wType = extractPersonalListFilter(url, 'watched');
              list = getFilteredSortedList('watched', wType).map(function (item) {
                var copy = compactCard(item, null, true);
                if (copy) copy._ru_watched_row = true;
                return copy;
              }).filter(Boolean);
            }

            oncomplite({
              results: list,
              page: 1,
              total_pages: 1,
              total_results: list.length
            });
            return;
          }

          if (url && tmdb && typeof tmdb.get === 'function') {
            ensureBlocksLoadedForMeta();
            var meta = endpointMetaMap[url] || {};
            var reqPage = (params && params.page) ? parseInt(params.page, 10) || 1 : 1;
            fetchFilteredGridPage(url, reqPage, meta, oncomplite);
            return;
          }

          if (tmdb && typeof tmdb.list === 'function') {
            return tmdb.list(params, oncomplite, onerror);
          }
          oncomplite({ results: [], page: 1, total_pages: 1 });
        }
      };

      ['full', 'person', 'seasons', 'get', 'search', 'category', 'clear', 'menu', 'menuCategory'].forEach(function (m) {
        sourceObj[m] = function () {
          var src = window.Lampa && Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb;
          if (src && typeof src[m] === 'function') {
            return src[m].apply(src, arguments);
          }
        };
      });

      sourceObj._ruSourceVer = PLUGIN_VER_NUM;
      Lampa.Api.sources[PLUGIN_ID] = sourceObj;
    } catch (e) {
      logWarn('registerCustomApiSource', e);
    }
  }

  function openFullScreenList(type, title) {
    try {
      registerCustomApiSource();
      Lampa.Activity.push({
        url: type,
        title: title,
        component: 'category_full',
        source: PLUGIN_ID,
        page: 1,
        ru_ts: Date.now()
      });
    } catch (e) {
      logWarn('openFullScreenList', e);
    }
  }

  function refreshCurrentGrid(active) {
    try {
      if (!active || active.source !== PLUGIN_ID) return;
      if (active.url && active.url !== 'friends_recs' && !isPersonalListUrl(active.url)) {
        gridPageCursor[active.url] = 0;
      }
      Lampa.Activity.replace({
        url: active.url,
        title: active.title,
        component: 'category_full',
        source: PLUGIN_ID,
        page: 1,
        ru_ts: Date.now()
      });
    } catch (e) {
      logWarn('refreshCurrentGrid', e);
    }
  }

  function refreshActiveWatchingView() {
    try {
      var active = getActiveAct();

      if (active && active.component === 'category_full' && active.source === PLUGIN_ID) {
        refreshCurrentGrid(active);
      } else if (!active || active.component === 'main') {
        settingsDirty = false;
        reloadMain((active && active.ru_mode) || currentMode, false);
      }
    } catch (e) {
      logWarn('refreshActiveWatchingView', e);
    }
  }

  // v0.99.57: Запоминаем изменённые карточки (например, внутри full-карточки), чтобы обновить их на месте при возврате на проскролленную главную
  function recordPendingInPlaceCard(card) {
    try {
      if (!card) return;
      var k = getCardKey(card);
      if (!k) return;
      var next = [];
      for (var i = 0; i < pendingInPlaceCards.length; i++) {
        if (getCardKey(pendingInPlaceCards[i]) !== k) next.push(pendingInPlaceCards[i]);
      }
      next.push(card);
      if (next.length > 10) next = next.slice(next.length - 10);
      pendingInPlaceCards = next;
    } catch (e) {}
  }

  // v0.99.58: Живое обновление верхних персональных рядов («Смотрю сейчас» и «Избранное») прямо в DOM
  // без reloadMain() и без сброса вертикального/горизонтального скролла главной страницы.
  function buildLiveRowCardElement(cardObj) {
    var lastOpenAt = 0;
    var lastMenuAt = 0;
    function triggerLiveCardOpen(ev) {
      var now = Date.now();
      if (now - lastOpenAt < 350) return;
      lastOpenAt = now;
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      try {
        var liveData = cardObj;
        if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.push === 'function') {
          Lampa.Activity.push({
            url: '',
            component: 'full',
            id: liveData.id,
            method: isCardTv(liveData) ? 'tv' : 'movie',
            card: liveData,
            source: liveData.source || 'tmdb'
          });
          return;
        }
      } catch (ePush) {}
      if (typeof openCardFullForced === 'function') openCardFullForced(cardObj);
    }
    function triggerLiveCardMenu(ev) {
      var now = Date.now();
      if (now - lastMenuAt < 350) return;
      lastMenuAt = now;
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      if (typeof openWatchingCardMenu === 'function') {
        openWatchingCardMenu(cardObj, cardObj && cardObj._ru_favorite_row ? 'favorites' : 'watching');
      }
    }
    function bindLiveCardDom($node) {
      if (!$node || !$node.length) return $node;
      $node[0].card_data = cardObj;
      if (typeof $node.data === 'function') $node.data('item', cardObj);
      if (typeof $node.on === 'function') {
        $node.on('hover:enter click', triggerLiveCardOpen);
        $node.on('hover:long', triggerLiveCardMenu);
      }
      return $node;
    }
    try {
      if (window.Lampa && Lampa.Maker && typeof Lampa.Maker.make === 'function') {
        var cardComp = Lampa.Maker.make('Card', cardObj);
        if (cardComp && typeof cardComp.create === 'function') {
          cardComp.onEnter = triggerLiveCardOpen;
          cardComp.onMenu = triggerLiveCardMenu;
          cardComp.create();
          if (typeof cardComp.render === 'function') {
            var $r = $(cardComp.render(true));
            if ($r.length) {
              return bindLiveCardDom($r);
            }
          }
        }
      }
    } catch (eMk) {}
    try {
      if (typeof window.$ !== 'function') return null;
      var title = String(getCardTitle(cardObj) || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      var poster = cardObj.poster_path ? ('https://image.tmdb.org/t/p/w300' + cardObj.poster_path) : (cardObj.img || '');
      var imgHtml = poster ? ('<img class="card__img" src="' + poster + '" alt="">') : '';
      var $el = $(
        '<div class="card selector layer--visible layer--render">' +
          '<div class="card__view">' + imgHtml + '<div class="card__icons"><div class="card__icons-inner"></div></div></div>' +
          '<div class="card__title">' + title + '</div>' +
        '</div>'
      );
      return bindLiveCardDom($el);
    } catch (eFb) {
      return null;
    }
  }

  function bindLiveRowFocusScroll($card, $line) {
    try {
      if (!$card || !$card.length || !$line || !$line.length) return;
      if ($card.attr && $card.attr('data-ru-focus-scroll') === '1') return;
      if ($card.attr) $card.attr('data-ru-focus-scroll', '1');
      if (typeof $card.on !== 'function') return;
      $card.on('hover:focus', function () {
        try {
          var $allCards = $line.find('.card');
          var isFirst = $allCards.length > 0 && $allCards[0] === $card[0];
          var $scrollBody = $line.find('.scroll__body').first();
          var $scrollContent = $line.find('.scroll__content').first();
          var $scrollWrap = $line.find('.scroll').first();
          if (isFirst) {
            if ($scrollContent.length && $scrollContent[0]) $scrollContent[0].scrollLeft = 0;
            if ($scrollWrap.length && $scrollWrap[0]) $scrollWrap[0].scrollLeft = 0;
            if ($scrollBody.length && $scrollBody[0] && $scrollBody[0].style) {
              $scrollBody[0].style.transform = 'translate3d(0px, 0px, 0px)';
              $scrollBody[0].style.webkitTransform = 'translate3d(0px, 0px, 0px)';
            }
            return;
          }
          // Для остальных вставленных карточек: если левый край уехал за видимую область, подтягиваем скролл
          if ($card[0] && typeof $card[0].getBoundingClientRect === 'function') {
            var cRect = $card[0].getBoundingClientRect();
            var hostEl = ($scrollWrap.length && $scrollWrap[0]) || ($line[0] || null);
            if (hostEl && typeof hostEl.getBoundingClientRect === 'function') {
              var hRect = hostEl.getBoundingClientRect();
              if (cRect.left < hRect.left - 4) {
                var targetLeft = Math.max(0, ($card[0].offsetLeft || 0) - 24);
                if ($scrollContent.length && $scrollContent[0]) $scrollContent[0].scrollLeft = targetLeft;
                if ($scrollBody.length && $scrollBody[0] && $scrollBody[0].style && $scrollBody[0].style.transform && $scrollBody[0].style.transform !== 'none') {
                  $scrollBody[0].style.transform = 'translate3d(-' + targetLeft + 'px, 0px, 0px)';
                  $scrollBody[0].style.webkitTransform = 'translate3d(-' + targetLeft + 'px, 0px, 0px)';
                }
              }
            }
          }
        } catch (eFs) {}
      });
    } catch (eBfs) {}
  }

  function syncPersonalRowDom($line, freshList, rowFlagProp) {
    try {
      if (!$line || !$line.length) return;
      var $existingCards = $line.find('.card');
      // Определяем реальный родительский контейнер карточек (в Lampa это часто .items-cards внутри .scroll__body),
      // чтобы никогда не выдёргивать карточки из их родной flex-обёртки.
      var $container = ($existingCards.length && typeof $existingCards.first === 'function') ? $existingCards.first().parent() : null;
      if (!$container || !$container.length) $container = $line.find('.items-cards').first();
      if (!$container || !$container.length) $container = $line.find('.scroll__body').first();
      if (!$container || !$container.length) $container = $line.find('.items-line__body').first();
      if (!$container || !$container.length) return;

      var freshByKey = {};
      var freshKeys = [];
      for (var i = 0; i < freshList.length; i++) {
        var fk = getCardKey(freshList[i]);
        if (!fk || freshByKey[fk]) continue;
        freshByKey[fk] = freshList[i];
        freshKeys.push(fk);
      }

      var existingByKey = {};
      var existingOrder = [];
      var removedAny = false;
      $container.find('.card').each(function () {
        var el = this;
        var data = el.card_data || $(el).data('item');
        var k = data ? getCardKey(data) : '';
        if (!k || !freshByKey[k]) {
          $(el).remove();
          removedAny = true;
        } else {
          // Обновляем данные существующей карточки (актуальный торрент/прогресс после синхронизации)
          var updatedCopy = compactCard(freshByKey[k], freshByKey[k]._ru_torrent || null, false);
          if (updatedCopy) {
            if (rowFlagProp) updatedCopy[rowFlagProp] = true;
            el.card_data = updatedCopy;
            if (typeof $(el).data === 'function') $(el).data('item', updatedCopy);
          }
          existingByKey[k] = $(el);
          existingOrder.push(k);
        }
      });

      // Если состав и порядок карточек полностью совпадают — не трогаем DOM и не сбиваем горизонтальный Scroll Lampa
      var orderIdentical = !removedAny && existingOrder.length === freshKeys.length;
      if (orderIdentical) {
        for (var c = 0; c < freshKeys.length; c++) {
          if (existingOrder[c] !== freshKeys[c]) { orderIdentical = false; break; }
        }
      }

      var mutatedAny = removedAny;
      if (!orderIdentical) {
        // Перестраиваем порядок карточек внутри родного контейнера $container строго по freshKeys
        for (var j = freshKeys.length - 1; j >= 0; j--) {
          var key = freshKeys[j];
          if (existingByKey[key]) {
            $container.prepend(existingByKey[key]);
            bindLiveRowFocusScroll(existingByKey[key], $line);
            mutatedAny = true;
          } else {
            var copy = compactCard(freshByKey[key], freshByKey[key]._ru_torrent || null, false);
            if (copy) {
              if (rowFlagProp) copy[rowFlagProp] = true;
              var $newCard = buildLiveRowCardElement(copy);
              if ($newCard && $newCard.length) {
                $container.prepend($newCard);
                bindLiveRowFocusScroll($newCard, $line);
                mutatedAny = true;
              }
            }
          }
        }
      }
      if (typeof $line.toggle === 'function') {
        $line.toggle(freshKeys.length > 0);
      }
      if (mutatedAny && window.Lampa && Lampa.Layer && typeof Lampa.Layer.update === 'function') {
        try { Lampa.Layer.update(); } catch (eLy) {}
      }
    } catch (eSyncRow) {}
  }

  function refreshTopPersonalRowsInPlace() {
    var result = { foundWatching: false, foundFavorites: false, foundFriends: false };
    try {
      if (typeof window.$ !== 'function') return result;
      var $scope = $('.activity--active');
      if (!$scope.length) return result;
      $scope.find('.items-line').each(function () {
        var $line = $(this);
        var title = String($line.find('.items-line__title').first().text() || '').trim().toLowerCase();
        if (title === 'смотрю сейчас') {
          result.foundWatching = true;
          syncPersonalRowDom($line, getWatchingList(), '_ru_watching_row');
        } else if (title === 'избранное') {
          result.foundFavorites = true;
          syncPersonalRowDom($line, getFilteredSortedFavorites('all'), '_ru_favorite_row');
        } else if ((title === 'советуют друзья' || title === 'друзья рекомендуют') && typeof getFriendsRecsShelfCards === 'function') {
          result.foundFriends = true;
          syncPersonalRowDom($line, getFriendsRecsShelfCards(), '_ru_friend_rec_row');
        }
      });
    } catch (eTop) {
      logWarn('refreshTopPersonalRowsInPlace', eTop);
    }
    return result;
  }

  function updateAllPendingCardsInPlace() {
    try {
      var list = pendingInPlaceCards.slice();
      pendingInPlaceCards = [];
      for (var i = 0; i < list.length; i++) {
        updateCardInPlaceOnPage(list[i], 'return_from_card');
      }
      refreshTopPersonalRowsInPlace();
      if (typeof decorateVisibleCardBadges === 'function') {
        decorateVisibleCardBadges(false);
      }
      if (typeof patchVisibleTimelineBadges === 'function') {
        patchVisibleTimelineBadges();
      }
    } catch (e) {
      logWarn('updateAllPendingCardsInPlace', e);
    }
  }

  // v0.99.54: Синхронизация ревизии текущего экрана (main/category_full) при локальном действии с карточкой,
  // чтобы закрытие Lampa.Select и backToController('content') НЕ вызывали перезагрузку и сброс скролла.
  // На карточке фильма (full) не сбрасывает watchingRowDirty — при возврате на главную она обновится полностью.
  function markInPlaceListEditComplete() {
    try {
      var active = getActiveAct();
      if (active && (active.component === 'main' || (active.component === 'category_full' && active.source === PLUGIN_ID))) {
        active._ru_list_rev = listDataRev;
        watchingRowDirty = false;
      }
    } catch (e) {}
  }

  // v0.99.50: Гибрид 1+2 — обновление карточки прямо на месте без сброса скролла
  function updateCardInPlaceOnPage(card, action) {
    try {
      markInPlaceListEditComplete();
      if (!card || typeof window.$ !== 'function') {
        if (typeof backToController === 'function') backToController('content');
        return;
      }
      var targetKey = getCardKey(card);
      if (!targetKey) {
        if (typeof backToController === 'function') backToController('content');
        return;
      }
      var active = getActiveAct();
      var $scope = $('.activity--active');
      if (!$scope.length) $scope = $(document.body);
      var $matches = [];
      $scope.find('.card').each(function () {
        var el = this;
        var data = el.card_data || $(el).data('item');
        if (data && getCardKey(data) === targetKey) $matches.push($(el));
      });

      var isPersonalGrid = !!(active && active.component === 'category_full' && active.source === PLUGIN_ID && typeof isPersonalListGrid === 'function' && isPersonalListGrid(active));
      var removedFromPersonal = false;
      if (isPersonalGrid && active && active.url) {
        var u = String(active.url);
        if (u === 'watching' && !isCardWatching(card)) removedFromPersonal = true;
        else if ((u === 'favorites' || u === 'favorites_movie' || u === 'favorites_tv') && !isCardFavorite(card)) removedFromPersonal = true;
        else if ((u === 'watched' || u === 'watched_movie' || u === 'watched_tv') && !isCardWatched(card)) removedFromPersonal = true;
        else if (u === 'hidden' && !isCardHidden(card)) removedFromPersonal = true;
      }

      if (removedFromPersonal && $matches.length) {
        var $neighbor = null;
        for (var i = 0; i < $matches.length; i++) {
          var $c = $matches[i];
          if (!$neighbor) {
            var $nx = $c.next('.card');
            var $pr = $c.prev('.card');
            if ($nx.length) $neighbor = $nx;
            else if ($pr.length) $neighbor = $pr;
          }
          $c.remove();
        }
        if (!$scope.find('.card').length) {
          refreshCurrentGrid(active);
          return;
        }
        if ($neighbor && $neighbor.length) {
          try {
            if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.focus === 'function') {
              Lampa.Controller.focus($neighbor[0]);
            }
          } catch (eFoc) {}
        }
        if (typeof backToController === 'function') backToController('content');
        return;
      }

      var isHid = isCardHidden(card);
      var isWat = isCardWatched(card);
      var hideWat = getBool('hide_watched', true);
      for (var j = 0; j < $matches.length; j++) {
        var $cardEl = $matches[j];
        $cardEl.find('.ru-card-status-ribbon').remove();
        var $view = $cardEl.find('.card__view').first();
        if (isHid) {
          $cardEl.addClass('ru-card-dimmed');
          if ($view.length) $view.append('<div class="ru-card-status-ribbon ru-card-status-ribbon--hidden">🗑 Скрыто</div>');
        } else if (isWat && hideWat) {
          $cardEl.addClass('ru-card-dimmed');
          if ($view.length) $view.append('<div class="ru-card-status-ribbon ru-card-status-ribbon--watched">✓ Просмотрено</div>');
        } else {
          $cardEl.removeClass('ru-card-dimmed');
        }
      }

      if (action !== 'return_from_card' && typeof refreshTopPersonalRowsInPlace === 'function') {
        refreshTopPersonalRowsInPlace();
      }
      if (typeof decorateVisibleCardBadges === 'function') {
        decorateVisibleCardBadges(false);
      }
      if (action !== 'return_from_card' && typeof backToController === 'function') backToController('content');
    } catch (e) {
      logWarn('updateCardInPlaceOnPage', e);
    }
  }

  function closeSelectOnly() {
    try {
      if (Lampa.Select && typeof Lampa.Select.close === 'function') {
        Lampa.Select.close();
      }
    } catch (e) {}
  }

  function openWatchingCardMenu(card, listType) {
    if (typeof debugTrace === 'function') debugTrace('MENU', 'openWatchingCardMenu', { listType: listType, id: card && card.id, title: card && (card.title || card.name || '') });
    try {
      var isFavMode = listType === 'favorites';
      if (!window.Lampa || !Lampa.Select) {
        var effTor0 = (typeof getEffectiveTorrentForCard === 'function') ? getEffectiveTorrentForCard(card) : card._ru_torrent;
        if (!isFavMode && effTor0 && openSavedTorrent(effTor0, card)) return;
        openCardFullForced(card);
        return;
      }

      var effTorMenu = (typeof getEffectiveTorrentForCard === 'function') ? getEffectiveTorrentForCard(card) : card._ru_torrent;
        var hasTorrent = !isFavMode && !!effTorMenu;
      var items = [];

      if (isFavMode) {
        items.push({
          title: '▶ Лучший торрент (Play)',
          subtitle: 'Автоподбор лучшей раздачи по настройкам устройства',
          action: 'best_torrent',
          selected: true
        });
        items.push({
          title: '⬇ Скачать торрент',
          subtitle: 'Подобрать лучший торрент и открыть в торрент-клиенте',
          action: 'download_torrent'
        });
        items.push({
          title: 'Искать торренты',
          subtitle: 'Открыть весь список раздач вручную',
          action: 'search_torrents'
        });
        items.push({
          title: 'Открыть карточку фильма',
          subtitle: 'Описание, сезоны и раздачи',
          action: 'card'
        });
        var watchingNow = isCardWatching(card);
        items.push({
          title: watchingNow ? 'Убрать из «Смотрю сейчас»' : 'Добавить в «Смотрю сейчас»',
          subtitle: watchingNow ? 'Убрать с верхней полки' : 'Перенести на верхнюю полку',
          action: 'toggle_watching'
        });
        items.push({
          title: 'Отметить «Просмотрено»',
          subtitle: 'Переместить в просмотренное и скрыть с главной',
          action: 'watched'
        });
        items.push({
          title: 'Убрать из «Избранного»',
          subtitle: 'Удалить из списка избранного Торшера',
          action: 'remove_favorite'
        });
      } else {
        if (hasTorrent) {
          items.push({
            title: isCardTv(card) ? 'Продолжить серию' : 'Открыть торрент',
            subtitle: (effTorMenu && effTorMenu.Title) || 'Перейти к сохранённой раздаче',
            action: 'torrent',
            selected: true
          });
          if (isCardTv(card)) {
            items.push({
              title: 'Список серий торрента',
              subtitle: 'Открыть список файлов без автозапуска серии',
              action: 'torrent_list'
            });
          }
        } else {
          items.push({
            title: 'Открыть карточку фильма',
            subtitle: 'Описание, сезоны и раздачи',
            action: 'card',
            selected: true
          });
        }

        items.push({
          title: '⬇ Скачать торрент',
          subtitle: hasTorrent ? 'Скачать сохранённую раздачу в торрент-клиент' : 'Подобрать лучший торрент и скачать',
          action: 'download_torrent'
        });
        items.push({
          title: 'Отметить «Просмотрено»',
          subtitle: 'Убрать из «Смотрю сейчас» и скрыть с главной',
          action: 'watched'
        });

        items.push({
          title: 'Убрать из «Смотрю сейчас»',
          subtitle: 'Просто убрать с полки',
          action: 'remove'
        });

        if (hasTorrent) {
          if (typeof replaceBadDvTorrentForCard === 'function') {
            items.push({
              title: '⚠ Неверные цвета (DV) — заменить раздачу',
              subtitle: 'Добавить текущую раздачу в чёрный список и найти другую',
              action: 'replace_bad_dv'
            });
          }
          items.push({
            title: 'Открыть карточку фильма',
            subtitle: 'Описание, сезоны и другие раздачи',
            action: 'card'
          });
        }
      }

      var baseTitle = getCardTitle(card);
      var autoLabel = isFavMode ? 'лучший торрент' : (hasTorrent ? 'торрент' : 'карточка');
      var useTimer = !(typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) && getBool('auto_torrent_timer', true);
      var countdown = null;
      var detachCancel = function () {};

      Lampa.Select.show({
        title: useTimer ? (baseTitle + ' (' + autoLabel + ' через 5с)') : baseTitle,
        items: items,
        _ru_custom_select: true,
        onSelect: function (item) {
          if (countdown) countdown.stop();
          detachCancel();

          if (item.action === 'torrent') {
            var ong = getOngoingNewEpisodeState(card);
            if (ong && ong.hasNew) {
              noty('Торшер: ' + ong.label + ' — ищу обновлённый торрент…');
              runBestTorrentSearch(card, ong.season, 'watch', {
                minEpisode: ong.nextEp,
                autoPlayEpisodeNum: ong.nextEp,
                autoPlaySeason: ong.season
              });
            } else if (!openSavedTorrent(effTorMenu, card, { autoPlayEpisode: true })) {
              openCardFullForced(card);
            }
          } else if (item.action === 'replace_bad_dv' && typeof replaceBadDvTorrentForCard === 'function') {
            replaceBadDvTorrentForCard(card);
          } else if (item.action === 'torrent_list') {
            if (!openSavedTorrent(effTorMenu, card, { autoPlayEpisode: false })) openCardFullForced(card);
          } else if (item.action === 'best_torrent') {
            launchBestTorrentFlow(card, 'watch');
          } else if (item.action === 'download_torrent') {
            closeSelectOnly();
            if (hasTorrent && effTorMenu && typeof downloadTorrentItem === 'function') {
              downloadTorrentItem(effTorMenu, card, 'app');
            } else if (typeof launchBestTorrentFlow === 'function') {
              launchBestTorrentFlow(card, 'download');
            }
          } else if (item.action === 'search_torrents') {
            openTorrentSearchForCard(card);
          } else if (item.action === 'toggle_watching') {
            toggleWatching(card);
            markInPlaceListEditComplete();
            closeSelectOnly();
            setTimeout(function () { updateCardInPlaceOnPage(card, 'toggle_watching'); }, 40);
          } else if (item.action === 'watched') {
            toggleWatched(card);
            markInPlaceListEditComplete();
            closeSelectOnly();
            setTimeout(function () { updateCardInPlaceOnPage(card, 'toggle_watched'); }, 40);
          } else if (item.action === 'remove') {
            removeFromWatching(card);
            markInPlaceListEditComplete();
            noty('Убрано из «Смотрю сейчас»: ' + baseTitle);
            closeSelectOnly();
            setTimeout(function () { updateCardInPlaceOnPage(card, 'remove_watching'); }, 40);
          } else if (item.action === 'remove_favorite') {
            removeFromFavorites(card);
            markInPlaceListEditComplete();
            noty('Убрано из избранного: ' + baseTitle);
            closeSelectOnly();
            setTimeout(function () { updateCardInPlaceOnPage(card, 'remove_favorite'); }, 40);
          } else if (item.action === 'card') {
            openCardFullForced(card);
          }
        },
        onBack: function () {
          if (countdown) countdown.stop();
          detachCancel();
          backToController('content');
        }
      });

      if (useTimer) {
        countdown = createCountdown(
          5,
          function (left) {
            if (typeof window.$ === 'function') {
              $('.selectbox__title').text(baseTitle + ' (' + autoLabel + ' через ' + left + 'с)');
            }
          },
          function () {
            detachCancel();
            closeSelectOnly();
            if (isFavMode) {
              launchBestTorrentFlow(card, 'watch');
            } else if (hasTorrent) {
              var ongT = getOngoingNewEpisodeState(card);
              if (ongT && ongT.hasNew) {
                noty('Торшер: ' + ongT.label + ' — ищу обновлённый торрент…');
                runBestTorrentSearch(card, ongT.season, 'watch', {
                  minEpisode: ongT.nextEp,
                  autoPlayEpisodeNum: ongT.nextEp,
                  autoPlaySeason: ongT.season
                });
              } else {
                var effAutoTor = (typeof getEffectiveTorrentForCard === 'function') ? getEffectiveTorrentForCard(card) : card._ru_torrent;
                if (effAutoTor && (typeof doesTorrentMatchDevicePreset !== 'function' || doesTorrentMatchDevicePreset(effAutoTor, card))) {
                  if (!openSavedTorrent(effAutoTor, card, { autoPlayEpisode: true, autoMatched: true })) {
                    openCardFullForced(card);
                  }
                } else {
                  launchBestTorrentFlow(card, 'watch');
                }
              }
            } else {
              openCardFullForced(card);
            }
          },
          function () {
            return typeof window.$ !== 'function' || $('.selectbox').length > 0;
          },
          function () {
            detachCancel();
          }
        );

        setTimeout(function () {
          if (typeof window.$ === 'function') {
            var $box = $('.selectbox').last();
            detachCancel = attachCountdownCancel($box, function () {
              if (countdown) countdown.stop();
              $('.selectbox__title').text(baseTitle);
            });
          }
        }, 30);
      }
    } catch (e) {
      logWarn('openWatchingCardMenu', e);
      openCardFullForced(card);
    }
  }

  function extractCardFromElement(el) {
    if (!el) return null;
    try {
      var data = el.card_data || (typeof window.$ === 'function' ? $(el).data('item') : null);
      if (data && (data.title || data.name || data.original_title || data.original_name || data.id)) {
        return data;
      }
      if (typeof window.$ === 'function') {
        var titleText = $(el).find('.card__title').first().text().trim();
        if (titleText) return { title: titleText };
      }
    } catch (e) {}
    return null;
  }

  function findClosestCard(target) {
    if (!target) return null;
    if (typeof target.closest === 'function') return target.closest('.card');
    var node = target;
    while (node && node.nodeType === 1) {
      if (node.classList && node.classList.contains('card')) return node;
      node = node.parentElement;
    }
    return null;
  }

  function hookCardTouchTracking() {
    try {
      if (document._ruCardTouchTracked) return;
      document._ruCardTouchTracked = true;

      // Пассивные нативные слушатели не блокируют аппаратный скролл в Android/HarmonyOS WebView
      if (typeof document.addEventListener === 'function') {
        var recordPointerCard = function (e) {
          var cardEl = findClosestCard(e && e.target);
          if (cardEl) {
            var nowTs = Date.now();
            lastPointerCardEl = cardEl;
            lastPointerCardAt = nowTs;
            lastTouchedCardEl = cardEl;
            lastTouchedAt = nowTs;
          }
        };

        var touchSafetyTimer = null;
        var scrollClassTimer = null;
        var markScrollingActivity = function () {
          lastScrollAt = Date.now();
          try {
            if (document && document.body && document.body.classList && !document.body.classList.contains('ru-scrolling')) {
              document.body.classList.add('ru-scrolling');
            }
            if (scrollClassTimer) clearTimeout(scrollClassTimer);
            scrollClassTimer = setTimeout(function () {
              scrollClassTimer = null;
              try {
                if (!isUserTouching && document && document.body && document.body.classList) {
                  document.body.classList.remove('ru-scrolling');
                }
              } catch (eSc) {}
            }, 950);
          } catch (eMs) {}
        };

        document.addEventListener('touchstart', function (e) {
          isUserTouching = true;
          lastScrollAt = Date.now();
          if (touchSafetyTimer) clearTimeout(touchSafetyTimer);
          touchSafetyTimer = setTimeout(function () {
            touchSafetyTimer = null;
            isUserTouching = false;
          }, 3500);
          recordPointerCard(e);
          var t = e && e.target;
          if (t && typeof t.closest === 'function' && !t.closest('.card')) {
            var torEl = t.closest('.torrent-item');
            if (torEl) lastFocusedTorrentEl = torEl;
          }
        }, { passive: true, capture: true });

        var endTouch = function () {
          isUserTouching = false;
          if (touchSafetyTimer) { clearTimeout(touchSafetyTimer); touchSafetyTimer = null; }
          markScrollingActivity();
          if (renderQueue.length) {
            setTimeout(function () {
              if (renderQueue.length) scheduleRenderPump();
            }, 1050);
          }
        };
        document.addEventListener('touchend', endTouch, { passive: true });
        document.addEventListener('touchcancel', endTouch, { passive: true });

        document.addEventListener('pointerdown', recordPointerCard, { passive: true, capture: true });
        document.addEventListener('mousedown', recordPointerCard, { passive: true, capture: true });
        document.addEventListener('contextmenu', recordPointerCard, { passive: true, capture: true });

        document.addEventListener('touchmove', markScrollingActivity, { passive: true, capture: true });
        document.addEventListener('wheel', markScrollingActivity, { passive: true, capture: true });
        document.addEventListener('scroll', markScrollingActivity, { passive: true, capture: true });

      }

      // Для пульта ТВ — минимальный обработчик без непассивных touchstart на document
      if (typeof window.$ === 'function') {
        $(document).on('hover:focus hover:long', '.card', function () {
          lastTouchedCardEl = this;
          lastTouchedAt = Date.now();
        });
        $(document).on('hover:focus hover:long click mousedown pointerdown contextmenu', '.torrent-item', function () {
          lastFocusedTorrentEl = this;
        });
      }
    } catch (e) {
      logWarn('hookCardTouchTracking', e);
    }
  }

  function isCardContextMenu(params) {
    if (!params || !Array.isArray(params.items)) return false;
    for (var i = 0; i < params.items.length; i++) {
      var it = params.items[i];
      if (!it) continue;
      if (it.where === 'book' || it.where === 'like' || it.where === 'wath' || it.where === 'history') {
        return true;
      }
    }
    return false;
  }

  function findFocusedCard(active) {
    try {
      var nowTs = Date.now();
      var isPointerFresh = !!(lastPointerCardEl && (nowTs - lastPointerCardAt) < 4000 && (typeof document === 'undefined' || !document.body || document.body.contains(lastPointerCardEl)));
      var isTouchFresh = (nowTs - lastTouchedAt) < 3500;
      if (typeof window.$ !== 'function') {
        if (isPointerFresh) return extractCardFromElement(lastPointerCardEl);
        return (isTouchFresh && lastTouchedCardEl) ? extractCardFromElement(lastTouchedCardEl) : null;
      }

      if (isPersonalListGrid(active)) {
        var $render = active.activity && typeof active.activity.render === 'function'
          ? active.activity.render()
          : null;
        if ($render && $render.length) {
          var $target = isPointerFresh ? $(lastPointerCardEl) : $render.find('.card.focus').first();
          if (!$target.length) $target = $render.find('.card.focus').first();
          if (!$target.length && isTouchFresh && lastTouchedCardEl) {
            $target = $(lastTouchedCardEl);
          }
          if ($target.length) {
            var directData = extractCardFromElement($target[0]);
            if (directData && directData.id) return directData;
            var $cards = $render.find('.card');
            var idx = $cards.index($target);
            var list = active.url === 'watching'
              ? getWatchingList()
              : (active.url === 'favorites'
                ? getFilteredSortedFavorites('all')
                : (active.url === 'favorites_movie'
                  ? getFilteredSortedFavorites('movie')
                  : (active.url === 'favorites_tv'
                    ? getFilteredSortedFavorites('tv')
                    : (active.url === 'hidden'
                      ? getFilteredSortedList('hidden', 'all')
                      : (active.url === 'hidden_movie'
                        ? getFilteredSortedList('hidden', 'movie')
                        : (active.url === 'hidden_tv'
                          ? getFilteredSortedList('hidden', 'tv')
                          : (active.url === 'watched_movie'
                            ? getFilteredSortedList('watched', 'movie')
                            : (active.url === 'watched_tv'
                              ? getFilteredSortedList('watched', 'tv')
                              : getFilteredSortedList('watched', 'all')))))))));
            if (idx >= 0 && idx < list.length) return list[idx];
          }
        }
      }

      if (isPointerFresh) {
        var pointerData = extractCardFromElement(lastPointerCardEl);
        if (pointerData) return pointerData;
      }

      var $focused = $('.activity--active .card.focus:not(.hide)').first(); if (!$focused.length) $focused = $('.card.focus:not(.hide)').first();
      if ($focused.length) {
        var focusedData = extractCardFromElement($focused[0]);
        if (focusedData) return focusedData;
      }

      if (isTouchFresh && lastTouchedCardEl) {
        return extractCardFromElement(lastTouchedCardEl);
      }
    } catch (e) {
      logWarn('findFocusedCard', e);
    }
    return null;
  }

