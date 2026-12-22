(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const pad = (n) => String(n).padStart(2, '0');

  // ---- Время в Караганде ----
  // UTC+5 задан числом: в старых браузерах для Алматы ещё записано UTC+6.
  function nowKrg() {
    const d = new Date(Date.now() + 5 * 36e5);
    return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }

  // ---- Открыто / закрыто ----
  const status = $('[data-status]');
  function paintStatus() {
    const m = nowKrg().min;
    const open = m >= 11 * 60 && m < 23 * 60 + 45;
    if (status.dataset.open === String(open)) return;
    status.dataset.open = String(open);
    status.textContent = open ? 'Открыто до 23:45' : 'Закрыто, откроемся в 11:00';
  }
  if (status) { paintStatus(); setInterval(paintStatus, 60000); }

  // ---- Вкладки меню ----
  const tabs = $$('[data-tabs] .tab');
  const panels = $$('[data-panels] .panel');
  function select(id, focus) {
    tabs.forEach((t) => {
      const on = t.getAttribute('aria-controls') === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (on && focus) t.focus();
    });
    panels.forEach((p) => p.toggleAttribute('data-hidden', p.id !== id));
  }
  tabs.forEach((t, i) => {
    t.tabIndex = i === 0 ? 0 : -1;
    t.addEventListener('click', (e) => {
      e.preventDefault();
      clearSearch();
      select(t.getAttribute('aria-controls'));
      history.replaceState(null, '', '#' + t.getAttribute('aria-controls'));
      // Начало раздела не должно прятаться под липкими вкладками.
      const gap = document.getElementById(t.getAttribute('aria-controls')).getBoundingClientRect().top - tablist.getBoundingClientRect().bottom;
      if (gap < 0 || gap > innerHeight / 2) scrollBy({ top: gap, behavior: 'smooth' });
    });
    t.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const n = tabs[(i + d + tabs.length) % tabs.length];
      select(n.getAttribute('aria-controls'), true);
    });
  });
  if (location.hash.startsWith('#m-') && $(location.hash)) select(location.hash.slice(1));

  // ---- Поиск по меню ----
  const input = $('[data-search-input]');
  const empty = $('[data-search-empty]');
  const tablist = $('[data-tabs]');
  let current = null;
  function clearSearch() {
    if (!input.value) return;
    input.value = '';
    runSearch();
  }
  function runSearch() {
    const q = input.value.trim().toLowerCase().replace(/ё/g, 'е');
    const dishes = $$('.panel .dish');
    if (q.length < 2) {
      dishes.forEach((d) => { d.hidden = false; });
      $$('.panel__group').forEach((g) => { g.hidden = false; });
      tablist.removeAttribute('data-searching');
      empty.hidden = true;
      if (current) { select(current); current = null; }
      return;
    }
    if (!current) current = (tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]).getAttribute('aria-controls');
    tablist.setAttribute('data-searching', '');
    let total = 0;
    panels.forEach((p) => {
      let hits = 0;
      $$('.dish', p).forEach((d) => {
        const ok = d.dataset.search.replace(/ё/g, 'е').replace(/\s/g, ' ').includes(q);
        d.hidden = !ok;
        if (ok) hits++;
      });
      $$('.panel__group', p).forEach((g) => {
        const list = g.nextElementSibling;
        g.hidden = !$$('.dish', list).some((d) => !d.hidden);
      });
      p.toggleAttribute('data-hidden', hits === 0);
      total += hits;
    });
    empty.hidden = total > 0;
  }
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(runSearch, 120); });

  // ---- Фото крупно ----
  const box = $('[data-lightbox]');
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-photo]');
    if (!b || !box.showModal) return;
    $('[data-lightbox-img]').src = b.dataset.photo;
    $('[data-lightbox-img]').alt = b.dataset.caption;
    $('[data-lightbox-cap]').textContent = b.dataset.caption;
    box.showModal();
  });
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });

  const hm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  const money = (n) => `${n.toLocaleString('ru-RU')} ₸`;
  function plural(n, one, few, many) {
    const a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
  }
  function openWhatsApp(lines) {
    const url = `https://wa.me/${window.SITE_WA}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener');
    return url;
  }

  // ---- Мой заказ ----
  const STORE = 'sh-order';
  let order = [];
  // Старый заказ сверяем с меню на странице: цена могла измениться, а блюдо исчезнуть.
  const addBtns = $$('[data-add]');
  const keyOf = (b) => [b.dataset.cat, b.dataset.name, b.dataset.variant].join('|');
  const goods = new Map(addBtns.map((b) => [keyOf(b), { key: keyOf(b), cat: b.dataset.cat, name: b.dataset.name, variant: b.dataset.variant, price: +b.dataset.price }]));
  try {
    order = JSON.parse(localStorage.getItem(STORE) || '[]')
      .filter(([k, q]) => goods.has(k) && Number.isInteger(q) && q > 0 && q < 100)
      .map(([k, q]) => ({ ...goods.get(k), qty: q }));
  } catch { order = []; }
  const cart = $('[data-cart]');
  const count = () => order.reduce((n, x) => n + x.qty, 0);
  const sum = () => order.reduce((n, x) => n + x.qty * x.price, 0);
  const summary = () => `${count()} ${plural(count(), 'позиция', 'позиции', 'позиций')} на ${money(sum())}`;

  function change(key, d) {
    let x = order.find((o) => o.key === key);
    if (!x) { x = { ...goods.get(key), qty: 0 }; order.push(x); }
    x.qty = Math.min(99, x.qty + d);
    order = order.filter((o) => o.qty > 0);
    paintOrder();
    $('[data-cart-live]').textContent = count() ? `${x.name}: ${x.qty}. В заказе ${summary()}` : 'Заказ пуст';
  }
  function paintOrder() {
    try { localStorage.setItem(STORE, JSON.stringify(order.map((o) => [o.key, o.qty]))); } catch { /* приватный режим */ }
    addBtns.forEach((b) => {
      const x = order.find((o) => o.key === keyOf(b));
      b.toggleAttribute('data-on', !!x);
      $('[data-n]', b).textContent = x ? x.qty : '+';
    });
    const has = order.length > 0;
    $('[data-cartbar]').hidden = !has;
    $('[data-cartbar-sum]').textContent = has ? `${count()} · ${money(sum())}` : '';
    $('[data-cart-empty]').hidden = has;
    $('[data-cart-full]').hidden = !has;
    $('[data-cart-total]').textContent = money(sum());
    $('[data-attached]').hidden = !has;
    $('[data-attached-text]').textContent = has ? `К заявке приложим заказ: ${summary()}.` : '';
    $('[data-cart-list]').replaceChildren(...order.map((o) => {
      const li = document.createElement('li');
      li.className = 'cart__item';
      const name = document.createElement('p');
      name.className = 'cart__name';
      name.textContent = o.name;
      const small = document.createElement('small');
      small.textContent = [o.cat, o.variant, money(o.price * o.qty)].filter(Boolean).join(', ');
      name.append(small);
      const qty = document.createElement('div');
      qty.className = 'cart__qty';
      const btn = (text, d, label) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = text; b.dataset.key = o.key; b.dataset.step = d;
        b.setAttribute('aria-label', `${label}: ${o.name}`);
        return b;
      };
      const out = document.createElement('output');
      out.textContent = o.qty;
      qty.append(btn('−', -1, 'Убрать одну'), out, btn('+', 1, 'Добавить ещё'));
      li.append(name, qty);
      return li;
    }));
  }
  function orderLines() {
    const cats = [...new Set(order.map((o) => o.cat))];
    return [...cats.flatMap((c) => [`${c}:`, ...order.filter((o) => o.cat === c).map((o) => `– ${o.name}${o.variant ? ` (${o.variant})` : ''} × ${o.qty} = ${money(o.price * o.qty)}`)]), `Сумма по меню: ${money(sum())}`];
  }
  addBtns.forEach((b) => b.addEventListener('click', () => change(keyOf(b), 1)));
  $('[data-cart-list]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]');
    if (!b) return;
    const { key, step } = b.dataset;
    change(key, +step);
    // Список перерисован: возвращаем фокус на ту же кнопку.
    ($$('[data-step]', cart).find((x) => x.dataset.key === key && x.dataset.step === step) || $('[data-cart-close]')).focus();
  });
  $$('[data-cart-open]').forEach((b) => b.addEventListener('click', () => cart.showModal()));
  $('[data-cart-close]').addEventListener('click', () => cart.close());
  cart.addEventListener('click', (e) => { if (e.target === cart && e.offsetX < 0) cart.close(); });
  $('[data-cart-clear]').addEventListener('click', () => { order = []; paintOrder(); $('[data-cart-close]').focus(); });
  $('[data-cart-book]').addEventListener('click', () => { cart.close(); $('#book').scrollIntoView(); });
  const delivery = $('[data-delivery]');
  const address = delivery.elements.address;
  function addressErr(msg) {
    $('[data-err-address]').textContent = msg;
    address.setAttribute('aria-invalid', String(!!msg));
    if (msg) address.setAttribute('aria-describedby', 'err-address'); else address.removeAttribute('aria-describedby');
  }
  address.addEventListener('input', () => addressErr(''));
  delivery.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!address.value.trim()) { addressErr('Куда привезти заказ?'); address.focus(); return; }
    openWhatsApp(['Здравствуйте! Хочу заказать доставку из Шашлык House.', ...orderLines(), `Адрес: ${address.value.trim()}`]);
  });
  paintOrder();
  // В форме брони сумма заказа уже показана, а панель закрывала бы кнопку отправки.
  new IntersectionObserver(([e]) => $('[data-cartbar]').toggleAttribute('data-away', e.isIntersecting)).observe($('[data-book]'));

  // ---- Бронь ----
  const form = $('[data-book]');
  const f = form.elements;
  const done = $('[data-done]', form);
  const FIRST = 11 * 60, LAST = 22 * 60 + 30, LEAD = 30; // кухня до 23:00; на сегодня минимум за полчаса

  const slots = (iso) => {
    const n = nowKrg();
    const from = iso === n.date ? n.min + LEAD : iso < n.date ? Infinity : 0;
    const res = [];
    for (let m = FIRST; m <= LAST; m += 30) if (m >= from) res.push(hm(m));
    return res;
  };
  function firstDate() {
    const n = nowKrg();
    if (slots(n.date).length) return n.date;
    return new Date(Date.parse(n.date) + 864e5).toISOString().slice(0, 10);
  }
  function paintTimes() {
    const list = slots(f.date.value || firstDate());
    const want = f.time.value || '19:00';
    f.time.replaceChildren(...list.map((v) => new Option(v, v)));
    f.time.disabled = !list.length;
    if (list.length) f.time.value = list.includes(want) ? want : list[0];
  }
  f.date.min = firstDate();
  f.date.value = firstDate();
  paintTimes();
  f.date.addEventListener('change', paintTimes);

  const kind = () => f.kind.value;
  function paintKind() {
    $$('[data-only]', form).forEach((el) => { el.hidden = el.dataset.only !== kind(); });
    // VIP-комнаты и детская площадка есть только на Нуржанова.
    $('[data-zone]', form).hidden = f.branch.selectedIndex !== 0;
  }
  form.addEventListener('change', (e) => { if (e.target.name === 'kind' || e.target.name === 'branch') paintKind(); });
  $$('[data-kind-link]').forEach((a) => a.addEventListener('click', () => { f.kind.value = a.dataset.kindLink; paintKind(); }));
  paintKind();

  const digits = (s) => s.replace(/\D/g, '');
  function normPhone(s) {
    let d = digits(s);
    if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
    if (d.length === 10) d = '7' + d;
    return d.length === 11 && d[0] === '7' ? d : '';
  }
  f.phone.addEventListener('blur', () => {
    const d = normPhone(f.phone.value);
    if (d) f.phone.value = `+7 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}`;
  });

  function setErr(name, msg) {
    const el = f[name];
    const box = $(`[data-err="${name}"]`, form);
    if (box) box.textContent = msg || '';
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (box) { box.id = 'err-' + name; if (msg) el.setAttribute('aria-describedby', box.id); else el.removeAttribute('aria-describedby'); }
    return !msg;
  }
  function validate() {
    const res = [];
    const free = f.date.value ? slots(f.date.value) : [];
    res.push(['date', setErr('date', !f.date.value ? 'Выберите дату' : f.date.value < nowKrg().date ? 'Эта дата уже прошла' : !free.length ? 'На сегодня бронь закрыта, выберите другой день' : '')]);
    res.push(['time', setErr('time', free.length && !free.includes(f.time.value) ? 'Это время уже прошло, выберите другое' : '')]);
    const g = +f.guests.value;
    res.push(['guests', setErr('guests', !Number.isInteger(g) || g < 1 ? 'Сколько будет гостей?' : g > 150 ? 'Для такой компании позвоните администратору' : '')]);
    res.push(['name', setErr('name', f.name.value.trim() ? '' : 'Как к вам обращаться?')]);
    res.push(['phone', setErr('phone', normPhone(f.phone.value) ? '' : 'Нужен номер вида +7 7XX XXX XX XX')]);
    const bad = res.find(([, ok]) => !ok);
    if (bad) f[bad[0]].focus();
    return !bad;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    done.hidden = true;
    if (!validate()) return;
    const [y, m, d] = f.date.value.split('-').map(Number);
    const wd = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
    const table = kind() === 'table';
    const lines = [
      table ? 'Здравствуйте! Хочу забронировать стол в Шашлык House.' : 'Здравствуйте! Хочу провести банкет в Шашлык House.',
      `Филиал: ${table ? f.branch.value : 'Нуржанова, 52/1'}`,
      `Дата: ${pad(d)}.${pad(m)}.${y} (${wd})`,
      `Время: ${f.time.value}`,
      `Гостей: ${f.guests.value}`,
    ];
    if (!table) lines.push(`Повод: ${f.occasion.value}`);
    else if (f.branch.selectedIndex === 0) lines.push(`Где сесть: ${f.zone.value}`);
    lines.push(`Имя: ${f.name.value.trim()}`, `Телефон: +${normPhone(f.phone.value)}`);
    if (f.note.value.trim()) lines.push(`Пожелания: ${f.note.value.trim()}`);
    if (order.length) lines.push('', 'Предзаказ', ...orderLines());
    $('[data-wa-link]', form).href = openWhatsApp(lines);
    done.hidden = false;
    done.focus();
  });
  ['date', 'time', 'guests', 'name', 'phone'].forEach((n) => f[n].addEventListener('input', () => {
    if (f[n].getAttribute('aria-invalid') === 'true') setErr(n, '');
  }));
})();
