const API = window.location.port && window.location.port !== "3000"
  ? `http://${window.location.hostname || "localhost"}:3000/api`
  : "/api";
let token = localStorage.getItem("bookshelf_token");
let currentUser = JSON.parse(localStorage.getItem("bookshelf_user") || "null");
let books = [];
let adminTab = "books";
let toastTimer;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(API + path, { ...options, headers });
  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) logout(false);
    throw new Error(data?.error || `Ошибка запроса (${response.status})`);
  }
  return data;
}

function toast(message, type = "info") {
  const element = $("#toast");
  element.textContent = message;
  element.dataset.type = type;
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 3200);
}

function setUser(user, jwt) {
  currentUser = user;
  token = jwt;
  localStorage.setItem("bookshelf_user", JSON.stringify(user));
  localStorage.setItem("bookshelf_token", jwt);
  updateHeader();
}

function logout(showMessage = true) {
  token = null;
  currentUser = null;
  localStorage.removeItem("bookshelf_token");
  localStorage.removeItem("bookshelf_user");
  updateHeader();
  showView("home");
  if (showMessage) toast("Вы вышли из аккаунта");
}

function updateHeader() {
  $("#authButton").classList.toggle("hidden", !!currentUser);
  $("#userChip").classList.toggle("hidden", !currentUser);
  $(".profile-link").classList.toggle("hidden", !currentUser);
  $$(".admin-only").forEach((element) => element.classList.toggle("hidden", currentUser?.role !== "admin"));
  if (currentUser) {
    $("#userNameTop").textContent = currentUser.name;
    $("#avatarLetter").textContent = currentUser.name.charAt(0).toUpperCase();
  }
}

