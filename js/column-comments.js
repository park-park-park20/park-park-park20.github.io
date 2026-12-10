/* コラムへの質問・感想欄
 * - <div class="comment-box" data-article="記事名" data-kind="感想" data-title="見出し"></div> に入力欄を作る
 * - 送信先は Googleフォーム「おおさか公園さがし コラムへの質問・感想」（運営者のアカウント）
 * - 届いた内容はサイトには表示しない（運営者だけが読む。答えはコラムで返す）
 * - JavaScript が動かない環境では、フォームを開くリンクだけ出す（HTML に書いた <noscript> 側）
 */
(function () {
  'use strict';

  var FORM_ID = '1FAIpQLSep8VAndakIurwCLS1Wbeu98byL4zp9vcibkrJOUUlE1rKLHA';
  var POST_URL = 'https://docs.google.com/forms/d/e/' + FORM_ID + '/formResponse';
  var ENTRY = { article: 'entry.186282404', kind: 'entry.994853840', text: 'entry.145161767', name: 'entry.1325803803' };
  var KINDS = ['質問', '感想', '聞いてみたいこと'];
  var MAX_TEXT = 1000;
  var MAX_NAME = 30;

  function el(tag, attrs, text) {
    var e = document.createElement(tag), k;
    for (k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  function build(box, index) {
    var article = box.getAttribute('data-article') || document.title;
    var defKind = box.getAttribute('data-kind') || '感想';
    var title = box.getAttribute('data-title') || 'この記事への質問・感想';
    var lead = box.getAttribute('data-lead') ||
      '読んで気になったことや感想を、気軽に送ってください。いただいた質問は、今後のコラムでお答えすることがあります。';
    var pre = 'cc' + index + '-';

    var form = el('form', { 'class': 'comment-form', novalidate: '' });
    form.appendChild(el('h2', { 'class': 'comment-title' }, title));
    form.appendChild(el('p', { 'class': 'comment-lead' }, lead));

    var fs = el('fieldset', { 'class': 'comment-kinds' });
    fs.appendChild(el('legend', null, '種類'));
    KINDS.forEach(function (k, i) {
      var id = pre + 'k' + i;
      var r = el('input', { type: 'radio', name: pre + 'kind', id: id, value: k });
      if (k === defKind) r.checked = true;
      var lb = el('label', { 'for': id });
      lb.appendChild(r);
      lb.appendChild(document.createTextNode(k));
      fs.appendChild(lb);
    });
    form.appendChild(fs);

    var tl = el('label', { 'for': pre + 'text', 'class': 'comment-label' }, '内容');
    var ta = el('textarea', { id: pre + 'text', rows: '5', maxlength: String(MAX_TEXT), required: '',
      placeholder: '例）〇〇はどうなっているんですか？／記事を読んで〇〇だと知りました' });
    form.appendChild(tl);
    form.appendChild(ta);

    var nl = el('label', { 'for': pre + 'name', 'class': 'comment-label' }, 'ニックネーム（任意）');
    var ni = el('input', { id: pre + 'name', type: 'text', maxlength: String(MAX_NAME), autocomplete: 'off' });
    form.appendChild(nl);
    form.appendChild(ni);

    form.appendChild(el('p', { 'class': 'comment-note' },
      '送っていただいた内容はサイトには表示されず、運営者だけが読みます。返信はできないため、お名前・連絡先などの個人情報は書かないでください。'));

    var btn = el('button', { type: 'submit', 'class': 'btn' }, '送信する');
    var msg = el('p', { 'class': 'comment-msg', role: 'status', 'aria-live': 'polite' });
    form.appendChild(btn);
    form.appendChild(msg);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = ta.value.trim();
      if (!text) { msg.className = 'comment-msg is-error'; msg.textContent = '内容を入力してください。'; ta.focus(); return; }
      var checked = form.querySelector('input[name="' + pre + 'kind"]:checked');
      var body = new URLSearchParams();
      body.append(ENTRY.article, article);
      body.append(ENTRY.kind, checked ? checked.value : defKind);
      body.append(ENTRY.text, text.slice(0, MAX_TEXT));
      body.append(ENTRY.name, ni.value.trim().slice(0, MAX_NAME));
      btn.disabled = true;
      msg.className = 'comment-msg';
      msg.textContent = '送信しています…';
      // Googleフォームは別ドメインのため結果は読めない（no-cors）。通信が通れば受け付けとみなす
      fetch(POST_URL, { method: 'POST', mode: 'no-cors', body: body })
        .then(function () {
          form.reset();
          if (checked) checked.checked = true;
          msg.className = 'comment-msg is-ok';
          msg.textContent = '送信しました。ありがとうございます！';
        })
        .catch(function () {
          msg.className = 'comment-msg is-error';
          msg.textContent = '送信できませんでした。時間をおいてもう一度お試しください。';
        })
        .then(function () { btn.disabled = false; });
    });

    box.innerHTML = '';
    box.appendChild(form);
  }

  var boxes = document.querySelectorAll('.comment-box');
  for (var i = 0; i < boxes.length; i++) build(boxes[i], i);
})();
