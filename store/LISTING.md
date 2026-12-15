# Chrome Web Store listing

Everything to paste into the developer dashboard. The store title and summary come from `_locales/<lang>/messages.json` (`extName`, `extDescription`), so they are listed here only for reference.

## Store listing tab

**Title** (`extName`, 62/75 chars)

```
Unlikely: Unlike All Tweets & Delete X (Twitter) Likes in Bulk
```

**Summary** (`extDescription`, 115/132 chars)

```
Mass unlike tweets and remove all your likes on X (Twitter) in one click. Open source, no login, no data collected.
```

**Wording:** no promotional or status words in any listing text or image, in any language: free, new, best, #1, recommended, premium and the like. Version 1.2.0 was rejected ("Red Nickel") for a "Free" badge on a screenshot.

**Description:** one file per language in [listings/](listings/), plain text, paste as is. See [listings/README.md](listings/README.md).

**Category:** Lifestyle › Social Networking

**Language:** English (default). Add each language in `store/listings/` under the dashboard's language picker.

**Graphic assets** (in `store/assets/`, regenerate with `store/render.sh`)

| Asset | File | Size |
| --- | --- | --- |
| Store icon | `icons/icon128.png` | 128×128 (96 px art + 16 px padding) |
| Screenshot 1 | `store/assets/screenshot-1.png` | 1280×800 |
| Screenshot 2 | `store/assets/screenshot-2.png` | 1280×800 |
| Small promo tile | `store/assets/promo-small.png` | 440×280 |
| Marquee promo tile | `store/assets/promo-marquee.png` | 1400×560 |

**Homepage URL:** `https://github.com/tberk/unlikely`
**Support URL:** `https://github.com/tberk/unlikely/issues`

## Privacy practices tab

**Single purpose**

```
Unlikely has a single purpose: removing the user's own likes on X (Twitter). On the user's likes page at x.com, it clicks the unlike buttons one by one when the user presses Start, until no likes are left or the user stops it.
```

**Permission justifications**

`storage`
```
Saves the user's settings (speed, an optional stop-after limit, and the ghost-likes toggle) and a local count of likes removed, which is shown in the popup. Nothing leaves the device.
```

`scripting`
```
Used only to inject the extension's own bundled content script (src/content.js) into an x.com tab that was already open before the extension was installed, so the user doesn't have to reload the page before pressing Start. No remote or dynamically generated code is executed.
```

Host permissions (`https://x.com/*`, `https://twitter.com/*`)
```
The extension's only job is to remove likes on X. The content script must run on x.com / twitter.com to find the unlike buttons on the user's likes page, click them, and show a small progress indicator. It requests no other sites.
```

**Remote code:** No, I am not using remote code.

**Data usage:** tick nothing. The extension collects none of the listed data types. Then certify all three statements (no selling, no unrelated use, no creditworthiness use).

**Privacy policy URL:** `https://github.com/tberk/unlikely/blob/main/PRIVACY.md`

## Distribution tab

Public, all regions, free.

## Review notes

The reviewer may not have an X account with likes, so a short note helps:

```
To test: sign in to any X account that has liked posts, open https://x.com/i/history/likes, click the extension icon and press Start. The likes are removed one at a time; the progress pill in the bottom-left corner has a Stop button. The extension makes no network requests of its own; it only clicks X's own unlike buttons. Source: https://github.com/tberk/unlikely
```
