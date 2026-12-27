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

const PERIODS = ["Bahar dönemi stajı", "Uzun dönem stajı", "Yaz stajı"];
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
  if (!body || !Object.hasOwn(CITIES_BY_PROFILE, body.profile)) return null;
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

function makePrompt(filters) {
  const scope = filters.profile === "architecture"
    ? "Mimarlık lisans mezununa uygun, staj olmayan, tam zamanlı mimar/mimarlık işi"
    : "Bilgisayar mühendisliği öğrencisine uygun staj";
  const periods = filters.periods.length ? filters.periods.join(", ") : "uygulanmaz";
  return [
    "Türkiye için gerçek zamanlı iş ilanı araştırması yap.",
    "Web'de arama yap ve herkese açık, mümkünse doğrudan ilan sayfasına giden güncel bağlantıları bul.",
    "Kaynakları geniş tara: Google'da indekslenen sayfalar, LinkedIn, Kariyer.net, Indeed, İşin Olsun, Youthall ve işverenlerin kariyer sayfaları.",
    "Şu kapsamın dışındaki ilanları ekleme:",
    "- Profil: " + scope,
    "- İl: " + filters.city,
    "- Uygun ilçeler: " + filters.districts.join(", "),
    "- Staj dönemleri: " + periods,
    "Yalnızca ilan sayfasında açıkça bu il ve seçili ilçelerden biri görülen sonuçları ekle. İlçe doğrulanamıyorsa o ilanı ekleme.",
    "Sadece başvuru bağlantısı veya ilan sayfası olan, hâlâ başvuruya açık olduğu anlaşılan gerçek ilanları döndür.",
    "Genel arama sonuçlarını, eski/kapanmış ilanları, işveren ana sayfalarını ve tahmin ettiğin URL'leri ekleme.",
    "En fazla 8 farklı ilan döndür; aynı ilanı farklı sitelerden tekrarlama. Uygun ilan bulamazsan boş jobs dizisi dön.",
    "Yanıtı açıklama veya markdown olmadan geçerli JSON olarak ver. Şema:",
    '{"jobs":[{"title":"ilan başlığı","company":"işveren","city":"' + filters.city + '","district":"seçili ilçelerden tam biri","type":"tam zamanlı iş veya staj dönemi","postedAt":"kaynakta yazıyorsa tarih, yoksa boş metin","summary":"kısa Türkçe açıklama","url":"https://..."}]}',
    "Kaynakta yer almayan tarih veya ayrıntı uydurma. URL'leri arama sonucundaki gerçek sayfadan aynen al."
  ].join("\n");
}

function parseJobs(content) {
  if (typeof content !== "string") return null;
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const result = JSON.parse(content.slice(start, end + 1));
    return Array.isArray(result.jobs) ? result.jobs : null;
  } catch {
    return null;
  }
}

function safeJobs(input, filters) {
  const cityDistricts = DISTRICTS_BY_CITY[filters.city];
  const selected = new Set(filters.districts);
  const seen = new Set();
  const jobs = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const title = String(item.title || "").trim().slice(0, 140);
    const company = String(item.company || "").trim().slice(0, 100);
    const district = String(item.district || "").trim();
    const summary = String(item.summary || "").trim().slice(0, 320);
    const type = String(item.type || "").trim().slice(0, 80);
    const postedAt = String(item.postedAt || "").trim().slice(0, 60);
    let url;
    try {
      url = new URL(String(item.url || ""));
    } catch {
      continue;
    }
    if (!title || !company || !summary || url.protocol !== "https:") continue;
    if (!cityDistricts.includes(district) || !selected.has(district)) continue;
    if (filters.profile === "architecture" && /staj/i.test(type)) continue;
    if (filters.profile === "cs_student" && !filters.periods.some((period) => type.toLocaleLowerCase("tr").includes(period.split(" ")[0].toLocaleLowerCase("tr")))) continue;
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    jobs.push({
      title,
      company,
      city: filters.city,
      district,
      type: type || (filters.profile === "architecture" ? "Tam zamanlı" : "Staj"),
      postedAt,
      summary,
      url: url.href
    });
    if (jobs.length >= 8) break;
  }
  return jobs;
}

function getKeys(env) {
  return String(env.GROQ_API_KEYS || "")
    .split(/[\s,;]+/)
    .map((key) => key.trim())
    .filter((key) => /^gsk_[A-Za-z0-9_-]{20,}$/.test(key));
}

async function groqSearch(filters, keys) {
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
            { role: "user", content: makePrompt(filters) }
          ],
          tools: [{ type: "browser_search" }],
          tool_choice: "required",
          reasoning_effort: "low",
          temperature: 0.2,
          max_completion_tokens: 3000,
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
      return { content: data.choices?.[0]?.message?.content || "" };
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

    const result = await groqSearch(filters, keys);
    if (result.exhausted) return json({ error: "Arama servisi şu an meşgul. Biraz sonra tekrar dene." }, 503, origin);
    if (result.error) return json({ error: "Arama yanıtı şu an alınamadı." }, 502, origin);
    const parsed = parseJobs(result.content);
    if (!parsed) return json({ error: "Arama sonuçları okunamadı. Tekrar deneyebilirsin." }, 502, origin);
    return json({ jobs: safeJobs(parsed, filters) }, 200, origin);
  }
};
