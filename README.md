# Continuity Desk

A browser-local workbench for checking story continuity, caption timing, and exact transfer of exported ChatGPT conversations. Public source snapshot of v7, a development preview from Caveman Focus.

## Run locally

From this folder, run `python -m http.server 8000 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:8000. No API key is needed. Use a current desktop browser. Data and imports stay in the browser; export your project before clearing site storage.

- Check story timelines, event prerequisites, branch-specific conflicts, and differences between established facts and character accounts.
- Attach a possible explanation without closing the finding. Download its cited excerpts for review.
- Attach local footage and SRT/VTT captions. Citations retain the identity of the originally linked clip; footage must be reattached after reopening.
- Import a selected branch from an official ChatGPT data export. Transfer receipts record a checksum; they do not contain the transcript or confirm it was saved. No direct account sync, API integration, or automatic raw-video transcription. Attachments and non-dialogue system/tool records are not imported.
- Works from the evidence you enter. It does not certify truth or complete continuity. Real iPhone playback is not verified.

## Tests

Run each `check-*.cjs` file with Node 20 or later. The repository contains shipped source and synthetic tests, not private transcripts, videos, app data, or deployment settings. No open-source license has been selected.
