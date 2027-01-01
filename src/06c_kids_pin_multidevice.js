  // =========================================================================
  // МОДУЛЬ 06C: ДЕТСКИЕ ПРОФИЛИ (ВАРИАНТ 2), PIN-КОД, АВТОДРУЖБА И МУЛЬТИУСТРОЙСТВА
  // =========================================================================

  var KIDS_AVATAR_GROUPS = [
    { id: 'girls', title: '🧚 Девочкам' },
    { id: 'boys', title: '🦸 Мальчикам' },
    { id: 'pets', title: '🐾 Зверята' }
  ];

  var KIDS_AVATARS = [
    // Девочкам (6)
    { id: 'princess', name: 'Принцесса', emoji: '👸', group: 'girls' },
    { id: 'fairy', name: 'Фея', emoji: '🧚', group: 'girls' },
    { id: 'unicorn', name: 'Единорожка', emoji: '🦄', group: 'girls' },
    { id: 'mermaid', name: 'Русалочка', emoji: '🧜‍♀️', group: 'girls' },
    { id: 'butterfly', name: 'Девочка-Бабочка', emoji: '🦋', group: 'girls' },
    { id: 'cat_princess', name: 'Кошечка с бантиком', emoji: '🎀', group: 'girls' },
    // Мальчикам (8)
    { id: 'hero_spidey', name: 'Человек-паук', emoji: '🕸️', group: 'boys' },
    { id: 'hero_bat', name: 'Бэт-герой', emoji: '🦇', group: 'boys' },
    { id: 'hero_iron', name: 'Железный герой', emoji: '🤖', group: 'boys' },
    { id: 'hero_star', name: 'Капитан-Звезда', emoji: '🦸', group: 'boys' },
    { id: 'hero_flash', name: 'Супер-Молния', emoji: '⚡', group: 'boys' },
    { id: 'hero_hulk', name: 'Силач', emoji: '💪', group: 'boys' },
    { id: 'ninja', name: 'Ниндзя', emoji: '🥷', group: 'boys' },
    { id: 'astro', name: 'Космонавт', emoji: '🚀', group: 'boys' },
    // Зверята (8)
    { id: 'cat', name: 'Котик', emoji: '🐱', group: 'pets' },
    { id: 'dog', name: 'Щенок', emoji: '🐶', group: 'pets' },
    { id: 'bunny', name: 'Зайчик', emoji: '🐰', group: 'pets' },
    { id: 'panda', name: 'Панда', emoji: '🐼', group: 'pets' },
    { id: 'dino', name: 'Динозаврик', emoji: '🦖', group: 'pets' },
    { id: 'fox', name: 'Лисёнок', emoji: '🦊', group: 'pets' },
    { id: 'bear', name: 'Мишка', emoji: '🐻', group: 'pets' },
    { id: 'owl', name: 'Совёнок', emoji: '🦉', group: 'pets' }
  ];

  var KIDS_COLORS = [
    { name: '🟡 Солнечный жёлтый', hex: '#f59e0b' },
    { name: '💛 Лимонный', hex: '#eab308' },
    { name: '🟠 Мандариновый', hex: '#f97316' },
    { name: '🔴 Клубничный', hex: '#ef4444' },
    { name: '🪸 Коралловый', hex: '#fb7185' },
    { name: '🩷 Розовый', hex: '#f472b6' },
    { name: '🌺 Малиновый', hex: '#ec4899' },
    { name: '🔮 Сиреневый', hex: '#c084fc' },
    { name: '🟣 Лавандовый', hex: '#a78bfa' },
    { name: '💜 Фиолетовый', hex: '#8b5cf6' },
    { name: '🌌 Индиго', hex: '#6366f1' },
    { name: '🩵 Небесный', hex: '#38bdf8' },
    { name: '🔵 Лазурный', hex: '#0ea5e9' },
    { name: '🧊 Бирюзовый', hex: '#2dd4bf' },
    { name: '🟢 Мятный', hex: '#34d399' },
    { name: '🍏 Лаймовый', hex: '#84cc16' }
  ];

  function pickDistinctProfileColor(existingList, isKids) {
    var list = Array.isArray(existingList) ? existingList : (typeof getAccountsList === 'function' ? getAccountsList() : []);
    var palette = isKids ? KIDS_COLORS : (typeof ACCOUNT_COLORS !== 'undefined' && Array.isArray(ACCOUNT_COLORS) ? ACCOUNT_COLORS : KIDS_COLORS);
    var used = {};
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a) continue;
      if (a.color) used[String(a.color).toLowerCase()] = true;
      if (a.kidsColor) used[String(a.kidsColor).toLowerCase()] = true;
    }
    for (var j = 0; j < palette.length; j++) {
      var hex = String(palette[j].hex || '').toLowerCase();
      if (hex && !used[hex]) return palette[j].hex;
    }
    return palette[list.length % palette.length].hex;
  }

  function pickDistinctKidsAvatar(existingList) {
    var list = Array.isArray(existingList) ? existingList : (typeof getAccountsList === 'function' ? getAccountsList() : []);
    var used = {};
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].isKids && list[i].kidsAvatar) used[list[i].kidsAvatar] = true;
    }
    for (var j = 0; j < KIDS_AVATARS.length; j++) {
      if (!used[KIDS_AVATARS[j].id]) return KIDS_AVATARS[j].id;
    }
    return KIDS_AVATARS[list.length % KIDS_AVATARS.length].id;
  }

  var KIDS_AGE_LABELS = {
    '0_6': 'Малыши (0–6 лет)',
    '7_12': 'Школьники (7–12 лет)'
  };

  var pinLockoutUntil = 0;
  var pinFailCount = 0;
  var profilePickerOpen = false;
  var pinModalOpen = false;

  // --- Чистый JS SHA-256 (работает и по HTTP в локальной сети, и по HTTPS) ---
  function sha256HexLocal(str) {
    var msg = unescape(encodeURIComponent(String(str || '')));
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bytes = [];
    for (var i = 0; i < msg.length; i++) bytes.push(msg.charCodeAt(i) & 0xff);
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 0x100000000);
    var lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
    bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

    var w = new Array(64);
    for (var offset = 0; offset < bytes.length; offset += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = ((bytes[offset + t * 4] << 24) |
          (bytes[offset + t * 4 + 1] << 16) |
          (bytes[offset + t * 4 + 2] << 8) |
          (bytes[offset + t * 4 + 3])) >>> 0;
      }
      for (var t2 = 16; t2 < 64; t2++) {
        var s0 = ((w[t2 - 15] >>> 7) | (w[t2 - 15] << 25)) ^ ((w[t2 - 15] >>> 18) | (w[t2 - 15] << 14)) ^ (w[t2 - 15] >>> 3);
        var s1 = ((w[t2 - 2] >>> 17) | (w[t2 - 2] << 15)) ^ ((w[t2 - 2] >>> 19) | (w[t2 - 2] << 13)) ^ (w[t2 - 2] >>> 10);
        w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var r = 0; r < 64; r++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + K[r] + w[r]) >>> 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var out = '';
    for (var j = 0; j < 8; j++) {
      var hex = H[j].toString(16);
      while (hex.length < 8) hex = '0' + hex;
      out += hex;
    }
    return out;
  }

  function hashPinForAccount(pinStr, salt) {
    var clean = String(pinStr || '').replace(/\D+/g, '').slice(0, 4);
    if (clean.length !== 4) return '';
    var s = String(salt || 'torsher_pin_v1');
    return 'p1:' + s + ':' + sha256HexLocal(s + ':' + clean);
  }

  function verifyPinHash(pinStr, storedHash) {
    if (!storedHash || typeof storedHash !== 'string') return false;
    var clean = String(pinStr || '').replace(/\D+/g, '').slice(0, 4);
    if (clean.length !== 4) return false;
    var parts = storedHash.split(':');
    if (parts.length === 3 && parts[0] === 'p1') {
      return hashPinForAccount(clean, parts[1]) === storedHash;
    }
    return sha256HexLocal(clean) === storedHash;
  }

  // --- Проверки детского профиля и родительского PIN ---
  function isActiveProfileKids() {
    try {
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      return !!(acc && acc.isKids);
    } catch (e) {
      return false;
    }
  }

  function getActiveKidsAge() {
    try {
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      if (acc && acc.kidsAge === '0_6') return '0_6';
      return '7_12';
    } catch (e) {
      return '7_12';
    }
  }

  function isAccountProtectedByPin(acc) {
    return !!(acc && acc.pinHash && String(acc.pinHash).length >= 8);
  }

  function getPinProtectedAccounts() {
    var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (isAccountProtectedByPin(list[i])) out.push(list[i]);
    }
    return out;
  }

  function hasAnyPinProtectedAccount() {
    return getPinProtectedAccounts().length > 0;
  }

  // --- Анимированные SVG-персонажи для детских профилей (Вариант 2) ---
  function getKidsAvatarSvg(avatarId, colorHex, isMini, animSeed) {
    var id = String(avatarId || 'cat');
    var col = String(colorHex || '#f59e0b');
    var cls = isMini ? 'ru-pet-svg ru-pet-svg--mini' : 'ru-pet-svg';
    var hash = (typeof animSeed === 'number' && !isNaN(animSeed)) ? (animSeed * 37 + 11) : 0;
    var seedStr = id + '|' + col;
    for (var hi = 0; hi < seedStr.length; hi++) hash = ((hash * 31) + seedStr.charCodeAt(hi)) & 0x7fffffff;
    var blinkDurs = [3.7, 4.3, 5.1, 4.7, 3.9, 5.5, 4.1];
    var tailDurs = [2.1, 2.5, 2.9, 2.3, 2.7, 3.1];
    var earsDurs = [3.2, 3.7, 4.3, 3.5, 4.1, 4.6];
    var bDur = blinkDurs[hash % blinkDurs.length];
    var tDur = tailDurs[(hash >> 2) % tailDurs.length];
    var eDur = earsDurs[(hash >> 4) % earsDurs.length];
    var bDel = -(((hash % 39) * 0.13) % bDur).toFixed(2);
    var tDel = -((((hash >> 3) % 27) * 0.11) % tDur).toFixed(2);
    var eDel = -((((hash >> 5) % 33) * 0.12) % eDur).toFixed(2);
    var animStyle = '--ru-blink-dur:' + bDur + 's;--ru-blink-del:' + bDel + 's;--ru-tail-dur:' + tDur + 's;--ru-tail-del:' + tDel + 's;--ru-ears-dur:' + eDur + 's;--ru-ears-del:' + eDel + 's;';
    var cachedAvMod = (typeof getCachedServerModule === 'function') ? getCachedServerModule('avatars_pack') : null;
    var srvKidsTpl = (cachedAvMod && cachedAvMod.data && cachedAvMod.data.kidsSvgBodies && cachedAvMod.data.kidsSvgBodies[id]) || '';
    if (srvKidsTpl) {
      return '<svg class="' + cls + '" style="' + animStyle + '" viewBox="0 0 64 64" width="64" height="64" xmlns="http://www.w3.org/2000/svg">' + srvKidsTpl.split('__COL__').join(col) + '</svg>';
    }
    var body = '';

    // Расширенные 22 детских анимированных SVG хранятся на server.js (/api/avatars/catalog)
    // и кэшируются локально в Lampa.Storage; в локальном ядре остаётся базовый Котик.
    if (false) {
    } else {
      // Котик (cat) по умолчанию
      body =
        '<g class="ru-pet-tail"><path d="M49 52 Q61 48 57 35" fill="none" stroke="' + col + '" stroke-width="4.5" stroke-linecap="round"/></g>' +
        '<g class="ru-pet-ears">' +
          '<polygon points="16,28 19,12 30,22" fill="' + col + '"/>' +
          '<polygon points="19,25 20.5,16 27,22" fill="#fbcfe8"/>' +
          '<polygon points="48,28 45,12 34,22" fill="' + col + '"/>' +
          '<polygon points="45,25 43.5,16 37,22" fill="#fbcfe8"/>' +
        '</g>' +
        '<circle cx="32" cy="36" r="17.5" fill="' + col + '"/>' +
        '<g class="ru-pet-eyes">' +
          '<circle cx="25" cy="34" r="3" fill="#1e293b"/>' +
          '<circle cx="39" cy="34" r="3" fill="#1e293b"/>' +
          '<circle cx="26" cy="33" r="1.1" fill="#ffffff"/>' +
          '<circle cx="40" cy="33" r="1.1" fill="#ffffff"/>' +
        '</g>' +
        '<polygon points="32,38.5 29.5,41 34.5,41" fill="#fb7185"/>' +
        '<path d="M27.5 42.5 Q30 45 32 42.5 Q34 45 36.5 42.5" fill="none" stroke="#1e293b" stroke-width="1.7" stroke-linecap="round"/>' +
        '<line x1="15" y1="38" x2="22" y2="39" stroke="#1e293b" stroke-width="1.3" opacity="0.65"/>' +
        '<line x1="15" y1="42" x2="22" y2="41.5" stroke="#1e293b" stroke-width="1.3" opacity="0.65"/>' +
        '<line x1="49" y1="38" x2="42" y2="39" stroke="#1e293b" stroke-width="1.3" opacity="0.65"/>' +
        '<line x1="49" y1="42" x2="42" y2="41.5" stroke="#1e293b" stroke-width="1.3" opacity="0.65"/>';
    }

    return '<svg class="' + cls + '" style="' + animStyle + '" viewBox="0 0 64 64" width="64" height="64" xmlns="http://www.w3.org/2000/svg">' + body + '</svg>';
  }

  // --- Визуальная витрина выбора иконки/аватара (взрослые + детские, вкладки, тумблер «Очки», пульт + тач) ---
  var avatarShowcaseOpen = false;
  // openAvatarShowcaseModal реализована напрямую в 06e_net_showcase_family.js

  function openPinPadModal(opts) {
    opts = opts || {};
    if (typeof window.$ !== 'function') {
      if (opts.onCancel) opts.onCancel();
      return;
    }
    if (pinModalOpen && $('.ru-pin-overlay').length) return;
    pinModalOpen = true;

    var mode = opts.mode || 'verify'; // 'verify' | 'set' | 'code6'
    var isCode6 = (mode === 'code6');
    var pinLen = isCode6 ? 6 : 4;
    var title = opts.title || (isCode6 ? 'Введите 6-значный код' : (mode === 'set' ? 'Задайте 4-значный PIN-код' : 'Введите PIN-код родителя'));
    var subtitle = opts.subtitle || '';
    var step = 1;
    var firstPin = '';
    var entered = '';
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✕'];
    var focusIdx = 0;
    var prevCtrl = null;
    try {
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') {
        var en = Lampa.Controller.enabled();
        prevCtrl = en && en.name ? en.name : 'content';
      }
    } catch (e) { prevCtrl = 'content'; }

    $('.ru-pin-overlay').remove();
    var dotsHtml = '';
    for (var d = 0; d < pinLen; d++) dotsHtml += '<span></span>';
    var dotsCls = 'ru-pin-dots' + (isCode6 ? ' ru-pin-dots--code' : '');
    var $ov = $(
      '<div class="ru-pin-overlay">' +
        '<div class="ru-pin-box">' +
          '<div class="ru-pin-title">' + escapeHtmlSimple(title) + '</div>' +
          '<div class="ru-pin-sub">' + escapeHtmlSimple(subtitle) + '</div>' +
          '<div class="' + dotsCls + '">' + dotsHtml + '</div>' +
          '<div class="ru-pin-err"></div>' +
          '<div class="ru-pin-grid"></div>' +
        '</div>' +
      '</div>'
    );

    var $grid = $ov.find('.ru-pin-grid');
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      $grid.append('<div class="ru-pin-key selector" data-idx="' + i + '" data-key="' + k + '">' + k + '</div>');
    }
    var hasForgot = (mode === 'verify' && typeof opts.onForgot === 'function');
    if (hasForgot) {
      var $forgot = $('<div class="ru-pin-forgot-btn selector">Забыли PIN?</div>');
      $forgot.on('click hover:enter', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        closePin(true, null);
        setTimeout(function () { opts.onForgot(); }, 80);
      });
      $ov.find('.ru-pin-box').append($forgot);
    }
    $('body').append($ov);

    function renderDots() {
      $ov.find('.ru-pin-dots span').each(function (idx) {
        var filled = idx < entered.length;
        $(this).toggleClass('is-filled', filled);
        if (isCode6) $(this).text(filled ? entered.charAt(idx) : '');
      });
    }

    function setFocus(idx) {
      var maxIdx = hasForgot ? keys.length : (keys.length - 1);
      focusIdx = Math.max(0, Math.min(maxIdx, idx));
      $ov.find('.ru-pin-key, .ru-pin-forgot-btn').removeClass('focus');
      if (hasForgot && focusIdx === keys.length) {
        $ov.find('.ru-pin-forgot-btn').addClass('focus');
      } else {
        $ov.find('.ru-pin-key[data-idx="' + focusIdx + '"]').addClass('focus');
      }
    }

    function showErr(msg) {
      $ov.find('.ru-pin-err').text(msg || '');
    }

    function closePin(cancelled, resultVal) {
      pinModalOpen = false;
      try { $(document).off('keydown.ru_pin'); } catch (e) {}
      $ov.remove();
      try {
        if (typeof restoreSafeLampaController === 'function') {
          restoreSafeLampaController(prevCtrl || 'content');
        } else if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
          Lampa.Controller.toggle(prevCtrl || 'content');
        }
      } catch (e) {}
      if (cancelled) {
        if (typeof opts.onCancel === 'function') opts.onCancel();
      } else if (typeof opts.onSuccess === 'function') {
        opts.onSuccess(resultVal);
      }
    }

    function handleCompletePin() {
      if (isCode6) {
        closePin(false, entered);
        return;
      }
      if (mode === 'set') {
        if (step === 1) {
          firstPin = entered;
          entered = '';
          step = 2;
          $ov.find('.ru-pin-title').text('Повторите PIN-код');
          showErr('');
          renderDots();
          return;
        }
        if (entered !== firstPin) {
          entered = '';
          step = 1;
          firstPin = '';
          $ov.find('.ru-pin-title').text(title);
          showErr('PIN-коды не совпали. Попробуйте снова.');
          renderDots();
          return;
        }
        closePin(false, entered);
        return;
      }

      // Режим проверки
      var now = Date.now();
      if (pinLockoutUntil > now) {
        var left = Math.ceil((pinLockoutUntil - now) / 1000);
        entered = '';
        renderDots();
        showErr('Слишком много попыток. Подождите ' + left + ' сек.');
        return;
      }

      var ok = typeof opts.verifyFn === 'function' ? !!opts.verifyFn(entered) : false;
      if (ok) {
        pinFailCount = 0;
        pinLockoutUntil = 0;
        closePin(false, entered);
      } else {
        pinFailCount += 1;
        entered = '';
        renderDots();
        if (pinFailCount >= 5) {
          pinLockoutUntil = Date.now() + 30000;
          pinFailCount = 0;
          showErr('Неверный PIN 5 раз. Блокировка на 30 сек.');
        } else {
          showErr('Неверный PIN-код (попытка ' + pinFailCount + ' из 5)');
        }
      }
    }

    function pressKey(k) {
      if (k === '✕') {
        closePin(true);
        return;
      }
      if (k === '⌫') {
        entered = entered.slice(0, -1);
        showErr('');
        renderDots();
        return;
      }
      if (/^\d$/.test(k)) {
        var now = Date.now();
        if (mode === 'verify' && pinLockoutUntil > now) {
          var left = Math.ceil((pinLockoutUntil - now) / 1000);
          showErr('Подождите ' + left + ' сек.');
          return;
        }
        if (entered.length < pinLen) {
          entered += k;
          showErr('');
          renderDots();
          if (entered.length === pinLen) setTimeout(handleCompletePin, 120);
        }
      }
    }

    $ov.find('.ru-pin-key').on('click', function (ev) {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      var idx = Number($(this).attr('data-idx')) || 0;
      setFocus(idx);
      pressKey(String($(this).attr('data-key') || ''));
    });

    var lastPinCtrlAt = 0;
    $(document).on('keydown.ru_pin', function (ev) {
      if (!pinModalOpen || !ev) return;
      var kc = ev.keyCode || ev.which || 0;
      var k = String(ev.key || '');
      if (k >= '0' && k <= '9') {
        ev.preventDefault();
        pressKey(k);
        return;
      }
      if (k === 'Backspace' || kc === 8) {
        ev.preventDefault();
        pressKey('⌫');
        return;
      }
      if (k === 'Escape' || k === 'GoBack' || k === 'BrowserBack' || kc === 27 || kc === 4 || kc === 97 || kc === 111 || kc === 461 || kc === 10009) {
        ev.preventDefault();
        closePin(true);
        return;
      }
      var cur = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') ? Lampa.Controller.enabled() : null;
      var cname = cur && cur.name ? String(cur.name).toLowerCase() : '';
      if (cname === 'ru_pin_pad' && kc !== 23) return;
      if (Date.now() - lastPinCtrlAt < 120) return;
      var handled = false;
      if (k === 'ArrowLeft' || kc === 37) {
        if (!(hasForgot && focusIdx === 12)) setFocus((focusIdx % 3 === 0) ? (focusIdx + 2) : (focusIdx - 1));
        handled = true;
      } else if (k === 'ArrowRight' || kc === 39) {
        if (!(hasForgot && focusIdx === 12)) setFocus((focusIdx % 3 === 2) ? (focusIdx - 2) : (focusIdx + 1));
        handled = true;
      } else if (k === 'ArrowUp' || kc === 38) {
        if (hasForgot && focusIdx === 12) setFocus(10);
        else if (hasForgot && focusIdx < 3) setFocus(12);
        else setFocus((focusIdx - 3 + 12) % 12);
        handled = true;
      } else if (k === 'ArrowDown' || kc === 40) {
        if (hasForgot && focusIdx === 12) setFocus(1);
        else if (hasForgot && focusIdx >= 9) setFocus(12);
        else setFocus((focusIdx + 3) % 12);
        handled = true;
      } else if (k === 'Enter' || kc === 13 || kc === 23) {
        if (hasForgot && focusIdx === 12) {
          closePin(true, null);
          setTimeout(function () { opts.onForgot(); }, 80);
        } else {
          pressKey(keys[focusIdx]);
        }
        handled = true;
      }
      if (handled) {
        lastPinCtrlAt = Date.now();
        try { ev.preventDefault(); ev.stopPropagation(); } catch (eEv) {}
        if (cname !== 'ru_pin_pad') {
          try { Lampa.Controller.toggle('ru_pin_pad'); } catch (eRe) {}
        }
      }
    });

    setFocus(0);
    renderDots();

    try {
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.add === 'function') {
        Lampa.Controller.add('ru_pin_pad', {
          toggle: function () { setFocus(focusIdx); },
          left: function () {
            lastPinCtrlAt = Date.now();
            if (hasForgot && focusIdx === 12) return;
            setFocus((focusIdx % 3 === 0) ? (focusIdx + 2) : (focusIdx - 1));
          },
          right: function () {
            lastPinCtrlAt = Date.now();
            if (hasForgot && focusIdx === 12) return;
            setFocus((focusIdx % 3 === 2) ? (focusIdx - 2) : (focusIdx + 1));
          },
          up: function () {
            lastPinCtrlAt = Date.now();
            if (hasForgot && focusIdx === 12) { setFocus(10); return; }
            if (hasForgot && focusIdx < 3) { setFocus(12); return; }
            setFocus((focusIdx - 3 + 12) % 12);
          },
          down: function () {
            lastPinCtrlAt = Date.now();
            if (hasForgot && focusIdx === 12) { setFocus(1); return; }
            if (hasForgot && focusIdx >= 9) { setFocus(12); return; }
            setFocus((focusIdx + 3) % 12);
          },
          enter: function () {
            lastPinCtrlAt = Date.now();
            if (hasForgot && focusIdx === 12) {
              closePin(true, null);
              setTimeout(function () { opts.onForgot(); }, 80);
              return;
            }
            pressKey(keys[focusIdx]);
          },
          back: function () { lastPinCtrlAt = Date.now(); closePin(true); }
        });
        Lampa.Controller.toggle('ru_pin_pad');
      }
    } catch (e) {}
  }

  function requireParentPinIfNeeded(reason, targetAcc, onApproved, onCancel) {
    var protectedList = [];
    if (targetAcc && isAccountProtectedByPin(targetAcc)) {
      protectedList = [targetAcc];
    } else if (reason === 'enter_profile') {
      // Вход в профиль без собственного PIN — свободно
      if (typeof onApproved === 'function') onApproved();
      return;
    } else {
      // Действия из детского профиля или административные действия (добавить/редактировать/удалить/настройки)
      protectedList = getPinProtectedAccounts();
      if (!protectedList.length) {
        if (typeof onApproved === 'function') onApproved();
        return;
      }
    }

    var subText = '';
    if (reason === 'enter_profile' && targetAcc) subText = 'Профиль «' + targetAcc.name + '» защищён PIN-кодом';
    else if (reason === 'settings') subText = 'Вход в настройки из детского профиля';
    else if (reason === 'add_account') subText = 'Добавление нового профиля';
    else if (reason === 'edit_account') subText = 'Изменение настроек профиля';
    else if (reason === 'delete_account') subText = 'Удаление профиля';

    openPinPadModal({
      mode: 'verify',
      title: '🔒 Введите PIN-код',
      subtitle: subText,
      verifyFn: function (pin) {
        for (var i = 0; i < protectedList.length; i++) {
          if (verifyPinHash(pin, protectedList[i].pinHash)) return true;
        }
        return false;
      },
      onSuccess: function () { if (typeof onApproved === 'function') onApproved(); },
      onCancel: function () { if (typeof onCancel === 'function') onCancel(); },
      onForgot: function () {
        openForgotPinRecoveryFlow(protectedList, function () {
          if (typeof onApproved === 'function') onApproved();
        });
      }
    });
  }

  function clearPinOnAccounts(accounts) {
    for (var i = 0; i < accounts.length; i++) {
      var a = accounts[i];
      if (!a || !a.pinHash) continue;
      updateAccountRecord(a.id, { pinHash: '' });
      pushProfileMetaToServer(getAccountsList().filter(function (x) { return x.id === a.id; })[0], { pinHash: '' });
    }
  }

  function openForgotPinRecoveryFlow(protectedList, onRecovered) {
    var adults = Array.isArray(protectedList) && protectedList.length ? protectedList : getPinProtectedAccounts();
    if (!adults.length) {
      if (typeof onRecovered === 'function') onRecovered();
      return;
    }
    var serverAdults = adults.filter(function (a) { return a && getEffectiveServerUrl(a); });

    function runMathChallenge() {
      var a = 12 + Math.floor(Math.random() * 8);
      var b = 4 + Math.floor(Math.random() * 5);
      var c = 7 + Math.floor(Math.random() * 19);
      var expected = String(a * b + c);
      promptTextValue('Родительская проверка для сброса PIN: сколько будет ' + a + ' × ' + b + ' + ' + c + '?', '', function (ans) {
        if (String(ans || '').replace(/\s+/g, '') === expected) {
          clearPinOnAccounts(adults);
          noty('🔓 PIN-код сброшен! При желании задайте новый в настройках');
          if (typeof onRecovered === 'function') onRecovered();
        } else {
          noty('Неверный ответ — PIN не сброшен');
        }
      });
    }

    if (!serverAdults.length || !window.Lampa || !Lampa.Select) {
      runMathChallenge();
      return;
    }

    Lampa.Select.show({
      title: '🔓 Восстановление доступа (сброс PIN)',
      _ru_custom_select: true,
      items: [
        { title: '🔑 Подтвердить ключом синхронизации', subtitle: 'Введите ключ доступа взрослого аккаунта — PIN сбросится', act: 'key' },
        { title: '📺 Подтвердить 6-значным кодом ТВ', subtitle: 'Получите код в админке или на другом устройстве', act: 'tv_code' }
      ],
      onSelect: function (ch) {
        if (!ch) return;
        var sampleAcc = serverAdults[0];
        if (ch.act === 'key') {
          promptTextValue('Введите ключ синхронизации взрослого аккаунта', '', function (rawKey) {
            var k = String(rawKey || '').trim();
            if (k.length < 4) { noty('Ключ слишком короткий'); return; }
            friendsApiRequest('POST', '/api/auth/login-key', { key: k, deviceName: 'PIN Recovery' }, function (err, status, data) {
              if (err || status !== 200 || !data || !data.ok || !data.user) {
                noty('Неверный ключ доступа');
                return;
              }
              if (data.user.isKids) {
                noty('Для сброса PIN нужен ключ взрослого аккаунта');
                return;
              }
              var matched = serverAdults.filter(function (x) {
                return (x.userId && x.userId === data.user.id) || (x.login && x.login === data.user.login) || (x.key && x.key === k);
              });
              clearPinOnAccounts(matched.length ? matched : serverAdults);
              noty('🔓 PIN-код сброшен по ключу!');
              if (typeof onRecovered === 'function') onRecovered();
            }, sampleAcc);
          });
        } else if (ch.act === 'tv_code') {
          promptTextValue('Введите 6-значный код взрослого аккаунта', '', function (rawCode) {
            var c = String(rawCode || '').replace(/\D/g, '');
            if (c.length !== 6) { noty('Нужно ровно 6 цифр'); return; }
            friendsApiRequest('POST', '/api/auth/tv-code-login', { code: c, deviceName: 'PIN Recovery' }, function (err, status, data) {
              if (err || status !== 200 || !data || !data.ok || !data.user) {
                noty('Неверный или истёкший код');
                return;
              }
              if (data.user.isKids) {
                noty('Для сброса PIN нужен код взрослого аккаунта');
                return;
              }
              var matched = serverAdults.filter(function (x) {
                return (x.userId && x.userId === data.user.id) || (x.login && x.login === data.user.login);
              });
              clearPinOnAccounts(matched.length ? matched : serverAdults);
              noty('🔓 PIN-код сброшен по коду!');
              if (typeof onRecovered === 'function') onRecovered();
            }, sampleAcc);
          });
        }
      },
      onBack: function () { backToController('content'); }
    });
  }

  function maybeOfferAdultPinSetup(onDone) {
    try {
      if (hasAnyPinProtectedAccount()) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
      var adults = list.filter(function (a) { return a && !a.isKids; });
      if (!adults.length || !window.Lampa || !Lampa.Select) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      var targetAdult = adults[0];
      Lampa.Select.show({
        title: '🔒 Защитить взрослый профиль PIN-кодом?',
        _ru_custom_select: true,
        items: [
          { title: '🔒 Да, задать 4-значный PIN', subtitle: 'Дети не смогут сами переключиться в «' + targetAdult.name + '» и настройки', yes: true },
          { title: '🔓 Не сейчас (без PIN)', subtitle: 'Свободное переключение; PIN всегда можно включить в настройках', yes: false }
        ],
        onSelect: function (sel) {
          if (sel && sel.yes) {
            openPinPadModal({
              mode: 'create',
              title: 'Задайте 4-значный PIN',
              subtitle: 'Для профиля «' + targetAdult.name + '»',
              onSuccess: function (pin) {
                var h = hashPinSimple(pin);
                updateAccountRecord(targetAdult.id, { pinHash: h });
                pushProfileMetaToServer(getAccountsList().filter(function (x) { return x.id === targetAdult.id; })[0], { pinHash: h });
                noty('🔒 PIN-код установлен');
                if (typeof onDone === 'function') onDone();
              },
              onCancel: function () { if (typeof onDone === 'function') onDone(); }
            });
          } else {
            if (typeof onDone === 'function') onDone();
          }
        },
        onBack: function () {
          if (typeof onDone === 'function') onDone();
          else backToController('content');
        }
      });
    } catch (e) {
      if (typeof onDone === 'function') onDone();
    }
  }

  // --- Синхронизация метаданных профиля (isKids, kidsAvatar, pinHash) на сервер v8.1 ---
  function pushProfileMetaToServer(acc, patch, cb) {
    var a = acc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    if (!a) { if (cb) cb(false); return; }
    var srv = typeof getEffectiveServerUrl === 'function' ? getEffectiveServerUrl(a) : '';
    var tok = String((a.token || a.key) || '').trim();
    if (!srv || !tok || typeof httpJsonRequest !== 'function') {
      if (cb) cb(false);
      return;
    }
    var body = Object.assign({
      name: a.name,
      isKids: !!a.isKids,
      kidsAge: a.kidsAge || '7_12',
      avatar: a.avatar || 'torsher',
      kidsAvatar: a.kidsAvatar || 'cat',
      kidsColor: a.kidsColor || '#f59e0b',
      pinHash: a.pinHash || ''
    }, patch || {});
    httpJsonRequest('POST', srv + '/api/auth/profile', tok, body, 6000, function (err, status, data) {
      if (cb) cb(!err && status === 200 && data && data.ok);
    });
  }

  // --- Меню настройки детского профиля и PIN-кода ---
  function openKidsAndPinSettingsMenu(acc) {
    if (!acc || !window.Lampa || !Lampa.Select) return;
    var ageText = KIDS_AGE_LABELS[acc.kidsAge === '0_6' ? '0_6' : '7_12'];
    var avObj = KIDS_AVATARS[0];
    for (var i = 0; i < KIDS_AVATARS.length; i++) {
      if (KIDS_AVATARS[i].id === (acc.kidsAvatar || 'cat')) { avObj = KIDS_AVATARS[i]; break; }
    }
    var items = [
      {
        title: (acc.isKids ? '✅ Детский профиль: ВКЛ' : '⬜ Детский профиль: ВЫКЛ'),
        subtitle: acc.isKids ? 'Детский главный экран, упрощённое меню, анимированный питомец' : 'Включить детский режим и главный экран для этого профиля',
        action: 'toggle_kids'
      }
    ];
    if (acc.isKids) {
      items.push({ title: 'Возрастная группа: ' + ageText, subtitle: 'Определяет наполнение детского главного экрана', action: 'kids_age' });
      items.push({ title: 'Персонаж: ' + avObj.emoji + ' ' + avObj.name, subtitle: 'Анимированная иконка в шапке и при выборе профиля', action: 'kids_avatar' });
      items.push({ title: 'Цвет персонажа', subtitle: acc.kidsColor || '#f59e0b', action: 'kids_color' });
    }
    items.push({
      title: acc.pinHash ? '🔒 PIN-код: Установлен (изменить)' : '🔓 Установить 4-значный PIN-код',
      subtitle: acc.pinHash ? 'Защищает вход в этот профиль и настройки' : 'Защитит взрослый профиль от случайного входа ребёнка',
      action: 'set_pin'
    });
    if (acc.pinHash) {
      items.push({ title: '🗑 Удалить PIN-код', subtitle: 'Снять защиту PIN-кодом с этого профиля', action: 'clear_pin' });
    }

    Lampa.Select.show({
      title: 'Детский профиль и PIN: ' + acc.name,
      items: items,
      onSelect: function (a) {
        if (!a) return;
        var reloadSelf = function () {
          var fresh = getAccountsList().filter(function (x) { return x.id === acc.id; })[0] || acc;
          openKidsAndPinSettingsMenu(fresh);
        };
        if (a.action === 'toggle_kids') {
          var nextKids = !acc.isKids;
          var patch = {
            isKids: nextKids,
            kidsAge: acc.kidsAge || '7_12',
            kidsAvatar: acc.kidsAvatar || pickDistinctKidsAvatar(getAccountsList()),
            kidsColor: acc.kidsColor || pickDistinctProfileColor(getAccountsList(), true)
          };
          updateAccountRecord(acc.id, patch);
          pushProfileMetaToServer(getAccountsList().filter(function (x) { return x.id === acc.id; })[0], patch);
          updateHeaderAccountIcon();
          if (typeof addLeftMenuButtons === 'function') addLeftMenuButtons();
          if (getActiveAccount().id === acc.id) {
            var nextMode = nextKids ? 'kids_home' : getTargetStartMode();
            currentMode = nextMode;
            reloadMain(nextMode, false);
          }
          noty(nextKids ? '🧸 Профиль переведён в детский режим' : 'Профиль переведён в обычный режим');
          reloadSelf();
        } else if (a.action === 'kids_age') {
          Lampa.Select.show({
            title: 'Возрастная группа',
            items: [
              { title: '👶 Малыши (0–6 лет)', subtitle: 'Только мультфильмы, мультсериалы и советские мультики', val: '0_6', selected: acc.kidsAge === '0_6' },
              { title: '🎒 Школьники (7–12 лет)', subtitle: 'Мультфильмы + семейное кино, сказки, приключения', val: '7_12', selected: acc.kidsAge !== '0_6' }
            ],
            onSelect: function (c) {
              if (!c) return;
              updateAccountRecord(acc.id, { kidsAge: c.val });
              pushProfileMetaToServer(getAccountsList().filter(function (x) { return x.id === acc.id; })[0], { kidsAge: c.val });
              if (getActiveAccount().id === acc.id && isActiveProfileKids()) reloadMain('kids_home', false);
              reloadSelf();
            },
            onBack: reloadSelf
          });
        } else if (a.action === 'kids_avatar') {
          openAvatarShowcaseModal(getAccountById(acc.id) || acc, reloadSelf);
        } else if (a.action === 'kids_color') {
          Lampa.Select.show({
            title: 'Цвет питомца',
            items: KIDS_COLORS.map(function (cl) {
              return { title: cl.name, val: cl.hex, selected: cl.hex === (acc.kidsColor || '#f59e0b') };
            }),
            onSelect: function (c) {
              if (!c) return;
              updateAccountRecord(acc.id, { color: c.val, kidsColor: c.val });
              pushProfileMetaToServer(getAccountsList().filter(function (x) { return x.id === acc.id; })[0], { kidsColor: c.val });
              updateHeaderAccountIcon();
              reloadSelf();
            },
            onBack: reloadSelf
          });
        } else if (a.action === 'set_pin') {
          openPinPadModal({
            mode: 'set',
            title: 'Задайте 4-значный PIN-код',
            subtitle: 'Для профиля «' + acc.name + '»',
            onSuccess: function (pin) {
              var salt = 's' + Date.now().toString(36);
              var h = hashPinForAccount(pin, salt);
              updateAccountRecord(acc.id, { pinHash: h });
              pushProfileMetaToServer(getAccountsList().filter(function (x) { return x.id === acc.id; })[0], { pinHash: h });
              noty('🔒 PIN-код сохранён');
              reloadSelf();
            },
            onCancel: reloadSelf
          });
        } else if (a.action === 'clear_pin') {
          updateAccountRecord(acc.id, { pinHash: '' });
          pushProfileMetaToServer(getAccountsList().filter(function (x) { return x.id === acc.id; })[0], { pinHash: '' });
          noty('🔓 PIN-код удалён');
          reloadSelf();
        }
      },
      onBack: function () { openEditAccountMenu(acc); }
    });
  }

  // --- Полноэкранное окно выбора профиля «Кто смотрит?» (Вариант 2) ---
  function openProfilePickerOverlay(onDone, opts) {
    var isForced = !!(opts && opts.force);
    var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
    if (list.length < 2 || typeof window.$ !== 'function') {
      if (typeof onDone === 'function') onDone();
      return;
    }
    // Не перекрываем активный контроллер ввода текста (переименование профиля),
    // но НЕ проверяем .simple-keyboard.offsetWidth — на Android TV клавиатура всегда смонтирована в DOM!
    if (!isForced) {
      try {
        var curCtrl = window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
        var curName = curCtrl && curCtrl.name ? String(curCtrl.name).toLowerCase() : '';
        if (curName === 'input') {
          if (typeof onDone === 'function') onDone();
          return;
        }
      } catch (eKb) {}
    }
    if (!isForced && profilePickerOpen && $('.ru-picker-overlay').length) return;
    profilePickerOpen = true;

    var active = getActiveAccount();
    var focusIdx = 0;
    for (var i = 0; i < list.length; i++) {
      if (active && list[i].id === active.id) { focusIdx = i; break; }
    }

    $('.ru-picker-overlay').remove();
    var cardsHtml = '';
    for (var j = 0; j < list.length; j++) {
      var acc = list[j];
      var isKids = !!acc.isKids;
      var hasPin = isAccountProtectedByPin(acc);
      var avHtml = isKids
        ? getKidsAvatarSvg(acc.kidsAvatar || 'cat', acc.kidsColor || '#f59e0b', false, j)
        : ('<div class="ru-picker-adult-ico" style="color:' + escapeHtmlSimple(acc.color || '#f5c518') + '">' + (typeof getAdultAvatarSvg === 'function' ? getAdultAvatarSvg(acc.avatar || 'torsher', acc.color || '#f5c518', false) : getTorsherAccountIconSvg(acc.color || '#f5c518')) + '</div>');
      var badge = isKids
        ? '<div class="ru-picker-badge ru-picker-badge--kids">🧸 Детский</div>'
        : (hasPin ? '<div class="ru-picker-badge ru-picker-badge--pin">🔒 PIN</div>' : '');
      // Без класса .selector, чтобы нативный тач-фокус app.min.js не падал после закрытия оверлея
      var cardCls = 'ru-picker-card' + (isKids ? ' is-kids' : ' is-adult');
      var cardStyle = isKids
        ? (' style="--ru-pet-accent:' + escapeHtmlSimple(acc.kidsColor || '#f59e0b') + '"')
        : '';
      cardsHtml +=
        '<div class="' + cardCls + '" data-idx="' + j + '"' + cardStyle + '>' +
          '<div class="ru-picker-avatar">' + avHtml + '</div>' +
          '<div class="ru-picker-name">' + escapeHtmlSimple(acc.name || 'Профиль') + '</div>' +
          badge +
        '</div>';
    }

    // Кнопка отключения перенесена только в Настройки -> Профили и синхронизация,
    // чтобы на ТВ нельзя было случайно отключить «Кто смотрит?» нажатием Вниз + ОК.
    var $ov = $(
      '<div class="ru-picker-overlay">' +
        '<div class="ru-picker-inner">' +
          '<div class="ru-picker-heading">Кто смотрит?</div>' +
          '<div class="ru-picker-grid">' + cardsHtml + '</div>' +
          '<div class="ru-picker-hint">Выберите профиль · Назад — остаться в текущем</div>' +
        '</div>' +
      '</div>'
    );
    $('body').append($ov);

    var picked = false;
    var pickerFocusTimer = null;
    var lastPickerCtrlAt = 0;
    var lastPickerCtrlAct = '';

    function isPickerOverlayVisibleNow() {
      return !!(profilePickerOpen && !picked && $ov && $ov.length && (!$ov[0] || !$ov[0].style || $ov[0].style.display !== 'none') && !pinModalOpen);
    }

    function setFocus(idx) {
      focusIdx = (idx + list.length) % list.length;
      $ov.find('.ru-picker-card').removeClass('focus');
      $ov.find('.ru-picker-card[data-idx="' + focusIdx + '"]').addClass('focus');
    }

    function closeOverlayOnly(cb) {
      profilePickerOpen = false;
      if (pickerFocusTimer) {
        clearInterval(pickerFocusTimer);
        pickerFocusTimer = null;
      }
      try { $(document).off('keydown.ru_picker'); } catch (eOff) {}
      setTimeout(function () {
        try { $ov.remove(); } catch (eRm) {}
        try {
          if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
            Lampa.Controller.toggle('content');
          }
        } catch (eCt) {}
        if (typeof cb === 'function') {
          try { cb(); } catch (eCb) { logWarn('profilePickerCb', eCb); }
        }
      }, 0);
    }

    function finishPicker() {
      if (picked) return;
      picked = true;
      closeOverlayOnly(onDone);
    }



    function selectProfile(idx) {
      if (picked) return;
      try {
        var target = list[idx];
        if (!target) { finishPicker(); return; }

        var isDifferent = !active || target.id !== active.id;
        var runActualSwitch = function () {
          picked = true;
          closeOverlayOnly(function () {
            if (isDifferent) {
              switchAccount(target.id, {
                force: true,
                skipPinCheck: true,
                skipReload: !!onDone,
                skipSync: !!onDone && getStartMode() === 'ask'
              });
            }
            if (typeof onDone === 'function') onDone(isDifferent);
          });
        };

        var proceedSwitch = function () {
          if (target.isKids) {
            picked = true;
            var $card = $ov.find('.ru-picker-card[data-idx="' + idx + '"]');
            $card.addClass('is-celebrating');
            $ov.find('.ru-picker-heading').html('✨ Привет, ' + escapeHtmlSimple(target.name) + '! ✨');
            setTimeout(function () {
              closeOverlayOnly(function () {
                if (isDifferent) {
                  switchAccount(target.id, {
                    force: true,
                    skipPinCheck: true,
                    skipReload: !!onDone,
                    skipSync: !!onDone && getStartMode() === 'ask'
                  });
                }
                if (typeof onDone === 'function') onDone(isDifferent);
              });
            }, 520);
          } else {
            runActualSwitch();
          }
        };

        if (!target.isKids && isAccountProtectedByPin(target)) {
          $ov.hide();
          requireParentPinIfNeeded('enter_profile', target, function () {
            proceedSwitch();
          }, function () {
            $ov.show();
            try { Lampa.Controller.toggle('ru_profile_picker'); } catch (e) {}
          });
        } else {
          proceedSwitch();
        }
      } catch (eSel) {
        logWarn('selectProfile', eSel);
        finishPicker();
      }
    }

    $ov.find('.ru-picker-card').on('click', function (ev) {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      var idx = Number($(this).attr('data-idx')) || 0;
      setFocus(idx);
      selectProfile(idx);
    });

    setFocus(focusIdx);

    function enforcePickerController() {
      try {
        if (!isPickerOverlayVisibleNow()) return;
        if (!window.Lampa || !Lampa.Controller || typeof Lampa.Controller.toggle !== 'function') return;
        var cur = typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
        var cname = cur && cur.name ? String(cur.name).toLowerCase() : '';
        if (cname !== 'ru_profile_picker' && cname !== 'ru_pin_pad' && cname !== 'select' && cname !== 'input') {
          Lampa.Controller.toggle('ru_profile_picker');
        }
      } catch (eEnf) {}
    }

    // Резервный перехватчик пульта для Android TV (если контроллер Lampa был перехвачен или пульт шлёт keyCode 23/4)
    try { $(document).off('keydown.ru_picker'); } catch (eOff0) {}
    $(document).on('keydown.ru_picker', function (ev) {
      if (!isPickerOverlayVisibleNow() || !ev) return;
      var kc = ev.keyCode || ev.which || 0;
      var k = String(ev.key || '');
      var cur = (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') ? Lampa.Controller.enabled() : null;
      var cname = cur && cur.name ? String(cur.name).toLowerCase() : '';
      var ctrlActive = cname === 'ru_profile_picker';
      // Если контроллер Lampa уже активен — доверяем ему, кроме Android TV DPAD_CENTER (23) и BACK (4)
      if (ctrlActive && kc !== 23 && kc !== 4 && kc !== 97 && kc !== 111) return;

      var actName = '';
      if (k === 'ArrowLeft' || kc === 37 || k === 'ArrowUp' || kc === 38) actName = 'prev';
      else if (k === 'ArrowRight' || kc === 39 || k === 'ArrowDown' || kc === 40) actName = 'next';
      else if (k === 'Enter' || kc === 13 || kc === 23) actName = 'enter';
      else if (k === 'Escape' || k === 'GoBack' || k === 'BrowserBack' || kc === 27 || k === 'Backspace' || kc === 8 || kc === 4 || kc === 97 || kc === 111 || kc === 461 || kc === 10009) actName = 'back';
      if (!actName) return;
      if (lastPickerCtrlAct === actName && (Date.now() - lastPickerCtrlAt) < 120) return;

      if (actName === 'prev') setFocus(focusIdx - 1);
      else if (actName === 'next') setFocus(focusIdx + 1);
      else if (actName === 'enter') selectProfile(focusIdx);
      else if (actName === 'back') finishPicker();

      lastPickerCtrlAct = actName;
      lastPickerCtrlAt = Date.now();
      try { ev.preventDefault(); ev.stopPropagation(); } catch (eEv) {}
      if (!ctrlActive) enforcePickerController();
    });

    try {
      if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.add === 'function') {
        Lampa.Controller.add('ru_profile_picker', {
          toggle: function () { setFocus(focusIdx); },
          left: function () { lastPickerCtrlAct = 'prev'; lastPickerCtrlAt = Date.now(); setFocus(focusIdx - 1); },
          right: function () { lastPickerCtrlAct = 'next'; lastPickerCtrlAt = Date.now(); setFocus(focusIdx + 1); },
          up: function () { lastPickerCtrlAct = 'prev'; lastPickerCtrlAt = Date.now(); setFocus(focusIdx - 1); },
          down: function () { lastPickerCtrlAct = 'next'; lastPickerCtrlAt = Date.now(); setFocus(focusIdx + 1); },
          enter: function () { lastPickerCtrlAct = 'enter'; lastPickerCtrlAt = Date.now(); selectProfile(focusIdx); },
          back: function () { lastPickerCtrlAct = 'back'; lastPickerCtrlAt = Date.now(); finishPicker(); }
        });
        // Включаем контроллер сразу синхронно + закрепляем после отрисовки и фоновой загрузки главной
        Lampa.Controller.toggle('ru_profile_picker');
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(enforcePickerController);
        }
        setTimeout(enforcePickerController, 100);
        setTimeout(enforcePickerController, 320);
        setTimeout(enforcePickerController, 700);
        pickerFocusTimer = setInterval(function () {
          if (!profilePickerOpen || picked) {
            if (pickerFocusTimer) { clearInterval(pickerFocusTimer); pickerFocusTimer = null; }
            return;
          }
          enforcePickerController();
        }, 350);
      }
    } catch (e) {}
  }

  // --- Автодружба профилей на одном устройстве ---
  // Функции семейной привязки профилей реализованы напрямую в 06e_net_showcase_family.js

  function getDeviceQualityTierKey() {
    try {
      var cfg = typeof getBestTorrentConfig === 'function' ? getBestTorrentConfig() : { resolution: '1080', dvMode: 'exclude' };
      var res = String(cfg.resolution || '1080');
      var dv = (res === '2160' && cfg.dvMode === 'prefer') ? 'dv' : 'nodv';
      return res + '_' + dv;
    } catch (e) {
      return '1080_nodv';
    }
  }

  function getLocalDeviceTorrentsStorageKey() {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    return PLUGIN_ID + '_dev_torrents_' + (acc ? acc.id : 'default');
  }

  function getLocalDeviceTorrentsMap() {
    try {
      var raw = Lampa.Storage.get(getLocalDeviceTorrentsStorageKey(), null);
      return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    } catch (e) {
      return {};
    }
  }

  function saveLocalDeviceTorrentsMap(map) {
    try {
      var keys = Object.keys(map || {});
      if (keys.length > 120) {
        keys.sort(function (a, b) {
          return Number((map[b] && map[b]._ts) || 0) - Number((map[a] && map[a]._ts) || 0);
        });
        var trimmed = {};
        for (var i = 0; i < 100; i++) trimmed[keys[i]] = map[keys[i]];
        map = trimmed;
      }
      Lampa.Storage.set(getLocalDeviceTorrentsStorageKey(), map);
    } catch (e) {}
  }

  function torrentMatchesDeviceTier(torrent) {
    if (!torrent || typeof torrent !== 'object') return false;
    try {
      var cfg = typeof getBestTorrentConfig === 'function' ? getBestTorrentConfig() : null;
      if (!cfg) return true;
      var meta = typeof parseTorrentMeta === 'function' ? parseTorrentMeta(torrent) : null;
      if (!meta) return true;
      var wantRes = Number(cfg.resolution || 1080) || 1080;
      if (wantRes === 2160 && meta.res !== 2160) return false;
      if (wantRes === 1080 && meta.res !== 1080) return false;
      if (wantRes === 720 && meta.res !== 720) return false;
      if (wantRes === 480 && meta.res >= 720) return false;
      if (cfg.dvMode === 'exclude' && meta.isDV) return false;
      if (isBadDvHash(extractTorrentInfoHash(torrent.Hash || torrent.MagnetUri || torrent.Link || ''))) return false;
      return true;
    } catch (e) {
      return true;
    }
  }

  function getEffectiveTorrentForCard(card) {
    if (!card || typeof card !== 'object') return null;
    var ck = typeof getCardKey === 'function' ? getCardKey(card) : '';
    var tier = getDeviceQualityTierKey();

    // 1. Локальная раздача именно этого устройства (только если тир и качество совпадают с текущим пресетом)
    if (ck) {
      var devMap = getLocalDeviceTorrentsMap();
      if (devMap[ck] && devMap[ck].torrent) {
        var dt = devMap[ck].torrent;
        var dtMatches = (!devMap[ck].tier || devMap[ck].tier === tier) && torrentMatchesDeviceTier(dt);
        if (dtMatches && !isBadDvHash(extractTorrentInfoHash(dt.Hash || dt.MagnetUri || dt.Link || ''))) {
          return dt;
        }
      }
    }

    // 2. Облачная раздача для нашего тира качества (например, 2160_nodv для двух 4K ТВ)
    if (card._ru_torrents_by_tier && typeof card._ru_torrents_by_tier === 'object' && card._ru_torrents_by_tier[tier]) {
      var tt = card._ru_torrents_by_tier[tier];
      if (torrentMatchesDeviceTier(tt) && !isBadDvHash(extractTorrentInfoHash(tt.Hash || tt.MagnetUri || tt.Link || ''))) {
        return tt;
      }
    }

    // 3. Fallback на классическое поле _ru_torrent, ТОЛЬКО если оно совместимо с пресетом этого устройства
    if (card._ru_torrent && torrentMatchesDeviceTier(card._ru_torrent)) {
      return card._ru_torrent;
    }

    return null;
  }

  function saveDeviceTorrentForCard(card, torrent) {
    if (!card || !torrent) return;
    var clean = typeof compactTorrent === 'function' ? compactTorrent(torrent) : torrent;
    if (!clean) return;
    var ck = typeof getCardKey === 'function' ? getCardKey(card) : '';
    var tier = getDeviceQualityTierKey();

    if (ck) {
      var devMap = getLocalDeviceTorrentsMap();
      devMap[ck] = { torrent: clean, tier: tier, _ts: Date.now() };
      saveLocalDeviceTorrentsMap(devMap);
    }

    if (!card._ru_torrents_by_tier || typeof card._ru_torrents_by_tier !== 'object') {
      card._ru_torrents_by_tier = {};
    }
    card._ru_torrents_by_tier[tier] = clean;
    card._ru_torrent = clean;
  }

  // --- Мост таймкодов (card_progress) между разными раздачами (720p ↔ 1080p ↔ 4K) ---
  function getCardProgressStorageKey() {
    var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    return PLUGIN_ID + '_card_progress_' + (acc ? acc.id : 'default');
  }

  function getCardProgressMap() {
    try {
      var raw = Lampa.Storage.get(getCardProgressStorageKey(), null);
      return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    } catch (e) {
      return {};
    }
  }

  var CARD_PROGRESS_RECENT_WINDOW_MS = 72 * 60 * 60 * 1000;
  var MAX_CARD_PROGRESS_ITEMS = 400;
  var lastCardProgressWriteAt = 0;

  function saveCardProgressMap(map) {
    try {
      Lampa.Storage.set(getCardProgressStorageKey(), map || {});
      if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
    } catch (e) {}
  }

  function mergeCardProgressMaps(localMap, remoteMap) {
    var out = {};
    function ingest(src) {
      if (!src || typeof src !== 'object') return;
      for (var k in src) {
        if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
        var v = src[k];
        if (!v || typeof v !== 'object') continue;
        var t = Math.max(0, Math.round(Number(v.time) || 0));
        var d = Math.max(0, Math.round(Number(v.duration) || 0));
        var pct = Math.max(0, Math.min(100, Number(v.percent || 0) || 0));
        var ts = Math.max(0, Number(v.updatedAt || 0) || 0);
        if (t <= 0 && pct <= 0) continue;
        var prev = out[k];
        if (!prev) {
          out[k] = {
            time: t,
            duration: d,
            percent: pct,
            season: Number(v.season || 0) || 0,
            episode: Number(v.episode || 0) || 0,
            updatedAt: ts || Date.now()
          };
        } else {
          var curAhead = (t > prev.time + 2) || (Math.abs(t - prev.time) <= 2 && pct > prev.percent);
          var prevAhead = (prev.time > t + 2) || (Math.abs(t - prev.time) <= 2 && prev.percent > pct);
          var tsDiff = Math.abs(ts - prev.updatedAt);
          var maxTs = Math.max(ts, prev.updatedAt);
          if (curAhead) {
            if (ts >= prev.updatedAt || tsDiff <= CARD_PROGRESS_RECENT_WINDOW_MS) {
              out[k] = {
                time: t,
                duration: d || prev.duration,
                percent: pct,
                season: Number(v.season || 0) || prev.season,
                episode: Number(v.episode || 0) || prev.episode,
                updatedAt: maxTs
              };
            }
          } else if (prevAhead) {
            if (ts > prev.updatedAt && tsDiff > CARD_PROGRESS_RECENT_WINDOW_MS) {
              out[k] = {
                time: t,
                duration: d,
                percent: pct,
                season: Number(v.season || 0) || 0,
                episode: Number(v.episode || 0) || 0,
                updatedAt: ts
              };
            } else {
              out[k].updatedAt = maxTs;
            }
          } else if (ts > prev.updatedAt) {
            out[k] = {
              time: t,
              duration: d || prev.duration,
              percent: pct,
              season: Number(v.season || 0) || prev.season,
              episode: Number(v.episode || 0) || prev.episode,
              updatedAt: ts
            };
          }
        }
      }
    }
    ingest(localMap);
    ingest(remoteMap);
    var keys = Object.keys(out);
    if (keys.length <= MAX_CARD_PROGRESS_ITEMS) return out;
    keys.sort(function (a, b) { return (Number(out[b].updatedAt) || 0) - (Number(out[a].updatedAt) || 0); });
    var trimmed = {};
    for (var i = 0; i < MAX_CARD_PROGRESS_ITEMS; i++) trimmed[keys[i]] = out[keys[i]];
    return trimmed;
  }

  function makeCardProgressKey(card, season, episode) {
    if (!card || !card.id) return '';
    var isTv = !!(card.first_air_date || card.number_of_seasons || card.name && !card.title);
    if (isTv && Number(season) > 0 && Number(episode) > 0) {
      return 't:' + card.id + ':s' + Number(season) + 'e' + Number(episode);
    }
    return (isTv ? 't:' : 'm:') + card.id;
  }

  function recordCardProgressBridge(card, time, duration, season, episode, force) {
    try {
      var key = makeCardProgressKey(card, season, episode);
      if (!key) return;
      var t = Math.max(0, Math.round(Number(time) || 0));
      var d = Math.max(0, Math.round(Number(duration) || 0));
      var pct = d > 0 ? Math.round((t / d) * 1000) / 10 : 0;
      if (t < 5 && pct < 1) return;
      var nowTs = Date.now();
      var map = getCardProgressMap();
      var prev = map[key];
      if (prev && typeof prev === 'object') {
        var prevT = Number(prev.time || 0) || 0;
        var prevTs = Number(prev.updatedAt || 0) || 0;
        // Не затираем более дальний прогресс ранним тиком старта в пределах 72 часов
        if (prevT > t + 5 && (nowTs - prevTs) <= CARD_PROGRESS_RECENT_WINDOW_MS) return;
        // Троттлинг записи на каждом тике Lampa.Timeline.update (раз в 10 сек, кроме force=true)
        if (!force && Math.abs(t - prevT) < 5 && (nowTs - lastCardProgressWriteAt) < 10000) return;
      }
      lastCardProgressWriteAt = nowTs;
      map[key] = {
        time: t,
        duration: d || (prev && Number(prev.duration)) || 0,
        percent: pct,
        season: Number(season || 0) || 0,
        episode: Number(episode || 0) || 0,
        updatedAt: nowTs
      };
      saveCardProgressMap(map);
    } catch (e) {}
  }

  function applyCardProgressBridgeBeforePlay(card, torrent, season, episode) {
    try {
      if (!card || !torrent || !window.Lampa || !Lampa.Timeline) return false;
      var key = makeCardProgressKey(card, season, episode);
      if (!key) return false;
      var map = getCardProgressMap();
      var rec = map[key];
      if (!rec || rec.time < 10) return false;
      if (typeof Lampa.Utils !== 'object' || typeof Lampa.Utils.hash !== 'function') return false;
      var hashesToSync = [];
      var isTvC = !!(card.first_air_date || card.number_of_seasons || (card.name && !card.title));
      if (!isTvC) {
        var origM = card.original_title || card.title || card.name || '';
        if (origM) hashesToSync.push(String(Lampa.Utils.hash(origM)));
        if (card.title && card.title !== origM) hashesToSync.push(String(Lampa.Utils.hash(card.title)));
      } else if (Number(season) > 0 && Number(episode) > 0) {
        var origTv = card.original_name || card.original_title || card.name || card.title || '';
        if (origTv) hashesToSync.push(String(Lampa.Utils.hash([Number(season), Number(episode), origTv].join(''))));
      }
      if (torrent && torrent.Title) hashesToSync.push(String(Lampa.Utils.hash(torrent.Title)));
      var fv = Lampa.Storage.get('file_view', {}) || {};
      var changed = false;
      for (var hi = 0; hi < hashesToSync.length; hi++) {
        var hKey = hashesToSync[hi];
        if (!hKey) continue;
        var cur = fv[hKey];
        if (!cur || Number(cur.time || 0) < rec.time - 5) {
          fv[hKey] = {
            hash: hKey,
            time: rec.time,
            duration: rec.duration || (cur && cur.duration) || 0,
            percent: rec.percent || 0
          };
          changed = true;
        }
      }
      if (changed) {
        Lampa.Storage.set('file_view', fv);
        if (typeof invalidateFileViewCache === 'function') invalidateFileViewCache();
        return true;
      }
    } catch (e) {}
    return false;
  }

  // --- Слой 3 защиты от скрытого Dolby Vision: локальный чёрный список раздач ---
  function getBadDvHashes() {
    try {
      var arr = Lampa.Storage.get(PLUGIN_ID + '_bad_dv_hashes', []);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function isBadDvHash(hash) {
    var h = String(hash || '').trim().toLowerCase();
    if (!h) return false;
    return getBadDvHashes().indexOf(h) !== -1;
  }

  function addBadDvHash(hash) {
    var h = String(hash || '').trim().toLowerCase();
    if (!h) return;
    var arr = getBadDvHashes();
    if (arr.indexOf(h) === -1) {
      arr.unshift(h);
      if (arr.length > 200) arr = arr.slice(0, 200);
      try { Lampa.Storage.set(PLUGIN_ID + '_bad_dv_hashes', arr); } catch (e) {}
    }
  }

  function replaceBadDvTorrentForCard(card) {
    if (!card) return;
    var cur = getEffectiveTorrentForCard(card) || card._ru_torrent;
    if (cur) {
      var h = extractTorrentInfoHash(cur.Hash || cur.MagnetUri || cur.Link || '');
      if (h) addBadDvHash(h);
    }
    var ck = typeof getCardKey === 'function' ? getCardKey(card) : '';
    var tier = getDeviceQualityTierKey();
    if (ck) {
      var devMap = getLocalDeviceTorrentsMap();
      delete devMap[ck];
      saveLocalDeviceTorrentsMap(devMap);
    }
    if (card._ru_torrents_by_tier && card._ru_torrents_by_tier[tier]) {
      delete card._ru_torrents_by_tier[tier];
    }
    noty('⚠ Раздача помечена как несовместимый DV — ищем замену...');
    if (typeof launchBestTorrentFlow === 'function') {
      launchBestTorrentFlow(card, 'watch');
    } else if (typeof openCardFullForced === 'function') {
      openCardFullForced(card);
    }
  }

  // --- Вариант 1А: Быстрый мастер создания локального детского профиля (без сервера) ---
  function openCreateLocalKidsWizard(onCreated) {
    function finishCancelled() {
      if (typeof onCreated === 'function') onCreated(null);
      else backToController('content');
    }
    promptTextValue('Имя ребёнка (название профиля)', '', function (name) {
      name = String(name || '').trim();
      if (!name) {
        finishCancelled();
        return;
      }
      setTimeout(function () {
        Lampa.Select.show({
          title: 'Возрастная группа для «' + name + '»',
          _ru_custom_select: true,
          items: [
            { title: '👶 Малыши (0–6 лет)', subtitle: 'Только мультфильмы, мультсериалы и советские мультики', val: '0_6' },
            { title: '🎒 Школьники (7–12 лет)', subtitle: 'Мультфильмы + семейное кино, сказки и доброе аниме', val: '7_12' }
          ],
          onSelect: function (ageSel) {
            if (!ageSel) { finishCancelled(); return; }
            setTimeout(function () {
              Lampa.Select.show({
                title: 'Выберите анимированного питомца',
                _ru_custom_select: true,
                items: KIDS_AVATARS.map(function (av) { return { title: av.emoji + ' ' + av.name, val: av.id }; }),
                onSelect: function (avSel) {
                  if (!avSel) { finishCancelled(); return; }
                  setTimeout(function () {
                    Lampa.Select.show({
                      title: 'Выберите цвет питомца',
                      _ru_custom_select: true,
                      items: KIDS_COLORS.map(function (cl) { return { title: cl.name, val: cl.hex }; }),
                      onSelect: function (colSel) {
                        if (!colSel) { finishCancelled(); return; }
                        var list = getAccountsList();
                        var newAcc = {
                          id: 'acc_' + Date.now(),
                          name: name,
                          server: '',
                          key: '',
                          color: colSel.val,
                          isKids: true,
                          kidsAge: ageSel.val,
                          kidsAvatar: avSel.val,
                          kidsColor: colSel.val,
                          pinHash: '',
                          lastSyncAt: 0,
                          lastSyncStatus: 'local',
                          dirty: false
                        };
                        list.push(newAcc);
                        saveAccountsList(list);
                        switchAccount(newAcc.id, { force: true, skipPinCheck: true, skipReload: !!(typeof onboardingWizardOpen !== 'undefined' && onboardingWizardOpen) });
                        noty('🧸 Детский профиль «' + name + '» создан!');
                        setTimeout(function () {
                          maybeOfferAdultPinSetup(function () {
                            if (typeof onCreated === 'function') onCreated(newAcc);
                          });
                        }, 160);
                      },
                      onBack: finishCancelled
                    });
                  }, 160);
                },
                onBack: finishCancelled
              });
            }, 160);
          },
          onBack: finishCancelled
        });
      }, 160);
    });
  }

  // --- Вариант 2А: Локальные рекомендации между профилями на одном устройстве (гибрид с сервером) ---
  var LOCAL_RECS_STORAGE_KEY = PLUGIN_ID + '_local_recs_v1';

  function getLocalRecsStore() {
    try {
      var raw = Lampa.Storage.get(LOCAL_RECS_STORAGE_KEY, []);
      if (typeof raw === 'string') raw = JSON.parse(raw);
      return Array.isArray(raw) ? raw : [];
    } catch (e) {
      return [];
    }
  }

  function saveLocalRecsStore(arr) {
    try {
      var clean = Array.isArray(arr) ? arr.slice(0, 80) : [];
      Lampa.Storage.set(LOCAL_RECS_STORAGE_KEY, clean);
    } catch (e) {}
  }

  function getLocalRecTargets(activeAcc, serverFriends) {
    var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
    var me = activeAcc || (typeof getActiveAccount === 'function' ? getActiveAccount() : null);
    var srvByLogin = {};
    var srvById = {};
    (serverFriends || []).forEach(function (f) {
      if (f && f.login) srvByLogin[String(f.login).toLowerCase()] = true;
      if (f && f.id) srvById[String(f.id)] = true;
    });
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a || (me && a.id === me.id)) continue;
      if (a.userId && srvById[String(a.userId)]) continue;
      if (a.login && srvByLogin[String(a.login).toLowerCase()]) continue;
      out.push(a);
    }
    return out;
  }

  function sendLocalRecToAccount(toAccId, card, tag, note) {
    if (!toAccId || !card) return false;
    var me = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    var list = typeof getAccountsList === 'function' ? getAccountsList() : [];
    var target = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === toAccId) { target = list[i]; break; }
    }
    if (!target) return false;
    var ck = typeof getCardKey === 'function' ? getCardKey(card) : '';
    var compact = typeof compactCard === 'function' ? compactCard(card, null, false) : card;
    if (!ck || !compact) return false;

    var arr = getLocalRecsStore();
    var rec = {
      id: 'lrec_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      cardKey: ck,
      card: compact,
      title: getCardTitle(compact),
      fromAccId: me ? me.id : 'local',
      fromName: me ? me.name : 'Семья',
      toAccId: target.id,
      toName: target.name || 'Профиль',
      tag: String(tag || ''),
      note: String(note || '').slice(0, 140),
      status: 'new',
      createdAt: Date.now()
    };
    arr.unshift(rec);
    saveLocalRecsStore(arr);
    return true;
  }

  function getLocalRecEntriesForActive() {
    var me = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    if (!me) return [];
    var arr = getLocalRecsStore();
    var byKey = {};
    var order = [];
    for (var i = 0; i < arr.length; i++) {
      var r = arr[i];
      if (!r || r.toAccId !== me.id) continue;
      if (r.status !== 'new' && r.status !== 'saved') continue;
      if (!byKey[r.cardKey]) {
        byKey[r.cardKey] = {
          cardKey: r.cardKey,
          card: r.card,
          hasNew: r.status === 'new',
          isLocal: true,
          recommenders: []
        };
        order.push(r.cardKey);
      } else if (r.status === 'new') {
        byKey[r.cardKey].hasNew = true;
      }
      byKey[r.cardKey].recommenders.push({
        userId: 'local_' + r.fromAccId,
        name: r.fromName || 'Семья',
        tag: r.tag || '',
        note: r.note || '',
        isLocal: true
      });
    }
    return order.map(function (k) { return byKey[k]; });
  }

  function getLocalRecsUnreadForActive() {
    return getLocalRecEntriesForActive().filter(function (e) { return e && e.hasNew; });
  }

  function getLocalRecsSentByActive() {
    var me = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    if (!me) return [];
    var arr = getLocalRecsStore();
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var r = arr[i];
      if (!r || r.fromAccId !== me.id) continue;
      out.push({
        title: r.title || (r.card && (r.card.title || r.card.name)) || 'Фильм',
        to: { name: (r.toName || 'Профиль') + ' (📱)' },
        status: r.status || 'new',
        isLocal: true
      });
    }
    return out;
  }

  function consumeLocalRecForActive(cardKey, action) {
    if (!cardKey) return false;
    var me = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    if (!me) return false;
    var arr = getLocalRecsStore();
    var changed = false;
    var nextStatus = action === 'save' ? 'saved' : (action === 'removed' ? 'removed' : (action || 'dismissed'));
    for (var i = 0; i < arr.length; i++) {
      var r = arr[i];
      if (r && r.toAccId === me.id && r.cardKey === cardKey && (r.status === 'new' || r.status === 'saved')) {
        r.status = nextStatus;
        changed = true;
      }
    }
    if (changed) saveLocalRecsStore(arr);
    return changed;
  }

  // --- Вариант 1А: Мастер первого входа и добавления нового пользователя ---
  function shouldRunFirstOnboarding() {
    try {
      if (getBool('onboarded', false)) return false;
      var accs = typeof getAccountsList === 'function' ? getAccountsList() : [];
      if (accs.length > 1) return false;
      if (accs.length === 1 && (accs[0].key || accs[0].token || accs[0].isKids)) return false;
      // На существующей Lampa локальные списки могут быть непустыми ещё до установки Торшера —
      // пропускаем мастер только если в Торшере уже явно выбран конкретный стартовый режим (не 'ask')
      var hasExplicitStartMode = false;
      try {
        var rawSm = (typeof localStorage !== 'undefined' && localStorage.getItem) ? localStorage.getItem(PLUGIN_ID + '_start_mode') : null;
        hasExplicitStartMode = !!(rawSm && rawSm !== 'ask');
      } catch (eSm) {}
      if (hasExplicitStartMode && (getWatchingList().length || getFavoritesList().length || getWatchedList().length)) return false;
      return true;
    } catch (e) {
      return false;
    }
  }

  function markOnboarded() {
    try { setBool('onboarded', true); } catch (e) {}
  }

  var onboardingWizardOpen = false;
  var _onbState = null;
  var _onbResumeFn = null;

  function resumePausedOnboardingIfAny() {
    try {
      if (onboardingWizardOpen && _onbState && _onbState.paused && typeof _onbResumeFn === 'function') {
        _onbResumeFn();
        return true;
      }
    } catch (eResOnb) {}
    return false;
  }

  function getOnboardingPresetInfo(presetId) {
    var fallback = { id: 'optimal_1080', name: '⭐ Оптимальный 1080p', desc: 'FullHD 1080p без тяжёлого 4K и Dolby Vision — лучший баланс для ТВ и смартфонов' };
    var pid = presetId || (typeof getStr === 'function' ? getStr('best_torrent_preset', 'optimal_1080') : 'optimal_1080');
    if (typeof BEST_TORRENT_PRESETS !== 'undefined' && Array.isArray(BEST_TORRENT_PRESETS) && BEST_TORRENT_PRESETS.length) {
      for (var i = 0; i < BEST_TORRENT_PRESETS.length; i++) {
        if (BEST_TORRENT_PRESETS[i].id === pid) return BEST_TORRENT_PRESETS[i];
      }
      for (var j = 0; j < BEST_TORRENT_PRESETS.length; j++) {
        if (BEST_TORRENT_PRESETS[j].id === 'optimal_1080') return BEST_TORRENT_PRESETS[j];
      }
      return BEST_TORRENT_PRESETS[0];
    }
    return fallback;
  }

  function closeOnboardingOverlay(opts) {
    opts = opts || {};
    onboardingWizardOpen = false;
    try { $(document).off('keydown.ru_onb'); } catch (e0) {}
    try { $('#ru-onboarding-overlay').remove(); } catch (e1) {}
    var st = _onbState;
    _onbState = null;
    _onbResumeFn = null;
    if (!opts.skipBackController) {
      if (typeof isRightSettingsDomOpen === 'function' && isRightSettingsDomOpen() && typeof closeSettingsCompletely === 'function') {
        closeSettingsCompletely();
      }
      backToController('content');
    }
    if (opts.invokeComplete && st && typeof st.onComplete === 'function') {
      try { st.onComplete(); } catch (eCb) {}
    }
  }

  // --- v0.99.78 (Вариант А): Защищённый полноэкранный 3-шаговый мастер первоначальной настройки ---
  // Модульные рендереры шагов мастера первоначальной настройки (Этап 2, v0.99.135)
  function renderOnboardingStepAccount(ctx) {
    var state = ctx.state;
    var $head = ctx.$head;
    var isAddUser = ctx.isAddUser;
    var addOptionItem = ctx.addOptionItem;
    var addFooterBtn = ctx.addFooterBtn;
    var pauseForSubflow = ctx.pauseForSubflow;
    var resumeAtStep = ctx.resumeAtStep;
    var createLocalAdultAndContinue = ctx.createLocalAdultAndContinue;
    var loadOnboardingTsProfiles = ctx.loadOnboardingTsProfiles;
    var markOnboarded = ctx.markOnboarded;
    var closeOnboardingOverlay = ctx.closeOnboardingOverlay;
    var renderStep = ctx.renderStep;
        $head.append($('<div class="ru-onb-title"></div>').text(isAddUser ? 'Новый профиль — Шаг 1 из 3' : 'Добро пожаловать в Торшер!'));
        $head.append($('<div class="ru-onb-sub"></div>').text('Выберите, как создать или подключить профиль на этом устройстве'));

        addOptionItem({
          title: '🚀 Локальный взрослый профиль',
          subtitle: isAddUser ? 'Создать новый автономный профиль (имя, цвет, PIN)' : 'Быстрый старт без сервера и лишних настроек',
          badge: 'Далее →',
          onSelect: function () {
            if (isAddUser) {
              pauseForSubflow(function () {
                promptTextValue('Имя нового профиля', '', function (name) {
                  name = String(name || '').trim();
                  if (!name) {
                    resumeAtStep(1);
                    return;
                  }
                  createLocalAdultAndContinue(name, function (newAcc) {
                    setTimeout(function () {
                      var colItems = ACCOUNT_COLORS.map(function (c) {
                        return { title: c.name, hex: c.hex, selected: c.hex === newAcc.color };
                      });
                      Lampa.Select.show({
                        title: 'Шаг 2: Цвет иконки для «' + newAcc.name + '»',
                        _ru_custom_select: true,
                        items: colItems,
                        onSelect: function (cSel) {
                          if (cSel && cSel.hex) {
                            updateAccountRecord(newAcc.id, { color: cSel.hex });
                            updateHeaderAccountIcon();
                          }
                          setTimeout(function () {
                            Lampa.Select.show({
                              title: 'Шаг 3: Защитить профиль PIN-кодом?',
                              _ru_custom_select: true,
                              items: [
                                { title: '🔓 Без PIN-кода', subtitle: 'Быстрый вход без ввода цифр', pin: false },
                                { title: '🔒 Задать 4-значный PIN-код', subtitle: 'Защита взрослого профиля от детей', pin: true }
                              ],
                              onSelect: function (pSel) {
                                if (pSel && pSel.pin) {
                                  setTimeout(function () {
                                    openPinPadModal({
                                      mode: 'set',
                                      title: 'Задайте 4-значный PIN-код',
                                      subtitle: 'Для профиля «' + newAcc.name + '»',
                                      onSuccess: function (pin) {
                                        updateAccountRecord(newAcc.id, { pinHash: hashPinForAccount(pin, 's' + Date.now().toString(36)) });
                                        noty('🔒 PIN-код сохранён');
                                        resumeAtStep(2);
                                      },
                                      onCancel: function () { resumeAtStep(2); }
                                    });
                                  }, 160);
                                } else {
                                  resumeAtStep(2);
                                }
                              },
                              onBack: function () { resumeAtStep(2); }
                            });
                          }, 160);
                        },
                        onBack: function () { resumeAtStep(2); }
                      });
                    }, 160);
                  });
                });
              });
            } else {
              state.step = 2;
              state.focusIdx = 0;
              renderStep();
            }
          }
        });

        function onExistingAccountSignedIn() {
          var nowAcc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
          if (nowAcc && (nowAcc.token || nowAcc.key)) {
            state.loggedInExistingAccount = true;
            state.homeSetupChoice = 'keep_account';
            var latestStart = typeof getStartMode === 'function' ? getStartMode() : state.selectedStartMode;
            if (latestStart) state.selectedStartMode = latestStart;
            loadOnboardingTsProfiles();
            resumeAtStep(2);
          } else {
            // Не перескакиваем на выбор качества торрентов, если вход не завершился успешно
            resumeAtStep(1);
          }
        }

        addOptionItem({
          title: '📺 Войти по 6-значному ТВ-коду',
          subtitle: 'Быстрый вход на телевизоре по коду с телефона или админки',
          badge: 'Синхр.',
          onSelect: function () {
            pauseForSubflow(function () {
              if (isAddUser) {
                createLocalAdultAndContinue('Сетевой профиль', function (acc) {
                  if (typeof openTvCodeLoginFlow === 'function') {
                    openTvCodeLoginFlow(acc, onExistingAccountSignedIn);
                  } else {
                    onExistingAccountSignedIn();
                  }
                });
              } else if (typeof openTvCodeLoginFlow === 'function') {
                openTvCodeLoginFlow(getActiveAccount(), onExistingAccountSignedIn);
              } else {
                onExistingAccountSignedIn();
              }
            });
          }
        });

        addOptionItem({
          title: '🔑 Сетевой профиль (вход по ключу)',
          subtitle: 'Ввести ключ TR-XXXX-XXXX — подтянет списки, друзей и настройки',
          badge: 'Синхр.',
          onSelect: function () {
            pauseForSubflow(function () {
              if (isAddUser) {
                createLocalAdultAndContinue('Сетевой профиль', function (acc) {
                  if (typeof openLoginByKeyFlow === 'function') {
                    openLoginByKeyFlow(acc, onExistingAccountSignedIn);
                  } else {
                    onExistingAccountSignedIn();
                  }
                });
              } else if (typeof openLoginByKeyFlow === 'function') {
                openLoginByKeyFlow(getActiveAccount(), onExistingAccountSignedIn);
              } else {
                onExistingAccountSignedIn();
              }
            });
          }
        });

        addOptionItem({
          title: '👨‍👩‍👧 Семья (Взрослый с PIN + Детский)',
          subtitle: 'Защитим взрослый профиль PIN-кодом и сразу добавим профиль ребёнка',
          badge: 'Семья',
          onSelect: function () {
            pauseForSubflow(function () {
              var curAcc = getActiveAccount();
              promptTextValue('Имя взрослого профиля', isAddUser ? '' : ((curAcc && curAcc.name) || 'Родитель'), function (adultName) {
                adultName = String(adultName || '').trim();
                if (!adultName) {
                  resumeAtStep(1);
                  return;
                }
                createLocalAdultAndContinue(adultName, function (adultAcc) {
                  setTimeout(function () {
                    openPinPadModal({
                      mode: 'set',
                      title: 'Задайте 4-значный PIN-код для взрослого',
                      subtitle: 'Ребёнок не сможет войти без PIN',
                      onSuccess: function (pin) {
                        var h = hashPinForAccount(pin, 's' + Date.now().toString(36));
                        updateAccountRecord(adultAcc.id, { pinHash: h });
                        noty('🔒 PIN-код сохранён! Теперь создадим детский профиль');
                        setTimeout(function () {
                          openCreateLocalKidsWizard(function () {
                            switchAccount(adultAcc.id, { force: true, skipPinCheck: true, skipReload: true });
                            resumeAtStep(2);
                          });
                        }, 160);
                      },
                      onCancel: function () {
                        setTimeout(function () {
                          openCreateLocalKidsWizard(function () {
                            switchAccount(adultAcc.id, { force: true, skipPinCheck: true, skipReload: true });
                            resumeAtStep(2);
                          });
                        }, 160);
                      }
                    });
                  }, 150);
                });
              });
            });
          }
        });

        addOptionItem({
          title: '🧸 Детский профиль (локально, без сервера)',
          subtitle: 'Детский главный экран, анимированный питомец, без лишних кнопок',
          badge: 'Дети',
          onSelect: function () {
            pauseForSubflow(function () {
              openCreateLocalKidsWizard(function (createdAcc) {
                if (!createdAcc) {
                  resumeAtStep(1);
                  return;
                }
                resumeAtStep(2);
              });
            });
          }
        });

        addFooterBtn('Пропустить настройку', false, function () {
          markOnboarded();
          closeOnboardingOverlay({ skipBackController: false, invokeComplete: true });
          noty('Настройка пропущена — мастер всегда доступен в Настройках');
        });
        addFooterBtn('Далее: Качество →', true, function () {
          state.step = 2;
          state.focusIdx = 0;
          renderStep();
        });
  }

  function renderOnboardingStepQuality(ctx) {
    var state = ctx.state;
    var $head = ctx.$head;
    var $body = ctx.$body;
    var addOptionItem = ctx.addOptionItem;
    var addFooterBtn = ctx.addFooterBtn;
    var pauseForSubflow = ctx.pauseForSubflow;
    var resumeAtStep = ctx.resumeAtStep;
    var openOnboardingDevicePicker = ctx.openOnboardingDevicePicker;
    var getOnboardingPresetInfo = ctx.getOnboardingPresetInfo;
    var renderStep = ctx.renderStep;
        var curPresetObj = getOnboardingPresetInfo();
        $head.append($('<div class="ru-onb-title"></div>').text('Качество торрентов для этого устройства'));
        $head.append($('<div class="ru-onb-sub"></div>').text('Сохраняется локально — на ТВ можно поставить 4K, а на телефоне Эконом 720p/1080p'));

        var presetsList = (typeof BEST_TORRENT_PRESETS !== 'undefined' && Array.isArray(BEST_TORRENT_PRESETS) && BEST_TORRENT_PRESETS.length)
          ? BEST_TORRENT_PRESETS
          : [curPresetObj];

        var step2Acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
        var isCloudStep2 = !!(step2Acc && (step2Acc.token || step2Acc.key) && !step2Acc.isKids);
        if (isCloudStep2) {
          var curDevLabel = step2Acc.deviceName
            ? (((typeof getDeviceTypeMeta === 'function' ? getDeviceTypeMeta(step2Acc.deviceType).icon : '📱') || '📱') + ' ' + step2Acc.deviceName)
            : 'Выбрать существующее или добавить новое';
          var curDevSub = step2Acc.deviceName
            ? 'Устройство привязано к аккаунту — нажмите, чтобы сменить или выбрать другое'
            : (state.cloudDevices.length
              ? ('На сервере найдено устройств: ' + state.cloudDevices.length + ' — можно выбрать своё или создать новое')
              : 'Укажите тип (ТВ-бокс, телевизор, смартфон, Switch…) для синхронизации и бэкапа настроек');
          $body.append($('<div class="ru-onb-sep"></div>').text('📱 Это устройство (персонально для вашего аккаунта)'));
          addOptionItem({
            title: '📱 Это устройство: ' + curDevLabel,
            subtitle: curDevSub,
            badge: step2Acc.deviceName ? '✓ Задано' : 'Настроить',
            selected: !!step2Acc.deviceName,
            onSelect: function () {
              pauseForSubflow(function () {
                openOnboardingDevicePicker(function () {
                  resumeAtStep(2);
                });
              });
            }
          });
        }

        var hasCloudTsStep2 = Array.isArray(state.cloudTsProfiles) && state.cloudTsProfiles.length > 0;
        var hasExtraStep2Sections = isCloudStep2 || hasCloudTsStep2;
        if (hasCloudTsStep2) {
          $body.append($('<div class="ru-onb-sep"></div>').text('☁️ Профиль TorrServer с сервера (для этого устройства)'));
          for (var ti = 0; ti < state.cloudTsProfiles.length; ti++) {
            (function (tp) {
              var isTsSel = state.selectedTsProfileId === tp.id;
              addOptionItem({
                title: '☁️ ' + (tp.name || 'TorrServer'),
                subtitle: typeof formatTorrServerProfileSubtitle === 'function' ? formatTorrServerProfileSubtitle(tp, '') : 'Применить настройки TorrServer с сервера',
                badge: isTsSel ? '✓ Выбран' : '',
                selected: isTsSel,
                onSelect: function () {
                  state.selectedTsProfileId = tp.id;
                  if (typeof applyLocalTorrServerConfig === 'function' && tp.config) {
                    applyLocalTorrServerConfig(tp.config);
                  }
                  if (typeof setLinkedTorrServerProfileId === 'function') {
                    setLinkedTorrServerProfileId(tp.id, tp.updatedAt || Date.now());
                  }
                  noty('☁️ TorrServer: ' + (tp.name || 'выбран'));
                  renderStep();
                }
              });
            })(state.cloudTsProfiles[ti]);
          }
          addOptionItem({
            title: 'Не менять настройки TorrServer',
            subtitle: 'Оставить текущие локальные настройки TorrServer на этом устройстве',
            badge: !state.selectedTsProfileId ? '✓ Выбрано' : '',
            selected: !state.selectedTsProfileId,
            onSelect: function () {
              state.selectedTsProfileId = '';
              renderStep();
            }
          });
          $body.append($('<div class="ru-onb-sep"></div>').text('🎯 Качество торрентов'));
        }

        var selectedIdx = 0;
        for (var pi = 0; pi < presetsList.length; pi++) {
          (function (p, idx) {
            var isSel = p.id === curPresetObj.id;
            if (isSel && !hasExtraStep2Sections) selectedIdx = idx;
            addOptionItem({
              title: p.name,
              subtitle: p.desc || '',
              badge: isSel ? '✓ Выбрано' : '',
              selected: isSel,
              onSelect: function () {
                if (typeof applyBestTorrentPreset === 'function') {
                  applyBestTorrentPreset(p.id);
                }
                noty('🎯 Пресет: ' + p.name);
                if (!hasExtraStep2Sections) {
                  state.step = 3;
                  state.focusIdx = 0;
                }
                renderStep();
              }
            });
          })(presetsList[pi], pi);
        }
        if (!hasExtraStep2Sections) state.focusIdx = selectedIdx;

        addFooterBtn('← Назад', false, function () {
          state.step = 1;
          state.focusIdx = 0;
          renderStep();
        });
        addFooterBtn('Далее: Главный экран →', true, function () {
          state.step = 3;
          state.focusIdx = 0;
          renderStep();
        });
  }

  function renderOnboardingStepHome(ctx) {
    var state = ctx.state;
    var $head = ctx.$head;
    var $body = ctx.$body;
    var addOptionItem = ctx.addOptionItem;
    var addFooterBtn = ctx.addFooterBtn;
    var pauseForSubflow = ctx.pauseForSubflow;
    var resumeAtStep = ctx.resumeAtStep;
    var getOnboardingPresetInfo = ctx.getOnboardingPresetInfo;
    var finishAndApply = ctx.finishAndApply;
    var renderStep = ctx.renderStep;
        var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
        var hasPin = isAccountProtectedByPin(acc);
        var askOn = getBool('sync_ask_account', true);
        var liteOn = getBool('lite_mode', false);
        var presetLabel = getOnboardingPresetInfo().name;

        $head.append($('<div class="ru-onb-title"></div>').text('Стартовый экран и финальные опции'));
        $head.append($('<div class="ru-onb-sub"></div>').text('Профиль: ' + ((acc && acc.name) || 'Основной') + ' • Качество: ' + presetLabel));

        var hasCloudAccStep3 = !!(state.loggedInExistingAccount || (acc && (acc.token || acc.key)));
        if (hasCloudAccStep3) {
          $body.append($('<div class="ru-onb-sep"></div>').text('Главная страница аккаунта'));
          var isKeep = state.homeSetupChoice === 'keep_account';
          addOptionItem({
            title: '☁️ Использовать главную страницу аккаунта',
            subtitle: 'Сохранить уже настроенный стартовый экран, пресет и ряды этого аккаунта (не перезаписывать)',
            badge: isKeep ? '✓ Выбрано' : '',
            selected: isKeep,
            onSelect: function () {
              state.homeSetupChoice = 'keep_account';
              renderStep();
            }
          });
          addOptionItem({
            title: '🛠️ Заново настроить главную страницу через мастер',
            subtitle: 'Выбрать новый стартовый экран, пресет «Моей комбинации» и состав рядов',
            badge: !isKeep ? '✓ Выбрано' : '',
            selected: !isKeep,
            onSelect: function () {
              state.homeSetupChoice = 'reconfigure';
              renderStep();
            }
          });
        }

        var showHomePicker = !hasCloudAccStep3 || state.homeSetupChoice === 'reconfigure';
        if (showHomePicker) {
        $body.append($('<div class="ru-onb-sep"></div>').text('Что открывать при запуске Лампы'));

        var startModes = [
          { mode: 'combo', title: '🎬 Моя комбинация', subtitle: 'Все лучшие подборки фильмов и сериалов на одном экране' },
          { mode: 'ru', title: '🇷🇺 Наше кино', subtitle: 'Российские новинки, сериалы и классика' },
          { mode: 'world', title: '🌍 Мировое кино', subtitle: 'Зарубежные фильмы, сериалы и хиты' },
          { mode: 'ask', title: '❓ Спрашивать каждый раз', subtitle: 'Показывать выбор раздела при запуске Лампы' }
        ];
        for (var mi = 0; mi < startModes.length; mi++) {
          (function (m) {
            var isCur = state.selectedStartMode === m.mode || (m.mode === 'combo' && String(state.selectedStartMode || '').indexOf('combo') === 0);
            addOptionItem({
              title: m.title,
              subtitle: m.subtitle,
              badge: isCur ? '✓ Выбрано' : '',
              selected: isCur,
              onSelect: function () {
                state.selectedStartMode = m.mode;
                renderStep();
              }
            });
          })(startModes[mi]);
        }

        if (state.selectedStartMode === 'combo' || String(state.selectedStartMode || '').indexOf('combo') === 0) {
          $body.append($('<div class="ru-onb-sep"></div>').text('Пресет для «Моей комбинации»'));

          var curComboPresetId = state.selectedComboPresetId || '';
          addOptionItem({
            title: '✨ Своя витрина (текущие ряды)',
            subtitle: 'Оставить ваш текущий набор рядов без изменений',
            badge: !curComboPresetId ? '✓ Выбрано' : '',
            selected: !curComboPresetId,
            onSelect: function () {
              state.selectedStartMode = 'combo';
              state.selectedComboPresetId = '';
              renderStep();
            }
          });

          if (typeof COMBO_PRESETS !== 'undefined' && Array.isArray(COMBO_PRESETS)) {
            for (var cpi = 0; cpi < COMBO_PRESETS.length; cpi++) {
              (function (pr) {
                var isPrSel = curComboPresetId === pr.id;
                var prSub = typeof getPresetSubtitle === 'function' ? getPresetSubtitle(pr) : (pr.subtitlePrefix || '');
                addOptionItem({
                  title: '🧩 ' + pr.title,
                  subtitle: prSub,
                  badge: isPrSel ? '✓ Выбрано' : '',
                  selected: isPrSel,
                  onSelect: function () {
                    state.selectedStartMode = 'combo';
                    state.selectedComboPresetId = pr.id;
                    if (Array.isArray(pr.rows) && typeof saveCustomComboRowIds === 'function') {
                      saveCustomComboRowIds(pr.rows.slice());
                    }
                    noty('🧩 Пресет комбинации: ' + pr.title);
                    renderStep();
                  }
                });
              })(COMBO_PRESETS[cpi]);
            }
          }

          if (typeof openUniversalRowEditor === 'function') {
            addOptionItem({
              title: '🛠️ Настроить ряды вручную',
              subtitle: 'Выбрать и упорядочить нужные подборки для «Моей комбинации»',
              badge: 'Редактор',
              onSelect: function () {
                state.selectedStartMode = 'combo';
                pauseForSubflow(function () {
                  openUniversalRowEditor('combo', function () {
                    state.selectedComboPresetId = '';
                    resumeAtStep(3);
                  });
                });
              }
            });
          }
        }

        }

        $body.append($('<div class="ru-onb-sep"></div>').text('Быстрые опции (по желанию)'));

        if (acc && !acc.isKids) {
          addOptionItem({
            title: hasPin ? '🔒 Изменить PIN-код взрослого' : '🔒 Задать 4-значный PIN-код',
            subtitle: 'Защита взрослого профиля и настроек от детей',
            badge: hasPin ? 'Задан' : 'Выкл',
            onSelect: function () {
              pauseForSubflow(function () {
                openPinPadModal({
                  mode: 'set',
                  title: 'Задайте 4-значный PIN-код',
                  subtitle: 'Для профиля «' + acc.name + '»',
                  onSuccess: function (pin) {
                    var h = hashPinForAccount(pin, 's' + Date.now().toString(36));
                    updateAccountRecord(acc.id, { pinHash: h });
                    pushProfileMetaToServer(getActiveAccount(), { pinHash: h });
                    noty('🔒 PIN-код сохранён');
                    resumeAtStep(3);
                  },
                  onCancel: function () { resumeAtStep(3); }
                });
              });
            }
          });
        }

        addOptionItem({
          title: '👥 Спрашивать профиль при запуске',
          subtitle: 'Экран «Кто смотрит?» при каждом открытии Лампы',
          badge: askOn ? 'ВКЛ' : 'ВЫКЛ',
          selected: askOn,
          onSelect: function () {
            setBool('sync_ask_account', !askOn);
            renderStep();
          }
        });

        addOptionItem({
          title: '⚡ Режим слабого устройства',
          subtitle: 'Упрощает эффекты и ускоряет работу на старых ТВ-приставках',
          badge: liteOn ? 'ВКЛ' : 'ВЫКЛ',
          selected: liteOn,
          onSelect: function () {
            setBool('lite_mode', !liteOn);
            if (typeof applyLiteModeClass === 'function') applyLiteModeClass();
            renderStep();
          }
        });

        addFooterBtn('← Назад', false, function () {
          state.step = 2;
          state.focusIdx = 0;
          renderStep();
        });
        addFooterBtn('✅ Завершить и открыть Торшер', true, finishAndApply);
  }

  function openOnboardingWizard(opts) {
    opts = opts || {};
    if (typeof window.$ !== 'function' || !document || !document.body) {
      markOnboarded();
      if (opts.onComplete) opts.onComplete();
      return;
    }

    // Если открыт другой экземпляр — чисто закрываем перед новым запуском
    closeOnboardingOverlay({ skipBackController: true, invokeComplete: false });

    var isAddUser = opts.mode === 'add_user';
    var startStep = (opts.initialStep === 2 || opts.initialStep === 3) ? opts.initialStep : 1;
    var curStartMode = typeof getStartMode === 'function' ? getStartMode() : 'combo';
    if (curStartMode !== 'combo' && curStartMode !== 'ru' && curStartMode !== 'world' && curStartMode !== 'ask') {
      curStartMode = 'combo';
    }

    var initAcc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
    var initHasCloud = !isAddUser && !!(initAcc && (initAcc.token || initAcc.key));
    var state = {
      step: startStep,
      isAddUser: isAddUser,
      onComplete: typeof opts.onComplete === 'function' ? opts.onComplete : null,
      selectedStartMode: curStartMode,
      loggedInExistingAccount: initHasCloud,
      homeSetupChoice: initHasCloud ? 'keep_account' : 'reconfigure',
      cloudTsProfiles: [],
      selectedTsProfileId: '',
      cloudDevices: [],
      devicesLoaded: false,
      focusIdx: 0,
      items: [],
      paused: false
    };
    function loadOnboardingDevices() {
      if (typeof fetchUserDevices !== 'function') return;
      fetchUserDevices(null, function (err, list) {
        state.devicesLoaded = true;
        if (err || !Array.isArray(list)) return;
        state.cloudDevices = list;
        if (onboardingWizardOpen && !state.paused && state.step === 2) {
          renderStep();
        }
      });
    }
    function loadOnboardingTsProfiles() {
      loadOnboardingDevices();
      if (typeof fetchCloudTorrServerProfiles !== 'function') return;
      fetchCloudTorrServerProfiles(function (err, list) {
        if (err || !Array.isArray(list)) return;
        state.cloudTsProfiles = list;
        if (list.length && !state.selectedTsProfileId) {
          var curLinked = typeof getLinkedTorrServerProfileId === 'function' ? getLinkedTorrServerProfileId() : '';
          var hasLinked = curLinked && list.some(function (x) { return x && x.id === curLinked; });
          state.selectedTsProfileId = hasLinked ? curLinked : (list.length === 1 ? list[0].id : '');
        }
        if (onboardingWizardOpen && !state.paused && state.step === 2) {
          renderStep();
        }
      });
    }
    function openOnboardingDevicePicker(onDone) {
      var curAcc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      if (!curAcc || !window.Lampa || !Lampa.Select) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      var list = Array.isArray(state.cloudDevices) ? state.cloudDevices : [];
      var items = [
        {
          title: '➕ Добавить новое устройство',
          subtitle: 'Выбрать тип (ТВ-бокс, телевизор, смартфон, Switch…) и название',
          action: 'add_new',
          selected: !curAcc.deviceId
        }
      ];
      for (var di = 0; di < list.length; di++) {
        var dv = list[di];
        var isCurDv = !!(curAcc.deviceId && dv.id === curAcc.deviceId);
        var dvSub = 'Повторный вход • Активность: ' + (typeof formatRelativeDeviceTime === 'function' ? formatRelativeDeviceTime(dv.lastSyncAt || dv.createdAt) : '');
        if (dv.deviceConfig) dvSub += ' • ♻️ Восстановит настройки';
        items.push({
          title: (dv.icon || '📱') + ' ' + dv.name + (isCurDv ? ' (выбрано)' : ''),
          subtitle: dvSub,
          action: 'pick_existing',
          device: dv,
          selected: isCurDv
        });
      }
      Lampa.Select.show({
        title: '📱 Выберите или добавьте устройство',
        _ru_custom_select: true,
        items: items,
        onSelect: function (sel) {
          if (!sel) { if (typeof onDone === 'function') onDone(); return; }
          if (sel.action === 'add_new' && typeof openAddNewDeviceFlow === 'function') {
            openAddNewDeviceFlow(curAcc, list, function (createdDev) {
              if (createdDev) loadOnboardingDevices();
              if (typeof onDone === 'function') onDone();
            });
          } else if (sel.action === 'pick_existing' && sel.device && typeof selectUserDevice === 'function') {
            selectUserDevice(curAcc, sel.device.id, function (err, selectedDev, updatedList) {
              if (!err && Array.isArray(updatedList)) state.cloudDevices = updatedList;
              if (!err && selectedDev) {
                if (selectedDev.deviceConfig && typeof applyDeviceConfigFromCloud === 'function') {
                  applyDeviceConfigFromCloud(curAcc, selectedDev.deviceConfig, state.cloudTsProfiles, false);
                  if (selectedDev.deviceConfig.linkedTsProfileId) {
                    state.selectedTsProfileId = selectedDev.deviceConfig.linkedTsProfileId;
                  }
                  noty('♻️ Устройство «' + selectedDev.name + '» выбрано, настройки восстановлены');
                } else {
                  noty('✅ Выбрано устройство: ' + selectedDev.name);
                }
              } else {
                noty('Не удалось выбрать устройство на сервере');
              }
              if (typeof onDone === 'function') onDone();
            });
          } else {
            if (typeof onDone === 'function') onDone();
          }
        },
        onBack: function () {
          if (typeof onDone === 'function') onDone();
        }
      });
    }
    if (initHasCloud) loadOnboardingTsProfiles();
    _onbState = state;
    onboardingWizardOpen = true;

    function createLocalAdultAndContinue(name, afterCreate) {
      if (isAddUser) {
        var list = getAccountsList();
        var col = ACCOUNT_COLORS[list.length % ACCOUNT_COLORS.length].hex;
        var newAcc = {
          id: 'acc_' + Date.now(),
          name: name || 'Профиль',
          server: '',
          key: '',
          color: col,
          isKids: false,
          lastSyncAt: 0,
          lastSyncStatus: 'local',
          dirty: false
        };
        list.push(newAcc);
        saveAccountsList(list);
        switchAccount(newAcc.id, { force: true, skipPinCheck: true, skipReload: true });
        if (afterCreate) afterCreate(newAcc);
      } else {
        var cur = getActiveAccount();
        if (cur && name) updateAccountRecord(cur.id, { name: name });
        updateHeaderAccountIcon();
        if (afterCreate) afterCreate(getActiveAccount());
      }
    }

    var $overlay = $('<div id="ru-onboarding-overlay" class="ru-onb-overlay"></div>');
    var $card = $('<div class="ru-onb-card"></div>');
    var $head = $('<div class="ru-onb-head"></div>');
    var $body = $('<div class="ru-onb-body"></div>');
    var $foot = $('<div class="ru-onb-foot"></div>');
    $card.append($head, $body, $foot);
    $overlay.append($card);
    $('body').append($overlay);

    // Защита от случайного закрытия тапом по фону — ничего не делаем при клике вне карточки
    $overlay.on('click', function (ev) {
      if (ev && ev.target === $overlay[0]) {
        ev.stopPropagation();
      }
    });

    function getFocusables() {
      return $card.find('.ru-onb-focusable');
    }

    function applyFocus(idx) {
      var $els = getFocusables();
      if (!$els.length) return;
      if (idx < 0) idx = 0;
      if (idx >= $els.length) idx = $els.length - 1;
      state.focusIdx = idx;
      $els.removeClass('focus');
      var $target = $els.eq(idx);
      $target.addClass('focus');
      try {
        if ($target[0] && typeof $target[0].scrollIntoView === 'function') {
          $target[0].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      } catch (eSc) {}
    }

    function pauseForSubflow(fn) {
      state.paused = true;
      $overlay.hide();
      setTimeout(function () {
        try { fn(); } catch (eSub) { resumeAtStep(state.step); }
      }, 150);
    }

    function resumeAtStep(nextStep) {
      if (!onboardingWizardOpen || _onbState !== state) return;
      state.paused = false;
      state.step = nextStep || state.step;
      $overlay.show();
      renderStep();
      bindController();
    }
    _onbResumeFn = function () { resumeAtStep(state.step || 1); };

    function finishAndApply() {
      var activeNow = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      var hasCloudAcc = !!(state.loggedInExistingAccount || (activeNow && (activeNow.token || activeNow.key)));
      var keepAccountHome = hasCloudAcc && state.homeSetupChoice === 'keep_account';
      var modeToSave = keepAccountHome
        ? (typeof getStartMode === 'function' ? getStartMode() : 'combo')
        : (state.selectedStartMode || 'combo');

      if (!keepAccountHome) {
        try {
          Lampa.Storage.set(PLUGIN_ID + '_start_mode', modeToSave);
          if (typeof markSettingsUpdated === 'function') markSettingsUpdated();
          if ((typeof isLocalHomePerDevice !== 'function' || !isLocalHomePerDevice()) && typeof scheduleSyncPush === 'function') {
            scheduleSyncPush('start_mode', 1200);
          }
        } catch (eSm) {}
      }
      if (state.selectedTsProfileId && Array.isArray(state.cloudTsProfiles)) {
        for (var tsi = 0; tsi < state.cloudTsProfiles.length; tsi++) {
          var chosenTs = state.cloudTsProfiles[tsi];
          if (chosenTs && chosenTs.id === state.selectedTsProfileId && chosenTs.config) {
            if (typeof applyLocalTorrServerConfig === 'function') applyLocalTorrServerConfig(chosenTs.config);
            if (typeof setLinkedTorrServerProfileId === 'function') setLinkedTorrServerProfileId(chosenTs.id, chosenTs.updatedAt || Date.now(), true);
            break;
          }
        }
      }
      if (hasCloudAcc && activeNow && activeNow.deviceId && typeof syncCurrentDeviceConfigToServer === 'function') {
        try { syncCurrentDeviceConfigToServer(activeNow); } catch (eDevCfg) {}
      }
      markOnboarded();
      closeOnboardingOverlay({ skipBackController: false, invokeComplete: true });

      if (keepAccountHome) {
        noty('☁️ Загружаем главную страницу аккаунта с сервера...');
        var keepApplied = false;
        var keepWaitTries = 0;
        function applySyncedAccountHome() {
          if (keepApplied) return;
          keepApplied = true;
          var latestAcc = typeof getActiveAccount === 'function' ? getActiveAccount() : activeNow;
          var syncedStart = typeof getStartMode === 'function' ? getStartMode() : 'combo';
          if (latestAcc && latestAcc.isKids) {
            currentMode = 'kids_home';
            if (typeof reloadMain === 'function') reloadMain('kids_home', false);
          } else if (syncedStart === 'ask') {
            if (typeof openModeModal === 'function') {
              openModeModal();
            } else {
              var fallbackM = typeof getLastModalMode === 'function' ? getLastModalMode() : 'combo';
              currentMode = fallbackM;
              if (typeof reloadMain === 'function') reloadMain(fallbackM, false);
            }
          } else if (syncedStart === 'standard') {
            currentMode = 'standard';
          } else {
            var finalMode = syncedStart || 'combo';
            currentMode = finalMode;
            if (typeof reloadMain === 'function') reloadMain(finalMode, false);
          }
          noty('✅ Вход выполнен! Открыта главная страница аккаунта');
        }
        var keepTimeout = setTimeout(applySyncedAccountHome, 4500);
        function runKeepSyncAttempt() {
          if (keepApplied) return;
          if (typeof syncActiveAccount === 'function') {
            syncActiveAccount({
              reason: 'onboarding_keep_home',
              manual: false,
              _onDone: function (st) {
                if (keepApplied) return;
                if (st === 'busy' && keepWaitTries < 18) {
                  keepWaitTries += 1;
                  setTimeout(runKeepSyncAttempt, 220);
                  return;
                }
                clearTimeout(keepTimeout);
                applySyncedAccountHome();
              }
            });
          } else {
            clearTimeout(keepTimeout);
            applySyncedAccountHome();
          }
        }
        setTimeout(runKeepSyncAttempt, 80);
        return;
      }

      var targetMode = (activeNow && activeNow.isKids) ? 'kids_home' : (modeToSave === 'ask' ? 'ru' : (modeToSave || 'combo'));
      currentMode = targetMode;
      noty('✅ Торшер настроен! Приятного просмотра');
      setTimeout(function () {
        if (typeof reloadMain === 'function') reloadMain(targetMode, false);
        if (typeof syncAllAccounts === 'function') {
          try { syncAllAccounts({ reason: 'onboarding_finish', manual: false }); } catch (eSy) {}
        }
      }, 120);
    }

    function handleStepBack() {
      if (state.step === 3) {
        state.step = 2;
        state.focusIdx = 0;
        renderStep();
        return;
      }
      if (state.step === 2) {
        state.step = 1;
        state.focusIdx = 0;
        renderStep();
        return;
      }
      // На Шаге 1 кнопка «Назад» закрывает мастер БЕЗ markOnboarded(),
      // чтобы при случайном нажатии Back на ТВ мастер не пропал навсегда.
      closeOnboardingOverlay({ skipBackController: false, invokeComplete: true });
    }

    function addOptionItem(cfg) {
      var $it = $('<div class="ru-onb-item ru-onb-focusable' + (cfg.selected ? ' is-selected' : '') + '"></div>');
      var $main = $('<div class="ru-onb-item__main"></div>');
      $main.append($('<div class="ru-onb-item__title"></div>').text(cfg.title));
      if (cfg.subtitle) {
        $main.append($('<div class="ru-onb-item__sub"></div>').text(cfg.subtitle));
      }
      $it.append($main);
      if (cfg.badge) {
        $it.append($('<div class="ru-onb-item__badge"></div>').text(cfg.badge));
      }
      $it.on('click hover:enter', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        if (typeof cfg.onSelect === 'function') cfg.onSelect();
      });
      $body.append($it);
      return $it;
    }

    function addFooterBtn(label, isPrimary, onClick) {
      var $btn = $('<div class="ru-onb-btn ru-onb-focusable' + (isPrimary ? ' is-primary' : '') + '"></div>').text(label);
      $btn.on('click hover:enter', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        if (typeof onClick === 'function') onClick();
      });
      $foot.append($btn);
      return $btn;
    }

    function renderStep() {
      $head.empty();
      $body.empty();
      $foot.empty();

      var stepLabels = ['1. Профиль', '2. Качество', '3. Главный экран'];
      var $steps = $('<div class="ru-onb-steps"></div>');
      for (var si = 0; si < stepLabels.length; si++) {
        var sNum = si + 1;
        var cls = 'ru-onb-pill' + (sNum === state.step ? ' is-active' : (sNum < state.step ? ' is-done' : ''));
        $steps.append($('<span class="' + cls + '"></span>').text(stepLabels[si]));
      }
      $head.append($steps);

      var stepCtx = {
        state: state,
        $head: $head,
        $body: $body,
        isAddUser: isAddUser,
        addOptionItem: addOptionItem,
        addFooterBtn: addFooterBtn,
        pauseForSubflow: pauseForSubflow,
        resumeAtStep: resumeAtStep,
        createLocalAdultAndContinue: createLocalAdultAndContinue,
        loadOnboardingTsProfiles: loadOnboardingTsProfiles,
        openOnboardingDevicePicker: openOnboardingDevicePicker,
        getOnboardingPresetInfo: getOnboardingPresetInfo,
        markOnboarded: markOnboarded,
        closeOnboardingOverlay: closeOnboardingOverlay,
        finishAndApply: finishAndApply,
        renderStep: renderStep
      };

      if (state.step === 1) {
        renderOnboardingStepAccount(stepCtx);
      } else if (state.step === 2) {
        renderOnboardingStepQuality(stepCtx);
      } else {
        renderOnboardingStepHome(stepCtx);
      }

      applyFocus(state.focusIdx);
    }

    function triggerFocused() {
      var $els = getFocusables();
      if (!$els.length) return;
      var $cur = $els.eq(state.focusIdx);
      if ($cur.length) $cur.trigger('click');
    }

    function bindController() {
      try {
        if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.add === 'function') {
          Lampa.Controller.add('ru_onboarding', {
            toggle: function () { applyFocus(state.focusIdx); },
            up: function () { applyFocus(state.focusIdx - 1); },
            down: function () { applyFocus(state.focusIdx + 1); },
            left: function () { applyFocus(state.focusIdx - 1); },
            right: function () { applyFocus(state.focusIdx + 1); },
            enter: function () { triggerFocused(); },
            back: function () { handleStepBack(); }
          });
          Lampa.Controller.toggle('ru_onboarding');
        }
      } catch (eCtrl) {}
    }

    // Резервный перехват клавиш пульта на Android TV (если контроллер перехвачен системой)
    $(document).off('keydown.ru_onb').on('keydown.ru_onb', function (e) {
      if (!onboardingWizardOpen || _onbState !== state || state.paused) return;
      var cname = '';
      try {
        var en = window.Lampa && Lampa.Controller && Lampa.Controller.enabled ? Lampa.Controller.enabled() : null;
        cname = en && en.name ? String(en.name) : '';
      } catch (eC) {}
      if (cname === 'ru_onboarding') return;
      var code = e && (e.keyCode || e.which);
      var key = e && e.key;
      if (code === 38 || code === 19 || key === 'ArrowUp') {
        if (e.preventDefault) e.preventDefault();
        applyFocus(state.focusIdx - 1);
        bindController();
      } else if (code === 40 || code === 20 || key === 'ArrowDown') {
        if (e.preventDefault) e.preventDefault();
        applyFocus(state.focusIdx + 1);
        bindController();
      } else if (code === 37 || code === 21 || key === 'ArrowLeft') {
        if (e.preventDefault) e.preventDefault();
        applyFocus(state.focusIdx - 1);
        bindController();
      } else if (code === 39 || code === 22 || key === 'ArrowRight') {
        if (e.preventDefault) e.preventDefault();
        applyFocus(state.focusIdx + 1);
        bindController();
      } else if (code === 13 || code === 23 || key === 'Enter') {
        if (e.preventDefault) e.preventDefault();
        triggerFocused();
      } else if (code === 27 || code === 8 || code === 4 || code === 97 || code === 111 || code === 10009 || key === 'Escape' || key === 'Backspace' || key === 'GoBack' || key === 'BrowserBack') {
        if (e.preventDefault) e.preventDefault();
        handleStepBack();
      }
    });

    renderStep();
    bindController();
  }

  // --- v0.99.21: Кнопка «👥 Сменить пользователя» в диалоге выхода из Lampa ---
  function isExitDialogContext(titleStr, bodyStr, listArr) {
    var combined = (String(titleStr || '') + ' ' + String(bodyStr || '')).toLowerCase();
    if (/торшер|удалить|сброс|очистить|парол|пин|pin|ключ|синхрониз|бэкап/i.test(combined)) return false;
    if (/выход|выйти|действительно\s+хотите\s+выйти|закрыть\s+(приложени|ламп|lampa)|exit\s*(app|lampa)?|quit\s*(app)?|close\s+app|are\s+you\s+sure.*exit/i.test(combined)) return true;
    if (Array.isArray(listArr) && listArr.length) {
      var hasExitWord = false;
      var hasYesNo = 0;
      for (var i = 0; i < listArr.length; i++) {
        var it = listArr[i];
        var txt = String((it && (it.name || it.title)) || '').toLowerCase().trim();
        if (/^(выйти|выход|закрыть|exit|quit)$/.test(txt) || /выйти из|выход из/.test(txt)) hasExitWord = true;
        if (/^(да|нет|yes|no|отмена|cancel)$/.test(txt)) hasYesNo++;
      }
      if (hasExitWord) return true;
      if (hasYesNo >= 2 && /приложени|ламп|lampa|закры|выйт/i.test(combined)) return true;
    }
    return false;
  }

  function getExitProfileActionSpec() {
    var accs = typeof getAccountsList === 'function' ? getAccountsList() : [];
    if (accs.length >= 2) {
      return {
        label: '👥 Сменить пользователя',
        subtitle: 'Переключиться на другой профиль',
        run: function () {
          if (typeof openProfilePickerOverlay === 'function') openProfilePickerOverlay(null, { force: true });
        }
      };
    }
    return {
      label: '➕ Добавить профиль',
      subtitle: 'Создать новый или детский профиль',
      run: function () {
        if (typeof openOnboardingWizard === 'function') {
          openOnboardingWizard({ mode: 'add_user' });
        } else if (typeof openAddAccountFlow === 'function') {
          openAddAccountFlow();
        }
      }
    };
  }

  function transformExitModalOpts(opts) {
    try {
      if (opts && typeof opts === 'object' && !opts._ru_custom_modal) {
        var bodyTxt = '';
        try {
          if (opts.html) {
            bodyTxt = (typeof opts.html === 'string')
              ? opts.html.replace(/<[^>]+>/g, ' ')
              : (typeof opts.html.text === 'function' ? opts.html.text() : String(opts.html.textContent || ''));
          }
        } catch (eT) {}
        if (isExitDialogContext(opts.title, bodyTxt, opts.buttons)) {
          var btns = Array.isArray(opts.buttons) ? opts.buttons.slice() : [];
          var alreadyHas = btns.some(function (b) { return b && /сменить пользователя|добавить профиль/i.test(String(b.name || '')); });
          if (!alreadyHas && btns.length) {
            var spec = getExitProfileActionSpec();
            btns.push({
              name: spec.label,
              onSelect: function () {
                try { if (Lampa.Modal && typeof Lampa.Modal.close === 'function') Lampa.Modal.close(); } catch (eC) {}
                setTimeout(function () { spec.run(); }, 180);
              }
            });
            opts = Object.assign({}, opts, { buttons: btns });
          }
        }
      }
    } catch (eEx) {}
    return opts;
  }

  function transformExitAndEditSelectOpts(opts) {
    try {
      if (opts && typeof opts === 'object' && !opts._ru_custom_select && Array.isArray(opts.items)) {
              // v0.99.81: В штатном окне «Редактировать» левого меню убираем скрытые Торшером пункты Lampa
              if (getBool('simplify_lampa_menus', true) && opts.items.length && opts.items.some(function (it) { return it && it.checkbox === true; })) {
                var tLow = String(opts.title || '').toLowerCase();
                if (/редактир|edit|меню|menu/.test(tLow) && typeof window.$ === 'function') {
                  var hiddenMap = {};
                  $('.menu .menu__list').eq(0).children('.menu__item[data-ru-hidden-menu="1"]').each(function () {
                    var ht = $.trim($(this).find('.menu__text').text() || '').toLowerCase();
                    if (ht) hiddenMap[ht] = true;
                  });
                  if (Object.keys(hiddenMap).length) {
                    var filteredEditItems = opts.items.filter(function (it) {
                      var nameLow = String((it && it.title) || '').trim().toLowerCase();
                      return !hiddenMap[nameLow];
                    });
                    if (filteredEditItems.length) {
                      opts = Object.assign({}, opts, { items: filteredEditItems });
                    }
                  }
                }
              }
              if (isExitDialogContext(opts.title, '', opts.items)) {
                var alreadyHas = opts.items.some(function (it) { return it && (it._ru_exit_switch || /сменить пользователя|добавить профиль/i.test(String(it.title || ''))); });
                if (!alreadyHas) {
                  var spec = getExitProfileActionSpec();
                  var nextItems = opts.items.slice();
                  nextItems.push({
                    title: spec.label,
                    subtitle: spec.subtitle,
                    _ru_exit_switch: true
                  });
                  var origOnSelect = opts.onSelect;
                  opts = Object.assign({}, opts, {
                    items: nextItems,
                    onSelect: function (item) {
                      if (item && item._ru_exit_switch) {
                        closeSelectOnly();
                        setTimeout(function () { spec.run(); }, 180);
                        return;
                      }
                      if (typeof origOnSelect === 'function') return origOnSelect.apply(this, arguments);
                    }
                  });
                }
              }
            }
          
    } catch (eSel) {}
    return opts;
  }

  function installExitModalProfileSwitcher() {
    try {
      if (window.__ru_exit_modal_switcher_ver && window.__ru_exit_modal_switcher_ver >= PLUGIN_VER_NUM) return;
      window.__ru_exit_modal_switcher_ver = PLUGIN_VER_NUM;
      // Единые перехватчики Lampa.Modal.open и Lampa.Select.show устанавливаются в patchSelectForGridContextMenu
      // и напрямую вызывают transformExitModalOpts / transformExitAndEditSelectOpts.
      // Резервный перехват на случай вызова до patchSelectForGridContextMenu:
      if (window.Lampa && Lampa.Modal && typeof Lampa.Modal.open === 'function' && !Lampa.Modal.open._ruExitSwitcherVer) {
        wrapLampaApi(Lampa.Modal, 'open', 'modal_exit_switcher_fallback', function (origModalOpen) {
          return function (opts) {
            return origModalOpen.call(this, transformExitModalOpts(opts));
          };
        }, { _ruExitSwitcherVer: PLUGIN_VER_NUM });
      }
      if (window.Lampa && Lampa.Select && typeof Lampa.Select.show === 'function' && !Lampa.Select.show._ruExitSwitcherVer) {
        wrapLampaApi(Lampa.Select, 'show', 'select_exit_switcher_fallback', function (origSelectShow) {
          return function (opts) {
            return origSelectShow.call(this, transformExitAndEditSelectOpts(opts));
          };
        }, { _ruExitSwitcherVer: PLUGIN_VER_NUM });
      }
    } catch (eInst) {
      logSilentError('exitModal:installSwitcher', eInst);
    }
  }

  // Перехват пункта «Выход» в левом меню Lampa на Android TV (гарантирует выбор профиля даже если нативный APK обходит Lampa.Modal)
  function installLeftMenuExitInterceptor() {
    try {
      if (typeof window.$ !== 'function') return;
      var $menu = $('.menu__list');
      if (!$menu.length) return;
      $menu.find('.menu__item').each(function () {
        var $it = $(this);
        if ($it.attr('data-ru-exit-hooked')) return;
        var act = String($it.attr('data-action') || '').toLowerCase();
        var txt = String($it.text() || '').trim().toLowerCase();
        if (act === 'exit' || act === 'out' || /^(выход|выйти|exit|quit)$/.test(txt)) {
          $it.attr('data-ru-exit-hooked', '1');
          $it.on('hover:enter click', function (ev) {
            try {
              var accs = typeof getAccountsList === 'function' ? getAccountsList() : [];
              if (accs.length < 2 || !window.Lampa || !Lampa.Select) return;
              if (ev) {
                if (typeof ev.preventDefault === 'function') ev.preventDefault();
                if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
                if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
              }
              Lampa.Select.show({
                title: 'Выход из Lampa',
                _ru_custom_select: true,
                items: [
                  { title: '👥 Сменить пользователя', subtitle: 'Открыть экран выбора профиля «Кто смотрит?»', act: 'switch' },
                  { title: '🚪 Выйти из Lampa', subtitle: 'Закрыть приложение', act: 'exit' },
                  { title: 'Отмена', act: 'cancel' }
                ],
                onSelect: function (sel) {
                  if (!sel || sel.act === 'cancel') {
                    backToController('content');
                    return;
                  }
                  if (sel.act === 'switch') {
                    closeSelectOnly();
                    setTimeout(function () {
                      if (typeof openProfilePickerOverlay === 'function') openProfilePickerOverlay(null, { force: true });
                    }, 180);
                    return;
                  }
                  if (sel.act === 'exit') {
                    if (typeof exitLampaAppSafe === 'function') exitLampaAppSafe();
                  }
                },
                onBack: function () { backToController('content'); }
              });
            } catch (eH) {}
          });
        }
      });
    } catch (eLme) {}
  }
