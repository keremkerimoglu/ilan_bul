const CITIES_BY_PROFILE = {
  architecture: ["Ankara", "İstanbul"],
  cs_student: ["Tekirdağ", "İstanbul"]
};

const DISTRICTS_BY_CITY = {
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

const PERIOD_PATTERNS = {
  "Bahar dönemi stajı": /\b(ilkbahar|bahar|spring(?! boot))\b/,
  "Uzun dönem stajı": /\b(uzun[ -]?(donem(li|i)?|sureli)|long[ -]?term)\b/,
  "Yaz stajı": /\b(yaz|summer)\b/
};
const PERIODS = Object.keys(PERIOD_PATTERNS);
const MODEL = "openai/gpt-oss-20b";
const requestsByIp = new Map();

function json(data, status, origin = "") {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return new Response(status === 204 ? null : JSON.stringify(data), { status, headers });
}

function allowedOrigin(origin, env) {
  const allowed = String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return Boolean(origin && allowed.includes(origin));
}

function rateLimited(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const windowMs = 60_000;
  const limit = 8;
  const record = requestsByIp.get(ip);
  if (!record || now - record.startedAt >= windowMs) {
    requestsByIp.set(ip, { startedAt: now, count: 1 });
    if (requestsByIp.size > 1000) {
      for (const [key, value] of requestsByIp) {
        if (now - value.startedAt >= windowMs) requestsByIp.delete(key);
      }
    }
    return false;
  }
  record.count += 1;
  return record.count > limit;
}

function validateBody(body) {
  if (typeof body?.profile !== "string" || !Object.hasOwn(CITIES_BY_PROFILE, body.profile)) return null;
  if (!CITIES_BY_PROFILE[body.profile].includes(body.city)) return null;
  if (!Array.isArray(body.districts) || body.districts.length < 1 || body.districts.length > 39) return null;

  const allowedDistricts = DISTRICTS_BY_CITY[body.city];
  const districts = [...new Set(body.districts)];
  if (districts.length !== body.districts.length || districts.some((district) => !allowedDistricts.includes(district))) return null;

  let periods = [];
  if (body.profile === "cs_student") {
    if (!Array.isArray(body.periods) || body.periods.length < 1) return null;
    periods = [...new Set(body.periods)];
    if (periods.some((period) => !PERIODS.includes(period))) return null;
  }
  return { profile: body.profile, city: body.city, districts, periods };
}

function makePrompt(filters, plan) {
  const architecture = filters.profile === "architecture";
  const roles = architecture
    ? "mimar, proje mimarı, tasarım mimarı, uygulama mimarı, şantiye mimarı, BIM mimarı, architectural designer, project architect"
    : "yazılım stajyeri, bilgisayar mühendisliği stajı, bilişim stajyeri, software engineering intern, software developer intern, computer engineering intern, IT intern, veri bilimi stajyeri";
  const allDistrictsSelected = filters.districts.length === DISTRICTS_BY_CITY[filters.city].length;
  const locations = allDistrictsSelected
    ? filters.city
    : filters.city + "; özellikle şu ilçeler: " + filters.districts.join(", ");
  const periods = filters.profile === "cs_student"
    ? "Yalnızca seçili dönemlerden biri: " + filters.periods.join(", ") + ". Türkçe ve İngilizce eş anlamlarıyla ayrı sorgular yap."
    : "Yalnızca mimarlık alanında tam zamanlı, normal ücretli iş. Staj ve yarı zamanlı işleri alma.";
  const queryLocations = allDistrictsSelected ? [filters.city] : filters.districts.map((district) => district + ", " + filters.city);
  const queryPlan = plan.query(filters);
  return [
    "Bugünün tarihi " + new Date().toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) + ". Türkiye'de iş yeri " + locations + " olan güncel ilanları ara.",
    periods,
    "Bu istekte sadece şu kaynak kümesini tara: " + plan.name + ". Arama sorgularını bu kapsama daralt: " + queryPlan + ". Başka ilan sitelerinden sonuç ekleme.",
    "Kaynakta ayrı web aramaları yap. Konum sorguları: " + queryLocations.join("; ") + ". Unvan sorguları: " + roles + ". " + (filters.profile === "cs_student" ? "Dönem sorguları: " + filters.periods.join(", ") + "." : "Tam zamanlı sorgular kullan."),
    "Unvan terimleri: " + roles + ". " + (architecture ? "Yazılım mimarlığı, iç mimarlık ve peyzaj mimarlığı ilanlarını çıkar." : "İlanda staj/internship ve bilgisayar-yazılım-bilişim alanı açıkça doğrulanmalı."),
    allDistrictsSelected
      ? 'Tüm ilçeler seçili; şehir doğrulanmışsa ilçe bilgisi olmayabilir. Bilinmiyorsa district alanını "" yap.'
      : "İş yeri açıkça seçilen ilçelerden birinde olanları al: " + filters.districts.join(", ") + ". Başka ilçe veya sadece şehir adı olan ilanları alma.",
    "Tekil ilan sayfasını açıp işveren, iş yeri, rol, tür ve başvurunun hâlâ açık olduğunu doğrula. Öncelik son 120 günde yayımlanmış/güncellenmiş ilanlarda olsun; tarih görünmüyorsa ilan sayfası şimdi açık ve başvuru alınabilir olmalı.",
    "Kapalı, süresi dolmuş, tekrar yayımlanmış eski veya doğrulanamayan ilanları; arama/listeme sayfalarını ve ana sayfaları çıkar. Doğrudan HTTPS ilan adresini aynen kopyala. Bilgi, tarih veya URL uydurma.",
    "city sadece il adı, district sadece ilçe adı, type doğrulanmış " + (architecture ? "Tam zamanlı" : "seçili staj döneminin tam adı") + " olmalı. Özette ilan alanını bir cümleyle belirt.",
    'En fazla 6 farklı ve doğrulanmış ilan. Hiç yoksa {"jobs":[]}. Açıklama, kaynak işareti veya Markdown eklemeden yalnızca JSON döndür:',
    '{"jobs":[{"title":"ilan başlığı","company":"işveren","city":"il","district":"","type":"çalışma türü","postedAt":"","summary":"","url":"https://..."}]}'
  ].join("\n");
}

