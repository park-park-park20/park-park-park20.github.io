/* 口コミの表示（Googleフォーム → スプレッドシートの「公開用」シートを CSV で読み込む）
 * - 投稿はスプレッドシートに入り、数分でここに表示される（Google 側の公開反映に数分かかる）
 * - 運営者がスプレッドシートの「非表示」列に 1 を入れた投稿は「公開用」シートに出ないので、ここにも出ない
 * - 中身は利用者の投稿なので、必ず esc() してから表示する
 */
(function () {
  'use strict';

  var CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQzf9CkF0Fu367ZVuCXmDCkl1YS22b-1Br90GhkRW0O4SUJ5fWtH99sedJ_ZzQk56_6MUF0Zrpx2UBG/pub?gid=1950794164&single=true&output=csv';  // スプレッドシート「公開用」シートの CSV 公開 URL（未設定なら口コミは「まだありません」表示）
  var FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfXvmP1nJTSmlN2mtjYqtNroQCIyRDbxeuUi2MrlZ1-OLOVgQ/viewform';
  var FORM_PARK_ENTRY = 'entry.651536073';
  var MAX_TEXT = 1000;

  var cache = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // RFC 4180 形式の CSV を読む（"" のエスケープ・セル内の改行に対応）
  function parseCsv(text) {
    var rows = [], row = [], cell = '', q = false, i, c;
    text = String(text).replace(/^﻿/, '');
    for (i = 0; i < text.length; i++) {
      c = text.charAt(i);
      if (q) {
        if (c === '"') {
          if (text.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false;
        } else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text.charAt(i + 1) === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function normName(s) {
    return String(s || '').replace(/[（(].*$/, '').replace(/[\s　]/g, '');
  }

  function toReviews(rows) {
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim(); });
    var col = function (name) { return head.indexOf(name); };
    var iAt = col('posted_at'), iPark = col('park'), iRate = col('rating'), iText = col('text'),
      iNick = col('nickname'), iVis = col('visited');
    if (iPark < 0 || iText < 0) return [];
    var out = [];
    rows.slice(1).forEach(function (r) {
      var park = (r[iPark] || '').trim(), text = (r[iText] || '').trim();
      if (!park || !text) return;
      var rate = parseInt(r[iRate], 10);
      out.push({
        posted: (iAt >= 0 ? r[iAt] || '' : '').trim(),
        park: park, key: normName(park),
        rating: rate >= 1 && rate <= 5 ? rate : null,
        text: text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + '…' : text,
        nickname: (iNick >= 0 ? r[iNick] || '' : '').trim().slice(0, 30),
        visited: (iVis >= 0 ? r[iVis] || '' : '').trim().slice(0, 30)
      });
    });
    out.sort(function (a, b) { return a.posted < b.posted ? 1 : a.posted > b.posted ? -1 : 0; });
    return out;
  }

  function load() {
    if (cache) return cache;
    if (!CSV_URL || !window.fetch) {
      cache = Promise.resolve([]);
      return cache;
    }
    cache = fetch(CSV_URL, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { return toReviews(parseCsv(t)); });
    return cache;
  }

  function writeUrl(label) {
    return FORM_URL + '?usp=pp_url&' + FORM_PARK_ENTRY + '=' + encodeURIComponent(label || '');
  }

  function stars(n) {
    if (!n) return '';
    return '<span class="review-stars" aria-label="おすすめ度 ' + n + '／5">' +
      '★★★★★'.slice(0, n) + '<span class="review-stars-off">' + '★★★★★'.slice(n) + '</span></span>';
  }

  function postedDate(s) {
    var m = String(s).match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    return m ? m[1] + '/' + ('0' + m[2]).slice(-2) + '/' + ('0' + m[3]).slice(-2) : '';
  }

  function itemHtml(rv, parkHtml) {
    var meta = [];
    meta.push(esc(rv.nickname || '匿名さん'));
    if (rv.visited) meta.push('行った時期：' + esc(rv.visited));
    if (postedDate(rv.posted)) meta.push('投稿 ' + esc(postedDate(rv.posted)));
    return '<li class="review">' +
      (parkHtml ? '<p class="review-park">' + parkHtml + '</p>' : '') +
      stars(rv.rating) +
      '<p class="review-text">' + esc(rv.text) + '</p>' +
      '<p class="review-meta">' + meta.join('・') + '</p></li>';
  }

  function averageHtml(list) {
    var rated = list.filter(function (r) { return r.rating; });
    if (!rated.length) return '';
    var avg = rated.reduce(function (s, r) { return s + r.rating; }, 0) / rated.length;
    return '<p class="review-summary">' + stars(Math.round(avg)) + ' <strong>' + avg.toFixed(1) +
      '</strong>（' + list.length + '件の口コミ）</p>';
  }

  // 公園ごとの口コミ欄：<section data-reviews-park="公園名" data-reviews-label="公園名（市区）">
  function mountPark(el) {
    if (!el || el.getAttribute('data-reviews-mounted')) return;
    el.setAttribute('data-reviews-mounted', '1');
    var name = el.getAttribute('data-reviews-park'), label = el.getAttribute('data-reviews-label') || name;
    var listEl = el.querySelector('.review-list'), sumEl = el.querySelector('.review-summary-slot');
    var btn = el.querySelector('.review-write');
    if (btn) btn.setAttribute('href', writeUrl(label));
    load().then(function (all) {
      var key = normName(name);
      var list = all.filter(function (r) { return r.key === key; });
      if (sumEl) sumEl.innerHTML = averageHtml(list);
      listEl.innerHTML = list.length ? list.map(function (r) { return itemHtml(r); }).join('') :
        '<li class="review-empty">まだ口コミはありません。行ったことがあれば、ぜひ最初の口コミを書いてください。</li>';
    }).catch(function () {
      listEl.innerHTML = '<li class="review-empty">口コミを読み込めませんでした。時間をおいて再度お試しください。</li>';
    });
  }

  // 新着の口コミ：<section data-reviews-latest="5">。resolve(name) → {href, id} で公園へのリンクを作る
  function mountLatest(el, resolve) {
    if (!el) return;
    var n = parseInt(el.getAttribute('data-reviews-latest'), 10) || 5;
    var listEl = el.querySelector('.review-list');
    load().then(function (all) {
      var list = all.slice(0, n);
      listEl.innerHTML = list.length ? list.map(function (r) {
        var p = resolve ? resolve(r.key) : null;
        var parkHtml = p ? '<a href="' + esc(p.href) + '"' + (p.id ? ' data-open="' + esc(p.id) + '" data-open-reviews' : '') +
          '>' + esc(r.park.replace(/[（(].*$/, '')) + '</a>' : esc(r.park);
        return itemHtml(r, parkHtml);
      }).join('') : '<li class="review-empty">まだ口コミはありません。各公園の「口コミ」ボタンから投稿できます。</li>';
    }).catch(function () {
      listEl.innerHTML = '<li class="review-empty">口コミを読み込めませんでした。</li>';
    });
  }

  window.ParkReviews = { load: load, mountPark: mountPark, mountLatest: mountLatest, writeUrl: writeUrl, normName: normName };

  // 公園ページ（静的ページ）は読み込み時に自動で表示
  function auto() {
    var els = document.querySelectorAll('[data-reviews-park][data-reviews-auto]');
    for (var i = 0; i < els.length; i++) mountPark(els[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
