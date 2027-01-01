// === MODULE: 03_context_catalog.js — Контекстные меню Select.show, источники TMDB, конструкторы рядов ===
  function patchSelectForGridContextMenu() {
    try {
      if (!window.Lampa || !Lampa.Select || typeof Lampa.Select.show !== 'function') return;
      if (Lampa.Select.show._ruGridMenuPatchedVer && Lampa.Select.show._ruGridMenuPatchedVer >= PLUGIN_VER_NUM) return;

      var origShow = Lampa.Select.show._ruGridMenuOriginal || Lampa.Select.show;
      var LampaFavWhereSet = {
        book: true, like: true, wath: true, watch: true,
        look: true, viewed: true, scheduled: true, continued: true,
        thrown: true, favorite: true
      };
      var LampaFavTitleRe = /(закладк|избранн|нравится|посмотреть позже|брошено|запланировано|в планах|отложено|просмотрено|смотрю)/i;

      var wrappedShow = function (params) {
        var countdown = null;
        var detachCancel = function () {};
        try {
          // Блокируем старое стартовое окно выбора главной от предыдущих копий плагина
          if (
            params &&
            !params._ruOwn &&
            typeof params.title === 'string' &&
            params.title.indexOf('Торшер') !== -1 &&
            (params.title.indexOf('выбор главной') !== -1 || params.title.indexOf('главная страница') !== -1)
          ) {
            return;
          }

          var ctrl = Lampa.Controller && typeof Lampa.Controller.enabled === 'function'
            ? Lampa.Controller.enabled()
            : null;
          var ctrlName = ctrl && ctrl.name ? String(ctrl.name).toLowerCase() : '';
          var inNonCardOverlay =
            ctrlName === 'settings' ||
            ctrlName === 'settings_component' ||
            ctrlName === 'player' ||
            ctrlName.indexOf('player') === 0 ||
            ctrlName === 'torrent' ||
            ctrlName === 'torrents' ||
            ctrlName === 'files' ||
            ctrlName === 'modal';

          var active = getActiveAct();

          // Долгий тап на раздаче в списке торрентов -> добавляем «Скачать в торрент-клиент» и «Скопировать magnet» в штатное меню «Действие»
          var isTorrentActionMenu = !!(
            params &&
            Array.isArray(params.items) &&
            !params._ru_custom_select &&
            !params._ru_torrent_dl_injected &&
            (
              (active && active.component === 'torrents') ||
              params.items.some(function (it) {
                var tt = String((it && it.title) || '').toLowerCase();
                var langAdd = (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function')
                  ? String(Lampa.Lang.translate('torrent_parser_add_to_my_torrents') || '').toLowerCase()
                  : '';
                var langUnmark = (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function')
                  ? String(Lampa.Lang.translate('torrent_unmark_viewed') || '').toLowerCase()
                  : '';
                return tt.indexOf('мои торренты') !== -1 ||
                  tt.indexOf('my torrents') !== -1 ||
                  tt.indexOf('снять отметку') !== -1 ||
                  tt.indexOf('unmark') !== -1 ||
                  (langAdd && tt.indexOf(langAdd) !== -1) ||
                  (langUnmark && tt.indexOf(langUnmark) !== -1);
              })
            )
          );
          if (isTorrentActionMenu) {
            var focusedTor = findFocusedTorrentItem();
            if (focusedTor) {
              var torCard = (active && active.movie) || lastOpenedCard || null;
              var origTorOnSelect = params.onSelect;
              var dlItems = [
                {
                  title: '⬇ Скачать (выбрать приложение)',
                  subtitle: 'Открыть системный выбор торрент-клиента (magnet)',
                  _ru_tor_act: 'client'
                },
                {
                  title: '📋 Скопировать magnet',
                  subtitle: 'Скопировать magnet-ссылку в буфер обмена',
                  _ru_tor_act: 'copy'
                }
              ];
              var mergedParams = Object.assign({}, params, {
                _ru_torrent_dl_injected: true,
                items: dlItems.concat(params.items),
                onSelect: function (selItem) {
                  if (selItem && selItem._ru_tor_act === 'client') {
                    downloadTorrentItem(focusedTor, torCard, 'app');
                    return;
                  }
                  if (selItem && selItem._ru_tor_act === 'copy') {
                    downloadTorrentItem(focusedTor, torCard, 'copy');
                    return;
                  }
                  if (typeof origTorOnSelect === 'function') return origTorOnSelect.apply(this, arguments);
                }
              });
              return origShow.call(this, mergedParams);
            }
          }

          var isPersonalGrid = isPersonalListGrid(active);
          var isCardMenu = isCardContextMenu(params);

          if (
            !inNonCardOverlay &&
            params &&
            Array.isArray(params.items) &&
            !params._ru_custom_select &&
            (isCardMenu || isPersonalGrid)
          ) {
            var card = findFocusedCard(active);
            if (card && card._ru_raw_torrent && typeof openDownloadChoiceMenu === 'function') {
              var fallbackSearchCard = card._ru_tmdb_card || (card._ru_search_query ? { id: 0, title: card._ru_search_query, _ru_search_query: card._ru_search_query } : null);
              openDownloadChoiceMenu(card._ru_raw_torrent, fallbackSearchCard, false);
              return;
            }
            if (card) {
              var extraItems = [];
              if (card._ru_watching_row || card._ru_favorite_row || isCardWatching(card)) {
                extraItems.push({
                  title: '🎬 Открыть карточку фильма',
                  _ru_grid_action: 'open_card',
                  _ru_card: card
                });
              }
              extraItems.push({
                title: 'Искать торренты',
                _ru_grid_action: 'search_torrents',
                _ru_card: card
              });
              extraItems.push({
                title: '⬇ Скачать торрент',
                _ru_grid_action: 'download_torrent',
                _ru_card: card
              });

              if (card.id) {
                var favorite = isCardFavorite(card);
                var watched = isCardWatched(card);
                var watching = isCardWatching(card);
                var hidden = isCardHidden(card);
                extraItems.push({
                  title: favorite ? 'Убрать из «Избранного»' : 'Добавить в «Избранное»',
                  _ru_grid_action: 'toggle_favorite',
                  _ru_card: card
                });
                extraItems.push({
                  title: watched ? 'Убрать из «Просмотрено»' : 'Отметить «Просмотрено»',
                  _ru_grid_action: 'toggle_watched',
                  _ru_card: card
                });
                extraItems.push({
                  title: watching ? 'Убрать из «Смотрю сейчас»' : 'Добавить в «Смотрю сейчас»',
                  _ru_grid_action: 'toggle_watching',
                  _ru_card: card
                });
                extraItems.push({
                  title: hidden ? 'Убрать из «Скрытых»' : '✕ Скрыть (неинтересно)',
                  _ru_grid_action: 'toggle_hidden',
                  _ru_card: card
                });
              }

              if (isPersonalGrid && (active.url === 'watching' || active.url === 'favorites' || active.url === 'favorites_movie' || active.url === 'favorites_tv')) {
                extraItems.push({
                  title: 'Открыть карточку фильма',
                  _ru_grid_action: 'open_card',
                  _ru_card: card
                });
              }

              var filteredOrigItems = params.items.filter(function (it) {
                if (!it) return false;
                if (it.where && LampaFavWhereSet[it.where]) return false;
                var t = typeof it.title === 'string' ? it.title : '';
                if (t && LampaFavTitleRe.test(t)) return false;
                return true;
              });

              var baseTitle = params.title || getCardTitle(card);
              var useTimer = !(typeof areAllTimersDisabled === 'function' && areAllTimersDisabled()) && getBool('auto_torrent_timer', true);
              var origOnSelect = params.onSelect;
              var origOnBack = params.onBack;
              var origOnCheck = params.onCheck;

              params = Object.assign({}, params, {
                _ru_custom_select: true,
                title: useTimer ? (baseTitle + ' (торренты через 5с)') : baseTitle,
                items: extraItems.concat(filteredOrigItems),
                onSelect: function (item) {
                  if (countdown) countdown.stop();
                  detachCancel();

                  if (item && item._ru_grid_action) {
                    if (item._ru_grid_action === 'open_card') {
                      openCardFullForced(item._ru_card);
                    } else if (item._ru_grid_action === 'download_torrent') {
                      closeSelectOnly();
                      if (typeof launchBestTorrentFlow === 'function') launchBestTorrentFlow(item._ru_card, 'download');
                    } else if (item._ru_grid_action === 'search_torrents') {
                      openTorrentSearchForCard(item._ru_card);
                    } else if (item._ru_grid_action === 'toggle_watched') {
                      var lpCardW = item._ru_card;
                      toggleWatched(lpCardW);
                      markInPlaceListEditComplete();
                      closeSelectOnly();
                      setTimeout(function () { updateCardInPlaceOnPage(lpCardW, 'toggle_watched'); }, 40);
                    } else if (item._ru_grid_action === 'toggle_favorite') {
                      var lpCardF = item._ru_card;
                      toggleFavorite(lpCardF);
                      markInPlaceListEditComplete();
                      closeSelectOnly();
                      setTimeout(function () { updateCardInPlaceOnPage(lpCardF, 'toggle_favorite'); }, 40);
                    } else if (item._ru_grid_action === 'toggle_watching') {
                      var lpCardWt = item._ru_card;
                      toggleWatching(lpCardWt);
                      markInPlaceListEditComplete();
                      closeSelectOnly();
                      setTimeout(function () { updateCardInPlaceOnPage(lpCardWt, 'toggle_watching'); }, 40);
                    } else if (item._ru_grid_action === 'toggle_hidden') {
                      var lpCardH = item._ru_card;
                      closeSelectOnly();
                      toggleHidden(lpCardH);
                      markInPlaceListEditComplete();
                      setTimeout(function () { updateCardInPlaceOnPage(lpCardH, 'toggle_hidden'); }, 40);
                    } else if (item._ru_grid_action === 'open_card') {
                      openCardFullForced(item._ru_card);
                    }
                    return;
                  }
                  if (typeof origOnSelect === 'function') {
                    return origOnSelect.apply(this, arguments);
                  }
                },
                onCheck: function () {
                  if (countdown) countdown.stop();
                  detachCancel();
                  if (typeof window.$ === 'function') {
                    $('.selectbox__title').text(baseTitle);
                  }
                  if (typeof origOnCheck === 'function') {
                    return origOnCheck.apply(this, arguments);
                  }
                },
                onBack: function () {
                  if (countdown) countdown.stop();
                  detachCancel();
                  if (typeof origOnBack === 'function') {
                    return origOnBack.apply(this, arguments);
                  }
                }
              });

              var ret = origShow.call(this, params);

              if (useTimer) {
                countdown = createCountdown(
                  5,
                  function (left) {
                    if (typeof window.$ === 'function') {
                      $('.selectbox__title').text(baseTitle + ' (торренты через ' + left + 'с)');
                    }
                  },
                  function () {
                    detachCancel();
                    closeSelectOnly();
                    openTorrentSearchForCard(card);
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

              return ret;
            }
          }
        } catch (err) {
          if (countdown) countdown.stop();
          detachCancel();
          logWarn('selectGridContextMenu', err);
        }
        if (typeof transformExitAndEditSelectOpts === 'function') {
          try { params = transformExitAndEditSelectOpts(params); } catch (eTrSel) {}
        }
        return origShow.call(this, params);
      };

      wrappedShow._ruGridMenuPatched = true;
      wrappedShow._ruExitSwitcherVer = PLUGIN_VER_NUM;
      wrappedShow._ruGridMenuPatchedVer = PLUGIN_VER_NUM;
      wrappedShow._ruGridMenuOriginal = origShow;
      Lampa.Select.show = wrappedShow;

      if (window.Lampa && Lampa.Modal && typeof Lampa.Modal.open === 'function') {
        wrapLampaApi(Lampa.Modal, 'open', 'modal_start_guard_and_exit', function (origModalOpen) {
          return function (mParams) {
            if (
              mParams &&
              typeof mParams.title === 'string' &&
              mParams.title.indexOf('Торшер') !== -1 &&
              (mParams.title.indexOf('выбор главной') !== -1 || mParams.title.indexOf('главная страница') !== -1)
            ) {
              return;
            }
            if (typeof transformExitModalOpts === 'function') {
              try { mParams = transformExitModalOpts(mParams); } catch (eTrMod) { logSilentError('modal:transformExit', eTrMod); }
            }
            return origModalOpen.call(this, mParams);
          };
        }, {
          _origProp: '_ruStartGuardOrig',
          _ruStartGuardVer: PLUGIN_VER_NUM,
          _ruExitSwitcherVer: PLUGIN_VER_NUM
        });
      }
    } catch (e) {
      logWarn('patchSelectForGridContextMenu', e);
    }
  }

  // --- Унифицированная конфигурация блоков и рядов (Наше + Мир + Турецкое + Корейское) ---

  var _catalogEngine = _TCI.createCatalogEngine({
    formatToday: function () { return formatToday(); },
    formatDateOffset: function (days) { return formatDateOffset(days); },
    endpointMetaMap: endpointMetaMap,
    onDayChanged: function (today) {
      cachedDay = today;
      responseCache = {};
      responseCacheOrder = [];
      gridPageCursor = {};
    }
  });
  var makeRow = _catalogEngine.makeRow;
  var ensureDayCache = _catalogEngine.ensureDayCache;
  var getAnimeActionRows = _catalogEngine.getAnimeActionRows;
  var ensureBlocksLoadedForMeta = _catalogEngine.ensureBlocksLoadedForMeta;
  var buildUnifiedGenreRows = _catalogEngine.buildUnifiedGenreRows;
  var getRuBlocksConfig = _catalogEngine.getRuBlocksConfig;
  var getWorldBlocksConfig = _catalogEngine.getWorldBlocksConfig;
  var getTrBlocksConfig = _catalogEngine.getTrBlocksConfig;
  var getKrBlocksConfig = _catalogEngine.getKrBlocksConfig;
  var getInBlocksConfig = _catalogEngine.getInBlocksConfig;
  var getAnimeBlocksConfig = _catalogEngine.getAnimeBlocksConfig;
  var getShowsBlocksConfig = _catalogEngine.getShowsBlocksConfig;
  var getBlocksForScope = _catalogEngine.getBlocksForScope;
  var getAllBlocksFlat = _catalogEngine.getAllBlocksFlat;
  var getTagForBlock = _catalogEngine.getTagForBlock;
  var buildLabeledTitle = _catalogEngine.buildLabeledTitle;
  var getAllRowsIndex = _catalogEngine.getAllRowsIndex;
  function getCustomComboRowIds() {
    var index = getAllRowsIndex();
    var saved = null;
    try {
      saved = Lampa.Storage.get(PLUGIN_ID + '_combo_rows', null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
    } catch (e) {
      saved = null;
    }

    if (!Array.isArray(saved) || !saved.length) {
      return DEFAULT_COMBO_ROWS.slice();
    }

    var out = [];
    var seen = {};
    for (var i = 0; i < saved.length; i++) {
      var id = mapLegacyRowId(saved[i]);
      if (index[id] && !seen[id]) {
        seen[id] = true;
        out.push(id);
      }
    }
      if (out.length === OLD_6_DEFAULT_COMBO_ROWS.length) {
        var sameAsOld6 = true;
        for (var oi = 0; oi < OLD_6_DEFAULT_COMBO_ROWS.length; oi++) {
          if (out[oi] !== OLD_6_DEFAULT_COMBO_ROWS[oi]) { sameAsOld6 = false; break; }
        }
        if (sameAsOld6) {
          saveCustomComboRowIds(DEFAULT_COMBO_ROWS.slice());
          return DEFAULT_COMBO_ROWS.slice();
        }
      }
      return out.length ? out : DEFAULT_COMBO_ROWS.slice();
  }

  function saveCustomComboRowIds(ids) {
    try {
      Lampa.Storage.set(PLUGIN_ID + '_combo_rows', ids);
    notifySettingChanged('settings');
    } catch (e) {
      logWarn('saveCustomComboRowIds', e);
    }
  }

  // Устаревшая миграция v30-v44 удалена в v56 (mapLegacyRowId сохранён для импорта старых бэкапов)

  function cloneLabeledRow(entry) {
    return {
      id: entry.row.id,
      title: entry.labeledTitle,
      endpoint: entry.row.endpoint,
      isBest: entry.row.isBest,
      excludeOwn: entry.row.excludeOwn,
      requireRuLoc: entry.row.requireRuLoc,
      isWorldAnimation: entry.row.isWorldAnimation,
      subFilter: entry.row.subFilter || ''
    };
  }

  function shouldShowWatchingRow() {
    repairStoredCardLists();
    return getBool('show_watching_now', true) && getWatchingList().length > 0;
  }

  function shouldShowFavoritesRow() {
    repairStoredCardLists();
    return getBool('show_favorites_now', true) && getFavoritesList().length > 0;
  }

  function getRowOriginBucket(rowId) {
    if (typeof rowId !== 'string') return 'other';
    if (rowId.indexOf('ru_') === 0 || rowId.indexOf('soviet_') === 0) return 'ru';
    if (rowId.indexOf('w_') === 0) return 'world';
    return 'other';
  }

  function reorderRuWorldBlocks(rowIds) {
    if (!Array.isArray(rowIds) || rowIds.length < 2) return rowIds;
    var runs = [];
    for (var i = 0; i < rowIds.length; i++) {
      var id = rowIds[i];
      var bucket = getRowOriginBucket(id);
      if (runs.length && runs[runs.length - 1].bucket === bucket) {
        runs[runs.length - 1].ids.push(id);
      } else {
        runs.push({ bucket: bucket, ids: [id] });
      }
    }

    var out = [];
    for (var r = 0; r < runs.length; r++) {
      if (r + 1 < runs.length && runs[r].bucket === 'ru' && runs[r + 1].bucket === 'world') {
        out = out.concat(runs[r + 1].ids, runs[r].ids);
        r += 1;
      } else {
        out = out.concat(runs[r].ids);
      }
    }
    return out;
  }

  function buildPartsForCombo(presetId, gen) {
    var index = getAllRowsIndex();
    var batch = createScreenBatch(gen);
    var parts = [];

    if (shouldShowWatchingRow()) {
      parts.push(makeWatchingNowPart());
    }
    if (typeof shouldShowFriendsRecsRow === 'function' && shouldShowFriendsRecsRow()) {
      parts.push(makeFriendsRecsPart());
    }
    if (shouldShowFavoritesRow()) {
      parts.push(makeFavoritesPart());
    }

    var rowIds;
    if (presetId === 'default') {
      rowIds = getCustomComboRowIds();
    } else {
      var preset = findComboPreset(presetId);
      if (preset) {
        var forceSoviet = (presetId === 'family' || presetId === 'golden');
        var enabledPresetRows = preset.rows.filter(function (id) {
          if (forceSoviet && id.indexOf('soviet_') === 0) return true;
          return getBool('row_' + id, true);
        });
        rowIds = enabledPresetRows.length ? enabledPresetRows : preset.rows.slice();
      } else {
        rowIds = getCustomComboRowIds();
      }
    }

    if (getBool('world_first', false)) {
      rowIds = reorderRuWorldBlocks(rowIds);
    }

    var comboRows = [];
    for (var i = 0; i < rowIds.length; i++) {
      var entry = index[rowIds[i]];
      if (!entry) continue;
      comboRows.push(cloneLabeledRow(entry));
    }
    comboRows = prepareRowsForScreen(comboRows);
    for (var ci = 0; ci < comboRows.length; ci++) {
      parts.push(makeTmdbPart(comboRows[ci], batch));
    }

    if (!parts.length) {
      var fallbackIds = getBool('world_first', false)
        ? reorderRuWorldBlocks(DEFAULT_COMBO_ROWS.slice())
        : DEFAULT_COMBO_ROWS.slice();
      for (var k = 0; k < fallbackIds.length; k++) {
        var defEntry = index[fallbackIds[k]];
        if (defEntry) parts.push(makeTmdbPart(cloneLabeledRow(defEntry), batch));
      }
    }
    return parts;
  }


  function buildPartsForKidsHome(age, gen) {
    var isSmall = age === '0_6';
    var index = getAllRowsIndex();
    var batch = createScreenBatch(gen);
    var parts = [];
    if (shouldShowWatchingRow()) parts.push(makeWatchingNowPart());
    if (typeof shouldShowFriendsRecsRow === 'function' && shouldShowFriendsRecsRow()) parts.push(makeFriendsRecsPart());
    if (shouldShowFavoritesRow()) parts.push(makeFavoritesPart());

    // Единое правило порядка на обоих детских экранах: всегда сначала Наши -> Советские -> Мировые.
    // 0-6: упор на добрые мультсериалы, советскую классику и полнометражные мультфильмы без экшена/фантастики.
    // 7-12: полнометражные мультфильмы, семейное/детское кино, приключения и семейное аниме.
    var ids = isSmall
      ? [
          'ru_best_cartoons_tv', 'ru_new_cartoons_tv',
          'soviet_cartoons_movie', 'soviet_cartoons_tv',
          'ru_best_cartoons_m', 'ru_new_cartoons_m',
          'w_best_cartoons_tv', 'w_new_cartoons_tv',
          'w_classic_cartoons', 'w_best_cartoons_m'
        ]
      : [
          'ru_best_cartoons_m', 'ru_new_cartoons_m',
          'ru_m_family_best', 'soviet_kids',
          'ru_best_cartoons_tv',
          'w_best_cartoons_m', 'w_new_cartoons_m',
          'w_m_family_best', 'w_best_cartoons_tv',
          'anime_best_movies', 'w_classic_cartoons'
        ];
    var rows = collectLabeledRowsByIds(ids, index, false);
    for (var i = 0; i < rows.length; i++) {
      parts.push(makeTmdbPart(rows[i], batch));
    }
    return parts;
  }

  function buildPartsForCartoons(subMode, gen) {
    var index = getAllRowsIndex();
    var batch = createScreenBatch(gen);
    var parts = [];
    if (shouldShowWatchingRow()) parts.push(makeWatchingNowPart());
    if (typeof shouldShowFriendsRecsRow === 'function' && shouldShowFriendsRecsRow()) parts.push(makeFriendsRecsPart());
    if (shouldShowFavoritesRow()) parts.push(makeFavoritesPart());

    var ids;
    if (subMode === 'movie') {
      ids = ['ru_new_cartoons_m', 'ru_best_cartoons_m', 'soviet_cartoons_movie', 'w_new_cartoons_m', 'w_best_cartoons_m', 'w_classic_cartoons'];
    } else if (subMode === 'tv') {
      ids = ['ru_new_cartoons_tv', 'ru_best_cartoons_tv', 'soviet_cartoons_tv', 'w_new_cartoons_tv', 'w_best_cartoons_tv', 'w_classic_cartoons_tv'];
    } else if (subMode === 'soviet_kids') {
      ids = ['soviet_cartoons_movie', 'soviet_cartoons_tv', 'soviet_kids'];
    } else {
      ids = [
        'ru_new_cartoons_m', 'ru_best_cartoons_m',
        'ru_new_cartoons_tv', 'ru_best_cartoons_tv',
        'soviet_cartoons_movie', 'soviet_cartoons_tv',
        'w_new_cartoons_m', 'w_best_cartoons_m',
        'w_new_cartoons_tv', 'w_best_cartoons_tv',
        'w_classic_cartoons', 'w_classic_cartoons_tv'
      ];
    }
    if (getBool('world_first', false) && subMode !== 'soviet_kids') {
      ids = reorderRuWorldBlocks(ids);
    }
    var rows = collectLabeledRowsByIds(ids, index, false);
    if (subMode !== 'soviet_kids') rows = prepareRowsForScreen(rows);
    for (var i = 0; i < rows.length; i++) {
      parts.push(makeTmdbPart(rows[i], batch));
    }
    return parts;
  }


  function buildPartsForEastAsia(gen) {
    var index = getAllRowsIndex();
    var batch = createScreenBatch(gen);
    var parts = [];
    if (shouldShowWatchingRow()) parts.push(makeWatchingNowPart());
    if (typeof shouldShowFriendsRecsRow === 'function' && shouldShowFriendsRecsRow()) parts.push(makeFriendsRecsPart());
    if (shouldShowFavoritesRow()) parts.push(makeFavoritesPart());

    var ids = [
      'tr_new_series', 'tr_best_series', 'tr_best_movies',
      'kr_new_series', 'kr_best_series', 'kr_best_movies',
      'in_new_movies', 'in_best_movies',
      'anime_new_rom_series', 'anime_best_rom_series', 'anime_best_movies'
    ];
    var rows = collectLabeledRowsByIds(ids, index, false);
    rows = prepareRowsForScreen(rows);
    for (var i = 0; i < rows.length; i++) {
      parts.push(makeTmdbPart(rows[i], batch));
    }
    return parts;
  }

  function buildPartsForAnimeAction(gen) {
    var batch = createScreenBatch(gen);
    var parts = [];
    if (shouldShowWatchingRow()) parts.push(makeWatchingNowPart());
    if (typeof shouldShowFriendsRecsRow === 'function' && shouldShowFriendsRecsRow()) parts.push(makeFriendsRecsPart());
    if (shouldShowFavoritesRow()) parts.push(makeFavoritesPart());
    var rows = getAnimeActionRows();
    rows = prepareRowsForScreen(rows);
    for (var i = 0; i < rows.length; i++) {
      parts.push(makeTmdbPart(rows[i], batch));
    }
    return parts;
  }

  function collectLabeledRowsByIds(ids, index, respectEnabled) {
    var out = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var entry = index[id];
      if (!entry) continue;
      if (respectEnabled && !getBool('row_' + id, true)) continue;
      out.push(cloneLabeledRow(entry));
    }
    return out;
  }

  function collectLabeledGenreRows(scope, groupName, index, bestPos) {
    var blocks = getBlocksForScope(scope);
    var out = [];
    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      if (block.group !== groupName) continue;
      var rows = [];
      for (var j = 0; j < block.rows.length; j++) {
        var row = block.rows[j];
        if (!getBool('row_' + row.id, true)) continue;
        var entry = index[row.id];
        if (entry) rows.push(cloneLabeledRow(entry));
      }
      if (block.isGenreBlock && bestPos !== 'default') {
        rows = applyBestPositionToRows(rows, bestPos);
      }
      out = out.concat(rows);
    }
    return out;
  }

  function buildPartsForCombinedMedia(mediaType, subview, gen) {
    var index = getAllRowsIndex();
    var bestPos = getBestPosition();
    var worldFirst = getBool('world_first', false);
    var batch = createScreenBatch(gen);
    var parts = [];

    if (shouldShowWatchingRow()) {
      parts.push(makeWatchingNowPart());
    }
    if (typeof shouldShowFriendsRecsRow === 'function' && shouldShowFriendsRecsRow()) {
      parts.push(makeFriendsRecsPart());
    }
    if (shouldShowFavoritesRow()) {
      parts.push(makeFavoritesPart());
    }

    var ruRows = [];
    var worldRows = [];

    if (subview === 'main') {
      var ruModernIds = mediaType === 'tv' ? ['ru_new_series', 'ru_best_series'] : ['ru_new_movies', 'ru_best_movies'];
      var ruExtraIds = mediaType === 'tv' ? ['soviet_series'] : ['soviet_movies', 'soviet_kids'];
      var wModernIds = mediaType === 'tv' ? ['w_new_series', 'w_best_series'] : ['w_new_movies', 'w_best_movies'];
      var wExtraIds = mediaType === 'tv' ? ['w_classic_series'] : ['w_classic_movies'];

      var ruModern = collectLabeledRowsByIds(ruModernIds, index, true);
      if (bestPos !== 'default') ruModern = applyBestPositionToRows(ruModern, bestPos);
      ruRows = ruModern.concat(collectLabeledRowsByIds(ruExtraIds, index, true));

      var wModern = collectLabeledRowsByIds(wModernIds, index, true);
      if (bestPos !== 'default') wModern = applyBestPositionToRows(wModern, bestPos);
      worldRows = wModern.concat(collectLabeledRowsByIds(wExtraIds, index, true));
    } else {
      var groupName = mediaType === 'tv' ? 'tv' : 'movies';
      ruRows = collectLabeledGenreRows('ru', groupName, index, bestPos);
      worldRows = collectLabeledGenreRows('world', groupName, index, bestPos);
    }

    var ordered = prepareRowsForScreen(worldFirst ? worldRows.concat(ruRows) : ruRows.concat(worldRows));
    for (var i = 0; i < ordered.length; i++) {
      parts.push(makeTmdbPart(ordered[i], batch));
    }

    if (!parts.length) {
      var fallbackId = mediaType === 'tv'
        ? (worldFirst ? 'w_new_series' : 'ru_new_series')
        : (worldFirst ? 'w_new_movies' : 'ru_new_movies');
      if (index[fallbackId]) parts.push(makeTmdbPart(cloneLabeledRow(index[fallbackId]), batch));
    }
    return parts;
  }

  // --- Порядок рядов для главных страниц («Наше кино», «Мир», «Турецкое», «Корейское») ---

  function getMainRowsMap(scope) {
    var blocks = getBlocksForScope(scope);
    var map = {};
    var defaultOrder = [];

    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      if (block.group !== 'main' && !block.inMain) continue;
      for (var j = 0; j < block.rows.length; j++) {
        var row = block.rows[j];
        if (!map[row.id]) {
          map[row.id] = {
            row: row,
            blockId: block.id,
            blockTitle: block.title,
            isBest: !!row.isBest
          };
          defaultOrder.push(row.id);
        }
      }
    }
    return { map: map, defaultOrder: defaultOrder };
  }

  function getOrderStorageKey(scope) {
    return PLUGIN_ID + '_order_' + scope;
  }

  function hasCustomMainOrder(scope) {
    try {
      var saved = Lampa.Storage.get(getOrderStorageKey(scope), null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
      return Array.isArray(saved) && saved.length > 0;
    } catch (e) {
      return false;
    }
  }

  function getSavedMainOrder(scope) {
    var data = getMainRowsMap(scope);
    var map = data.map;
    var defaultOrder = data.defaultOrder;
    var saved = null;

    try {
      saved = Lampa.Storage.get(getOrderStorageKey(scope), null);
      if (typeof saved === 'string') saved = JSON.parse(saved);
    } catch (e) {
      saved = null;
    }

    if (!Array.isArray(saved) || !saved.length) return defaultOrder.slice();

    var result = [];
    var seen = {};
    for (var i = 0; i < saved.length; i++) {
      var id = mapLegacyRowId(saved[i]);
      if (map[id] && !seen[id]) {
        seen[id] = true;
        result.push(id);
      }
    }
    for (var j = 0; j < defaultOrder.length; j++) {
      var defId = defaultOrder[j];
      if (!seen[defId]) {
        seen[defId] = true;
        result.push(defId);
      }
    }
    return result;
  }

  function saveMainOrder(scope, order) {
    try {
      Lampa.Storage.set(getOrderStorageKey(scope), order);
    notifySettingChanged('settings');
    } catch (e) {
      logWarn('saveMainOrder', e);
    }
  }

  var isRussianItem = _TCI.isRussianItem;
  var isTurkishItem = _TCI.isTurkishItem;
  var isKoreanItem = _TCI.isKoreanItem;
  var hasCyrillic = _TCI.hasCyrillic;
  var hasValidRuTitle = _TCI.hasValidRuTitle;
  var scoreSciFiFantasy = _TCI.scoreSciFiFantasy;
  var getItemSearchText = _TCI.getItemSearchText;
  var isSafeGirlsAnime = _TCI.isSafeGirlsAnime;
  var applySubFilter = _TCI.applySubFilter;
  // --- v0.99.38: Точная проверка возрастных рейтингов TMDB для детских профилей (0-6 <= 6+, 7-12 <= 12+) ---
  var KIDS_AGE_CERT_CACHE_KEY = PLUGIN_ID + '_kids_age_cert_cache_v1';
  var kidsAgeCertMem = null;
  var kidsAgeCertSaveTimer = null;

  function getKidsAgeCertCache() {
    if (kidsAgeCertMem) return kidsAgeCertMem;
    try {
      var raw = Lampa.Storage.get(KIDS_AGE_CERT_CACHE_KEY, {});
      kidsAgeCertMem = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    } catch (e) {
      kidsAgeCertMem = {};
    }
    return kidsAgeCertMem;
  }

  function scheduleKidsAgeCertCacheSave() {
    if (kidsAgeCertSaveTimer) return;
    kidsAgeCertSaveTimer = setTimeout(function () {
      kidsAgeCertSaveTimer = null;
      try {
        var map = getKidsAgeCertCache();
        var keys = Object.keys(map);
        if (keys.length > 820) {
          keys.sort(function (a, b) { return ((map[a] && map[a].t) || 0) - ((map[b] && map[b].t) || 0); });
          for (var i = 0; i < keys.length - 750; i++) delete map[keys[i]];
        }
        Lampa.Storage.set(KIDS_AGE_CERT_CACHE_KEY, map);
      } catch (e) {}
    }, 1200);
  }

  var parseCertificationToMinAge = _TCI.parseCertificationToMinAge;
  var extractMinAgeFromTmdbRatings = _TCI.extractMinAgeFromTmdbRatings;
  function getCachedKidsMinAge(item) {
    if (!item || !item.id) return null;
    // Сначала проверяем встроенные поля, если карточка уже их содержит
    var inlineDirect = parseCertificationToMinAge(item.age_rating || item.pg || item.certification);
    if (inlineDirect >= 0) return inlineDirect;
    if (item.release_dates && Array.isArray(item.release_dates.results)) {
      var a1 = extractMinAgeFromTmdbRatings(item.release_dates, false);
      if (a1 >= 0) return a1;
    }
    if (item.content_ratings && Array.isArray(item.content_ratings.results)) {
      var a2 = extractMinAgeFromTmdbRatings(item.content_ratings, true);
      if (a2 >= 0) return a2;
    }
    var key = getCardKey(item);
    if (!key) return null;
    var map = getKidsAgeCertCache();
    var rec = map[key];
    if (!rec || typeof rec.a !== 'number') return null;
    if ((Date.now() - (rec.t || 0)) > (14 * 24 * 3600 * 1000)) return null;
    return rec.a;
  }

  function setCachedKidsMinAge(item, minAge) {
    var key = getCardKey(item);
    if (!key) return;
    var map = getKidsAgeCertCache();
    map[key] = { a: typeof minAge === 'number' ? minAge : -1, t: Date.now() };
    scheduleKidsAgeCertCacheSave();
  }

  function getKidsMaxAllowedAge() {
    var age = (typeof getActiveKidsAge === 'function') ? getActiveKidsAge() : '7_12';
    return age === '0_6' ? 6 : 12;
  }

  function filterKidsCardsByAgeRatings(items, gen, onDone) {
    if (!Array.isArray(items) || !items.length || !(typeof isActiveProfileKids === 'function' && isActiveProfileKids())) {
      onDone(items || []);
      return;
    }
    var maxAllowed = getKidsMaxAllowedAge();
    var uncached = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.id) continue;
      if (getCachedKidsMinAge(it) === null) uncached.push(it);
    }

    function finishFilter() {
      var safe = items.filter(function (it) {
        if (!it) return false;
        var minAge = getCachedKidsMinAge(it);
        if (minAge !== null && minAge >= 0 && minAge > maxAllowed) return false;
        return true;
      });
      onDone(safe);
    }

    if (!uncached.length || !window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb || typeof Lampa.Api.sources.tmdb.get !== 'function') {
      finishFilter();
      return;
    }

    var done = false;
    var pending = uncached.length;
    var cursor = 0;
    var maxConcurrent = 6;

    var guard = setTimeout(function () {
      if (done) return;
      done = true;
      finishFilter();
    }, 2600);

    function pump() {
      if (done) return;
      if (gen !== screenGen) {
        done = true;
        clearTimeout(guard);
        finishFilter();
        return;
      }
      while (cursor < uncached.length && maxConcurrent > 0) {
        (function (card) {
          maxConcurrent--;
          var isTv = isCardTv(card);
          var ep = (isTv ? ('tv/' + card.id + '/content_ratings') : ('movie/' + card.id + '/release_dates'));
          var stepDone = false;
          var onStep = function (minAge) {
            if (stepDone) return;
            stepDone = true;
            setCachedKidsMinAge(card, minAge);
            maxConcurrent++;
            pending--;
            if (pending <= 0 && !done) {
              done = true;
              clearTimeout(guard);
              finishFilter();
            } else {
              pump();
            }
          };
          try {
            Lampa.Api.sources.tmdb.get(ep, {}, function (res) {
              onStep(extractMinAgeFromTmdbRatings(res, isTv));
            }, function () {
              onStep(-1);
            });
          } catch (eR) {
            onStep(-1);
          }
        })(uncached[cursor++]);
      }
    }
    pump();
  }

  function filterCards(results, excludeOwn, requireRuLoc, isWorldAnimation, subFilter) {
    if (!Array.isArray(results)) return [];
    var base = excludeOwn
      ? results.filter(function (item) {
          return item && !isRussianItem(item) && !isTurkishItem(item) && !isKoreanItem(item);
        })
      : results;

    if (isWorldAnimation && getBool('exclude_anime', true)) {
      base = base.filter(function (item) {
        return item && item.original_language !== 'ja';
      });
    }

    if (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) {
      var kidsAgeCur = (typeof getActiveKidsAge === 'function') ? getActiveKidsAge() : '7_12';
      var isSmallKid = (kidsAgeCur === '0_6');
      var kidsBlockedGenres = isSmallKid
        ? { 99: 1, 27: 1, 53: 1, 80: 1, 10752: 1, 10768: 1, 10763: 1, 10764: 1, 10767: 1, 28: 1, 878: 1, 10759: 1, 10765: 1 }
        : { 99: 1, 27: 1, 53: 1, 80: 1, 10752: 1, 10768: 1, 10763: 1, 10764: 1, 10767: 1 };
      var kidsSafeGenres = isSmallKid
        ? { 16: 1, 10751: 1, 10762: 1 }
        : { 16: 1, 10751: 1, 12: 1, 35: 1, 14: 1, 878: 1, 10762: 1, 10765: 1 };
      var kidsMaxAge = getKidsMaxAllowedAge();
      base = base.filter(function (item) {
        if (!item || item.adult) return false;
        var cachedAge = getCachedKidsMinAge(item);
        if (cachedAge !== null && cachedAge >= 0 && cachedAge > kidsMaxAge) return false;
        var g = Array.isArray(item.genre_ids) ? item.genre_ids : [];
        var hasSafe = false;
        for (var gi = 0; gi < g.length; gi++) {
          if (kidsBlockedGenres[g[gi]]) return false;
          if (kidsSafeGenres[g[gi]]) hasSafe = true;
        }
        return g.length === 0 || hasSafe;
      });
    }

    if (subFilter) {
      base = applySubFilter(base, subFilter);
    }

    // Строгая проверка русского названия для ВСЕХ разделов (Вариант А):
    // без кириллицы в названии карточка не допускается (кроме чисто цифровых вроде «1899» с русским описанием).
    var ruTitled = base.filter(function (item) {
      return !!(item && item.poster_path && hasValidRuTitle(item));
    });

    var withRuOverview = ruTitled.filter(function (item) {
      return hasCyrillic(item.overview || '');
    });
    if (withRuOverview.length >= (requireRuLoc ? 3 : 5)) return withRuOverview;

    var withAnyOverview = ruTitled.filter(function (item) {
      return typeof item.overview === 'string' && item.overview.trim().length > 0;
    });
    if (withAnyOverview.length >= 3) return withAnyOverview;

    return ruTitled;
  }

  function postProcessResults(results, screenSeen, isWorldAnimation) {
    if (!Array.isArray(results)) return [];
    var out = results;

    if (isWorldAnimation && getBool('exclude_anime', true)) {
      out = out.filter(function (item) {
        return item && item.original_language !== 'ja';
      });
    }

    var hiddenMap = getHiddenMap();
    if (hiddenMap) {
      out = out.filter(function (item) {
        var key = getCardKey(item);
        return !key || !hiddenMap[key];
      });
    }

    if (getBool('hide_watched', true)) {
      var watchedMap = getWatchedMap();
      out = out.filter(function (item) {
        var key = getCardKey(item);
        return !key || !watchedMap[key];
      });
    }

    if (getBool('hide_watching', true)) {
      var watchingMap = getWatchingMap();
      out = out.filter(function (item) {
        var key = getCardKey(item);
        return !key || !watchingMap[key];
      });
    }

    if (getBool('hide_favorites', true)) {
      var favoritesMap = getFavoritesMap();
      out = out.filter(function (item) {
        var key = getCardKey(item);
        return !key || !favoritesMap[key];
      });
    }

    if (screenSeen && getBool('hide_duplicates', false)) {
      var unique = [];
      var skipped = [];
      for (var i = 0; i < out.length; i++) {
        var k = getCardKey(out[i]);
        if (!k || !screenSeen[k]) {
          if (k) screenSeen[k] = true;
          unique.push(out[i]);
        } else {
          skipped.push(out[i]);
        }
      }
      if (unique.length < 10 && skipped.length > 0) {
        var need = Math.min(10 - unique.length, skipped.length);
        unique = unique.concat(skipped.slice(0, need));
      }
      out = unique;
    }

    return out;
  }

  function countVisibleAfterWatched(items) {
    if (!Array.isArray(items) || !items.length) return 0;
    var hideWatched = getBool('hide_watched', true);
    var hideWatching = getBool('hide_watching', true);
    var hideFavorites = getBool('hide_favorites', true);
    var watchedMap = hideWatched ? getWatchedMap() : null;
    var watchingMap = hideWatching ? getWatchingMap() : null;
    var favoritesMap = hideFavorites ? getFavoritesMap() : null;
    var hiddenMap = getHiddenMap();
    var count = 0;
    for (var i = 0; i < items.length; i++) {
      var k = getCardKey(items[i]);
      if (k && hiddenMap && hiddenMap[k]) continue;
      if (k && watchedMap && watchedMap[k]) continue;
      if (k && watchingMap && watchingMap[k]) continue;
      if (k && favoritesMap && favoritesMap[k]) continue;
      count += 1;
    }
    return count;
  }

  function createScreenBatch(gen) {
    return {
      gen: gen,
      total: 0,
      deliveredCount: 0,
      seen: {},
      slots: {},
      nextIdx: 0,
      ordered: getBool('hide_duplicates', false)
    };
  }

  // --- Плавная подача рядов в DOM (без микрофризов при прокрутке на планшетах) ---

  function isScrollBusy(quietMs) {
    var ms = typeof quietMs === 'number' ? quietMs : 1000;
    return !!(isUserTouching || (lastScrollAt && (Date.now() - lastScrollAt) < ms));
  }

  function scheduleRenderPump() {
    if (renderPumpScheduled || !renderQueue.length) return;
    renderPumpScheduled = true;

    function tick() {
      renderPumpScheduled = false;
      if (!renderQueue.length) return;

      // Учитываем инерцию прокрутки на планшетах (1000 мс тишины после свайпа)
      if (isScrollBusy(1000)) {
        renderPumpScheduled = true;
        setTimeout(tick, 220);
        return;
      }

      var item = renderQueue.shift();
      if (item && item.gen === screenGen) {
        var tRun0 = Date.now();
        try { item.run(); } catch (e) { logWarn('renderQueue.run', e); }
        if (typeof recordPerfTask === 'function') recordPerfTask('renderPump', Date.now() - tRun0);
      }

      if (renderQueue.length) {
        renderPumpScheduled = true;
        setTimeout(function () {
          if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(tick);
          } else {
            tick();
          }
        }, isLiteMode() ? 85 : RENDER_PACE_MS);
      }
    }

    // Защита от засыпания requestAnimationFrame на Android TV WebView при старте/выходе из сна
    var tickFired = false;
    function safeTick() {
      if (tickFired) return;
      tickFired = true;
      tick();
    }
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(safeTick);
      setTimeout(safeTick, 350);
    } else {
      setTimeout(safeTick, 16);
    }
  }

  function enqueueRowRender(batch, fn) {
    var gen = batch ? batch.gen : screenGen;
    if (gen !== screenGen) return;

    var count = batch ? batch.deliveredCount++ : 0;
    if (count < (isLiteMode() ? 2 : IMMEDIATE_ROWS)) {
      try { fn(); } catch (e) { logWarn('deliverImmediate', e); }
      return;
    }

    renderQueue.push({ gen: gen, run: fn });
    scheduleRenderPump();
  }

  function deliverRowPayload(row, rawResults, totalPages, batch, slotIndex, call) {
    if (batch && batch.gen !== screenGen) return;

    if (batch && batch.ordered) {
      batch.slots[slotIndex] = {
        row: row,
        results: rawResults,
        total_pages: totalPages,
        call: call
      };
      while (batch.slots[batch.nextIdx]) {
        var slot = batch.slots[batch.nextIdx];
        delete batch.slots[batch.nextIdx];
        batch.nextIdx += 1;
        (function (s) {
          var orderedResults = postProcessResults(
            s.results.slice(),
            batch.seen,
            !!s.row.isWorldAnimation
          );
          enqueueRowRender(batch, function () {
            s.call({
              title: s.row.title,
              url: s.row.endpoint,
              source: PLUGIN_ID,
              results: orderedResults,
              page: 1,
              total_pages: s.total_pages
            });
            scheduleCardBadges();
          });
        })(slot);
      }
    } else {
      var processed = postProcessResults(
        rawResults.slice(),
        null,
        !!row.isWorldAnimation
      );
      enqueueRowRender(batch, function () {
        call({
          title: row.title,
          url: row.endpoint,
          source: PLUGIN_ID,
          results: processed,
          page: 1,
          total_pages: totalPages
        });
        scheduleCardBadges();
        syncBest12mBanner();
      });
    }
  }

  function pumpQueue() {
    var activeForGen = activeRequestsByGen[screenGen] || 0;
    var maxConc = isLiteMode() ? 2 : MAX_CONCURRENT;
    while (activeForGen < maxConc && requestQueue.length > 0) {
      var task = requestQueue.shift();
      if (task.gen !== screenGen) continue;
      activeForGen += 1;
      activeRequestsByGen[screenGen] = activeForGen;
      executeTask(task);
    }
  }

  function fetchTmdbEndpoint(cleanEndpoint, params, onOk, onErr) {
    var ep = String(cleanEndpoint || '');
    if ((typeof isActiveProfileKids === 'function' && isActiveProfileKids()) && ep.indexOf('discover/') === 0) {
      var kidsAgeEp = (typeof getActiveKidsAge === 'function') ? getActiveKidsAge() : '7_12';
      var isSmallEp = (kidsAgeEp === '0_6');
      // Не добавляем certification_country=US и жёсткий AND with_genres=16,10762 — они вырезали 85-90% наших/советских мультфильмов в TMDB!
      var blockedStr = isSmallEp
        ? '99,27,53,80,10752,10768,10763,10764,10767,28,878,10759,10765'
        : '99,27,53,80,10752,10768,10763,10764,10767';
      var sep = ep.indexOf('?') === -1 ? '?' : '&';
      if (ep.indexOf('include_adult=') === -1) { ep += sep + 'include_adult=false'; sep = '&'; }
      if (ep.indexOf('without_genres=') === -1) {
        ep += sep + 'without_genres=' + blockedStr;
        sep = '&';
      } else if (ep.indexOf('99') === -1) {
        ep = ep.replace(/without_genres=([^&]*)/, 'without_genres=$1,' + blockedStr);
      }
    }
    Lampa.Api.sources.tmdb.get(ep, params, onOk, onErr);
  }

  function fetchRowPages(task, page, collected, seenKeys, onComplete) {
    if (page === 1 && typeof debugTrace === 'function') debugTrace('CATALOG', 'fetchRowPages start', { title: task && task.title, url: task && task.url });
    if (task.gen !== screenGen) {
      onComplete(collected, 1, true);
      return;
    }

    var cleanEndpoint = stripInternalEndpointParams(task.row.endpoint);
    var settled = false;
    var guardTimer = setTimeout(function () {
      if (settled) return;
      settled = true;
      logWarn('fetchRowPages.timeout', task.row.endpoint);
      onComplete(collected, 1, false);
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
        { page: page },
        function (json) {
          finishStep(function () {
            if (task.gen !== screenGen) {
              onComplete(collected, 1, true);
              return;
            }
            json = json || {};
            var totalPages = json.total_pages || 1;
            var cleaned = filterCards(
              json.results,
              !!task.row.excludeOwn,
              !!task.row.requireRuLoc,
              !!task.row.isWorldAnimation,
              task.row.subFilter || ''
            );
            for (var i = 0; i < cleaned.length; i++) {
              var item = cleaned[i];
              if (!item) continue;
              item.source = 'tmdb';
              var k = getCardKey(item);
              if (k && !seenKeys[k]) {
                seenKeys[k] = true;
                collected.push(item);
              }
            }

            var visibleCount = countVisibleAfterWatched(collected);
            var maxPages = task.row.subFilter ? 10 : 8;
            var needMore =
              page < totalPages &&
              page < maxPages &&
              visibleCount < 10;

            if (needMore) {
              fetchRowPages(task, page + 1, collected, seenKeys, onComplete);
            } else if (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) {
              filterKidsCardsByAgeRatings(collected, task.gen, function (ageSafe) {
                onComplete(ageSafe, totalPages, false);
              });
            } else {
              onComplete(collected, totalPages, false);
            }
          });
        },
        function () {
          finishStep(function () {
            onComplete(collected, 1, false);
          });
        }
      );
    } catch (e) {
      finishStep(function () {
        logWarn('fetchRowPages', e);
        onComplete(collected, 1, false);
      });
    }
  }

  function slimCacheCard(item) {
    if (!item || !item.id) return null;
    return {
      id: item.id,
      media_type: item.media_type,
      title: item.title,
      name: item.name,
      original_title: item.original_title,
      original_name: item.original_name,
      overview: item.overview,
      poster_path: item.poster_path,
      backdrop_path: item.backdrop_path,
      release_date: item.release_date,
      first_air_date: item.first_air_date,
      vote_average: item.vote_average,
      vote_count: item.vote_count,
      genre_ids: item.genre_ids,
      origin_country: item.origin_country,
      original_language: item.original_language,
      adult: !!item.adult,
      source: 'tmdb'
    };
  }

  function setResponseCacheEntry(key, entry) {
    var idx = responseCacheOrder.indexOf(key);
    if (idx !== -1) responseCacheOrder.splice(idx, 1);
    responseCacheOrder.push(key);
    responseCache[key] = entry;
    var maxCache = isLiteMode() ? 15 : MAX_CACHE_ENTRIES;
    while (responseCacheOrder.length > maxCache) {
      var oldest = responseCacheOrder.shift();
      if (oldest) delete responseCache[oldest];
    }
  }

  function scheduleCardBadges(onlyNew) {
    if (badgeTimer) clearTimeout(badgeTimer);
    badgeTimer = setTimeout(function () {
      badgeTimer = null;
      if (isScrollBusy(1000)) {
        scheduleCardBadges(onlyNew);
        return;
      }
      decorateVisibleCardBadges(onlyNew !== false);
    }, 240);
  }

  function pluralRu(n, one, few, many) {
    var m10 = Math.abs(n) % 10;
    var m100 = Math.abs(n) % 100;
    if (m100 >= 11 && m100 <= 14) return many;
    if (m10 === 1) return one;
    if (m10 >= 2 && m10 <= 4) return few;
    return many;
  }

  function buildProfileDigestSummary() {
    var newEps = 0;
    var newSequels = 0;
    var newRecs = 0;
    try {
      var watchList = typeof getWatchingList === 'function' ? getWatchingList() : [];
      var tvUpdMap = typeof getTvUpdatesMap === 'function' ? getTvUpdatesMap() : {};
      for (var i = 0; i < watchList.length; i++) {
        var c = watchList[i];
        var k = typeof getCardKey === 'function' ? getCardKey(c) : '';
        if (!k) continue;
        if (tvUpdMap[k] && tvUpdMap[k].label) {
          if (tvUpdMap[k].type === 'sequel') newSequels += 1;
          else newEps += 1;
        } else if (typeof getOngoingNewEpisodeState === 'function') {
          var ong = getOngoingNewEpisodeState(c);
          if (ong && ong.hasNew) newEps += 1;
        }
      }
    } catch (e1) {}
    try {
      if (typeof loadFriendsCacheForActive === 'function') {
        var fSt = loadFriendsCacheForActive();
        if (fSt && fSt.counts && Number(fSt.counts.newRecs) > 0) {
          newRecs += Number(fSt.counts.newRecs) || 0;
        }
      }
      if (typeof getLocalRecsUnreadForActive === 'function') {
        var locUnr = getLocalRecsUnreadForActive();
        if (Array.isArray(locUnr)) newRecs += locUnr.length;
      }
    } catch (e2) {}

    var parts = [];
    if (newEps > 0) {
      parts.push('🎬 ' + newEps + ' ' + pluralRu(newEps, 'новая серия', 'новые серии', 'новых серий') + ' в «Смотрю сейчас»');
    }
    if (newSequels > 0) {
      parts.push('🎞️ ' + newSequels + ' ' + pluralRu(newSequels, 'продолжение фильма', 'продолжения фильмов', 'продолжений фильмов'));
    }
    if (newRecs > 0) {
      parts.push('💬 ' + newRecs + ' ' + pluralRu(newRecs, 'совет от друга', 'совета от друзей', 'советов от друзей'));
    }
    return { newEps: newEps, newSequels: newSequels, newRecs: newRecs, text: parts.join(' · ') };
  }

  var lastDigestBarCheckAt = 0;
  var badgeChunkToken = 0;

  function updateProfileDigestBar(force) {
    try {
      if (typeof window.$ !== 'function') return;
      if (!force && isScrollBusy(1000)) return;
      var nowTs = Date.now();
      if (!force && (nowTs - lastDigestBarCheckAt) < 1200) return;
      lastDigestBarCheckAt = nowTs;
      var activeAct = typeof getActiveAct === 'function' ? getActiveAct() : null;
      if (!activeAct || activeAct.component !== 'main') return;
      var $body = $('.activity--active .scroll__body').first();
      if (!$body.length) return;
      var digest = buildProfileDigestSummary();
      var $bar = $body.children('.ru-profile-digest-bar').first();
      if (!digest.text) {
        if ($bar.length) $bar.remove();
        return;
      }
      if (!$bar.length) {
        $bar = $('<div class="ru-profile-digest-bar"></div>');
        $body.prepend($bar);
      }
      if ($bar.attr('data-ru-digest-text') !== digest.text) {
        $bar.attr('data-ru-digest-text', digest.text);
        $bar.text(digest.text);
      }
    } catch (e) {}
  }

  function decorateVisibleCardBadges(onlyNew) {
    try {
      if (typeof window.$ !== 'function') return;
      if (isScrollBusy(1000)) {
        scheduleCardBadges(onlyNew);
        return;
      }
      updateProfileDigestBar(onlyNew === false);
      var sel = onlyNew ? '.card:not([data-ru-badge-sig])' : '.card';
      var $cards = $('.activity--active ' + sel);
      if (!$cards.length) {
        if (onlyNew) return;
        $cards = $(sel);
      }
      if (!$cards.length) return;
      var favMap = getFavoritesMap();
      var watchMap = getWatchingMap();
      var watchedMap = getWatchedMap();
      var hiddenMap = getHiddenMap();
      var tvUpdMap = getTvUpdatesMap();
      var nextEpMap = getNextEpMap();
      var activeAct = getActiveAct();
      var isWatchedGrid = !!(activeAct && activeAct.source === PLUGIN_ID && typeof isWatchedListUrl === 'function' && isWatchedListUrl(activeAct.url));
      var showWatchedBadge = !isWatchedGrid && !!(activeAct && (activeAct.component === 'search' || activeAct.component === 'person' || activeAct.component === 'full' || !getBool('hide_watched', true)));
      var isTvViewportThrottle = !!(onlyNew && typeof window !== 'undefined' && window.innerHeight > 0);
      var maxDecorateBottom = isTvViewportThrottle ? (window.innerHeight * 2.2) : 0;

      function syncCardEpisodePopupHighlight($view, prog) {
        if (!$view || !$view.length) return;
        if (!prog || !prog.isTv || !prog.isNext || !(Number(prog.episode) > 0)) {
          $view.removeAttr('data-ru-next-ep data-ru-done-ep');
          return;
        }
        $view.attr('data-ru-next-ep', String(Number(prog.episode) || 0));
        $view.attr('data-ru-done-ep', String(Number(prog.lastEp) || 0));
        var $card = $view.closest('.card');
        var $scope = $card.length ? $card : $view;
        var applyNow = function () {
          try {
            var targetEp = Number($view.attr('data-ru-next-ep')) || 0;
            var doneEp = Number($view.attr('data-ru-done-ep')) || 0;
            if (targetEp <= 0) return;
            var $pop = $scope.find('.card-watched, .watched-history, .card__episodes, .card-episodes, .card-episode, .episodes-list');
            var $items = $pop.length ? $pop.find('.card-watched__item, .watched-history__item, .card-episode__item, div, li') : $scope.find('div, li');
            if (!$items.length) return;
            var epRe = new RegExp('^\\s*' + targetEp + '\\s*[-–·.:)]');
            var doneRe = doneEp > 0 ? new RegExp('^\\s*' + doneEp + '\\s*[-–·.:)]') : null;
            $items.each(function () {
              var $it = $(this);
              if ($it.hasClass('ru-card-progress') || $it.closest('.ru-card-progress').length) return;
              if ($it.children('div, li').length > 2) return;
              var txt = $.trim($it.text() || '');
              if (!txt || txt.length > 120) return;
              $it.removeClass('ru-card-ep-next ru-card-ep-done ru-card-ep-has-line');
              if (epRe.test(txt)) {
                $it.addClass('ru-card-ep-next');
                if ($it.find('.time-line, .card-watched__line').length) $it.addClass('ru-card-ep-has-line');
              } else if (doneRe && doneRe.test(txt)) {
                $it.addClass('ru-card-ep-done');
              }
            });
          } catch (eSyncPop) {}
        };
        applyNow();
        if (!$view.data('ru-ep-pop-bound')) {
          $view.data('ru-ep-pop-bound', 1);
          $scope.on('hover:focus mouseenter', function () {
            setTimeout(applyNow, 40);
            setTimeout(applyNow, 260);
            if (typeof MutationObserver === 'function' && $scope[0]) {
              try {
                if ($scope[0]._ruEpPopObs) $scope[0]._ruEpPopObs.disconnect();
                var epObs = new MutationObserver(function () { applyNow(); });
                epObs.observe($scope[0], { childList: true, subtree: true });
                $scope[0]._ruEpPopObs = epObs;
                setTimeout(function () { try { epObs.disconnect(); } catch (eD) {} }, 1500);
              } catch (eMo) {}
            }
          });
        }
      }

      function processOneCard(el) {
        if (!el) return;
        if (isTvViewportThrottle && typeof el.getBoundingClientRect === 'function') {
          try {
            var rect = el.getBoundingClientRect();
            if (rect && rect.height > 0 && rect.top > maxDecorateBottom) return;
          } catch (eRect) {}
        }
        var data = el.card_data || $(el).data('item');
        if (!data || !data.id) return;
        if (data._ru_bg_poster) {
          var $bgView = $(el).find('.card__view').first();
          if ($bgView.length && $bgView.attr('data-ru-bg-poster') !== data._ru_bg_poster) {
            $bgView.attr('data-ru-bg-poster', data._ru_bg_poster);
            $bgView.addClass('ru-tor-has-bg');
            $bgView.css('background-image', 'url("' + data._ru_bg_poster + '")');
          }
        }
        var key = getCardKey(data);
        if (!key) return;
        var isFav = !!favMap[key];
        var isWatch = !!watchMap[key];
        var isWatched = showWatchedBadge && !!watchedMap[key];
        var isHidden = !!hiddenMap[key];
        var upd = tvUpdMap[key] || null;
        var updLabel = upd && upd.label ? String(upd.label) : '';
        if (!updLabel && isWatch) {
          var ongoingUpd = getOngoingNewEpisodeState(data);
          if (ongoingUpd && ongoingUpd.hasNew) {
            upd = { type: 'season', label: ongoingUpd.label };
            updLabel = ongoingUpd.label;
          } else {
            var nep = nextEpMap[key];
            if (nep && nep.label) {
              upd = { type: 'next', label: nep.label };
              updLabel = nep.label;
            }
          }
        }
        var prog = isWatch ? resolveWatchingCardProgress(data) : null;
        var progSig = prog ? (prog.label + ':' + prog.percent + ':' + (prog.isNext ? '1' : '0')) : '';
        var qBadge = (isWatch && data && data._ru_watching_row && typeof getDeviceWatchingQualityBadge === 'function')
          ? getDeviceWatchingQualityBadge(data)
          : null;
        var qSig = qBadge ? (qBadge.text + ':' + qBadge.cls) : '';
        var sig = (isFav ? '1' : '0') + (isWatch ? '1' : '0') + (isWatched ? '1' : '0') + (isHidden ? '1' : '0') + '|' + updLabel + '|' + progSig + '|' + qSig;
        if (el.getAttribute('data-ru-badge-sig') === sig) return;
        el.setAttribute('data-ru-badge-sig', sig);
        var $view = $(el).find('.card__view').first();
        if (!$view.length) return;
        $view.children('.ru-card-badge, .ru-card-new-ep, .ru-card-progress, .ru-card-q-badge').remove();
        $view.toggleClass('ru-has-progress', !!prog);
        if (isHidden) {
          $view.append('<div class="ru-card-badge ru-card-badge--hidden" title="Скрыто (неинтересно)">✕</div>');
        } else {
          if (isFav) $view.append('<div class="ru-card-badge ru-card-badge--fav" title="В избранном">★</div>');
          if (isWatch) $view.append('<div class="ru-card-badge ru-card-badge--watch" title="Смотрю сейчас">●</div>');
          $view.find('.ru-card-rec-badge').remove();
          if (data && data._ru_rec_badge) {
            $view.append($('<div class="ru-card-rec-badge"></div>').text('👤 ' + data._ru_rec_badge));
          }
          else if (isWatched) $view.append('<div class="ru-card-badge ru-card-badge--watched" title="Просмотрено">✓</div>');
        }
        if (updLabel) {
          var cls = upd.type === 'season' ? 'ru-card-new-ep ru-card-new-ep--season' : (upd.type === 'next' ? 'ru-card-new-ep ru-card-new-ep--next' : 'ru-card-new-ep');
          var titleAttr = upd.type === 'season' ? 'Вышел новый сезон' : 'Вышли новые серии';
          var $pill = $('<div class="' + cls + '"><span class="ru-card-new-ep__dot"></span><span class="ru-card-new-ep__txt"></span></div>');
          $pill.attr('title', titleAttr);
          $pill.find('.ru-card-new-ep__txt').text(updLabel);
          $view.append($pill);
        }
        if (prog && prog.label) {
          var $prog = $('<div class="ru-card-progress' + (prog.isNext ? ' ru-card-progress--next' : '') + '"><div class="ru-card-progress__txt"></div></div>');
          $prog.find('.ru-card-progress__txt').text(prog.label);
          if (!prog.isNext && prog.percent > 0) {
            var pct = Math.max(2, Math.min(100, Math.round(prog.percent)));
            $prog.append('<div class="ru-card-progress__bar"><div class="ru-card-progress__fill" style="width:' + pct + '%"></div></div>');
          }
          $view.append($prog);
        }
        if (isWatch && data && data._ru_watching_row) { try { syncCardEpisodePopupHighlight($view, prog); } catch (eEpPop) {} }
        if (qBadge && qBadge.text) {
          var $qb = $('<div class="ru-card-q-badge' + (qBadge.cls ? (' ru-card-q-badge--' + qBadge.cls) : '') + '"></div>');
          $qb.text(qBadge.text);
          $view.append($qb);
        }
      }

      var cardNodes = [];
      $cards.each(function () { cardNodes.push(this); });
      if (cardNodes.length <= 24) {
        for (var i = 0; i < cardNodes.length; i++) processOneCard(cardNodes[i]);
        return;
      }

      var myToken = ++badgeChunkToken;
      var cursor = 0;
      function runBadgeChunk() {
        if (myToken !== badgeChunkToken) return;
        if (isScrollBusy(1000)) {
          setTimeout(runBadgeChunk, 240);
          return;
        }
        var t0 = Date.now();
        var processed = 0;
        while (cursor < cardNodes.length && processed < 16 && (Date.now() - t0) < 7) {
          processOneCard(cardNodes[cursor++]);
          processed++;
        }
        if (typeof recordPerfTask === 'function') recordPerfTask('badges', Date.now() - t0);
        if (cursor < cardNodes.length) {
          if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(runBadgeChunk);
          } else {
            setTimeout(runBadgeChunk, 16);
          }
        }
      }
      runBadgeChunk();
    } catch (e) {}
  }

  function patchVisibleTimelineBadges() {
    try {
      if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
      decorateVisibleCardBadges(false);
      var act = getActiveAct();
      if (act && (act.component === 'main' || (act.component === 'category_full' && act.source === PLUGIN_ID))) {
        act._ru_tl_rev = timelineDataRev;
      }
    } catch (e) {}
  }

  function executeTask(task) {
    var finished = false;
    function done(cleaned, totalPages, cancelled) {
      if (finished) return;
      finished = true;
      if (activeRequestsByGen[task.gen]) {
        activeRequestsByGen[task.gen] = Math.max(0, activeRequestsByGen[task.gen] - 1);
        if (activeRequestsByGen[task.gen] === 0 && task.gen !== screenGen) {
          delete activeRequestsByGen[task.gen];
        }
      }
      if (!cancelled) {
        var slimResults = cleaned.map(slimCacheCard).filter(Boolean);
        setResponseCacheEntry(task.row.endpoint, {
          ts: Date.now(),
          ttl: slimResults.length > 0 ? CACHE_TTL_MS : EMPTY_CACHE_TTL_MS,
          results: slimResults,
          total_pages: totalPages || 1
        });
      }
      if (!cancelled && task.gen === screenGen) {
        deliverRowPayload(task.row, cleaned, totalPages || 1, task.batch, task.slotIndex, task.call);
      }
      pumpQueue();
    }

    fetchRowPages(task, 1, [], {}, done);
  }

  function isClassicRowId(id) {
    if (!id) return false;
    return id.indexOf('soviet_') === 0 || id.indexOf('w_classic_') === 0;
  }

  function getBest12mDedupeKey(id) {
    if (!id) return '';
    return String(id)
      .replace(/_new_/g, '_')
      .replace(/_best_/g, '_')
      .replace(/_best$/g, '');
  }

  function formatBest12mTitle(title) {
    var t = String(title || '').trim();
    if (!t) return 'Лучшее (12 мес.)';
    t = t.replace(/^Новые\s+/i, 'Лучшие ').replace(/^Новое\s+/i, 'Лучшее ');
    if (t.indexOf('(12 мес.)') === -1) t = t + ' (12 мес.)';
    return t;
  }

  function transformRowToBest12m(row) {
    if (!row || !row.endpoint) return row;
    var ep = String(row.endpoint);
    var qIdx = ep.indexOf('?');
    var pathPart = qIdx === -1 ? ep : ep.slice(0, qIdx);
    var queryPart = qIdx === -1 ? '' : ep.slice(qIdx + 1);

    var params = {};
    if (queryPart) {
      var pairs = queryPart.split('&');
      for (var i = 0; i < pairs.length; i++) {
        if (!pairs[i]) continue;
        var eq = pairs[i].indexOf('=');
        var k = eq === -1 ? pairs[i] : pairs[i].slice(0, eq);
        var v = eq === -1 ? '' : pairs[i].slice(eq + 1);
        params[k] = v;
      }
    }

    var dropKeys = [
      'primary_release_date.gte', 'primary_release_date.lte',
      'release_date.gte', 'release_date.lte',
      'first_air_date.gte', 'first_air_date.lte',
      'air_date.gte', 'air_date.lte',
      'sort_by', 'vote_count.gte', 'vote_average.gte'
    ];
    for (var d = 0; d < dropKeys.length; d++) delete params[dropKeys[d]];

    var now = new Date();
    var yearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    var todayStr = tsToIsoDate(now.getTime());
    var fromStr = tsToIsoDate(yearAgo.getTime());

    var isTvEp = pathPart.indexOf('discover/tv') !== -1;
    var isWorld = !!(row.excludeOwn || (row.id && row.id.indexOf('w_') === 0));
    var isCartoonOrShow = !!(row.id && (row.id.indexOf('cartoon') !== -1 || row.id.indexOf('shows_') === 0));

    if (isTvEp) {
      params['air_date.gte'] = fromStr;
      params['air_date.lte'] = todayStr;
    } else {
      params['primary_release_date.gte'] = fromStr;
      params['primary_release_date.lte'] = todayStr;
    }

    params['sort_by'] = 'vote_average.desc';
    if (isWorld) {
      params['vote_average.gte'] = '6.8';
      params['vote_count.gte'] = isTvEp ? (isCartoonOrShow ? '20' : '50') : (isCartoonOrShow ? '40' : '120');
    } else {
      params['vote_average.gte'] = isTvEp ? '6.4' : '6.3';
      params['vote_count.gte'] = isCartoonOrShow ? '5' : (isTvEp ? '12' : '15');
    }
    params['_ru_best12m'] = '1';

    var outPairs = [];
    for (var pk in params) {
      if (Object.prototype.hasOwnProperty.call(params, pk)) {
        outPairs.push(pk + '=' + params[pk]);
      }
    }

    var bestEp = pathPart + '?' + outPairs.join('&');
    endpointMetaMap[bestEp] = {
      excludeOwn: !!row.excludeOwn,
      requireRuLoc: !!row.requireRuLoc,
      isWorldAnimation: !!row.isWorldAnimation,
      subFilter: row.subFilter || ''
    };
    return Object.assign({}, row, {
      title: formatBest12mTitle(row.title),
      endpoint: bestEp
    });
  }

  function isSeriesRow(r) {
    if (!r || !r.endpoint) return false;
    return String(r.endpoint).indexOf('discover/tv') === 0;
  }

  function applySeriesFirstToRows(rows) {
    if (!Array.isArray(rows) || rows.length < 2) return rows;
    if (!getBool('series_first', false)) return rows;
    var tvRows = [];
    var otherRows = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (isSeriesRow(r)) tvRows.push(r);
      else otherRows.push(r);
    }
    return tvRows.concat(otherRows);
  }

  function prepareRowsForScreen(rows) {
    if (!Array.isArray(rows) || !rows.length) return [];
    var out = rows;
    if (isBest12mEnabled()) {
      var seen = {};
      var bestOut = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!r || isClassicRowId(r.id)) continue;
        var dk = getBest12mDedupeKey(r.id);
        if (dk && seen[dk]) continue;
        if (dk) seen[dk] = true;
        bestOut.push(transformRowToBest12m(r));
      }
      out = bestOut;
    }
    return applySeriesFirstToRows(out);
  }

  function makeTmdbPart(row, batch) {
    var slotIndex = batch ? batch.total++ : 0;
    var gen = batch ? batch.gen : screenGen;
    var fn = function (call) {
      if (gen !== screenGen) return;
      var cached = responseCache[row.endpoint];
      var ttl = (cached && cached.ttl) || CACHE_TTL_MS;
      if (cached && Date.now() - cached.ts < ttl) {
        deliverRowPayload(row, cached.results, cached.total_pages, batch, slotIndex, call);
        return;
      }

      requestQueue.push({
        gen: gen,
        row: row,
        batch: batch,
        slotIndex: slotIndex,
        call: call
      });
      pumpQueue();
    };
    fn._ru_row_id = row && row.id ? String(row.id) : '';
    fn._ru_row_title = row && row.title ? String(row.title) : '';
    return fn;
  }

  function makeWatchingNowPart() {
    return function (call) {
      registerCustomApiSource();
      repairStoredCardLists();
      var list = getWatchingList().map(function (item) {
        var copy = compactCard(item, item._ru_torrent, false);
        if (copy) copy._ru_watching_row = true;
        return copy;
      }).filter(Boolean);

      call({
        title: 'Смотрю сейчас',
        url: 'watching',
        source: PLUGIN_ID,
        results: list,
        page: 1,
        total_pages: 1
      });
      if (list.length && typeof scheduleWatchingQualityPrefetch === 'function') {
        setTimeout(function () { scheduleWatchingQualityPrefetch(); }, 700);
      }
    };
  }

  function makeFavoritesPart() {
    return function (call) {
      registerCustomApiSource();
      repairStoredCardLists();
      var list = getFilteredSortedFavorites('all').map(function (item) {
        var copy = compactCard(item, null, false);
        if (copy) copy._ru_favorite_row = true;
        return copy;
      }).filter(Boolean);

      call({
        title: 'Избранное',
        url: 'favorites',
        source: PLUGIN_ID,
        results: list,
        page: 1,
        total_pages: 1
      });
    };
  }

  function applyBestPositionToRows(rows, bestPos) {
    if (bestPos === 'default') return rows;
    var reg = rows.filter(function (r) { return !r.isBest; });
    var bst = rows.filter(function (r) { return r.isBest; });
    return bestPos === 'best_start' ? bst.concat(reg) : reg.concat(bst);
  }

  function findRowByIdInBlocks(blocks, rowId) {
    for (var i = 0; i < blocks.length; i++) {
      var rows = blocks[i].rows;
      for (var j = 0; j < rows.length; j++) {
        if (rows[j].id === rowId) return rows[j];
      }
    }
    return null;
  }

  function buildPartsForScope(scope, subview, gen) {
    var blocks = getBlocksForScope(scope);
    var bestPos = getBestPosition();
    var batch = createScreenBatch(gen);
    var parts = [];

    if (shouldShowWatchingRow()) {
      parts.push(makeWatchingNowPart());
    }
    if (typeof shouldShowFriendsRecsRow === 'function' && shouldShowFriendsRecsRow()) {
      parts.push(makeFriendsRecsPart());
    }
    if (shouldShowFavoritesRow()) {
      parts.push(makeFavoritesPart());
    }

    if (subview === 'main') {
      var data = getMainRowsMap(scope);
      var order = getSavedMainOrder(scope);
      var mainRows = [];
      for (var i = 0; i < order.length; i++) {
        var entry = data.map[order[i]];
        if (!entry) continue;
        if (!getBool('block_' + entry.blockId, true)) continue;
        if (!getBool('row_' + entry.row.id, true)) continue;
        mainRows.push(entry.row);
      }

      if (!hasCustomMainOrder(scope) && bestPos !== 'default') {
        mainRows = applyBestPositionToRows(mainRows, bestPos);
      }

      mainRows = prepareRowsForScreen(mainRows);
      for (var m = 0; m < mainRows.length; m++) {
        parts.push(makeTmdbPart(mainRows[m], batch));
      }
    } else if (subview === 'cartoons') {
      var modernIds = scope === 'world'
        ? ['w_new_cartoons_m', 'w_best_cartoons_m', 'w_new_cartoons_tv', 'w_best_cartoons_tv']
        : ['ru_new_cartoons_m', 'ru_best_cartoons_m', 'ru_new_cartoons_tv', 'ru_best_cartoons_tv'];
      var extraIds = scope === 'world'
        ? ['w_classic_cartoons', 'w_classic_cartoons_tv']
        : ['soviet_cartoons_movie', 'soviet_cartoons_tv'];

      var modernRows = [];
      for (var ci = 0; ci < modernIds.length; ci++) {
        var mr = findRowByIdInBlocks(blocks, modernIds[ci]);
        if (mr && getBool('row_' + mr.id, true)) modernRows.push(mr);
      }
      if (bestPos !== 'default') {
        modernRows = applyBestPositionToRows(modernRows, bestPos);
      }

      var extraRows = [];
      for (var ei = 0; ei < extraIds.length; ei++) {
        var er = findRowByIdInBlocks(blocks, extraIds[ei]);
        if (er && getBool('row_' + er.id, true)) extraRows.push(er);
      }

      var allCartoons = prepareRowsForScreen(modernRows.concat(extraRows));
      for (var ac = 0; ac < allCartoons.length; ac++) {
        parts.push(makeTmdbPart(allCartoons[ac], batch));
      }
    } else {
      for (var b = 0; b < blocks.length; b++) {
        var block = blocks[b];
        if (block.group !== subview) continue;

        var blockRows = [];
        for (var j = 0; j < block.rows.length; j++) {
          var row = block.rows[j];
          if (!getBool('row_' + row.id, true)) continue;
          blockRows.push(row);
        }

        if (block.isGenreBlock && bestPos !== 'default') {
          blockRows = applyBestPositionToRows(blockRows, bestPos);
        }

        blockRows = prepareRowsForScreen(blockRows);
        for (var k = 0; k < blockRows.length; k++) {
          parts.push(makeTmdbPart(blockRows[k], batch));
        }
      }
    }

    if (!parts.length && blocks.length && blocks[0].rows.length) {
      parts.push(makeTmdbPart(blocks[0].rows[0], batch));
    }
    return parts;
  }

  function getTitleForMode(mode) {
    var titles = {
      'combo': 'Моя комбинация',
      'combo_romance': 'Комбинация: Романтика',
      'combo_scifi_action': 'Комбинация: Фантастика, боевики, триллеры и криминал',
      'combo_thriller_drama': 'Комбинация: Триллеры, детективы и драмы',
      'combo_comedy': 'Комбинация: Комедии и лёгкое кино',
      'combo_family': 'Комбинация: Семейное и детское',
      'combo_golden': 'Комбинация: Золотой фонд',
      'all_movies': 'Фильмы (Наше + Мир)',
      'all_movies_genres': 'Фильмы: Жанры (Наше + Мир)',
      'all_tv': 'Сериалы (Наше + Мир)',
      'all_tv_genres': 'Сериалы: Жанры (Наше + Мир)',
      'all_cartoons': 'Мультфильмы (Наше + Мир)',
      'all_cartoons_movie': 'Полнометражные мультфильмы',
      'all_cartoons_tv': 'Мультсериалы (Наше + Мир)',
      'ru': 'Наше кино',
      'ru_movies': 'Наше кино: Фильмы (жанры)',
      'ru_tv': 'Наше кино: Сериалы (жанры)',
      'ru_cartoons': 'Наше кино: Мультфильмы',
      'ru_soviet': 'Советское кино',
      'ru_soviet_kids': 'Советские детские фильмы',
      'world': 'Мир',
      'world_movies': 'Мир: Фильмы (жанры)',
      'world_tv': 'Мир: Сериалы (жанры)',
      'world_cartoons': 'Мир: Мультфильмы',
      'world_classic': 'Мировая классика',
      'tr': 'Турецкое',
      'tr_tv': 'Турецкие сериалы (жанры)',
      'tr_movies': 'Турецкие фильмы (жанры)',
      'kr': 'Корейское',
      'kr_movies': 'Корейские фильмы (жанры)',
      'kr_tv': 'Корейские сериалы (жанры)',
      'in': 'Индийское',
      'in_movies': 'Индийские фильмы (жанры)',
      'in_regions': 'Болливуд и Южная Индия',
      'in_tv': 'Индийские сериалы',
      'anime': 'Японское аниме',
      'anime_tv': 'Японское аниме: Сериалы (жанры)',
      'anime_movies': 'Японское аниме: Фильмы (жанры)',
      'anime_action': 'Японское аниме: Экшен и приключения',
      'east_asia': 'Восток и Азия',
      'kids_home': 'Детский экран',
      'shows': 'ТВ-шоу (РФ)',
      'shows_genres': 'ТВ-шоу (РФ): По направлениям',
      'standard': 'Главная'
    };
    return titles[mode] || 'Главная';
  }

  function resetQueuesForNewScreen() {
    screenGen += 1;
    requestQueue = [];
    renderQueue = [];
    isUserTouching = false;
    lastScrollAt = 0;
    if (badgeTimer) {
      clearTimeout(badgeTimer);
      badgeTimer = null;
    }
    if (typeof cancelUiTask === 'function') cancelUiTask('decorate_badges_post_player');
    return screenGen;
  }

  function getShortMainTitleForMode(mode) {
    var map = {
      combo: 'Моя комбинация',
      all_movies: 'Все фильмы',
      all_tv: 'Все сериалы',
      ru: 'Наше',
      world: 'Мир',
      tr: 'Турецкое',
      kr: 'Дорамы',
      in: 'Индия',
      east_asia: 'Восток и Азия',
      anime: 'Аниме',
      shows: 'Шоу'
    };
    if (map[mode]) return map[mode];
    var full = typeof getTitleForMode === 'function' ? String(getTitleForMode(mode) || '') : '';
    return full.replace(/^Главная\s*[-–—:]?\s*/i, '').replace(/\s*[-–—]\s*TMDB$/i, '').trim() || 'Торшер';
  }

  function syncMainHeaderTitle() {
    try {
      if (typeof window.$ !== 'function') return;
      if (currentMode === 'standard') return;
      var active = getActiveAct();
      if (active && active.component && active.component !== 'main') return;
      var shortTitle = getShortMainTitleForMode((active && active.ru_mode) || currentMode);
      var $t = $('.head__title');
      if ($t.length && shortTitle) {
        $t.text(shortTitle);
      }
    } catch (e) {}
  }

  var lastReloadMainAt = 0;
  var lastReloadMainMode = '';

  function reloadMain(mode, pushNew) {
    try {
      var nowR = Date.now();
      if (!pushNew && mode && mode === lastReloadMainMode && (nowR - lastReloadMainAt) < 1200) {
        return;
      }
      lastReloadMainAt = nowR;
      lastReloadMainMode = String(mode || '');
      lastAutoReloadAt = nowR;
      resetQueuesForNewScreen();
      pendingMode = mode;
      if (isValidConcreteMode(mode)) {
        currentMode = mode;
      }
      patchMainScreen();

      var activityParams = {
        url: '',
        title: getShortMainTitleForMode(mode),
        component: 'main',
        source: 'tmdb',
        page: 1,
        ru_mode: mode,
        ru_ts: Date.now(),
        _ru_list_rev: listDataRev,
        _ru_tl_rev: timelineDataRev
      };

      var active = getActiveAct();

      var useReplace = !pushNew && active && active.component === 'main' && Lampa.Activity && typeof Lampa.Activity.replace === 'function';
      if (useReplace) {
        Lampa.Activity.replace(activityParams);
      } else if (Lampa.Activity && typeof Lampa.Activity.push === 'function') {
        Lampa.Activity.push(activityParams);
      }
      setTimeout(function () {
        try {
          if (window.Lampa && Lampa.Layer && typeof Lampa.Layer.update === 'function') {
            Lampa.Layer.update();
          }
        } catch (eLay) {}
      }, 160);
      try {
        var allCnt = Lampa.Activity && typeof Lampa.Activity.all === 'function' && Array.isArray(Lampa.Activity.all()) ? Lampa.Activity.all().length : -1;
        var modCnt = typeof window.$ === 'function' ? $('.modal').length : -1;
        if (typeof pushDiagEntry === 'function') {
          pushDiagEntry('INFO', 'reloadMain', 'mode=' + mode + ' replace=' + (!!useReplace) + ' pushNew=' + (!!pushNew) + ' stack=' + allCnt + ' modals=' + modCnt);
        }
      } catch (eDiagR) {}
    } catch (e) {
      logWarn('reloadMain', e);
    }
  }

  function getTargetStartMode() {
    if (typeof isActiveProfileKids === 'function' && isActiveProfileKids()) return 'kids_home';
    var sm = getStartMode();
    if (sm !== 'ask' && isValidConcreteMode(sm)) return sm;
    return getLastModalMode();
  }

  var pendingHotInstallStartup = false;
  var pendingHotInstallStartupFn = null;
  var pendingHotInstallPollTimer = null;

  function isLampaExtensionsOrSettingsOpen() {
    try {
      var ctrl = window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function'
        ? Lampa.Controller.enabled()
        : null;
      var cname = ctrl && ctrl.name ? String(ctrl.name).toLowerCase() : '';
      if (
        cname === 'settings' ||
        cname === 'settings_component' ||
        cname === 'settings_main' ||
        cname === 'extensions' ||
        cname.indexOf('extension') === 0 ||
        cname === 'plugins' ||
        cname === 'modal' ||
        cname === 'input' ||
        cname === 'select'
      ) {
        return true;
      }
      if (cname === 'content' || cname === 'menu' || cname === 'head') {
        return false;
      }
      if (typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('settings--open')) {
        return true;
      }
      if (typeof document !== 'undefined' && document.querySelector && typeof window.getComputedStyle === 'function') {
        var extEl = document.querySelector('.extensions');
        if (extEl) {
          var cs = window.getComputedStyle(extEl);
          if (cs && cs.display !== 'none' && cs.visibility !== 'hidden') return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function consumePendingHotInstallStartup() {
    if (!pendingHotInstallStartup) return false;
    if (isLampaExtensionsOrSettingsOpen()) return false;
    pendingHotInstallStartup = false;
    if (pendingHotInstallPollTimer) {
      clearInterval(pendingHotInstallPollTimer);
      pendingHotInstallPollTimer = null;
    }
    var fn = pendingHotInstallStartupFn;
    pendingHotInstallStartupFn = null;
    if (typeof fn === 'function') {
      setTimeout(function () {
        try { fn(); } catch (eHot) { logWarn('hotInstallStartup', eHot); }
      }, 220);
      return true;
    }
    return false;
  }

  function isBlockingOverlayActive(opts) {
    try {
      var allowLoading = !!(opts && opts.allowLoading);
      if (window.Lampa && Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened()) {
        return true;
      }
      // v0.99.60 / v0.99.162: Всегда учитываем активные оверлеи Торшера («Кто смотрит?», PIN, справка, заставка),
      // чтобы фоновые задачи и перезагрузки главной не воровали фокус контроллера на Android TV.
      // Затухающую заставку (#ru-torsher-splash.is-hiding) не считаем блокирующей, чтобы не срывать стартовое обновление главной.
      if (typeof profilePickerOpen !== 'undefined' && profilePickerOpen) return true;
      if (typeof pinModalOpen !== 'undefined' && pinModalOpen) return true;
      if (typeof onboardingWizardOpen !== 'undefined' && onboardingWizardOpen) return true;
      if (typeof document !== 'undefined' && document.querySelector) {
        if (document.querySelector('.ru-picker-overlay, .ru-pin-overlay, .ru-av-overlay, #ru-torsher-splash:not(.is-hiding), #ru-onboarding-overlay, .ru-onb-overlay, #ru-help-overlay')) {
          return true;
        }
        var extNode = document.querySelector('.extensions:not(.hide)');
        if (extNode && typeof window.getComputedStyle === 'function') {
          var extCs = window.getComputedStyle(extNode);
          if (extCs && extCs.display !== 'none' && extCs.visibility !== 'hidden') return true;
        }
      }
      var ctrl = window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function'
        ? Lampa.Controller.enabled()
        : null;
      var cname = ctrl && ctrl.name ? String(ctrl.name).toLowerCase() : '';
      if (cname === 'content') {
        // Если фокус уже вернулся в основной контент — стартовая модалка точно закрыта
        isModalOpen = false;
        return false;
      }
      if (isModalOpen) return true;
      if (cname && (
        cname === 'player' ||
        cname.indexOf('player') === 0 ||
        cname === 'modal' ||
        cname === 'select' ||
        cname === 'menu' ||
        cname === 'torrent' ||
        cname === 'torrents' ||
        cname === 'files' ||
        (!allowLoading && cname === 'loading') ||
        cname === 'settings' ||
        cname === 'settings_component' ||
        cname === 'settings_main' ||
        cname === 'extensions' ||
        cname.indexOf('extension') === 0 ||
        cname === 'plugins' ||
        cname === 'input' ||
        cname === 'search' ||
        cname === 'console' ||
        cname === 'ru_profile_picker' ||
        cname === 'ru_onboarding' ||
        cname === 'ru_help_overlay' ||
        cname === 'ru_pin_pad'
      )) {
        return true;
      }
    } catch (e) {}
    return false;
  }

  var lastDirtyReloadAt = 0;
  var dirtyHomeWatcherTimer = null;
  var dirtyHomeWatcherTicks = 0;

  function stopDirtyHomeWatcher() {
    if (dirtyHomeWatcherTimer) {
      clearInterval(dirtyHomeWatcherTimer);
      dirtyHomeWatcherTimer = null;
    }
    dirtyHomeWatcherTicks = 0;
  }

  function ensureDirtyHomeWatcher() {
    try {
      // v0.99.52: Авто-перезагрузка главной страницы только при реальном изменении настроек или режима.
      // Изменения списков (watchingRowDirty: избранное / смотрю / просмотрено / скрыто) применяются на месте
      // без перезагрузки и сброса скролла, а верхний ряд пересчитается при следующем заходе на Главную.
      if (!(settingsDirty || startModeDirty)) {
        stopDirtyHomeWatcher();
        return;
      }
      dirtyHomeWatcherTicks = 0;
      if (dirtyHomeWatcherTimer) return;
      dirtyHomeWatcherTimer = setInterval(function () {
        try {
          dirtyHomeWatcherTicks += 1;
          if (!(settingsDirty || startModeDirty) || dirtyHomeWatcherTicks > 240) {
            stopDirtyHomeWatcher();
            return;
          }
          if (isBlockingOverlayActive()) return;
          var act = getActiveAct();
          if (!act || act.component === 'main') {
            applyDirtySettings(false);
          }
        } catch (eW) {}
      }, 450);
    } catch (e) {}
  }

  function isMainScrolledDown() {
    try {
      if (typeof window.$ !== 'function') return false;
      var $scrolls = $('.activity--active .scroll, .activity--active .scroll__body, .activity--active .scroll__content');
      for (var i = 0; i < $scrolls.length; i++) {
        var el = $scrolls[i];
        if (!el) continue;
        if ((el.scrollTop || 0) > 80) return true;
        var tr = String($(el).css('transform') || '');
        if (tr && tr !== 'none') {
          var m3 = tr.match(/matrix3d\(([^)]+)\)/);
          if (m3) {
            var p3 = m3[1].split(',');
            if (p3.length >= 14 && Math.abs(parseFloat(p3[13]) || 0) > 80) return true;
          } else {
            var m2 = tr.match(/matrix\(([^)]+)\)/);
            if (m2) {
              var p2 = m2[1].split(',');
              if (p2.length >= 6 && Math.abs(parseFloat(p2[5]) || 0) > 80) return true;
            }
          }
        }
      }
      var $lines = $('.activity--active .items-line');
      if ($lines.length > 1) {
        for (var j = 1; j < $lines.length; j++) {
          var $ln = $($lines[j]);
          if ($ln.hasClass('focus') || $ln.find('.focus').length > 0) return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function applyDirtySettings(includeWatchingRow) {
    var needReload = settingsDirty || startModeDirty || (!!includeWatchingRow && watchingRowDirty);
    if (!needReload) return;
    try {
      if (isBlockingOverlayActive()) return;
      if (Date.now() - lastDirtyReloadAt < 850) return;
      var active = getActiveAct();

      if (active && active.component === 'category_full' && active.source === PLUGIN_ID && typeof refreshCurrentGrid === 'function') {
        var onlyListOnGrid = !settingsDirty && !startModeDirty && watchingRowDirty;
        if (onlyListOnGrid) {
          watchingRowDirty = false;
          active._ru_list_rev = listDataRev;
          active._ru_tl_rev = timelineDataRev;
          if (typeof updateAllPendingCardsInPlace === 'function') updateAllPendingCardsInPlace();
          return;
        }
        settingsDirty = false;
        watchingRowDirty = false;
        lastDirtyReloadAt = Date.now();
        stopDirtyHomeWatcher();
        if (typeof clearBoolCache === 'function') clearBoolCache();
        active._ru_list_rev = listDataRev;
        active._ru_tl_rev = timelineDataRev;
        setTimeout(function () { refreshCurrentGrid(active); }, 100);
        return;
      }
      if (!active || active.component === 'main') {
        // v0.99.58: При изменениях ТОЛЬКО списков (избранное / просмотрено / скрыто / смотрю сейчас — в т.ч. при возврате с карточки фильма)
        // НИКОГДА не вызываем reloadMain(): обновляем карточки и верхние ряды («Смотрю сейчас», «Избранное») прямо в DOM без сброса скролла.
        if (!settingsDirty && !startModeDirty && includeWatchingRow && watchingRowDirty) {
          watchingRowDirty = false;
          if (active) {
            active._ru_list_rev = listDataRev;
            active._ru_tl_rev = timelineDataRev;
          }
          if (typeof updateAllPendingCardsInPlace === 'function') updateAllPendingCardsInPlace();
          return;
        }
        var useStartMode = startModeDirty && getStartMode() !== 'ask';
        var hadSettings = settingsDirty;
        var hadStartMode = startModeDirty;
        var hadWatching = watchingRowDirty;
        settingsDirty = false;
        startModeDirty = false;
        if (includeWatchingRow) watchingRowDirty = false;
        var targetMode = useStartMode
          ? getStartMode()
          : ((active && active.ru_mode) ? active.ru_mode : currentMode);
        setTimeout(function () {
          if (isBlockingOverlayActive()) {
            if (hadSettings) settingsDirty = true;
            if (hadStartMode) startModeDirty = true;
            if (includeWatchingRow && hadWatching) watchingRowDirty = true;
            return;
          }
          var curAct = getActiveAct();
          if (curAct && curAct.component !== 'main') {
            if (hadSettings) settingsDirty = true;
            if (hadStartMode) startModeDirty = true;
            if (includeWatchingRow && hadWatching) watchingRowDirty = true;
            return;
          }
          lastDirtyReloadAt = Date.now();
          stopDirtyHomeWatcher();
          if (typeof clearBoolCache === 'function') clearBoolCache();
          reloadMain(targetMode, false);
        }, 260);
      }
    } catch (e) {
      logWarn('applyDirtySettings', e);
    }
  }

  function syncActiveScreenRevision() {
    try {
      if (isBlockingOverlayActive()) return;
      var active = getActiveAct();
      if (!active) return;

      if (active.component === 'main') {
        var actListRev = Number(active._ru_list_rev || 0);
        var actTlRev = Number(active._ru_tl_rev || 0);
        if (settingsDirty || startModeDirty || watchingRowDirty || (actListRev > 0 && actListRev !== listDataRev)) {
          watchingRowDirty = true;
          applyDirtySettings(true);
          return;
        }
        if (actTlRev > 0 && actTlRev !== timelineDataRev) {
          patchVisibleTimelineBadges();
        }
        return;
      }

      if (active.component === 'category_full' && active.source === PLUGIN_ID) {
        var gridListRev = Number(active._ru_list_rev || 0);
        var gridTlRev = Number(active._ru_tl_rev || 0);
        if (settingsDirty || watchingRowDirty || (gridListRev > 0 && gridListRev !== listDataRev)) {
          watchingRowDirty = true;
          applyDirtySettings(true);
          return;
        }
        if (gridTlRev > 0 && gridTlRev !== timelineDataRev) {
          patchVisibleTimelineBadges();
        }
      }
    } catch (e) {
      logWarn('syncActiveScreenRevision', e);
    }
  }

  var ensureMainRetryTimer = null;

  function ensureCustomMainIfNeeded(opts) {
    try {
      var isKidsNow = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
      var sm = isKidsNow ? 'kids_home' : getStartMode();
      var forceProfileRefresh = !!(opts && opts.forceProfileRefresh);
      if (!isKidsNow && (sm === 'ask' || (sm === 'standard' && !forceProfileRefresh))) return true;

      var active = getActiveAct();
      if (active && active.component && active.component !== 'main') return true;

      var isForeignMain = !!(active && active.component === 'main' && !active.ru_mode);
      if (!isForeignMain && !forceProfileRefresh) {
        if (lastRenderedMode === sm) return true;
        if (!isKidsNow && active && active.ru_mode) return true;
        if (!isKidsNow && lastRenderedMode && lastRenderedMode !== 'standard') return true;
      }

      var now = Date.now();
      if (!forceProfileRefresh && (now - lastAutoReloadAt < 2500 || now - lastReloadMainAt < 2500)) {
        return (lastReloadMainMode === sm && !isForeignMain);
      }

      if (!isBlockingOverlayActive({ allowLoading: true }) && (!active || active.component === 'main')) {
        lastAutoReloadAt = now;
        var targetRestoreMode = (isForeignMain && !forceProfileRefresh && !isKidsNow && isValidConcreteMode(currentMode) && currentMode !== 'standard')
          ? currentMode
          : sm;
        reloadMain(targetRestoreMode, false);
        return true;
      }
      return false;
    } catch (e) {
      logWarn('ensureCustomMainIfNeeded', e);
      return true;
    }
  }

  function scheduleEnsureCustomMainRetries(opts) {
    try {
      if (ensureMainRetryTimer) {
        clearTimeout(ensureMainRetryTimer);
        ensureMainRetryTimer = null;
      }
      var o = opts || {};
      var initialDelay = (typeof o.initialDelayMs === 'number' && o.initialDelayMs >= 0) ? o.initialDelayMs : 180;
      var maxAttempts = (typeof o.maxAttempts === 'number' && o.maxAttempts > 0) ? o.maxAttempts : 12;
      var stepMs = (typeof o.stepMs === 'number' && o.stepMs >= 100) ? o.stepMs : 500;
      var attempt = 0;

      function runAttempt() {
        ensureMainRetryTimer = null;
        attempt += 1;
        var done = ensureCustomMainIfNeeded(o);
        if (!done && attempt < maxAttempts) {
          ensureMainRetryTimer = setTimeout(runAttempt, stepMs);
        }
      }

      ensureMainRetryTimer = setTimeout(runAttempt, initialDelay);
    } catch (e) {
      logWarn('scheduleEnsureCustomMainRetries', e);
    }
  }

  function patchMainScreen() {
    try {
      if (!window.Lampa || !Lampa.Api || !Lampa.Api.sources || !Lampa.Api.sources.tmdb) return;
      var tmdb = Lampa.Api.sources.tmdb;
      if (tmdb._ruMainPatchedVer && tmdb._ruMainPatchedVer >= PLUGIN_VER_NUM) {
        if (Lampa.Api.sources.cub && (!Lampa.Api.sources.cub._ruMainPatchedVer || Lampa.Api.sources.cub._ruMainPatchedVer < PLUGIN_VER_NUM)) {
          var cubOrigLate = Lampa.Api.sources.cub._ruMainOriginal || Lampa.Api.sources.cub.main;
          Lampa.Api.sources.cub._ruMainOriginal = cubOrigLate;
          Lampa.Api.sources.cub._ruMainPatched = true;
          Lampa.Api.sources.cub._ruMainPatchedVer = PLUGIN_VER_NUM;
          Lampa.Api.sources.cub.main = function (params, oncomplite, onerror) {
            var isKidsLate = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
            var smLate = isKidsLate ? 'kids_home' : getStartMode();
            if (!isKidsLate && smLate === 'standard' && (!params || !params.ru_mode || params.ru_mode === 'standard')) {
              return cubOrigLate.call(this, params, oncomplite, onerror);
            }
            return tmdb.main.call(tmdb, params, oncomplite, onerror);
          };
        }
        return;
      }
      if (!tmdb._ruMainOriginal) tmdb._ruMainOriginal = tmdb.main;
      tmdb._ruMainPatched = true;
      tmdb._ruMainPatchedVer = PLUGIN_VER_NUM;

      var originalMain = tmdb._ruMainOriginal;
      tmdb.main = function (params, oncomplite, onerror) {
        registerCustomApiSource();
        var active = getActiveAct();

        var explicitMode = pendingMode || (params && params.ru_mode) || (active && active.ru_mode);
        pendingMode = null;

        var isKidsActive = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
        var startMode = isKidsActive ? 'kids_home' : getStartMode();
        var mode = isKidsActive
          ? ((explicitMode && (explicitMode === 'kids_home' || String(explicitMode).indexOf('all_cartoons') === 0 || explicitMode === 'ru_soviet_kids')) ? explicitMode : 'kids_home')
          : (explicitMode || (startMode === 'ask' ? currentMode : startMode));
        if (params && typeof params === 'object' && !params.ru_mode) {
          params.ru_mode = mode;
        }
        if (active && active.component === 'main') {
          if (!active.ru_mode) active.ru_mode = mode;
          active._ru_list_rev = listDataRev;
          active._ru_tl_rev = timelineDataRev;
        }

        var wrappedComplite = function () {
          if (!mainFirstReadyAt) mainFirstReadyAt = Date.now();
          if (typeof oncomplite === 'function') return oncomplite.apply(this, arguments);
        };

        if (mode === 'standard' && typeof originalMain === 'function') {
          resetQueuesForNewScreen();
          lastRenderedMode = 'standard';
          return originalMain.call(this, params, wrappedComplite, onerror);
        }

        var gen = resetQueuesForNewScreen();
        lastRenderedMode = mode;
        var parts;
        if (mode === 'kids_home') parts = buildPartsForKidsHome(typeof getActiveKidsAge === 'function' ? getActiveKidsAge() : '7_12', gen);
        else if (mode === 'combo') parts = buildPartsForCombo('default', gen);
        else if (mode.indexOf('combo_') === 0) {
          var presetId = mode.slice('combo_'.length);
          parts = buildPartsForCombo(presetId, gen);
        } else if (mode === 'all_movies') parts = buildPartsForCombinedMedia('movies', 'main', gen);
        else if (mode === 'all_movies_genres') parts = buildPartsForCombinedMedia('movies', 'genres', gen);
        else if (mode === 'all_tv') parts = buildPartsForCombinedMedia('tv', 'main', gen);
        else if (mode === 'all_tv_genres') parts = buildPartsForCombinedMedia('tv', 'genres', gen);
        else if (mode === 'all_cartoons') parts = buildPartsForCartoons('all', gen);
        else if (mode === 'all_cartoons_movie') parts = buildPartsForCartoons('movie', gen);
        else if (mode === 'all_cartoons_tv') parts = buildPartsForCartoons('tv', gen);
        else if (mode === 'ru_soviet_kids') parts = buildPartsForCartoons('soviet_kids', gen);
        else if (mode === 'anime_action') parts = buildPartsForAnimeAction(gen);
        else if (mode === 'east_asia') parts = buildPartsForEastAsia(gen);
        else if (mode === 'ru_movies') parts = buildPartsForScope('ru', 'movies', gen);
        else if (mode === 'ru_tv') parts = buildPartsForScope('ru', 'tv', gen);
        else if (mode === 'ru_cartoons') parts = buildPartsForScope('ru', 'cartoons', gen);
        else if (mode === 'ru_soviet') parts = buildPartsForScope('ru', 'soviet', gen);
        else if (mode === 'world') parts = buildPartsForScope('world', 'main', gen);
        else if (mode === 'world_movies') parts = buildPartsForScope('world', 'movies', gen);
        else if (mode === 'world_tv') parts = buildPartsForScope('world', 'tv', gen);
        else if (mode === 'world_cartoons') parts = buildPartsForScope('world', 'cartoons', gen);
        else if (mode === 'world_classic') parts = buildPartsForScope('world', 'classic', gen);
        else if (mode === 'tr') parts = buildPartsForScope('tr', 'main', gen);
        else if (mode === 'tr_tv') parts = buildPartsForScope('tr', 'tv', gen);
        else if (mode === 'tr_movies') parts = buildPartsForScope('tr', 'movies', gen);
        else if (mode === 'kr') parts = buildPartsForScope('kr', 'main', gen);
        else if (mode === 'kr_movies') parts = buildPartsForScope('kr', 'movies', gen);
        else if (mode === 'kr_tv') parts = buildPartsForScope('kr', 'tv', gen);
        else if (mode === 'in') parts = buildPartsForScope('in', 'main', gen);
        else if (mode === 'in_movies') parts = buildPartsForScope('in', 'movies', gen);
        else if (mode === 'in_regions') parts = buildPartsForScope('in', 'regions', gen);
        else if (mode === 'in_tv') parts = buildPartsForScope('in', 'tv', gen);
        else if (mode === 'anime') parts = buildPartsForScope('anime', 'main', gen);
        else if (mode === 'anime_tv') parts = buildPartsForScope('anime', 'tv', gen);
        else if (mode === 'anime_movies') parts = buildPartsForScope('anime', 'movies', gen);
        else if (mode === 'shows') parts = buildPartsForScope('shows', 'main', gen);
        else if (mode === 'shows_genres') parts = buildPartsForScope('shows', 'genres', gen);
        else if (mode === 'ru') parts = buildPartsForScope('ru', 'main', gen);
        else {
          logWarn('tmdb.main.unknownMode', mode);
          parts = buildPartsForScope('ru', 'main', gen);
        }

        parts = applyCustomCategoryLayout(mode, parts, gen);
        // Защита от бесконечных часов Lampa: убираем любые null/не-функции и гарантируем вызов call() по таймауту 12 сек для каждого ряда
        var safeParts = [];
        if (Array.isArray(parts)) {
          for (var pi = 0; pi < parts.length; pi++) {
            if (typeof parts[pi] !== 'function') continue;
            (function (origPart) {
              safeParts.push(function (call) {
                var settledPart = false;
                var safeCall = function (payload) {
                  if (settledPart) return;
                  settledPart = true;
                  clearTimeout(partGuard);
                  try { if (typeof call === 'function') call(payload || { results: [] }); } catch (eCall) {}
                };
                var partGuard = setTimeout(function () {
                  safeCall({ results: [] });
                }, 12000);
                try {
                  origPart(safeCall);
                } catch (ePart) {
                  logWarn('tmdb.main.part', ePart);
                  safeCall({ results: [] });
                }
              });
            })(parts[pi]);
          }
        }
        parts = safeParts;
        if (!parts.length) {
          wrappedComplite([]);
          return;
        }
        Lampa.Api.partNext(parts, parts.length, wrappedComplite, onerror);
      };
      // Страхуем cub.main (источник по умолчанию в Lampa), чтобы возврат на Главную никогда не сбрасывал витрину Торшера
      if (Lampa.Api.sources.cub && typeof Lampa.Api.sources.cub.main === 'function') {
        var cubSrc = Lampa.Api.sources.cub;
        if (!cubSrc._ruMainOriginal) cubSrc._ruMainOriginal = cubSrc.main;
        cubSrc._ruMainPatched = true;
        cubSrc._ruMainPatchedVer = PLUGIN_VER_NUM;
        var cubOrig = cubSrc._ruMainOriginal;
        cubSrc.main = function (params, oncomplite, onerror) {
          var isKidsCub = (typeof isActiveProfileKids === 'function' && isActiveProfileKids());
          var smCub = isKidsCub ? 'kids_home' : getStartMode();
          if (!isKidsCub && smCub === 'standard' && (!params || !params.ru_mode || params.ru_mode === 'standard')) {
            return cubOrig.call(this, params, oncomplite, onerror);
          }
          return tmdb.main.call(tmdb, params, oncomplite, onerror);
        };
      }
    } catch (e) {
      logWarn('patchMainScreen', e);
    }
  }

  function patchActivityPushForWatching() {
    try {
      if (!window.Lampa || !Lampa.Activity || typeof Lampa.Activity.push !== 'function') return;
      wrapLampaApi(Lampa.Activity, 'push', 'activity_watching_intercept', function (origPush) {
        return function (params) {
        try {
          if (
            params &&
            params.component === 'full' &&
            !params._ru_force_full &&
            params.card &&
            (params.card._ru_watching_row || params.card._ru_favorite_row)
          ) {
            var isWatchCard = !!params.card._ru_watching_row;
            var clickMode = String(Lampa.Storage.get(PLUGIN_ID + '_watching_click_mode', 'instant') || 'instant');
            if (isWatchCard && clickMode === 'instant') {
              var ongClick = getOngoingNewEpisodeState(params.card);
              if (ongClick && ongClick.hasNew) {
                noty('Торшер: ' + ongClick.label + ' — ищу обновлённый торрент…');
                runBestTorrentSearch(params.card, ongClick.season, 'watch', {
                  minEpisode: ongClick.nextEp,
                  autoPlayEpisodeNum: ongClick.nextEp,
                  autoPlaySeason: ongClick.season,
                  sidePreview: true
                });
                return;
              }
              var stProgEarly = typeof resolveWatchingCardProgress === 'function' ? resolveWatchingCardProgress(params.card) : null;
              var nextSeasonGoal = (isCardTv(params.card) && stProgEarly && stProgEarly.season > 1) ? Number(stProgEarly.season) : 0;
              var devEntry = typeof getDeviceLocalTorrentForCard === 'function' ? getDeviceLocalTorrentForCard(params.card) : null;
              var syncedTor = params.card._ru_torrent;
              var activeSavedTor = (devEntry && devEntry.torrent) ? devEntry.torrent : syncedTor;

              // Если сериал перешёл на следующий сезон (например, 1-й досмотрен -> S02E01), а сохранённая раздача содержит только старый сезон —
              // автоматически подбираем лучший торрент именно для нового сезона!
              if (
                nextSeasonGoal > 1 &&
                activeSavedTor &&
                typeof doesTorrentMissTargetSeason === 'function' &&
                doesTorrentMissTargetSeason(activeSavedTor, params.card, nextSeasonGoal) &&
                typeof runBestTorrentSearch === 'function'
              ) {
                noty('🆕 Сезон ' + nextSeasonGoal + ': подбираю лучший торрент...');
                runBestTorrentSearch(params.card, nextSeasonGoal, 'play', {
                  autoPlayEpisode: true,
                  autoPlaySeason: nextSeasonGoal,
                  autoPlayEpisodeNum: (stProgEarly && stProgEarly.episode) || 1
                });
                return;
              }

              var devMatches = !!(
                devEntry &&
                devEntry.torrent &&
                (
                  devEntry.bestAvailable ||
                  devEntry.userApproved ||
                  typeof doesTorrentMatchDevicePreset !== 'function' ||
                  doesTorrentMatchDevicePreset(devEntry.torrent, params.card)
                )
              );
              if (devEntry && devEntry.torrent && devMatches) {
                if (openSavedTorrent(devEntry.torrent, params.card, { autoPlayEpisode: true, autoMatched: true, skipDeviceCache: true })) {
                  return;
                }
              }
              var syncedMatchesDevice = !!(
                syncedTor &&
                (typeof doesTorrentMatchDevicePreset !== 'function' || doesTorrentMatchDevicePreset(syncedTor, params.card))
              );
              if (syncedTor && syncedMatchesDevice && !devEntry) {
                if (openSavedTorrent(syncedTor, params.card, { autoPlayEpisode: true, autoMatched: true })) {
                  return;
                }
              }
              var mismatchTor = (devEntry && devEntry.torrent) ? devEntry.torrent : syncedTor;
              var stProg = typeof resolveWatchingCardProgress === 'function' ? resolveWatchingCardProgress(params.card) : null;
              var reqSeason = isCardTv(params.card) ? ((stProg && stProg.season) || Number(mismatchTor && mismatchTor._season) || 1) : 0;
              var reqEp = isCardTv(params.card) ? ((stProg && stProg.episode) || 0) : 0;

              // Если сохранённый торрент (с другого устройства или выбранный вручную) не совпадает с пресетом этого устройства —
              // предлагаем выбор: подобрать лучший под это устройство или запустить текущий.
              if (mismatchTor && window.Lampa && Lampa.Select && typeof Lampa.Select.show === 'function' && typeof runBestTorrentSearch === 'function') {
                var savedBadge = typeof extractQualityBadgeFromTorrent === 'function' ? extractQualityBadgeFromTorrent(mismatchTor, params.card) : null;
                var savedQLabel = (savedBadge && savedBadge.text) ? savedBadge.text : 'другое качество';
                var devCfgNow = typeof getBestTorrentConfig === 'function' ? getBestTorrentConfig() : { resolution: '1080', dvMode: 'exclude' };
                var targetQLabel = devCfgNow.resolution === '2160'
                  ? (devCfgNow.dvMode === 'prefer' ? '4K · DV' : '4K')
                  : (devCfgNow.resolution ? (devCfgNow.resolution + 'p') : 'авто');
                var cardRef = params.card;
                Lampa.Select.show({
                  title: 'Качество торрента отличается (' + savedQLabel + ')',
                  _ru_custom_select: true,
                  items: [
                    { title: '🎯 Подобрать лучший под это устройство (' + targetQLabel + ')', subtitle: 'Найти и запустить торрент по настройкам этого устройства', act: 'best' },
                    { title: '▶ Запустить сохранённый (' + savedQLabel + ')', subtitle: 'Открыть торрент без переподбора', act: 'keep' }
                  ],
                  onSelect: function (sel) {
                    if (!sel) return;
                    if (typeof closeSelectOnly === 'function') closeSelectOnly();
                    if (sel.act === 'best') {
                      if (typeof pauseWatchingQualityPrefetch === 'function') pauseWatchingQualityPrefetch();
                      setTimeout(function () {
                        runBestTorrentSearch(cardRef, reqSeason, 'watch', {
                          autoPlayEpisodeNum: reqEp,
                          autoPlaySeason: reqSeason,
                          sidePreview: false
                        });
                      }, 180);
                    } else if (sel.act === 'keep') {
                      if (typeof saveDeviceLocalTorrentForCard === 'function') {
                        saveDeviceLocalTorrentForCard(cardRef, mismatchTor, { userApproved: true });
                      }
                      setTimeout(function () {
                        openSavedTorrent(mismatchTor, cardRef, { autoPlayEpisode: true, skipDeviceCache: true });
                      }, 180);
                    }
                  },
                  onBack: function () { backToController('content'); }
                });
                return;
              }
              if (typeof runBestTorrentSearch === 'function') {
                noty('Торшер: подбираю качество под это устройство…');
                runBestTorrentSearch(params.card, reqSeason, 'watch', {
                  autoPlayEpisodeNum: reqEp,
                  autoPlaySeason: reqSeason,
                  sidePreview: false
                });
                return;
              }
            }
            openWatchingCardMenu(params.card, isWatchCard ? 'watching' : 'favorites');
            return;
          }
        } catch (err) {
          logWarn('activityPushIntercept', err);
        }
          return origPush.apply(this, arguments);
        };
      }, {
        _origProp: '_ruWatchingOriginal',
        _ruWatchingPatched: true,
        _ruWatchingPatchedVer: PLUGIN_VER_NUM
      });
    } catch (e) {
      logWarn('patchActivityPushForWatching', e);
    }
  }

  function openOtherStartModesPicker(shouldRemember, fallbackMode) {
    try {
      var items = [
        { title: 'Все фильмы', mode: 'all_movies' },
        { title: 'Все сериалы', mode: 'all_tv' },
        { title: 'Мультфильмы', mode: 'all_cartoons' },
        { title: 'Турецкое', mode: 'tr' },
        { title: 'Корейское', mode: 'kr' },
        { title: 'Индийское', mode: 'in' },
        { title: 'Японское аниме', mode: 'anime' },
        { title: 'ТВ-шоу (РФ)', mode: 'shows' }
      ];
      for (var p = 0; p < COMBO_PRESETS.length; p++) {
        items.push({ title: 'Пресет: ' + COMBO_PRESETS[p].title, mode: COMBO_PRESETS[p].mode });
      }

      if (window.Lampa && Lampa.Select && typeof Lampa.Select.show === 'function') {
        Lampa.Select.show({
          title: 'Другие варианты главной',
          _ru_custom_select: true,
          items: items,
          onSelect: function (a) {
            if (!a || !a.mode) return;
            var pickedMode = a.mode;
            var pickedTitle = getTitleForMode(pickedMode);
            function commitOtherMode(saveAsDefault) {
              setLastModalMode(pickedMode);
              if (saveAsDefault && isValidConcreteMode(pickedMode)) {
                try {
                  Lampa.Storage.set(PLUGIN_ID + '_start_mode', pickedMode);
                  markSettingsUpdated();
                  if ((typeof isLocalHomePerDevice !== 'function' || !isLocalHomePerDevice()) && typeof scheduleSyncPush === 'function') {
                    scheduleSyncPush('start_mode', 1200);
                  }
                  noty('✅ Главная сохранена: ' + pickedTitle);
                } catch (e) {}
              }
              var needReload = lastRenderedMode !== pickedMode;
              currentMode = pickedMode;
              backToController('content');
              if (needReload) reloadMain(pickedMode, false);
              setTimeout(addLeftMenuButtons, 200);
            }
            if (isValidConcreteMode(pickedMode)) {
              Lampa.Select.show({
                title: 'Открыть «' + pickedTitle + '» — сохранить и больше не спрашивать?',
                _ru_custom_select: true,
                items: [
                  { title: '✅ Сохранить и больше не спрашивать', subtitle: 'Всегда открывать «' + pickedTitle + '» при запуске', save: true, selected: true },
                  { title: '▶ Только на этот раз (спрашивать снова)', subtitle: 'При следующем запуске снова показать выбор', save: false }
                ],
                onSelect: function (c) {
                  if (!c) return;
                  commitOtherMode(!!c.save);
                },
                onBack: function () {
                  openOtherStartModesPicker(false, fallbackMode);
                }
              });
            } else {
              commitOtherMode(false);
            }
          },
          onBack: function () {
            // Выбор не сделан — start_mode остаётся прежним ('ask'), на следующем запуске окно снова появится
            backToController('content');
          }
        });
      }
    } catch (e) {
      logWarn('openOtherStartModesPicker', e);
      backToController('content');
    }
  }

  function scheduleStartupModeModal(minDelayMs) {
    try {
      if (getStartMode() !== 'ask') return;
      if (isModalOpen || sessionModalShown) return;
      if (startupModeTimer) { clearTimeout(startupModeTimer); startupModeTimer = null; }
      var startedWaitAt = Date.now();
      var minWait = typeof minDelayMs === 'number' ? minDelayMs : 500;
      var maxWait = Math.max(2600, minWait + 1600);

      function tryOpen() {
        startupModeTimer = null;
        if (getStartMode() !== 'ask' || isModalOpen || sessionModalShown) return;
        var elapsed = Date.now() - startedWaitAt;
        var mainSettled = mainFirstReadyAt > 0 && (Date.now() - mainFirstReadyAt >= 450);
        if ((mainSettled && elapsed >= minWait) || elapsed >= maxWait) {
          showModeModal();
        } else {
          startupModeTimer = setTimeout(tryOpen, 150);
        }
      }

      startupModeTimer = setTimeout(tryOpen, Math.min(minWait, 250));
    } catch (e) {
      logWarn('scheduleStartupModeModal', e);
    }
  }