function showView(name) {
  const titles = { home: "Обзор", catalog: "Каталог книг", loans: "Мои выдачи", profile: "Мой профиль", contacts: "Контакты", admin: "Администрирование" };
  if (name === "admin" && currentUser?.role !== "admin") {
    toast("Раздел доступен только администратору", "error");
    return;
  }
  if (["loans", "profile"].includes(name) && !currentUser) {
    authModal("login");
    return;
  }
  $$(".view").forEach((element) => element.classList.add("hidden"));
  $(`#${name}View`).classList.remove("hidden");
  $$(".nav-item").forEach((element) => element.classList.toggle("active", element.dataset.view === name));
  $("#crumbTitle").textContent = titles[name] || "BookShelf";
  if (name === "catalog") loadCatalog();
  if (name === "loans") loadLoans();
  if (name === "profile") renderProfile();
  if (name === "admin") loadAdmin(adminTab);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function cover(book) {
  if (book.coverUrl) {
    return `<img class="cover-image" src="${escapeHtml(book.coverUrl)}" alt="Обложка: ${escapeHtml(book.title)}" loading="lazy">` +
      `<div class="cover-placeholder hidden">${escapeHtml(book.title?.slice(0, 1) || "B")}</div>`;
  }
  return `<div class="cover-placeholder">${escapeHtml(book.title?.slice(0, 1) || "B")}</div>`;
}

function bookCard(book) {
  return `<article class="book-card">
    <div class="cover-wrap">${cover(book)}<span class="genre-tag">${escapeHtml(book.genre?.name || "Книга")}</span></div>
    <h3 title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</h3>
    <div class="book-author">${escapeHtml(book.author?.name || "Автор не указан")}</div>
    <div class="book-meta"><span>${book.publishedYear || "Год неизвестен"}</span><span class="${book.availableCopies > 0 ? "available" : "unavailable"}">${book.availableCopies > 0 ? `В наличии: ${book.availableCopies}` : "Нет экземпляров"}</span></div>
    <div class="card-actions">
      <button class="small-btn" data-details="${book.id}">Подробнее</button>
      ${currentUser ? `<button class="small-btn primary" data-borrow="${book.id}" ${book.availableCopies < 1 ? "disabled" : ""}>Взять книгу</button>` : ""}
    </div>
  </article>`;
}

async function loadHome() {
  try {
    const [stats, list] = await Promise.all([api("/stats"), api("/books")]);
    $("#statBooks").textContent = stats.books;
    $("#statUsers").textContent = stats.users;
    $("#statLoans").textContent = stats.activeLoans;
    $("#statAuthors").textContent = stats.authors;
    books = list;
    $("#featuredBooks").innerHTML = list.slice(0, 4).map(bookCard).join("") || `<div class="empty-state">Каталог пока пуст. Добавьте первые книги в панели администратора.</div>`;
  } catch (error) {
    $("#featuredBooks").innerHTML = `<div class="empty-state">Не удалось загрузить каталог: ${escapeHtml(error.message)}</div>`;
  }
}

async function loadCatalog() {
  const host = $("#catalogBooks");
  host.innerHTML = `<div class="loading-state"><span class="loader"></span> Загружаем каталог...</div>`;
  try {
    const search = encodeURIComponent($("#searchInput").value.trim());
    const selectedGenre = $("#genreFilter").value;
    const [list, genres] = await Promise.all([api(`/books${search ? `?search=${search}` : ""}`), api("/genres")]);
    books = list;
    const select = $("#genreFilter");
    const oldValue = selectedGenre;
    select.innerHTML = `<option value="">Все жанры</option>` + genres.map((genre) => `<option value="${genre.id}">${escapeHtml(genre.name)}</option>`).join("");
    select.value = genres.some((genre) => genre.id === oldValue) ? oldValue : "";
    const filtered = select.value ? list.filter((book) => book.genreId === select.value) : list;
    host.innerHTML = filtered.map(bookCard).join("") || `<div class="empty-state">По вашему запросу ничего не найдено.</div>`;
    $("#bookCount").textContent = `${filtered.length} ${pluralBooks(filtered.length)}`;
  } catch (error) {
    host.innerHTML = `<div class="empty-state">Не удалось загрузить книги: ${escapeHtml(error.message)}</div>`;
  }
}

function pluralBooks(value) {
  const mod10 = value % 10, mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return "книга";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "книги";
  return "книг";
}

async function loadLoans() {
  if (!currentUser) {
    $("#loansContent").innerHTML = `<div class="empty-state">Войдите в аккаунт, чтобы посмотреть свои выдачи.</div>`;
    return;
  }
  const host = $("#loansContent");
  host.innerHTML = `<div class="loading-state"><span class="loader"></span> Загружаем выдачи...</div>`;
  try {
    const loans = await api("/loans/my");
    host.innerHTML = loans.length ? loans.map((loan) => {
      const active = ["ACTIVE", "OVERDUE"].includes(loan.status);
      const overdue = loan.status === "OVERDUE";
      return `<article class="loan-row">
        <div class="loan-cover">${loan.book.coverUrl ? `<img src="${escapeHtml(loan.book.coverUrl)}" alt="">` : "B"}</div>
        <div class="loan-info"><strong>${escapeHtml(loan.book.title)}</strong><span>${escapeHtml(loan.book.author.name)} · Выдана ${new Date(loan.issuedAt).toLocaleDateString("ru-RU")} · Вернуть до ${new Date(loan.dueAt).toLocaleDateString("ru-RU")}</span></div>
        <span class="status ${overdue ? "status-overdue" : ""}">${overdue ? "Просрочена" : active ? "На руках" : "Возвращена"}</span>
        ${active ? `<button class="small-btn" data-return="${loan.id}">Вернуть</button>` : ""}
      </article>`;
    }).join("") : `<div class="empty-state"><div class="empty-icon">▤</div><h3>Пока нет выданных книг</h3><p>Выберите понравившуюся книгу в каталоге и нажмите «Взять книгу».</p><button class="btn btn-gold" data-go="catalog">Перейти в каталог</button></div>`;
  } catch (error) { host.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`; }
}

function renderProfile() {
  if (!currentUser) return;
  $("#profileContent").innerHTML = `<article class="profile-card">
    <div class="profile-avatar">${escapeHtml(currentUser.name.charAt(0).toUpperCase())}</div>
    <div class="profile-main"><span class="eyebrow">УЧЁТНАЯ ЗАПИСЬ</span><h2>${escapeHtml(currentUser.name)}</h2><p>${escapeHtml(currentUser.email)}</p></div>
    <span class="role-pill ${currentUser.role === "admin" ? "role-admin" : ""}">${currentUser.role === "admin" ? "Администратор" : "Читатель"}</span>
    <div class="profile-details"><div><span>Должность</span><strong>${escapeHtml(currentUser.position || "Читатель")}</strong></div><div><span>Дата регистрации</span><strong>${currentUser.createdAt ? new Date(currentUser.createdAt).toLocaleDateString("ru-RU") : "—"}</strong></div><div><span>Идентификатор</span><strong class="mono">${escapeHtml(currentUser.id)}</strong></div></div>
    <div class="profile-actions"><button class="btn btn-outline" data-go="loans">Мои выдачи</button><button class="btn btn-danger" id="profileLogout">Выйти из аккаунта</button></div>
  </article>`;
  $("#profileLogout").onclick = () => logout();
}

function openModal(content) {
  $("#modalContent").innerHTML = content;
  $("#modal").classList.remove("hidden");
  document.body.classList.add("modal-open");
}
function closeModal() {
  $("#modal").classList.add("hidden");
  document.body.classList.remove("modal-open");
}

function authModal(mode = "login") {
  const isLogin = mode === "login";
  openModal(`<div class="modal-heading-mark">B</div><span class="eyebrow">BOOKSHELF ACCOUNT</span><h2>${isLogin ? "С возвращением" : "Создать аккаунт"}</h2><p class="modal-sub">${isLogin ? "Войдите, чтобы продолжить чтение и управлять выдачами." : "Присоединяйтесь к сообществу читателей BookShelf."}</p>
    <form id="authForm">
      ${!isLogin ? `<label class="field"><span>Ваше имя</span><input name="name" required minlength="2" maxlength="80" autocomplete="name" placeholder="Например, Иван Петров"></label>` : ""}
      <label class="field"><span>Электронная почта</span><input name="email" type="email" required autocomplete="email" placeholder="name@example.com"></label>
      <label class="field"><span>Пароль</span><input name="password" type="password" required minlength="${isLogin ? 1 : 8}" autocomplete="${isLogin ? "current-password" : "new-password"}" placeholder="${isLogin ? "Ваш пароль" : "Не менее 8 символов"}"></label>
      <button class="btn btn-gold modal-submit">${isLogin ? "Войти в аккаунт" : "Зарегистрироваться"}<span>→</span></button>
    </form>
    <div class="switch-auth">${isLogin ? "Ещё нет аккаунта?" : "Уже зарегистрированы?"} <button id="switchAuth">${isLogin ? "Создать аккаунт" : "Войти"}</button></div>`);

  $("#switchAuth").onclick = () => authModal(isLogin ? "register" : "login");
  $("#authForm").onsubmit = async (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const submit = event.currentTarget.querySelector("button[type='submit'],button:not([type])");
    submit.disabled = true;
    submit.textContent = isLogin ? "Входим..." : "Создаём аккаунт...";
    try {
      if (isLogin) {
        const result = await api("/auth/login", { method: "POST", body: JSON.stringify(form) });
        setUser(result.user, result.token);
      } else {
        await api("/auth/register", { method: "POST", body: JSON.stringify(form) });
        const result = await api("/auth/login", { method: "POST", body: JSON.stringify({ email: form.email, password: form.password }) });
        setUser(result.user, result.token);
      }
      closeModal();
      toast(isLogin ? "Вы успешно вошли в аккаунт" : "Аккаунт создан. Добро пожаловать!");
      await loadHome();
      if (!isLogin) showView("profile");
    } catch (error) {
      toast(error.message, "error");
      submit.disabled = false;
      submit.textContent = isLogin ? "Войти в аккаунт →" : "Зарегистрироваться";
    }
  };
}

function detailsModal(id) {
  const book = books.find((item) => item.id === id);
  if (!book) return;
  openModal(`<div class="book-detail">
    <div class="detail-cover">${cover(book)}</div>
    <div class="detail-copy"><span class="eyebrow">${escapeHtml(book.genre.name)}</span><h2>${escapeHtml(book.title)}</h2><p class="modal-sub">${escapeHtml(book.author.name)} · ${book.publishedYear || "Год неизвестен"}</p><span class="status ${book.availableCopies ? "" : "status-overdue"}">${book.availableCopies ? `Доступно экземпляров: ${book.availableCopies}` : "Нет экземпляров"}</span></div>
  </div><div class="detail-description"><h3>О книге</h3><p>${escapeHtml(book.description)}</p><div class="detail-meta"><span>ISBN: <b>${escapeHtml(book.isbn || "не указан")}</b></span><span>Всего экземпляров: <b>${book.totalCopies}</b></span></div></div>
  ${book.hasEbook ? `<div class="ebook-actions"><button class="btn btn-gold modal-submit" id="readEbook">Читать онлайн</button><a class="btn btn-outline modal-submit" href="${API}/books/${book.id}/ebook/download" target="_blank" rel="noopener">Скачать PDF</a></div>` : `<p class="modal-sub modal-hint">Электронная версия пока не добавлена.</p>`}
  ${currentUser ? `<button class="btn btn-gold modal-submit" id="detailBorrow" ${book.availableCopies < 1 ? "disabled" : ""}>Взять книгу на 14 дней →</button>` : `<p class="modal-sub modal-hint">Войдите в аккаунт, чтобы оформить выдачу.</p>`}
  <div id="bookReviews" class="reviews-area"><h3>Отзывы читателей</h3><p>Загружаем отзывы...</p></div>`);
  loadBookReviews(id);
  $("#detailBorrow")?.addEventListener("click", () => borrowBook(id));
  $("#readEbook")?.addEventListener("click", () => readerModal(id));
}

async function loadBookReviews(bookId) {
  const host = $("#bookReviews"); if (!host) return;
  try {
    const data = await api(`/books/${bookId}/reviews`);
    host.innerHTML = `<h3>Отзывы читателей</h3><p class="rating-summary">${data.count ? `★ ${data.average.toFixed(1)} из 5 · ${data.count} отзывов` : "Пока нет опубликованных отзывов"}</p>
      ${currentUser ? `<form id="reviewForm" class="review-form"><label class="field"><span>Оценка</span><select name="rating"><option value="5">★★★★★ — 5</option><option value="4">★★★★ — 4</option><option value="3">★★★ — 3</option><option value="2">★★ — 2</option><option value="1">★ — 1</option></select></label><label class="field"><span>Ваш отзыв</span><textarea name="content" required minlength="3" maxlength="2000" placeholder="Поделитесь впечатлениями о книге..."></textarea></label><button class="btn btn-gold">Отправить на модерацию</button></form>` : `<p class="modal-sub">Войдите, чтобы оставить отзыв.</p>`}
      <div class="review-list">${data.reviews.filter(x => x.approved).map(x => `<article class="review-item"><b>${escapeHtml(x.user.name)}</b><span>${"★".repeat(x.rating)}${"☆".repeat(5-x.rating)}</span><p>${escapeHtml(x.content)}</p></article>`).join("") || "<p class='modal-sub'>Опубликованных отзывов пока нет.</p>"}</div>`;
    $("#reviewForm")?.addEventListener("submit", async e => { e.preventDefault(); const payload=Object.fromEntries(new FormData(e.currentTarget)); payload.rating=Number(payload.rating); try { await api(`/books/${bookId}/reviews`,{method:"POST",body:JSON.stringify(payload)}); toast("Отзыв отправлен на проверку"); loadBookReviews(bookId); } catch(err){toast(err.message,"error");} });
  } catch (error) { host.innerHTML = `<p>${escapeHtml(error.message)}</p>`; }
}

function readerModal(id) {
  const book = books.find((item) => item.id === id);

  if (!book || !book.hasEbook) {
    return toast("Электронный файл не найден", "error");
  }

  openModal(`
    <div class="reader-heading">
      <h2>${escapeHtml(book.title)}</h2>

      <a
        class="btn btn-outline"
        href="${API}/books/${encodeURIComponent(id)}/ebook/download"
        target="_blank"
        rel="noopener"
      >
        Скачать PDF
      </a>
    </div>

    <iframe
      class="pdf-reader"
      title="Чтение: ${escapeHtml(book.title)}"
      src="${API}/books/${encodeURIComponent(id)}/ebook"
    ></iframe>
  `);
}
async function borrowBook(id) {
  if (!currentUser) return authModal("login");
  try {
    await api("/loans", { method: "POST", body: JSON.stringify({ bookId: id }) });
    closeModal();
    toast("Книга оформлена на 14 дней");
    await Promise.all([loadHome(), loadCatalogIfVisible()]);
  } catch (error) { toast(error.message, "error"); }
}

async function loadCatalogIfVisible() {
  if (!$("#catalogView").classList.contains("hidden")) await loadCatalog();
}

async function returnBook(id) {
  try {
    await api(`/loans/${id}/return`, { method: "PATCH", body: "{}" });
    toast("Книга успешно возвращена");
    await Promise.all([loadLoans(), loadHome(), loadCatalogIfVisible()]);
    if (!$("#adminView").classList.contains("hidden")) await loadAdmin("loans");
  } catch (error) { toast(error.message, "error"); }
}


async function addBookModal(book = null) {
  const editing = !!book;

  try {
    const [authors, genres] = await Promise.all([
      api("/authors"),
      api("/genres")
    ]);

    openModal(`
      <span class="eyebrow">КАТАЛОГ БИБЛИОТЕКИ</span>
      <h2>${editing ? "Редактировать книгу" : "Новая книга"}</h2>
      <p class="modal-sub">
        ${editing
          ? "Измените сведения о книге и сохраните результат."
          : "Заполните карточку нового издания."}
      </p>

      <form id="bookForm" class="form-grid">
        <label class="field field-wide">
          <span>Название книги *</span>
          <input name="title" required maxlength="180"
            value="${escapeHtml(book?.title || "")}">
        </label>

        <label class="field field-wide">
          <span>Описание *</span>
          <textarea name="description" required maxlength="10000">${escapeHtml(book?.description || "")}</textarea>
        </label>

        <label class="field">
          <span>Автор *</span>
          <input name="authorName" list="authorSuggestions"
            required maxlength="120" autocomplete="off"
            placeholder="Введите имя автора"
            value="${escapeHtml(book?.author?.name || authors.find((author) => author.id === book?.authorId)?.name || "")}">

          <datalist id="authorSuggestions">
            ${authors.map((author) =>
              `<option value="${escapeHtml(author.name)}"></option>`
            ).join("")}
          </datalist>

          <small class="field-hint">
            Можно выбрать из списка или написать нового автора.
          </small>
        </label>

        <label class="field">
          <span>Жанр *</span>
          <input name="genreName" list="genreSuggestions"
            required maxlength="80" autocomplete="off"
            placeholder="Введите жанр"
            value="${escapeHtml(book?.genre?.name || genres.find((genre) => genre.id === book?.genreId)?.name || "")}">

          <datalist id="genreSuggestions">
            ${genres.map((genre) =>
              `<option value="${escapeHtml(genre.name)}"></option>`
            ).join("")}
          </datalist>

          <small class="field-hint">
            Существующие жанры сохраняются и доступны для повторного выбора.
          </small>
        </label>

        <label class="field field-wide">
          <span>Ссылка на обложку</span>
          <input name="coverUrl" type="url"
            value="${escapeHtml(book?.coverUrl || "")}"
            placeholder="https://example.com/cover.jpg">
        </label>

        <label class="field">
          <span>ISBN</span>
          <input name="isbn" maxlength="30"
            value="${escapeHtml(book?.isbn || "")}">
        </label>

        <label class="field">
          <span>Год публикации</span>
          <input name="publishedYear" type="number"
            min="0" max="2100"
            value="${book?.publishedYear || ""}">
        </label>

        <label class="field field-wide">
          <span>Электронная книга (PDF, до 30 МБ)</span>
          <input name="ebook" type="file" accept="application/pdf,.pdf">
          <small class="field-hint">
            ${book?.ebookPath
              ? "PDF уже загружен. Выберите файл, чтобы заменить его."
              : "Необязательно. Можно добавить PDF сейчас или позже."}
          </small>
        </label>

        <label class="field">
          <span>Всего экземпляров *</span>
          <input name="totalCopies" type="number"
            min="1" max="100000" required
            value="${book?.totalCopies || 1}">
        </label>

        <div class="form-note field-wide">
          Доступное количество пересчитывается автоматически
          с учётом экземпляров, которые сейчас находятся у читателей.
        </div>

        <button type="submit" class="btn btn-gold modal-submit field-wide">
          ${editing ? "Сохранить изменения" : "Добавить книгу"}
        </button>
      </form>
    `);

    const form = $("#bookForm");

    form.onsubmit = async (event) => {
      event.preventDefault();

      // Сохраняем ссылку на форму ДО выполнения await
      const currentForm = event.currentTarget;

      // Сохраняем PDF-файл до начала асинхронных операций
      const ebookFile = currentForm.elements.namedItem("ebook").files[0];

      const raw = Object.fromEntries(new FormData(currentForm));

      const authorName = raw.authorName.trim();
      const genreName = raw.genreName.trim();

      if (!authorName || !genreName) {
        toast("Укажите автора и жанр книги", "error");
        return;
      }

      const submitButton = currentForm.querySelector(
        'button[type="submit"]'
      );

      submitButton.disabled = true;
      submitButton.textContent = "Сохраняем книгу...";

      try {
        const [author, genre] = await Promise.all([
          api("/authors", {
            method: "POST",
            body: JSON.stringify({ name: authorName })
          }),
          api("/genres", {
            method: "POST",
            body: JSON.stringify({ name: genreName })
          })
        ]);

        const payload = {
          title: raw.title,
          description: raw.description,
          authorId: author.id,
          genreId: genre.id,
          publishedYear: raw.publishedYear
            ? Number(raw.publishedYear)
            : null,
          totalCopies: Number(raw.totalCopies),
          coverUrl: raw.coverUrl || null,
          isbn: raw.isbn || null
        };

        const savedBook = await api(
          editing ? `/books/${book.id}` : "/books",
          {
            method: editing ? "PATCH" : "POST",
            body: JSON.stringify(payload)
          }
        );

        // Если пользователь выбрал PDF, загружаем его
        if (ebookFile) {
          const formData = new FormData();
          formData.append("ebook", ebookFile);

          const response = await fetch(
            `${API}/books/${savedBook.id}/ebook`,
            {
              method: "POST",
              headers: token
                ? { Authorization: `Bearer ${token}` }
                : {},
              body: formData
            }
          );

          const result = await response.json().catch(() => ({}));

          if (!response.ok) {
            throw new Error(
              result.error || "Не удалось загрузить PDF"
            );
          }
        }

        closeModal();

        toast(editing ? "Книга обновлена" : "Книга добавлена");

        await Promise.all([
          loadAdmin("books"),
          loadHome(),
          loadCatalogIfVisible()
        ]);

      } catch (error) {
        toast(error.message, "error");

        submitButton.disabled = false;
        submitButton.textContent = editing
          ? "Сохранить изменения"
          : "Добавить книгу";
      }
    };

  } catch (error) {
    toast(error.message, "error");
  }
}


async function loadAdmin(tab = adminTab) {
  adminTab = tab;
  $$(".tab").forEach((element) => element.classList.toggle("active", element.dataset.adminTab === tab));
  const host = $("#adminContent");
  host.innerHTML = `<div class="loading-state"><span class="loader"></span> Загружаем данные...</div>`;
  try {
    if (tab === "books") {
      const list = await api("/books");
      books = list;
      host.innerHTML = `<div class="admin-toolbar"><div><h3>Книжный фонд</h3><p>${list.length} записей в каталоге</p></div><button class="btn btn-gold" id="adminAddBook">＋ Добавить книгу</button></div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>КНИГА</th><th>АВТОР</th><th>ЖАНР</th><th>НАЛИЧИЕ</th><th>ДЕЙСТВИЯ</th></tr></thead><tbody>${list.map((book) => `<tr><td><div class="table-book"><span class="table-book-cover">${escapeHtml(book.title.charAt(0))}</span><b>${escapeHtml(book.title)}</b></div></td><td>${escapeHtml(book.author.name)}</td><td>${escapeHtml(book.genre.name)}</td><td>${book.availableCopies} / ${book.totalCopies}</td><td><button class="table-action" data-edit="${book.id}">Изменить</button><button class="table-action danger-text" data-delete="${book.id}">Удалить</button></td></tr>`).join("") || `<tr><td colspan="5">Каталог пока пуст.</td></tr>`}</tbody></table></div>`;
      $("#adminAddBook").onclick = () => addBookModal();
    } else if (tab === "loans") {
      const list = await api("/admin/loans");
      host.innerHTML = `<div class="admin-toolbar"><div><h3>Выдачи книг</h3><p>Автоматически — через 14 дней; вручную можно архивировать все возвращённые записи</p></div><button class="btn btn-outline" id="archiveOldLoans">Перенести возвращённые в архив</button><span class="count-pill">${list.length} записей</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>ЧИТАТЕЛЬ</th><th>КНИГА</th><th>ВЫДАНА</th><th>СРОК ВОЗВРАТА</th><th>СТАТУС / ДЕЙСТВИЕ</th></tr></thead><tbody>${list.map((loan) => {
        const active = ["ACTIVE", "OVERDUE"].includes(loan.status);
        const overdue = loan.status === "OVERDUE";
        return `<tr><td><b>${escapeHtml(loan.user.name)}</b><small class="table-sub">${escapeHtml(loan.user.email)}</small></td><td>${escapeHtml(loan.book.title)}</td><td>${new Date(loan.issuedAt).toLocaleDateString("ru-RU")}</td><td>${new Date(loan.dueAt).toLocaleDateString("ru-RU")}</td><td><span class="status ${overdue ? "status-overdue" : ""}">${overdue ? "Просрочена" : active ? "На руках" : "Возвращена"}</span>${active ? `<button class="table-action" data-return="${loan.id}">Принять</button>` : ""}</td></tr>`;
      }).join("") || `<tr><td colspan="5">Выдач пока нет.</td></tr>`}</tbody></table></div>`;
      $("#archiveOldLoans").onclick = async () => { if (!confirm("Перенести в архив ВСЕ возвращённые книги независимо от даты? Активные и просроченные выдачи не затрагиваются.")) return; try { const result=await api("/admin/loans/archive",{method:"POST",body:"{}"}); toast(`В архив перенесено: ${result.archived}`); loadAdmin("loans"); } catch(error){toast(error.message,"error");} };
    } else if (tab === "users") {
      const list = await api("/admin/users");
      host.innerHTML = `<div class="admin-toolbar"><div><h3>Пользователи</h3><p>Роли и учётные записи читателей</p></div><span class="count-pill">${list.length} пользователей</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>ИМЯ</th><th>EMAIL</th><th>ДОЛЖНОСТЬ</th><th>РОЛЬ</th><th>ДЕЙСТВИЕ</th></tr></thead><tbody>${list.map((user) => `<tr><td><b>${escapeHtml(user.name)}</b></td><td>${escapeHtml(user.email)}</td><td>${escapeHtml(user.position)}</td><td><span class="role-pill ${user.role === "admin" ? "role-admin" : ""}">${user.role === "admin" ? "Admin" : "User"}</span></td><td>${user.id === currentUser.id ? `<span class="table-sub">Текущий аккаунт</span>` : `<button class="table-action" data-role="${user.id}" data-next-role="${user.role === "admin" ? "user" : "admin"}">${user.role === "admin" ? "Сделать User" : "Назначить Admin"}</button>`}</td></tr>`).join("")}</tbody></table></div>`;
    } else if (tab === "reviews") {
      const list = await api("/admin/reviews");
      host.innerHTML = `<div class="admin-toolbar"><div><h3>Модерация отзывов</h3><p>Публикуйте подходящие отзывы или удаляйте неподходящие</p></div><span class="count-pill">${list.filter(x=>!x.approved).length} ожидают</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>КНИГА / ЧИТАТЕЛЬ</th><th>ОЦЕНКА</th><th>ОТЗЫВ</th><th>СТАТУС / ДЕЙСТВИЯ</th></tr></thead><tbody>${list.map(x=>"<tr><td><b>"+escapeHtml(x.book.title)+"</b><small class=\"table-sub\">"+escapeHtml(x.user.name)+"</small></td><td>"+"★".repeat(x.rating)+"</td><td>"+escapeHtml(x.content)+"</td><td>"+(x.approved?"Опубликован":"На проверке")+" <button class=\"table-action\" data-review-approve=\""+x.id+"\" data-approved=\""+(!x.approved)+"\">"+(x.approved?"Скрыть":"Опубликовать")+"</button><button class=\"table-action danger-text\" data-review-delete=\""+x.id+"\">Удалить</button></td></tr>").join("")||"<tr><td colspan=\"4\">Отзывов пока нет.</td></tr>"}</tbody></table></div>`;
    } else if (tab === "contacts") {
      const list = await api("/admin/contacts");
      host.innerHTML = `<div class="admin-toolbar"><div><h3>Сообщения посетителей</h3><p>Входящие обращения через форму контактов</p></div><span class="count-pill">${list.filter(x=>!x.isRead).length} новых</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>ОТПРАВИТЕЛЬ</th><th>ТЕМА</th><th>СООБЩЕНИЕ</th><th>ДАТА / СТАТУС</th></tr></thead><tbody>${list.map(x=>"<tr><td><b>"+escapeHtml(x.name)+"</b><small class=\"table-sub\">"+escapeHtml(x.email)+"</small></td><td>"+escapeHtml(x.subject)+"</td><td>"+escapeHtml(x.message)+"</td><td>"+new Date(x.createdAt).toLocaleString("ru-RU")+" "+(x.isRead?"Прочитано":"<button class=\"table-action\" data-contact-read=\""+x.id+"\">Отметить прочитанным</button>")+"</td></tr>").join("")||"<tr><td colspan=\"4\">Сообщений пока нет.</td></tr>"}</tbody></table></div>`;
    } else if (tab === "archive") {
      const list = await api("/admin/loans/archive");
      host.innerHTML = `<div class="admin-toolbar"><div><h3>Архив выдач</h3><p>Возвращённые книги, перенесённые из истории вручную или автоматически</p></div><span class="count-pill">${list.length} записей</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>ЧИТАТЕЛЬ</th><th>EMAIL</th><th>КНИГА</th><th>ВЫДАНА</th><th>ВОЗВРАЩЕНА</th></tr></thead><tbody>${list.map(x=>`<tr><td>${escapeHtml(x.userName)}</td><td>${escapeHtml(x.userEmail)}</td><td>${escapeHtml(x.bookTitle)}</td><td>${new Date(x.issuedAt).toLocaleDateString("ru-RU")}</td><td>${new Date(x.returnedAt).toLocaleDateString("ru-RU")}</td></tr>`).join("")||"<tr><td colspan=\"5\">Архив пуст.</td></tr>"}</tbody></table></div>`;
    } else {
      const isAuthors = tab === "authors";
      const list = await api(isAuthors ? "/authors" : "/genres");
      host.innerHTML = `<div class="admin-toolbar"><div><h3>${isAuthors ? "Авторы" : "Жанры"}</h3><p>Справочник ${isAuthors ? "авторов книг" : "литературных категорий"}</p></div><button class="btn btn-gold" id="addTaxonomy">＋ Добавить ${isAuthors ? "автора" : "жанр"}</button></div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>НАЗВАНИЕ</th>${isAuthors ? "<th>БИОГРАФИЯ</th>" : ""}<th>КНИГ</th><th>ДЕЙСТВИЯ</th></tr></thead><tbody>${list.map((item) => `<tr><td><b>${escapeHtml(item.name)}</b></td>${isAuthors ? `<td>${escapeHtml(item.bio || "—")}</td>` : ""}<td>${item._count?.books ?? 0}</td><td><button class="table-action" data-edit-taxonomy="${item.id}" data-type="${tab}">Изменить</button><button class="table-action danger-text" data-delete-taxonomy="${item.id}" data-type="${tab}">Удалить</button></td></tr>`).join("") || `<tr><td colspan="4">Записей пока нет.</td></tr>`}</tbody></table></div>`;
      $("#addTaxonomy").onclick = () => taxonomyModal(tab);
    }
  } catch (error) {
    host.innerHTML = `<div class="empty-state">Не удалось загрузить раздел: ${escapeHtml(error.message)}</div>`;
  }
}

function taxonomyModal(type, item = null) {
  const isAuthor = type === "authors";
  const editing = !!item;
  openModal(`<span class="eyebrow">СПРАВОЧНИК БИБЛИОТЕКИ</span><h2>${editing ? "Редактировать" : "Добавить"} ${isAuthor ? "автора" : "жанр"}</h2><p class="modal-sub">${editing ? "Измените данные записи." : "Новая запись станет доступна при добавлении книги."}</p>
    <form id="taxonomyForm"><label class="field"><span>${isAuthor ? "Имя автора" : "Название жанра"}</span><input name="name" required maxlength="${isAuthor ? 120 : 80}" value="${escapeHtml(item?.name || "")}"></label>
    ${isAuthor ? `<label class="field"><span>Биография</span><textarea name="bio" maxlength="3000">${escapeHtml(item?.bio || "")}</textarea></label>` : ""}
    <button class="btn btn-gold modal-submit">${editing ? "Сохранить изменения" : "Добавить запись"}</button></form>`);
  $("#taxonomyForm").onsubmit = async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    if (!isAuthor && !payload.bio) delete payload.bio;
    if (isAuthor && !payload.bio) payload.bio = null;
    const base = isAuthor ? "/authors" : "/genres";
    try {
      await api(editing ? `${base}/${item.id}` : base, {
        method: editing ? "PATCH" : "POST", body: JSON.stringify(payload)
      });
      closeModal(); toast(editing ? "Запись обновлена" : "Запись добавлена");
      await loadAdmin(type);
    } catch (error) { toast(error.message, "error"); }
  };
}

async function deleteBook(id) {
  if (!confirm("Удалить книгу из каталога? Если у книги есть история выдач, система сохранит её для целостности данных.")) return;
  try {
    await api(`/books/${id}`, { method: "DELETE" });
    toast("Книга удалена");
    await Promise.all([loadAdmin("books"), loadHome(), loadCatalogIfVisible()]);
  } catch (error) { toast(error.message, "error"); }
}

async function deleteTaxonomy(type, id) {
  const label = type === "authors" ? "автора" : "жанр";
  if (!confirm(`Удалить ${label}? Записи, используемые книгами, удалить нельзя.`)) return;
  try {
    await api(`/${type}/${id}`, { method: "DELETE" });
    toast(`${type === "authors" ? "Автор" : "Жанр"} удалён`);
    await loadAdmin(type);
  } catch (error) { toast(error.message, "error"); }
}

document.addEventListener("click", async (event) => {
  const view = event.target.closest("[data-view]")?.dataset.view;
  const go = event.target.closest("[data-go]")?.dataset.go;
  if (view) showView(view);
  if (go) showView(go);
  const detail = event.target.closest("[data-details]")?.dataset.details;
  if (detail) detailsModal(detail);
  const borrow = event.target.closest("[data-borrow]")?.dataset.borrow;
  if (borrow) borrowBook(borrow);
  const returning = event.target.closest("[data-return]")?.dataset.return;
  if (returning) returnBook(returning);
  const edit = event.target.closest("[data-edit]")?.dataset.edit;
  if (edit) addBookModal(books.find((book) => book.id === edit));
  const remove = event.target.closest("[data-delete]")?.dataset.delete;
  if (remove) deleteBook(remove);
  const approveReview = event.target.closest("[data-review-approve]");
  if (approveReview) { try { await api(`/admin/reviews/${approveReview.dataset.reviewApprove}`, {method:"PATCH",body:JSON.stringify({approved:approveReview.dataset.approved === "true"})}); toast("Статус отзыва обновлён"); loadAdmin("reviews"); } catch(error){toast(error.message,"error");} }
  const deleteReview = event.target.closest("[data-review-delete]");
  if (deleteReview && confirm("Удалить этот отзыв?")) { try { await api(`/reviews/${deleteReview.dataset.reviewDelete}`,{method:"DELETE"}); toast("Отзыв удалён"); loadAdmin("reviews"); } catch(error){toast(error.message,"error");} }
  const readContact = event.target.closest("[data-contact-read]");
  if (readContact) { try { await api(`/admin/contacts/${readContact.dataset.contactRead}/read`,{method:"PATCH",body:"{}"}); loadAdmin("contacts"); } catch(error){toast(error.message,"error");} }
  const roleButton = event.target.closest("[data-role]");
  if (roleButton) {
    try {
      await api(`/admin/users/${roleButton.dataset.role}/role`, {
        method: "PATCH", body: JSON.stringify({ role: roleButton.dataset.nextRole })
      });
      toast("Роль пользователя изменена");
      await loadAdmin("users");
    } catch (error) { toast(error.message, "error"); }
  }
  const editTaxonomy = event.target.closest("[data-edit-taxonomy]");
  if (editTaxonomy) {
    const list = await api(editTaxonomy.dataset.type === "authors" ? "/authors" : "/genres");
    const item = list.find((entry) => entry.id === editTaxonomy.dataset.editTaxonomy);
    if (item) taxonomyModal(editTaxonomy.dataset.type, item);
  }
  const removeTaxonomy = event.target.closest("[data-delete-taxonomy]");
  if (removeTaxonomy) deleteTaxonomy(removeTaxonomy.dataset.type, removeTaxonomy.dataset.deleteTaxonomy);
  const tab = event.target.closest("[data-admin-tab]")?.dataset.adminTab;
  if (tab) loadAdmin(tab);
  if (event.target.matches("[data-close]")) closeModal();
});

$("#authButton").onclick = () => authModal("login");
$("#contactForm")?.addEventListener("submit", async e => { e.preventDefault(); const form=e.currentTarget; try { await api("/contacts",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(form)))}); form.reset(); toast("Сообщение отправлено. Спасибо!"); } catch(error){toast(error.message,"error");} });
$("#logoutButton").onclick = () => logout();
$("#addBookButton").onclick = () => addBookModal();
$("#searchInput").addEventListener("input", debounce(loadCatalog, 300));
$("#genreFilter").addEventListener("change", loadCatalog);
document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeModal(); });
document.addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement && event.target.classList.contains("cover-image")) {
    event.target.classList.add("hidden");
    event.target.nextElementSibling?.classList.remove("hidden");
  }
}, true);
function debounce(callback, delay) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => callback(...args), delay); };
}

async function init() {
  updateHeader();
  if (token) {
    try {
      currentUser = await api("/auth/me");
      localStorage.setItem("bookshelf_user", JSON.stringify(currentUser));
      updateHeader();
    } catch { logout(false); }
  }
  await Promise.all([loadHome(), loadCatalogInitialFilters()]);
}

async function loadCatalogInitialFilters() {
  try {
    const genres = await api("/genres");
    $("#genreFilter").innerHTML = `<option value="">Все жанры</option>` + genres.map((genre) => `<option value="${genre.id}">${escapeHtml(genre.name)}</option>`).join("");
  } catch (error) { console.warn("Не удалось загрузить жанры:", error.message); }
}

init();