function searchPlans(filters) {
  const architecture = filters.profile === "architecture";
  const otherSites = architecture
    ? "site:eleman.net, site:yenibiris.com, site:indeed.com, site:arkitera.com"
    : "site:eleman.net, site:yenibiris.com, site:indeed.com, site:youthall.com, site:techcareer.net, site:coderspace.io, site:toptalent.co";
  return [
    {
      name: "Kariyer.net ilanları",
      query: () => "site:kariyer.net ile yalnızca Kariyer.net üzerindeki tekil ilan sayfalarını bul"
    },
    {
      name: "LinkedIn Jobs herkese açık ilan sayfaları",
      query: () => "site:linkedin.com/jobs/view ile herkese açık LinkedIn Jobs tekil ilan sayfalarını bul"
    },
    {
      name: "İŞKUR e-Şube ve açık iş ilanları",
      query: () => "site:esube.iskur.gov.tr OR site:acikisharita.iskur.gov.tr OR site:iskur.gov.tr üzerinde açık iş ilanlarını; şehir, ilçe ve uygun meslek/dönem ifadeleriyle ara. Yalnızca tekil ve başvurusu açık İŞKUR ilanlarını bul"
    },
    {
      name: "diğer Türkiye iş/staj ilan siteleri (" + otherSites + ")",
      query: () => otherSites + " üzerinde ayrı ayrı arama yap; yalnızca bu sitelerdeki tekil ilan sayfalarını bul"
    },
    {
      name: "işverenlerin kendi resmi kariyer sayfaları",
      query: () => architecture
        ? "şehirdeki mimarlık ofislerinin kendi alan adlarındaki kariyer/iş ilanı sayfaları; Kariyer.net, LinkedIn ve diğer ilan panoları hariç"
        : "şehirdeki yazılım ve teknoloji şirketlerinin kendi alan adlarındaki staj/kariyer sayfaları; Kariyer.net, LinkedIn ve diğer ilan panoları hariç"
    }
  ];
}

