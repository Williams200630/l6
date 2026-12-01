(() => {
  const form = document.querySelector('#schedule-filters');
  const subject = document.querySelector('#subject-query');
  const course = document.querySelector('#course');
  const group = document.querySelector('#group');
  const day = document.querySelector('#weekday');
  const list = document.querySelector('#schedule-list');
  const status = document.querySelector('#schedule-status');
  const retry = document.querySelector('#schedule-retry');
  const cookieKey = 'ajaxLabScheduleFilters';
  const weekdays = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  let schedule;
  let bells;
  let week;
  let weekMonday;
  let dateKey = '';
  let savedNote = '';
  let ready = false;
  let subjectDelay;
  [...form.elements].forEach(field => { field.disabled = true; });

  // Считаем календарные недели через UTC-даты без влияния перехода часов.
  function calendarDay(date) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  }
  function monday(date) {
    return calendarDay(date) - ((date.getDay() + 6) % 7) * 86400000;
  }
  function updateDate() {
    const now = new Date();
    dateKey = now.toDateString();
    const [year, month, date] = schedule.academicYearStart.split('-').map(Number);
    const start = new Date(year, month - 1, date);
    weekMonday = monday(now);
    const number = Math.floor((weekMonday - monday(start)) / 604800000) + 1;
    week = number % 2 === 1 ? 'upper' : 'lower';
    const time = document.querySelector('#today');
    time.textContent = now.toLocaleDateString('ru-RU');
    time.dateTime = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    const badge = document.querySelector('#week-type');
    badge.textContent = week === 'upper' ? 'Верхняя неделя' : 'Нижняя неделя';
    badge.title = 'Учебная неделя № ' + number + '. Отсчёт с ' + start.toLocaleDateString('ru-RU');
    badge.setAttribute('aria-label', badge.textContent + ', учебная неделя № ' + number);
    document.querySelector('#week-number').textContent = 'Учебная неделя № ' + number;
  }
  function fillGroups(preferred = '') {
    group.replaceChildren();
    group.add(new Option('Все группы', ''));
    schedule.groups.filter(item => !course.value || String(item.course) === course.value).forEach(item => group.add(new Option(item.name, item.id)));
    if ([...group.options].some(option => option.value === preferred)) group.value = preferred;
  }
  function defaults() {
    subject.value = '';
    course.value = String(schedule.defaultCourse);
    fillGroups(schedule.defaultGroup);
    day.value = String(new Date().getDay());
  }
  function values() {
    return {subject: subject.value, course: course.value, group: group.value, day: day.value};
  }
  function save() {
    document.cookie = cookieKey + '=' + encodeURIComponent(JSON.stringify(values()))
      + '; Max-Age=2592000; Path=' + new URL('.', location.href).pathname + '; SameSite=Lax';
  }
  function restore() {
    const entry = document.cookie.split('; ').find(item => item.startsWith(cookieKey + '='));
    if (!entry) return;
    try {
      const saved = JSON.parse(decodeURIComponent(entry.slice(cookieKey.length + 1)));
      const validCourse = [...course.options].some(option => option.value === saved.course);
      if (validCourse) course.value = saved.course;
      fillGroups(typeof saved.group === 'string' ? saved.group : '');
      if (typeof saved.subject === 'string') subject.value = saved.subject.slice(0, 100);
      if ([...day.options].some(option => option.value === saved.day)) day.value = saved.day;
      [subject, course, group, day].forEach(field => {
        field.classList.add('restored');
        field.title = 'Восстановлено из cookies';
      });
      savedNote = 'Фильтры восстановлены из cookies и отмечены зелёным. ';
    } catch {
      savedNote = 'Сохранённые фильтры повреждены. Применены значения по умолчанию. ';
    }
  }
  function lessonDate(dayNumber) {
    const value = new Date(weekMonday + ((dayNumber + 6) % 7) * 86400000);
    return value.toLocaleDateString('ru-RU', {timeZone: 'UTC'});
  }
  function render() {
    const query = subject.value.trim().toLocaleLowerCase();
    const filtered = schedule.lessons.filter(item =>
      (!query || item.subject.toLocaleLowerCase().includes(query))
      && (!course.value || String(item.course) === course.value)
      && (!group.value || item.group === group.value)
      && (day.value === '' || String(item.day) === day.value)
      && (item.week === 'both' || item.week === week)
    ).sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7) || a.pair - b.pair || a.group.localeCompare(b.group));
    list.replaceChildren();
    filtered.forEach((item, index) => {
      const bell = bells.periods.find(period => period.pair === item.pair);
      const wrapper = document.createElement('article');
      wrapper.className = 'lesson';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lesson-toggle';
      const panelId = 'lesson-detail-' + index;
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', panelId);
      button.id = 'lesson-toggle-' + index;
      function cell(text, detail) {
        const element = document.createElement('span');
        element.append(document.createTextNode(text));
        if (detail) {
          const small = document.createElement('small');
          small.textContent = detail;
          element.append(small);
        }
        return element;
      }
      const room = cell('ауд. ' + item.room);
      room.className = 'room';
      button.append(cell(weekdays[item.day], lessonDate(item.day)), cell(item.pair + ' пара', bell.start + '–' + bell.end), cell(item.subject, item.teacher), room);
      const panel = document.createElement('div');
      panel.id = panelId;
      panel.hidden = true;
      panel.className = 'lesson-details';
      panel.setAttribute('role', 'region');
      panel.setAttribute('aria-labelledby', button.id);
      const details = document.createElement('dl');
      const groupName = schedule.groups.find(group => group.id === item.group).name;
      for (const [label, value] of [['Предмет', item.subject], ['Тип занятия', item.kind], ['Преподаватель', item.teacher], ['Курс и группа', item.course + ' курс, ' + groupName], ['Аудитория', item.room], ['Время', bell.start + '–' + bell.end], ['Учебная неделя', item.week === 'both' ? 'Каждая' : item.week === 'upper' ? 'Верхняя' : 'Нижняя'], ['Примечание', item.note]]) {
        const term = document.createElement('dt');
        term.textContent = label;
        const definition = document.createElement('dd');
        definition.textContent = value;
        details.append(term, definition);
      }
      panel.append(details);
      button.addEventListener('click', () => {
        const open = button.getAttribute('aria-expanded') !== 'true';
        list.querySelectorAll('.lesson-toggle').forEach(toggle => {
          toggle.setAttribute('aria-expanded', 'false');
          document.getElementById(toggle.getAttribute('aria-controls')).hidden = true;
        });
        button.setAttribute('aria-expanded', String(open));
        panel.hidden = !open;
      });
      wrapper.append(button, panel);
      list.append(wrapper);
    });
    status.textContent = savedNote + (filtered.length ? 'Занятий найдено: ' + filtered.length : 'На выбранный день и набор фильтров занятий нет.');
  }
  function changed(field) {
    field.classList.remove('restored');
    field.removeAttribute('title');
    savedNote = '';
    save();
    render();
  }
  course.addEventListener('change', () => {
    const previous = group.value;
    fillGroups(previous);
    group.classList.remove('restored');
    group.removeAttribute('title');
    changed(course);
  });
  [group, day].forEach(field => field.addEventListener('change', () => changed(field)));
  subject.addEventListener('input', () => {
    clearTimeout(subjectDelay);
    subjectDelay = setTimeout(() => changed(subject), 200);
  });
  form.addEventListener('submit', event => { event.preventDefault(); clearTimeout(subjectDelay); if (ready) changed(subject); });
  document.querySelector('#reset-filters').addEventListener('click', () => {
    if (!ready) return;
    defaults();
    [subject, course, group, day].forEach(field => { field.classList.remove('restored'); field.removeAttribute('title'); });
    savedNote = '';
    save();
    render();
  });
  async function load() {
    status.textContent = 'Загрузка расписания…';
    retry.hidden = true;
    try {
      const responses = await Promise.all(['data/schedule.json', 'data/bells.json'].map(url => fetch(url, {cache: 'no-store'})));
      if (responses.some(response => !response.ok)) throw new Error('Не удалось получить JSON-файлы.');
      [schedule, bells] = await Promise.all(responses.map(response => response.json()));
      if (!Array.isArray(schedule.lessons) || !Array.isArray(schedule.groups) || !Array.isArray(bells.periods)) throw new Error('Проверьте структуру JSON.');
      course.replaceChildren();
      course.add(new Option('Все курсы', ''));
      [...new Set(schedule.groups.map(group => group.course))].sort((a,b) => a-b).forEach(value => course.add(new Option(value + ' курс', String(value))));
      updateDate();
      defaults();
      restore();
      ready = true;
      [...form.elements].forEach(field => { field.disabled = false; });
      render();
    } catch (error) {
      status.textContent = 'Ошибка: ' + error.message + ' Откройте страницу через локальный веб-сервер.';
      retry.hidden = false;
    }
  }
  retry.addEventListener('click', load);
  document.querySelector('#week-type').addEventListener('click', () => {
    document.querySelector('#week-number').textContent = document.querySelector('#week-type').title;
  });
  setInterval(() => {
    if (ready && new Date().toDateString() !== dateKey) {
      updateDate();
      render();
    }
  }, 30000);
  load();
})();
