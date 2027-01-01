  // === ВЫНЕСЕННЫЙ СЕТЕВОЙ МОДУЛЬ: ОБЛАЧНЫЙ TORRSERVER + РЕЕСТР УСТРОЙСТВ (torsher-net.js) ===
  function readLocalTorrServerConfig() {
    try {
      return {
        url: String(Lampa.Storage.get('torrserver_url', '') || '').trim(),
        url_two: String(Lampa.Storage.get('torrserver_url_two', '') || '').trim(),
        use_link: (String(Lampa.Storage.get('torrserver_use_link', 'one') || 'one') === 'two') ? 'two' : 'one',
        auth: !!Lampa.Storage.get('torrserver_auth', false),
        login: String(Lampa.Storage.get('torrserver_login', '') || '').trim(),
        password: String(Lampa.Storage.get('torrserver_password', '') || '')
      };
    } catch (e) {
      return { url: '', url_two: '', use_link: 'one', auth: false, login: '', password: '' };
    }
  }

  function applyLocalTorrServerConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    try {
      Lampa.Storage.set('torrserver_url', String(cfg.url || '').trim());
      Lampa.Storage.set('torrserver_url_two', String(cfg.url_two || '').trim());
      Lampa.Storage.set('torrserver_use_link', (String(cfg.use_link || 'one') === 'two') ? 'two' : 'one');
      Lampa.Storage.set('torrserver_auth', !!cfg.auth);
      Lampa.Storage.set('torrserver_login', String(cfg.login || '').trim());
      Lampa.Storage.set('torrserver_password', String(cfg.password || ''));
      return true;
    } catch (e) {
      logWarn('applyLocalTorrServerConfig', e);
      return false;
    }
  }

  function getLinkedTorrServerProfileId() {
    try { return String(Lampa.Storage.get(PLUGIN_ID + '_ts_linked_profile_id', '') || '').trim(); } catch (e) { return ''; }
  }

  function setLinkedTorrServerProfileId(id, updatedAt, skipDeviceSync) {
    var cleanId = String(id || '').trim();
    try {
      Lampa.Storage.set(PLUGIN_ID + '_ts_linked_profile_id', cleanId);
      Lampa.Storage.set(PLUGIN_ID + '_ts_linked_updated_at', String(Number(updatedAt || 0) || 0));
    } catch (e) {}
    if (!skipDeviceSync && typeof syncCurrentDeviceConfigToServer === 'function') {
      try { syncCurrentDeviceConfigToServer(null, { linkedTsProfileId: cleanId }); } catch (eDs) {}
    }
  }

  function formatTorrServerProfileSubtitle(p, linkedId) {
    var cfg = (p && p.config) || {};
    var parts = [];
    if (linkedId && p && p.id === linkedId) parts.push('🔗 Привязан к этому устройству');
    parts.push(cfg.use_link === 'two' ? 'Активен: Доп.' : 'Активен: Основной');
    if (cfg.url && cfg.url_two) parts.push('2 адреса');
    else if (cfg.url || cfg.url_two) parts.push('1 адрес');
    if (cfg.auth) parts.push('🔒 Авторизация');
    if (p && Array.isArray(p.linkedDevices) && p.linkedDevices.length) {
      var dNames = p.linkedDevices.slice(0, 3).map(function (d) { return (d.icon ? d.icon + ' ' : '') + (d.name || ''); });
      if (p.linkedDevices.length > 3) dNames.push('+' + (p.linkedDevices.length - 3));
      parts.push('Устр.: ' + dNames.join(', '));
    }
    return parts.join(' • ');
  }

  function fetchCloudTorrServerProfiles(cb) {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    if (!acc || !getEffectiveServerUrl(acc) || !String(acc.token || acc.key || '').trim()) {
      if (typeof cb === 'function') cb('not_connected', []);
      return;
    }
    if (typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('unavailable', []);
      return;
    }
    friendsApiRequest('GET', '/api/torrserver/profiles', null, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok) {
        if (typeof cb === 'function') cb(status === 404 ? 'upgrade_server' : 'error', []);
        return;
      }
      if (typeof cb === 'function') cb(null, Array.isArray(data.profiles) ? data.profiles : []);
    }, acc);
  }

  function saveCloudTorrServerProfile(payload, cb) {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    if (!acc || !getEffectiveServerUrl(acc) || !String(acc.token || acc.key || '').trim() || typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('not_connected', null);
      return;
    }
    friendsApiRequest('POST', '/api/torrserver/profiles', payload, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok) {
        if (typeof cb === 'function') cb((data && data.error) || 'error', null);
        return;
      }
      if (typeof cb === 'function') cb(null, data);
    }, acc);
  }

  function deleteCloudTorrServerProfile(id, cb) {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    if (!acc || !getEffectiveServerUrl(acc) || !String(acc.token || acc.key || '').trim() || typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('not_connected', null);
      return;
    }
    friendsApiRequest('POST', '/api/torrserver/profiles/delete', { id: id }, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok) {
        if (typeof cb === 'function') cb('error', null);
        return;
      }
      if (typeof cb === 'function') cb(null, data);
    }, acc);
  }

  var lastLinkedTsSyncAt = 0;
  function syncLinkedTorrServerProfileIfNeeded() {
    var linkedId = getLinkedTorrServerProfileId();
    if (!linkedId) return;
    if (Date.now() - lastLinkedTsSyncAt < 30000) return;
    lastLinkedTsSyncAt = Date.now();
    var localUpdatedAt = 0;
    try { localUpdatedAt = Number(Lampa.Storage.get(PLUGIN_ID + '_ts_linked_updated_at', '0')) || 0; } catch (e) {}
    fetchCloudTorrServerProfiles(function (err, list) {
      if (err || !Array.isArray(list) || !list.length) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id === linkedId) {
          var remTs = Number(list[i].updatedAt || 0) || 0;
          if (remTs > localUpdatedAt && list[i].config) {
            applyLocalTorrServerConfig(list[i].config);
            setLinkedTorrServerProfileId(linkedId, remTs);
          }
          break;
        }
      }
    });
  }

  function openCloudTorrServerMenu(onBackCb) {
    if (!window.Lampa || !Lampa.Select) return;
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    var goBack = function () {
      if (typeof onBackCb === 'function') onBackCb();
      else backToController('settings_component');
    };
    if (!acc || !getEffectiveServerUrl(acc) || !String(acc.token || acc.key || '').trim()) {
      noty('Сначала войдите в сетевой аккаунт Торшера в разделе «Синхронизация»');
      return;
    }
    noty('☁️ Загружаем профили TorrServer с сервера...');
    fetchCloudTorrServerProfiles(function (err, profiles) {
      if (err === 'upgrade_server') {
        noty('Обновите server.js на сервере до v8.15 для облачных профилей TorrServer');
        return;
      }
      if (err) {
        noty('Не удалось загрузить профили TorrServer с сервера');
        return;
      }
      var linkedId = getLinkedTorrServerProfileId();
      var localCfg = readLocalTorrServerConfig();
      var hasLocalUrl = !!(localCfg.url || localCfg.url_two);
      var items = [
        {
          title: '💾 Сохранить текущие настройки TorrServer на сервер',
          subtitle: hasLocalUrl
            ? ('Зашифрует и сохранит настройки из меню TorrServer Lampa (' + (localCfg.use_link === 'two' ? 'Доп.' : 'Основной') + ')')
            : 'Сначала укажите адрес в стандартных настройках TorrServer Lampa',
          action: 'save_new'
        }
      ];
      for (var i = 0; i < profiles.length; i++) {
        var p = profiles[i];
        items.push({
          title: (p.id === linkedId ? '🔗 ' : '☁️ ') + (p.name || 'TorrServer'),
          subtitle: formatTorrServerProfileSubtitle(p, linkedId),
          action: 'pick_profile',
          profile: p
        });
      }
      if (linkedId) {
        items.push({
          title: '🔓 Отвязать это устройство от автообновления TorrServer',
          subtitle: 'Локальные настройки TorrServer останутся, но не будут обновляться с сервера',
          action: 'unlink'
        });
      }

      Lampa.Select.show({
        title: '☁️ Профили TorrServer (' + profiles.length + ')',
        _ru_custom_select: true,
        items: items,
        onSelect: function (sel) {
          if (!sel) return;
          if (sel.action === 'save_new') {
            var cur = readLocalTorrServerConfig();
            if (!cur.url && !cur.url_two) {
              noty('В стандартных настройках TorrServer Lampa не указан адрес');
              return;
            }
            promptTextValue('Название профиля TorrServer (например: Дом LAN, Дача)', '', function (nameVal) {
              var cleanName = String(nameVal || '').trim();
              if (!cleanName) { openCloudTorrServerMenu(onBackCb); return; }
              saveCloudTorrServerProfile({ name: cleanName, config: cur }, function (sErr, sData) {
                if (sErr) {
                  noty('Ошибка сохранения профиля TorrServer');
                } else {
                  if (sData && sData.id) setLinkedTorrServerProfileId(sData.id, Date.now());
                  noty('✅ Профиль TorrServer «' + cleanName + '» сохранён в зашифрованном виде');
                }
                setTimeout(function () { openCloudTorrServerMenu(onBackCb); }, 120);
              });
            });
          } else if (sel.action === 'unlink') {
            setLinkedTorrServerProfileId('', 0);
            noty('Устройство отвязано от облачного профиля TorrServer');
            setTimeout(function () { openCloudTorrServerMenu(onBackCb); }, 80);
          } else if (sel.action === 'pick_profile' && sel.profile) {
            var prof = sel.profile;
            var pCfg = prof.config || {};
            var isLinked = prof.id === linkedId;
            Lampa.Select.show({
              title: '☁️ ' + (prof.name || 'TorrServer'),
              _ru_custom_select: true,
              items: [
                { title: '✅ Применить и привязать к этому устройству', subtitle: 'Запишет в стандартный TorrServer Lampa и будет подтягивать обновления', act: 'apply_link', selected: true },
                { title: '📥 Применить разово (без привязки)', subtitle: 'Запишет адреса, рабочий сервер и авторизацию в TorrServer Lampa', act: 'apply_once' },
                { title: '🔄 Обновить этот профиль с текущего устройства', subtitle: 'Перезапишет профиль на сервере текущими настройками TorrServer Lampa', act: 'overwrite' },
                { title: '🗑 Удалить профиль с сервера', subtitle: 'Удалит только этот профиль из облака', act: 'delete' }
              ],
              onSelect: function (act) {
                if (!act) return;
                if (act.act === 'apply_link' || act.act === 'apply_once') {
                  applyLocalTorrServerConfig(pCfg);
                  if (act.act === 'apply_link') setLinkedTorrServerProfileId(prof.id, prof.updatedAt || Date.now());
                  noty('✅ Настройки TorrServer «' + prof.name + '» применены в Lampa!');
                  setTimeout(function () { openCloudTorrServerMenu(onBackCb); }, 100);
                } else if (act.act === 'overwrite') {
                  var freshCfg = readLocalTorrServerConfig();
                  if (!freshCfg.url && !freshCfg.url_two) {
                    noty('В стандартных настройках TorrServer Lampa нет адреса');
                    return;
                  }
                  saveCloudTorrServerProfile({ id: prof.id, name: prof.name, config: freshCfg }, function (oErr) {
                    if (oErr) noty('Не удалось обновить профиль TorrServer');
                    else {
                      if (isLinked) setLinkedTorrServerProfileId(prof.id, Date.now());
                      noty('✅ Профиль «' + prof.name + '» обновлён на сервере');
                    }
                    setTimeout(function () { openCloudTorrServerMenu(onBackCb); }, 100);
                  });
                } else if (act.act === 'delete') {
                  deleteCloudTorrServerProfile(prof.id, function (dErr) {
                    if (dErr) noty('Не удалось удалить профиль TorrServer');
                    else {
                      if (isLinked) setLinkedTorrServerProfileId('', 0);
                      noty('🗑 Профиль «' + prof.name + '» удалён с сервера');
                    }
                    setTimeout(function () { openCloudTorrServerMenu(onBackCb); }, 100);
                  });
                }
              },
              onBack: function () { openCloudTorrServerMenu(onBackCb); }
            });
          }
        },
        onBack: goBack
      });
    });
  }

  // --- Персональный реестр устройств (v0.99.113 / server.js v8.16) ---
  var DEVICE_TYPE_LIST = [
    { id: 'tv_box', icon: '📺', label: 'ТВ-бокс', desc: 'Android TV / Apple TV / медиаприставка' },
    { id: 'tv', icon: '🖥️', label: 'Телевизор', desc: 'Smart TV (WebOS, Tizen, Android TV)' },
    { id: 'smartphone', icon: '📱', label: 'Смартфон', desc: 'Телефон (Android / iOS)' },
    { id: 'tablet', icon: '📲', label: 'Планшет', desc: 'Планшет (Android / iPad)' },
    { id: 'switch', icon: '🎮', label: 'Nintendo Switch', desc: 'Консоль Nintendo Switch (рекомендуется Lite)' },
    { id: 'pc', icon: '💻', label: 'ПК / Ноутбук', desc: 'Компьютер или браузерная Lampa' },
    { id: 'custom', icon: '⚙️', label: 'Свой вариант', desc: 'Ввести произвольное название устройства' }
  ];

  function getDeviceTypeMeta(type) {
    var k = String(type || '').trim().toLowerCase();
    for (var i = 0; i < DEVICE_TYPE_LIST.length; i++) {
      if (DEVICE_TYPE_LIST[i].id === k) return DEVICE_TYPE_LIST[i];
    }
    return { id: 'custom', icon: '⚙️', label: 'Устройство', desc: '' };
  }

  function computeLocalAutoDeviceNamePreview(existingDevices, type) {
    var meta = getDeviceTypeMeta(type);
    var baseLabel = meta.id === 'custom' ? 'Устройство' : meta.label;
    var list = Array.isArray(existingDevices) ? existingDevices : [];
    var same = list.filter(function (d) { return d && String(d.type || '').toLowerCase() === meta.id; });
    if (same.length === 0) return baseLabel;
    var maxIdx = 0;
    for (var i = 0; i < same.length; i++) {
      var idx = Number(same[i].autoIndex || 0);
      if (!idx) {
        var nm = String(same[i].name || '').trim();
        var m = nm.match(/\s+(\d+)$/);
        if (m) idx = parseInt(m[1], 10) || 0;
      }
      if (idx > maxIdx) maxIdx = idx;
    }
    if (maxIdx < same.length) maxIdx = same.length;
    return baseLabel + ' ' + (maxIdx + 1);
  }

  function getRecommendedPresetForDeviceType(type) {
    var k = String(type || '').trim().toLowerCase();
    if (k === 'switch') {
      return {
        label: 'Lite-режим + 1080p без Dolby Vision (оптимально для Nintendo Switch)',
        liteMode: true,
        qualityRes: '1080',
        qualityDv: 'exclude'
      };
    }
    if (k === 'smartphone' || k === 'tablet') {
      return {
        label: 'Качество 1080p без тяжёлых 4K Remux (экономия памяти и трафика)',
        liteMode: null,
        qualityRes: '1080',
        qualityDv: 'exclude'
      };
    }
    return null;
  }

  function formatRelativeDeviceTime(ts) {
    var t = Number(ts || 0);
    if (!t) return 'недавно';
    var diffMin = Math.max(0, Math.floor((Date.now() - t) / 60000));
    if (diffMin < 1) return 'только что';
    if (diffMin < 60) return diffMin + ' мин назад';
    var diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr + ' ч назад';
    var diffDays = Math.floor(diffHr / 24);
    return diffDays + ' дн назад';
  }

  function collectCurrentDeviceConfig(acc) {
    var cfg = {
      linkedTsProfileId: typeof getLinkedTorrServerProfileId === 'function' ? getLinkedTorrServerProfileId() : '',
      liteMode: typeof getBool === 'function' ? getBool('lite_mode', false) : false,
      localHomePerDevice: typeof getBool === 'function' ? getBool('local_home_per_device', false) : false,
      localStartMode: typeof getStartMode === 'function' ? getStartMode() : '',
      qualityRes: '',
      qualityDv: '',
      keyboardType: '',
      updatedAt: Date.now()
    };
    try {
      if (typeof getBestTorrentConfig === 'function') {
        var bt = getBestTorrentConfig();
        if (bt) {
          if (bt.resolution) cfg.qualityRes = String(bt.resolution);
          if (bt.dvMode) cfg.qualityDv = String(bt.dvMode);
        }
      }
      if (window.Lampa && Lampa.Storage) {
        var kb = String(Lampa.Storage.get('keyboard_type', '') || '').trim();
        if (kb === 'lampa' || kb === 'integrate') cfg.keyboardType = kb;
      }
    } catch (e) {}
    return cfg;
  }

  function applyDeviceConfigFromCloud(acc, deviceConfig, tsProfilesList, skipTsFetch) {
    if (!deviceConfig || typeof deviceConfig !== 'object') return false;
    var appliedCount = 0;
    try {
      if (typeof deviceConfig.liteMode === 'boolean' && typeof setBool === 'function') {
        setBool('lite_mode', deviceConfig.liteMode);
        if (typeof applyLiteModeClass === 'function') applyLiteModeClass();
        appliedCount++;
      }
      if (typeof deviceConfig.localHomePerDevice === 'boolean' && typeof setBool === 'function') {
        setBool('local_home_per_device', deviceConfig.localHomePerDevice);
        appliedCount++;
      }
      if (deviceConfig.localHomePerDevice && deviceConfig.localStartMode && typeof setStartMode === 'function') {
        setStartMode(deviceConfig.localStartMode);
        appliedCount++;
      }
      if (deviceConfig.qualityRes && window.Lampa && Lampa.Storage) {
        Lampa.Storage.set(PLUGIN_ID + '_bt_res', String(deviceConfig.qualityRes));
        appliedCount++;
      }
      if (deviceConfig.qualityDv && window.Lampa && Lampa.Storage) {
        Lampa.Storage.set(PLUGIN_ID + '_bt_dv', String(deviceConfig.qualityDv));
        appliedCount++;
      }
      if ((deviceConfig.keyboardType === 'lampa' || deviceConfig.keyboardType === 'integrate') && window.Lampa && Lampa.Storage) {
        var targetKbType = (typeof isTrueTvPlatformForKeyboard === 'function' && isTrueTvPlatformForKeyboard()) ? 'lampa' : deviceConfig.keyboardType;
        Lampa.Storage.set('keyboard_type', targetKbType);
        appliedCount++;
      }
      var tsId = String(deviceConfig.linkedTsProfileId || '').trim();
      if (tsId) {
        var applyTsObj = function (profiles) {
          if (!Array.isArray(profiles)) return;
          var found = profiles.find(function (p) { return p && p.id === tsId; });
          if (found && found.config && typeof applyLocalTorrServerConfig === 'function') {
            applyLocalTorrServerConfig(found.config);
            if (typeof setLinkedTorrServerProfileId === 'function') {
              setLinkedTorrServerProfileId(found.id, found.updatedAt || Date.now(), true);
            }
          }
        };
        if (Array.isArray(tsProfilesList) && tsProfilesList.length) {
          applyTsObj(tsProfilesList);
          appliedCount++;
        } else if (!skipTsFetch && typeof fetchCloudTorrServerProfiles === 'function') {
          fetchCloudTorrServerProfiles(function (err, list) {
            if (!err && Array.isArray(list)) applyTsObj(list);
          });
          appliedCount++;
        }
      }
    } catch (e) {
      logWarn('applyDeviceConfigFromCloud', e);
    }
    return appliedCount > 0;
  }

  function applyLocalAccountDeviceBinding(acc, dev) {
    if (!acc || !dev || !dev.id) return;
    if (typeof updateAccountRecord === 'function') {
      updateAccountRecord(acc.id, {
        deviceId: dev.id,
        deviceName: dev.name || '',
        deviceType: dev.type || 'custom'
      });
    }
    try {
      if (window.Lampa && Lampa.Storage && dev.type) {
        Lampa.Storage.set(PLUGIN_ID + '_last_hw_type', String(dev.type));
      }
    } catch (e) {}
  }

  function fetchUserDevices(acc, cb) {
    var target = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!target || !getEffectiveServerUrl(target) || !String(target.token || target.key || '').trim()) {
      if (typeof cb === 'function') cb('not_connected', [], null);
      return;
    }
    if (typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('unavailable', [], null);
      return;
    }
    friendsApiRequest('GET', '/api/devices', null, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok) {
        if (typeof cb === 'function') cb(status === 404 ? 'upgrade_server' : 'error', [], null);
        return;
      }
      var list = Array.isArray(data.devices) ? data.devices : [];
      if (target.deviceId) {
        var mine = list.find(function (d) { return d && d.id === target.deviceId; });
        if (mine && (mine.name !== target.deviceName || mine.type !== target.deviceType)) {
          applyLocalAccountDeviceBinding(target, mine);
        }
      }
      if (typeof cb === 'function') cb(null, list, data);
    }, target);
  }

  function registerUserDevice(acc, payload, cb) {
    var target = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!target || typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('unavailable', null);
      return;
    }
    var body = Object.assign({
      appVersion: typeof PLUGIN_VER === 'string' ? PLUGIN_VER : '',
      deviceConfig: collectCurrentDeviceConfig(target)
    }, payload || {});
    friendsApiRequest('POST', '/api/devices/register', body, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok || !data.device) {
        if (typeof cb === 'function') cb(status === 404 ? 'upgrade_server' : 'error', data);
        return;
      }
      applyLocalAccountDeviceBinding(target, data.device);
      if (typeof cb === 'function') cb(null, data.device, data.devices || []);
    }, target);
  }

  function selectUserDevice(acc, deviceId, cb) {
    var target = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!target || !deviceId || typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('unavailable', null);
      return;
    }
    friendsApiRequest('POST', '/api/devices/select', {
      deviceId: deviceId,
      appVersion: typeof PLUGIN_VER === 'string' ? PLUGIN_VER : ''
    }, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok || !data.device) {
        if (typeof cb === 'function') cb('error', data);
        return;
      }
      applyLocalAccountDeviceBinding(target, data.device);
      if (typeof cb === 'function') cb(null, data.device, data.devices || []);
    }, target);
  }

  function updateUserDevice(acc, payload, cb) {
    var target = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!target || typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('unavailable', null);
      return;
    }
    friendsApiRequest('POST', '/api/devices/update', payload || {}, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok) {
        if (typeof cb === 'function') cb('error', data);
        return;
      }
      if (data.device && target.deviceId && data.device.id === target.deviceId) {
        applyLocalAccountDeviceBinding(target, data.device);
      }
      if (typeof cb === 'function') cb(null, data.device, data.devices || []);
    }, target);
  }

  function deleteUserDevice(acc, deviceId, cb) {
    var target = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!target || !deviceId || typeof friendsApiRequest !== 'function') {
      if (typeof cb === 'function') cb('unavailable', null);
      return;
    }
    friendsApiRequest('POST', '/api/devices/delete', { deviceId: deviceId }, function (err, status, data) {
      if (err || status !== 200 || !data || !data.ok) {
        if (typeof cb === 'function') cb('error', data);
        return;
      }
      if (target.deviceId === deviceId && typeof updateAccountRecord === 'function') {
        updateAccountRecord(target.id, { deviceId: '', deviceName: '', deviceType: '' });
      }
      if (typeof cb === 'function') cb(null, data);
    }, target);
  }

  function syncCurrentDeviceConfigToServer(acc, extraPatch, cb) {
    var target = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!target || !target.deviceId) {
      if (typeof cb === 'function') cb('no_device');
      return;
    }
    var cfg = Object.assign(collectCurrentDeviceConfig(target), extraPatch || {});
    updateUserDevice(target, {
      deviceId: target.deviceId,
      linkedTsProfileId: cfg.linkedTsProfileId || '',
      deviceConfig: cfg,
      appVersion: typeof PLUGIN_VER === 'string' ? PLUGIN_VER : ''
    }, cb);
  }

  function openAddNewDeviceFlow(acc, existingDevices, onDone) {
    if (!window.Lampa || !Lampa.Select) {
      if (typeof onDone === 'function') onDone(null);
      return;
    }
    var target = acc || getActiveAccount();
    var lastHwType = '';
    try { lastHwType = String(Lampa.Storage.get(PLUGIN_ID + '_last_hw_type', '') || ''); } catch (e) {}
    var typeItems = DEVICE_TYPE_LIST.slice().sort(function (a, b) {
      if (a.id === lastHwType && b.id !== lastHwType) return -1;
      if (b.id === lastHwType && a.id !== lastHwType) return 1;
      return 0;
    }).map(function (t) {
      var prev = t.id === 'custom' ? 'Ввести своё название' : ('Автоимя: ' + computeLocalAutoDeviceNamePreview(existingDevices, t.id));
      return {
        title: t.icon + ' ' + t.label,
        subtitle: prev + (t.desc ? (' • ' + t.desc) : ''),
        devType: t.id
      };
    });

    function finishRegister(chosenType, customName) {
      var preset = getRecommendedPresetForDeviceType(chosenType);
      var doReg = function (applyPreset) {
        if (applyPreset && preset) {
          if (typeof preset.liteMode === 'boolean' && typeof setBool === 'function') {
            setBool('lite_mode', preset.liteMode);
            if (typeof applyLiteModeClass === 'function') applyLiteModeClass();
          }
          if (preset.qualityRes && window.Lampa && Lampa.Storage) Lampa.Storage.set(PLUGIN_ID + '_bt_res', preset.qualityRes);
          if (preset.qualityDv && window.Lampa && Lampa.Storage) Lampa.Storage.set(PLUGIN_ID + '_bt_dv', preset.qualityDv);
        }
        registerUserDevice(target, { type: chosenType, name: customName || '' }, function (err, dev) {
          if (err === 'upgrade_server') {
            noty('Обновите server.js до v8.16 для списка устройств');
            if (typeof onDone === 'function') onDone(null);
            return;
          }
          if (err || !dev) {
            noty('Не удалось сохранить устройство на сервере');
            if (typeof onDone === 'function') onDone(null);
            return;
          }
          noty('✅ Устройство сохранено: ' + (dev.icon || '📱') + ' ' + dev.name);
          if (typeof onDone === 'function') onDone(dev);
        });
      };

      if (preset) {
        Lampa.Select.show({
          title: 'Рекомендуемый пресет для ' + getDeviceTypeMeta(chosenType).label,
          _ru_custom_select: true,
          items: [
            { title: '✅ Применить пресет', subtitle: preset.label, selected: true, yes: true },
            { title: 'Пропустить', subtitle: 'Оставить текущие локальные настройки качества и интерфейса', yes: false }
          ],
          onSelect: function (ps) { doReg(!!(ps && ps.yes)); },
          onBack: function () { doReg(false); }
        });
      } else {
        doReg(false);
      }
    }

    Lampa.Select.show({
      title: 'Выберите тип этого устройства',
      _ru_custom_select: true,
      items: typeItems,
      onSelect: function (sel) {
        if (!sel) return;
        if (sel.devType === 'custom') {
          promptTextValue('Название устройства (например: Гостиная, Проектор)', '', function (val) {
            var nm = String(val || '').trim();
            if (!nm) { openAddNewDeviceFlow(target, existingDevices, onDone); return; }
            finishRegister('custom', nm);
          });
          return;
        }
        var autoPreview = computeLocalAutoDeviceNamePreview(existingDevices, sel.devType);
        Lampa.Select.show({
          title: getDeviceTypeMeta(sel.devType).icon + ' Название устройства',
          _ru_custom_select: true,
          items: [
            { title: '✅ Оставить «' + autoPreview + '»', subtitle: 'Быстрое подтверждение без ввода с клавиатуры', selected: true, act: 'auto' },
            { title: '✏️ Задать своё название', subtitle: 'Например: Гостиная, Спальня, Дача', act: 'custom' }
          ],
          onSelect: function (nmSel) {
            if (!nmSel) return;
            if (nmSel.act === 'custom') {
              promptTextValue('Своё название устройства', autoPreview, function (val) {
                var clean = String(val || '').trim();
                finishRegister(sel.devType, clean || '');
              });
            } else {
              finishRegister(sel.devType, '');
            }
          },
          onBack: function () { openAddNewDeviceFlow(target, existingDevices, onDone); }
        });
      },
      onBack: function () {
        if (typeof onDone === 'function') onDone(null);
      }
    });
  }

  function openDeviceActionsMenu(acc, dev, allDevices, onBack) {
    if (!window.Lampa || !Lampa.Select || !dev) return;
    var target = acc || getActiveAccount();
    var isCurrent = !!(target && target.deviceId === dev.id);
    var otherWithCfg = (allDevices || []).filter(function (d) { return d && d.id !== dev.id && d.deviceConfig; });
    var items = [];
    if (!isCurrent) {
      items.push({
        title: '✅ Выбрать как это устройство',
        subtitle: dev.deviceConfig ? 'Привяжет эту Lampa к записи и восстановит её локальные настройки' : 'Привяжет текущую сессию к этому устройству',
        act: 'select_current',
        selected: true
      });
      if (dev.deviceConfig) {
        items.push({
          title: '📋 Скопировать настройки с этого устройства сюда',
          subtitle: 'Перенесёт TorrServer, Lite-режим и качество торрентов на текущее устройство',
          act: 'clone_from_this'
        });
      }
    } else {
      items.push({
        title: '☁️ Сохранить настройки этого устройства в облако',
        subtitle: 'Сохранит TorrServer, Lite-режим, качество торрентов и локальную главную',
        act: 'push_cfg',
        selected: true
      });
      if (otherWithCfg.length) {
        items.push({
          title: '📋 Скопировать настройки с другого устройства',
          subtitle: 'Выбрать устройство-донор (' + otherWithCfg.length + ') и перенести его конфиг сюда',
          act: 'clone_pick'
        });
      }
    }
    items.push({ title: '✏️ Переименовать устройство', subtitle: 'Текущее имя: ' + dev.name, act: 'rename' });
    items.push({ title: '🔄 Сменить тип устройства', subtitle: 'Текущий тип: ' + (dev.icon || '') + ' ' + (dev.typeLabel || ''), act: 'change_type' });
    items.push({
      title: '🗑️ Отключить и удалить устройство',
      subtitle: isCurrent ? 'Удалит запись устройства с сервера' : 'Завершит сессию только на этом устройстве',
      act: 'delete'
    });

    Lampa.Select.show({
      title: (dev.icon || '📱') + ' ' + dev.name,
      _ru_custom_select: true,
      items: items,
      onSelect: function (sel) {
        if (!sel) return;
        if (sel.act === 'select_current') {
          selectUserDevice(target, dev.id, function (err, updatedDev) {
            if (err) { noty('Ошибка выбора устройства'); openMyDevicesMenu(target, onBack); return; }
            if (updatedDev && updatedDev.deviceConfig) {
              applyDeviceConfigFromCloud(target, updatedDev.deviceConfig, null, false);
              noty('♻️ Выбрано «' + updatedDev.name + '», локальные настройки восстановлены');
            } else {
              noty('✅ Текущее устройство: ' + dev.name);
            }
            setTimeout(function () { openMyDevicesMenu(target, onBack); }, 100);
          });
        } else if (sel.act === 'clone_from_this') {
          applyDeviceConfigFromCloud(target, dev.deviceConfig, null, false);
          if (target.deviceId) syncCurrentDeviceConfigToServer(target);
          noty('📋 Настройки скопированы с «' + dev.name + '»');
          setTimeout(function () { openMyDevicesMenu(target, onBack); }, 100);
        } else if (sel.act === 'clone_pick') {
          Lampa.Select.show({
            title: 'Скопировать настройки с устройства',
            _ru_custom_select: true,
            items: otherWithCfg.map(function (d) {
              return { title: (d.icon || '📱') + ' ' + d.name, subtitle: 'Обновлено: ' + formatRelativeDeviceTime(d.lastSyncAt || d.createdAt), donor: d };
            }),
            onSelect: function (ds) {
              if (!ds || !ds.donor) return;
              applyDeviceConfigFromCloud(target, ds.donor.deviceConfig, null, false);
              if (target.deviceId) syncCurrentDeviceConfigToServer(target);
              noty('📋 Настройки скопированы с «' + ds.donor.name + '»');
              setTimeout(function () { openMyDevicesMenu(target, onBack); }, 100);
            },
            onBack: function () { openDeviceActionsMenu(target, dev, allDevices, onBack); }
          });
        } else if (sel.act === 'push_cfg') {
          syncCurrentDeviceConfigToServer(target, null, function (err) {
            noty(err ? 'Ошибка сохранения настроек устройства' : '☁️ Настройки устройства сохранены на сервере');
            setTimeout(function () { openMyDevicesMenu(target, onBack); }, 100);
          });
        } else if (sel.act === 'rename') {
          promptTextValue('Новое название устройства', dev.name || '', function (val) {
            var clean = String(val || '').trim();
            if (!clean) { openDeviceActionsMenu(target, dev, allDevices, onBack); return; }
            updateUserDevice(target, { deviceId: dev.id, name: clean }, function (err) {
              noty(err ? 'Ошибка переименования' : ('✅ Переименовано в «' + clean + '»'));
              setTimeout(function () { openMyDevicesMenu(target, onBack); }, 100);
            });
          });
        } else if (sel.act === 'change_type') {
          Lampa.Select.show({
            title: 'Новый тип устройства',
            _ru_custom_select: true,
            items: DEVICE_TYPE_LIST.map(function (t) {
              return { title: t.icon + ' ' + t.label, subtitle: t.desc, devType: t.id, selected: t.id === dev.type };
            }),
            onSelect: function (ts) {
              if (!ts) return;
              updateUserDevice(target, { deviceId: dev.id, type: ts.devType, resetAutoName: !!dev.isAutoName }, function (err, upDev) {
                noty(err ? 'Ошибка смены типа' : ('✅ Тип обновлён: ' + (upDev ? (upDev.icon + ' ' + upDev.name) : ts.devType)));
                setTimeout(function () { openMyDevicesMenu(target, onBack); }, 100);
              });
            },
            onBack: function () { openDeviceActionsMenu(target, dev, allDevices, onBack); }
          });
        } else if (sel.act === 'delete') {
          Lampa.Select.show({
            title: 'Отключить и удалить «' + dev.name + '»?',
            _ru_custom_select: true,
            items: [
              { title: '🗑️ Да, отключить и удалить', subtitle: 'Сессия этого устройства на сервере будет завершена', confirm: true },
              { title: 'Отмена', confirm: false, selected: true }
            ],
            onSelect: function (cf) {
              if (!cf || !cf.confirm) { openDeviceActionsMenu(target, dev, allDevices, onBack); return; }
              deleteUserDevice(target, dev.id, function (err) {
                noty(err ? 'Ошибка удаления устройства' : ('🗑️ Устройство «' + dev.name + '» отключено'));
                setTimeout(function () { openMyDevicesMenu(target, onBack); }, 100);
              });
            },
            onBack: function () { openDeviceActionsMenu(target, dev, allDevices, onBack); }
          });
        }
      },
      onBack: function () { openMyDevicesMenu(target, onBack); }
    });
  }

  function openMyDevicesMenu(acc, onBack) {
    if (!window.Lampa || !Lampa.Select) return;
    var target = acc || getActiveAccount();
    var goBack = function () {
      if (typeof onBack === 'function') onBack();
      else openDevicesAndServerSubmenu(getActiveAccount());
    };
    if (!target || !getEffectiveServerUrl(target) || !String(target.token || target.key || '').trim()) {
      noty('Сначала войдите в сетевой аккаунт Торшера');
      return;
    }
    noty('📱 Загружаем список ваших устройств...');
    fetchUserDevices(target, function (err, devices, meta) {
      if (err === 'upgrade_server') {
        noty('Обновите server.js до v8.16 для управления устройствами');
        return;
      }
      if (err) {
        noty('Не удалось загрузить список устройств с сервера');
        return;
      }
      var items = [
        {
          title: '➕ Добавить / зарегистрировать это устройство',
          subtitle: target.deviceName ? ('Сейчас привязано: ' + target.deviceName + ' — можно создать новую запись') : 'Выбрать тип (ТВ-бокс, смартфон, Switch…) и название',
          action: 'add_new'
        }
      ];
      for (var i = 0; i < devices.length; i++) {
        var d = devices[i];
        var isCur = !!(target.deviceId && d.id === target.deviceId);
        var subParts = [];
        if (isCur) subParts.push('★ Это устройство');
        subParts.push('Активность: ' + formatRelativeDeviceTime(d.lastSyncAt || d.createdAt));
        if (d.appVersion) subParts.push(d.appVersion);
        if (d.deviceConfig && d.deviceConfig.linkedTsProfileId) subParts.push('☁️ TorrServer');
        items.push({
          title: (d.icon || '📱') + ' ' + d.name + (isCur ? ' (текущее)' : ''),
          subtitle: subParts.join(' • '),
          action: 'device',
          device: d
        });
      }
      var lastSyncTitle = (meta && meta.lastSyncDevice && meta.lastSyncDevice.name) ? (' · Последняя синк: ' + meta.lastSyncDevice.name) : '';
      Lampa.Select.show({
        title: '📱 Мои устройства (' + devices.length + ')' + lastSyncTitle,
        _ru_custom_select: true,
        items: items,
        onSelect: function (sel) {
          if (!sel) return;
          if (sel.action === 'add_new') {
            openAddNewDeviceFlow(target, devices, function () {
              setTimeout(function () { openMyDevicesMenu(getActiveAccount(), onBack); }, 100);
            });
          } else if (sel.action === 'device' && sel.device) {
            openDeviceActionsMenu(target, sel.device, devices, onBack);
          }
        },
        onBack: goBack
      });
    });
  }

