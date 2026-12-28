<div align="center">

<img src="dist/assets/images/nexory-icon.png" alt="Nexory Desktop" width="88" height="88" />

# Nexory Desktop

**Быстрый, независимый десктопный музыкальный плеер для Windows на Rust + Tauri v2**

Яндекс Музыка · VK Музыка · SoundCloud · Локальная библиотека (MP3 / FLAC / WAV / OGG / M4A)

[![Release](https://img.shields.io/github/v/release/ioqeeqo-create/NexoryDesktop?style=flat-square&color=111111&labelColor=222222)](https://github.com/ioqeeqo-create/NexoryDesktop/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D6?style=flat-square&logo=windows)](https://github.com/ioqeeqo-create/NexoryDesktop/releases/latest)
[![Stack](https://img.shields.io/badge/Rust%20%2B-Tauri%20v2-orange?style=flat-square&logo=tauri)](https://tauri.app)
[![License](https://img.shields.io/github/license/ioqeeqo-create/NexoryDesktop?style=flat-square&color=444444)](LICENSE)

[**Скачать последнюю версию (Setup / Portable)**](https://github.com/ioqeeqo-create/NexoryDesktop/releases/latest)

<br />

<img src="docs/screenshots/home.png" alt="Nexory Desktop — Главная и Моя волна" width="100%" />

</div>

---

## Возможности

### Музыкальные источники и локальная база
Nexory работает полностью автономно — без сторонних облачных серверов и подписок. Все плейлисты, лайки, история прослушиваний и настройки хранятся локально в SQLite (`%APPDATA%\Nexory\nexory.db`).

| Источник | Подключение | Возможности |
| :--- | :--- | :--- |
| **Яндекс Музыка** | Пользовательский OAuth-токен | Поиск, Моя волна (12 настроений), альбомы, артисты, плейлисты, синхронизированные тексты |
| **VK Музыка** | Access Token | Поиск, метаданные, обложки, плейлисты и доступные аудиопотоки |
| **SoundCloud** | Client ID (с автоопределением) | Поиск через публичный API v2, метаданные, обложки и стриминг |
| **Локальные файлы** | Папки / Drag & Drop | MP3, FLAC, WAV, OGG, M4A, чтение ID3/FLAC-тегов и встроенных обложек, работа без интернета |

### Аудиодвижок и эффекты (AudioFX)
- **Локальный Rust Audio-Proxy** на `127.0.0.1` с поддержкой `HTTP Range` и чистой перемоткой.
- **6-полосный эквалайзер** с пресетами + **8D / 16D** пространственное звучание + **Reverb** + скорость воспроизведения.
- **Плавный кроссфейд** (equal-power, 1–12 с), **Gapless** (без пауз), **выравнивание громкости** (`DynamicsCompressor`), выбор устройства вывода.

### Интерфейс, караоке и кастомизация
- **60 FPS Караоке**: пословная и построчная синхронизация, 9 стилей анимации слов, паузы-интерлюдии `• • •`, плавный скролл и быстрое ПКМ-меню прямо поверх текста.
- **5 стилей живого FFT-визуализатора**: Столбцы, Волна, Спектр, Точки, Кольцо.
- **26 встроенных тем** (13 тёмных / 13 светлых) + адаптивная тема **«Под трек»** + конструктор своих тем + свои обои и пользовательский CSS.
- **Типографика и иконки**: официальный шрифт **YS Text / YS Display** по умолчанию, встроенные `Medeo Sans / Mono / Pixel`, `Inter` и загрузка своих `.ttf / .otf / .woff2`; иконки **Solar Icons**.
- **Системные функции Windows**: сворачивание в трей, автозапуск, глобальные и медиаклавиши, **Discord Rich Presence**, компактное мини-окно поверх всех окон и игровой **оверлей** с 9 точками позиционирования.

---

## Скриншоты

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/player.png" alt="Основной плеер и очередь" />
      <p align="center"><b>Плеер и живая очередь</b></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/karaoke.png" alt="Полноэкранное караоке" />
      <p align="center"><b>Полноэкранное 60 FPS караоке</b></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/library.png" alt="Единая медиатека" />
      <p align="center"><b>Единая медиатека и импорт</b></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/settings.png" alt="Интуитивные настройки с полнотекстовым поиском" />
      <p align="center"><b>Настройки с 3D-переходом и полнотекстовым поиском</b></p>
    </td>
  </tr>
</table>

---

## Установка

1. Перейдите в [**Releases**](https://github.com/ioqeeqo-create/NexoryDesktop/releases/latest).
2. Скачайте удобный вариант:
   - **`Nexory-Setup.exe`** — стандартный установщик Windows (NSIS).
   - **`Nexory-Portable.zip`** — портативная версия, распакуйте и запустите `Nexory.exe`.
3. Для подключения стриминговых площадок откройте **Настройки → Интеграции** и укажите свои токены (хранятся только локально на вашем ПК).

---

## Горячие клавиши

| Сочетание | Действие |
| :--- | :--- |
| `Space` / `MediaPlayPause` | Пауза / Воспроизведение |
| `MediaTrackNext` / `MediaTrackPrevious` | Следующий / Предыдущий трек |
| `Ctrl + K` | Открыть поиск |
| `W` | Запустить «Мою волну» |
| `Ctrl + L` | Открыть / скрыть караоке |
| `Ctrl + Q` | Открыть / скрыть очередь |
| `E` | Открыть панель AudioFX и эквалайзер |
| `Ctrl + O` | Показать / скрыть оверлей поверх окон |
| `Ctrl + ,` | Открыть настройки |

Все сочетания можно переназначить в **Настройки → Клавиши**.

---

## Сборка из исходников

Требования: **Windows 10/11 (x64)**, **Rust** (`stable-x86_64-pc-windows-gnu` или `msvc`), **Node.js 18+** и **WebView2 Runtime**.

```powershell
git clone https://github.com/ioqeeqo-create/NexoryDesktop.git
cd NexoryDesktop
npx --yes @tauri-apps/cli@2 build --bundles nsis
```

Готовый бинарник окажется в `src-tauri/target/release/nexory.exe`, а установщик — в `src-tauri/target/release/bundle/nsis/`.

---

## Безопасность и приватность

- Приложение не содержит встроенных токенов или секретов.
- Пользовательские токены сохраняются локально и никогда не передаются на сторонние серверы.
- Nexory не обходит DRM и воспроизводит только локальные файлы и потоки, доступные пользователю через его собственный аккаунт на подключённой площадке.

---

<div align="center">
  <sub>Сделано на Rust + Tauri v2 · Распространяется под лицензией <a href="LICENSE">MIT</a></sub>
</div>
