# Unlikely

<p>
  <a href="https://chromewebstore.google.com/detail/unlikely-unlike-all-tweet/fpclmjagabhijjgopboehemekoalbbfm"><img alt="Chrome Web Store version" src="https://img.shields.io/chrome-web-store/v/fpclmjagabhijjgopboehemekoalbbfm?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

A tiny Chrome (and any Chromium browser) extension that removes all your likes on X (Twitter). Open your likes page, press **Start**, walk away.

Free, open source, no login, no data collected. See the [privacy policy](PRIVACY.md).

<img src="icons/icon128.png" width="64" alt="Unlikely icon" />

## Install

Get it from the **[Chrome Web Store](https://chromewebstore.google.com/detail/unlikely-unlike-all-tweet/fpclmjagabhijjgopboehemekoalbbfm)**. It works in Chrome, Brave, Edge and other Chromium browsers.

To load it from source instead, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Use

1. Go to your likes page: <https://x.com/i/history/likes>. The popup's **Open my likes** button takes you there.
2. Click the Unlikely icon and press **Start**.
3. Close the popup if you like. A small pill in the bottom-left corner of the page shows progress and has a **Stop** button.

Keep the tab open. It can be in the background.

If X rate-limits you, Unlikely pauses (2 minutes at first, up to 30) and resumes on its own.

## Settings

| Setting | What it does |
| --- | --- |
| Speed | Pause between unlikes: Careful ≈ 1 s, Normal ≈ 0.5 s, Fast ≈ 0.05 s. Fast is the default. Slower settings hit rate limits less. |
| Stop after | Stop after N likes. Leave empty to remove all of them. |
| Ghost likes | Some old likes show up on the likes page with an empty heart, and unliking them does nothing. With this on, Unlikely likes them again and immediately unlikes them, which removes them for real. |

## Languages

Unlikely shows its text in your browser's language: English, Chinese (Simplified), French, German, Hindi, Indonesian, Japanese, Korean, Portuguese (Brazil), Russian, Spanish, Turkish or Ukrainian. Other languages fall back to English. To fix a translation or add a language, see [CONTRIBUTING.md](CONTRIBUTING.md#translations).

## Caveats

- Unliking can't be undone.
- This depends on X's page markup, which can change without notice. If it stops working, please [open an issue](https://github.com/tberk/unlikely/issues).
- Automating actions may go against X's terms. Use it on your own account at your own risk.
- Not affiliated with X Corp.

## Contributing

Development, testing and release notes are in [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE).
