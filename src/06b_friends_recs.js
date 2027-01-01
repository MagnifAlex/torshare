  // =========================================================================
  // МОДУЛЬ 06b: ДРУЗЬЯ, ГРУППЫ (КИНОКЛУБЫ), РЕКОМЕНДАЦИИ И ВХОД ПО ЛОГИНУ (v8)
  // =========================================================================

  var friendsStateCache = null;
  var friendsStateLoadedForAcc = '';
  var friendsLastFetchAt = 0;
  var friendsFetchInFlight = false;
  var friendsPopupShownKeys = {};
  var friendsActiveFilter = null; // { type: 'user'|'group', id: '...', title: '...' } | null

  var REC_MOOD_TAGS = [
    { label: 'Без комментария', tag: '' },
    { label: '🔥 Огонь, обязательно посмотри', tag: '🔥 Огонь' },
    { label: '🍿 Отлично на вечер', tag: '🍿 На вечер' },
    { label: '😂 Посмеяться', tag: '😂 Посмеяться' },
    { label: '🤯 Взрыв мозга', tag: '🤯 Взрыв мозга' },
    { label: '❤️ Душевное кино', tag: '❤️ Душевное' },
    { label: '✍️ Написать свой комментарий…', tag: '__custom__' }
  ];

  function getActiveAuthToken(acc) {
    var a = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!a) return '';
    return String(a.token || a.key || '').trim();
  }

  function isSocialConfigured(acc) {
    var a = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!a) return false;
    var srv = typeof getEffectiveServerUrl === 'function' ? getEffectiveServerUrl(a) : '';
    var tok = getActiveAuthToken(a);
    return !!(srv && tok);
  }

  function friendsApiRequest(method, apiPath, bodyObj, cb, accOverride) {
    try {
      var acc = accOverride || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
      var srv = acc && typeof getEffectiveServerUrl === 'function' ? getEffectiveServerUrl(acc) : '';
      if (!srv) {
        if (cb) cb(new Error('no_server'), 0, null);
        return;
      }
      var tok = getActiveAuthToken(acc);
      var xhr = new XMLHttpRequest();
      xhr.open(method, srv + apiPath, true);
      xhr.timeout = 8000;
      if (tok) {
        if (tok.indexOf('tdt_') === 0) {
          xhr.setRequestHeader('Authorization', 'Bearer ' + tok);
        } else {
          xhr.setRequestHeader('X-Torsher-Key', tok);
        }
      }
      if (bodyObj !== null && bodyObj !== undefined) {
        xhr.setRequestHeader('Content-Type', 'application/json');
      }
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var parsed = null;
        try {
          if (xhr.responseText) parsed = JSON.parse(xhr.responseText);
        } catch (e) {
          logSilentError('friends:jsonParse', e);
        }
        if (cb) cb(null, xhr.status, parsed);
      };
      xhr.onerror = function () { if (cb) cb(new Error('network'), 0, null); };
      xhr.ontimeout = function () { if (cb) cb(new Error('timeout'), 0, null); };
      xhr.send(bodyObj !== null && bodyObj !== undefined ? JSON.stringify(bodyObj) : null);
    } catch (e) {
      if (cb) cb(e, 0, null);
    }
  }

  function getDefaultFriendsCache() {
    return {
      me: null,
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      blocked: [],
      groups: [],
      groupInvites: [],
      counts: { incomingFriends: 0, incomingGroups: 0, newRecs: 0, totalBadge: 0 },
      shelf: [],
      unread: [],
      sent: [],
      updatedAt: 0
    };
  }

  function getFriendsStorageKey(accId) {
    return PLUGIN_ID + '_friends_v1_' + String(accId || 'default');
  }

  function loadFriendsCacheForActive() {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    var accId = acc ? acc.id : 'default';
    if (friendsStateCache && friendsStateLoadedForAcc === accId) return friendsStateCache;
    friendsStateLoadedForAcc = accId;
    var def = getDefaultFriendsCache();
    try {
      var raw = Lampa.Storage.get(getFriendsStorageKey(accId), null);
      if (raw && typeof raw === 'object') {
        friendsStateCache = Object.assign(def, raw);
        return friendsStateCache;
      }
    } catch (e) {
      logSilentError('friends:cacheLoad', e);
    }
    friendsStateCache = def;
    return friendsStateCache;
  }

  function saveFriendsCacheForActive() {
    try {
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      var accId = acc ? acc.id : 'default';
      if (friendsStateCache) {
        safeStorageSet(getFriendsStorageKey(accId), friendsStateCache);
      }
    } catch (e) {
      logSilentError('friends:cacheSave', e);
    }
  }

  function getRecRecommenderBadgeText(entry) {
    if (!entry || !Array.isArray(entry.recommenders) || !entry.recommenders.length) return '';
    var first = entry.recommenders[0];
    var nm = first.name || first.login || 'Друг';
    if (entry.recommenders.length > 1) {
      return nm + ' +' + (entry.recommenders.length - 1);
    }
    return nm;
  }

  function getFriendsRecsShelfCards(filterOpts) {
    var st = loadFriendsCacheForActive();
    var srvShelf = Array.isArray(st.shelf) ? st.shelf : [];
    var locShelf = (typeof getLocalRecEntriesForActive === 'function') ? getLocalRecEntriesForActive() : [];
    var shelf = srvShelf.slice();
    var seenCk = {};
    for (var si = 0; si < shelf.length; si++) { if (shelf[si] && shelf[si].cardKey) seenCk[shelf[si].cardKey] = shelf[si]; }
    for (var li = 0; li < locShelf.length; li++) {
      var le = locShelf[li];
      if (!le || !le.cardKey) continue;
      if (seenCk[le.cardKey]) {
        seenCk[le.cardKey].recommenders = (seenCk[le.cardKey].recommenders || []).concat(le.recommenders || []);
        if (le.hasNew) seenCk[le.cardKey].hasNew = true;
      } else {
        shelf.push(le);
      }
    }
    if (!shelf.length) return [];

    var f = filterOpts || null;
    var watchedMap = getWatchedMap();
    var hiddenMap = getHiddenMap();
    var out = [];

    for (var i = 0; i < shelf.length; i++) {
      var entry = shelf[i];
      if (!entry || !entry.card) continue;
      if (f && f.type === 'user') {
        var hasU = (entry.recommenders || []).some(function (r) { return r.userId === f.id; });
        if (!hasU) continue;
      } else if (f && f.type === 'group') {
        var hasG = (entry.recommenders || []).some(function (r) { return r.groupId === f.id; });
        if (!hasG) continue;
      }
      var copy = compactCard(entry.card, null, false);
      if (!copy) continue;
      var ck = getCardKey(copy);
      if (ck && (watchedMap[ck] || hiddenMap[ck])) continue;
      copy._ru_friends_rec_row = true;
      copy._ru_rec_badge = getRecRecommenderBadgeText(entry);
      copy._ru_rec_recommenders = entry.recommenders || [];
      copy._ru_rec_has_new = !!entry.hasNew;
      out.push(copy);
    }
    return out;
  }

  function findRecEntryForCard(card) {
    var ck = getCardKey(card);
    if (!ck) return null;
    var st = loadFriendsCacheForActive();
    var shelf = Array.isArray(st.shelf) ? st.shelf : [];
    for (var i = 0; i < shelf.length; i++) {
      if (shelf[i] && shelf[i].cardKey === ck) return shelf[i];
    }
    if (typeof getLocalRecEntriesForActive === 'function') {
      var locArr = getLocalRecEntriesForActive();
      for (var j = 0; j < locArr.length; j++) {
        if (locArr[j] && locArr[j].cardKey === ck) return locArr[j];
      }
    }
    return null;
  }

  function shouldShowFriendsRecsRow() {
    if (!getBool('show_friends_recs', true)) return false;
    return getFriendsRecsShelfCards().length > 0;
  }

  function resetFriendsStateOnSwitch() {
    friendsStateCache = null;
    friendsStateLoadedForAcc = '';
    friendsFetchInFlight = false;
    friendsLastFetchAt = 0;
    friendsPopupShownKeys = {};
    friendsActiveFilter = null;
    knownIncomingRecKeys = {};
  }

  function makeFriendsRecsPart() {
    return function (call) {
      registerCustomApiSource();
      var list = getFriendsRecsShelfCards();
      var shelfTitle = (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) ? 'Советы от семьи' : 'Друзья рекомендуют';
      call({
        title: shelfTitle,
        url: 'friends_recs',
        source: PLUGIN_ID,
        results: list,
        page: 1,
        total_pages: 1
      });
    };
  }

  var knownIncomingRecKeys = {};
  var recStatusSyncTimers = {};

  function rememberIncomingRecKey(ck) {
    if (ck) knownIncomingRecKeys[String(ck)] = true;
  }

  function isKnownIncomingRecCard(card) {
    var ck = getCardKey(card);
    if (!ck) return false;
    if (knownIncomingRecKeys[ck]) return true;
    try {
      var st = loadFriendsCacheForActive();
      var all = (Array.isArray(st.shelf) ? st.shelf : []).concat(Array.isArray(st.unread) ? st.unread : []);
      for (var i = 0; i < all.length; i++) {
        if (all[i] && all[i].cardKey === ck) { knownIncomingRecKeys[ck] = true; return true; }
      }
      if (typeof getLocalRecsStore === 'function') {
        var me = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
        var loc = getLocalRecsStore();
        for (var j = 0; j < loc.length; j++) {
          if (loc[j] && loc[j].cardKey === ck && (!me || loc[j].toId === me.id)) {
            knownIncomingRecKeys[ck] = true;
            return true;
          }
        }
      }
    } catch (e) {}
    return false;
  }

  function computeRecStatusFromLocalLists(card) {
    if (!card) return 'removed';
    if (typeof isCardWatched === 'function' && isCardWatched(card)) return 'watched';
    if (typeof isCardHidden === 'function' && isCardHidden(card)) return 'dismiss';
    if (typeof isCardWatching === 'function' && isCardWatching(card)) return 'watching';
    if (typeof isCardFavorite === 'function' && isCardFavorite(card)) return 'favorite';
    return 'removed';
  }

  function syncRecStatusFromLists(card) {
    try {
      var ck = getCardKey(card);
      if (!ck || !isKnownIncomingRecCard(card)) return;
      if (recStatusSyncTimers[ck]) clearTimeout(recStatusSyncTimers[ck]);
      recStatusSyncTimers[ck] = setTimeout(function () {
        delete recStatusSyncTimers[ck];
        var nextAction = computeRecStatusFromLocalLists(card);
        notifyRecConsumed(card, nextAction);
      }, 90);
    } catch (e) {}
  }

  function notifyRecConsumed(card, action) {
    rememberIncomingRecKey(getCardKey(card));
    try {
      var ck = getCardKey(card);
      if (!ck) return;
      var localChanged = (typeof consumeLocalRecForActive === 'function') ? consumeLocalRecForActive(ck, action) : false;
      if (localChanged) {
        if (action !== 'save') listDataRev += 1;
        updateHeaderFriendsBadge();
        if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
      }
      var st = loadFriendsCacheForActive();
      var prevLen = Array.isArray(st.shelf) ? st.shelf.length : 0;
      if (!prevLen) return;
      var matched = st.shelf.some(function (e) { return e && e.cardKey === ck; });
      if (!matched) return;

      if (action !== 'save') {
        st.shelf = st.shelf.filter(function (e) { return !e || e.cardKey !== ck; });
      } else {
        st.shelf.forEach(function (e) { if (e && e.cardKey === ck) e.hasNew = false; });
      }
      st.unread = (st.unread || []).filter(function (e) { return !e || e.cardKey !== ck; });
      if (st.counts) {
        st.counts.newRecs = st.unread.length;
        st.counts.totalBadge = (st.counts.incomingFriends || 0) + (st.counts.incomingGroups || 0) + st.counts.newRecs;
      }
      saveFriendsCacheForActive();
      if (action !== 'save') {
        listDataRev += 1;
      }
      updateHeaderFriendsBadge();
      if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();

      if (isSocialConfigured()) {
        friendsApiRequest('POST', '/api/recs/action', { cardKey: ck, action: action }, function () {});
      }
    } catch (e) {
      logWarn('notifyRecConsumed', e);
    }
  }

  function refreshFriendsAndRecs(opts) {
    opts = opts || {};
    if (!isSocialConfigured()) {
      updateHeaderFriendsBadge();
      return;
    }
    var now = Date.now();
    if (!opts.force && friendsFetchInFlight) return;
    if (!opts.force && friendsLastFetchAt && (now - friendsLastFetchAt < (opts.minIntervalMs || 25000))) {
      updateHeaderFriendsBadge();
      return;
    }
    friendsFetchInFlight = true;
    friendsLastFetchAt = now;

    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    var requestedAccId = acc ? acc.id : '';
    var prevShelfSig = getFriendsRecsShelfCards().map(function (c) { return getCardKey(c); }).join(',');

    friendsApiRequest('GET', '/api/friends', null, function (err1, status1, data1) {
      var curNow1 = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      if (!curNow1 || curNow1.id !== requestedAccId) {
        friendsFetchInFlight = false;
        return;
      }
      if (err1 || status1 !== 200 || !data1 || !data1.ok) {
        friendsFetchInFlight = false;
        if (opts.onDone) opts.onDone(false);
        return;
      }
      var st = loadFriendsCacheForActive();
      st.me = data1.me || st.me;
      st.friends = Array.isArray(data1.friends) ? data1.friends : [];
      st.incomingRequests = Array.isArray(data1.incomingRequests) ? data1.incomingRequests : [];
      st.outgoingRequests = Array.isArray(data1.outgoingRequests) ? data1.outgoingRequests : [];
      st.blocked = Array.isArray(data1.blocked) ? data1.blocked : [];
      st.groups = Array.isArray(data1.groups) ? data1.groups : [];
      st.groupInvites = Array.isArray(data1.groupInvites) ? data1.groupInvites : [];
      st.counts = data1.counts || st.counts;

      if (st.me && acc) {
        var metaPatch = {};
        if (st.me.login && acc.login !== st.me.login) { metaPatch.login = st.me.login; metaPatch.userId = st.me.id; }
        if (typeof st.me.isKids === 'boolean' && acc.isKids !== st.me.isKids) metaPatch.isKids = st.me.isKids;
        if (st.me.kidsAge && acc.kidsAge !== st.me.kidsAge) metaPatch.kidsAge = st.me.kidsAge;
        if (st.me.kidsAvatar && acc.kidsAvatar !== st.me.kidsAvatar) metaPatch.kidsAvatar = st.me.kidsAvatar;
        if (st.me.kidsColor && acc.kidsColor !== st.me.kidsColor) metaPatch.kidsColor = st.me.kidsColor;
        if (st.me.color && /^#[0-9a-fA-F]{6}$/.test(st.me.color) && !acc.isKids && acc.color !== st.me.color) metaPatch.color = st.me.color;
        if (st.me.avatar && /^[a-z0-9_]{2,32}(:glasses)?$/.test(st.me.avatar) && !acc.isKids && (acc.avatar || 'torsher') !== st.me.avatar) metaPatch.avatar = st.me.avatar;
        if (typeof st.me.pinHash === 'string' && acc.pinHash !== st.me.pinHash) metaPatch.pinHash = st.me.pinHash;
        if (Object.keys(metaPatch).length) {
          updateAccountRecord(acc.id, metaPatch);
          if (typeof updateHeaderAccountIcon === 'function') updateHeaderAccountIcon();
        }
      }

      friendsApiRequest('GET', '/api/recs/inbox', null, function (err2, status2, data2) {
        friendsFetchInFlight = false;
        var curNow2 = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
        if (!curNow2 || curNow2.id !== requestedAccId) return;
        if (!err2 && status2 === 200 && data2 && data2.ok) {
          st.shelf = Array.isArray(data2.shelf) ? data2.shelf : [];
          st.unread = Array.isArray(data2.unread) ? data2.unread : [];
          st.sent = Array.isArray(data2.sent) ? data2.sent : [];
          st.updatedAt = Date.now();
          if (st.counts) {
            st.counts.newRecs = st.unread.length;
            st.counts.totalBadge = (st.counts.incomingFriends || 0) + (st.counts.incomingGroups || 0) + st.counts.newRecs;
          }
          try {
            var allR = (Array.isArray(recData.shelf) ? recData.shelf : []).concat(Array.isArray(recData.unread) ? recData.unread : []);
            for (var rk = 0; rk < allR.length; rk++) { if (allR[rk] && allR[rk].cardKey) rememberIncomingRecKey(allR[rk].cardKey); }
          } catch (eRk) {}
          saveFriendsCacheForActive();

          var nextShelfSig = getFriendsRecsShelfCards().map(function (c) { return getCardKey(c); }).join(',');
          if (nextShelfSig !== prevShelfSig) {
            listDataRev += 1;
            watchingRowDirty = true;
            var active = getActiveAct();
            if (active && active.component === 'main' && !isBlockingOverlayActive()) {
              watchingRowDirty = false;
              if (typeof refreshTopPersonalRowsInPlace === 'function') {
                refreshTopPersonalRowsInPlace();
              }
            }
          }
        } else {
          saveFriendsCacheForActive();
        }

        updateHeaderFriendsBadge();
        if (typeof scheduleMenuBadgeUpdate === 'function') scheduleMenuBadgeUpdate();
        if (opts.allowPopup) maybeShowStartupRecsPopup();
        if (opts.onDone) opts.onDone(true);
      }, acc);
    }, acc);
  }

  // --- Единый вход по ключу (v8.2 — без пароля, с выдачей отзывного токена устройства) ---
  function openLoginByKeyFlow(acc, onDone) {
    var targetAcc = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!targetAcc) return;
    var srv = getEffectiveServerUrl(targetAcc);
    if (!srv) {
      noty('Сначала укажите адрес сервера синхронизации');
      openSyncServerInput(function (newUrl) {
        if (newUrl) openLoginByKeyFlow(getActiveAccount(), onDone);
        else if (typeof onDone === 'function') onDone(false);
      }, function () {
        if (typeof onDone === 'function') onDone(false);
      });
      return;
    }
    promptTextValue('Ключ доступа (например: TR-7K9M-4P2X)', targetAcc.key || '', function (keyVal) {
      var cleanKey = String(keyVal || '').trim();
      if (!cleanKey) { if (typeof onDone === 'function') onDone(false); return; }
      noty('Выполняю вход по ключу…');
      var devName = 'Lampa';
      try {
        if (window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function') {
          if (Lampa.Platform.is('android')) devName = 'Lampa Android';
          else if (Lampa.Platform.is('tizen')) devName = 'Lampa Samsung TV';
          else if (Lampa.Platform.is('webos')) devName = 'Lampa LG TV';
          else devName = 'Lampa Browser';
        }
      } catch (e) {}

      friendsApiRequest('POST', '/api/auth/login-key', {
        key: cleanKey,
        deviceName: devName
      }, function (err, status, data) {
        if (err || status !== 200 || !data || !data.ok || !data.token) {
          if (status === 429) noty('Слишком много попыток входа. Попробуйте позже');
          else if (status === 403) noty('Аккаунт заблокирован администратором');
          else noty('Неверный ключ доступа');
          if (typeof onDone === 'function') onDone(false);
          return;
        }
        var u = data.user || {};
        var patch = {
          token: data.token,
          key: cleanKey,
          login: u.login || targetAcc.login || '',
          userId: u.id || '',
          dirty: true
        };
        if (u.name) patch.name = u.name;
        if (typeof u.isKids === 'boolean') patch.isKids = u.isKids;
        if (u.kidsAge) patch.kidsAge = u.kidsAge;
        if (u.kidsAvatar) patch.kidsAvatar = u.kidsAvatar;
        if (u.avatar && /^[a-z0-9_]{2,32}(:glasses)?$/.test(u.avatar)) patch.avatar = u.avatar;
        if (u.kidsColor) patch.kidsColor = u.kidsColor;
        else if (patch.isKids && typeof pickDistinctProfileColor === 'function') patch.kidsColor = pickDistinctProfileColor(getAccountsList(), true);
        if (patch.isKids && patch.kidsColor) patch.color = patch.kidsColor;
        else if (u.color && /^#[0-9a-fA-F]{6}$/.test(u.color)) patch.color = u.color;
        if (typeof u.pinHash === 'string') patch.pinHash = u.pinHash;

        var isFreshDeviceLogin = !Number(targetAcc.lastSyncAt || 0);
        if (isFreshDeviceLogin) {
          try { Lampa.Storage.set(PLUGIN_ID + '_settings_updated_at', '0'); } catch (eSt0) {}
        }
        updateAccountRecord(targetAcc.id, patch);
        updateHeaderAccountIcon();
        if (typeof addLeftMenuButtons === 'function') addLeftMenuButtons();
        noty('Вход выполнен: ' + (patch.name || '@' + patch.login));
        syncAllAccounts({ reason: 'login', manual: true });
        refreshFriendsAndRecs({ force: true, allowPopup: true });
        if (typeof syncLinkedProfilesToServer === 'function') {
          setTimeout(function () { syncLinkedProfilesToServer(); }, 600);
        }
        var linkedList = (!patch.isKids && Array.isArray(data.linkedProfiles)) ? data.linkedProfiles : [];
        if (linkedList.length && typeof promptClaimLinkedProfiles === 'function') {
          var updatedAcc = getAccountsList().filter(function (x) { return x.id === targetAcc.id; })[0] || targetAcc;
          setTimeout(function () { promptClaimLinkedProfiles(updatedAcc, linkedList, onDone); }, 500);
        } else if (patch.isKids && typeof maybeOfferAdultPinSetup === 'function') {
          setTimeout(function () { maybeOfferAdultPinSetup(function () { if (typeof onDone === 'function') onDone(true); }); }, 600);
        } else if (typeof getAccountsList === 'function' && getAccountsList().length >= 2 && typeof promptLinkNewProfileAsFriend === 'function') {
          setTimeout(function () { promptLinkNewProfileAsFriend(patch.name || targetAcc.name); if (typeof onDone === 'function') onDone(true); }, 700);
        } else if (typeof onDone === 'function') {
          onDone(true);
        }
      }, targetAcc);
    });
  }

  // --- v0.99.30: Одноразовый 6-значный код входа на ТВ ---
  function openIssueTvCodeModal(acc) {
    var targetAcc = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!targetAcc) return;
    var srv = getEffectiveServerUrl(targetAcc);
    var tok = String((targetAcc.token || targetAcc.key) || '').trim();
    if (!srv || !tok) {
      noty('Сначала войдите в сетевой аккаунт на этом устройстве');
      return;
    }
    noty('Создаю одноразовый код для ТВ…');
    friendsApiRequest('POST', '/api/auth/tv-code', {}, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok || !data.code) {
        if (status === 401) noty('Сессия устарела — войдите в аккаунт заново');
        else if (status === 429) noty('Слишком много запросов. Попробуйте через минуту');
        else noty('Не удалось создать код (проверьте связь с сервером)');
        return;
      }
      var codeStr = String(data.code);
      var pretty = codeStr.slice(0, 3) + ' ' + codeStr.slice(3);
      if (typeof copyTextToClipboardSafe === 'function') copyTextToClipboardSafe(codeStr);
      if (window.Lampa && Lampa.Select) {
        Lampa.Select.show({
          title: '📺 Код для ТВ: ' + pretty,
          _ru_custom_select: true,
          items: [
            { title: 'Код: ' + pretty + ' (действует 5 мин)', subtitle: 'Введите эти 6 цифр на ТВ в «Профили → Войти по коду ТВ»', act: 'copy' },
            { title: '📋 Скопировать код', subtitle: 'Скопировать ' + codeStr + ' в буфер обмена', act: 'copy' },
            { title: 'Готово', act: 'close' }
          ],
          onSelect: function (a) {
            if (a && a.act === 'copy' && typeof copyTextToClipboardSafe === 'function') {
              copyTextToClipboardSafe(codeStr);
              noty('Код скопирован: ' + pretty);
            }
            backToController('content');
          },
          onBack: function () { backToController('content'); }
        });
      } else {
        noty('Код для ТВ (5 мин): ' + pretty);
      }
    }, targetAcc);
  }

  function openTvCodeLoginFlow(acc, onDone) {
    var targetAcc = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    var srv = getEffectiveServerUrl(targetAcc);
    if (!srv) {
      if (typeof openSyncServerInput === 'function') {
        openSyncServerInput(
          function () { openTvCodeLoginFlow(targetAcc, onDone); },
          function () { if (typeof onDone === 'function') onDone(null); }
        );
      } else {
        noty('Сначала укажите адрес сервера синхронизации');
      }
      return;
    }
    function submitTvCode(rawCode) {
      var code = String(rawCode || '').replace(/\D/g, '');
      if (code.length !== 6) {
        noty('Код должен состоять из 6 цифр');
        if (typeof onDone === 'function') onDone(null);
        return;
      }
      var devName = 'Lampa TV';
      try {
        if (window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function') {
          if (Lampa.Platform.is('android')) devName = 'Lampa Android TV';
          else if (Lampa.Platform.is('tizen')) devName = 'Lampa Samsung TV';
          else if (Lampa.Platform.is('webos')) devName = 'Lampa LG TV';
          else devName = 'Lampa Browser';
        }
      } catch (e) {}

      friendsApiRequest('POST', '/api/auth/tv-code-login', {
        code: code,
        deviceName: devName
      }, function (err, status, data) {
        if (err || status !== 200 || !data || !data.ok || !data.token) {
          if (status === 429) noty('Слишком много попыток. Попробуйте позже');
          else noty('Неверный или истёкший код (действует 5 минут)');
          if (typeof onDone === 'function') onDone(null);
          return;
        }
        var u = data.user || {};
        var list = getAccountsList();
        var useAcc = targetAcc;
        if (!useAcc) {
          var isK = !!u.isKids;
          var col = typeof pickDistinctProfileColor === 'function' ? pickDistinctProfileColor(list, isK) : '#38bdf8';
          useAcc = {
            id: 'acc_' + Date.now(),
            name: u.name || 'Профиль',
            server: srv,
            key: '',
            color: col,
            lastSyncAt: 0,
            lastSyncStatus: 'ok',
            dirty: false
          };
          list.push(useAcc);
          saveAccountsList(list);
          switchAccount(useAcc.id, { force: true, skipPinCheck: true, skipReload: true });
        }
        var patch = {
          token: data.token,
          login: u.login || '',
          userId: u.id || '',
          name: u.name || useAcc.name,
          isKids: !!u.isKids,
          kidsAge: u.kidsAge || '0_6',
          avatar: (u.avatar && /^[a-z0-9_]{2,32}(:glasses)?$/.test(u.avatar)) ? u.avatar : '',
          kidsAvatar: u.kidsAvatar || (typeof pickDistinctKidsAvatar === 'function' ? pickDistinctKidsAvatar(list) : 'cat'),
          kidsColor: u.kidsColor || (typeof pickDistinctProfileColor === 'function' ? pickDistinctProfileColor(list, true) : '#38bdf8'),
          pinHash: typeof u.pinHash === 'string' ? u.pinHash : '',
          dirty: true
        };
        if (patch.isKids && patch.kidsColor) patch.color = patch.kidsColor;
        else if (u.color && /^#[0-9a-fA-F]{6}$/.test(u.color)) patch.color = u.color;
        var isFreshTvLogin = !Number(useAcc.lastSyncAt || 0);
        if (isFreshTvLogin) {
          try { Lampa.Storage.set(PLUGIN_ID + '_settings_updated_at', '0'); } catch (eSt1) {}
        }
        updateAccountRecord(useAcc.id, patch);
        updateHeaderAccountIcon();
        if (typeof addLeftMenuButtons === 'function') addLeftMenuButtons();
        noty('📺 Вход по коду выполнен: ' + patch.name);
        syncAllAccounts({ reason: 'tv_code_login', manual: true });
        refreshFriendsAndRecs({ force: true, allowPopup: true });
        if (typeof syncLinkedProfilesToServer === 'function') {
          setTimeout(function () { syncLinkedProfilesToServer(); }, 600);
        }
        var linkedList = (!patch.isKids && Array.isArray(data.linkedProfiles)) ? data.linkedProfiles : [];
        if (linkedList.length && typeof promptClaimLinkedProfiles === 'function') {
          var updatedAcc = getAccountsList().filter(function (x) { return x.id === useAcc.id; })[0] || useAcc;
          setTimeout(function () { promptClaimLinkedProfiles(updatedAcc, linkedList, onDone); }, 450);
        } else {
          if (patch.isKids && typeof maybeOfferAdultPinSetup === 'function') {
            setTimeout(function () { maybeOfferAdultPinSetup(); }, 500);
          }
          if (typeof onDone === 'function') onDone(useAcc);
        }
      }, targetAcc);
    }

    if (typeof openPinPadModal === 'function') {
      openPinPadModal({
        mode: 'code6',
        title: 'Введите 6-значный код с телефона',
        subtitle: 'Код действует 5 минут · Назад — отмена',
        onSuccess: function (val) { submitTvCode(val); },
        onCancel: function () { if (typeof onDone === 'function') onDone(null); }
      });
    } else {
      promptTextValue('Введите 6-значный код с телефона или админки', '', submitTvCode);
    }
  }

  // --- Смена @логина пользователем с проверкой уникальности на сервере ---
  function openChangeLoginFlow(acc, onDone) {
    var targetAcc = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!targetAcc) return;
    var srv = getEffectiveServerUrl(targetAcc);
    var tok = String((targetAcc.token || targetAcc.key) || '').trim();
    if (!srv || !tok) {
      noty('Сначала войдите по ключу на сервер синхронизации');
      return;
    }
    promptTextValue('Новый @логин (латиница, цифры, _ и -, 3–24 симв.)', targetAcc.login || '', function (val) {
      var nextLogin = String(val || '').trim().toLowerCase().replace(/^@+/, '');
      if (!nextLogin) return;
      if (!/^[a-z0-9_-]{3,24}$/.test(nextLogin)) {
        noty('❌ Логин: только латиница, цифры, _ и - (3–24 символа)');
        return;
      }
      friendsApiRequest('POST', '/api/auth/profile', { login: nextLogin }, function (err, status, data) {
        if (!err && status === 200 && data && data.ok && data.user) {
          updateAccountRecord(targetAcc.id, { login: data.user.login });
          var st = loadFriendsCacheForActive();
          if (st.me) st.me.login = data.user.login;
          saveFriendsCacheForActive();
          noty('✅ Логин изменён на @' + data.user.login);
          if (typeof onDone === 'function') onDone(true);
        } else if (status === 409) {
          noty('❌ Логин @' + nextLogin + ' уже занят, выберите другой');
        } else if (data && data.error === 'reserved_login') {
          noty('❌ Этот логин зарезервирован системой');
        } else if (data && data.error === 'invalid_login') {
          noty('❌ Некорректный формат логина');
        } else {
          noty('Не удалось сменить логин (нет связи с сервером)');
        }
      }, targetAcc);
    });
  }

  // --- Кнопка «Друзья» в верхней панели Лампы ---
  function getFriendsHeadSvg() {
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>' +
        '<circle cx="9" cy="7" r="3.5"></circle>' +
        '<path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>' +
        '<path d="M16 3.13a3.5 3.5 0 0 1 0 6.75"></path>' +
      '</svg>'
    );
  }

  function updateHeaderFriendsBadge() {
    try {
      if (typeof window.$ !== 'function') return;
      var $btn = $('.head__actions .ru-head-friends');
      if (!$btn.length) return;
      var st = loadFriendsCacheForActive();
      var localUnreadCnt = (typeof getLocalRecsUnreadForActive === 'function') ? getLocalRecsUnreadForActive().length : 0;
      var total = ((st && st.counts && st.counts.totalBadge) ? Number(st.counts.totalBadge) : 0) + localUnreadCnt;
      var $badge = $btn.find('.ru-head-friends__badge');
      if (total > 0) {
        $badge.text(total > 99 ? '99+' : String(total)).show();
        $btn.addClass('has-unread');
      } else {
        $badge.hide().text('');
        $btn.removeClass('has-unread');
      }
    } catch (e) {}
  }

  function injectHeaderFriendsButton() {
    try {
      if (typeof window.$ !== 'function') return;
      var $actions = $('.head__actions');
      if (!$actions.length) return;
      if ($actions.find('.ru-head-friends').length) {
        updateHeaderFriendsBadge();
        return;
      }
      var $btn = $(
        '<div class="head__action selector ru-head-friends">' +
          '<span class="ru-head-friends__ico">' + getFriendsHeadSvg() + '</span>' +
          '<span class="ru-head-friends__badge" style="display:none"></span>' +
        '</div>'
      );
      $btn.on('hover:enter', function () {
        openFriendsMainMenu();
      });
      $actions.append($btn);
      updateHeaderFriendsBadge();
      if (typeof reorderHeaderActions === 'function') reorderHeaderActions($actions);
    } catch (e) {
      logWarn('injectHeaderFriendsButton', e);
    }
  }

  // --- Всплывающее уведомление о новых советах при запуске (1-3 совета) ---
  var startupRecsWaitTimer = null;

  function isLampaReadyForStartupPopup() {
    try {
      if (isBlockingOverlayActive()) return false;
      var active = getActiveAct();
      if (active && active.component === 'player') return false;
      if (typeof lastReloadMainAt === 'number' && lastReloadMainAt > 0 && (Date.now() - lastReloadMainAt) < 1200) {
        return false;
      }
      if (typeof document !== 'undefined' && document.querySelector) {
        var wel = document.querySelector('.welcome');
        if (wel) {
          var cs = (typeof window.getComputedStyle === 'function') ? window.getComputedStyle(wel) : null;
          if (!cs || (cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity || 1) > 0.05)) {
            return false;
          }
        }
        // Ждём, пока главная страница реально отрисует хотя бы одну карточку
        if (!document.querySelector('.items-line .card')) {
          return false;
        }
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function waitUntilLampaReadyForRecsPopup(onReady) {
    if (startupRecsWaitTimer) {
      clearTimeout(startupRecsWaitTimer);
      startupRecsWaitTimer = null;
    }
    var attempts = 0;
    var maxAttempts = 55; // ~25 секунд ожидания загрузки Lampa
    function tick() {
      startupRecsWaitTimer = null;
      if (isLampaReadyForStartupPopup()) {
        onReady();
        return;
      }
      attempts++;
      if (attempts >= maxAttempts) return;
      startupRecsWaitTimer = setTimeout(tick, 450);
    }
    if (isLampaReadyForStartupPopup()) {
      startupRecsWaitTimer = setTimeout(function () {
        startupRecsWaitTimer = null;
        if (isLampaReadyForStartupPopup()) onReady();
      }, 150);
    } else {
      startupRecsWaitTimer = setTimeout(tick, 450);
    }
  }

  function openSingleRecActionModal(entry, onNext) {
    if (!entry || !entry.card || !window.Lampa || !Lampa.Select) {
      if (onNext) onNext();
      return;
    }
    var firstRec = (entry.recommenders && entry.recommenders[0]) || {};
    var who = getRecRecommenderBadgeText(entry);
    var subtitleParts = [];
    if (firstRec.groupName) subtitleParts.push('Группа «' + firstRec.groupName + '»');
    if (firstRec.tag) subtitleParts.push(firstRec.tag);
    if (firstRec.note) subtitleParts.push('«' + firstRec.note + '»');
    var titleTxt = getCardTitle(entry.card);
    var headTitle = who + ' советует: ' + titleTxt;

    var items = [
      { title: '▶ Смотреть сейчас', subtitle: subtitleParts.join(' · ') || 'Перенести в «Смотрю сейчас» и открыть карточку', action: 'watching' },
      { title: '★ Добавить в Избранное', subtitle: 'Перенести из рекомендаций в Избранное', action: 'favorite' },
      { title: '📌 Оставить на полке «Друзья рекомендуют»', subtitle: 'Сохранить на полке на потом', action: 'save' }
    ];

    var countdown = null;
    var finished = false;
    var timerPaused = false;
    var openedAt = Date.now();
    var boundPauseEl = null;

    function detachPauseListeners() {
      try {
        if (boundPauseEl && typeof window.$ === 'function') {
          $(boundPauseEl).off('.ruRecTimer');
          $(boundPauseEl).find('.selectbox-item').off('.ruRecTimer');
        }
      } catch (eD) {}
      boundPauseEl = null;
    }

    function stopTimer() {
      if (countdown) {
        countdown.stop();
        countdown = null;
      }
      detachPauseListeners();
    }

    function pauseRecTimer() {
      if (timerPaused || finished) return;
      timerPaused = true;
      stopTimer();
      try {
        if (typeof window.$ === 'function') {
          $('.selectbox__title').text(headTitle);
        }
      } catch (eT) {}
    }

    function markShown() {
      if (entry && entry.cardKey) friendsPopupShownKeys[entry.cardKey] = true;
    }

    Lampa.Select.show({
      title: (typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) ? headTitle : (headTitle + ' (5с)'),
      _ru_custom_select: true,
      items: items,
      onSelect: function (it) {
        if (finished) return;
        finished = true;
        stopTimer();
        markShown();
        if (!it) return;
        if (it.action === 'watching') {
          addToWatching(entry.card);
          notifyRecConsumed(entry.card, 'watching');
          openCardFullForced(entry.card);
          return;
        }
        if (it.action === 'favorite') {
          if (!isCardFavorite(entry.card)) toggleFavorite(entry.card);
          notifyRecConsumed(entry.card, 'favorite');
          noty('Добавлено в «Избранное»');
        } else if (it.action === 'save') {
          notifyRecConsumed(entry.card, 'save');
          noty('Оставлено на полке «Друзья рекомендуют»');
        }
        if (onNext) setTimeout(onNext, 120);
      },
      onBack: function () {
        if (finished) return;
        finished = true;
        stopTimer();
        markShown();
        notifyRecConsumed(entry.card, 'save');
        if (onNext) onNext();
        else backToController('content');
      }
    });

    // Автопауза умного таймера при касании экрана или перемещении фокуса пультом
    setTimeout(function () {
      if (finished || timerPaused) return;
      try {
        if (typeof window.$ === 'function') {
          var $sb = $('.selectbox').last();
          if ($sb.length) {
            boundPauseEl = $sb[0];
            $sb.on('touchstart.ruRecTimer mousedown.ruRecTimer keydown.ruRecTimer', function () {
              pauseRecTimer();
            });
            $sb.find('.selectbox-item').on('hover:focus.ruRecTimer', function () {
              if (Date.now() - openedAt > 350) pauseRecTimer();
            });
          }
        }
      } catch (eB) {}
    }, 80);

    countdown = createCountdown(
      5,
      function (left) {
        if (finished || timerPaused) return;
        try {
          if (typeof window.$ === 'function') {
            $('.selectbox__title').text(headTitle + ' (' + left + 'с)');
          }
        } catch (eTick) {}
      },
      function () {
        if (finished || timerPaused) return;
        finished = true;
        stopTimer();
        markShown();
        closeSelectOnly();
        notifyRecConsumed(entry.card, 'save');
        noty('📌 Совет оставлен на полке «Друзья рекомендуют»');
        if (onNext) setTimeout(onNext, 120);
        else backToController('content');
      },
      function () {
        return !finished && !timerPaused && (typeof window.$ !== 'function' || $('.selectbox').length > 0);
      },
      function () {
        detachPauseListeners();
      }
    );
  }

  function maybeShowStartupRecsPopup() {
    try {
      var mode = getStr('friends_startup_notify', 'popup_badge');
      if (mode !== 'popup_badge') return;

      var st0 = loadFriendsCacheForActive();
      var srv0 = Array.isArray(st0.unread) ? st0.unread : [];
      var loc0 = (typeof getLocalRecsUnreadForActive === 'function') ? getLocalRecsUnreadForActive() : [];
      var fresh0 = srv0.concat(loc0).filter(function (e) { return e && e.cardKey && !friendsPopupShownKeys[e.cardKey]; });
      if (!fresh0.length || fresh0.length > 3) return;

      waitUntilLampaReadyForRecsPopup(function () {
        try {
          if (getStr('friends_startup_notify', 'popup_badge') !== 'popup_badge') return;
          var st = loadFriendsCacheForActive();
          var srvUnread = Array.isArray(st.unread) ? st.unread : [];
          var locUnread = (typeof getLocalRecsUnreadForActive === 'function') ? getLocalRecsUnreadForActive() : [];
          var fresh = srvUnread.concat(locUnread).filter(function (e) { return e && e.cardKey && !friendsPopupShownKeys[e.cardKey]; });
          if (!fresh.length || fresh.length > 3) return;

          var idx = 0;
          function showNext() {
            if (idx >= fresh.length) {
              backToController('content');
              return;
            }
            var cur = fresh[idx++];
            openSingleRecActionModal(cur, showNext);
          }
          showNext();
        } catch (eIn) {
          logWarn('maybeShowStartupRecsPopup:ready', eIn);
        }
      });
    } catch (e) {
      logWarn('maybeShowStartupRecsPopup', e);
    }
  }

  // --- Главное меню «Друзья» (из верхней панели) ---
  function openFriendsMainMenu() {
    if (!window.Lampa || !Lampa.Select) return;
    if (!isSocialConfigured()) {
      var locShelfCnt = getFriendsRecsShelfCards().length;
      var locSentCnt = (typeof getLocalRecsSentByActive === 'function') ? getLocalRecsSentByActive().length : 0;
      var hasMultiLocal = (typeof getAccountsList === 'function' && getAccountsList().length >= 2);
      var offItems = [];
      if (hasMultiLocal || locShelfCnt > 0) {
        var shelfTitleOff = (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) ? 'Советы от семьи' : 'Друзья рекомендуют';
        offItems.push({ title: '💜 Полка «' + shelfTitleOff + '» (' + locShelfCnt + ')', subtitle: 'Локальные рекомендации между профилями на этом устройстве', action: 'open_shelf' });
        offItems.push({ title: '📤 Мои отправленные советы (' + locSentCnt + ')', subtitle: 'Статусы рекомендаций локальным профилям', action: 'sent_recs' });
      }
      if (!(typeof isActiveProfileKids === 'function' && isActiveProfileKids())) {
        offItems.push({ title: '🔑 Войти по ключу', subtitle: 'Подключиться к серверу для друзей и синхронизации', action: 'login' });
        offItems.push({ title: '⚙️ Настроить сервер синхронизации', subtitle: (typeof getSyncServerDisplayName === 'function' ? getSyncServerDisplayName() : getSyncDefaultServer()) || 'Адрес не задан', action: 'server' });
      }
      Lampa.Select.show({
        title: (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) ? 'Советы от семьи' : 'Друзья и семья Торшера',
        items: offItems,
        onSelect: function (it) {
          if (!it) return;
          if (it.action === 'open_shelf') openFullScreenList('friends_recs', (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) ? 'Советы от семьи' : 'Друзья рекомендуют');
          else if (it.action === 'sent_recs') openSentRecsMenu();
          else if (it.action === 'login') openLoginByKeyFlow(getActiveAccount());
          else if (it.action === 'server') openSyncServerInput(function () { openFriendsMainMenu(); });
        },
        onBack: function () { backToController('content'); }
      });
      return;
    }

    var st = loadFriendsCacheForActive();
    var counts = st.counts || { incomingFriends: 0, incomingGroups: 0, newRecs: 0, totalBadge: 0 };
    var items = [];

    if (counts.totalBadge > 0) {
      var subParts = [];
      if (counts.incomingFriends) subParts.push('заявки: ' + counts.incomingFriends);
      if (counts.incomingGroups) subParts.push('группы: ' + counts.incomingGroups);
      if (counts.newRecs) subParts.push('советы: ' + counts.newRecs);
      items.push({
        title: '📩 Входящие (' + counts.totalBadge + ')',
        subtitle: subParts.join(' · '),
        action: 'inbox'
      });
    }

    var isKidsNow = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
    if (!isKidsNow) {
      items.push({
        title: '➕ Добавить друга',
        subtitle: '4-значный код или заявка по логину',
        action: 'add_friend'
      });
    }
    items.push({
      title: '👥 Мои друзья (' + (st.friends ? st.friends.length : 0) + ')',
      subtitle: st.me ? ('Ваш логин: @' + st.me.login) : 'Управление списком друзей',
      action: 'friends_list'
    });
    items.push({
      title: '🎬 Группы / Киноклубы (' + (st.groups ? st.groups.length : 0) + ')',
      subtitle: 'Общие рекомендации для компании друзей',
      action: 'groups_list'
    });
    items.push({
      title: '💜 Полка «Друзья рекомендуют» (' + getFriendsRecsShelfCards().length + ')',
      subtitle: 'Открыть все фильмы и сериалы от друзей',
      action: 'open_shelf'
    });
    items.push({
      title: '📤 Мои отправленные советы',
      subtitle: 'Статусы ваших рекомендаций друзьям',
      action: 'sent_recs'
    });
    if (!isKidsNow) {
      items.push({
        title: '✏️ Изменить мой @логин' + (st.me && st.me.login ? (' (@' + st.me.login + ')') : ''),
        subtitle: 'Сменить публичный ник для добавления в друзья',
        action: 'change_login'
      });
    }
    items.push({
      title: '🔄 Обновить данные друзей',
      subtitle: 'Проверить новые заявки и советы на сервере',
      action: 'refresh'
    });

    Lampa.Select.show({
      title: 'Друзья' + (st.me ? (' · @' + st.me.login) : ''),
      _ru_custom_select: true,
      items: items,
      onSelect: function (it) {
        if (!it) return;
        if (it.action === 'inbox') openFriendsInboxMenu();
        else if (it.action === 'add_friend') openAddFriendMenu();
        else if (it.action === 'change_login') openChangeLoginFlow(getActiveAccount(), function () { openFriendsMainMenu(); });
        else if (it.action === 'friends_list') openMyFriendsListMenu();
        else if (it.action === 'groups_list') openMyGroupsListMenu();
        else if (it.action === 'open_shelf') {
          friendsActiveFilter = null;
          openFullScreenList('friends_recs', 'Друзья рекомендуют');
        } else if (it.action === 'sent_recs') openSentRecsMenu();
        else if (it.action === 'refresh') {
          noty('Обновляю данные друзей…');
          refreshFriendsAndRecs({ force: true, onDone: function () { openFriendsMainMenu(); } });
        }
      },
      onBack: function () { backToController('content'); }
    });
  }

  function openFriendsInboxMenu() {
    var st = loadFriendsCacheForActive();
    var items = [];
    (st.incomingRequests || []).forEach(function (rq) {
      items.push({
        title: '👤 Заявка в друзья: ' + rq.user.name,
        subtitle: '@' + rq.user.login + ' · Нажмите, чтобы принять или отклонить',
        kind: 'friend_req',
        data: rq
      });
    });
    (st.groupInvites || []).forEach(function (inv) {
      items.push({
        title: '🎬 Приглашение в группу «' + inv.groupName + '»',
        subtitle: 'От ' + inv.from.name + ' (@' + inv.from.login + ')',
        kind: 'group_inv',
        data: inv
      });
    });
    (st.unread || []).forEach(function (entry) {
      items.push({
        title: '💜 Совет: ' + getCardTitle(entry.card),
        subtitle: 'От ' + getRecRecommenderBadgeText(entry),
        kind: 'rec',
        data: entry
      });
    });
    if (!items.length) {
      noty('Входящих уведомлений нет');
      openFriendsMainMenu();
      return;
    }
    Lampa.Select.show({
      title: 'Входящие (' + items.length + ')',
      _ru_custom_select: true,
      items: items,
      onSelect: function (it) {
        if (!it) return;
        if (it.kind === 'rec') {
          openSingleRecActionModal(it.data, function () { openFriendsInboxMenu(); });
        } else if (it.kind === 'friend_req') {
          var rq = it.data;
          Lampa.Select.show({
            title: rq.user.name + ' (@' + rq.user.login + ') хочет добавить вас в друзья',
            items: [
              { title: '✓ Принять дружбу', act: 'accept' },
              { title: '✕ Отклонить', act: 'decline' },
              { title: '🚫 Заблокировать', act: 'block' }
            ],
            onSelect: function (ch) {
              if (!ch) return;
              friendsApiRequest('POST', '/api/friends/respond', { requestId: rq.id, action: ch.act }, function (err, status) {
                if (!err && status === 200) {
                  noty(ch.act === 'accept' ? ('Теперь вы друзья с ' + rq.user.name) : (ch.act === 'block' ? 'Пользователь заблокирован' : 'Заявка отклонена'));
                  refreshFriendsAndRecs({ force: true, onDone: function () { openFriendsInboxMenu(); } });
                } else {
                  noty('Не удалось выполнить действие');
                }
              });
            },
            onBack: function () { openFriendsInboxMenu(); }
          });
        } else if (it.kind === 'group_inv') {
          var inv = it.data;
          Lampa.Select.show({
            title: 'Вступить в группу «' + inv.groupName + '»?',
            items: [
              { title: '✓ Вступить', act: 'accept' },
              { title: '✕ Отклонить', act: 'decline' }
            ],
            onSelect: function (ch) {
              if (!ch) return;
              friendsApiRequest('POST', '/api/groups/' + encodeURIComponent(inv.groupId) + '/respond', { action: ch.act }, function (err, status) {
                if (!err && status === 200) {
                  noty(ch.act === 'accept' ? ('Вы вступили в «' + inv.groupName + '»') : 'Приглашение отклонено');
                  refreshFriendsAndRecs({ force: true, onDone: function () { openFriendsInboxMenu(); } });
                } else {
                  noty('Не удалось выполнить действие');
                }
              });
            },
            onBack: function () { openFriendsInboxMenu(); }
          });
        }
      },
      onBack: function () { openFriendsMainMenu(); }
    });
  }

  function openAddFriendMenu() {
    var st = loadFriendsCacheForActive();
    Lampa.Select.show({
      title: 'Добавить друга',
      _ru_custom_select: true,
      items: [
        { title: '🔢 Показать мой 4-значный код', subtitle: 'Продиктуйте 4 цифры другу (действует 10 мин)', act: 'gen_code' },
        { title: '⌨️ Ввести 4-значный код друга', subtitle: 'Мгновенная дружба без заявок', act: 'enter_code' },
        { title: '✉️ Отправить заявку по логину', subtitle: st.me ? ('Ваш логин: @' + st.me.login) : 'Введите @логин друга', act: 'by_login' }
      ],
      onSelect: function (it) {
        if (!it) return;
        if (it.act === 'gen_code') {
          friendsApiRequest('POST', '/api/friends/code', {}, function (err, status, data) {
            if (err || status !== 200 || !data || !data.code) {
              noty('Не удалось создать код дружбы');
              return;
            }
            Lampa.Select.show({
              title: 'Ваш код дружбы: ' + data.code,
              items: [
                { title: 'Код: ' + data.code.split('').join(' '), subtitle: 'Передайте эти 4 цифры другу · Действует 10 минут', act: 'ok' },
                { title: '🔄 Сгенерировать другой код', act: 'regen' }
              ],
              onSelect: function (ch) {
                if (ch && ch.act === 'regen') openAddFriendMenu();
                else openFriendsMainMenu();
              },
              onBack: function () { openAddFriendMenu(); }
            });
          });
        } else if (it.act === 'enter_code') {
          promptTextValue('Введите 4 цифры кода друга', '', function (rawCode) {
            var code = String(rawCode || '').replace(/[^0-9]/g, '');
            if (code.length !== 4) {
              noty('Нужно ввести ровно 4 цифры');
              return;
            }
            friendsApiRequest('POST', '/api/friends/code/preview', { code: code }, function (err, status, data) {
              if (err || status !== 200 || !data || !data.user) {
                if (status === 429) noty('Слишком много неверных попыток. Повторите через 15 минут');
                else if (data && data.error === 'already_friends') noty('Вы уже друзья с этим пользователем');
                else if (data && data.error === 'own_code') noty('Это ваш собственный код');
                else noty('Код не найден или истёк');
                return;
              }
              var u = data.user;
              Lampa.Select.show({
                title: 'Добавить в друзья: ' + u.name + ' (@' + u.login + ')?',
                items: [
                  { title: '✓ Да, добавить в друзья', confirm: true },
                  { title: 'Отмена', confirm: false }
                ],
                onSelect: function (ch) {
                  if (!ch || !ch.confirm) return openAddFriendMenu();
                  friendsApiRequest('POST', '/api/friends/code/accept', { code: code }, function (e2, s2) {
                    if (!e2 && s2 === 200) {
                      noty('Теперь вы друзья с ' + u.name + '!');
                      refreshFriendsAndRecs({ force: true, onDone: function () { openFriendsMainMenu(); } });
                    } else {
                      noty('Не удалось подтвердить код');
                    }
                  });
                },
                onBack: function () { openAddFriendMenu(); }
              });
            });
          });
        } else if (it.act === 'by_login') {
          promptTextValue('Логин друга (например: alex)', '', function (rawLogin) {
            var lg = String(rawLogin || '').trim().toLowerCase().replace(/^@+/, '');
            if (!lg) return;
            friendsApiRequest('POST', '/api/friends/request', { login: lg }, function (err, status, data) {
              if (err || status !== 200 || !data || !data.ok) {
                if (data && data.error === 'user_not_found') noty('Пользователь @' + lg + ' не найден');
                else if (data && data.error === 'already_friends') noty('Вы уже друзья');
                else if (data && data.error === 'cannot_add_self') noty('Нельзя добавить самого себя');
                else noty('Не удалось отправить заявку');
                return;
              }
              if (data.accepted) noty('Встречная заявка найдена — теперь вы друзья!');
              else noty('Заявка отправлена пользователю @' + lg);
              refreshFriendsAndRecs({ force: true });
            });
          });
        }
      },
      onBack: function () { openFriendsMainMenu(); }
    });
  }

  function openMyFriendsListMenu() {
    var st = loadFriendsCacheForActive();
    var list = st.friends || [];
    if (!list.length) {
      noty('Список друзей пока пуст');
      openAddFriendMenu();
      return;
    }
    var items = list.map(function (f) {
      var cnt = getFriendsRecsShelfCards({ type: 'user', id: f.id }).length;
      return {
        title: f.name + ' (@' + f.login + ')',
        subtitle: cnt ? ('Советов на полке: ' + cnt) : 'Нет активных советов',
        friend: f
      };
    });
    Lampa.Select.show({
      title: 'Мои друзья (' + list.length + ')',
      _ru_custom_select: true,
      items: items,
      onSelect: function (it) {
        if (!it || !it.friend) return;
        var fr = it.friend;
        Lampa.Select.show({
          title: fr.name + ' (@' + fr.login + ')',
          items: [
            { title: '💜 Рекомендации от ' + fr.name, act: 'recs' },
            { title: '✕ Удалить из друзей', act: 'remove' },
            { title: '🚫 Удалить и заблокировать', act: 'block' }
          ],
          onSelect: function (ch) {
            if (!ch) return;
            if (ch.act === 'recs') {
              friendsActiveFilter = { type: 'user', id: fr.id, title: 'Советы от ' + fr.name };
              openFullScreenList('friends_recs', 'Советы от ' + fr.name);
            } else if (ch.act === 'remove' || ch.act === 'block') {
              friendsApiRequest('POST', '/api/friends/remove', { friendId: fr.id, block: ch.act === 'block' }, function (err, status) {
                if (!err && status === 200) {
                  noty(ch.act === 'block' ? 'Пользователь заблокирован' : 'Удалён из друзей');
                  refreshFriendsAndRecs({ force: true, onDone: function () { openMyFriendsListMenu(); } });
                }
              });
            }
          },
          onBack: function () { openMyFriendsListMenu(); }
        });
      },
      onBack: function () { openFriendsMainMenu(); }
    });
  }

  function openMyGroupsListMenu() {
    var st = loadFriendsCacheForActive();
    var groups = st.groups || [];
    var items = [{ title: '➕ Создать группу (Киноклуб)', subtitle: 'Объединить друзей для общих рекомендаций', act: 'create' }];
    groups.forEach(function (g) {
      items.push({
        title: '🎬 ' + g.name + (g.muted ? ' (без уведомл.)' : ''),
        subtitle: 'Участников: ' + (g.members ? g.members.length : 1),
        group: g
      });
    });
    Lampa.Select.show({
      title: 'Группы / Киноклубы',
      _ru_custom_select: true,
      items: items,
      onSelect: function (it) {
        if (!it) return;
        if (it.act === 'create') {
          promptTextValue('Название группы (например: Киноклуб)', '', function (gName) {
            var nm = String(gName || '').trim();
            if (nm.length < 2) return;
            friendsApiRequest('POST', '/api/groups', { name: nm }, function (err, status, data) {
              if (!err && status === 201 && data && data.ok) {
                noty('Группа «' + nm + '» создана');
                refreshFriendsAndRecs({ force: true, onDone: function () { openMyGroupsListMenu(); } });
              } else {
                noty('Не удалось создать группу');
              }
            });
          });
          return;
        }
        var g = it.group;
        if (!g) return;
        Lampa.Select.show({
          title: 'Группа «' + g.name + '»',
          items: [
            { title: '💜 Рекомендации группы', act: 'recs' },
            { title: '➕ Пригласить друга в группу', act: 'invite' },
            { title: g.muted ? '🔔 Включить уведомления' : '🔕 Отключить уведомления (Mute)', act: 'mute' },
            { title: '🚪 Выйти из группы', act: 'leave' }
          ],
          onSelect: function (ch) {
            if (!ch) return;
            if (ch.act === 'recs') {
              friendsActiveFilter = { type: 'group', id: g.id, title: 'Группа: ' + g.name };
              openFullScreenList('friends_recs', 'Группа: ' + g.name);
            } else if (ch.act === 'invite') {
              var memberIds = (g.members || []).map(function (m) { return m.id; });
              var avail = (st.friends || []).filter(function (f) { return memberIds.indexOf(f.id) === -1; });
              if (!avail.length) {
                noty('Все ваши друзья уже в этой группе');
                return;
              }
              Lampa.Select.show({
                title: 'Кого пригласить в «' + g.name + '»?',
                items: avail.map(function (f) { return { title: f.name + ' (@' + f.login + ')', friend: f }; }),
                onSelect: function (sel) {
                  if (!sel || !sel.friend) return;
                  friendsApiRequest('POST', '/api/groups/' + encodeURIComponent(g.id) + '/invite', { friendId: sel.friend.id }, function (e2, s2) {
                    if (!e2 && s2 === 200) noty('Приглашение отправлено: ' + sel.friend.name);
                    else noty('Не удалось отправить приглашение');
                  });
                },
                onBack: function () { openMyGroupsListMenu(); }
              });
            } else if (ch.act === 'mute') {
              friendsApiRequest('POST', '/api/groups/' + encodeURIComponent(g.id) + '/mute', { muted: !g.muted }, function (e2, s2) {
                if (!e2 && s2 === 200) {
                  noty(!g.muted ? 'Уведомления группы выключены' : 'Уведомления группы включены');
                  refreshFriendsAndRecs({ force: true, onDone: function () { openMyGroupsListMenu(); } });
                }
              });
            } else if (ch.act === 'leave') {
              friendsApiRequest('POST', '/api/groups/' + encodeURIComponent(g.id) + '/leave', {}, function (e2, s2) {
                if (!e2 && s2 === 200) {
                  noty('Вы вышли из группы «' + g.name + '»');
                  refreshFriendsAndRecs({ force: true, onDone: function () { openMyGroupsListMenu(); } });
                }
              });
            }
          },
          onBack: function () { openMyGroupsListMenu(); }
        });
      },
      onBack: function () { openFriendsMainMenu(); }
    });
  }

  function openSentRecsMenu() {
    var st = loadFriendsCacheForActive();
    var locSent = (typeof getLocalRecsSentByActive === 'function') ? getLocalRecsSentByActive() : [];
    var sent = locSent.concat(st.sent || []);
    if (!sent.length) {
      noty('Вы ещё не отправляли рекомендаций');
      openFriendsMainMenu();
      return;
    }
    var statusLabels = {
      new: 'Ожидает',
      saved: 'На полке',
      watching: '▶ Смотрит сейчас',
      favorite: '★ В Избранном',
      watched: '✓ Посмотрел',
      dismissed: 'Скрыл',
      removed: 'Убрал из списка'
    };
    var items = sent.map(function (s) {
      var who = (s.to ? s.to.name : 'Друг') + (s.groupName ? (' · ' + s.groupName) : '');
      return {
        title: s.title,
        subtitle: who + ' → ' + (statusLabels[s.status] || s.status)
      };
    });
    Lampa.Select.show({
      title: 'Мои отправленные советы (' + sent.length + ')',
      _ru_custom_select: true,
      items: items,
      onSelect: function () { openFriendsMainMenu(); },
      onBack: function () { openFriendsMainMenu(); }
    });
  }

  // --- Кнопка «Посоветовать другу» в карточке фильма ---
  function openRecommendCardMenu(card) {
    if (!card || !window.Lampa || !Lampa.Select) return;
    var socialOn = isSocialConfigured();
    var st = socialOn ? loadFriendsCacheForActive() : { friends: [], groups: [] };
    var friends = st.friends || [];
    var groups = st.groups || [];
    var localTargets = (typeof getLocalRecTargets === 'function') ? getLocalRecTargets(getActiveAccount(), friends) : [];
    if (!friends.length && !groups.length && !localTargets.length) {
      if (socialOn) {
        noty('Сначала добавьте друга в меню «Друзья» или создайте второй профиль на устройстве');
        openAddFriendMenu();
      } else {
        noty('Добавьте второй профиль на устройстве или войдите на сервер, чтобы отправлять советы');
      }
      return;
    }

    var targets = [];
    localTargets.forEach(function (la) {
      targets.push({
        title: (la.isKids ? '🧸 ' : '👤 ') + la.name,
        subtitle: '📱 На этом устройстве' + (la.isKids ? ' · Детский профиль' : ''),
        targetType: 'local',
        targetId: la.id,
        targetName: la.name
      });
    });
    groups.forEach(function (g) {
      targets.push({
        title: '🎬 Группа: ' + g.name,
        subtitle: 'Участников: ' + (g.members ? g.members.length : 1),
        targetType: 'group',
        targetId: g.id,
        targetName: g.name
      });
    });
    friends.forEach(function (f) {
      targets.push({
        title: '👤 ' + f.name,
        subtitle: '@' + f.login,
        targetType: 'user',
        targetId: f.id,
        targetName: f.name
      });
    });

    Lampa.Select.show({
      title: 'Посоветовать «' + getCardTitle(card) + '»',
      _ru_custom_select: true,
      items: targets,
      onSelect: function (sel) {
        if (!sel) return;
        function sendWithTagAndNote(tag, note) {
          if (sel.targetType === 'local' && typeof sendLocalRecToAccount === 'function') {
            if (sendLocalRecToAccount(sel.targetId, card, tag, note)) {
              noty('Совет отправлен → ' + sel.targetName + ' (на этом устройстве)');
            } else {
              noty('Не удалось сохранить локальный совет');
            }
            backToController('content');
            return;
          }
          var payload = {
            card: compactCard(card, null, false) || card,
            tag: tag || '',
            note: note || '',
            toUserIds: sel.targetType === 'user' ? [sel.targetId] : [],
            groupIds: sel.targetType === 'group' ? [sel.targetId] : []
          };
          backToController('content');
          friendsApiRequest('POST', '/api/recs/send', payload, function (err, status, data) {
            if (!err && status === 200 && data && data.ok) {
              noty('Рекомендация отправлена → ' + sel.targetName);
              refreshFriendsAndRecs({ force: true });
            } else if (status === 429) {
              noty('Лимит: не более 20 рекомендаций в час');
            } else {
              noty('Не удалось отправить рекомендацию');
            }
          });
        }

        Lampa.Select.show({
          title: 'Добавить тег настроения?',
          _ru_custom_select: true,
          items: REC_MOOD_TAGS.map(function (t) { return { title: t.label, tag: t.tag }; }),
          onSelect: function (tSel) {
            if (!tSel) return;
            if (tSel.tag === '__custom__') {
              promptTextValue('Короткий комментарий (до 140 симв.)', '', function (txt) {
                sendWithTagAndNote('', String(txt || '').slice(0, 140));
              });
            } else {
              sendWithTagAndNote(tSel.tag, '');
            }
          },
          onBack: function () { backToController('content'); }
        });
      },
      onBack: function () { backToController('content'); }
    });
  }

  // --- Плашка рекомендации внутри карточки фильма ---
  function injectCardRecBanner($render, card) {
    try {
      if (!$render || !$render.length || !card) return;
      $render.find('.ru-full-rec-banner').remove();
      var entry = findRecEntryForCard(card);
      if (!entry || !entry.recommenders || !entry.recommenders.length) return;
      var first = entry.recommenders[0];
      var who = getRecRecommenderBadgeText(entry);
      var txt = 'Рекомендует ' + who;
      if (first.groupName) txt += ' (' + first.groupName + ')';
      if (first.tag) txt += ' · ' + first.tag;
      if (first.note) txt += ' — «' + first.note + '»';

      var $banner = $('<div class="ru-full-rec-banner"></div>').text(txt);
      var $buttons = $render.find('.full-start-new__buttons, .full-start__buttons').first();
      if ($buttons.length) $buttons.before($banner);
    } catch (e) {}
  }

  // --- Подтверждение перед скрытием фильма ---
  function confirmToggleHidden(card, onDone) {
    if (!card) return;
    if (isCardHidden(card)) {
      // Возврат из скрытых — сразу в 1 клик без лишнего вопроса
      toggleHidden(card);
      if (onDone) onDone();
      backToController('content');
      return;
    }
    if (!window.Lampa || !Lampa.Select) {
      toggleHidden(card);
      if (onDone) onDone();
      return;
    }
    Lampa.Select.show({
      title: 'Скрыть «' + getCardTitle(card) + '»?',
      _ru_custom_select: true,
      items: [
        { title: '🗑 Да, скрыть из всех списков и подборок', confirm: true },
        { title: 'Отмена', confirm: false }
      ],
      onSelect: function (ch) {
        if (ch && ch.confirm) {
          toggleHidden(card);
          notifyRecConsumed(card, 'dismiss');
          if (onDone) onDone();
        }
        backToController('content');
      },
      onBack: function () { backToController('content'); }
    });
  }
