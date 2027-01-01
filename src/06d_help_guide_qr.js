
  // =========================================================================
  // ЕДИНАЯ ПОЛНАЯ СПРАВКА ПОЛЬЗОВАТЕЛЯ (I.html) + ЛОКАЛЬНЫЙ SVG QR-КОД
  // =========================================================================

  function buildLocalQrSvg(text) {
    try {
      var str = String(text || '');
      var bytes = [];
      for (var i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i);
        if (c < 0x80) bytes.push(c);
        else if (c < 0x800) { bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
        else { bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
      }
      // Version 1..6 ECC-L tables: [totalCodewords, ecPerBlock, numBlocks, alignCenter]
      var VERS = [
        null,
        [26, 7, 1, 0],     // V1: 21x21, max 17 bytes
        [44, 10, 1, 18],   // V2: 25x25, max 32 bytes
        [70, 15, 1, 22],   // V3: 29x29, max 53 bytes
        [100, 20, 1, 26],  // V4: 33x33, max 78 bytes
        [134, 26, 1, 30],  // V5: 37x37, max 106 bytes
        [172, 18, 2, 34]   // V6: 41x41, max 134 bytes
      ];
      var ver = 0;
      for (var v = 1; v <= 6; v++) {
        var dataCap = VERS[v][0] - VERS[v][1] * VERS[v][2];
        if (bytes.length + 2 <= dataCap) { ver = v; break; }
      }
      if (!ver) return '';

      var totalCw = VERS[ver][0];
      var ecLen = VERS[ver][1];
      var numBlocks = VERS[ver][2];
      var alignPos = VERS[ver][3];
      var dataCw = totalCw - ecLen * numBlocks;
      var size = ver * 4 + 17;

      // GF(256) tables
      var EXP = new Array(512);
      var LOG = new Array(256);
      var x = 1;
      for (var gi = 0; gi < 255; gi++) {
        EXP[gi] = x;
        LOG[x] = gi;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
      }
      for (var gi2 = 255; gi2 < 512; gi2++) EXP[gi2] = EXP[gi2 - 255];

      function rsPoly(deg) {
        var poly = [1];
        for (var pi = 0; pi < deg; pi++) {
          var next = new Array(poly.length + 1);
          for (var z = 0; z < next.length; z++) next[z] = 0;
          var factor = EXP[pi];
          for (var j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= poly[j] ? EXP[LOG[poly[j]] + LOG[factor]] : 0;
          }
          poly = next;
        }
        return poly;
      }

      function rsEncode(data, ecCount) {
        var gen = rsPoly(ecCount);
        var rem = data.slice();
        for (var z = 0; z < ecCount; z++) rem.push(0);
        for (var i2 = 0; i2 < data.length; i2++) {
          var coef = rem[i2];
          if (coef !== 0) {
            for (var j2 = 0; j2 < gen.length; j2++) {
              rem[i2 + j2] ^= gen[j2] ? EXP[LOG[gen[j2]] + LOG[coef]] : 0;
            }
          }
        }
        return rem.slice(data.length);
      }

      // Build bit stream: Byte mode (0100), 8-bit length, bytes, terminator, padding
      var bits = [];
      function pushBits(val, len) {
        for (var b = len - 1; b >= 0; b--) bits.push((val >> b) & 1);
      }
      pushBits(4, 4);
      pushBits(bytes.length, 8);
      for (var bi = 0; bi < bytes.length; bi++) pushBits(bytes[bi], 8);
      var maxBits = dataCw * 8;
      var term = Math.min(4, maxBits - bits.length);
      for (var ti = 0; ti < term; ti++) bits.push(0);
      while (bits.length % 8 !== 0) bits.push(0);
      var padBytes = [0xec, 0x11];
      var padIdx = 0;
      while (bits.length < maxBits) {
        pushBits(padBytes[padIdx % 2], 8);
        padIdx++;
      }

      var codewords = [];
      for (var ci = 0; ci < bits.length; ci += 8) {
        var val = 0;
        for (var k = 0; k < 8; k++) val = (val << 1) | bits[ci + k];
        codewords.push(val);
      }

      // Split into blocks & interleave
      var blockSize = Math.floor(dataCw / numBlocks);
      var dataBlocks = [];
      var ecBlocks = [];
      for (var blk = 0; blk < numBlocks; blk++) {
        var chunk = codewords.slice(blk * blockSize, (blk + 1) * blockSize);
        dataBlocks.push(chunk);
        ecBlocks.push(rsEncode(chunk, ecLen));
      }
      var finalBytes = [];
      for (var di = 0; di < blockSize; di++) {
        for (var b1 = 0; b1 < numBlocks; b1++) finalBytes.push(dataBlocks[b1][di]);
      }
      for (var ei = 0; ei < ecLen; ei++) {
        for (var b2 = 0; b2 < numBlocks; b2++) finalBytes.push(ecBlocks[b2][ei]);
      }

      // Matrix setup: null = empty, 0/1 = module, reserved[] marks function patterns
      var mat = [];
      var res = [];
      for (var r = 0; r < size; r++) {
        mat.push(new Array(size));
        res.push(new Array(size));
        for (var col = 0; col < size; col++) { mat[r][col] = 0; res[r][col] = false; }
      }
      function setMod(rr, cc, val, isFunc) {
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) return;
        mat[rr][cc] = val ? 1 : 0;
        if (isFunc) res[rr][cc] = true;
      }
      function drawFinder(top, left) {
        for (var dr = -1; dr <= 7; dr++) {
          for (var dc = -1; dc <= 7; dc++) {
            var rr = top + dr;
            var cc = left + dc;
            if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
            var inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            var dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setMod(rr, cc, dark ? 1 : 0, true);
          }
        }
      }
      drawFinder(0, 0);
      drawFinder(0, size - 7);
      drawFinder(size - 7, 0);

      // Alignment pattern (V2..V6 have single center at [alignPos, alignPos])
      if (alignPos > 0) {
        for (var ar = -2; ar <= 2; ar++) {
          for (var ac = -2; ac <= 2; ac++) {
            var adark = (Math.abs(ar) === 2 || Math.abs(ac) === 2 || (ar === 0 && ac === 0));
            setMod(alignPos + ar, alignPos + ac, adark ? 1 : 0, true);
          }
        }
      }

      // Timing patterns
      for (var t = 8; t < size - 8; t++) {
        setMod(6, t, (t % 2 === 0) ? 1 : 0, true);
        setMod(t, 6, (t % 2 === 0) ? 1 : 0, true);
      }

      // Dark module & reserve format info
      setMod(size - 8, 8, 1, true);
      for (var f = 0; f < 9; f++) {
        if (f !== 6) { res[8][f] = true; res[f][8] = true; }
      }
      for (var f2 = 0; f2 < 8; f2++) {
        res[8][size - 1 - f2] = true;
        res[size - 1 - f2][8] = true;
      }

      // Place data bits with mask 0: (r + c) % 2 === 0
      var bitIdx = 0;
      var totalDataBits = finalBytes.length * 8;
      var upward = true;
      for (var rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
        if (rightCol === 6) rightCol = 5;
        for (var step = 0; step < size; step++) {
          var row = upward ? (size - 1 - step) : step;
          for (var dx = 0; dx < 2; dx++) {
            var cc2 = rightCol - dx;
            if (res[row][cc2]) continue;
            var bit = 0;
            if (bitIdx < totalDataBits) {
              bit = (finalBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            if ((row + cc2) % 2 === 0) bit ^= 1;
            mat[row][cc2] = bit;
          }
        }
        upward = !upward;
      }

      // Format info for ECC Level L (01) + Mask 0 (000) => 15-bit BCH + XOR mask = 0x77c4
      var fmtBits = 0x77c4;
      var fmtCoords1 = [
        [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
        [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
      ];
      var fmtCoords2 = [
        [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
        [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
      ];
      for (var fb = 0; fb < 15; fb++) {
        var bVal = (fmtBits >> (14 - fb)) & 1;
        mat[fmtCoords1[fb][0]][fmtCoords1[fb][1]] = bVal;
        mat[fmtCoords2[fb][0]][fmtCoords2[fb][1]] = bVal;
      }

      var quiet = 3;
      var vb = size + quiet * 2;
      var pathParts = [];
      for (var pr = 0; pr < size; pr++) {
        for (var pc = 0; pc < size; pc++) {
          if (mat[pr][pc]) {
            pathParts.push('M' + (pc + quiet) + ',' + (pr + quiet) + 'h1v1h-1z');
          }
        }
      }
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vb + ' ' + vb + '" shape-rendering="crispEdges">' +
        '<rect width="' + vb + '" height="' + vb + '" rx="2" fill="#ffffff"/>' +
        '<path d="' + pathParts.join('') + '" fill="#0b0f19"/>' +
        '</svg>';
    } catch (eQr) {
      return '';
    }
  }

  function resolveHelpContextSection() {
    try {
      var act = typeof getActiveAct === 'function' ? getActiveAct() : null;
      var comp = act && act.component ? String(act.component).toLowerCase() : '';
      if (comp === 'full') return 'card';
      if (comp === 'torrents' || comp === 'torrent') return 'torrents';
      if (comp === 'main') return 'main';
    } catch (e) {}
    return 'quick';
  }

  function getConfiguredHelpBaseUrl() {
    try {
      var acc = typeof getActiveAccount === 'function' ? getActiveAccount() : null;
      var srv = typeof getEffectiveServerUrl === 'function' ? getEffectiveServerUrl(acc) : '';
      srv = String(srv || '').trim().replace(/\/+$/, '');
      if (!srv) return '';
      return srv + '/I.html';
    } catch (e) {
      return '';
    }
  }

  function getHelpGuideUrl(section, deviceMode) {
    var base = getConfiguredHelpBaseUrl();
    if (!base) return '';
    var sec = section || resolveHelpContextSection();
    var dev = deviceMode || (typeof isAndroidTvDevice === 'function' && isAndroidTvDevice() ? 'tv' : 'touch');
    return base + '?section=' + encodeURIComponent(sec) + '&device=' + encodeURIComponent(dev);
  }

  var HELP_STOP_WORDS = { 'и': 1, 'в': 1, 'во': 1, 'на': 1, 'с': 1, 'со': 1, 'к': 1, 'о': 1, 'об': 1, 'по': 1, 'из': 1, 'для': 1, 'как': 1, 'что': 1, 'где': 1, 'не': 1, 'или': 1 };

  function openExternalBrowserUrl(url) {
    var target = String(url || '').trim();
    if (!/^https?:\/\//i.test(target)) return false;
    try {
      if (window.Lampa && Lampa.Android && typeof Lampa.Android.openLink === 'function') {
        Lampa.Android.openLink(target);
        return true;
      }
    } catch (e1) {}
    try {
      if (window.AndroidJS && typeof window.AndroidJS.openLink === 'function') {
        window.AndroidJS.openLink(target);
        return true;
      }
    } catch (e2) {}
    var isAndr = false;
    try {
      isAndr = (window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function' && Lampa.Platform.is('android')) || /Android/i.test(navigator.userAgent || '');
    } catch (e3) {}
    if (!isAndr) {
      try {
        window.open(target, '_blank', 'noopener');
        return true;
      } catch (e4) {}
    }
    if (typeof copyTextToClipboardSafe === 'function' && copyTextToClipboardSafe(target)) {
      noty('Ссылка скопирована — вставьте в браузер');
      return true;
    }
    noty('Откройте в браузере: ' + target);
    return false;
  }

  function openTorsherHelpOverlay(explicitSection) {
    try {
      if (typeof window.$ !== 'function') return;
      var baseUrl = getConfiguredHelpBaseUrl();
      if (!baseUrl) {
        noty('Справка доступна при подключённом сервере синхронизации');
        return;
      }
      $('#ru-help-overlay').remove();

      var prevCtrl = 'content';
      try {
        var cur = window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
        if (cur && cur.name && cur.name !== 'ru_help_overlay') prevCtrl = cur.name;
      } catch (eC) {}

      var activeSec = explicitSection || resolveHelpContextSection();
      if (activeSec === '__force_tv__' || activeSec === '__force_touch__') activeSec = resolveHelpContextSection();
      var isTvDev = (typeof isAndroidTvDevice === 'function' && isAndroidTvDevice());
      var fullUrl = getHelpGuideUrl(activeSec, isTvDev ? 'tv' : 'touch');
      var iframeUrl = fullUrl + (fullUrl.indexOf('?') === -1 ? '?' : '&') + 'embed=1';
      var hideServerUrl = typeof isSyncServerViaCode === 'function' && isSyncServerViaCode();

      var onHelpMessage = null;
      function closeHelp() {
        if (onHelpMessage) {
          try { window.removeEventListener('message', onHelpMessage); } catch (eMsgRm) {}
          onHelpMessage = null;
        }
        try { $('#ru-help-overlay').remove(); } catch (eRm) {}
        try {
          if (typeof backToController === 'function') backToController(prevCtrl || 'content');
          else if (window.Lampa && Lampa.Controller) Lampa.Controller.toggle(prevCtrl || 'content');
        } catch (eBc) {}
      }

      // Единая полная справка I.html на всех устройствах.
      // Справа — панель с QR-кодом (видна на Android TV / Smart TV / ПК и планшете в горизонтальной развёртке;
      // скрывается CSS-правилом на узких/портретных экранах смартфонов).
      var $ov = $(
        '<div id="ru-help-overlay" class="ru-help-overlay">' +
          '<div class="ru-help-topbar">' +
            '<div class="ru-help-title">❓ Справка по Торшеру</div>' +
            '<div class="ru-help-actions">' +
              (hideServerUrl ? '' : '<div class="ru-help-btn selector" data-act="ext">↗ В браузере</div>') +
              '<div class="ru-help-btn ru-help-btn--close selector" data-act="close">✕ Закрыть</div>' +
            '</div>' +
          '</div>' +
          '<div class="ru-help-unified-body">' +
            '<iframe class="ru-help-iframe" src="' + iframeUrl.replace(/"/g, '&quot;') + '" allowfullscreen></iframe>' +
            (hideServerUrl ? '' : (
              '<div class="ru-help-tv-qr">' +
                '<div class="ru-help-qr-title">📱 Удобнее читать на телефоне?</div>' +
                '<div class="ru-help-qr-box"></div>' +
                '<div class="ru-help-qr-hint">Наведите камеру смартфона, чтобы открыть полную инструкцию с поиском</div>' +
                '<div class="ru-help-qr-url"></div>' +
              '</div>'
            )) +
          '</div>' +
        '</div>'
      );

      var $iframe = $ov.find('.ru-help-iframe');
      var $qrBox = $ov.find('.ru-help-qr-box');
      var $qrUrl = $ov.find('.ru-help-qr-url');

      function updateQrPanel() {
        if (hideServerUrl || !$qrBox.length) return;
        var qrLink = getHelpGuideUrl(activeSec, 'touch');
        var svgHtml = buildLocalQrSvg(qrLink);
        if (svgHtml) {
          $qrBox.html(svgHtml);
        } else {
          $qrBox.text('QR недоступен');
        }
        $qrUrl.text((typeof isSyncServerViaCode === 'function' && isSyncServerViaCode()) ? 'Торшер Sync · Справка' : baseUrl.replace(/^https?:\/\//i, ''));
      }
      updateQrPanel();

      function scrollHelpIframe(deltaY) {
        try {
          var fr = $iframe[0];
          if (fr && fr.contentWindow) {
            fr.contentWindow.postMessage({ type: 'torsher_scroll', delta: deltaY }, '*');
          }
        } catch (eSc) {}
      }

      onHelpMessage = function (ev) {
        try {
          var d = ev && ev.data;
          if (d && d.type === 'torsher_open_ext' && d.url) {
            openExternalBrowserUrl(d.url);
          }
        } catch (ePm) {}
      };
      try { window.addEventListener('message', onHelpMessage); } catch (ePmAdd) {}

      $ov.find('[data-act="close"]').on('click hover:enter', closeHelp);
      $ov.find('[data-act="ext"]').on('click hover:enter', function () {
        openExternalBrowserUrl(fullUrl);
      });

      $('body').append($ov);
      if (window.Lampa && Lampa.Controller) {
        Lampa.Controller.add('ru_help_overlay', {
          toggle: function () {
            Lampa.Controller.collectionSet($ov);
            Lampa.Controller.collectionFocus($ov.find('[data-act="close"]')[0], $ov[0]);
          },
          up: function () { scrollHelpIframe(-280); },
          down: function () { scrollHelpIframe(280); },
          left: function () { if (window.Navigator && Navigator.move) Navigator.move('left'); },
          right: function () { if (window.Navigator && Navigator.move) Navigator.move('right'); },
          back: closeHelp
        });
        Lampa.Controller.toggle('ru_help_overlay');
      }
    } catch (e) {
      logWarn('openTorsherHelpOverlay', e);
    }
  }

  function updateHeaderHelpButton() {
    try {
      if (typeof window.$ !== 'function') return;
      var $btn = $('.head__actions .ru-head-help');
      var hasServer = !!getConfiguredHelpBaseUrl();
      if (!hasServer) {
        if ($btn.length) $btn.hide().removeClass('selector');
        return;
      }
      if ($btn.length) {
        $btn.show().addClass('selector');
      }
    } catch (e) {}
  }

  function injectHeaderHelpButton($actions) {
    try {
      if (typeof window.$ !== 'function' || !$actions || !$actions.length) return;
      var hasServer = !!getConfiguredHelpBaseUrl();
      var $existing = $actions.find('.ru-head-help');
      if (!hasServer) {
        if ($existing.length) $existing.hide().removeClass('selector');
        return;
      }
      if ($existing.length) {
        $existing.show().addClass('selector');
        return;
      }
      var $btn = $(
        '<div class="head__action selector ru-head-help" title="Справка по Торшеру">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
            '<circle cx="12" cy="12" r="9.5"></circle>' +
            '<path d="M9.4 9.2a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.3-2.6 3.9"></path>' +
            '<circle cx="12" cy="17.4" r="0.85" fill="currentColor" stroke="none"></circle>' +
          '</svg>' +
        '</div>'
      );
      var lastTap = 0;
      $btn.on('hover:enter click', function (ev) {
        if (ev) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        }
        var now = Date.now();
        if (now - lastTap < 320) return;
        lastTap = now;
        openTorsherHelpOverlay();
      });
      $actions.append($btn);
      if (typeof reorderHeaderActions === 'function') reorderHeaderActions($actions);
    } catch (e) {
      logWarn('injectHeaderHelpButton', e);
    }
  }
