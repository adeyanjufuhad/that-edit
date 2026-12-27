# That Edit

You hear a song on TikTok, look it up on Spotify, and get the original instead of the sped-up, slowed or mashed-up version you liked. That Edit saves the exact one you heard and helps you find the full version of it.

It's a small web app you install on your phone. No account, no ads, no tracking, no dependencies.

## How it works

1. In TikTok, tap **Share** on a video, then **More**, then **That Edit**.
2. It's saved. Play it any time through TikTok's own player.
3. Type the song name (TikTok shows it at the bottom of the video) and pick the kind of edit.
4. Tap **Find full version**. Official releases of that edit come first, with a 30-second preview to check it's the right one, followed by searches on Spotify, YouTube and SoundCloud.

## Install

Open [that-edit.vercel.app](https://that-edit.vercel.app) in Chrome on Android and choose **Install app**. That is what adds it to the share menu.

iPhones don't let web apps into the share menu. You can still copy a link in TikTok and paste it in.

## What it doesn't do

- **It doesn't download music.** It saves links and plays them through TikTok's official player. Please don't send pull requests that add downloading.
- **It can't keep a deleted video.** If the creator removes it, the link stops working.
- **It can't fill in the song name.** TikTok doesn't share it with other apps, so you type it once.
- **It doesn't sync.** Your library lives in your browser on one device, and clearing the site's data erases it.

## Privacy

Your library never leaves your phone. The app contacts:

- **TikTok**, to play a video.
- **Apple's public music search**, with the song name, when you tap **Find full version**.
- **Its own server**, only to turn a short `vm.tiktok.com` link into the full one. The app's code doesn't log or store it.

Tracking codes that TikTok adds to shared links are removed before saving.

## Run it yourself

You need Node 20 or newer. There is nothing to install.

```sh
npm run dev    # http://localhost:4173
npm test
```

| Path | What it is |
| --- | --- |
| `public/` | The whole app: plain HTML, CSS and JavaScript, with no build step |
| `public/lib/` | Link reading, search and storage |
| `api/resolve.js` | The one server function, which expands short links |
| `scripts/` | Local server and icon generator |

To host it, import the repo on Vercel and keep the default settings.

## License

[MIT](LICENSE). Not affiliated with TikTok, Spotify, Apple, YouTube or SoundCloud.
