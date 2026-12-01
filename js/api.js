// Исходный PHP принимает только POST[type] и возвращает весь набор.
// Фильтрация и пагинация выполняются на клиенте.
window.LabAPI = {
  async request(type, signal) {
    const response = await fetch('ajax.php', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'},
      body: new URLSearchParams({type}),
      signal,
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('Сервер вернул HTTP ' + response.status);
    let data;
    try { data = await response.json(); }
    catch { throw new Error('Сервер не вернул JSON. Откройте проект через PHP-сервер.'); }
    if (!Array.isArray(data)) throw new Error(data.message || 'Неверный формат ответа');
    return data;
  },
};
