// === MODULE: 04_ui_events_menu.js — Стартовое окно, кнопки карточки, события приложения и меню ===
  function showModeModal() {
    try {
      if (getStartMode() !== 'ask') return;
      var now = Date.now();
      if (isModalOpen || now - lastModalAt < 1500) return;
      if (!window.Lampa || !Lampa.Select || typeof Lampa.Select.show !== 'function') return;

      injectStyles();
      closeSelectOnly();

      isModalOpen = true;
      sessionModalShown = true;
      lastModalAt = now;
      modalFocusRestores = 0;

      var openedAt = now;
      var autoMode = getLastModalMode();
      var autoTitle = getTitleForMode(autoMode);
      var closed = false;
      var countdown = null;
      var watchdog = null;
      var timerCancelled = false;
      var rememberChoice = false;
      var reopenAttempts = 0;
      var MAX_REOPEN = 4;
      var lastRenderAt = 0;
      var keyNs = '.ruStartSel' + now;

      var timerSec = (typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) ? 0 : (function () {
        try {
          var v = parseInt(Lampa.Storage.get(PLUGIN_ID + '_start_timer_sec', '5'), 10);
          return isNaN(v) ? 5 : Math.max(0, Math.min(30, v));
        } catch (e) { return 5; }
      })();
      var remainingSec = timerSec;

      function stopAll() {
        if (countdown) { countdown.stop(); countdown = null; }
        if (watchdog) { clearInterval(watchdog); watchdog = null; }
        try { if (typeof window.$ === 'function') $(document).off(keyNs); } catch (e) {}
      }

      function cancelTimer() {
        if (timerCancelled) return;
        timerCancelled = true;
        if (countdown) { countdown.stop(); countdown = null; }
        try {
          if (typeof window.$ === 'function') {
            $('.selectbox__title').text('Торшер ' + PLUGIN_VER + ' — выбор главной');
          }
        } catch (e) {}
      }

      function runPendingStartupSync() {
        if (startupSyncPending) {
          startupSyncPending = false;
          setTimeout(function () { syncAllAccounts({ reason: 'startup', manual: false }); }, 600);
        }
      }

      function applyMode(newMode, forceSaveFlag) {
        if (closed) return;
        closed = true;
        isModalOpen = false;
        stopAll();

        if (newMode === '__other__') {
          openOtherStartModesPicker(false, autoMode);
          return;
        }

        var shouldSaveStart = (typeof forceSaveFlag === 'boolean') ? forceSaveFlag : rememberChoice;
        setLastModalMode(newMode);
        if (shouldSaveStart && isValidConcreteMode(newMode)) {
          try {
            Lampa.Storage.set(PLUGIN_ID + '_start_mode', newMode);
            if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
            if ((typeof isLocalHomePerDevice !== 'function' || !isLocalHomePerDevice()) && typeof scheduleSyncPush === 'function') {
              scheduleSyncPush('start_mode', 1200);
            }
            noty('✅ Главная сохранена: ' + getTitleForMode(newMode));
          } catch (e) {}
        }

        var needReload = lastRenderedMode !== newMode;
        currentMode = newMode;
        backToController('content');
        if (needReload) reloadMain(newMode, false);
        setTimeout(addLeftMenuButtons, 200);
        runPendingStartupSync();
      }

      function confirmSaveStartModeStep(pickedMode) {
        if (closed) return;
        cancelTimer();
        var pickedTitle = getTitleForMode(pickedMode);
        lastRenderAt = Date.now();
        Lampa.Select.show({
          _ruOwn: true,
          _ru_custom_select: true,
          title: 'Открыть «' + pickedTitle + '» — сохранить и больше не спрашивать?',
          items: [
            { title: '✅ Сохранить и больше не спрашивать', subtitle: 'Всегда открывать «' + pickedTitle + '» при запуске', save: true, selected: true },
            { title: '▶ Только на этот раз (спрашивать снова)', subtitle: 'При следующем запуске снова показать выбор', save: false }
          ],
          onSelect: function (c) {
            if (!c) return;
            applyMode(pickedMode, !!c.save);
          },
          onBack: function () {
            if (closed) return;
            setTimeout(function () {
              if (!closed) renderSelect(false);
            }, 40);
          }
        });
      }

      function attachBackdropGuard() {
        try {
          if (typeof window.$ !== 'function') return;
          var $layer = $('.selectbox__layer');
          if (!$layer.length) return;
          var layerEl = $layer[0];
          if (layerEl && !layerEl._ruGuardAttached) {
            layerEl._ruGuardAttached = true;
            var guardFn = function (ev) {
              if (closed) return;
              if (!timerCancelled || (Date.now() - openedAt < 2500)) {
                if (ev) {
                  if (typeof ev.preventDefault === 'function') ev.preventDefault();
                  if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
                  else if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
                }
                cancelTimer();
              }
            };
            layerEl.addEventListener('mousedown', guardFn, true);
            layerEl.addEventListener('pointerdown', guardFn, true);
            layerEl.addEventListener('touchstart', guardFn, true);
            layerEl.addEventListener('click', guardFn, true);
            layerEl.addEventListener('touchend', guardFn, true);
          }
        } catch (e) {}
      }

      function renderSelect(withTimer) {
        if (closed) return;
        lastRenderAt = Date.now();
        var items = [
          { title: 'Наше кино', mode: 'ru', selected: autoMode === 'ru' },
          { title: 'Мир', mode: 'world', selected: autoMode === 'world' },
          { title: 'Комбинация', mode: 'combo', selected: autoMode === 'combo' },
          { title: 'Стандарт', mode: 'standard', selected: autoMode === 'standard' },
          { title: 'Другие варианты', mode: '__other__' }
        ];
        try {
          var _curAccModal = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
          var _hasCloudModal = !!(_curAccModal && (_curAccModal.token || _curAccModal.key));
          if (!_hasCloudModal && typeof openOnboardingWizard === 'function') {
            items.push({
              title: '☁️ Подключить сервер синхронизации',
              subtitle: 'Войти в аккаунт и загрузить профили/списки с сервера',
              mode: '__connect_server__'
            });
          }
        } catch (eSrvItem) {}

        Lampa.Select.show({
          _ruOwn: true,
          title: withTimer
            ? ('Торшер ' + PLUGIN_VER + ' — ' + autoTitle + ' (' + remainingSec + 'с)')
            : ('Торшер ' + PLUGIN_VER + ' — выбор главной'),
          items: items,
          onSelect: function (a) {
            if (!a || !a.mode) return;
            if (a.mode === '__other__') {
              applyMode('__other__');
              return;
            }
            if (a.mode === '__connect_server__') {
              closed = true;
              isModalOpen = false;
              stopAll();
              closeSelectOnly();
              setTimeout(function () {
                if (typeof openOnboardingWizard === 'function') openOnboardingWizard({ mode: 'first_run' });
              }, 120);
              return;
            }
            confirmSaveStartModeStep(a.mode);
          },
          onBack: function () {
            if (closed) return;
            if (Date.now() - lastRenderAt < 350) {
              setTimeout(function () {
                if (!closed && typeof window.$ === 'function' && $('.selectbox').length === 0 && reopenAttempts < MAX_REOPEN) {
                  reopenAttempts += 1;
                  renderSelect(!timerCancelled && timerSec > 0);
                }
              }, 80);
              return;
            }
            closed = true;
            isModalOpen = false;
            stopAll();
            backToController('content');
            runPendingStartupSync();
          }
        });
        setTimeout(attachBackdropGuard, 30);
      }

      renderSelect(timerSec > 0);

      if (typeof window.$ === 'function') {
        $(document).on('keydown' + keyNs + ' pointerdown' + keyNs, function () {
          if (Date.now() - openedAt > 250) cancelTimer();
        });
      }

      // Сторож (Вариант Б): если фоновая загрузка main или другой плагин Lampa
      // закрыли .selectbox или увели контроллер со 'select' без действия пользователя — восстанавливаем окно.
      watchdog = setInterval(function () {
        if (closed) {
          if (watchdog) { clearInterval(watchdog); watchdog = null; }
          return;
        }
        try {
          if (typeof window.$ !== 'function') return;
          var hasBox = $('.selectbox').length > 0;
          if (!hasBox) {
            if (Date.now() - lastRenderAt > 220 && reopenAttempts < MAX_REOPEN) {
              reopenAttempts += 1;
              renderSelect(!timerCancelled && timerSec > 0);
            } else if (reopenAttempts >= MAX_REOPEN && Date.now() - lastRenderAt > 1200) {
              closed = true;
              isModalOpen = false;
              stopAll();
              runPendingStartupSync();
            }
          } else {
            attachBackdropGuard();
            if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') {
              var en = Lampa.Controller.enabled();
              if (en && en.name && en.name !== 'select' && modalFocusRestores < 16) {
                modalFocusRestores += 1;
                backToController('select');
              }
            }
          }
        } catch (e) {}
      }, 250);

      if (timerSec > 0) {
        countdown = createCountdown(
          timerSec,
          function (left) {
            remainingSec = left;
            if (!closed && !timerCancelled && typeof window.$ === 'function') {
              $('.selectbox__title').text('Торшер ' + PLUGIN_VER + ' — ' + autoTitle + ' (' + left + 'с)');
            }
          },
          function () {
            closeSelectOnly();
            applyMode(autoMode);
          },
          function () {
            return !closed;
          },
          null
        );
      } else {
        timerCancelled = true;
      }
    } catch (e) {
      logWarn('showModeModal', e);
      isModalOpen = false;
    }
  }
  function handleAppResume() {
    try {
      var sm = getStartMode();
      var active = getActiveAct();

      if (lastHiddenAt > 0 && (Date.now() - lastHiddenAt >= 30 * 1000)) {
        if (typeof syncAllAccounts === 'function') {
          setTimeout(function () { syncAllAccounts({ reason: 'resume', manual: false }); }, 400);
        }
      }
      if (active && active.component !== 'main') return;
      if (isBlockingOverlayActive()) return;
      if (typeof pendingHotInstallStartup !== 'undefined' && pendingHotInstallStartup && typeof consumePendingHotInstallStartup === 'function') {
        if (consumePendingHotInstallStartup()) return;
      }
      if (typeof shouldRunFirstOnboarding === 'function' && shouldRunFirstOnboarding() && typeof openOnboardingWizard === 'function') {
        setTimeout(function () {
          if (!isBlockingOverlayActive()) openOnboardingWizard({ mode: 'first_run' });
        }, 250);
        return;
      }
      if (sm === 'ask') {
        var awayLongEnough = lastHiddenAt > 0 && (Date.now() - lastHiddenAt >= MODAL_RESUME_COOLDOWN_MS);
        if (!sessionModalShown || awayLongEnough) {
          setTimeout(showModeModal, 300);
        }
      } else if (sm !== 'standard') {
        setTimeout(ensureCustomMainIfNeeded, 300);
      }
    } catch (e) {
      logWarn('handleAppResume', e);
    }
  }

  // --- Кнопки в карточке фильма ---

  function updateToggleBtn($btn, active, activeText, inactiveText) {
    $btn.find('span').text(active ? activeText : inactiveText);
    $btn.toggleClass('ru-is-active', !!active);
  }

  function injectCardButtons(e) {
    try {
      if (!e || !e.data || !e.data.movie || !e.object || !e.object.activity) return;
      var card = e.data.movie;
      lastOpenedCard = card;
      if (typeof requestBackgroundPull === 'function') {
        requestBackgroundPull('open_card', 20000);
      }

      var $render = e.object.activity.render();
      if (!$render || !$render.length || $render.find('.button--ru-watched').length) return;

      var $buttons = $render.find('.full-start-new__buttons, .full-start__buttons').first();
      if (!$buttons.length) return;

      // Отключаем и скрываем встроенные кнопки Lampa «Избранное» и «Ещё»
      var $book = $buttons.find('.button--book');
      if ($book.length) {
        $book.removeClass('selector').addClass('hide').css('display', 'none').off();
      }
      var $opts = $buttons.find('.button--options, .button--reaction, .button--reactions, .button--subscribe, .view--subscribe');
      if ($opts.length) {
        $opts.removeClass('selector').addClass('hide').css('display', 'none').off();
      }
      // На случай нестандартного класса кнопки «Реакции» в форках Lampa
      $buttons.children().each(function () {
        var $b = $(this);
        if ($b.hasClass('button--ru-favorite') || $b.hasClass('button--ru-watching') || $b.hasClass('button--ru-watched') || $b.hasClass('button--ru-hidden') || $b.hasClass('button--ru-download') || $b.hasClass('button--ru-recommend') || $b.hasClass('button--ru-more')) return;
        var txt = String($b.text() || '').trim().toLowerCase();
        if (txt === 'реакции' || txt === 'reactions') {
          $b.removeClass('selector').addClass('hide').css('display', 'none').off();
        }
      });

      // Кнопки в карточке: Play (лучший торрент), Список торрентов (иконка списка), Скачать (в торрент-клиент)
      setTimeout(function () {
        try {
          var $playBtns = $buttons.find('.button--play');
          if (isPlayDirectTorrentsEnabled() && $playBtns.length) {
            $playBtns.off('hover:enter').on('hover:enter', function () {
              launchBestTorrentFlow(card, 'watch');
            });
          }

          var torListIcon =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line>' +
            '<circle cx="3.5" cy="6" r="1.2" fill="currentColor"></circle><circle cx="3.5" cy="12" r="1.2" fill="currentColor"></circle><circle cx="3.5" cy="18" r="1.2" fill="currentColor"></circle></svg>';

          var dlIcon =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>' +
            '<polyline points="7 10 12 15 17 10"></polyline>' +
            '<line x1="12" y1="15" x2="12" y2="3"></line></svg>';

          var $existingTor = $buttons.find('.view--torrent, .button--ru-torrents');
          var $anchorAfterTor = null;
          if ($existingTor.length) {
            // Заменяем иконку штатной кнопки торрентов на иконку списка
            var $firstTor = $existingTor.first();
            $firstTor.find('svg').first().replaceWith(torListIcon);
            $anchorAfterTor = $firstTor;
          } else {
            var $btnTorList = $('<div class="full-start__button selector button--ru-torrents">' + torListIcon + '<span>Список торрентов</span></div>');
            $btnTorList.on('hover:enter', function () {
              openDirectTorrentSearch(card);
            });
            if ($playBtns.length) $playBtns.first().after($btnTorList);
            else $buttons.prepend($btnTorList);
            $anchorAfterTor = $btnTorList;
          }

          if (!$buttons.find('.button--ru-download').length) {
            var $btnDownload = $('<div class="full-start__button selector button--ru-download">' + dlIcon + '<span>Скачать</span></div>');
            var dlLongUntil = 0;
            var dlTouchTimer = null;
            function triggerDownloadLongCopy(ev) {
              dlLongUntil = Date.now() + 700;
              if (ev && typeof ev.preventDefault === 'function') {
                try { ev.preventDefault(); } catch (eP) {}
              }
              try { if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(25); } catch (eV) {}
              try {
                $btnDownload.css('opacity', '0.55');
                setTimeout(function () { try { $btnDownload.css('opacity', ''); } catch (eO) {} }, 220);
              } catch (eFx) {}
              launchBestTorrentFlow(card, 'copy_magnet');
            }
            $btnDownload.on('hover:long', function (e) {
              triggerDownloadLongCopy(e);
            });
            $btnDownload.on('contextmenu', function (e) {
              triggerDownloadLongCopy(e);
              return false;
            });
            $btnDownload.on('touchstart', function () {
              if (dlTouchTimer) clearTimeout(dlTouchTimer);
              dlTouchTimer = setTimeout(function () {
                dlTouchTimer = null;
                triggerDownloadLongCopy(null);
              }, 550);
            });
            $btnDownload.on('touchend touchcancel touchmove', function (e) {
              if (dlTouchTimer) { clearTimeout(dlTouchTimer); dlTouchTimer = null; }
              if (Date.now() < dlLongUntil && e && typeof e.preventDefault === 'function') {
                try { e.preventDefault(); } catch (eP2) {}
              }
            });
            $btnDownload.on('hover:enter', function () {
              if (Date.now() < dlLongUntil) return;
              launchBestTorrentFlow(card, 'download');
            });
            if ($anchorAfterTor && $anchorAfterTor.length) $anchorAfterTor.after($btnDownload);
            else if ($playBtns.length) $playBtns.first().after($btnDownload);
            else $buttons.prepend($btnDownload);
          }
          // Гарантируем порядок сразу после «Скачать»: Избранное → Рекомендовать → Смотрю сейчас → Просмотрено → Скрыть → [Вся серия] → Ещё
          var $dlAnchor = $buttons.find('.button--ru-download').first();
          if ($dlAnchor.length && $btnFavorite && $btnFavorite.length) {
            $dlAnchor.after($btnFavorite);
            $btnFavorite.after($btnRecommend);
            $btnRecommend.after($btnWatching);
            $btnWatching.after($btnWatched);
            $btnWatched.after($btnHidden);
            if ($btnCol && $btnCol.length) {
              $btnHidden.after($btnCol);
              $btnCol.after($btnMore);
            } else {
              $btnHidden.after($btnMore);
            }
          }
          if (typeof layoutAdaptiveCardButtons === 'function') layoutAdaptiveCardButtons();


        } catch (pe) {
          logWarn('bindDirectPlayTorrent', pe);
        }
      }, 120);

      var starIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
      var eyeIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
      var checkIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="20 6 9 17 4 12"></polyline></svg>';
      var listIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line>' +
        '<line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>';

      var $btnFavorite = $('<div class="full-start__button selector button--ru-favorite">' + starIcon + '<span></span></div>');
      var sendIcon = svg24('<line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>');
      var moreIcon = svg24('<circle cx="5" cy="12" r="1.8" fill="currentColor" stroke="none"></circle><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"></circle><circle cx="19" cy="12" r="1.8" fill="currentColor" stroke="none"></circle>');
      var $btnRecommend = $('<div class="full-start__button selector button--ru-recommend">' + sendIcon + '<span>Посоветовать</span></div>');
      var $btnWatching = $('<div class="full-start__button selector button--ru-watching">' + eyeIcon + '<span></span></div>');
      var trashIcon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="3 6 5 6 21 6"></polyline>' +
        '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
        '<path d="M10 11v6"></path><path d="M14 11v6"></path>' +
        '<path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>';

      var $btnWatched = $('<div class="full-start__button selector button--ru-watched">' + checkIcon + '<span></span></div>');
      var $btnHidden = $('<div class="full-start__button selector button--ru-hidden">' + trashIcon + '<span></span></div>');
      var $btnMore = $('<div class="full-start__button selector button--ru-more ru-btn-overflow-hidden">' + moreIcon + '<span class="ru-more-dot"></span><span>Ещё</span></div>');

      var overflowHiddenIds = [];

      function updateMoreDotIndicator() {
        var $dot = $btnMore.find('.ru-more-dot');
        $dot.removeClass('ru-more-dot--blue ru-more-dot--green ru-more-dot--red ru-more-dot--purple ru-more-dot--gold');
        if (overflowHiddenIds.indexOf('watching') !== -1 && isCardWatching(card)) {
          $dot.addClass('ru-more-dot--blue');
        } else if (overflowHiddenIds.indexOf('watched') !== -1 && isCardWatched(card)) {
          $dot.addClass('ru-more-dot--green');
        } else if (overflowHiddenIds.indexOf('favorite') !== -1 && isCardFavorite(card)) {
          $dot.addClass('ru-more-dot--gold');
        } else if (overflowHiddenIds.indexOf('hidden') !== -1 && isCardHidden(card)) {
          $dot.addClass('ru-more-dot--red');
        }
      }

      function syncCardStateButtons() {
        updateToggleBtn($btnFavorite, isCardFavorite(card), 'Избранное ✓', 'Избранное');
        updateToggleBtn($btnWatching, isCardWatching(card), 'Смотрю ✓', 'Смотрю');
        updateToggleBtn($btnWatched, isCardWatched(card), 'Просмотрено ✓', 'Просмотрено');
        updateToggleBtn($btnHidden, isCardHidden(card), 'Скрыто 🗑', 'Скрыть');
        updateMoreDotIndicator();
      }

      function doToggleFavorite() {
        var nowFav = toggleFavorite(card);
        if (nowFav && typeof notifyRecConsumed === 'function') notifyRecConsumed(card, 'favorite');
        syncCardStateButtons();
        watchingRowDirty = true;
      }

      function doToggleWatching() {
        var nowWatch = toggleWatching(card);
        if (nowWatch && typeof notifyRecConsumed === 'function') notifyRecConsumed(card, 'watching');
        syncCardStateButtons();
        watchingRowDirty = true;
      }

      function doToggleWatched() {
        var nowW = toggleWatched(card);
        if (nowW && typeof notifyRecConsumed === 'function') notifyRecConsumed(card, 'watched');
        syncCardStateButtons();
        watchingRowDirty = true;
        if (nowW) {
          noty('✓ Отмечено просмотренным');
        }
      }

      function doToggleHidden() {
        if (typeof confirmToggleHidden === 'function') {
          confirmToggleHidden(card, function () {
            syncCardStateButtons();
            watchingRowDirty = true;
          });
        } else {
          toggleHidden(card);
          syncCardStateButtons();
          watchingRowDirty = true;
        }
      }

      syncCardStateButtons();

      $btnFavorite.on('hover:enter', doToggleFavorite);
      $btnRecommend.on('hover:enter', function () {
        if (typeof openRecommendCardMenu === 'function') openRecommendCardMenu(card);
      });
      $btnWatching.on('hover:enter', doToggleWatching);
      $btnWatched.on('hover:enter', doToggleWatched);
      $btnHidden.on('hover:enter', doToggleHidden);

      var $btnCol = null;
      var colNameLabel = '';
      function openCollectionModal() {
        if (!card.belongs_to_collection || !card.belongs_to_collection.id) return;
        var colId = card.belongs_to_collection.id;
        var colName = card.belongs_to_collection.name || 'Вся серия';
        fetchTmdbEndpoint('collection/' + colId, {}, function (colData) {
          var parts = (colData && Array.isArray(colData.parts)) ? colData.parts.slice() : [];
          if (!parts.length) {
            noty('Коллекция пуста');
            return;
          }
          parts.sort(function (a, b) {
            return String(a.release_date || '9999').localeCompare(String(b.release_date || '9999'));
          });
          var wMap = getWatchedMap();
          var items = parts.map(function (p) {
            var k = getCardKey(p);
            var yr = String(p.release_date || '').slice(0, 4);
            var rt = p.vote_average ? Number(p.vote_average).toFixed(1) : '';
            var done = !!(k && wMap[k]);
            return {
              title: (done ? '✓ ' : '') + getCardTitle(p) + (yr ? ' (' + yr + ')' : ''),
              subtitle: (done ? 'Просмотрено · ' : '') + (rt ? '★ ' + rt : 'Открыть карточку'),
              card: p,
              selected: String(p.id) === String(card.id)
            };
          });
          Lampa.Select.show({
            title: colName + ' (' + parts.length + ')',
            _ru_custom_select: true,
            items: items,
            onSelect: function (it) { if (it && it.card) openCardFullForced(it.card); },
            onBack: function () { backToController('content'); }
          });
        }, function () {
          noty('Не удалось загрузить коллекцию');
        });
      }

      if (!isCardTv(card) && card.belongs_to_collection && card.belongs_to_collection.id) {
        colNameLabel = card.belongs_to_collection.name || 'Вся серия';
        var colIcon = svg24('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>');
        $btnCol = $('<div class="full-start__button selector button--ru-collection">' + colIcon + '<span>Вся серия</span></div>');
        $btnCol.on('hover:enter', openCollectionModal);
      }

      $btnMore.on('hover:enter', function () {
        if (!window.Lampa || !Lampa.Select) return;
        var mItems = [];
        if (overflowHiddenIds.indexOf('watching') !== -1) {
          mItems.push({
            title: isCardWatching(card) ? '👁 Смотрю сейчас — в списке (убрать)' : '👁 Добавить в «Смотрю сейчас»',
            act: 'watching'
          });
        }
        if (overflowHiddenIds.indexOf('watched') !== -1) {
          mItems.push({
            title: isCardWatched(card) ? '✓ Просмотрено — отмечено (снять)' : '✓ Отметить «Просмотрено»',
            act: 'watched'
          });
        }
        if (overflowHiddenIds.indexOf('collection') !== -1 && $btnCol) {
          mItems.push({
            title: '📚 Вся серия' + (colNameLabel && colNameLabel !== 'Вся серия' ? ' — ' + colNameLabel : ''),
            act: 'collection'
          });
        }
        if (overflowHiddenIds.indexOf('favorite') !== -1) {
          mItems.push({
            title: isCardFavorite(card) ? '★ Избранное — в списке (убрать)' : '☆ Добавить в «Избранное»',
            act: 'favorite'
          });
        }
        if (overflowHiddenIds.indexOf('hidden') !== -1) {
          mItems.push({
            title: isCardHidden(card) ? '🗑 Скрыто — вернуть из скрытых' : '🗑 Скрыть фильм…',
            act: 'hidden'
          });
        }
        if (overflowHiddenIds.indexOf('recommend') !== -1) {
          mItems.push({ title: '✈ Посоветовать другу / группе', subtitle: 'Отправить в «Друзья рекомендуют»', act: 'recommend' });
        }
        if (!mItems.length) return;
        Lampa.Select.show({
          title: 'Действия с фильмом',
          _ru_custom_select: true,
          items: mItems,
          onSelect: function (sel) {
            if (!sel) {
              backToController('content');
              return;
            }
            if (sel.act === 'recommend' && typeof openRecommendCardMenu === 'function') {
              openRecommendCardMenu(card);
            } else if (sel.act === 'favorite') {
              doToggleFavorite();
              backToController('content');
            } else if (sel.act === 'watching') {
              doToggleWatching();
              backToController('content');
            } else if (sel.act === 'watched') {
              doToggleWatched();
              backToController('content');
            } else if (sel.act === 'hidden') {
              doToggleHidden();
            } else if (sel.act === 'collection') {
              openCollectionModal();
            } else {
              backToController('content');
            }
          },
          onBack: function () { backToController('content'); }
        });
      });

      var $firstBook = $book.first();
      if ($firstBook.length) {
        $firstBook.after($btnFavorite);
        $btnFavorite.after($btnRecommend);
        $btnRecommend.after($btnWatching);
        $btnWatching.after($btnWatched);
        $btnWatched.after($btnHidden);
        if ($btnCol) {
          $btnHidden.after($btnCol);
          $btnCol.after($btnMore);
        } else {
          $btnHidden.after($btnMore);
        }
      } else {
        $buttons.append($btnFavorite, $btnRecommend, $btnWatching, $btnWatched, $btnHidden);
        if ($btnCol) $buttons.append($btnCol);
        $buttons.append($btnMore);
      }

      // v0.99.48: 1 ряд — если все кнопки влезают (ТВ / горизонтальный экран / большой планшет), «⋯» скрыта.
      // Если не влезают — ровно 1 ряд из 6 компактных кнопок:
      // 1. Play, 2. Торренты, 3. Скачать, 4. Избранное, 5. Рекомендовать, 6. «⋯» Ещё (внутри: Смотрю сейчас, Просмотрено, Скрыть, Вся серия).
      var overflowOrder = [];
      if ($btnCol) overflowOrder.push({ id: 'collection', $el: $btnCol });
      overflowOrder.push(
        { id: 'hidden', $el: $btnHidden },
        { id: 'watched', $el: $btnWatched },
        { id: 'watching', $el: $btnWatching },
        { id: 'recommend', $el: $btnRecommend },
        { id: 'favorite', $el: $btnFavorite }
      );

      function layoutAdaptiveCardButtons() {
        try {
          var box = $buttons[0];
          if (!box || !box.clientWidth) return;
          var focusedWasHidden = false;
          function setBtnOverflowHidden($el, hide) {
            if (!$el || !$el.length) return;
            if (hide) {
              if ($el.hasClass('focus')) {
                $el.removeClass('focus');
                focusedWasHidden = true;
              }
              $el.addClass('ru-btn-overflow-hidden').removeClass('selector');
            } else {
              $el.removeClass('ru-btn-overflow-hidden').addClass('selector');
            }
          }
          overflowOrder.forEach(function (o) { setBtnOverflowHidden(o.$el, false); });
          setBtnOverflowHidden($btnMore, true);
          $buttons.removeClass('ru-buttons-one-row-6');
          overflowHiddenIds = [];

          if (getBool('card_buttons_scroll', true)) {
            $buttons.addClass('ru-buttons-scroll-row');
            var updateScrollEdgeFade = function () {
              try {
                var hasMoreRight = box.scrollWidth > box.clientWidth + 4 && (box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
                $buttons.toggleClass('ru-scroll-has-more', !!hasMoreRight);
              } catch (eSc) {}
            };
            if (!$buttons.data('ruScrollBound')) {
              $buttons.data('ruScrollBound', true);
              $buttons.on('scroll.ruScroll', updateScrollEdgeFade);
              $buttons.on('hover:focus.ruScroll focus.ruScroll', '.full-start__button', function () {
                try {
                  if (!getBool('card_buttons_scroll', true)) return;
                  var el = this;
                  if (!el || !box) return;
                  var pad = 28;
                  var elLeft = el.offsetLeft || 0;
                  var elRight = elLeft + (el.offsetWidth || 0);
                  if (elLeft - pad < box.scrollLeft) {
                    box.scrollLeft = Math.max(0, elLeft - pad);
                  } else if (elRight + pad > box.scrollLeft + box.clientWidth) {
                    box.scrollLeft = Math.max(0, elRight + pad - box.clientWidth);
                  }
                  updateScrollEdgeFade();
                } catch (eSf) {}
              });
            }
            updateScrollEdgeFade();
            setTimeout(updateScrollEdgeFade, 80);
            updateMoreDotIndicator();
            return;
          }

          $buttons.removeClass('ru-buttons-scroll-row ru-scroll-has-more');
          var maxW = box.clientWidth;
          function measureVisibleLayout() {
            var total = 0;
            var children = box.children;
            var count = 0;
            var rowTops = [];
            for (var i = 0; i < children.length; i++) {
              var ch = children[i];
              if (!ch || ch.classList.contains('ru-btn-overflow-hidden')) continue;
              var st = window.getComputedStyle ? window.getComputedStyle(ch) : null;
              if (st && st.display === 'none') continue;
              var w = ch.offsetWidth || 0;
              if (!w) continue;
              var mr = st ? (parseFloat(st.marginRight) || 0) : 0;
              var ml = st ? (parseFloat(st.marginLeft) || 0) : 0;
              total += w + ml + mr;
              count++;
              var topVal = Math.round((ch.offsetTop || 0) / 10);
              if (rowTops.indexOf(topVal) === -1) rowTops.push(topVal);
            }
            var boxSt = window.getComputedStyle ? window.getComputedStyle(box) : null;
            var gap = boxSt ? (parseFloat(boxSt.columnGap || boxSt.gap) || 0) : 0;
            if (count > 1 && gap > 0) total += gap * (count - 1);
            return { total: total, count: count, rows: rowTops.length || 1 };
          }

          var m0 = measureVisibleLayout();
          // 1. Все кнопки помещаются в 1 ряд — показываем всё без «⋯»
          if (m0.total <= maxW + 4 && m0.rows <= 1) {
            updateMoreDotIndicator();
            return;
          }

          // 2. Не влезают в 1 ряд — включаем компактный 1 ряд из 6 кнопок:
          // [Play, Торренты, Скачать, Избранное, Рекомендовать, «⋯»], остальное (Смотрю сейчас, Просмотрено, Скрыть, Вся серия) прячется в «⋯»
          $buttons.addClass('ru-buttons-one-row-6');
          setBtnOverflowHidden($btnMore, false);
          for (var k = 0; k < overflowOrder.length; k++) {
            var oid = overflowOrder[k].id;
            if (oid === 'collection' || oid === 'hidden' || oid === 'watched' || oid === 'watching') {
              setBtnOverflowHidden(overflowOrder[k].$el, true);
              overflowHiddenIds.push(oid);
            }
          }
          // Если из-за сторонних кнопок видимых всё ещё > 6, допрячем следующие в overflowOrder до ровно 6
          if (measureVisibleLayout().count > 6) {
            for (var k2 = 0; k2 < overflowOrder.length; k2++) {
              var oid2 = overflowOrder[k2].id;
              if (overflowHiddenIds.indexOf(oid2) !== -1) continue;
              setBtnOverflowHidden(overflowOrder[k2].$el, true);
              overflowHiddenIds.push(oid2);
              if (measureVisibleLayout().count <= 6) break;
            }
          }
          // Если скрытая кнопка держала фокус пульта — безопасно переносим фокус на «⋯» только в активной карточке
          if (focusedWasHidden && isElementInActiveActivity(box) && $btnMore[0] && !$btnMore.hasClass('ru-btn-overflow-hidden')) {
            try {
              var curCtrlBtn = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') ? Lampa.Controller.enabled() : null;
              if (curCtrlBtn && curCtrlBtn.name === 'full_start' && typeof Lampa.Controller.collectionFocus === 'function') {
                var $startWrap = $buttons.closest('.full-start-new, .full-start');
                Lampa.Controller.collectionFocus($btnMore[0], ($startWrap.length ? $startWrap[0] : box));
              }
            } catch (eMoveF) {}
          }
          updateMoreDotIndicator();
        } catch (eLay) {}
      }

      // Лёгкий наблюдатель за контейнером кнопок карточки + пересчёт при повороте экрана
      try {
        if (typeof MutationObserver === 'function' && $buttons[0] && !$buttons[0]._ruBtnObs) {
          var btnBoxEl = $buttons[0];
          var btnObsTimer = null;
          var btnObs = new MutationObserver(function () {
            if (!document.body || !document.body.contains(btnBoxEl)) {
              try { btnObs.disconnect(); } catch (eD) {}
              return;
            }
            if (btnObsTimer) clearTimeout(btnObsTimer);
            btnObsTimer = setTimeout(function () {
              btnObsTimer = null;
              if (!isElementInActiveActivity(btnBoxEl)) return;
              layoutAdaptiveCardButtons();
            }, 60);
          });
          btnObs.observe(btnBoxEl, { childList: true });
          btnBoxEl._ruBtnObs = btnObs;
          setTimeout(function () { try { btnObs.disconnect(); } catch (eD2) {} }, 15000);
        }
        if (typeof window !== 'undefined' && window.addEventListener && $buttons[0]) {
          var btnResizeEl = $buttons[0];
          window.__ru_active_card_resize_ref = {
            el: btnResizeEl,
            run: function () {
              layoutAdaptiveCardButtons();
              syncCinemaCardLayout();
            }
          };
          if (!window.__ru_card_btn_resize_bound) {
            window.__ru_card_btn_resize_bound = true;
            var globalCardResizeTimer = null;
            var onGlobalCardResize = function () {
              var ref = window.__ru_active_card_resize_ref;
              if (!ref || !ref.el || !document.body || !document.body.contains(ref.el)) {
                window.__ru_active_card_resize_ref = null;
                return;
              }
              if (globalCardResizeTimer) clearTimeout(globalCardResizeTimer);
              globalCardResizeTimer = setTimeout(function () {
                globalCardResizeTimer = null;
                var cur = window.__ru_active_card_resize_ref;
                if (cur && cur.el && isElementInActiveActivity(cur.el) && typeof cur.run === 'function') cur.run();
              }, 120);
            };
            window.addEventListener('resize', onGlobalCardResize);
            window.addEventListener('orientationchange', onGlobalCardResize);
          }
        }
      } catch (eBtnObs) {}

      function syncCinemaCardLayout() {
        try {
          if (!$render || !$render.length) return;
          // 1. Убираем лишний заголовок «Подробно» / «Details» в карточке фильма
          $render.find('.items-line__title, .full-descr__title, .full-descr-new__title').each(function () {
            var txt = String($(this).text() || '').trim().toLowerCase();
            if (txt === 'подробно' || txt === 'details' || txt === 'описание') {
              $(this).addClass('ru-hide-details-title');
              var $line = $(this).closest('.items-line');
              if ($line.length) $line.addClass('ru-descr-line');
            }
          });
          // 2. На широком экране переносим иконки оценок в один ряд с названием фильма
          var isWide = (typeof window !== 'undefined' && window.innerWidth >= 760) && getBool('cinema_movie_card', true);
          var $title = $render.find('.full-start-new__title, .full-start__title').first();
          var $reactions = $render.find('.full-start-new__reactions, .full-start__reactions').first();
          if ($title.length && $reactions.length) {
            if (isWide) {
              var $row = $title.closest('.ru-cinema-title-row');
              if (!$row.length) {
                $row = $('<div class="ru-cinema-title-row"></div>');
                $title.before($row);
                $row.append($title);
              }
              if ($reactions.parent()[0] !== $row[0]) {
                $row.append($reactions);
              }
            } else {
              var $row2 = $title.closest('.ru-cinema-title-row');
              if ($row2.length && $reactions.parent()[0] === $row2[0]) {
                $buttons.before($reactions);
              }
            }
          }
          // 3. В портретной ориентации на планшете (когда постер слева виден) переносим «Быстрый выбор» под постер на всю ширину страницы
          var $host = $render.find('.ru-card-quick-torrents').first();
          var $body = $render.find('.full-start-new__body, .full-start__body').first();
          var $left = $render.find('.full-start-new__left, .full-start__left').first();
          if ($host.length && $body.length) {
            var posterVisible = false;
            try {
              if ($left.length && $left[0]) {
                var csL = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function')
                  ? window.getComputedStyle($left[0])
                  : null;
                posterVisible = (!csL || csL.display !== 'none') && (($left[0].offsetWidth || 0) > 20);
              }
            } catch (ePv) {}
            if (posterVisible) {
              if ($host.prev()[0] !== $body[0]) {
                $body.after($host);
              }
              $host.addClass('ru-quick-fullwidth');
              try {
                var csB = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && $body[0])
                  ? window.getComputedStyle($body[0])
                  : null;
                if (csB && parseFloat(csB.paddingLeft) > 0) {
                  $host.css({ paddingLeft: csB.paddingLeft, paddingRight: csB.paddingRight });
                } else {
                  $host.css({ paddingLeft: '', paddingRight: '' });
                }
              } catch (ePad) {}
            } else {
              if ($host.hasClass('ru-quick-fullwidth')) {
                $host.removeClass('ru-quick-fullwidth').css({ paddingLeft: '', paddingRight: '' });
                $buttons.after($host);
              }
            }
          }
        } catch (eCin) {}
      }

      if (typeof injectCardRecBanner === 'function') {
        injectCardRecBanner($render, card);
      }
      setTimeout(function () {
        layoutAdaptiveCardButtons();
        syncCinemaCardLayout();
      }, 40);
      setTimeout(function () {
        layoutAdaptiveCardButtons();
        syncCinemaCardLayout();
      }, 280);
      setTimeout(syncCinemaCardLayout, 850);

      if (typeof injectQuickPickRowIntoMovieCard === 'function') {
        injectQuickPickRowIntoMovieCard($render, $buttons, card);
      }
      if (typeof injectKpCardMetadata === 'function') {
        injectKpCardMetadata($render, card);
      }
    } catch (err) {
      logWarn('injectCardButtons', err);
    }
  }

  function resolveCurrentCard(candidate, strictTorrent) {
    if (candidate && candidate.id) return candidate;
    try {
      var active = getActiveAct();
      if (active && active.card && active.card.id) return active.card;
      if (active && active.movie && active.movie.id) return active.movie;
    } catch (e) {}
    if (strictTorrent) {
      if (activeTorrentSessionCard && activeTorrentSessionCard.id && (Date.now() - activeTorrentSessionAt < 60000)) {
        return activeTorrentSessionCard;
      }
      return null;
    }
    return lastOpenedCard;
  }

  function markCardAsWatching(candidate, torrent) {
    try {
      var card = resolveCurrentCard(candidate, !!torrent);
      if (card && card.id) {
        var listChanged = addToWatching(card, torrent);
        if (listChanged) watchingRowDirty = true;
        else timelineDataRev += 1;
      }
    } catch (err) {
      logWarn('markCardAsWatching', err);
    }
  }

  function wrapMethod(obj, methodName, onCall) {
    try {
      if (!obj || typeof obj[methodName] !== 'function' || obj[methodName]._ruWrapped) return;
      var orig = obj[methodName];
      var wrapped = function () {
        var capturedArgs = Array.prototype.slice.call(arguments);
        var result = orig.apply(this, arguments);
        setTimeout(function () {
          try { onCall(capturedArgs); } catch (err) { logWarn('wrap:' + methodName, err); }
        }, 0);
        return result;
      };
      wrapped._ruWrapped = true;
      obj[methodName] = wrapped;
    } catch (e) {
      logWarn('wrapMethod:' + methodName, e);
    }
  }

  function extractCardFromArgs(args) {
    if (!args || !args.length) return null;
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (!a || typeof a !== 'object') continue;
      if (a.id && (a.title || a.name || a.original_title || a.original_name || a.poster_path)) return a;
      if (a.movie && a.movie.id) return a.movie;
      if (a.card && a.card.id) return a.card;
    }
    return null;
  }

  function extractTorrentFromArgs(args, isAndroid) {
    if (!args || !args.length) return null;
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (typeof a === 'string' && (a.indexOf('magnet:') === 0 || a.indexOf('.torrent') !== -1 || a.indexOf('http') === 0)) {
        return { Link: a, MagnetUri: a.indexOf('magnet:') === 0 ? a : '', _android: !!isAndroid };
      }
      if (a && typeof a === 'object' && (a.MagnetUri || a.Link || a.Hash || a.hash || a.magnet || a.link)) {
        var t = compactTorrent(a);
        if (t && isAndroid) t._android = true;
        return t;
      }
    }
    return null;
  }

  function patchTorrentDownloadHooks() {
    try {
      if (window.Lampa && Lampa.Torrent) {
        ['start', 'open'].forEach(function (fn) {
          try {
            if (typeof Lampa.Torrent[fn] !== 'function' || Lampa.Torrent[fn]._ruWrapped) return;
            var origFn = Lampa.Torrent[fn];
            var wrappedFn = function () {
              try {
                var movieArg = arguments && arguments.length > 1 ? arguments[1] : null;
                if (movieArg && typeof movieArg === 'object') {
                  if (movieArg.id) {
                    activeTorrentSessionCard = movieArg;
                    activeTorrentSessionAt = Date.now();
                  }
                  if (isCardTv(movieArg)) {
                    if (!movieArg.number_of_seasons) {
                      movieArg.number_of_seasons = Number(movieArg.watched_seasons || 1) || 1;
                    }
                    if (!movieArg.original_name) {
                      movieArg.original_name = movieArg.original_title || movieArg.name || movieArg.title || ('tv_' + movieArg.id);
                    }
                    if (!movieArg.original_title) {
                      movieArg.original_title = movieArg.original_name;
                    }
                  }
                }
              } catch (e) {}
              var isNestedTorrentCall = torrentLaunchDepth > 0;
              torrentLaunchDepth += 1;
              if (!isNestedTorrentCall) {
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
              var capturedArgs = Array.prototype.slice.call(arguments);
              var res;
              try {
                res = origFn.apply(this, arguments);
              } finally {
                torrentLaunchDepth = Math.max(0, torrentLaunchDepth - 1);
              }
              setTimeout(function () {
                try { scheduleSingleFileAutoPlayCheck(false); } catch (eAp) {}
              }, 25);
              setTimeout(function () {
                try {
                  markCardAsWatching(extractCardFromArgs(capturedArgs), extractTorrentFromArgs(capturedArgs, false));
                } catch (err) {
                  logWarn('wrap:' + fn, err);
                }
              }, 0);
              return res;
            };
            wrappedFn._ruWrapped = true;
            Lampa.Torrent[fn] = wrappedFn;
          } catch (e) {
            logWarn('patchTorrent:' + fn, e);
          }
        });
        ['download', 'add'].forEach(function (fn) {
          wrapMethod(Lampa.Torrent, fn, function (args) {
            markCardAsWatching(extractCardFromArgs(args), extractTorrentFromArgs(args, false));
          });
        });
      }
      if (window.Lampa && Lampa.Android) {
        wrapMethod(Lampa.Android, 'openTorrent', function (args) {
          markCardAsWatching(extractCardFromArgs(args), extractTorrentFromArgs(args, true));
        });
        wrapMethod(Lampa.Android, 'openLink', function (args) {
          var url = args && args[0];
          if (typeof url === 'string' && (url.indexOf('magnet:') === 0 || url.indexOf('.torrent') !== -1)) {
            markCardAsWatching(null, { Link: url, MagnetUri: url.indexOf('magnet:') === 0 ? url : '', _android: true });
          }
        });
      }
      if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('torrent', function (e) {
          if (e && (e.type === 'start' || e.type === 'open' || e.type === 'download' || e.type === 'add')) {
            markCardAsWatching(
              e.movie || e.card || (e.data && e.data.movie),
              e.element || e.torrent || (e.data && e.data.element)
            );
          }
        });
      }
    } catch (e) {
      logWarn('patchTorrentDownloadHooks', e);
    }
  }

  function hookPlaybackAndCardEvents() {
    try {
      if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('full', function (e) {
          if (e && e.type === 'complite') injectCardButtons(e);
        });
      }

      // === INTRODB ПРОПУСК ЗАСТАВОК И ТИТРОВ ВО ВСТРОЕННОМ ПЛЕЕРЕ LAMPA (v0.99.138) ===
      var introDbImdbCache = {};
      var introDbState = {
        sessionId: 0,
        segments: [],
        skippedTypes: {},
        activeSeg: null,
        btnEl: null,
        keyHandler: null,
        keyUpHandler: null,
        swallowKeyUpUntil: 0,
        pollTimer: null,
        videoEl: null,
        videoHandler: null,
        pvBound: false,
        lastDebug: ''
      };

      function getIntroDbSkipMode() {
        try {
          var v = String(getStr('introdb_skip_mode', 'button') || 'button').trim().toLowerCase();
          if (v === 'auto' || v === 'off' || v === 'button') return v;
        } catch (e) {}
        return 'button';
      }

      function stopIntroDbPlaybackWatchers() {
        if (introDbState.pollTimer) {
          try { clearInterval(introDbState.pollTimer); } catch (eCl) {}
          introDbState.pollTimer = null;
        }
        if (introDbState.videoEl && introDbState.videoHandler) {
          try { introDbState.videoEl.removeEventListener('timeupdate', introDbState.videoHandler); } catch (eVr) {}
        }
        introDbState.videoEl = null;
        introDbState.videoHandler = null;
      }

      function cleanupIntroDbOverlay(resetSession) {
        try {
          if (introDbState.btnEl && introDbState.btnEl.parentNode) {
            introDbState.btnEl.parentNode.removeChild(introDbState.btnEl);
          }
        } catch (eRm) {}
        introDbState.btnEl = null;
        introDbState.activeSeg = null;
        if (introDbState.keyHandler) {
          try { if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('keydown', introDbState.keyHandler, true); } catch (eKr) {}
          try { if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('keydown', introDbState.keyHandler, true); } catch (eKr2) {}
        }
        if (introDbState.keyUpHandler && Date.now() >= introDbState.swallowKeyUpUntil) {
          try { if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('keyup', introDbState.keyUpHandler, true); } catch (eKu) {}
          try { if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('keyup', introDbState.keyUpHandler, true); } catch (eKu2) {}
          introDbState.keyUpHandler = null;
        }
        introDbState.keyHandler = null;
        if (resetSession) {
          stopIntroDbPlaybackWatchers();
          introDbState.sessionId += 1;
          introDbState.segments = [];
          introDbState.skippedTypes = {};
        }
      }

      function getCurrentBuiltinVideoElement() {
        try {
          if (window.Lampa && Lampa.PlayerVideo && typeof Lampa.PlayerVideo.video === 'function') {
            var vObj = Lampa.PlayerVideo.video();
            if (vObj) return vObj;
          }
          if (typeof document !== 'undefined' && document.querySelector) {
            var vEl = document.querySelector('video');
            if (vEl) return vEl;
          }
        } catch (eV) {}
        return null;
      }

      function resumeBuiltinPlayerIfPaused(wasPlaying) {
        if (!wasPlaying) return;
        setTimeout(function () {
          try {
            var vObj = getCurrentBuiltinVideoElement();
            if (vObj && vObj.paused && typeof vObj.play === 'function') {
              var p = vObj.play();
              if (p && typeof p.catch === 'function') p.catch(function () {});
            } else if (window.Lampa && Lampa.PlayerVideo && typeof Lampa.PlayerVideo.play === 'function') {
              Lampa.PlayerVideo.play();
            }
          } catch (eRes) {}
        }, 80);
      }

      function seekBuiltinPlayerTo(targetSec, curSecOpt) {
        var sec = Number(targetSec);
        if (!isFinite(sec) || sec < 0) return false;
        try {
          var vObj = getCurrentBuiltinVideoElement();
          if (vObj && typeof vObj.currentTime === 'number') {
            if (typeof vObj.readyState === 'number' && vObj.readyState === 0) return false;
            var wasPlaying = !vObj.paused;
            vObj.currentTime = sec;
            resumeBuiltinPlayerIfPaused(wasPlaying);
            return true;
          }
          if (window.Lampa && Lampa.PlayerVideo && typeof Lampa.PlayerVideo.to === 'function') {
            // В Lampa PlayerVideo.to(delta) принимает ОТНОСИТЕЛЬНОЕ смещение в секундах (напр. -10), а не абсолютный таймкод
            var delta = (typeof curSecOpt === 'number' && isFinite(curSecOpt)) ? (sec - curSecOpt) : sec;
            Lampa.PlayerVideo.to(delta);
            return true;
          }
        } catch (eSeek) {
          logSilentError('introdb:seek', eSeek);
        }
        return false;
      }

      function isOkConfirmKeyEvent(ev) {
        if (!ev) return false;
        var code = ev.keyCode || ev.which || 0;
        var k = String(ev.key || '');
        return code === 13 || code === 23 || k === 'Enter' || k === 'DPadCenter' || k === 'Accept';
      }

      function showIntroDbSkipButton(seg) {
        if (!seg || typeof document === 'undefined' || !document.body) return;
        if (introDbState.activeSeg && introDbState.activeSeg.type === seg.type && introDbState.btnEl) return;
        cleanupIntroDbOverlay(false);
        introDbState.activeSeg = seg;
        try {
          var btn = document.createElement('div');
          btn.className = 'ru-introdb-skip-btn selector focus';
          btn.setAttribute('data-introdb-type', String(seg.type || 'intro'));
          var isTv = (typeof isTrueTvPlatformForKeyboard === 'function' && isTrueTvPlatformForKeyboard()) || (typeof isAndroidTvDevice === 'function' && isAndroidTvDevice());
          btn.innerHTML = '<span>⏭ ' + escapeHtmlSimple(seg.label || 'Пропустить') + '</span>' + (isTv ? '<span class="ru-introdb-skip-hint">OK</span>' : '');
          var doSkip = function () {
            var vBefore = getCurrentBuiltinVideoElement();
            var wasPlaying = !!(vBefore && !vBefore.paused);
            var curBefore = (vBefore && typeof vBefore.currentTime === 'number') ? vBefore.currentTime : seg.start;
            introDbState.skippedTypes[seg.type] = true;
            introDbState.swallowKeyUpUntil = Date.now() + 900;
            seekBuiltinPlayerTo(seg.end, curBefore);
            cleanupIntroDbOverlay(false);
            resumeBuiltinPlayerIfPaused(wasPlaying);
            try { noty('⏭ ' + (seg.label || 'Пропущено')); } catch (eN) {}
          };
          btn.addEventListener('click', function (ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            doSkip();
          });
          var mountHost = document.fullscreenElement || document.webkitFullscreenElement || (document.querySelector && document.querySelector('.player')) || document.body;
          mountHost.appendChild(btn);
          introDbState.btnEl = btn;

          var onSkipKeyDown = function (ev) {
            if (!introDbState.btnEl || !introDbState.activeSeg) return;
            if (!isOkConfirmKeyEvent(ev)) return;
            try {
              var panelOpen = !!(document.querySelector && document.querySelector('.player-panel.panel--visible, .selectbox, .modal'));
              if (panelOpen) return;
            } catch (eP) {}
            if (ev.preventDefault) ev.preventDefault();
            if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
            if (ev.stopPropagation) ev.stopPropagation();
            doSkip();
          };
          var onSkipKeyUp = function (ev) {
            if (!isOkConfirmKeyEvent(ev)) return;
            if (introDbState.btnEl || Date.now() < introDbState.swallowKeyUpUntil) {
              if (ev.preventDefault) ev.preventDefault();
              if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
              if (ev.stopPropagation) ev.stopPropagation();
              if (!introDbState.btnEl && Date.now() >= introDbState.swallowKeyUpUntil) {
                try { if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('keyup', onSkipKeyUp, true); } catch (eK1) {}
                try { if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('keyup', onSkipKeyUp, true); } catch (eK2) {}
                if (introDbState.keyUpHandler === onSkipKeyUp) introDbState.keyUpHandler = null;
              }
            }
          };
          introDbState.keyHandler = onSkipKeyDown;
          if (introDbState.keyUpHandler) {
            try { if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('keyup', introDbState.keyUpHandler, true); } catch (eKo1) {}
            try { if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('keyup', introDbState.keyUpHandler, true); } catch (eKo2) {}
          }
          introDbState.keyUpHandler = onSkipKeyUp;
          if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('keydown', onSkipKeyDown, true);
            window.addEventListener('keyup', onSkipKeyUp, true);
          }
          if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('keydown', onSkipKeyDown, true);
            document.addEventListener('keyup', onSkipKeyUp, true);
          }
        } catch (eBtn) {
          logSilentError('introdb:button', eBtn);
        }
      }

      function handleIntroDbTimeUpdate(ev) {
        try {
          if (!introDbState.segments || !introDbState.segments.length) return;
          var mode = getIntroDbSkipMode();
          if (mode === 'off') {
            cleanupIntroDbOverlay(false);
            return;
          }
          var curSec = NaN;
          if (ev && typeof ev.current === 'number') curSec = ev.current;
          else if (ev && typeof ev.time === 'number') curSec = ev.time;
          else {
            var vObj = getCurrentBuiltinVideoElement();
            if (vObj && typeof vObj.currentTime === 'number') curSec = vObj.currentTime;
          }
          if (!isFinite(curSec) || curSec < 0) return;

          var matched = null;
          for (var i = 0; i < introDbState.segments.length; i++) {
            var s = introDbState.segments[i];
            if (curSec >= s.start && curSec < (s.end - 1.5)) {
              matched = s;
              break;
            }
          }
          if (!matched) {
            if (introDbState.btnEl) cleanupIntroDbOverlay(false);
            return;
          }
          if (mode === 'auto') {
            if (introDbState.btnEl) cleanupIntroDbOverlay(false);
            if (!introDbState.skippedTypes[matched.type]) {
              var okSeek = seekBuiltinPlayerTo(matched.end, curSec);
              if (okSeek) {
                introDbState.skippedTypes[matched.type] = true;
                try { noty('⏭ ' + (matched.label || 'Пропущено')); } catch (eNa) {}
              }
            }
            return;
          }
          if (!introDbState.skippedTypes[matched.type]) {
            showIntroDbSkipButton(matched);
          }
        } catch (eTuIdb) {
          logSilentError('introdb:timeupdate', eTuIdb);
        }
      }

      function attachIntroDbPlaybackWatchers() {
        stopIntroDbPlaybackWatchers();
        if (!introDbState.segments || !introDbState.segments.length) return;
        try {
          if (!introDbState.pvBound && window.Lampa && Lampa.PlayerVideo && Lampa.PlayerVideo.listener && typeof Lampa.PlayerVideo.listener.follow === 'function') {
            introDbState.pvBound = true;
            Lampa.PlayerVideo.listener.follow('timeupdate', handleIntroDbTimeUpdate);
          }
          var vEl = getCurrentBuiltinVideoElement();
          if (vEl && typeof vEl.addEventListener === 'function') {
            introDbState.videoEl = vEl;
            introDbState.videoHandler = function () { handleIntroDbTimeUpdate(); };
            vEl.addEventListener('timeupdate', introDbState.videoHandler);
          }
          // Страховочный тикер только на время активной серии, у которой реально есть сегменты IntroDB (снимается при ended/destroy)
          if (typeof setInterval === 'function') {
            introDbState.pollTimer = setInterval(function () {
              if (!introDbState.segments || !introDbState.segments.length) {
                stopIntroDbPlaybackWatchers();
                return;
              }
              if (!introDbState.videoEl) {
                var lateV = getCurrentBuiltinVideoElement();
                if (lateV && typeof lateV.addEventListener === 'function') {
                  introDbState.videoEl = lateV;
                  introDbState.videoHandler = function () { handleIntroDbTimeUpdate(); };
                  lateV.addEventListener('timeupdate', introDbState.videoHandler);
                }
              }
              handleIntroDbTimeUpdate();
            }, 750);
          }
          handleIntroDbTimeUpdate();
        } catch (eAw) {
          logSilentError('introdb:watch', eAw);
        }
      }

      function extractSeasonEpisodeForIntroDb(e, card) {
        var season = 0;
        var episode = 0;
        try {
          if (typeof parsePlaybackSeasonEpisode === 'function') {
            var parsed = parsePlaybackSeasonEpisode(e);
            if (parsed) {
              season = parsed.season || 0;
              episode = parsed.episode || 0;
            }
          }
          if (!season) season = Number((e && (e.season || (e.data && e.data.season) || (e.timeline && e.timeline.season) || (e.episode_data && e.episode_data.season_number))) || (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.season) || (card && card.season) || 0) || 0;
          if (!episode) episode = Number((e && (e.episode || (e.data && e.data.episode) || (e.timeline && e.timeline.episode) || (e.episode_data && e.episode_data.episode_number))) || (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.episode) || (card && card.episode) || 0) || 0;

          var torTitle = '';
          if (e && e.torrent && (e.torrent.Title || e.torrent.title)) torTitle = String(e.torrent.Title || e.torrent.title);
          else if (card && card._ru_torrent && card._ru_torrent.Title) torTitle = String(card._ru_torrent.Title);
          var hay = [
            e && e.title,
            e && e.name,
            e && e.file,
            e && e.url,
            e && e.data && e.data.title,
            torTitle
          ].filter(Boolean).join(' | ');

          if (!season || !episode) {
            var m = hay.match(/S(\d{1,2})[\s._-]*E(\d{1,3})/i)
              || hay.match(/(?:^|[^\d])(\d{1,2})x(\d{1,3})(?:[^\d]|$)/i)
              || hay.match(/(?:сезон|season)\s*(\d{1,2})[^\d]{0,16}(?:серия|эпизод|episode|ep\.?)\s*(\d{1,3})/i);
            if (m) {
              if (!season) season = parseInt(m[1], 10) || 0;
              if (!episode) episode = parseInt(m[2], 10) || 0;
            }
          }
          if (!season) {
            var ms = hay.match(/(?:сезон|season)\s*(\d{1,2})/i)
              || hay.match(/(\d{1,2})\s*(?:сезон|season)/i)
              || hay.match(/(?:^|[\s._\[(])S(\d{1,2})(?:[\s._\])]|$)/i);
            if (ms) season = parseInt(ms[1], 10) || 0;
          }
          if (!episode) {
            var epTitle = String((e && (e.title || e.name || e.file)) || '');
            var me = epTitle.match(/(?:серия|эпизод|episode|ep\.?)\s*(\d{1,3})/i)
              || epTitle.match(/(\d{1,3})\s*(?:серия|эпизод)/i)
              || epTitle.match(/[\s._-]E(\d{1,3})(?:\b|[^\d])/i)
              || epTitle.match(/^\s*(\d{1,3})\s*[.\-_)]/);
            if (me) episode = parseInt(me[1], 10) || 0;
          }
          if (episode > 0 && !season) {
            season = 1;
          }
        } catch (eSe) {}
        return { season: season, episode: episode };
      }

      function resolveImdbIdForIntroDb(card, isTv, cb) {
        if (!card || typeof card !== 'object') return cb('');
        var direct = String(card.imdb_id || (card.external_ids && card.external_ids.imdb_id) || '').trim().toLowerCase();
        if (/^tt\d{6,10}$/.test(direct)) return cb(direct);
        var tmdbId = Number(card.id || 0);
        if (!tmdbId) return cb('');
        var cacheKey = (isTv ? 'tv_' : 'movie_') + tmdbId;
        if (introDbImdbCache[cacheKey] !== undefined) return cb(introDbImdbCache[cacheKey]);
        var settled = false;
        var finish = function (rawId) {
          if (settled) return;
          settled = true;
          var id = String(rawId || '').trim().toLowerCase();
          if (!/^tt\d{6,10}$/.test(id)) id = '';
          if (id) introDbImdbCache[cacheKey] = id;
          cb(id);
        };
        var epPath = (isTv ? 'tv/' : 'movie/') + tmdbId + '/external_ids';
        var fallbackDirectTmdb = function () {
          if (window.Lampa && Lampa.TMDB && typeof Lampa.TMDB.api === 'function' && typeof Lampa.TMDB.key === 'function') {
            var url = Lampa.TMDB.api(epPath + '?api_key=' + Lampa.TMDB.key());
            if (typeof Lampa.Reguest === 'function') {
              try {
                var req = new Lampa.Reguest();
                req.timeout(7000);
                req.silent(url, function (d) { finish(d && d.imdb_id); }, function () { finish(''); });
                return;
              } catch (eReq) {}
            }
            if (typeof fetch === 'function') {
              fetch(url).then(function (r) { return r && r.ok ? r.json() : null; }).then(function (d) { finish(d && d.imdb_id); }).catch(function () { finish(''); });
              return;
            }
          }
          finish('');
        };
        if (window.Lampa && Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb && typeof Lampa.Api.sources.tmdb.get === 'function') {
          try {
            Lampa.Api.sources.tmdb.get(epPath, {}, function (d) {
              var found = String((d && d.imdb_id) || '').trim().toLowerCase();
              if (/^tt\d{6,10}$/.test(found)) finish(found);
              else fallbackDirectTmdb();
            }, function () {
              fallbackDirectTmdb();
            });
            return;
          } catch (eSrc) {}
        }
        fallbackDirectTmdb();
      }

      function normalizeClientIntroDbPayload(raw) {
        var out = [];
        if (!raw || typeof raw !== 'object') return out;
        if (Array.isArray(raw.segments)) return raw.segments;
        var labels = { recap: 'Пропустить повтор', intro: 'Пропустить заставку', outro: 'Пропустить титры', post_credits: 'К сцене после титров', 'post-credits': 'К сцене после титров' };
        ['recap', 'intro', 'outro', 'post_credits', 'post-credits'].forEach(function (k) {
          var item = raw[k];
          if (item && typeof item === 'object') {
            var st = Number(item.start_sec !== undefined ? item.start_sec : (item.start !== undefined ? item.start : (item.start_ms !== undefined ? Number(item.start_ms) / 1000 : NaN)));
            var en = Number(item.end_sec !== undefined ? item.end_sec : (item.end !== undefined ? item.end : (item.end_ms !== undefined ? Number(item.end_ms) / 1000 : NaN)));
            if (isFinite(st) && isFinite(en) && en > st + 1) {
              var normType = k === 'post-credits' ? 'post_credits' : k;
              out.push({ type: normType, start: st, end: en, label: labels[normType] || labels[k] || 'Пропустить' });
            }
          }
        });
        out.sort(function (a, b) { return a.start - b.start; });
        return out;
      }

      function fetchIntroDbSegmentsForPlayer(imdbId, isTv, season, episode, cb) {
        if (!imdbId) return cb([]);
        var qs = isTv
          ? ('imdb_id=' + encodeURIComponent(imdbId) + '&season=' + encodeURIComponent(String(season)) + '&episode=' + encodeURIComponent(String(episode)))
          : ('imdb_id=' + encodeURIComponent(imdbId) + '&is_movie=true');

        var acc = (typeof getActiveAccount === 'function') ? getActiveAccount() : null;
        var srvUrl = (typeof getEffectiveServerUrl === 'function') ? String(getEffectiveServerUrl(acc) || '').replace(/\/+$/, '') : '';
        var tok = String((acc && (acc.token || acc.key)) || '').trim();

        var fallbackPublic = function () {
          var pubUrl = 'https://api.introdb.app/segments?' + qs;
          if (window.Lampa && typeof Lampa.Reguest === 'function') {
            try {
              var req = new Lampa.Reguest();
              req.timeout(6500);
              req.silent(pubUrl, function (raw) { cb(normalizeClientIntroDbPayload(raw)); }, function () { cb([]); });
              return;
            } catch (ePubR) {}
          }
          if (typeof fetch === 'function') {
            fetch(pubUrl, { headers: { 'Accept': 'application/json' } })
              .then(function (r) { return r && r.ok ? r.json() : null; })
              .then(function (raw) { cb(normalizeClientIntroDbPayload(raw)); })
              .catch(function () { cb([]); });
          } else {
            cb([]);
          }
        };

        if (srvUrl && tok && typeof friendsApiRequest === 'function') {
          friendsApiRequest('GET', '/api/introdb/segments?' + qs, null, function (err, status, data) {
            if (!err && status >= 200 && status < 300 && data && data.ok && Array.isArray(data.segments)) {
              introDbState.lastDebug = 'server:' + imdbId + (isTv ? (' S' + season + 'E' + episode) : ' movie') + ' segs=' + data.segments.length + ' hasKey=' + (!!data.hasKey);
              return cb(data.segments);
            }
            introDbState.lastDebug = 'server_err:http=' + String(status || 0) + ' err=' + String((data && data.error) || err || 'bad_resp') + ' -> fallback';
            fallbackPublic();
          }, acc);
          return;
        }
        introDbState.lastDebug = 'public:' + imdbId + (isTv ? (' S' + season + 'E' + episode) : ' movie');
        fallbackPublic();
      }

      function startIntroDbForPlayerEvent(e, pCard) {
        cleanupIntroDbOverlay(true);
        if (getIntroDbSkipMode() === 'off') return;
        var actCard = null;
        try {
          var act = window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function' ? Lampa.Activity.active() : null;
          if (act && (act.movie || act.card)) actCard = act.movie || act.card;
        } catch (eAct) {}
        var card = pCard || activeTorrentSessionCard || lastOpenedCard || actCard;
        if (!card) {
          introDbState.lastDebug = 'skip:no_card';
          return;
        }
        var sid = introDbState.sessionId;
        var se = extractSeasonEpisodeForIntroDb(e, card);
        var isTv = !!(card.media_type === 'tv' || card.name || card.first_air_date || (se.season > 0 && se.episode > 0));
        if (isTv && (!se.season || !se.episode)) {
          introDbState.lastDebug = 'skip:no_season_episode:' + String((e && e.title) || '');
          return;
        }
        resolveImdbIdForIntroDb(card, isTv, function (imdbId) {
          if (!imdbId || introDbState.sessionId !== sid) {
            if (!imdbId) introDbState.lastDebug = 'skip:no_imdb_id:' + String(card.id || '');
            return;
          }
          fetchIntroDbSegmentsForPlayer(imdbId, isTv, se.season, se.episode, function (segs) {
            if (introDbState.sessionId !== sid) return;
            if (!Array.isArray(segs) || !segs.length) return;
            introDbState.segments = segs;
            attachIntroDbPlaybackWatchers();
          });
        });
      }

      if (window.Lampa && Lampa.Player && Lampa.Player.listener) {
        // Событийная модель синхронизации таймкодов плеера (Этап 3, v0.99.136 — без фонового setInterval)
        var playerActiveForTimeline = false;
        var lastProgressSyncAt = 0;
        var onPlayerTimeUpdate = function (eTuPayload) {
          try {
            handleIntroDbTimeUpdate(eTuPayload);
            if (!playerActiveForTimeline) return;
            var nowT = Date.now();
            var minPeriodMs = isLiteMode() ? 120000 : 60000;
            if (nowT - lastProgressSyncAt < minPeriodMs) return;
            lastProgressSyncAt = nowT;
            if (typeof syncTimelineIfChanged === 'function') syncTimelineIfChanged('player_progress');
          } catch (eTu) {
            logSilentError('player:timeupdate', eTu);
          }
        };
        Lampa.Player.listener.follow('start', function (e) {
          try {
            var pCard = e && (e.card || e.movie || (e.data && e.data.card));
            var pTor = e && (e.torrent || e.element || (e.data && e.data.torrent));
            if (e && e.timeline && e.timeline.hash) {
              setLastPlayedTimelineHash(e.timeline.hash);
            }
            if (typeof setActivePlaybackContext === 'function') {
              setActivePlaybackContext(e);
            }
            if (!pTor && e && typeof e.url === 'string') {
              var urlHash = extractTorrentInfoHash(e.url);
              if (urlHash) pTor = { Hash: urlHash, MagnetUri: buildPortableMagnet(urlHash, pCard ? getCardTitle(pCard) : '') };
            }
            setTimeout(function () {
              markCardAsWatching(pCard, pTor || null);
            }, 0);
            playerActiveForTimeline = true;
            lastProgressSyncAt = Date.now();
            startIntroDbForPlayerEvent(e, pCard);
          } catch (err) {
            logWarn('playerStart', err);
          }
        });
        Lampa.Player.listener.follow('timeupdate', onPlayerTimeUpdate);
        if (window.Lampa && Lampa.PlayerVideo && Lampa.PlayerVideo.listener && typeof Lampa.PlayerVideo.listener.follow === 'function') {
          Lampa.PlayerVideo.listener.follow('timeupdate', onPlayerTimeUpdate);
        }
        Lampa.Player.listener.follow('ended', function () {
          try {
            cleanupIntroDbOverlay(true);
            if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
            if (typeof syncTimelineIfChanged === 'function') syncTimelineIfChanged('player_ended', true);
          } catch (eEnd) {
            logSilentError('player:ended', eEnd);
          }
        });
        var lastPauseSyncAt = 0;
        Lampa.Player.listener.follow('pause', function () {
          try {
            var nowP = Date.now();
            if (nowP - lastPauseSyncAt < 10000) return;
            lastPauseSyncAt = nowP;
            if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
            if (typeof syncTimelineIfChanged === 'function') syncTimelineIfChanged('player_pause', true);
          } catch (eP) {
            logSilentError('player:pause', eP);
          }
        });
        var lastFilesModalRecoveryAt = 0;

        Lampa.Player.listener.follow('destroy', function () {
          try {
            cleanupIntroDbOverlay(true);
            playerActiveForTimeline = false;
            timelineDataRev += 1;
            if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
            scheduleUiTask('player_destroy_sync', function () {
              if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
              if (typeof recordCardProgressBridge === 'function') {
                try {
                  var pCard = (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.card) || activeTorrentSessionCard || lastOpenedCard;
                  if (pCard && window.Lampa && Lampa.Storage) {
                    var fvNow = Lampa.Storage.get('file_view', {}) || {};
                    var bRec = null;
                    if (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.timelineHash && fvNow[activePlaybackMeta.timelineHash]) {
                      bRec = fvNow[activePlaybackMeta.timelineHash];
                    }
                    if (!bRec) {
                      var lastH2 = (typeof getLastPlayedTimelineHash === 'function') ? getLastPlayedTimelineHash() : '';
                      if (lastH2 && fvNow[lastH2]) bRec = fvNow[lastH2];
                    }
                    if (!bRec && Lampa.Utils && typeof Lampa.Utils.hash === 'function') {
                      var origT = pCard.original_title || pCard.title || pCard.name || '';
                      var hOrig = origT ? String(Lampa.Utils.hash(origT)) : '';
                      if (hOrig && fvNow[hOrig]) bRec = fvNow[hOrig];
                    }
                    if (bRec && Number(bRec.time || 0) > 5) {
                      var bS = (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.isTv) ? (Number(activePlaybackMeta.season) || 0) : 0;
                      var bE = (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.isTv) ? (Number(activePlaybackMeta.episode) || 0) : 0;
                      recordCardProgressBridge(pCard, bRec.time, bRec.duration, bS, bE, true);
                    }
                  }
                } catch (eBridge) {}
              }
              if (typeof evaluateAutoMarkWatched === 'function' && window.Lampa && Lampa.Storage) {
                try {
                  var fvEnd = Lampa.Storage.get('file_view', {}) || {};
                  var endRec = null;
                  if (typeof activePlaybackMeta !== 'undefined' && activePlaybackMeta && activePlaybackMeta.timelineHash && fvEnd[activePlaybackMeta.timelineHash]) {
                    endRec = fvEnd[activePlaybackMeta.timelineHash];
                  }
                  if (!endRec) {
                    var lastH = (typeof getLastPlayedTimelineHash === 'function') ? getLastPlayedTimelineHash() : '';
                    if (lastH && fvEnd[lastH]) endRec = fvEnd[lastH];
                  }
                  if (endRec) evaluateAutoMarkWatched(endRec);
                } catch (eAw) {}
              }
              if (typeof syncTimelineIfChanged === 'function') syncTimelineIfChanged('player_stop', true);
            }, 300);
            var recoveredThisDestroy = false;
            function recoverTimedOutFilesModalIfNeeded() {
              try {
                if (recoveredThisDestroy) return false;
                if (Date.now() - lastFilesModalRecoveryAt < 2500) return false;
                if (typeof window.$ !== 'function') return false;
                if (window.Lampa && Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened()) return false;
                var $modal = $('.modal:not(.hide)').last();
                if (!$modal.length) return false;
                var titleText = String($modal.find('.modal__title').text() || '').trim().toLowerCase();
                var filesTitleLang = (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function')
                  ? String(Lampa.Lang.translate('torrent_files') || '').trim().toLowerCase()
                  : '';
                var isFilesModal = !titleText ||
                  titleText.indexOf('файл') !== -1 ||
                  titleText.indexOf('file') !== -1 ||
                  (filesTitleLang && titleText.indexOf(filesTitleLang) !== -1);
                if (!isFilesModal) return false;
                var mText = String($modal.text() || '').toLowerCase();
                var hasTimeoutErr =
                  mText.indexOf('время ожидания истекло') !== -1 ||
                  mText.indexOf('timeout') !== -1 ||
                  ($modal.find('.empty').length > 0 && $modal.find('.torrent-file, .torrent-serial').length === 0);
                if (hasTimeoutErr && activeTorrentSessionCard && activeTorrentSessionCard._ru_torrent) {
                  recoveredThisDestroy = true;
                  lastFilesModalRecoveryAt = Date.now();
                  var recCard = activeTorrentSessionCard;
                  try { if (window.Lampa && Lampa.Modal && typeof Lampa.Modal.close === 'function') Lampa.Modal.close(); } catch (eMc) {}
                  setTimeout(function () {
                    openSavedTorrent(recCard._ru_torrent, recCard, { autoPlayEpisode: false });
                  }, 140);
                  return true;
                }
              } catch (eRec) {
                logWarn('recoverTimedOutFilesModalIfNeeded', eRec);
              }
              return false;
            }
            isUserTouching = false;
            lastScrollAt = 0;
            scheduleUiTask('player_destroy_850', function () {
              if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
              if (typeof syncTimelineIfChanged === 'function') syncTimelineIfChanged('player_stop', true);
              if (recoverTimedOutFilesModalIfNeeded()) return;
              isUserTouching = false;
              var act = getActiveAct();
              if ((!act || act.component === 'main') && !isBlockingOverlayActive()) {
                activeTorrentSessionCard = null;
                if (settingsDirty || startModeDirty || watchingRowDirty) {
                  applyDirtySettings(true);
                } else if (typeof patchVisibleTimelineBadges === 'function') {
                  patchVisibleTimelineBadges();
                }
              } else if (typeof patchVisibleTimelineBadges === 'function') {
                patchVisibleTimelineBadges();
              } else if (typeof scheduleCardBadges === 'function') {
                scheduleCardBadges(false);
              }
            }, 850);
            scheduleUiTask('player_destroy_900', function () {
              if (!recoveredThisDestroy) recoverTimedOutFilesModalIfNeeded();
            }, 900);
          } catch (err) {
            logWarn('playerDestroy', err);
          }
        });
      }
      if (window.Lampa && Lampa.Favorite && Lampa.Favorite.listener) {
        Lampa.Favorite.listener.follow('add', function (e) {
          // Не воскрешаем в «Смотрю сейчас» фильмы, уже отмеченные как «Просмотрено»
          if (e && e.where === 'history' && e.card && !isCardWatched(e.card)) {
            markCardAsWatching(e.card, null);
          }
        });
      }

      patchTorrentDownloadHooks();
      hookParserResultsCache();
      patchActivityPushForWatching();
      hookCardTouchTracking();
      patchSelectForGridContextMenu();
      try {
        // Делегированный трекер .torrent-item объединён в hookCardTouchTracking (02_storage_lists.js)
      } catch (eTr) {}
    } catch (e) {
      logWarn('hookPlaybackAndCardEvents', e);
    }
  }

  function hookAppEvents() {
    try {
      document.addEventListener('pause', function () {
        lastHiddenAt = Date.now();
        if (typeof flushPendingTimelineTsMap === 'function') flushPendingTimelineTsMap();
        if (typeof flushDirtyAccountsKeepalive === 'function') flushDirtyAccountsKeepalive();
      }, false);
      document.addEventListener('resume', handleAppResume, false);
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          lastHiddenAt = Date.now();
          if (typeof flushPendingTimelineTsMap === 'function') flushPendingTimelineTsMap();
          if (typeof flushDirtyAccountsKeepalive === 'function') flushDirtyAccountsKeepalive();
        } else {
          handleAppResume();
        }
      });
      window.addEventListener('pagehide', function () {
        lastHiddenAt = Date.now();
        if (typeof flushPendingTimelineTsMap === 'function') flushPendingTimelineTsMap();
        if (typeof flushDirtyAccountsKeepalive === 'function') flushDirtyAccountsKeepalive();
      });
      window.addEventListener('pageshow', function (e) {
        if (e && e.persisted) handleAppResume();
      });

      function reorderLampaSettingsMenu() {
        try {
          if (typeof applyRightSettingsMenuSimplifier === 'function') {
            applyRightSettingsMenuSimplifier();
          }
        } catch (e) {}
      }

      function patchActivityBackGuard() {
        try {
          if (!window.Lampa || !Lampa.Activity) return;
          function wrapNavBack(methodName) {
            if (typeof Lampa.Activity[methodName] !== 'function' || Lampa.Activity[methodName]._ruBackGuarded) return;
            var origFn = Lampa.Activity[methodName];
            var guardedFn = function () {
              try {
                var active = typeof Lampa.Activity.active === 'function' ? Lampa.Activity.active() : null;
                var all = typeof Lampa.Activity.all === 'function' ? Lampa.Activity.all() : null;
                if (active && active.component && active.component !== 'main' && Array.isArray(all) && all.length <= 1) {
                  reloadMain(currentMode || getTargetStartMode(), false);
                  return;
                }
              } catch (e) {}
              var res = origFn.apply(this, arguments);
              try {
                if (settingsDirty || startModeDirty || watchingRowDirty) {
                  if (typeof ensureDirtyHomeWatcher === 'function') ensureDirtyHomeWatcher();
                }
                setTimeout(function () {
                  if (typeof syncActiveScreenRevision === 'function') syncActiveScreenRevision();
                  else applyDirtySettings(true);
                }, 140);
                setTimeout(function () {
                  if (typeof syncActiveScreenRevision === 'function') syncActiveScreenRevision();
                  else applyDirtySettings(true);
                }, 420);
              } catch (eAfter) {}
              return res;
            };
            guardedFn._ruBackGuarded = true;
            Lampa.Activity[methodName] = guardedFn;
          }
          wrapNavBack('back');
          wrapNavBack('backward');
        } catch (e) {
          logWarn('patchActivityBackGuard', e);
        }
      }
      patchActivityBackGuard();

      function patchControllerToggleHook() {
        try {
          if (!window.Lampa || !Lampa.Controller || typeof Lampa.Controller.toggle !== 'function' || Lampa.Controller.toggle._ruToggleWrapped) return;
          var origToggle = Lampa.Controller.toggle;
          var prevCtrlName = '';
          var wrappedToggle = function (name) {
            var prev = prevCtrlName;
            var cn = String(name || '').toLowerCase();
            // v0.99.60: Защита фокуса оверлеев Торшера на Android TV от перехвата фоновой загрузкой главной (content/menu/head)
            try {
              if (typeof window.$ === 'function') {
                if (cn && cn !== 'ru_pin_pad' && typeof pinModalOpen !== 'undefined' && pinModalOpen && $('.ru-pin-overlay').length > 0) {
                  prevCtrlName = 'ru_pin_pad';
                  return origToggle.call(this, 'ru_pin_pad');
                }
                if (cn && cn !== 'ru_profile_picker' && cn !== 'ru_pin_pad' && cn !== 'select' && cn !== 'input' && typeof profilePickerOpen !== 'undefined' && profilePickerOpen) {
                  var $pkOv = $('.ru-picker-overlay');
                  if ($pkOv.length > 0 && (!$pkOv[0] || !$pkOv[0].style || $pkOv[0].style.display !== 'none')) {
                    prevCtrlName = 'ru_profile_picker';
                    return origToggle.call(this, 'ru_profile_picker');
                  }
                }
                if (cn && cn !== 'ru_onboarding' && cn !== 'ru_pin_pad' && cn !== 'select' && cn !== 'input' && cn !== 'modal' && typeof onboardingWizardOpen !== 'undefined' && onboardingWizardOpen) {
                  var $onbOv = $('#ru-onboarding-overlay');
                  if ($onbOv.length > 0 && (!$onbOv[0] || !$onbOv[0].style || $onbOv[0].style.display !== 'none')) {
                    prevCtrlName = 'ru_onboarding';
                    return origToggle.call(this, 'ru_onboarding');
                  }
                }
              }
            } catch (eOvGuard) {}
            prevCtrlName = cn;
            var res = origToggle.apply(this, arguments);
            try {
              if (cn && cn !== 'input' && typeof setKeyboardOpenBodyGuard === 'function') {
                setKeyboardOpenBodyGuard(false);
              }
              // Защита фокуса стартового Lampa.Select от увода фоновой загрузкой главной
              if (isModalOpen && cn && cn !== 'select' && modalFocusRestores < 12) {
                var hasSelectDom = typeof window.$ === 'function' ? $('.selectbox').length > 0 : false;
                if (hasSelectDom) {
                  modalFocusRestores += 1;
                  setTimeout(function () {
                    if (isModalOpen && typeof window.$ === 'function' && $('.selectbox').length > 0) {
                      backToController('select');
                    }
                  }, 40);
                  return res;
                } else if (Date.now() - lastModalAt > 700) {
                  isModalOpen = false;
                }
              }
              if (cn.indexOf('search') !== -1 && typeof hideAiSearchTabInDom === 'function') {
                scheduleUiTask('hide_ai_ctrl_1', hideAiSearchTabInDom, 80);
                scheduleUiTask('hide_ai_ctrl_2', hideAiSearchTabInDom, 350);
              }
              if ((cn === 'content' || cn === 'torrents') && typeof injectParserPickerButtonIntoTorrentsBar === 'function') {
                scheduleUiTask('inject_tor_parser_btn_1', injectParserPickerButtonIntoTorrentsBar, 120);
                scheduleUiTask('inject_tor_parser_btn_2', injectParserPickerButtonIntoTorrentsBar, 500);
              }
              if ((cn === 'settings' || cn === 'settings_main') && typeof applyRightSettingsMenuSimplifier === 'function') {
                setTimeout(applyRightSettingsMenuSimplifier, 0);
                setTimeout(applyRightSettingsMenuSimplifier, 90);
              }
              if (cn === 'menu' && !isModalOpen) {
                scheduleMenuCheck();
              } else if (cn === 'content') {
                if (typeof pendingHotInstallStartup !== 'undefined' && pendingHotInstallStartup && typeof consumePendingHotInstallStartup === 'function') {
                  if (consumePendingHotInstallStartup()) return res;
                }
                var fromModal = prev === 'modal' || prev === 'player' || prev.indexOf('player') === 0;
                var fromSelect = prev === 'select';
                if (settingsDirty || startModeDirty || (!fromSelect && watchingRowDirty)) {
                  if (typeof ensureDirtyHomeWatcher === 'function') ensureDirtyHomeWatcher();
                  setTimeout(function () { applyDirtySettings(true); }, fromModal ? 600 : 200);
                  setTimeout(function () { applyDirtySettings(true); }, fromModal ? 1100 : 540);
                } else if (!fromSelect) {
                  setTimeout(function () {
                    if (typeof syncActiveScreenRevision === 'function') syncActiveScreenRevision();
                  }, fromModal ? 600 : 180);
                }
              }
            } catch (eTog) {}
            return res;
          };
          wrappedToggle._ruToggleWrapped = true;
          wrappedToggle._ruSettingsSimpVer = PLUGIN_VER_NUM;
          Lampa.Controller.toggle = wrappedToggle;
        } catch (e) {
          logWarn('patchControllerToggleHook', e);
        }
      }
      patchControllerToggleHook();

      if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('activity', function (e) {
          try {
            var comp = (e && e.component) || (e && e.object && e.object.component) || '';
            var evType = e && e.type ? String(e.type) : '';
            if (comp === 'torrents' && (evType === 'start' || evType === 'ready' || evType === 'build') && typeof injectParserPickerButtonIntoTorrentsBar === 'function') {
              scheduleUiTask('inject_tor_parser_act_1', injectParserPickerButtonIntoTorrentsBar, 100);
              scheduleUiTask('inject_tor_parser_act_2', injectParserPickerButtonIntoTorrentsBar, 450);
            }
            var isReturnEv = evType === 'back' || evType === 'backward' || evType === 'active' || evType === 'resume' || evType === 'destroy';
            if (e && (evType === 'start' || evType === 'complite' || isReturnEv)) {
              var checkMainReturn = function () {
                try {
                  var act = getActiveAct();
                  var isMainNow = (act && act.component === 'main') || (!act && comp === 'main');
                  if (!isMainNow) return;
                  setTimeout(syncMainHeaderTitle, 60);
                  setTimeout(syncMainHeaderTitle, 320);
                  var sm = getStartMode();
                  if (settingsDirty || startModeDirty || watchingRowDirty) {
                    applyDirtySettings(true);
                  } else {
                    if (typeof syncActiveScreenRevision === 'function') syncActiveScreenRevision();
                    if (evType !== 'complite' && sm !== 'ask' && sm !== 'standard') {
                      setTimeout(ensureCustomMainIfNeeded, 200);
                    }
                  }
                } catch (eChk) {}
              };
              if (comp === 'main' && (evType === 'start' || evType === 'complite')) {
                checkMainReturn();
              } else {
                // При возврате (back/backward/destroy) Lampa обновляет Activity.active() чуть позже события
                setTimeout(checkMainReturn, 80);
                setTimeout(checkMainReturn, 300);
              }
            }
          } catch (err) {
            logWarn('activityListener', err);
          }
        });
        // Обработчик выхода из плеера объединён в hookPlaybackAndCardEvents (единое чистое обновление через 850 мс).
        Lampa.Listener.follow('settings', function (e) {
          if (e && e.type === 'open') {
            setTimeout(reorderLampaSettingsMenu, 40);
            setTimeout(reorderLampaSettingsMenu, 180);
          }
          if (e && e.type === 'close') applyDirtySettings();
        });
      }

      if (window.Lampa && Lampa.Settings && Lampa.Settings.listener) {
        Lampa.Settings.listener.follow('open', function (e) {
          var openedName = e && e.name ? String(e.name) : '';
          if (openedName === PLUGIN_ID || openedName.indexOf(PLUGIN_ID + '_') === 0) {
            torsherSettingsVisited = true;
          }
          setTimeout(reorderLampaSettingsMenu, 40);
          setTimeout(reorderLampaSettingsMenu, 180);
        });
        Lampa.Settings.listener.follow('close', function () {
          activeTorsherSettingsSub = '';
          if (typeof setKeyboardOpenBodyGuard === 'function') setKeyboardOpenBodyGuard(false);
          torsherSettingsVisited = false;
          // Обновляем главную страницу при выходе из настроек ТОЛЬКО если реально были изменены настройки главной (settingsDirty / startModeDirty / watchingRowDirty)
          if (settingsDirty || startModeDirty || watchingRowDirty) {
            if (typeof ensureDirtyHomeWatcher === 'function') ensureDirtyHomeWatcher();
            // Lampa переключает контроллер с 'settings' на 'content' ПОСЛЕ события close — ждём 220мс (и контрольный повтор через 650мс)
            setTimeout(function () { applyDirtySettings(true); }, 220);
            setTimeout(function () { applyDirtySettings(true); }, 650);
          }
        });
      }

      if (typeof installGamepadBridge === 'function') installGamepadBridge();
    } catch (e) {
      logWarn('hookAppEvents', e);
    }
  }

  // Надёжный выход из приложения Lampa (Android APK top.rootu.lampa, Android TV, Tizen, браузер)
  function exitLampaAppSafe() {
    try {
      if (window.Lampa && Lampa.Android && typeof Lampa.Android.exit === 'function') {
        Lampa.Android.exit();
        return true;
      }
    } catch (e1) {}
    try {
      if (window.AndroidJS && typeof window.AndroidJS.exit === 'function') {
        window.AndroidJS.exit();
        return true;
      }
    } catch (e2) {}
    try {
      if (window.Android && typeof window.Android.exit === 'function') {
        window.Android.exit();
        return true;
      }
    } catch (e3) {}
    try {
      if (window.tizen && window.tizen.application && typeof window.tizen.application.getCurrentApplication === 'function') {
        var tApp = window.tizen.application.getCurrentApplication();
        if (tApp && typeof tApp.exit === 'function') {
          tApp.exit();
          return true;
        }
      }
    } catch (e4) {}
    try {
      if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.out === 'function') {
        Lampa.Activity.out();
      }
    } catch (e5) {}
    try {
      if (typeof window.close === 'function') window.close();
    } catch (e6) {}
    return false;
  }

  // Универсальное окно выхода / смены профиля (в т.ч. при нажатии B на геймпаде с главного экрана)
  function openTorsherExitModal(returnCtrl) {
    try {
      if (!window.Lampa || !Lampa.Select || typeof Lampa.Select.show !== 'function') {
        exitLampaAppSafe();
        return;
      }
      var accs = typeof getAccountsList === 'function' ? getAccountsList() : [];
      var items = [];
      if (accs.length >= 2) {
        items.push({ title: '👥 Сменить пользователя', subtitle: 'Открыть экран выбора профиля «Кто смотрит?»', act: 'switch' });
      }
      items.push({ title: '🚪 Выйти из Lampa', subtitle: 'Закрыть приложение', act: 'exit' });
      items.push({ title: 'Отмена', act: 'cancel' });
      var prevCtrl = returnCtrl || 'content';
      Lampa.Select.show({
        title: 'Выход из Lampa',
        _ru_custom_select: true,
        items: items,
        onSelect: function (sel) {
          if (!sel || sel.act === 'cancel') {
            backToController(prevCtrl);
            return;
          }
          if (sel.act === 'switch') {
            if (typeof closeSelectOnly === 'function') closeSelectOnly();
            setTimeout(function () {
              if (typeof openProfilePickerOverlay === 'function') openProfilePickerOverlay(null, { force: true });
            }, 180);
            return;
          }
          if (sel.act === 'exit') {
            exitLampaAppSafe();
          }
        },
        onBack: function () { backToController(prevCtrl); }
      });
    } catch (eEx) {
      logSilentError('openTorsherExitModal', eEx);
    }
  }

  // Стандартная раскладка геймпада Xbox (W3C Standard Gamepad / Android TV):
  // A (buttons[0] / 96) = OK / Enter (удержание >= 600 мс = контекстное меню),
  // B (buttons[1] / 97) и View/Back (buttons[8] / 109) = Назад / Выход,
  // X (buttons[2] / 99) = Контекстное меню карточки (долгий тап),
  // Menu/Start (buttons[9] / 108) = Левое меню,
  // D-pad (buttons[12..15]) и левый стик (axes[0..1]) = Навигация.
  var _ruGamepadBridgeInstalled = false;
  var _ruLastGamepadBackAt = 0;
  var _ruLastGamepadEnterAt = 0;
  var _ruLastGamepadLongAt = 0;
  var _ruLastGamepadMenuAt = 0;

  function triggerGamepadMove(dir) {
    try {
      if (!dir || !window.Lampa || !Lampa.Controller || typeof Lampa.Controller.move !== 'function') return false;
      Lampa.Controller.move(dir);
      return true;
    } catch (eGm) {
      return false;
    }
  }

  function triggerGamepadEnter() {
    try {
      var now = Date.now();
      if (now - _ruLastGamepadEnterAt < 180) return false;
      _ruLastGamepadEnterAt = now;
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enter === 'function') {
        Lampa.Controller.enter();
        return true;
      }
      return false;
    } catch (eGe) {
      return false;
    }
  }

  function triggerGamepadLong() {
    try {
      var now = Date.now();
      if (now - _ruLastGamepadLongAt < 280) return false;
      _ruLastGamepadLongAt = now;
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.long === 'function') {
        Lampa.Controller.long();
        return true;
      }
      if (typeof window.$ === 'function') {
        var $f = $('.focus').last();
        if ($f && $f.length) {
          $f.trigger('hover:long');
          return true;
        }
      }
      return false;
    } catch (eGl) {
      return false;
    }
  }

  function triggerGamepadMenu() {
    try {
      var now = Date.now();
      if (now - _ruLastGamepadMenuAt < 240) return false;
      _ruLastGamepadMenuAt = now;
      if (!window.Lampa || !Lampa.Controller) return false;
      var en = typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
      var cname = en && en.name ? String(en.name).toLowerCase() : '';
      if (cname === 'menu' && typeof Lampa.Controller.back === 'function') {
        Lampa.Controller.back();
        return true;
      }
      if (cname === 'content' && typeof Lampa.Controller.toggle === 'function') {
        Lampa.Controller.toggle('menu');
        return true;
      }
      return false;
    } catch (eGmenu) {
      return false;
    }
  }

  function triggerGamepadBack() {
    try {
      var now = Date.now();
      if (now - _ruLastGamepadBackAt < 200) return false;
      _ruLastGamepadBackAt = now;

      if (!window.Lampa || !Lampa.Controller || typeof Lampa.Controller.back !== 'function') return false;

      var beforeCtrl = '';
      var beforeStackLen = 0;
      try {
        var en0 = typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
        beforeCtrl = en0 && en0.name ? String(en0.name).toLowerCase() : '';
        if (Lampa.Activity && typeof Lampa.Activity.all === 'function') {
          var arr0 = Lampa.Activity.all();
          beforeStackLen = Array.isArray(arr0) ? arr0.length : 0;
        }
      } catch (eB0) {}

      Lampa.Controller.back();

      var afterCtrl = '';
      var afterStackLen = beforeStackLen;
      try {
        var en1 = typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
        afterCtrl = en1 && en1.name ? String(en1.name).toLowerCase() : '';
        if (Lampa.Activity && typeof Lampa.Activity.all === 'function') {
          var arr1 = Lampa.Activity.all();
          afterStackLen = Array.isArray(arr1) ? arr1.length : beforeStackLen;
        }
      } catch (eB1) {}

      // Если мы уже на корневом экране (main/menu) и Lampa.Controller.back() ничего не закрыл — открываем окно выхода
      if (beforeStackLen <= 1 && afterStackLen <= 1 && beforeCtrl === afterCtrl && (beforeCtrl === 'content' || beforeCtrl === 'menu')) {
        openTorsherExitModal(beforeCtrl);
      }
      return true;
    } catch (eGb) {
      logSilentError('triggerGamepadBack', eGb);
      return false;
    }
  }

  function installGamepadBridge() {
    if (_ruGamepadBridgeInstalled || typeof window === 'undefined') return;
    _ruGamepadBridgeInstalled = true;

    var lastKeydownBackAt = 0;
    var lastKeydownEnterAt = 0;
    var lastKeydownNavAt = 0;
    var lastKeydownLongAt = 0;
    var lastKeydownMenuAt = 0;

    // 1) Перехват Android-кодов стандартного геймпада Xbox (A=96, B=97, X=99, Start=108, Select=109, Esc=111)
    try {
      window.addEventListener('keydown', function (ev) {
        if (!ev) return;
        var kc = ev.keyCode || ev.which || 0;
        var k = String(ev.key || '');
        var code = String(ev.code || '');

        if (kc === 37 || kc === 38 || kc === 39 || kc === 40 || kc === 19 || kc === 20 || kc === 21 || kc === 22 ||
            k === 'ArrowLeft' || k === 'ArrowUp' || k === 'ArrowRight' || k === 'ArrowDown') {
          lastKeydownNavAt = Date.now();
          return;
        }
        if (kc === 13 || kc === 23 || k === 'Enter') {
          lastKeydownEnterAt = Date.now();
          return;
        }
        if (kc === 27 || kc === 4 || kc === 461 || kc === 10009 || k === 'Escape') {
          lastKeydownBackAt = Date.now();
          return;
        }
        if (kc === 96 || k === 'GamepadA' || code === 'ButtonA') {
          lastKeydownEnterAt = Date.now();
          try { ev.preventDefault(); ev.stopPropagation(); } catch (eEvA) {}
          triggerGamepadEnter();
          return;
        }
        if (kc === 97 || kc === 109 || kc === 111 || k === 'GoBack' || k === 'BrowserBack' || k === 'GamepadB' || code === 'ButtonB') {
          lastKeydownBackAt = Date.now();
          try { ev.preventDefault(); ev.stopPropagation(); } catch (eEvB) {}
          triggerGamepadBack();
          return;
        }
        if (kc === 99 || k === 'GamepadX' || code === 'ButtonX') {
          lastKeydownLongAt = Date.now();
          try { ev.preventDefault(); ev.stopPropagation(); } catch (eEvX) {}
          triggerGamepadLong();
          return;
        }
        if (kc === 108 || k === 'GamepadStart' || code === 'ButtonStart') {
          lastKeydownMenuAt = Date.now();
          try { ev.preventDefault(); ev.stopPropagation(); } catch (eEvM) {}
          triggerGamepadMenu();
        }
      }, true);
    } catch (eKd) {}

    // 2) HTML5 Gamepad API (стандартная Xbox-раскладка: A=0, B=1, X=2, View=8, Menu=9, D-pad=12..15, левый стик)
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;

    var rafId = 0;
    var padStates = {};
    var STICK_DEADZONE = 0.55;
    var NAV_INITIAL_DELAY = 360;
    var NAV_REPEAT_MS = 130;
    var LONG_PRESS_MS = 600;

    function isBtnPressed(pad, idx) {
      return !!(pad && pad.buttons && pad.buttons[idx] && pad.buttons[idx].pressed);
    }

    function hasConnectedGamepad() {
      try {
        var pads = navigator.getGamepads();
        if (!pads) return false;
        for (var i = 0; i < pads.length; i++) {
          if (pads[i] && pads[i].connected) return true;
        }
      } catch (eGp) {}
      return false;
    }

    function getNavDir(pad) {
      if (isBtnPressed(pad, 12)) return 'up';
      if (isBtnPressed(pad, 13)) return 'down';
      if (isBtnPressed(pad, 14)) return 'left';
      if (isBtnPressed(pad, 15)) return 'right';
      if (pad.axes && pad.axes.length >= 2) {
        var ax = Number(pad.axes[0]) || 0;
        var ay = Number(pad.axes[1]) || 0;
        if (Math.abs(ax) > STICK_DEADZONE || Math.abs(ay) > STICK_DEADZONE) {
          if (Math.abs(ax) >= Math.abs(ay)) return ax < 0 ? 'left' : 'right';
          return ay < 0 ? 'up' : 'down';
        }
      }
      return '';
    }

    function pollGamepads() {
      rafId = 0;
      if (typeof document !== 'undefined' && document.hidden) {
        if (hasConnectedGamepad()) rafId = requestAnimationFrame(pollGamepads);
        return;
      }
      var anyConnected = false;
      try {
        var pads = navigator.getGamepads();
        if (pads) {
          var now = Date.now();
          for (var i = 0; i < pads.length; i++) {
            var pad = pads[i];
            if (!pad || !pad.connected || !pad.buttons) continue;
            anyConnected = true;
            var pid = String(pad.index != null ? pad.index : i);
            var st = padStates[pid];
            if (!st) {
              st = { b0: false, b0DownAt: 0, b0LongFired: false, b1: false, b2: false, b8: false, b9: false, navDir: '', navNextAt: 0 };
              padStates[pid] = st;
            }

            // A (buttons[0]): короткое нажатие = OK, удержание >= 600 мс = контекстное меню (долгий тап)
            var curB0 = isBtnPressed(pad, 0);
            if (curB0 && !st.b0) {
              st.b0DownAt = now;
              st.b0LongFired = false;
            } else if (curB0 && st.b0 && !st.b0LongFired && (now - st.b0DownAt) >= LONG_PRESS_MS) {
              st.b0LongFired = true;
              if ((now - lastKeydownLongAt) > 200) triggerGamepadLong();
            } else if (!curB0 && st.b0 && !st.b0LongFired) {
              if ((now - lastKeydownEnterAt) > 180) triggerGamepadEnter();
            }
            st.b0 = curB0;

            // B (buttons[1]) и View/Back (buttons[8]): Назад / Выход
            var curB1 = isBtnPressed(pad, 1);
            var curB8 = isBtnPressed(pad, 8);
            if ((curB1 && !st.b1) || (curB8 && !st.b8)) {
              if ((now - lastKeydownBackAt) > 180) triggerGamepadBack();
            }
            st.b1 = curB1;
            st.b8 = curB8;

            // X (buttons[2]): контекстное меню карточки (долгий тап)
            var curB2 = isBtnPressed(pad, 2);
            if (curB2 && !st.b2) {
              if ((now - lastKeydownLongAt) > 200) triggerGamepadLong();
            }
            st.b2 = curB2;

            // Menu / Start (buttons[9]): левое боковое меню
            var curB9 = isBtnPressed(pad, 9);
            if (curB9 && !st.b9) {
              if ((now - lastKeydownMenuAt) > 200) triggerGamepadMenu();
            }
            st.b9 = curB9;

            // D-pad (buttons[12..15]) + левый стик: навигация с автоповтором (только если система не шлёт Arrow/DPAD)
            var dir = getNavDir(pad);
            if (dir) {
              if (dir !== st.navDir) {
                st.navDir = dir;
                st.navNextAt = now + NAV_INITIAL_DELAY;
                if ((now - lastKeydownNavAt) > 160) triggerGamepadMove(dir);
              } else if (now >= st.navNextAt) {
                st.navNextAt = now + NAV_REPEAT_MS;
                if ((now - lastKeydownNavAt) > 160) triggerGamepadMove(dir);
              }
            } else {
              st.navDir = '';
              st.navNextAt = 0;
            }
          }
        }
      } catch (ePoll) {}
      if (anyConnected && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(pollGamepads);
      }
    }

    function startPollingIfNeeded() {
      if (!rafId && typeof requestAnimationFrame === 'function' && hasConnectedGamepad()) {
        rafId = requestAnimationFrame(pollGamepads);
      }
    }

    try {
      window.addEventListener('gamepadconnected', function () { startPollingIfNeeded(); });
      window.addEventListener('gamepaddisconnected', function (e) {
        try {
          if (e && e.gamepad && e.gamepad.index != null) delete padStates[String(e.gamepad.index)];
        } catch (eDel) {}
        if (!hasConnectedGamepad() && rafId && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      });
      startPollingIfNeeded();
    } catch (eEvG) {}
  }

  // --- Боковое меню «Торшер» (сразу под «Главной» в фиксированном порядке) ---

  function backToController(controllerName) {
    try {
      var target = controllerName || 'settings_component';
      // В Lampa контроллер карточки фильма называется 'content' (с обработчиком back -> Activity.backward),
      // а вызов toggle('full_start') переводит на несуществующий контроллер и ломает кнопку/жест «Назад».
      if (target === 'full_start') target = 'content';
      if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
        Lampa.Controller.toggle(target);
      }
    } catch (e) {
      logWarn('backToController', e);
    }
  }

  function backToSettings() {
    backToController('settings_component');
  }

  function openComboMenuSelect() {
    try {
      if (!window.Lampa || !Lampa.Select) {
        reloadMain('combo', true);
        return;
      }

      var customCount = getCustomComboRowIds().length;
      var items = [
        {
          title: 'Моя комбинация',
          subtitle: 'Настраиваемая витрина (' + formatRowsCount(customCount) + ')',
          mode: 'combo',
          selected: true
        },
        {
          title: '⚙ Настроить ряды текущей страницы',
          subtitle: 'Добавить, убрать или переставить отдельные ряды из любого раздела',
          action: 'edit_current_rows'
        },
        {
          title: '🎲 Что посмотреть на вечер?',
          subtitle: 'Быстрый подборщик по типу и настроению (рейтинг 7+)',
          action: 'evening_picker'
        }
      ];

      for (var i = 0; i < COMBO_PRESETS.length; i++) {
        items.push({
          title: COMBO_PRESETS[i].title,
          subtitle: getPresetSubtitle(COMBO_PRESETS[i]),
          mode: COMBO_PRESETS[i].mode
        });
      }

      Lampa.Select.show({
        title: 'Комбинация — выберите вариант',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (item && item.action === 'edit_current_rows') {
            var editMode = (currentMode && currentMode !== 'standard') ? currentMode : 'combo';
            if (typeof openUniversalRowEditor === 'function') {
              openUniversalRowEditor(editMode, function () { openComboMenuSelect(); });
            }
            return;
          }
          if (item && item.action === 'evening_picker') { openEveningPickerSelect(); return; }
          if (item && item.mode) reloadMain(item.mode, true);
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      logWarn('openComboMenuSelect', e);
      reloadMain('combo', true);
    }
  }

  function openSectionMenu(title, items, fallbackMode) {
    try {
      if (!window.Lampa || !Lampa.Select) {
        reloadMain(fallbackMode, true);
        return;
      }
      Lampa.Select.show({
        title: title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (item && item.mode) reloadMain(item.mode, true);
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      logWarn('openSectionMenu:' + fallbackMode, e);
      reloadMain(fallbackMode, true);
    }
  }

  function openAllMoviesMenuSelect() {
    var orderLabel = getBool('world_first', false) ? 'Мир → Наше' : 'Наше → Мир';
    openSectionMenu('Все фильмы (Наше + Мир)', [
      { title: 'Фильмы: Новые, лучшие и классика', subtitle: orderLabel + ' (7 рядов)', mode: 'all_movies', selected: true },
      { title: 'Фильмы по жанрам', subtitle: '12 жанров — ' + orderLabel + ' (48 рядов)', mode: 'all_movies_genres' }
    ], 'all_movies');
  }

  function openAllCartoonsMenuSelect() {
    var orderLabel = getBool('world_first', false) ? 'Мир → Наше → СССР' : 'Наше → СССР → Мир';
    openSectionMenu('Мультфильмы и детское', [
      { title: 'Все мультфильмы (Наше + СССР + Мир)', subtitle: orderLabel + ' (12 рядов)', mode: 'all_cartoons', selected: true },
      { title: 'Полнометражные мультфильмы', subtitle: 'Новые, лучшие и советские', mode: 'all_cartoons_movie' },
      { title: 'Мультсериалы', subtitle: 'Новые, лучшие и классика', mode: 'all_cartoons_tv' },
      { title: 'Советские мультфильмы и детское (СССР)', subtitle: 'Мультфильмы, мультсериалы и детские фильмы', mode: 'ru_soviet_kids' },
      { title: 'Аниме-сказки и фильмы', subtitle: 'Полнометражное японское аниме', mode: 'anime_movies' }
    ], 'all_cartoons');
  }

  function openEveningPickerSelect(stepMedia, stepMood) {
    try {
      if (!stepMedia) {
        Lampa.Select.show({
          title: '🎲 Что посмотреть на вечер? — Шаг 1/2',
          _ru_custom_select: true,
          items: [
            { title: 'Фильм', subtitle: 'Полнометражное кино (рейтинг 7+)', media: 'movie', selected: true },
            { title: 'Сериал', subtitle: 'Увлекательные сериалы (рейтинг 7+)', media: 'tv' },
            { title: 'Мультфильм', subtitle: 'Для всей семьи (рейтинг 7+)', media: 'cartoon' }
          ],
          onSelect: function (it) { if (it && it.media) openEveningPickerSelect(it.media, null); },
          onBack: function () { backToController('menu'); }
        });
        return;
      }
      if (!stepMood) {
        var moods = [
          { title: 'Любое (Топ 7+)', subtitle: 'Лучшее из непросмотренного', mood: 'any', selected: true },
          { title: 'Лёгкое и смешное', subtitle: 'Комедии', mood: 'comedy' },
          { title: 'Держит в напряжении', subtitle: 'Триллеры и детективы', mood: 'thriller' },
          { title: 'Фантастика и фэнтези', subtitle: 'Другие миры и приключения', mood: 'scifi' },
          { title: 'Драма и мелодрама', subtitle: 'Сильные истории', mood: 'drama' },
          { title: 'Семейное и доброе', subtitle: 'Для уютного просмотра', mood: 'family' }
        ];
        Lampa.Select.show({
          title: '🎲 Настроение — Шаг 2/2',
          _ru_custom_select: true,
          items: moods,
          onSelect: function (it) { if (it && it.mood) openEveningPickerSelect(stepMedia, it.mood); },
          onBack: function () { openEveningPickerSelect(null, null); }
        });
        return;
      }
      var isTv = stepMedia === 'tv';
      var isCart = stepMedia === 'cartoon';
      var genreMapMovie = { comedy: '35', thriller: '53%7C9648', scifi: '878%7C14', drama: '18%7C10749', family: '10751' };
      var genreMapTv = { comedy: '35', thriller: '9648%7C80', scifi: '10765', drama: '18', family: '10751' };
      var g = isCart ? '16' : (isTv ? (genreMapTv[stepMood] || '') : (genreMapMovie[stepMood] || ''));
      var ep = 'discover/' + (isTv ? 'tv' : 'movie') + '?sort_by=vote_average.desc&vote_average.gte=7.0&vote_count.gte=' + (isTv ? 60 : 150) + (g ? '&with_genres=' + g : '');
      var rndPage = Math.floor(Math.random() * 4) + 1;
      noty('Подбираю варианты на вечер...');
      fetchTmdbEndpoint(ep, { page: rndPage }, function (json) {
        var raw = (json && Array.isArray(json.results)) ? json.results : [];
        var watchedMap = getWatchedMap();
        var hiddenMap = getHiddenMap();
        var filtered = filterCards(raw, false, false, false, '').filter(function (c) {
          var k = getCardKey(c);
          return k && !watchedMap[k] && !hiddenMap[k];
        });
        for (var i = filtered.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = filtered[i]; filtered[i] = filtered[j]; filtered[j] = tmp;
        }
        var picks = filtered.slice(0, 8);
        if (!picks.length) {
          noty('Не нашлось новых вариантов — попробуйте другое настроение');
          return;
        }
        var items = picks.map(function (c, idx) {
          var yr = String(c.release_date || c.first_air_date || '').slice(0, 4);
          var rt = c.vote_average ? Number(c.vote_average).toFixed(1) : '';
          return {
            title: getCardTitle(c) + (yr ? ' (' + yr + ')' : ''),
            subtitle: (rt ? '★ ' + rt + ' · ' : '') + (c.overview ? String(c.overview).slice(0, 85) + '…' : 'Открыть карточку'),
            card: c,
            selected: idx === 0
          };
        });
        items.push({ title: '🔄 Другие варианты', subtitle: 'Подобрать ещё 8 вариантов', action: 'reroll' });
        Lampa.Select.show({
          title: '🎲 Подборка на вечер',
          _ru_custom_select: true,
          items: items,
          onSelect: function (it) {
            if (!it) return;
            if (it.action === 'reroll') { openEveningPickerSelect(stepMedia, stepMood); return; }
            if (it.card) openCardFullForced(it.card);
          },
          onBack: function () { openEveningPickerSelect(stepMedia, null); }
        });
      }, function () {
        noty('Не удалось загрузить подборку TMDB');
      });
    } catch (e) {
      logWarn('openEveningPickerSelect', e);
    }
  }

  function openAllTvMenuSelect() {
    var orderLabel = getBool('world_first', false) ? 'Мир → Наше' : 'Наше → Мир';
    openSectionMenu('Все сериалы (Наше + Мир)', [
      { title: 'Сериалы: Новые, лучшие и классика', subtitle: orderLabel + ' (6 рядов)', mode: 'all_tv', selected: true },
      { title: 'Сериалы по жанрам', subtitle: '9 жанров — ' + orderLabel + ' (36 рядов)', mode: 'all_tv_genres' }
    ], 'all_tv');
  }

  function openRuMenuSelect() {
    openSectionMenu('Наше кино — выберите раздел', [
      { title: 'Наше кино (главная)', subtitle: 'Новые и лучшие с 1992 г., советское (12 рядов)', mode: 'ru', selected: true },
      { title: 'Наше кино: Фильмы (жанры)', subtitle: '12 жанров — новые и лучшие с 1992 г.', mode: 'ru_movies' },
      { title: 'Наше кино: Сериалы (жанры)', subtitle: '9 жанров — новые и лучшие с 1992 г.', mode: 'ru_tv' },
      { title: 'Наше кино: Мультфильмы', subtitle: 'Новые, лучшие и советские (6 рядов)', mode: 'ru_cartoons' },
      { title: 'Советское кино (до 1991)', subtitle: 'Фильмы, сериалы, мультфильмы и детское (5 рядов)', mode: 'ru_soviet' }
    ], 'ru');
  }

  function openWorldMenuSelect() {
    openSectionMenu('Мир — выберите раздел', [
      { title: 'Мир (главная)', subtitle: 'Новые и лучшие с 2000 г., классика (12 рядов)', mode: 'world', selected: true },
      { title: 'Мир: Фильмы (жанры)', subtitle: '12 жанров — новые и лучшие с 2000 г.', mode: 'world_movies' },
      { title: 'Мир: Сериалы (жанры)', subtitle: '9 жанров — новые и лучшие с 2000 г.', mode: 'world_tv' },
      { title: 'Мир: Мультфильмы', subtitle: 'Новые, лучшие и классика 1960–1999 (6 рядов)', mode: 'world_cartoons' },
      { title: 'Мировая классика (1960–1999)', subtitle: 'Фильмы, сериалы, мультфильмы и мультсериалы (4 ряда)', mode: 'world_classic' },
      { title: 'Стандартная главная Lampa', subtitle: 'Оригинальная витрина Lampa без фильтров', mode: 'standard' }
    ], 'world');
  }

  function openTrMenuSelect() {
    openSectionMenu('Турецкое — выберите раздел', [
      { title: 'Турецкое (главная)', subtitle: 'Новые и лучшие сериалы и фильмы (4 ряда)', mode: 'tr', selected: true },
      { title: 'Турецкие сериалы (жанры)', subtitle: '5 жанров — новые и лучшие с 2005 г.', mode: 'tr_tv' },
      { title: 'Турецкие фильмы (жанры)', subtitle: '5 жанров — новые и лучшие с 2005 г.', mode: 'tr_movies' }
    ], 'tr');
  }

  function openKrMenuSelect() {
    openSectionMenu('Корейское — выберите раздел', [
      { title: 'Корейское (главная)', subtitle: 'Новые и лучшие сериалы и фильмы (4 ряда)', mode: 'kr', selected: true },
      { title: 'Корейские фильмы (жанры)', subtitle: '12 жанров — новые и лучшие с 2000 г.', mode: 'kr_movies' },
      { title: 'Корейские сериалы (жанры)', subtitle: '9 жанров — новые и лучшие с 2000 г.', mode: 'kr_tv' }
    ], 'kr');
  }

  function openInMenuSelect() {
    openSectionMenu('Индийское — выберите раздел', [
      { title: 'Индийское (главная)', subtitle: 'Новинки, лучшее, Южная Индия, триллеры, классика и сериалы (6 рядов)', mode: 'in', selected: true },
      { title: 'Индийские фильмы по жанрам', subtitle: '8 жанров: масала-экшен, мелодрамы, триллеры, эпосы, музыкальные', mode: 'in_movies' },
      { title: 'Болливуд и Южная Индия', subtitle: 'Отдельно хинди (Болливуд) и телугу/тамильский/малаялам/каннада', mode: 'in_regions' },
      { title: 'Индийские сериалы', subtitle: 'Новинки, лучшие и жанры веб-сериалов (5 рядов)', mode: 'in_tv' }
    ], 'in');
  }

  function openAnimeMenuSelect() {
    openSectionMenu('Японское аниме — выберите раздел', [
      { title: 'Японское аниме (главная)', subtitle: 'Романтика, добрые сериалы и фильмы без 18+ (6 рядов)', mode: 'anime', selected: true },
      { title: 'Японское аниме: Сериалы (жанры)', subtitle: '5 жанров — романтика, фэнтези, повседневность (10 рядов)', mode: 'anime_tv' },
      { title: 'Японское аниме: Фильмы (жанры)', subtitle: '5 жанров — мелодрамы, сказки, драмы (10 рядов)', mode: 'anime_movies' },
      { title: 'Японское аниме: Экшен, фантастика и триллеры', subtitle: 'Сёнэн, киберпанк, детективы и фильмы (5 рядов)', mode: 'anime_action' }
    ], 'anime');
  }

  function openShowsMenuSelect() {
    openSectionMenu('ТВ-шоу (РФ) — выберите раздел', [
      { title: 'ТВ-шоу (РФ) — главная', subtitle: 'Новинки, юмор, танцы/музыка, телеигры, реалити (10 рядов)', mode: 'shows', selected: true },
      { title: 'ТВ-шоу (РФ) по направлениям', subtitle: 'Юмор, музыка, викторины, реалити, ток-шоу, док и классика (12 рядов)', mode: 'shows_genres' }
    ], 'shows');
  }

  function findMainMenuAnchor($menuList) {
    var $byAction = $menuList.children('.menu__item[data-action="main"]').first();
    if ($byAction.length) return $byAction;

    var $matched = null;
    $menuList.children('.menu__item').each(function () {
      if ($matched) return;
      var txt = ($(this).find('.menu__text').text() || '').trim().toLowerCase();
      if (txt === 'главная' || txt === 'home' || txt === 'main') {
        $matched = $(this);
      }
    });
    return $matched;
  }

  function openFavoritesMenuSelect() {
    try {
      repairStoredCardLists();
      var all = getFavoritesList();
      if (!all.length) {
        openFullScreenList('favorites', 'Избранное');
        return;
      }
      if (!window.Lampa || !Lampa.Select) {
        openFullScreenList('favorites', 'Избранное');
        return;
      }

      var moviesCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'movie'); }).length;
      var tvCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'tv'); }).length;
      var cartoonCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'cartoon'); }).length;
      var animeCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'anime'); }).length;
      var docCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'doc'); }).length;
      var curSort = getFavoritesSort();
      var sortLabel = getFavoritesSortLabel(curSort);

      var items = [
        {
          title: 'Всё избранное (' + all.length + ')',
          subtitle: 'Сортировка: ' + sortLabel,
          action: 'all',
          selected: true
        }
      ];
      if (moviesCount > 0) items.push({ title: '🎬 Фильмы (' + moviesCount + ')', subtitle: 'Без мультфильмов и аниме', action: 'movie' });
      if (tvCount > 0) items.push({ title: '📺 Сериалы (' + tvCount + ')', subtitle: 'Без мультсериалов и аниме', action: 'tv' });
      if (cartoonCount > 0) items.push({ title: '🧸 Мультфильмы (' + cartoonCount + ')', subtitle: 'Полнометражные и мультсериалы', action: 'cartoon' });
      if (animeCount > 0) items.push({ title: '🌸 Аниме (' + animeCount + ')', subtitle: 'Японская анимация', action: 'anime' });
      if (docCount > 0) items.push({ title: '📽 Документальное (' + docCount + ')', subtitle: 'Документальные фильмы и сериалы', action: 'doc' });
      items.push({
        title: 'Случайный выбор («Что посмотреть?»)',
        subtitle: 'Случайный фильм или сериал из вашего избранного',
        action: 'random'
      });
      items.push({
        title: 'Сортировка: ' + sortLabel,
        subtitle: 'Переключить: По добавлению → По рейтингу → По году',
        action: 'cycle_sort'
      });

      Lampa.Select.show({
        title: 'Избранное Торшера',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (!item) return;
          if (item.action === 'all') {
            openFullScreenList('favorites', 'Избранное');
          } else if (item.action === 'movie') {
            openFullScreenList('favorites_movie', 'Избранное: Фильмы');
          } else if (item.action === 'tv') {
            openFullScreenList('favorites_tv', 'Избранное: Сериалы');
          } else if (item.action === 'cartoon') {
            openFullScreenList('favorites_cartoon', 'Избранное: Мультфильмы');
          } else if (item.action === 'anime') {
            openFullScreenList('favorites_anime', 'Избранное: Аниме');
          } else if (item.action === 'doc') {
            openFullScreenList('favorites_doc', 'Избранное: Документальное');
          } else if (item.action === 'random') {
            var pool = getFavoritesList();
            if (pool.length) {
              var picked = compactCard(pool[Math.floor(Math.random() * pool.length)], null, false);
              if (picked) {
                picked._ru_favorite_row = true;
                openWatchingCardMenu(picked, 'favorites');
              }
            }
          } else if (item.action === 'cycle_sort') {
            var next = curSort === 'added' ? 'rating' : (curSort === 'rating' ? 'year' : 'added');
            setFavoritesSort(next);
            settingsDirty = true;
            noty('Сортировка избранного: ' + getFavoritesSortLabel(next));
            setTimeout(openFavoritesMenuSelect, 40);
          }
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      logWarn('openFavoritesMenuSelect', e);
      openFullScreenList('favorites', 'Избранное');
    }
  }

  function openWatchedMenuSelect() {
    try {
      var all = getWatchedList();
      if (!all.length) {
        openFullScreenList('watched', 'Просмотрено');
        return;
      }
      var movieCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'movie'); }).length;
      var tvCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'tv'); }).length;
      var cartoonCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'cartoon'); }).length;
      var animeCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'anime'); }).length;
      var docCount = all.filter(function (it) { return matchesPersonalListFilter(it, 'doc'); }).length;
      var curSort = getListSort('watched');
      var sortLabel = getFavoritesSortLabel(curSort);
      var items = [
        { title: 'Все просмотренные (' + all.length + ')', subtitle: 'Все категории', action: 'all', selected: true }
      ];
      if (movieCount > 0) items.push({ title: '🎬 Фильмы (' + movieCount + ')', subtitle: 'Без мультфильмов и аниме', action: 'movie' });
      if (tvCount > 0) items.push({ title: '📺 Сериалы (' + tvCount + ')', subtitle: 'Без мультсериалов и аниме', action: 'tv' });
      if (cartoonCount > 0) items.push({ title: '🧸 Мультфильмы (' + cartoonCount + ')', subtitle: 'Полнометражные и мультсериалы', action: 'cartoon' });
      if (animeCount > 0) items.push({ title: '🌸 Аниме (' + animeCount + ')', subtitle: 'Японская анимация', action: 'anime' });
      if (docCount > 0) items.push({ title: '📽 Документальное (' + docCount + ')', subtitle: 'Документальные фильмы и сериалы', action: 'doc' });
      items.push({ title: 'Сортировка: ' + sortLabel, subtitle: 'По добавлению → По рейтингу → По году', action: 'cycle_sort' });
      Lampa.Select.show({
        title: 'Просмотрено',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (!item) return;
          if (item.action === 'all') openFullScreenList('watched', 'Просмотрено');
          else if (item.action === 'movie') openFullScreenList('watched_movie', 'Просмотрено: Фильмы');
          else if (item.action === 'tv') openFullScreenList('watched_tv', 'Просмотрено: Сериалы');
          else if (item.action === 'cartoon') openFullScreenList('watched_cartoon', 'Просмотрено: Мультфильмы');
          else if (item.action === 'anime') openFullScreenList('watched_anime', 'Просмотрено: Аниме');
          else if (item.action === 'doc') openFullScreenList('watched_doc', 'Просмотрено: Документальное');
          else if (item.action === 'cycle_sort') {
            var next = curSort === 'added' ? 'rating' : (curSort === 'rating' ? 'year' : 'added');
            setListSort('watched', next);
            noty('Сортировка просмотренного: ' + getFavoritesSortLabel(next));
            setTimeout(openWatchedMenuSelect, 40);
          }
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      openFullScreenList('watched', 'Просмотрено');
    }
  }

  function openHiddenMenuSelect() {
    try {
      var all = getHiddenList();
      if (!all.length) {
        openFullScreenList('hidden', 'Скрытые');
        return;
      }
      var movieCount = all.filter(function (it) { return it && !isCardTv(it); }).length;
      var tvCount = all.filter(function (it) { return it && isCardTv(it); }).length;
      var curSort = getListSort('hidden');
      var sortLabel = getFavoritesSortLabel(curSort);
      var items = [];
      if (lastHiddenCard && isCardHidden(lastHiddenCard)) {
        items.push({
          title: '↩ Вернуть последнее скрытое: ' + getCardTitle(lastHiddenCard),
          subtitle: 'Быстрый откат последнего скрытия',
          action: 'undo_last'
        });
      }
      items.push({ title: 'Все скрытые (' + all.length + ')', subtitle: 'Фильмы и сериалы', action: 'all', selected: true });
      if (movieCount > 0) items.push({ title: 'Только фильмы (' + movieCount + ')', subtitle: 'Фильтр по фильмам', action: 'movie' });
      if (tvCount > 0) items.push({ title: 'Только сериалы (' + tvCount + ')', subtitle: 'Фильтр по сериалам', action: 'tv' });
      items.push({ title: 'Сортировка: ' + sortLabel, subtitle: 'По добавлению → По рейтингу → По году', action: 'cycle_sort' });
      Lampa.Select.show({
        title: 'Скрытые',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (!item) return;
          if (item.action === 'undo_last' && lastHiddenCard) {
            toggleHidden(lastHiddenCard);
            watchingRowDirty = true;
            setTimeout(openHiddenMenuSelect, 60);
          } else if (item.action === 'all') openFullScreenList('hidden', 'Скрытые');
          else if (item.action === 'movie') openFullScreenList('hidden_movie', 'Скрытые: Фильмы');
          else if (item.action === 'tv') openFullScreenList('hidden_tv', 'Скрытые: Сериалы');
          else if (item.action === 'cycle_sort') {
            var next = curSort === 'added' ? 'rating' : (curSort === 'rating' ? 'year' : 'added');
            setListSort('hidden', next);
            noty('Сортировка скрытых: ' + getFavoritesSortLabel(next));
            setTimeout(openHiddenMenuSelect, 40);
          }
        },
        onBack: function () { backToController('menu'); }
      });
    } catch (e) {
      openFullScreenList('hidden', 'Скрытые');
    }
  }


  function openEastAsiaMenuSelect() {
    if (!window.Lampa || !Lampa.Select) {
      reloadMain('east_asia', true);
      return;
    }
    Lampa.Select.show({
      title: 'Восток и Азия',
      _ru_custom_select: true,
      items: [
        { title: '✨ Всё вместе (Восток и Азия)', subtitle: 'Лучшее из Турции, Кореи, Индии и Японского аниме на одном экране', act: 'all' },
        { title: '🇹🇷 Турецкое', subtitle: 'Сериалы и фильмы Турции', act: 'tr' },
        { title: '🇰🇷 Корейское', subtitle: 'Дорамы и корейское кино', act: 'kr' },
        { title: '🇮🇳 Индийское', subtitle: 'Болливуд, Южная Индия, классика и сериалы', act: 'in' },
        { title: '🇯🇵 Японское аниме', subtitle: 'Аниме-сериалы, фильмы и экшен', act: 'anime' }
      ],
      onSelect: function (a) {
        if (!a) return;
        if (a.act === 'all') reloadMain('east_asia', true);
        else if (a.act === 'tr') openTrMenuSelect();
        else if (a.act === 'kr') openKrMenuSelect();
        else if (a.act === 'in') openInMenuSelect();
        else if (a.act === 'anime') openAnimeMenuSelect();
      },
      onBack: function () { backToController('menu'); }
    });
  }

  function buildTorsherMenuDefs() {
    var icons = getTorsherIconMap();
    return [
      {
        id: PLUGIN_ID + '_menu_combo',
        title: 'Моя комбинация',
        ico: icons.combo,
        onEnter: openComboMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_all_movies',
        title: 'Все фильмы',
        ico: icons.all_movies,
        onEnter: openAllMoviesMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_all_tv',
        title: 'Все сериалы',
        ico: icons.all_tv,
        onEnter: openAllTvMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_all_cartoons',
        title: 'Мультфильмы',
        ico: icons.cartoons || icons.all_movies,
        onEnter: openAllCartoonsMenuSelect
      },
      {
        id: PLUGIN_ID,
        title: 'Наше кино',
        ico: icons.ru,
        onEnter: openRuMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_world',
        title: 'Мир',
        ico: icons.world,
        onEnter: openWorldMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_shows',
        title: 'ТВ-шоу (РФ)',
        ico: icons.shows,
        onEnter: openShowsMenuSelect
      },
      // Вариант 3Г: по умолчанию единый пункт «Турция и Азия», либо 3 раздельных пункта по настройке
      ].concat(getBool('split_east_asia_menu', false) ? [
      {
        id: PLUGIN_ID + '_menu_tr',
        title: 'Турецкое',
        ico: icons.tr,
        onEnter: openTrMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_kr',
        title: 'Корейское',
        ico: icons.kr,
        onEnter: openKrMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_in',
        title: 'Индийское',
        ico: icons.in || icons.world,
        onEnter: openInMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_anime',
        title: 'Японское аниме',
        ico: icons.anime,
        onEnter: openAnimeMenuSelect
      }
      ] : [
      {
        id: PLUGIN_ID + '_menu_east_asia',
        title: 'Восток и Азия',
        ico: icons.east_asia || icons.world,
        onEnter: openEastAsiaMenuSelect
      }
      ]).concat([
      {
        id: PLUGIN_ID + '_menu_watching',
        title: 'Смотрю сейчас',
        ico: icons.watching,
        countFn: function () { return getWatchingList().length; },
        onEnter: function () { openFullScreenList('watching', 'Смотрю сейчас'); }
      },
      {
        id: PLUGIN_ID + '_menu_friends_recs',
        title: 'Друзья рекомендуют',
        ico: icons.friends,
        countFn: function () { return typeof getFriendsRecsShelfCards === 'function' ? getFriendsRecsShelfCards().length : 0; },
        onEnter: function () {
          if (typeof friendsActiveFilter !== 'undefined') friendsActiveFilter = null;
          openFullScreenList('friends_recs', 'Друзья рекомендуют');
        }
      },
      {
        id: PLUGIN_ID + '_menu_favorites',
        title: 'Избранное',
        ico: icons.favorites,
        countFn: function () { return getFavoritesList().length; },
        onEnter: openFavoritesMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_watched',
        title: 'Просмотрено',
        ico: icons.watched,
        countFn: function () { return getWatchedList().length; },
        onEnter: openWatchedMenuSelect
      },
      {
        id: PLUGIN_ID + '_menu_hidden',
        title: 'Скрытые',
        ico: icons.hidden,
        countFn: function () { return getHiddenList().length; },
        onEnter: openHiddenMenuSelect
      }
    ]);
  }

  function updateMenuBadges() {
    try {
      if (typeof window.$ !== 'function') return;
      var $menuList = $('.menu .menu__list').eq(0);
      if (!$menuList.length) return;
      var counts = {};
      counts[PLUGIN_ID + '_menu_watching'] = getWatchingList().length;
      counts[PLUGIN_ID + '_menu_friends_recs'] = typeof getFriendsRecsShelfCards === 'function' ? getFriendsRecsShelfCards().length : 0;
      counts[PLUGIN_ID + '_menu_favorites'] = getFavoritesList().length;
      counts[PLUGIN_ID + '_menu_watched'] = getWatchedList().length;
      counts[PLUGIN_ID + '_menu_hidden'] = getHiddenList().length;

      Object.keys(counts).forEach(function (id) {
        var $it = $menuList.children('.menu__item[data-action="' + id + '"]').first();
        if (!$it.length) return;
        var n = counts[id];
        var $b = $it.children('.ru-menu-badge');
        if (n > 0) {
          if (!$b.length) {
            $it.append('<span class="ru-menu-badge">' + n + '</span>');
          } else if ($b.text() !== String(n)) {
            $b.text(String(n));
          }
        } else if ($b.length) {
          $b.remove();
        }
      });
    } catch (e) {}
  }

  var menuBadgeTimer = null;
  function scheduleMenuBadgeUpdate() {
    if (menuBadgeTimer) clearTimeout(menuBadgeTimer);
    menuBadgeTimer = setTimeout(function () {
      menuBadgeTimer = null;
      updateMenuBadges();
      scheduleCardBadges();
    }, 100);
  }

  function scheduleMenuCheck() {
    if (menuLoopStopped) return;
    if (menuDebounceTimer) clearTimeout(menuDebounceTimer);
    menuDebounceTimer = setTimeout(function () {
      menuDebounceTimer = null;
      addLeftMenuButtons();
    }, 200);
  }

  function ensureMenuObserver(menuListEl) {
    try {
      if (menuLoopStopped || isLiteMode() || !menuListEl || typeof MutationObserver !== 'function') return;
      if (!menuObserver) {
        menuObserver = new MutationObserver(function () {
          if (isReorderingMenu || menuLoopStopped) return;
          scheduleMenuCheck();
        });
      }
      if (menuObserverTarget !== menuListEl) {
        menuObserver.disconnect();
        menuObserverTarget = menuListEl;
      }
      menuObserver.observe(menuListEl, { childList: true });
    } catch (e) {
      logWarn('ensureMenuObserver', e);
    }
  }

  function findBuiltInMenuItem($menuList, actions, textMatches) {
    for (var a = 0; a < actions.length; a++) {
      var $byAct = $menuList.children('.menu__item[data-action="' + actions[a] + '"]').first();
      if ($byAct.length) return $byAct;
    }
    var $matched = null;
    $menuList.children('.menu__item').each(function () {
      if ($matched) return;
      var act = $(this).attr('data-action') || '';
      if (act.indexOf(PLUGIN_ID) === 0) return;
      var txt = ($(this).find('.menu__text').text() || '').trim().toLowerCase();
      if (textMatches.indexOf(txt) !== -1) {
        $matched = $(this);
      }
    });
    return $matched;
  }

  function syncMenuSortOnce(defs) {
    if (menuSortSynced) return;
    menuSortSynced = true;
    try {
      if (!window.Lampa || !Lampa.Storage || typeof Lampa.Storage.get !== 'function') return;
      var desired = ['Главная'].concat(
        defs.map(function (d) { return d.title; }),
        ['История', 'Торренты']
      );
      var saved = Lampa.Storage.get('menu_sort', null);
      if (!Array.isArray(saved) || !arraysEqual(saved, desired)) {
        Lampa.Storage.set('menu_sort', desired);
      }
      var hidden = Lampa.Storage.get('menu_hide', null);
      if (Array.isArray(hidden) && hidden.length) {
        var keepVisible = {};
        for (var i = 0; i < desired.length; i++) keepVisible[desired[i]] = true;
        var nextHidden = hidden.filter(function (name) { return !keepVisible[name]; });
        if (nextHidden.length !== hidden.length) {
          Lampa.Storage.set('menu_hide', nextHidden);
        }
      }
    } catch (e) {
      logWarn('syncMenuSortOnce', e);
    }
  }


  function openHiddenLeftMenuSectionsModal() {
    if (typeof window.$ !== 'function' || !window.Lampa || !Lampa.Select) return;
    var $upper = $('.menu .menu__list').eq(0);
    var items = [];
    $upper.children('.menu__item[data-ru-hidden-menu="1"]').each(function () {
      var $el = $(this);
      var txt = $.trim($el.find('.menu__text').text() || $el.text() || '');
      var act = $el.attr('data-action') || '';
      if (!txt) txt = act || 'Раздел';
      items.push({ title: txt, $node: $el });
    });
    if (!items.length) {
      noty('Скрытых разделов меню нет');
      return;
    }
    Lampa.Select.show({
      title: 'Скрытые разделы меню (' + items.length + ')',
      _ru_custom_select: true,
      items: items,
      onSelect: function (sel) {
        if (!sel || !sel.$node) return;
        closeSelectOnly();
        try { sel.$node.trigger('hover:enter'); } catch (e1) {
          try { sel.$node.trigger('click'); } catch (e2) {}
        }
      },
      onBack: function () { openLeftMenuOtherModal(); }
    });
  }

  function openLeftMenuOtherModal() {
    if (typeof window.$ !== 'function' || !window.Lampa || !Lampa.Select) return;
    var $upper = $('.menu .menu__list').eq(0);
    var $lower = $('.menu .menu__list').eq(1);
    var hiddenUpperCnt = $upper.children('.menu__item[data-ru-hidden-menu="1"]').length;
    var items = [];
    if (hiddenUpperCnt > 0) {
      items.push({
        title: '📦 Скрытые разделы меню (' + hiddenUpperCnt + ')',
        subtitle: 'История, Торренты, стандартные и будущие пункты Lampa',
        kind: 'hidden_upper'
      });
    }
    $lower.children('.menu__item[data-ru-hidden-lower="1"]').each(function () {
      var $el = $(this);
      var txt = $.trim($el.find('.menu__text').text() || $el.text() || '');
      var act = $el.attr('data-action') || '';
      if (!txt) txt = act || 'Пункт';
      var iconPref = act === 'about' ? 'ℹ️ ' : (act === 'console' ? '🖥 ' : (act === 'edit' ? '✏️ ' : '• '));
      items.push({ title: iconPref + txt, kind: 'lower_node', $node: $el });
    });
    Lampa.Select.show({
      title: 'Прочее',
      _ru_custom_select: true,
      items: items,
      onSelect: function (sel) {
        if (!sel) return;
        if (sel.kind === 'hidden_upper') {
          openHiddenLeftMenuSectionsModal();
        } else if (sel.kind === 'lower_node' && sel.$node) {
          closeSelectOnly();
          try { sel.$node.trigger('hover:enter'); } catch (e1) {
            try { sel.$node.trigger('click'); } catch (e2) {}
          }
        }
      },
      onBack: function () { backToController('menu'); }
    });
  }

  function simplifyLowerLeftMenu(kidsActive) {
    try {
      if (typeof window.$ !== 'function') return;
      var $lower = $('.menu .menu__list').eq(1);
      if (!$lower.length) return;
      var simplifyOn = getBool('simplify_lampa_menus', true);
      var otherId = PLUGIN_ID + '_menu_other';

      if (!simplifyOn) {
        $lower.children('.menu__item[data-action="' + otherId + '"]').remove();
        $lower.children('.menu__item[data-ru-hidden-lower="1"]').each(function () {
          $(this).removeAttr('data-ru-hidden-lower').addClass('selector').removeClass('hide').css('display', '');
        });
        return;
      }

      $lower.children('.menu__item').each(function () {
        var $el = $(this);
        var act = String($el.attr('data-action') || '');
        if (act === otherId) return;
        var txt = $.trim($el.find('.menu__text').text() || $el.text() || '').toLowerCase();
        var isSettings = act === 'settings' || txt.indexOf('настрой') !== -1 || txt.indexOf('setting') !== -1;
        if (isSettings) {
          $el.removeAttr('data-ru-hidden-lower').addClass('selector').removeClass('hide').css('display', '');
        } else {
          $el.attr('data-ru-hidden-lower', '1').removeClass('selector').addClass('hide').css('display', 'none');
        }
      });

      var $other = $lower.children('.menu__item[data-action="' + otherId + '"]');
      if (kidsActive) {
        $other.remove();
        return;
      }
      if (!$other.length) {
        var dotsSvg = svg24('<circle cx="5" cy="12" r="2" fill="currentColor"></circle><circle cx="12" cy="12" r="2" fill="currentColor"></circle><circle cx="19" cy="12" r="2" fill="currentColor"></circle>');
        $other = $(
          '<li class="menu__item selector" data-action="' + otherId + '">' +
            '<div class="menu__ico">' + dotsSvg + '</div>' +
            '<div class="menu__text">Прочее</div>' +
          '</li>'
        );
        $other.on('hover:enter click', function (ev) {
          if (ev) { ev.preventDefault(); ev.stopPropagation(); }
          openLeftMenuOtherModal();
        });
        $lower.append($other);
      }
    } catch (eLow) {}
  }

  function addLeftMenuButtons() {
    if (isReorderingMenu) return;
    isReorderingMenu = true;
    var menuListEl = null;
    try {
      if (typeof window.$ !== 'function') return;
      var $menuList = $('.menu .menu__list').eq(0);
      if (!$menuList.length) return;
      menuListEl = $menuList[0];

      if (menuObserver) menuObserver.disconnect();

      var kidsActive = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
      $('body').toggleClass('ru-kids-profile', kidsActive).toggleClass('ru-kids-allow-torrents', getBool('kids_show_quick_torrents', false));
      var defs = buildTorsherMenuDefs();
      if (kidsActive) {
        var kidsAllowed = {};
        kidsAllowed[PLUGIN_ID + '_menu_watching'] = 1;
        kidsAllowed[PLUGIN_ID + '_menu_friends_recs'] = 1;
        kidsAllowed[PLUGIN_ID + '_menu_favorites'] = 1;
        kidsAllowed[PLUGIN_ID + '_menu_all_cartoons'] = 1;
        defs = defs.filter(function (d) { return !!kidsAllowed[d.id]; });
      }
      syncMenuSortOnce(defs);

      var $anchor = findMainMenuAnchor($menuList);
      var $history = findBuiltInMenuItem($menuList, ['history'], ['история', 'history']);
      var $torrents = findBuiltInMenuItem($menuList, ['mytorrents', 'torrents'], ['торренты', 'torrents']);

      var simplifyOn = getBool('simplify_lampa_menus', true);
      var allowedNodes = [];
      if ($anchor && $anchor.length) allowedNodes.push($anchor[0]);
      if (!simplifyOn) {
        if ($history && $history.length) allowedNodes.push($history[0]);
        if ($torrents && $torrents.length) allowedNodes.push($torrents[0]);
      }

      var ourIdSet = {};
      var ourTitleSet = {};
      for (var d = 0; d < defs.length; d++) {
        ourIdSet[defs[d].id] = true;
        if (defs[d].title) ourTitleSet[String(defs[d].title).trim().toLowerCase()] = true;
      }

      // Скрываем все лишние пункты Lampa в верхнем списке и помечаем их для «Прочее → Скрытые разделы»
      var ruHiddenNativeTitles = [];
      $menuList.children('.menu__item').each(function () {
        var el = this;
        var act = $(el).attr('data-action') || '';
        if (ourIdSet[act]) {
          $(el).removeAttr('data-ru-hidden-menu').removeClass('hide hidden').css('display', '');
          return;
        }
        if (allowedNodes.indexOf(el) !== -1) {
          $(el).removeAttr('data-ru-hidden-menu').addClass('selector').removeClass('hide hidden').css('display', '');
          return;
        }
        $(el).attr('data-ru-hidden-menu', '1').removeClass('selector').addClass('hide').css('display', 'none');
        var hTxt = $.trim($(el).find('.menu__text').text() || '');
        // Никогда не заносим в menu_hide названия, совпадающие с нашими активными пунктами, иначе Lampa скроет наш пункт!
        if (hTxt && !ourTitleSet[hTxt.toLowerCase()]) ruHiddenNativeTitles.push(hTxt);
      });
      // Синхронизируем скрытые штатные пункты Lampa в menu_hide (и всегда убираем оттуда наши активные пункты)
      if (simplifyOn) {
        try {
          var curHide = Lampa.Storage.get('menu_hide', []);
          if (!Array.isArray(curHide)) curHide = [];
          var nextHide = curHide.filter(function (nm) {
            return !ourTitleSet[String(nm || '').trim().toLowerCase()];
          });
          var changedHide = nextHide.length !== curHide.length;
          for (var hi = 0; hi < ruHiddenNativeTitles.length; hi++) {
            if (nextHide.indexOf(ruHiddenNativeTitles[hi]) === -1) {
              nextHide.push(ruHiddenNativeTitles[hi]);
              changedHide = true;
            }
          }
          if (changedHide) Lampa.Storage.set('menu_hide', nextHide);
        } catch (eMh) {}
      }

      // Формируем целевой список: Главная -> все пункты Торшера -> История -> Торренты
      var desiredEls = [];
      if ($anchor && $anchor.length) {
        if (!$anchor.attr('data-ru-sync-bound')) {
          $anchor.attr('data-ru-sync-bound', '1');
          $anchor.on('hover:enter click', function () {
            if (typeof requestBackgroundPull === 'function') {
              setTimeout(function () { requestBackgroundPull('home_btn', 5000); }, 120);
            }
          });
        }
        desiredEls.push($anchor);
      }

      var missingAny = false;
      for (var i = 0; i < defs.length; i++) {
        var def = defs[i];
        var $existing = $menuList.children('.menu__item[data-action="' + def.id + '"]');
        if ($existing.length === 1 && $existing.attr('data-ru-ver') === PLUGIN_VER) {
          $existing.addClass('selector').removeClass('hide hidden').css('display', '');
          var $txt = $existing.find('.menu__text');
          if ($txt.length && $txt.text().trim() !== def.title) {
            $txt.text(def.title);
          }
          desiredEls.push($existing);
        } else {
          missingAny = true;
          if ($existing.length) $existing.remove();
          var $item = $(
            '<li class="menu__item selector" data-action="' + def.id + '" data-ru-ver="' + PLUGIN_VER + '">' +
              '<div class="menu__ico">' + def.ico + '</div>' +
              '<div class="menu__text">' + def.title + '</div>' +
            '</li>'
          );
          $item.on('hover:enter', def.onEnter);
          desiredEls.push($item);
        }
      }

      if (!simplifyOn) {
        if ($history && $history.length) desiredEls.push($history);
        if ($torrents && $torrents.length) desiredEls.push($torrents);
      }
      simplifyLowerLeftMenu(kidsActive);

      // Проверяем, стоят ли элементы уже в точном порядке от начала списка
      var inOrder = !missingAny;
      if (inOrder) {
        var $children = $menuList.children('.menu__item');
        for (var c = 0; c < desiredEls.length; c++) {
          if ($children[c] !== desiredEls[c][0]) {
            inOrder = false;
            break;
          }
        }
      }

      if (!inOrder && desiredEls.length) {
        var now = Date.now();
        if (now - menuReorderWindowStart > 5000) {
          menuReorderWindowStart = now;
          menuReorderCount = 0;
        }
        menuReorderCount += 1;
        if (!missingAny && menuReorderCount > 6) {
          menuLoopStopped = true;
          return;
        }

        if ($menuList.children('.menu__item')[0] !== desiredEls[0][0]) {
          $menuList.prepend(desiredEls[0]);
        }
        var $cur = desiredEls[0];
        for (var k = 1; k < desiredEls.length; k++) {
          if ($cur.next()[0] !== desiredEls[k][0]) {
            $cur.after(desiredEls[k]);
          }
          $cur = desiredEls[k];
        }
      }
      updateMenuBadges();
    } catch (e) {
      logWarn('addLeftMenuButtons', e);
    } finally {
      if (menuListEl && !menuLoopStopped) ensureMenuObserver(menuListEl);
      isReorderingMenu = false;
    }
  }

  // --- Резервная копия (Экспорт / Импорт JSON) ---

  function buildBackupObject() {
    var disabledBlocks = [];
    var disabledRows = [];
    var seenRows = {};
    var allBlocks = getAllBlocksFlat();

    for (var i = 0; i < allBlocks.length; i++) {
      var b = allBlocks[i];
      if (!getBool('block_' + b.id, true)) disabledBlocks.push(b.id);
      for (var j = 0; j < b.rows.length; j++) {
        var rId = b.rows[j].id;
        if (!seenRows[rId]) {
          seenRows[rId] = true;
          if (!getBool('row_' + rId, true)) disabledRows.push(rId);
        }
      }
    }

    return {
      plugin: 'torsher',
      ver: PLUGIN_VER,
      ts: Date.now(),
      settings: {
        start_mode: getStartMode(),
        start_timer_sec: String(Lampa.Storage.get(PLUGIN_ID + '_start_timer_sec', '8')),
        best_position: getBestPosition(),
        introdb_skip_mode: String(getStr('introdb_skip_mode', 'button') || 'button'),
        best_12m_mode: isBest12mEnabled(),
        world_first: getBool('world_first', false),
        series_first: getBool('series_first', false),
        hide_duplicates: getBool('hide_duplicates', false),
        exclude_anime: getBool('exclude_anime', true),
        show_watching_now: getBool('show_watching_now', true),
        show_friends_recs: getBool('show_friends_recs', true),
        friends_startup_notify: String(Lampa.Storage.get(PLUGIN_ID + '_friends_startup_notify', 'popup_badge')),
        show_favorites_now: getBool('show_favorites_now', true),
        favorites_sort: getFavoritesSort(),
        track_ongoing_episodes: getBool('track_ongoing_episodes', true),
        account_color: (typeof getActiveAccount === 'function' && getActiveAccount() && getActiveAccount().color) ? String(getActiveAccount().color) : '',
        account_avatar: (typeof getActiveAccount === 'function' && getActiveAccount() && getActiveAccount().avatar) ? String(getActiveAccount().avatar) : '',
        kids_show_quick_torrents: getBool('kids_show_quick_torrents', false),
        cinema_movie_card: getBool('cinema_movie_card', true),
        card_buttons_scroll: getBool('card_buttons_scroll', true),
        auto_mark_watched: getBool('auto_mark_watched', true),
        auto_unfav_on_watched: getBool('auto_unfav_on_watched', false),
        auto_watch_new_seasons: getBool('auto_watch_new_seasons', true),
        auto_watch_new_sequels: getBool('auto_watch_new_sequels', true),
        hide_watched: getBool('hide_watched', true),
        hide_watching: getBool('hide_watching', true),
        hide_favorites: getBool('hide_favorites', true),
        simplify_lampa_menus: getBool('simplify_lampa_menus', true),
        split_east_asia_menu: getBool('split_east_asia_menu', false),
        gold_accent: getBool('gold_accent', true),
        hide_head_dots: getBool('hide_head_dots', true),
        strict_clean_header: getBool('strict_clean_header', true),
        torrents_quick_picks: getBool('torrents_quick_picks', true),
        auto_play_single_file: getBool('auto_play_single_file', true),
        auto_play_watching_episode: getBool('auto_play_watching_episode', true),
        watching_click_mode: String(Lampa.Storage.get(PLUGIN_ID + '_watching_click_mode', 'instant')),
        disable_all_timers: getBool('disable_all_timers', true),
        auto_torrent_timer: getBool('auto_torrent_timer', true),
        watching_prefetch_quality: getBool('watching_prefetch_quality', true),
        combo_rows: getCustomComboRowIds(),
        order_ru: hasCustomMainOrder('ru') ? getSavedMainOrder('ru') : null,
        order_world: hasCustomMainOrder('world') ? getSavedMainOrder('world') : null,
        order_tr: hasCustomMainOrder('tr') ? getSavedMainOrder('tr') : null,
        order_kr: hasCustomMainOrder('kr') ? getSavedMainOrder('kr') : null,
        order_anime: hasCustomMainOrder('anime') ? getSavedMainOrder('anime') : null,
        order_shows: hasCustomMainOrder('shows') ? getSavedMainOrder('shows') : null,
        disabled_blocks: disabledBlocks,
        disabled_rows: disabledRows
      },
      watching_list: getWatchingList(),
      favorites_list: getFavoritesList(),
      watched_list: getWatchedList(),
      hidden_list: getHiddenList()
    };
  }

  function applyBackupObject(data, opts) {
    if (!data || typeof data !== 'object') {
      throw new Error('Неверный формат JSON');
    }
    var isSilentSync = !!(opts && opts.silentSync);

    clearBoolCache();
    var s = data.settings || {};
    // По умолчанию главная страница профиля (start_mode) синхронизируется между устройствами.
    // Если пользователь явно включил «Своя главная страница для этого устройства», start_mode остаётся локальным.
    var keepHomeLocal = (typeof isLocalHomePerDevice === 'function') ? isLocalHomePerDevice() : false;
    if ((!isSilentSync || !keepHomeLocal) && s.start_mode && (s.start_mode === 'ask' || isValidConcreteMode(s.start_mode))) {
      var prevSm = getStartMode();
      Lampa.Storage.set(PLUGIN_ID + '_start_mode', s.start_mode);
      if (s.start_mode !== 'ask') {
        try { Lampa.Storage.set(PLUGIN_ID + '_last_mode', s.start_mode); } catch (eLm) {}
      }
      var isKidsNow = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
      if (!isKidsNow && s.start_mode !== 'ask') {
        currentMode = s.start_mode;
        if (isSilentSync && prevSm !== s.start_mode) {
          startModeDirty = true;
          try {
            var activeAct = window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function' ? Lampa.Activity.active() : null;
            var onMainNow = !!(activeAct && activeAct.component === 'main');
            var blockedNow = (typeof isBlockingOverlayActive === 'function' && isBlockingOverlayActive()) || (typeof isPlayerCurrentlyActive === 'function' && isPlayerCurrentlyActive());
            if (onMainNow && !blockedNow && typeof reloadMain === 'function') {
              setTimeout(function () { reloadMain(s.start_mode, false); }, 250);
            }
          } catch (eRm) {}
        } else if (!isSilentSync) {
          startModeDirty = true;
        }
      } else if (!isSilentSync) {
        startModeDirty = s.start_mode !== 'ask';
      }
    }
    if (s.start_timer_sec !== undefined && /^(0|5|8|10|12)$/.test(String(s.start_timer_sec))) {
      Lampa.Storage.set(PLUGIN_ID + '_start_timer_sec', String(s.start_timer_sec));
    }
    if (typeof s.best_position === 'string') {
      var bp = s.best_position;
      if (bp === 'section_end' || bp === 'global_end' || bp === 'best_end') bp = 'bottom';
      if (bp === 'section_start' || bp === 'global_start' || bp === 'best_start') bp = 'top';
      if (bp === 'default') bp = 'after_new';
      if (bp === 'after_new' || bp === 'top' || bp === 'bottom' || bp === 'hide') {
        Lampa.Storage.set(PLUGIN_ID + '_best_position', bp);
      }
    }
    if (typeof s.introdb_skip_mode === 'string' && /^(auto|button|off)$/.test(s.introdb_skip_mode)) {
      Lampa.Storage.set(PLUGIN_ID + '_introdb_skip_mode', s.introdb_skip_mode);
    }
    if (typeof s.best_12m_mode === 'boolean') setBest12mEnabled(s.best_12m_mode);
    if (typeof s.world_first === 'boolean') setBool('world_first', s.world_first);
    if (typeof s.series_first === 'boolean') setBool('series_first', s.series_first);
    if (typeof s.hide_duplicates === 'boolean') setBool('hide_duplicates', s.hide_duplicates);
    if (typeof s.exclude_anime === 'boolean') setBool('exclude_anime', s.exclude_anime);
    if (typeof s.show_watching_now === 'boolean') setBool('show_watching_now', s.show_watching_now);
    if (typeof s.show_friends_recs === 'boolean') setBool('show_friends_recs', s.show_friends_recs);
    if (typeof s.friends_startup_notify === 'string' && /^(popup_badge|badge_only|off)$/.test(s.friends_startup_notify)) {
      Lampa.Storage.set(PLUGIN_ID + '_friends_startup_notify', s.friends_startup_notify);
    }
    if (typeof s.show_favorites_now === 'boolean') setBool('show_favorites_now', s.show_favorites_now);
    if (typeof s.favorites_sort === 'string') setFavoritesSort(s.favorites_sort);
    if (typeof s.track_ongoing_episodes === 'boolean') setBool('track_ongoing_episodes', s.track_ongoing_episodes);
    if (typeof s.account_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.account_color) && typeof getActiveAccount === 'function' && typeof updateAccountRecord === 'function') {
      var actForCol = getActiveAccount();
      if (actForCol && !actForCol.isKids && String(actForCol.color || '').toLowerCase() !== s.account_color.toLowerCase()) {
        updateAccountRecord(actForCol.id, { color: s.account_color });
        if (typeof updateHeaderAccountIcon === 'function') updateHeaderAccountIcon();
      }
    }
    if (typeof s.account_avatar === 'string' && /^[a-z0-9_]{2,32}(:glasses)?$/.test(s.account_avatar) && typeof getActiveAccount === 'function' && typeof updateAccountRecord === 'function') {
      var actForAv = getActiveAccount();
      if (actForAv && !actForAv.isKids && String(actForAv.avatar || 'torsher') !== s.account_avatar) {
        updateAccountRecord(actForAv.id, { avatar: s.account_avatar });
        if (typeof updateHeaderAccountIcon === 'function') updateHeaderAccountIcon();
      }
    }
    if (typeof s.kids_show_quick_torrents === 'boolean') { setBool('kids_show_quick_torrents', s.kids_show_quick_torrents); try { $('body').toggleClass('ru-kids-allow-torrents', !!s.kids_show_quick_torrents); } catch (eKt) {} }
    if (typeof s.cinema_movie_card === 'boolean') {
      setBool('cinema_movie_card', s.cinema_movie_card);
      if (typeof applyCinemaCardClass === 'function') applyCinemaCardClass();
    }
    if (typeof s.card_buttons_scroll === 'boolean') setBool('card_buttons_scroll', s.card_buttons_scroll);
    if (typeof s.auto_mark_watched === 'boolean') setBool('auto_mark_watched', s.auto_mark_watched);
    if (typeof s.auto_unfav_on_watched === 'boolean') setBool('auto_unfav_on_watched', s.auto_unfav_on_watched);
    if (typeof s.auto_watch_new_seasons === 'boolean') setBool('auto_watch_new_seasons', s.auto_watch_new_seasons);
    if (typeof s.auto_watch_new_sequels === 'boolean') setBool('auto_watch_new_sequels', s.auto_watch_new_sequels);
    if (typeof s.hide_watched === 'boolean') setBool('hide_watched', s.hide_watched);
    if (typeof s.hide_watching === 'boolean') setBool('hide_watching', s.hide_watching);
    if (typeof s.hide_favorites === 'boolean') setBool('hide_favorites', s.hide_favorites);
    if (typeof s.simplify_lampa_menus === 'boolean') setBool('simplify_lampa_menus', s.simplify_lampa_menus);
    if (typeof s.split_east_asia_menu === 'boolean') setBool('split_east_asia_menu', s.split_east_asia_menu);
    if (typeof s.gold_accent === 'boolean') {
      setBool('gold_accent', s.gold_accent);
      if (typeof applyTorsherVisualPrefs === 'function') applyTorsherVisualPrefs();
    }
    if (typeof s.hide_head_dots === 'boolean') {
      setBool('hide_head_dots', s.hide_head_dots);
      if (typeof applyTorsherVisualPrefs === 'function') applyTorsherVisualPrefs();
    }
    if (typeof s.strict_clean_header === 'boolean') {
      setBool('strict_clean_header', s.strict_clean_header);
      if (typeof applyTorsherVisualPrefs === 'function') applyTorsherVisualPrefs();
    }
    if (typeof s.torrents_quick_picks === 'boolean') setBool('torrents_quick_picks', s.torrents_quick_picks);
    if (typeof s.auto_play_single_file === 'boolean') setBool('auto_play_single_file', s.auto_play_single_file);
    if (typeof s.auto_play_watching_episode === 'boolean') setBool('auto_play_watching_episode', s.auto_play_watching_episode);
    if (typeof s.watching_click_mode === 'string' && /^(instant|menu)$/.test(s.watching_click_mode)) {
      Lampa.Storage.set(PLUGIN_ID + '_watching_click_mode', s.watching_click_mode);
    }
    if (typeof s.disable_all_timers === 'boolean') setBool('disable_all_timers', s.disable_all_timers);
    if (typeof s.auto_torrent_timer === 'boolean') setBool('auto_torrent_timer', s.auto_torrent_timer);
    if (typeof s.watching_prefetch_quality === 'boolean') setBool('watching_prefetch_quality', s.watching_prefetch_quality);

    if (Array.isArray(s.combo_rows) && s.combo_rows.length) {
      saveCustomComboRowIds(s.combo_rows.map(mapLegacyRowId));
    }

    ['ru', 'world', 'tr', 'kr', 'anime', 'shows'].forEach(function (sc) {
      var key = 'order_' + sc;
      if (Array.isArray(s[key]) && s[key].length) {
        saveMainOrder(sc, s[key].map(mapLegacyRowId));
      } else if (s[key] === null) {
        saveMainOrder(sc, null);
      }
    });

    var allBlocks = getAllBlocksFlat();
    var disBlocks = Array.isArray(s.disabled_blocks) ? s.disabled_blocks : [];
    var disRows = Array.isArray(s.disabled_rows) ? s.disabled_rows.map(mapLegacyRowId) : [];

    for (var i = 0; i < allBlocks.length; i++) {
      var b = allBlocks[i];
      setBool('block_' + b.id, disBlocks.indexOf(b.id) === -1);
      for (var j = 0; j < b.rows.length; j++) {
        var rId = b.rows[j].id;
        setBool('row_' + rId, disRows.indexOf(rId) === -1);
      }
    }

    var watchingCount = 0;
    var watchedCount = 0;

    if (Array.isArray(data.watching_list)) {
      var wRep = repairCardList(data.watching_list, false).list.slice(0, 30);
      setWatchingList(wRep);
      watchingCount = wRep.length;
    }

    if (Array.isArray(data.favorites_list)) {
      var fRep = repairCardList(data.favorites_list, false).list;
      setFavoritesList(fRep);
    }

    if (Array.isArray(data.watched_list)) {
      var dRep = repairCardList(data.watched_list, true).list;
      setWatchedList(dRep);
      watchedCount = dRep.length;
    }

    if (Array.isArray(data.hidden_list)) {
      var hRep = repairCardList(data.hidden_list, true).list;
      setHiddenList(hRep);
    }

    responseCache = {};
    gridPageCursor = {};
    if (!isSilentSync) settingsDirty = true;

    return { watching: watchingCount, watched: watchedCount };
  }

  function copyTextToClipboard(text, $textarea) {
    try {
      if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(function () {
          noty('Резервная копия скопирована в буфер');
        }, function () {
          fallbackCopy($textarea);
        });
        return;
      }
    } catch (e) {}
    fallbackCopy($textarea);
  }

  function fallbackCopy($textarea) {
    try {
      if ($textarea && $textarea.length) {
        $textarea[0].focus();
        $textarea[0].select();
        document.execCommand('copy');
        noty('Резервная копия скопирована');
      }
    } catch (e) {
      noty('Скопируйте текст вручную из поля');
    }
  }

  function openBackupExportModal() {
    try {
      if (!window.Lampa || !Lampa.Modal || typeof window.$ !== 'function') return;
      var jsonStr = JSON.stringify(buildBackupObject());
      var $html = $(
        '<div class="about">' +
          'Скопируйте этот JSON для переноса настроек и списков на другое устройство:' +
          '<textarea class="ru-backup-textarea" readonly></textarea>' +
        '</div>'
      );
      var $ta = $html.find('textarea').val(jsonStr);

      Lampa.Modal.open({
        title: 'Экспорт резервной копии',
        html: $html,
        size: 'medium',
        buttons_position: 'outside',
        buttons: [
          {
            name: 'Скопировать',
            onSelect: function () { copyTextToClipboard(jsonStr, $ta); }
          },
          {
            name: 'Закрыть',
            onSelect: function () {
              try { Lampa.Modal.close(); } catch (e) {}
              backToSettings();
            }
          }
        ],
        onBack: function () {
          try { Lampa.Modal.close(); } catch (e) {}
          backToSettings();
        }
      });
    } catch (e) {
      logWarn('openBackupExportModal', e);
      backToSettings();
    }
  }

  function openBackupImportModal() {
    try {
      if (!window.Lampa || !Lampa.Modal || typeof window.$ !== 'function') return;
      var $html = $(
        '<div class="about">' +
          'Вставьте JSON резервной копии «Торшер» и нажмите «Восстановить»:' +
          '<textarea class="ru-backup-textarea" placeholder="{&quot;plugin&quot;:&quot;torsher&quot;,...}"></textarea>' +
        '</div>'
      );
      var $ta = $html.find('textarea');

      Lampa.Modal.open({
        title: 'Импорт резервной копии',
        html: $html,
        size: 'medium',
        buttons_position: 'outside',
        buttons: [
          {
            name: 'Восстановить',
            onSelect: function () {
              var raw = ($ta.val() || '').trim();
              if (!raw) {
                noty('Поле пустое — вставьте JSON');
                return;
              }
              try {
                var parsed = JSON.parse(raw);
                var counts = applyBackupObject(parsed);
                try { Lampa.Modal.close(); } catch (e) {}
                if (Lampa.Noty) {
                  Lampa.Noty.show('Импорт выполнен: Смотрю (' + counts.watching + '), Просмотрено (' + counts.watched + ')');
                }
                if (Lampa.Settings && typeof Lampa.Settings.update === 'function') Lampa.Settings.update();
                backToSettings();
              } catch (err) {
                noty('Ошибка JSON: проверьте текст копии');
              }
            }
          },
          {
            name: 'Отмена',
            onSelect: function () {
              try { Lampa.Modal.close(); } catch (e) {}
              backToSettings();
            }
          }
        ],
        onBack: function () {
          try { Lampa.Modal.close(); } catch (e) {}
          backToSettings();
        }
      });
    } catch (e) {
      logWarn('openBackupImportModal', e);
      backToSettings();
    }
  }

  function openBackupMenu() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      Lampa.Select.show({
        title: 'Резервная копия «Торшер»',
        _ru_custom_select: true,
        items: [
          {
            title: 'Экспорт (получить JSON)',
            subtitle: 'Настройки, комбинация, «Смотрю сейчас» и «Просмотрено»',
            action: 'export'
          },
          {
            title: 'Импорт (вставить JSON)',
            subtitle: 'Восстановить настройки и списки из копии',
            action: 'import'
          }
        ],
        onSelect: function (item) {
          if (item.action === 'export') openBackupExportModal();
          else if (item.action === 'import') openBackupImportModal();
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openBackupMenu', e);
      backToSettings();
    }
  }

  // --- Настройки (раздел «Торшер» в правом меню) ---

  function isRightSettingsDomOpen() {
    try {
      if (typeof window.$ !== 'function') return false;
      var $s = $('.settings');
      return $s.length > 0 && !$s.hasClass('hide') && $s.css('display') !== 'none';
    } catch (e) {
      return false;
    }
  }

  function closeSettingsCompletely() {
    try {
      activeTorsherSettingsSub = '';
      if (typeof setKeyboardOpenBodyGuard === 'function') setKeyboardOpenBodyGuard(false);
      if (Lampa.Settings && typeof Lampa.Settings.close === 'function') {
        Lampa.Settings.close();
      }
      if (isRightSettingsDomOpen() && Lampa.Controller) {
        var en = typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
        var enName = en && en.name ? String(en.name) : '';
        if (enName !== 'settings' && enName !== 'settings_component' && typeof Lampa.Controller.toggle === 'function') {
          try { Lampa.Controller.toggle('settings'); } catch (eT) {}
        }
        if (typeof Lampa.Controller.back === 'function') {
          Lampa.Controller.back();
          setTimeout(function () {
            try {
              var enabled = typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
              if (enabled && (enabled.name === 'settings' || enabled.name === 'settings_component')) {
                Lampa.Controller.back();
              }
              if (isRightSettingsDomOpen() && typeof Lampa.Settings.close === 'function') {
                Lampa.Settings.close();
              }
            } catch (e) {}
          }, 60);
        }
      }
    } catch (e) {
      logWarn('closeSettingsCompletely', e);
    }
  }

  function confirmClearList(opts) {
    try {
      var list = opts.getList();
      if (!list.length) {
        noty(opts.emptyMsg);
        return;
      }
      Lampa.Select.show({
        title: opts.title + ' (' + list.length + ')?',
        _ru_custom_select: true,
        items: [
          { title: 'Да, очистить весь список', confirm: true },
          { title: 'Отмена', confirm: false, selected: true }
        ],
        onSelect: function (item) {
          if (item && item.confirm) {
            opts.clear();
            settingsDirty = true;
            noty(opts.doneMsg);
          }
          backToSettings();
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('confirmClearList', e);
      backToSettings();
    }
  }

  function clearListWithTombstones(listKey, getter, setter) {
    var items = getter();
    if (items && items.length) {
      var ts = getTombstones();
      var now = Date.now();
      for (var i = 0; i < items.length; i++) {
        var ck = getCardKey(items[i]);
        if (ck) ts[listKey][ck] = now;
      }
      saveTombstones(ts);
    }
    setter([]);
    scheduleSyncPush('clear_' + listKey);
  }

  function confirmClearWatching() {
    confirmClearList({
      getList: getWatchingList,
      clear: function () { clearListWithTombstones('watching_list', getWatchingList, setWatchingList); },
      title: 'Очистить «Смотрю сейчас»',
      emptyMsg: 'Список «Смотрю сейчас» уже пуст',
      doneMsg: 'Список «Смотрю сейчас» очищен'
    });
  }

  function confirmClearFavorites() {
    confirmClearList({
      getList: getFavoritesList,
      clear: function () { clearListWithTombstones('favorites_list', getFavoritesList, setFavoritesList); },
      title: 'Очистить «Избранное»',
      emptyMsg: 'Список избранного уже пуст',
      doneMsg: 'Список избранного очищен'
    });
  }

  function confirmClearWatched() {
    confirmClearList({
      getList: getWatchedList,
      clear: function () { clearListWithTombstones('watched_list', getWatchedList, setWatchedList); },
      title: 'Очистить «Просмотрено»',
      emptyMsg: 'Список просмотренного уже пуст',
      doneMsg: 'Список просмотренного очищен'
    });
  }

  // --- Настройка «Моей комбинации» ---

  function openComboPresetLoader() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var baseOrderLabel = getBool('world_first', false) ? 'Мир → Наше' : 'Наше → Мир';
      var items = [
        {
          title: 'Базовая: ' + baseOrderLabel + ' (' + formatRowsCount(DEFAULT_COMBO_ROWS.length) + ')',
          subtitle: 'Новинки: кино, сериалы и мультфильмы',
          rows: DEFAULT_COMBO_ROWS.slice(),
          label: baseOrderLabel + ' (новинки)'
        }
      ];

      for (var i = 0; i < COMBO_PRESETS.length; i++) {
        items.push({
          title: COMBO_PRESETS[i].title,
          subtitle: getPresetSubtitle(COMBO_PRESETS[i]),
          rows: COMBO_PRESETS[i].rows.slice(),
          label: COMBO_PRESETS[i].title
        });
      }

      Lampa.Select.show({
        title: 'Загрузить пресет в «Мою комбинацию»',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          if (item && Array.isArray(item.rows)) {
            saveCustomComboRowIds(item.rows.slice());
            settingsDirty = true;
            noty('Загружено за основу: ' + item.label);
          }
          backToSettings();
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openComboPresetLoader', e);
      backToSettings();
    }
  }

  function openComboBlockRowsToggle(block, focusRowId, onBackFn) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var selectedIds = getCustomComboRowIds();
      var items = block.rows.map(function (row) {
        var inCombo = selectedIds.indexOf(row.id) !== -1;
        return {
          title: (inCombo ? '✓ ' : '✗ ') + row.title,
          subtitle: inCombo ? 'В «Моей комбинации»' : 'Не добавлен',
          rowId: row.id,
          inCombo: inCombo,
          selected: row.id === focusRowId
        };
      });

      Lampa.Select.show({
        title: 'В комбинацию: ' + block.title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          var current = getCustomComboRowIds();
          var pos = current.indexOf(item.rowId);
          if (pos !== -1) {
            if (current.length <= 1) {
              noty('В комбинации должен остаться хотя бы 1 ряд');
            } else {
              current.splice(pos, 1);
              saveCustomComboRowIds(current);
              settingsDirty = true;
            }
          } else {
            current.push(item.rowId);
            saveCustomComboRowIds(current);
            settingsDirty = true;
          }
          openComboBlockRowsToggle(block, item.rowId, onBackFn);
        },
        onBack: onBackFn || backToSettings
      });
    } catch (e) {
      logWarn('openComboBlockRowsToggle', e);
      if (typeof onBackFn === 'function') onBackFn();
      else backToSettings();
    }
  }

  function openComboScopeBlocksPicker(scope, scopeTitle) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var blocks = getBlocksForScope(scope);
      var items = blocks.map(function (b) {
        return {
          title: b.title,
          subtitle: 'Рядов: ' + b.rows.length,
          block: b
        };
      });

      Lampa.Select.show({
        title: 'Комбинация: ' + scopeTitle,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openComboBlockRowsToggle(item.block, null, function () {
            openComboScopeBlocksPicker(scope, scopeTitle);
          });
        },
        onBack: openComboSourcePicker
      });
    } catch (e) {
      logWarn('openComboScopeBlocksPicker', e);
      openComboSourcePicker();
    }
  }

  function openComboSourcePicker() {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      Lampa.Select.show({
        title: 'Выбрать ряды — источник',
        _ru_custom_select: true,
        items: [
          { title: 'Наше кино', subtitle: 'Новинки, лучшее с 1992 г., СССР и жанры', scope: 'ru' },
          { title: 'Мир', subtitle: 'Новинки, лучшее с 2000 г., классика и жанры', scope: 'world' },
          { title: 'Турецкое', subtitle: 'Сериалы и фильмы с русской локализацией', scope: 'tr' },
          { title: 'Корейское', subtitle: 'Корейские фильмы и сериалы по жанрам', scope: 'kr' },
          { title: 'Индийское', subtitle: 'Болливуд, Южная Индия, классика и сериалы', scope: 'in' },
          { title: 'Аниме', subtitle: 'Аниме для девушек: романтика, сказки и повседневность', scope: 'anime' },
          { title: 'ТВ-шоу', subtitle: 'Российские ТВ- и онлайн-шоу, юмор, музыка и телеигры', scope: 'shows' }
        ],
        onSelect: function (item) {
          openComboScopeBlocksPicker(item.scope, item.title);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openComboSourcePicker', e);
      backToSettings();
    }
  }

  function moveComboRow(rowId, action) {
    var ids = getCustomComboRowIds();
    var idx = ids.indexOf(rowId);
    if (idx === -1) return { pos: 1, total: ids.length };

    var newIdx = idx;
    if (action === 'top') newIdx = 0;
    else if (action === 'up') newIdx = Math.max(0, idx - 1);
    else if (action === 'down') newIdx = Math.min(ids.length - 1, idx + 1);
    else if (action === 'bottom') newIdx = ids.length - 1;

    if (newIdx !== idx) {
      ids.splice(idx, 1);
      ids.splice(newIdx, 0, rowId);
      saveCustomComboRowIds(ids);
      settingsDirty = true;
    }
    return { pos: newIdx + 1, total: ids.length };
  }

  function openComboRowMoveActions(rowId, rowTitle, pos, total, focusAction) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      Lampa.Select.show({
        title: pos + '/' + total + ' — ' + rowTitle,
        _ru_custom_select: true,
        items: [
          { title: 'На самый верх (1-е место)', action: 'top', selected: focusAction === 'top' },
          { title: 'Поднять выше', action: 'up', selected: focusAction === 'up' },
          { title: 'Опустить ниже', action: 'down', selected: focusAction === 'down' },
          { title: 'В самый низ', action: 'bottom', selected: focusAction === 'bottom' }
        ],
        onSelect: function (item) {
          var res = moveComboRow(rowId, item.action);
          if (item.action === 'up' || item.action === 'down') {
            openComboRowMoveActions(rowId, rowTitle, res.pos, res.total, item.action);
          } else {
            openComboOrderSelect(rowId);
          }
        },
        onBack: function () { openComboOrderSelect(rowId); }
      });
    } catch (e) {
      logWarn('openComboRowMoveActions', e);
      openComboOrderSelect(rowId);
    }
  }

  function openComboOrderSelect(focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var index = getAllRowsIndex();
      var ids = getCustomComboRowIds();
      var items = [];

      for (var i = 0; i < ids.length; i++) {
        var entry = index[ids[i]];
        if (!entry) continue;
        items.push({
          title: (i + 1) + '. ' + entry.labeledTitle,
          subtitle: entry.blockTitle,
          rowId: ids[i],
          rowTitle: entry.labeledTitle,
          pos: i + 1,
          selected: ids[i] === focusRowId
        });
      }

      if (!items.length) {
        noty('Нет рядов в «Моей комбинации»');
        backToSettings();
        return;
      }

      var total = items.length;
      Lampa.Select.show({
        title: 'Порядок рядов: Моя комбинация',
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openComboRowMoveActions(item.rowId, item.rowTitle, item.pos, total, null);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openComboOrderSelect', e);
      backToSettings();
    }
  }

  // --- Настройка категорий и рядов разделов ---

  function openBlocksToggleSelect(title, blocks, focusBlockId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var items = blocks.map(function (b) {
        var enabled = getBool('block_' + b.id, true);
        return {
          title: (enabled ? '✓ ' : '✗ ') + b.title,
          subtitle: enabled ? 'Категория включена' : 'Скрыта',
          blockId: b.id,
          enabled: enabled,
          selected: b.id === focusBlockId
        };
      });

      Lampa.Select.show({
        title: title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          setBool('block_' + item.blockId, !item.enabled);
          settingsDirty = true;
          openBlocksToggleSelect(title, blocks, item.blockId);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openBlocksToggleSelect', e);
      backToSettings();
    }
  }

  function openBlockRowsSelect(block, focusRowId, onBackFn) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var items = block.rows.map(function (row) {
        var enabled = getBool('row_' + row.id, true);
        return {
          title: (enabled ? '✓ ' : '✗ ') + row.title,
          subtitle: enabled ? 'Показывается' : 'Скрыт',
          rowId: row.id,
          enabled: enabled,
          selected: row.id === focusRowId
        };
      });

      Lampa.Select.show({
        title: 'Ряды: ' + block.title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          setBool('row_' + item.rowId, !item.enabled);
          settingsDirty = true;
          openBlockRowsSelect(block, item.rowId, onBackFn);
        },
        onBack: onBackFn || backToSettings
      });
    } catch (e) {
      logWarn('openBlockRowsSelect', e);
      if (typeof onBackFn === 'function') onBackFn();
      else backToSettings();
    }
  }

  function openRowsByBlockPicker(title, blocks) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var items = blocks.map(function (b) {
        return {
          title: b.title,
          subtitle: 'Рядов: ' + b.rows.length,
          block: b
        };
      });

      Lampa.Select.show({
        title: title,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openBlockRowsSelect(item.block, null, function () {
            openRowsByBlockPicker(title, blocks);
          });
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openRowsByBlockPicker', e);
      backToSettings();
    }
  }

  function getActiveMainRowIds(scope) {
    var data = getMainRowsMap(scope);
    var map = data.map;
    var fullOrder = getSavedMainOrder(scope);
    var activeIds = [];
    for (var i = 0; i < fullOrder.length; i++) {
      var id = fullOrder[i];
      var entry = map[id];
      if (entry && getBool('block_' + entry.blockId, true) && getBool('row_' + id, true)) {
        activeIds.push(id);
      }
    }
    return activeIds;
  }

  function moveRowInOrder(scope, rowId, action) {
    var fullOrder = getSavedMainOrder(scope);
    var activeIds = getActiveMainRowIds(scope);
    var idx = activeIds.indexOf(rowId);
    if (idx === -1) return { pos: 1, total: activeIds.length };

    var newIdx = idx;
    if (action === 'top') newIdx = 0;
    else if (action === 'up') newIdx = Math.max(0, idx - 1);
    else if (action === 'down') newIdx = Math.min(activeIds.length - 1, idx + 1);
    else if (action === 'bottom') newIdx = activeIds.length - 1;

    if (newIdx !== idx) {
      activeIds.splice(idx, 1);
      activeIds.splice(newIdx, 0, rowId);
      var hiddenIds = fullOrder.filter(function (id) { return activeIds.indexOf(id) === -1; });
      saveMainOrder(scope, activeIds.concat(hiddenIds));
      settingsDirty = true;
    }
    return { pos: newIdx + 1, total: activeIds.length };
  }

  function openRowMoveActions(scope, rowId, rowTitle, pos, total, focusAction) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      Lampa.Select.show({
        title: pos + '/' + total + ' — ' + rowTitle,
        _ru_custom_select: true,
        items: [
          { title: 'На самый верх (1-е место)', action: 'top', selected: focusAction === 'top' },
          { title: 'Поднять выше', action: 'up', selected: focusAction === 'up' },
          { title: 'Опустить ниже', action: 'down', selected: focusAction === 'down' },
          { title: 'В самый низ', action: 'bottom', selected: focusAction === 'bottom' }
        ],
        onSelect: function (item) {
          var res = moveRowInOrder(scope, rowId, item.action);
          if (item.action === 'up' || item.action === 'down') {
            openRowMoveActions(scope, rowId, rowTitle, res.pos, res.total, item.action);
          } else {
            openRowOrderSelect(scope, rowId);
          }
        },
        onBack: function () { openRowOrderSelect(scope, rowId); }
      });
    } catch (e) {
      logWarn('openRowMoveActions', e);
      openRowOrderSelect(scope, rowId);
    }
  }

  function openRowOrderSelect(scope, focusRowId) {
    try {
      if (!window.Lampa || !Lampa.Select) return;
      var map = getMainRowsMap(scope).map;
      var activeIds = getActiveMainRowIds(scope);
      var items = [];

      for (var i = 0; i < activeIds.length; i++) {
        var id = activeIds[i];
        var entry = map[id];
        if (!entry) continue;
        items.push({
          title: (i + 1) + '. ' + entry.row.title,
          subtitle: entry.blockTitle,
          rowId: id,
          rowTitle: entry.row.title,
          pos: i + 1,
          selected: id === focusRowId
        });
      }

      if (!items.length) {
        noty('Нет включённых рядов для сортировки');
        backToSettings();
        return;
      }

      var scopeLabel = scope === 'world' ? 'Мир' : (scope === 'tr' ? 'Турецкое' : (scope === 'kr' ? 'Корейское' : (scope === 'in' ? 'Индийское' : (scope === 'anime' ? 'Аниме' : (scope === 'shows' ? 'ТВ-шоу' : 'Наше кино')))));
      var total = items.length;
      Lampa.Select.show({
        title: 'Порядок рядов: ' + scopeLabel,
        _ru_custom_select: true,
        items: items,
        onSelect: function (item) {
          openRowMoveActions(scope, item.rowId, item.rowTitle, item.pos, total, null);
        },
        onBack: backToSettings
      });
    } catch (e) {
      logWarn('openRowOrderSelect', e);
      backToSettings();
    }
  }

  function resetAllSettings() {
    try {
      suppressSyncHooks = true;
      try {
        clearBoolCache();
        Lampa.Storage.set(PLUGIN_ID + '_start_mode', 'ask');
        Lampa.Storage.set(PLUGIN_ID + '_start_timer_sec', '5');
        Lampa.Storage.set(PLUGIN_ID + '_best_position', 'default');
        setBest12mEnabled(false);
        setBool('world_first', false);
        setBool('series_first', false);
        setBool('kids_mode', false);
        setBool('show_watching_now', true);
        setBool('show_favorites_now', true);
        setFavoritesSort('added');
        setBool('kids_show_quick_torrents', false);
        try { $('body').removeClass('ru-kids-allow-torrents'); } catch (eKtR) {}
        setBool('card_buttons_scroll', true);
        setBool('auto_mark_watched', true);
        setBool('auto_unfav_on_watched', false);
        setBool('auto_watch_new_seasons', true);
        setBool('auto_watch_new_sequels', true);
        setBool('hide_watched', true);
        setBool('hide_duplicates', false);
        setBool('exclude_anime', true);
        setBool('disable_all_timers', true);
        setBool('auto_torrent_timer', true);
        saveCustomComboRowIds(DEFAULT_COMBO_ROWS.slice());
        setLastModalMode('ru');
        currentMode = 'ru';

        var allBlocks = getAllBlocksFlat();
        for (var i = 0; i < allBlocks.length; i++) {
          var b = allBlocks[i];
          setBool('block_' + b.id, true);
          for (var j = 0; j < b.rows.length; j++) {
            setBool('row_' + b.rows[j].id, true);
          }
        }
        saveMainOrder('ru', null);
        saveMainOrder('world', null);
        saveMainOrder('tr', null);
        saveMainOrder('kr', null);
        saveMainOrder('anime', null);
        saveMainOrder('shows', null);
      } finally {
        suppressSyncHooks = false;
      }
      responseCache = {};
      responseCacheOrder = [];
      gridPageCursor = {};
      startModeDirty = false;
      settingsDirty = true;
      notifySettingChanged('reset');

      noty('Настройки и порядок рядов сброшены');
      if (Lampa.Settings && typeof Lampa.Settings.update === 'function') Lampa.Settings.update();
    } catch (e) {
      logWarn('resetAllSettings', e);
    }
  }