function parseJobs(content) {
  if (typeof content !== "string") return null;
  const text = content.replace(/【\d+†[^】]*】/g, "");
  const body = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? text;
  const start = body.search(/\{|\[\s*(?:\{|\])/);
  const end = body.lastIndexOf(body[start] === "[" ? "]" : "}");
  if (start < 0 || end <= start) return null;
  try {
    const result = JSON.parse(body.slice(start, end + 1));
    const jobs = Array.isArray(result) ? result : result.jobs;
    return Array.isArray(jobs) ? jobs : null;
  } catch {
    return null;
  }
}

function fold(value) {
  return typeof value === "string"
    ? value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i").replace(/\s+/g, " ")
    : "";
}

function matchDistrict(item, filters) {
  const city = fold(filters.city);
  const separator = /\s*[,/()–-]\s*/;
  const parts = fold(item.city).split(separator);
  if (!parts.includes(city) || (item.district != null && typeof item.district !== "string")) return null;
  const given = fold(item.district);
  if (given && given !== "n/a") parts.push(...given.split(separator));
  let district = "";
  for (const part of parts) {
    if (!part || part === city || /^(tr|turkiye|turkey|il geneli|sehir geneli|tum ilceler|merkez|bilinmiyor|(ilce )?belirtilme(mis|di))$/.test(part)) continue;
    if (city === "istanbul" && /^(avrupa|anadolu|asya)( yakasi)?$/.test(part)) continue;
    const match = filters.districts.find((name) => fold(name) === part);
    if (!match || (district && district !== match)) return null;
    district = match;
  }
  if (district) return district;
  return filters.districts.length === DISTRICTS_BY_CITY[filters.city].length ? "İlçe belirtilmemiş" : null;
}

function matchType(item, filters) {
  const role = fold(item.title) + " " + fold(item.type);
  const text = role + " " + fold(item.summary);
  const closed = /\b(kapali|kapandi|kapanmis(tir)?|sona er(di|mis(tir)?)|suresi dol(mus(tur)?|du)|yayindan kaldirildi|basvuruya kapatildi|closed|expired|inactive|no longer accepting)\b/;
  if (item.isActive === false || item.isOpen === false || closed.test(text + " " + fold(item.status))) return null;
  const internship = /\b(staj\w*|intern(s|ship|ships)?)\b/;
  if (filters.profile === "architecture") {
    if (internship.test(role) || /\b(yari zamanli|kismi (sureli|zamanli)|part[ -]?time|freelance)\b/.test(text)) return null;
    if (!/\b(tam (zamanli|sureli|gun)|full[ -]?time)\b/.test(text)) return null;
    if (/\b(software|yazilim|cozum|solutions?|cloud|bulut|veri|data|enterprise|it) (mimar\w*|architect\w*)\b/.test(role)) return null;
    const field = text.replace(/\b(peyzaj|landscape|interior|ic) (mimar\w*|architect\w*)\b/g, "");
    return /\b(mimar|mimari|mimarlik|architect|architectural|bim)\b/.test(field) ? "Tam zamanlı" : null;
  }
  const computing = /\b(yazilim\w*|bilgisayar|bilisim|bilgi teknolojileri|software|computer|it|developer|veri|data|siber|cyber\w*|yapay zeka|ai|web|mobil|back[ -]?end|front[ -]?end|devops|full[ -]?stack)\b/;
  if (!internship.test(text) || !computing.test(text)) return null;
  const periodText = Object.values(PERIOD_PATTERNS).some((pattern) => pattern.test(role)) ? role : text;
  return filters.periods.find((period) => PERIOD_PATTERNS[period].test(periodText));
}

function urlKey(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) return "";
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.*|trk|trackingId|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  }
  return url.origin + url.pathname.replace(/\/+$/, "") + url.search;
}

// Groq kaynak adreslerini sağladığında her aramayı kendi sonuçlarıyla eşleştir.
function sourceLinks(tools) {
  const sources = new Set();
  for (const tool of Array.isArray(tools) ? tools : []) {
    for (const list of [tool?.search_results?.results, tool?.browser_results]) {
      if (Array.isArray(list)) for (const result of list) sources.add(urlKey(result?.url));
    }
  }
  sources.delete("");
  return sources;
}

