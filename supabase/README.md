# Supabase kurulum paketi

Bu klasör, **işe işe doldur** uygulamasının kullandığı veritabanını sıfırdan kurar.

## Kurulum sırası

1. Supabase Dashboard'da **Authentication → Providers → Anonymous Sign-Ins** özelliğini aç.
2. SQL Editor'da `migrations/20261127000000_initial_pee_diary.sql` dosyasını çalıştır.
3. `player-pins.example.sql` dosyasını `player-pins.local.sql` adıyla kopyala, PIN'leri gir ve SQL Editor'da çalıştır. Yerel PIN dosyası Git'e eklenmez.
4. `verify.sql` dosyasını çalıştır. Dört tablo, beş fonksiyon, RLS durumları ve üç Realtime tablosu görünmeli.
5. **Project Settings → API** bölümünden Project URL ile etkin publishable key'i al.
6. Projedeki `app.js` dosyasının başındaki `SUPABASE_URL` ve `SUPABASE_KEY` değerlerini bunlarla değiştir.

## PIN notu

Canlı projedeki PIN'ler ayrı ve Git'e eklenmeyen dosyayla bcrypt hash olarak kurulmuştur; veritabanında düz metin PIN saklanmaz. Supabase'in tarayıcı oturumu cihazda kalıcı olduğu için kullanıcı “Hesap değiştir” demedikçe tekrar PIN sorulmaz.

## Güvenlik modeli

- Tarayıcıda yalnızca publishable key kullanılır; secret/service-role anahtarı kullanılmaz.
- Anonim Supabase oturumları Postgres'te `authenticated` rolüyle çalışır.
- Ortak günlük tabloları yalnızca giriş yapmış uygulama kullanıcıları tarafından okunabilir.
- Doğrudan tablo yazma izni yoktur. Ekleme/silme işlemleri kullanıcıyı `auth.uid()` ile doğrulayan RPC fonksiyonlarından geçer.
- PIN'ler `pgcrypto` ile bcrypt hash olarak Data API'ye kapalı `private.player_secrets` tablosunda saklanır.
- `SECURITY DEFINER` fonksiyonlarının `PUBLIC` ve `anon` çalıştırma izni kaldırılmıştır.

Migration yeni ve boş bir proje içindir. Aynı isimli tabloların bulunduğu mevcut bir projede çalıştırmadan önce şemayı karşılaştır.
