(() => {
  const input = document.querySelector('#news-query');
  const list = document.querySelector('#news-list');
  const pages = document.querySelector('#pagination');
  const status = document.querySelector('#news-status');
  const retry = document.querySelector('#news-retry');
  const dialog = document.querySelector('#news-dialog');
  const dialogTitle = document.querySelector('#dialog-title');
  const dialogStatus = document.querySelector('#dialog-status');
  const dialogBody = document.querySelector('#dialog-body');
  const dialogRetry = document.querySelector('#dialog-retry');
  let items = [];
  let page = 1;
  let query = '';
  let controller;
  let modalController;
  let version = 0;
  let modalVersion = 0;
  let debounce;
  let selected = null;
  let hasCache = false;
  let trigger = null;
  const pageSize = 5;

  function normalize(data) {
    return data.filter(item => item && typeof item.title === 'string' && typeof item.body === 'string');
  }
  function matching() {
    return items.filter(item => (item.title + ' ' + item.body).toLocaleLowerCase().includes(query));
  }
  function render(note = '') {
    const filtered = matching();
    const count = Math.ceil(filtered.length / pageSize);
    page = Math.max(1, Math.min(page, count || 1));
    list.replaceChildren();
    filtered.slice((page - 1) * pageSize, page * pageSize).forEach(item => {
      const card = document.createElement('article');
      card.className = 'news-card';
      const title = document.createElement('h2');
      title.textContent = item.title;
      const excerpt = document.createElement('p');
      excerpt.textContent = item.body.length > 150 ? item.body.slice(0, 150) + '…' : item.body;
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'Прочитать больше';
      open.setAttribute('aria-label', 'Прочитать больше: ' + item.title);
      open.addEventListener('click', () => {
        selected = item;
        trigger = open;
        dialogTitle.textContent = item.title;
        dialog.showModal();
        loadDetail();
      });
      card.append(title, excerpt, open);
      list.append(card);
    });
    pages.replaceChildren();
    if (count > 1) {
      function pageButton(label, target, disabled = false, current = false) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.disabled = disabled;
        if (current) button.setAttribute('aria-current', 'page');
        button.addEventListener('click', () => load(target));
        pages.append(button);
      }
      pageButton('Назад', page - 1, page === 1);
      for (let number = 1; number <= count; number++) pageButton(String(number), number, false, number === page);
      pageButton('Вперёд', page + 1, page === count);
    }
    status.textContent = note || (filtered.length ? 'Новостей найдено: ' + filtered.length + ' · страница ' + page + ' из ' + count : 'Новости не найдены.');
  }
  async function load(targetPage = 1) {
    clearTimeout(debounce);
    controller?.abort();
    controller = new AbortController();
    const current = ++version;
    page = targetPage;
    query = input.value.trim().toLocaleLowerCase();
    retry.hidden = true;
    if (hasCache) render('Обновление новостей…');
    else status.textContent = 'Загрузка новостей…';
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await LabAPI.request('news', controller.signal);
      if (current !== version) return;
      items = normalize(data);
      hasCache = true;
      render();
    } catch (error) {
      if (error.name === 'AbortError' || current !== version) return;
      render((hasCache ? 'Показаны ранее загруженные новости. ' : '') + 'Ошибка: ' + error.message);
      retry.hidden = false;
    } finally {
      if (current === version) list.removeAttribute('aria-busy');
    }
  }
  async function loadDetail() {
    modalController?.abort();
    modalController = new AbortController();
    const current = ++modalVersion;
    dialogBody.replaceChildren();
    dialogStatus.textContent = 'Загрузка полного текста…';
    dialogRetry.hidden = true;
    try {
      // Исходный PHP не принимает id: получаем свежий набор и находим новость.
      const data = normalize(await LabAPI.request('news', modalController.signal));
      if (current !== modalVersion || !dialog.open) return;
      const item = data.find(item => item.title === selected.title && item.body === selected.body)
        || data.find(item => item.title === selected.title);
      if (!item) throw new Error('Новость больше недоступна.');
      dialogTitle.textContent = item.title;
      dialogBody.textContent = item.body;
      dialogStatus.textContent = '';
    } catch (error) {
      if (error.name === 'AbortError' || current !== modalVersion) return;
      dialogStatus.textContent = 'Не удалось загрузить новость: ' + error.message;
      dialogRetry.hidden = false;
    }
  }
  document.querySelector('#news-search').addEventListener('submit', event => { event.preventDefault(); load(1); });
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    controller?.abort();
    version++;
    query = input.value.trim().toLocaleLowerCase();
    page = 1;
    if (hasCache) render();
    debounce = setTimeout(() => load(1), 300);
  });
  retry.addEventListener('click', () => load(page));
  dialogRetry.addEventListener('click', loadDetail);
  document.querySelector('#dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    const bounds = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
  });
  dialog.addEventListener('close', () => {
    modalController?.abort();
    modalVersion++;
    if (trigger?.isConnected) trigger.focus();
  });
  load();
})();
