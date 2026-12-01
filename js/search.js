(() => {
  const form = document.querySelector('#search-form');
  const input = document.querySelector('#search-query');
  const list = document.querySelector('#search-results');
  const status = document.querySelector('#search-status');
  const more = document.querySelector('#load-more');
  const pageSize = 10;
  let all = [];
  let hasCache = false;
  let query = '';
  let shown = pageSize;
  let controller;
  let debounce;
  let version = 0;
  let loading = false;

  function render(note = '') {
    const matching = all.filter(name => name.toLocaleLowerCase().includes(query));
    list.replaceChildren();
    matching.slice(0, shown).forEach(name => {
      const item = document.createElement('li');
      item.textContent = name;
      list.append(item);
    });
    more.hidden = shown >= matching.length;
    more.disabled = loading;
    const remaining = matching.length - shown;
    more.textContent = 'Загрузить ещё ' + Math.min(pageSize, Math.max(0, remaining));
    status.textContent = note || (matching.length
      ? 'Показано ' + Math.min(shown, matching.length) + ' из ' + matching.length
      : 'По вашему запросу ничего не найдено.');
  }

  async function search() {
    clearTimeout(debounce);
    controller?.abort();
    const current = ++version;
    controller = new AbortController();
    query = input.value.trim().toLocaleLowerCase();
    shown = pageSize;
    loading = true;
    if (hasCache) render('Обновление данных…');
    else status.textContent = 'Загрузка пользователей…';
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await LabAPI.request('nickname', controller.signal);
      if (current !== version) return;
      all = data.filter(item => typeof item === 'string');
      hasCache = true;
      loading = false;
      render();
    } catch (error) {
      if (error.name === 'AbortError' || current !== version) return;
      loading = false;
      render(hasCache ? 'Сохранённые данные. Обновить не удалось: ' + error.message
        : 'Не удалось загрузить пользователей: ' + error.message + '. Нажмите поиск для повтора.');
    } finally {
      if (current === version) {
        loading = false;
        list.removeAttribute('aria-busy');
        more.disabled = false;
      }
    }
  }
  form.addEventListener('submit', event => { event.preventDefault(); search(); });
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    controller?.abort();
    version++;
    loading = false;
    query = input.value.trim().toLocaleLowerCase();
    shown = pageSize;
    if (hasCache) render();
    debounce = setTimeout(search, 300);
  });
  more.addEventListener('click', () => {
    // Набор уже загружен сервером целиком: добавляем следующую порцию,
    // сохраняя ранее выведенные элементы.
    const matching = all.filter(name => name.toLocaleLowerCase().includes(query));
    const next = matching.slice(shown, shown + pageSize);
    next.forEach(name => {
      const item = document.createElement('li');
      item.textContent = name;
      list.append(item);
    });
    shown += next.length;
    more.hidden = shown >= matching.length;
    more.textContent = 'Загрузить ещё ' + Math.min(pageSize, matching.length - shown);
    status.textContent = 'Показано ' + Math.min(shown, matching.length) + ' из ' + matching.length;
  });
  search();
})();
