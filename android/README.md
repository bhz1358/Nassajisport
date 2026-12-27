# اپلیکیشن اندروید نساجی اسپرت

اپ، خودِ سایت https://nassajisport.com را در یک WebView نشان می‌دهد؛ هر تغییری در سایت بلافاصله در اپ هم دیده می‌شود
و برای خبر و طراحی جدید لازم نیست اپ دوباره ساخته شود.

- لینک‌های سایت‌ها و برنامه‌های دیگر (تلگرام، اینستاگرام، شمارهٔ تلفن، تبلیغ‌ها) بیرون از اپ باز می‌شوند.
- لینک‌های nassajisport.com (از تلگرام، بله، گوگل) در خود اپ باز می‌شوند (`public/.well-known/assetlinks.json`).
- کشیدن صفحه به پایین: به‌روزرسانی؛ دکمهٔ بازگشت: صفحهٔ قبل.
- دانلود کارت استوری به پوشهٔ Download، آپلود عکس، پخش تمام‌صفحهٔ ویدیو، صفحهٔ «اتصال برقرار نیست».
- صفحهٔ شروع با درصد بارگذاری (`LoadingView`)؛ با آماده شدن صفحهٔ اول کنار می‌رود.
- «سکو»: اجازهٔ میکروفون فقط برای خود سایت، و ادامهٔ صدا در پس‌زمینه با یک اعلان (`VoiceService`).
- سایت از عبارت `NassajiSportApp` در User-Agent می‌فهمد درون اپ است.

## ساختن نسخهٔ جدید

فقط وقتی لازم است که خود اپ (نه سایت) تغییر کند. در `app/build.gradle` عدد `versionCode` را یکی بالا ببرید
(و `versionName` را عوض کنید)، بعد:

```
cd android
echo "sdk.dir=/path/to/android-sdk" > local.properties
gradle assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../app-files/nassajisport.apk
```

## کلید امضا (بسیار مهم)

APK با کلید `nassajisport-release.jks` امضا می‌شود. فایل کلید و رمزش در git نیستند و باید جای امن نگه داشته شوند:
بدون همین کلید، نسخهٔ بعدی اپ روی نسخهٔ نصب‌شده نصب نمی‌شود (کاربران باید اپ را پاک و دوباره نصب کنند) و در
کافه‌بازار/مایکت هم نمی‌شود آن را به‌روز کرد.

`android/keystore.properties` (کنار همین فایل، خارج از git):

```
storeFile=/path/to/nassajisport-release.jks
storePassword=…
keyAlias=nassajisport
keyPassword=…
```
