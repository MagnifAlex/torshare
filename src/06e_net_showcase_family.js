// === СЕТЕВОЙ МОДУЛЬ 06e: ВИТРИНА АВАТАРОВ И СЕМЕЙНАЯ ПРИВЯЗКА ПРОФИЛЕЙ (v0.99.123 / Вариант В) ===

  function openAvatarShowcaseModal(acc, onDone) {
    if (!acc || typeof window.$ !== 'function') {
      if (typeof onDone === 'function') onDone(null);
      return;
    }
    if (avatarShowcaseOpen && $('.ru-av-overlay').length) return;
    avatarShowcaseOpen = true;

    var isKids = !!acc.isKids;
    var accentColor = isKids ? (acc.kidsColor || '#f59e0b') : (acc.color || '#f5c518');
    var groups = isKids ? KIDS_AVATAR_GROUPS : (typeof ADULT_AVATAR_GROUPS !== 'undefined' ? ADULT_AVATAR_GROUPS : []);
    var allItems = isKids ? KIDS_AVATARS : (typeof ADULT_AVATARS !== 'undefined' ? ADULT_AVATARS : []);

    var curParsed = isKids
      ? { baseId: acc.kidsAvatar || 'cat', glasses: false }
      : (typeof parseAdultAvatarId === 'function' ? parseAdultAvatarId(acc.avatar || 'torsher') : { baseId: 'torsher', glasses: false });

    var activeGroup = groups[0] ? groups[0].id : 'pets';
    for (var gi = 0; gi < allItems.length; gi++) {
      if (allItems[gi].id === curParsed.baseId && allItems[gi].group) {
        activeGroup = allItems[gi].group;
        break;
      }
    }
    var glassesOn = !!curParsed.glasses;
    var focusZone = 'grid'; // 'bar' | 'grid'
    var barFocusIdx = 0;
    var gridFocusIdx = 0;
    var prevCtrl = null;
    try {
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') {
        var en = Lampa.Controller.enabled();
        if (en && en.name && en.name !== 'ru_avatar_picker') prevCtrl = en.name;
      }
    } catch (eC) {}

    $('.ru-av-overlay').remove();
    var $ov = $(
      '<div class="ru-av-overlay">' +
        '<div class="ru-av-box">' +
          '<div class="ru-av-head">' +
            '<div class="ru-av-head-left">' +
              '<div class="ru-av-preview"></div>' +
              '<div>' +
                '<div class="ru-av-title">' + escapeHtmlSimple((isKids ? 'Аватар для «' : 'Иконка для «') + (acc.name || 'Профиль') + '»') + '</div>' +
                '<div class="ru-av-sub"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ru-av-bar"></div>' +
          '<div class="ru-av-grid"></div>' +
          '<div class="ru-av-hint">Стрелки — выбор · ОК — применить · Назад — отмена</div>' +
        '</div>' +
      '</div>'
    );
    $('body').append($ov);

    var closed = false;
    function getGridCols() {
      try { return (window.innerWidth && window.innerWidth <= 680) ? 3 : 4; } catch (e) { return 4; }
    }
    function getVisibleItems() {
      var out = [];
      for (var i = 0; i < allItems.length; i++) {
        if (allItems[i].group === activeGroup) out.push(allItems[i]);
      }
      return out;
    }
    function renderItemSvg(item, isMini) {
      if (isKids) return getKidsAvatarSvg(item.id, accentColor, !!isMini, 1);
      var idStr = (glassesOn && item.supportsGlasses) ? (item.id + ':glasses') : item.id;
      return (typeof getAdultAvatarSvg === 'function') ? getAdultAvatarSvg(idStr, accentColor, !!isMini) : getTorsherAccountIconSvg(accentColor);
    }
    function getFullValue(item) {
      if (isKids) return item.id;
      return (glassesOn && item.supportsGlasses) ? (item.id + ':glasses') : item.id;
    }
    function updatePreview(item) {
      if (!item) return;
      $ov.find('.ru-av-preview').html(renderItemSvg(item, false));
      var subText = item.emoji + ' ' + item.name + (!isKids && glassesOn && item.supportsGlasses ? ' (в очках)' : '');
      $ov.find('.ru-av-sub').text(subText);
    }
    function closeModal(pickedVal) {
      if (closed) return;
      closed = true;
      avatarShowcaseOpen = false;
      $ov.remove();
      try {
        if (window.Lampa && Lampa.Controller) {
          Lampa.Controller.toggle(prevCtrl || 'content');
        }
      } catch (eR) {}
      if (typeof onDone === 'function') onDone(pickedVal || null);
    }
    function pickItem(item) {
      if (!item) return;
      var val = getFullValue(item);
      if (isKids) {
        updateAccountRecord(acc.id, { kidsAvatar: val });
        if (typeof pushProfileMetaToServer === 'function') pushProfileMetaToServer(getAccountById(acc.id) || acc, { kidsAvatar: val });
      } else {
        updateAccountRecord(acc.id, { avatar: val });
        if (typeof pushProfileMetaToServer === 'function') pushProfileMetaToServer(getAccountById(acc.id) || acc, { avatar: val });
        if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
        if (typeof scheduleSyncPush === 'function') scheduleSyncPush('account_avatar', 900);
      }
      if (typeof updateHeaderAccountIcon === 'function') updateHeaderAccountIcon();
      noty('Иконка обновлена: ' + item.emoji + ' ' + item.name + (!isKids && glassesOn && item.supportsGlasses ? ' (в очках)' : ''));
      closeModal(val);
    }

    function applyFocus() {
      $ov.find('.focus').removeClass('focus');
      var $barEls = $ov.find('.ru-av-bar > *');
      var $cards = $ov.find('.ru-av-grid .ru-av-card');
      if (focusZone === 'bar') {
        if (barFocusIdx < 0) barFocusIdx = 0;
        if (barFocusIdx >= $barEls.length) barFocusIdx = Math.max(0, $barEls.length - 1);
        $barEls.eq(barFocusIdx).addClass('focus');
      } else {
        if (gridFocusIdx < 0) gridFocusIdx = 0;
        if (gridFocusIdx >= $cards.length) gridFocusIdx = Math.max(0, $cards.length - 1);
        var $c = $cards.eq(gridFocusIdx).addClass('focus');
        var vis = getVisibleItems();
        if (vis[gridFocusIdx]) updatePreview(vis[gridFocusIdx]);
        try {
          if ($c[0] && typeof $c[0].scrollIntoView === 'function') {
            $c[0].scrollIntoView({ block: 'nearest', behavior: 'auto' });
          }
        } catch (eSc) {}
      }
    }

    function renderAll(selectCurrentInGrid) {
      var showGlassesBtn = (!isKids && (activeGroup === 'men' || activeGroup === 'women'));
      var barHtml = '';
      for (var i = 0; i < groups.length; i++) {
        var g = groups[i];
        barHtml += '<div class="ru-av-tab' + (g.id === activeGroup ? ' is-active' : '') + '" data-group="' + g.id + '">' + escapeHtmlSimple(g.title) + '</div>';
      }
      if (showGlassesBtn) {
        barHtml += '<div class="ru-av-glasses' + (glassesOn ? ' is-on' : '') + '" data-act="glasses">👓 Очки: ' + (glassesOn ? 'ВКЛ' : 'ВЫКЛ') + '</div>';
      }
      barHtml += '<div class="ru-av-close" data-act="close">✕ Закрыть</div>';
      $ov.find('.ru-av-bar').html(barHtml);

      var vis = getVisibleItems();
      var gridHtml = '';
      var matchedIdx = 0;
      for (var k = 0; k < vis.length; k++) {
        var it = vis[k];
        var isSel = (it.id === curParsed.baseId) && (isKids || (!it.supportsGlasses) || (glassesOn === curParsed.glasses));
        if (it.id === curParsed.baseId) matchedIdx = k;
        gridHtml +=
          '<div class="ru-av-card' + (isSel ? ' is-selected' : '') + '" data-idx="' + k + '">' +
            (isSel ? '<div class="ru-av-card-check">✓</div>' : '') +
            '<div class="ru-av-card-ico">' + renderItemSvg(it, false) + '</div>' +
            '<div class="ru-av-card-name">' + escapeHtmlSimple(it.name) + '</div>' +
          '</div>';
      }
      $ov.find('.ru-av-grid').html(gridHtml);
      if (selectCurrentInGrid) gridFocusIdx = matchedIdx;
      else if (gridFocusIdx >= vis.length) gridFocusIdx = Math.max(0, vis.length - 1);
      if (vis[gridFocusIdx]) updatePreview(vis[gridFocusIdx]);

      // Bind clicks / taps
      $ov.find('.ru-av-tab').on('click', function () {
        var grp = $(this).attr('data-group');
        if (grp && grp !== activeGroup) {
          activeGroup = grp;
          gridFocusIdx = 0;
          renderAll(false);
          applyFocus();
        }
      });
      $ov.find('.ru-av-glasses').on('click', function () {
        glassesOn = !glassesOn;
        renderAll(false);
        applyFocus();
      });
      $ov.find('.ru-av-close').on('click', function () { closeModal(null); });
      $ov.find('.ru-av-card').on('click', function () {
        var idx = parseInt($(this).attr('data-idx'), 10);
        var listNow = getVisibleItems();
        if (!isNaN(idx) && listNow[idx]) pickItem(listNow[idx]);
      });
    }

    $ov.on('click', function (e) {
      if (e && e.target === $ov[0]) closeModal(null);
    });

    renderAll(true);
    applyFocus();

    if (window.Lampa && Lampa.Controller) {
      Lampa.Controller.add('ru_avatar_picker', {
        toggle: function () { applyFocus(); },
        left: function () {
          if (focusZone === 'bar') {
            var $b = $ov.find('.ru-av-bar > *');
            barFocusIdx = (barFocusIdx - 1 + $b.length) % $b.length;
          } else {
            var $c = $ov.find('.ru-av-grid .ru-av-card');
            if ($c.length) gridFocusIdx = (gridFocusIdx - 1 + $c.length) % $c.length;
          }
          applyFocus();
        },
        right: function () {
          if (focusZone === 'bar') {
            var $b = $ov.find('.ru-av-bar > *');
            barFocusIdx = (barFocusIdx + 1) % $b.length;
          } else {
            var $c = $ov.find('.ru-av-grid .ru-av-card');
            if ($c.length) gridFocusIdx = (gridFocusIdx + 1) % $c.length;
          }
          applyFocus();
        },
        up: function () {
          if (focusZone === 'grid') {
            var cols = getGridCols();
            if (gridFocusIdx >= cols) {
              gridFocusIdx -= cols;
            } else {
              focusZone = 'bar';
            }
          }
          applyFocus();
        },
        down: function () {
          if (focusZone === 'bar') {
            focusZone = 'grid';
          } else {
            var cols = getGridCols();
            var $c = $ov.find('.ru-av-grid .ru-av-card');
            if (gridFocusIdx + cols < $c.length) gridFocusIdx += cols;
          }
          applyFocus();
        },
        enter: function () {
          if (focusZone === 'bar') {
            var $el = $ov.find('.ru-av-bar > *').eq(barFocusIdx);
            if ($el.length) $el.trigger('click');
          } else {
            var vis = getVisibleItems();
            if (vis[gridFocusIdx]) pickItem(vis[gridFocusIdx]);
          }
        },
        back: function () { closeModal(null); }
      });
      Lampa.Controller.toggle('ru_avatar_picker');
    }
  }


  // --- Модальное окно 4-значного PIN-кода (клавиатура 3×4, пульт + тач) ---

  function linkDeviceAccountsOnServer(cb) {
    try {
      var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
      if (list.length < 2) { if (cb) cb(0); return; }
      var active = getActiveAccount();
      var srv = getEffectiveServerUrl(active);
      var myTok = String((active && (active.token || active.key)) || '').trim();
      if (!srv || !myTok) { if (cb) cb(0); return; }

      var tokens = [];
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        var aSrv = getEffectiveServerUrl(a);
        var aTok = String((a.token || a.key) || '').trim();
        if (aTok && aSrv === srv && tokens.indexOf(aTok) === -1) {
          tokens.push(aTok);
        }
      }
      if (tokens.length < 2) { if (cb) cb(0); return; }

      httpJsonRequest('POST', srv + '/api/friends/link-device-accounts', myTok, { tokens: tokens }, 7000, function (err, status, data) {
        var linked = (!err && status === 200 && data && data.ok) ? Number(data.linked || 0) : 0;
        if (linked > 0 && typeof refreshFriendsAndRecs === 'function') {
          refreshFriendsAndRecs({ force: true, allowPopup: false });
        }
        if (cb) cb(linked);
      });
    } catch (e) {
      if (cb) cb(0);
    }
  }

  function promptLinkNewProfileAsFriend(newAccName) {
    var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
    if (list.length < 2 || !window.Lampa || !Lampa.Select) return;
    Lampa.Select.show({
      title: 'Добавить «' + newAccName + '» в друзья остальным профилям на устройстве?',
      items: [
        { title: '✅ Да, подружить профили', subtitle: 'Сможете сразу делиться рекомендациями друг с другом', yes: true },
        { title: 'Нет, позже', yes: false }
      ],
      onSelect: function (a) {
        if (a && a.yes) {
          linkDeviceAccountsOnServer(function (cnt) {
            if (cnt > 0) noty('🤝 Профили на устройстве добавлены в друзья (' + cnt + ')');
          });
        }
      },
      onBack: function () { backToController('content'); }
    });
  }

  // --- v0.99.30: Гибкая связка профилей «многие-ко-многим» (взрослые <-> взрослые и дети, изоляция детей) ---
  function syncLinkedProfilesToServer(cb) {
    try {
      var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
      if (list.length < 2) { if (cb) cb(0); return; }
      var active = getActiveAccount();
      var srv = getEffectiveServerUrl(active);
      var myTok = String((active && (active.token || active.key)) || '').trim();
      if (!srv || !myTok || typeof httpJsonRequest !== 'function') { if (cb) cb(0); return; }
      var profiles = [];
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        var aSrv = getEffectiveServerUrl(a);
        var aTok = String((a && (a.token || a.key)) || '').trim();
        if (aSrv === srv && aTok) {
          profiles.push({
            token: aTok,
            isKids: !!a.isKids,
            kidsAge: a.kidsAge || '0_6',
            avatar: a.avatar || 'torsher',
            kidsAvatar: a.kidsAvatar || 'cat',
            kidsColor: a.kidsColor || ''
          });
        }
      }
      if (profiles.length < 2) { if (cb) cb(0); return; }
      httpJsonRequest('POST', srv + '/api/family/link-profiles', myTok, { profiles: profiles }, 7000, function (err, status, data) {
        var cnt = (!err && status === 200 && data && data.ok) ? Number(data.linkedCount || 0) : 0;
        if (cb) cb(cnt);
      });
    } catch (e) {
      if (cb) cb(0);
    }
  }

  function claimSelectedLinkedProfiles(adultAcc, selectedProfiles, onDone) {
    if (!adultAcc || adultAcc.isKids || !Array.isArray(selectedProfiles) || !selectedProfiles.length) {
      if (typeof onDone === 'function') onDone(0);
      return;
    }
    var srv = getEffectiveServerUrl(adultAcc);
    var tok = String((adultAcc.token || adultAcc.key) || '').trim();
    if (!srv || !tok) { if (typeof onDone === 'function') onDone(0); return; }
    var ids = selectedProfiles.map(function (p) { return p.id; });
    var devName = 'Lampa';
    try {
      if (window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function') {
        if (Lampa.Platform.is('android')) devName = 'Lampa Android';
        else if (Lampa.Platform.is('tizen')) devName = 'Lampa Samsung TV';
        else if (Lampa.Platform.is('webos')) devName = 'Lampa LG TV';
      }
    } catch (e) {}
    httpJsonRequest('POST', srv + '/api/family/claim-profiles', tok, { userIds: ids, deviceName: devName }, 8000, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok || !Array.isArray(data.claimed)) {
        noty('Не удалось подтянуть профили с сервера');
        if (typeof onDone === 'function') onDone(0);
        return;
      }
      var list = getAccountsList();
      var added = 0;
      var addedAnyKids = false;
      for (var i = 0; i < data.claimed.length; i++) {
        var c = data.claimed[i];
        if (!c || !c.token) continue;
        var exists = list.some(function (x) {
          return (x.userId && x.userId === c.id) || (x.login && c.login && x.login === c.login);
        });
        if (exists) continue;
        var isK = !!c.isKids;
        var distinctColor = pickDistinctProfileColor(list, isK);
        var distinctAv = isK ? pickDistinctKidsAvatar(list) : 'cat';
        var useCol = (isK && c.kidsColor && c.kidsColor !== '#f97316' && c.kidsColor !== '#f59e0b') ? c.kidsColor : distinctColor;
        list.push({
          id: 'acc_' + Date.now() + '_' + i,
          name: c.name || 'Профиль',
          login: c.login || '',
          userId: c.id || '',
          server: srv,
          key: '',
          token: c.token,
          color: useCol,
          isKids: isK,
          kidsAge: c.kidsAge || '0_6',
          avatar: (!isK && c.avatar && /^[a-z0-9_]{2,32}(:glasses)?$/.test(c.avatar)) ? c.avatar : '',
          kidsAvatar: (isK && c.kidsAvatar && c.kidsAvatar !== 'cat') ? c.kidsAvatar : distinctAv,
          kidsColor: isK ? useCol : '',
          pinHash: typeof c.pinHash === 'string' ? c.pinHash : '',
          lastSyncAt: 0,
          lastSyncStatus: 'ok',
          dirty: false
        });
        added++;
        if (isK) addedAnyKids = true;
      }
      if (added > 0) {
        saveAccountsList(list);
        updateHeaderAccountIcon();
        noty('✅ Добавлено профилей: ' + added);
      }
      var finishClaim = function () {
        if (added > 0) {
          // Откладываем фоновую синхронизацию, чтобы не фризить прокрутку и пульт сразу после добавления
          setTimeout(function () {
            try { syncAllAccounts({ reason: 'claim_linked', manual: false }); } catch (eS) {}
          }, 1500);
        }
        if (typeof onDone === 'function') onDone(added);
      };
      if (addedAnyKids) {
        // Небольшая пауза даёт Lampa корректно закрыть Select перед открытием диалога PIN (защита кнопки «Назад» на ТВ)
        setTimeout(function () {
          maybeOfferAdultPinSetup(finishClaim);
        }, 180);
      } else {
        finishClaim();
      }
    });
  }

  function promptClaimLinkedProfiles(adultAcc, linkedList, onDone) {
    if (!adultAcc || adultAcc.isKids || !Array.isArray(linkedList) || !linkedList.length || !window.Lampa || !Lampa.Select) {
      if (typeof onDone === 'function') onDone(0);
      return;
    }
    var list = getAccountsList();
    var missing = linkedList.filter(function (p) {
      if (!p || !p.id) return false;
      return !list.some(function (x) {
        return (x.userId && x.userId === p.id) || (x.login && p.login && x.login === p.login);
      });
    });
    if (!missing.length) {
      if (typeof onDone === 'function') onDone(0);
      return;
    }
    var namesPreview = missing.map(function (p) { return (p.isKids ? '🧸 ' : '👤 ') + p.name; }).join(', ');
    var items = [
      { title: '✅ Добавить все (' + missing.length + ')', subtitle: namesPreview, act: 'all' }
    ];
    if (missing.length > 1) {
      items.push({ title: '☑ Выбрать нужные вручную…', subtitle: 'Добавить только часть профилей на это устройство', act: 'pick' });
    }
    items.push({ title: 'Не сейчас', subtitle: 'Позже можно подтянуть в Настройки → Профили и синхронизация', act: 'skip' });

    Lampa.Select.show({
      title: 'Найдены связанные профили (' + missing.length + ')',
      _ru_custom_select: true,
      items: items,
      onSelect: function (a) {
        if (!a || a.act === 'skip') {
          if (typeof onDone === 'function') onDone(0);
          return;
        }
        if (a.act === 'all') {
          claimSelectedLinkedProfiles(adultAcc, missing, onDone);
          return;
        }
        if (a.act === 'pick') {
          var chosenMap = {};
          missing.forEach(function (p) { chosenMap[p.id] = true; });
          function openPickStep() {
            var pItems = missing.map(function (p) {
              var on = !!chosenMap[p.id];
              return {
                title: (on ? '☑ ' : '⬜ ') + (p.isKids ? '🧸 ' : '👤 ') + p.name,
                subtitle: p.isKids ? 'Детский профиль' : 'Взрослый профиль',
                toggleId: p.id
              };
            });
            var cnt = missing.filter(function (p) { return chosenMap[p.id]; }).length;
            pItems.push({ title: '✅ Добавить выбранные (' + cnt + ')', act: 'confirm' });
            Lampa.Select.show({
              title: 'Выберите профили для добавления',
              _ru_custom_select: true,
              items: pItems,
              onSelect: function (ch) {
                if (!ch) return;
                if (ch.toggleId) {
                  chosenMap[ch.toggleId] = !chosenMap[ch.toggleId];
                  setTimeout(openPickStep, 40);
                  return;
                }
                if (ch.act === 'confirm') {
                  var sel = missing.filter(function (p) { return chosenMap[p.id]; });
                  claimSelectedLinkedProfiles(adultAcc, sel, onDone);
                }
              },
              onBack: function () { if (typeof onDone === 'function') onDone(0); else backToController('content'); }
            });
          }
          openPickStep();
        }
      },
      onBack: function () { if (typeof onDone === 'function') onDone(0); else backToController('content'); }
    });
  }

  function openLinkedProfilesSettingsMenu(acc) {
    var targetAcc = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!targetAcc) return;
    if (targetAcc.isKids) {
      noty('Связанные профили доступны только для взрослых аккаунтов');
      return;
    }
    var srv = getEffectiveServerUrl(targetAcc);
    var tok = String((targetAcc.token || targetAcc.key) || '').trim();
    if (!srv || !tok) {
      noty('Сначала войдите в сетевой аккаунт');
      return;
    }
    noty('Проверяю связанные профили на сервере…');
    httpJsonRequest('GET', srv + '/api/family/linked-profiles', tok, null, 7000, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok) {
        noty('Не удалось получить список (обновите сервер до v8.6)');
        return;
      }
      var profs = Array.isArray(data.profiles) ? data.profiles : [];
      if (!profs.length) {
        noty('На сервере пока нет связанных профилей для «' + targetAcc.name + '»');
        return;
      }
      var items = [
        { title: '⬇ Подтянуть недостающие профили на это устройство', subtitle: 'Добавить профили с других ваших устройств без ввода ключей', act: 'pull' }
      ];
      profs.forEach(function (p) {
        items.push({
          title: '✕ Отвязать: ' + (p.isKids ? '🧸 ' : '👤 ') + p.name,
          subtitle: 'Больше не предлагать этот профиль при входе на новых устройствах',
          act: 'unlink',
          uid: p.id,
          uname: p.name
        });
      });
      Lampa.Select.show({
        title: 'Связанные профили (' + profs.length + ')',
        _ru_custom_select: true,
        items: items,
        onSelect: function (ch) {
          if (!ch) return;
          if (ch.act === 'pull') {
            promptClaimLinkedProfiles(targetAcc, profs);
          } else if (ch.act === 'unlink' && ch.uid) {
            httpJsonRequest('POST', srv + '/api/family/unlink-profile', tok, { userId: ch.uid }, 6000, function (e2, st2, d2) {
              if (!e2 && st2 === 200 && d2 && d2.ok) {
                noty('Отвязано: ' + ch.uname);
              } else {
                noty('Ошибка отвязки');
              }
            });
          }
        },
        onBack: function () { backToController('content'); }
      });
    });
  }

  // --- Мультиустройства (Гибрид В): профиль качества устройства + мост таймкодов ---
