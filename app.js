const districtsByCity = {
  "Ankara": [
    "Akyurt", "Altındağ", "Ayaş", "Bala", "Beypazarı", "Çamlıdere", "Çankaya", "Çubuk",
    "Elmadağ", "Etimesgut", "Evren", "Gölbaşı", "Güdül", "Haymana", "Kalecik",
    "Kahramankazan", "Keçiören", "Kızılcahamam", "Mamak", "Nallıhan", "Polatlı",
    "Pursaklar", "Sincan", "Şereflikoçhisar", "Yenimahalle"
  ],
  "İstanbul": [
    "Adalar", "Arnavutköy", "Ataşehir", "Avcılar", "Bağcılar", "Bahçelievler", "Bakırköy",
    "Başakşehir", "Bayrampaşa", "Beşiktaş", "Beykoz", "Beylikdüzü", "Beyoğlu",
    "Büyükçekmece", "Çatalca", "Çekmeköy", "Esenler", "Esenyurt", "Eyüpsultan", "Fatih",
    "Gaziosmanpaşa", "Güngören", "Kadıköy", "Kağıthane", "Kartal", "Küçükçekmece",
    "Maltepe", "Pendik", "Sancaktepe", "Sarıyer", "Silivri", "Sultanbeyli", "Sultangazi",
    "Şile", "Şişli", "Tuzla", "Ümraniye", "Üsküdar", "Zeytinburnu"
  ],
  "Tekirdağ": [
    "Çerkezköy", "Çorlu", "Ergene", "Hayrabolu", "Kapaklı", "Malkara",
    "Marmaraereğlisi", "Muratlı", "Saray", "Süleymanpaşa", "Şarköy"
  ]
};

const profileCities = {
  architecture: ["Ankara", "İstanbul"],
  cs_student: ["Tekirdağ", "İstanbul"]
};

const profileNames = {
  architecture: "Mimarlık · tam zamanlı",
  cs_student: "Bilgisayar mühendisliği · staj"
};

const profileButtons = [...document.querySelectorAll(".profile-card")];
const filterForm = document.querySelector("#filters");
const citySelect = document.querySelector("#city-select");
const districtMenu = document.querySelector("#district-menu");
const districtToggle = document.querySelector("#district-toggle");
const districtOptions = document.querySelector("#district-options");
const allDistricts = document.querySelector("#select-all-districts");
const searchButton = document.querySelector("#search-button");
const formError = document.querySelector("#form-error");
const resultsSection = document.querySelector("#results-section");
const resultsList = document.querySelector("#results-list");
const searchStatus = document.querySelector("#search-status");
const emptyState = document.querySelector("#empty-state");
const googleLink = document.querySelector("#google-link");
let selectedProfile = "";

function setProfile(profile) {
  selectedProfile = profile;
  profileButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.profile === profile));
  });
  citySelect.replaceChildren(new Option("İl seç", "", true, true));
  citySelect.options[0].disabled = true;
  profileCities[profile].forEach((city) => citySelect.add(new Option(city, city)));
  filterForm.classList.remove("hidden");
  document.querySelector("#period-field").classList.toggle("hidden", profile !== "cs_student");
  document.querySelector("#filter-description").textContent = profile === "architecture"
    ? "Tam zamanlı mimarlık ilanları için il ve ilçeyi seç."
    : "Staj dönemini, ili ve ilçeyi seç.";
  citySelect.value = "";
  districtToggle.disabled = true;
  districtToggle.querySelector("#district-summary").textContent = "Önce il seç";
  districtOptions.replaceChildren();
  searchButton.disabled = true;
  formError.classList.add("hidden");
  resultsSection.classList.add("hidden");
  districtMenu.classList.add("hidden");
  districtToggle.setAttribute("aria-expanded", "false");
}

profileButtons.forEach((button) => {
  button.addEventListener("click", () => setProfile(button.dataset.profile));
});

function checkedDistricts() {
  return [...districtOptions.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
}

function updateDistrictSummary() {
  const selected = checkedDistricts();
  const total = districtsByCity[citySelect.value]?.length || 0;
  allDistricts.checked = selected.length === total && total > 0;
  allDistricts.indeterminate = selected.length > 0 && selected.length < total;
  const summary = document.querySelector("#district-summary");
  if (!selected.length) summary.textContent = "İlçe seç";
  else if (selected.length === total) summary.textContent = "Tüm ilçeler (" + total + ")";
  else if (selected.length === 1) summary.textContent = selected[0];
  else summary.textContent = selected.length + " ilçe seçili";
  const hasPeriods = selectedProfile !== "cs_student"
    || document.querySelectorAll('input[name="period"]:checked').length > 0;
  searchButton.disabled = selected.length === 0 || !hasPeriods;
}

function populateDistricts(city) {
  districtOptions.replaceChildren();
  const districts = districtsByCity[city] || [];
  districts.forEach((district) => {
    const label = document.createElement("label");
    label.className = "check-option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = district;
    input.checked = true;
    input.addEventListener("change", updateDistrictSummary);
    const text = document.createElement("span");
    text.textContent = district;
    label.append(input, text);
    districtOptions.append(label);
  });
  districtToggle.disabled = districts.length === 0;
  updateDistrictSummary();
}

citySelect.addEventListener("change", () => {
  populateDistricts(citySelect.value);
  formError.classList.add("hidden");
});

allDistricts.addEventListener("change", () => {
  districtOptions.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    input.checked = allDistricts.checked;
  });
  updateDistrictSummary();
});