function safeJobs(input, filters, tools, jobs = []) {
  const sources = sourceLinks(tools);
  const seen = new Set(jobs.map((job) => urlKey(job.url)));
  for (const item of input) {
    if (!item || typeof item.title !== "string" || typeof item.company !== "string" || typeof item.url !== "string") continue;
    const title = item.title.trim().slice(0, 140);
    const company = item.company.trim().slice(0, 100);
    if (!title || !company || /^(belirtilmemis|bilinmiyor|gizli firma|isveren|n\/a|-)$/i.test(fold(company))) continue;
    const district = matchDistrict(item, filters);
    const type = matchType(item, filters);
    if (!district || !type) continue;
    const key = urlKey(item.url);
    if (!key || seen.has(key) || (sources.size && !sources.has(key))) continue;
    const url = new URL(key);
    if (url.pathname === "/" || /\/(search|is-ilanlari|arama)(\/|$)/i.test(url.pathname)) continue;
    if (/^\/(jobs|careers|kariyer|ilanlar|acik-pozisyonlar)$/i.test(url.pathname) && !/[?&](job_?id|id|jk|gh_jid)=.+/i.test(url.search)) continue;
    seen.add(key);
    jobs.push({
      title,
      company,
      city: filters.city,
      district,
      type,
      postedAt: typeof item.postedAt === "string" ? item.postedAt.trim().slice(0, 60) : "",
      summary: typeof item.summary === "string" ? item.summary.trim().slice(0, 320) : "",
      url: new URL(item.url).href
    });
    if (jobs.length >= 15) break;
  }
  return jobs;
}

function getKeys(env) {
  return String(env.GROQ_API_KEYS || "")
    .split(/[\s,;]+/)
    .map((key) => key.trim())
    .filter((key) => /^gsk_[A-Za-z0-9_-]{20,}$/.test(key));
}

async function groqSearch(filters, keys, plan) {
  const start = Math.floor(Math.random() * keys.length);
  for (let attempt = 0; attempt < keys.length; attempt += 1) {
    const apiKey = keys[(start + attempt) % keys.length];
    let response;
    try {
      response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            {
              role: "system",
              content: "You are a careful Turkish job-listing search assistant. Use browser search. Do not invent listings, districts, dates, companies, or URLs. Follow the requested JSON schema exactly."
            },
            { role: "user", content: makePrompt(filters, plan) }
          ],
          tools: [{ type: "browser_search" }],
          tool_choice: "required",
          reasoning_effort: "low",
          temperature: 0.2,
          max_completion_tokens: 2400,
          stream: false
        })
      });
    } catch {
      continue;
    }
    if (response.status === 401 || response.status === 403 || response.status === 429 || response.status >= 500) continue;
    if (!response.ok) return { error: true };
    try {
      const data = await response.json();
      const message = data.choices?.[0]?.message;
      return { content: message?.content, tools: message?.executed_tools ?? [] };
    } catch {
      return { error: true };
    }
  }
  return { exhausted: true };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const path = new URL(request.url).pathname;
    if (path !== "/api/search") return json({ error: "Adres bulunamadı." }, 404);
    if (!allowedOrigin(origin, env)) return json({ error: "Bu site için istek izni yok." }, 403);
    if (request.method === "OPTIONS") return json({}, 204, origin);
    if (request.method !== "POST") return json({ error: "Bu istek desteklenmiyor." }, 405, origin);
    if (rateLimited(request)) return json({ error: "Biraz hızlı arama yaptın. Bir dakika sonra yeniden dene." }, 429, origin);

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > 12_000) return json({ error: "İstek çok büyük." }, 413, origin);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Arama bilgisi okunamadı." }, 400, origin);
    }
    const filters = validateBody(body);
    if (!filters) return json({ error: "Seçilen arama ölçütleri geçersiz." }, 400, origin);
    const keys = getKeys(env);
    if (!keys.length) return json({ error: "Arama servisi ayarlanmamış." }, 503, origin);

    const plans = searchPlans(filters);
    const initial = await Promise.all(plans.slice(0, 4).map((plan) => groqSearch(filters, keys, plan)));
    const jobs = [];
    let readableResponses = 0;
    for (const result of initial) {
      if (result.error || result.exhausted) continue;
      const parsed = parseJobs(result.content);
      if (!parsed) continue;
      readableResponses += 1;
      safeJobs(parsed, filters, result.tools, jobs);
    }
    if (!readableResponses) {
      if (initial.every((result) => result.exhausted)) return json({ error: "Arama servisi şu an meşgul. Biraz sonra tekrar dene." }, 503, origin);
      return json({ error: "Arama yanıtları okunamadı. Biraz sonra tekrar deneyebilirsin." }, 502, origin);
    }
    if (jobs.length < 6) {
      const extra = await groqSearch(filters, keys, plans[4]);
      const parsed = parseJobs(extra.content);
      if (parsed) safeJobs(parsed, filters, extra.tools, jobs);
    }
    return json({ jobs }, 200, origin);
  }
};
