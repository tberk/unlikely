# Store listings by language

One file per language: the long **Description** for the Chrome Web Store listing, in plain text, ready to paste. File names match the folders in `_locales/` (`pt_BR`, `zh_CN`, …).

The **title** and **summary** aren't here. The store takes them from `extName` and `extDescription` in `_locales/<lang>/messages.json`, so they update with each upload.

In the developer dashboard, open **Store listing**, pick the language at the top, and paste the matching file into **Description**. Screenshots and promo tiles are English for every language for now.

`en.txt` is the source. When it changes, update the other files to match, or they go out of date.
