# İlan Bul

Türkçe, tek sayfalık iş ve staj ilanı arama sitesi. Kullanıcı iki profilden birini seçer:

- Mimarlık mezunu: Ankara veya İstanbul’da tam zamanlı iş.
- Bilgisayar mühendisliği öğrencisi: Tekirdağ veya İstanbul’da bahar dönemi, uzun dönem ya da yaz stajı.

İl seçilince o ilin ilçeleri gelir. Kullanıcı tüm ilçeleri veya istediği ilçeleri seçebilir. Arama, Groq’un web arama aracını kullanan Cloudflare Worker üzerinden yapılır. Sonuçta bulunan ilanın kaynak bağlantısı gösterilir; ayrıca aynı filtrelerle Google araması açılabilir.

## API anahtarlarını koruma

GitHub Pages yalnızca herkese açık statik dosyaları sunar. Groq anahtarlarını app.js, config.js, HTML veya başka bir GitHub dosyasına koyma. Anahtarlar GROQ_API_KEYS adlı Cloudflare Worker secret’ında tutulur. .gitignore, yerel grok apiler sıra.txt dosyasını ve diğer yaygın sıra.txt adlarını dışarıda bırakır.

Worker, tarayıcıya Groq anahtarlarını göndermez. İstekleri yalnızca ALLOWED_ORIGINS içinde tanımlı sayfa origin’inden kabul eder ve IP başına dakikada 8 istekle sınırlar. Arama istekleri Groq’a seçilen profil, il, ilçeler ve staj dönemleri olarak iletilir; kullanıcı hesabı veya kişisel bilgi istenmez. Worker internetten erişilebilir olduğundan kendi GitHub Pages origin’ini doğru ayarla ve anahtarları sadece Groq hesabında sana ait olan anahtarlar olarak kullan.

Web araması herkese açık, indekslenmiş sayfalardan sonuç bulur. Giriş gerektiren veya arama motorlarınca görünmeyen her ilan platformuna erişemez; ilanların açık olup olmadığını başvurmadan önce kaynak sayfasında kontrol et.

## Yayınlama

### 1. Worker’ı hazırla

1. wrangler.toml içindeki YOUR-GITHUB-USERNAME bölümünü GitHub kullanıcı adınla değiştir. Örneğin siten https://kerimoglu.github.io/basvuru_sitesi/ ise origin https://kerimoglu.github.io olur.
2. Cloudflare kontrol panelinde hesabının Account ID değerini bul ve wrangler.toml içindeki YOUR-CLOUDFLARE-ACCOUNT-ID yerine yaz.
3. Wrangler’ın geniş OAuth iznini kullanma. Cloudflare profil ayarlarından API Tokens sayfasını aç, yeni özel token oluştur ve sadece kendi Cloudflare hesabındaki Workers için izin ver. Yeni Worker yayımlamak için Developer Platform kapsamındaki Workers ürünü için Admin rolü gerekir. DNS, Billing ve diğer ürün izinlerini ekleme.
4. Token oluşturulduktan sonra Cloudflare bunu yalnızca bir kez gösterir. PowerShell’de aşağıdaki satırları çalıştır. İlk satır token’ı gizli şekilde sorar; token’ı sohbete veya dosyaya yazma:

       $token = Read-Host "Cloudflare API token" -AsSecureString
       $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($token)
       $env:CLOUDFLARE_API_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
       [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)

5. Worker’ı ilk kez yayımla:

       npx wrangler deploy

6. Worker oluşunca, Groq anahtarlarının gizli değerini oluştur:

       npx wrangler secret put GROQ_API_KEYS

   Wrangler sorunca grok apiler sıra.txt içindeki Groq anahtarlarını virgülle ayırıp secret alanına yapıştır. Anahtarları kaynak koda, GitHub deposuna, ekran görüntüsüne veya mesajlara ekleme.

   Komutun verdiği https://ilan-bul-api....workers.dev adresini kopyala.

### 2. GitHub Pages’i hazırla

1. config.js dosyasındaki window.JOB_API_URL değerine Worker adresini yaz. Örneğin:

       window.JOB_API_URL = "https://ilan-bul-api.ornek.workers.dev";

2. wrangler.toml dosyasının ALLOWED_ORIGINS değerini sitenin origin’i olarak ayarla. Repo yolu bu değere eklenmez; yalnızca https://kullaniciadi.github.io yazılır. Özel alan adı kullanırsan onu da virgülle ekleyebilirsin.
3. index.html, app.js, config.js, style.css, README.md, .gitignore, worker/ ve wrangler.toml dosyalarını GitHub deposuna gönder. grok apiler sıra.txt dosyasını gönderme.
4. GitHub’da Settings → Pages bölümünde ana branch ve / (root) seçerek Pages’i etkinleştir.
5. Origin veya Worker ayarını değiştirdiğinde npx wrangler deploy komutunu yeniden çalıştır.

## Dosyalar

- index.html, style.css, app.js: GitHub Pages arayüzü.
- config.js: Yayımlanan Worker adresi. Buraya yalnızca herkese açık adres yazılır.
- worker/index.js: İstek doğrulama, arama, sonuç kontrolü ve CORS.
- wrangler.toml: Cloudflare Worker adı ve izin verilen sayfa adresi.

## Yerel görünüm

Arayüzü açmak için index.html dosyasına çift tıklayabilirsin. Worker adresi config.js dosyasına eklenmeden ilan araması çalışmaz; bu durumda Google arama bağlantısı kullanılabilir.