document.querySelector("#period-options").addEventListener("change", updateDistrictSummary);

districtToggle.addEventListener("click", () => {
  const open = districtMenu.classList.contains("hidden");
  districtMenu.classList.toggle("hidden", !open);
  districtToggle.setAttribute("aria-expanded", String(open));
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".district-field")) {
    districtMenu.classList.add("hidden");
    districtToggle.setAttribute("aria-expanded", "false");
  }
});

document.querySelector("#edit-search").addEventListener("click", () => {
  resultsSection.classList.add("hidden");
  filterForm.scrollIntoView({ behavior: "smooth", block: "center" });
});

function getPeriods() {
  return [...document.querySelectorAll('input[name="period"]:checked')].map((input) => input.value);
}

function searchPhrase() {
  const districts = checkedDistricts();
  const places = districts.length === districtsByCity[citySelect.value].length
    ? [citySelect.value]
    : districts.map((district) => district + ", " + citySelect.value);
  const role = selectedProfile === "architecture"
    ? "mimar tam zamanlı iş ilanı"
    : "bilgisayar mühendisliği öğrencisi " + getPeriods().join(" veya ") + " staj ilanı";
  return role + " " + places.join(" OR ") + " güncel başvuru ilan";
}

function makeTag(text) {
  const tag = document.createElement("span");
  tag.className = "job-tag";
  tag.textContent = text;
  return tag;
}

function renderJobs(jobs) {
  resultsList.replaceChildren();
  for (const job of jobs) {
    const article = document.createElement("article");
    article.className = "job-card";
    const details = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "job-title";
    title.textContent = job.title;
    const company = document.createElement("p");
    company.className = "job-company";
    company.textContent = job.company;
    const summary = document.createElement("p");
    summary.className = "job-summary";
    summary.textContent = job.summary;
    const tags = document.createElement("div");
    tags.className = "job-tags";
    tags.append(makeTag([job.district, job.city].filter(Boolean).join(", ")));
    tags.append(makeTag(job.type));
    if (job.postedAt) tags.append(makeTag(job.postedAt));
    details.append(title, company, summary, tags);
    const link = document.createElement("a");
    link.className = "job-link";
    link.href = job.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "İlanı aç ↗";
    article.append(details, link);
    resultsList.append(article);
  }
}

function updateGoogleLink() {
  googleLink.href = "https://www.google.com/search?q=" + encodeURIComponent(searchPhrase());
}

filterForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formError.classList.add("hidden");
  const districts = checkedDistricts();
  if (!selectedProfile || !citySelect.value || !districts.length) {
    formError.textContent = "Lütfen alan, il ve en az bir ilçe seç.";
    formError.classList.remove("hidden");
    return;
  }
  if (selectedProfile === "cs_student" && getPeriods().length === 0) {
    formError.textContent = "En az bir staj dönemi seç.";
    formError.classList.remove("hidden");
    return;
  }

  updateGoogleLink();
  resultsSection.classList.remove("hidden");
  resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
  resultsList.replaceChildren();
  emptyState.classList.add("hidden");
  searchStatus.classList.remove("hidden");
  const placeSummary = districts.length === districtsByCity[citySelect.value].length
    ? citySelect.value
    : districts.length + " ilçe, " + citySelect.value;
  document.querySelector("#results-meta").textContent = profileNames[selectedProfile] + " · " + placeSummary;
  searchButton.disabled = true;
  searchButton.querySelector("span:first-child").textContent = "Aranıyor…";

  try {
    if (!window.JOB_API_URL) throw new Error("API_NOT_CONFIGURED");
    const endpoint = window.JOB_API_URL.replace(/\/+$/, "") + "/api/search";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: selectedProfile,
        city: citySelect.value,
        districts: districts,
        periods: selectedProfile === "cs_student" ? getPeriods() : []
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Arama şu an tamamlanamadı.");
    const jobs = Array.isArray(payload.jobs) ? payload.jobs : [];
    renderJobs(jobs);
    emptyState.classList.toggle("hidden", jobs.length > 0);
  } catch (error) {
    emptyState.classList.remove("hidden");
    const heading = emptyState.querySelector("h3");
    const description = emptyState.querySelector("p");
    if (error.message === "API_NOT_CONFIGURED") {
      heading.textContent = "Arama servisi henüz bağlanmadı.";
      description.textContent = "Cloudflare Worker’ı yayımlayıp config.js dosyasına adresini ekledikten sonra arama çalışır. Google araması aşağıdan açılabilir.";
    } else {
      heading.textContent = "Arama tamamlanamadı.";
      description.textContent = error.message || "Biraz sonra yeniden dene veya Google’da ara.";
    }
  } finally {
    searchStatus.classList.add("hidden");
    searchButton.disabled = false;
    searchButton.querySelector("span:first-child").textContent = "İlanları bul";
    updateDistrictSummary();
  }
});
