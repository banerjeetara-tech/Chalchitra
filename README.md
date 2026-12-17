# Chalchitra · Photo and video editor

A free photo and video editor that runs in the browser on a phone or a computer. You can install it as an app. All editing happens on your device: nothing is uploaded.

It is made for people who have never used a photo or video editor. You pick what you want to make, and Chalchitra opens the right tools.

## How it works

1. **Pick a task** on the Home screen, for example "Edit a photo" or "Join videos".
2. **Tap the tools at the bottom** of the screen. Each tool starts with one short line that says what it does.
3. **Tap Save.**

The bar at the top always has **Home**, **Photo**, **Video** and **Pro**. The app is light by default; turn on **Dark mode** at the bottom of Home (or with the moon button on a computer).

## Home

The first screen. It asks "What do you want to make today?" and shows big cards:

- **Photos:** Edit a photo · Add text or stickers · Remove background · Smooth skin and fix spots · Make a collage (2 to 6 photos) · Pro colour grading
- **Videos:** Make a video · Join videos · Cut or trim a video · Photos to slideshow · Add music · Auto captions · Slow motion or speed up · Film looks for one clip
- **Sound:** Get MP3 from a video

Tap a card, choose your photos or videos, and the editor opens with that tool ready. If you were working on a video or a photo, a **Continue** card at the top takes you back to it.

## Photo

The easy photo editor (`quick.html`): filters, crop, light and colour, text, stickers, drawing, smoothing skin, blur, removing the background, frames, collages and resizing. **Use in video** sends a photo to Video.

## Video

The video editor (`studio.html`), with one simple tool strip at the bottom like InShot: scroll it sideways, tap a tool, tap ✓ when done. New clips show the whole picture on a blurred background; pick "Fill the screen" in Crop to fill the frame instead.

- Join many videos and photos into one video; trim, cut, split, speed up or slow down, reverse.
- **Freeze** (on the bottom bar): the video plays, stops still on the moment you pick, then plays on. Choose how long it stops (1, 2, 3 or 5 seconds, or any length up to 10 s) and a style: Still, Flash or Push in.
- Music, voiceover and sound effects; text, stickers, filters, transitions, animation.
- Overlay (a video or photo on top), green screen, AI background, auto captions (speech to text, on the phone).
- **Auto captions:** pick the language spoken (English, Bengali, Hindi, Tamil, Telugu, Marathi or Urdu; it starts from the phone's language). The speech AI downloads once (about 65 MB for Quick, 135 MB for Better), then works offline. Use Better for languages other than English; Bengali and Hindi usually come out in English letters.
- Shapes for Reels, Stories, YouTube and more; save at 480p, 720p or 1080p; get the MP3 of any video.
- The project saves itself on the device.

The AI tools and the MP3 maker download their engine the first time they are used; after that the work happens on the device.

## Pro

For when you want more control. Tap **Pro** at the top right:

- **Pro photo (colour grading):** the full Vignette editor, with a GPU pipeline. It has a Simple mode (filters, light, colour, effects, crop, frame) and **All tools**: tone curves, colour mixer, grading wheels, masks (brush, gradient, sky, subject), film grain, glow, dark edges, light leaks, RAW photos (FlashRaw decoder in `lib/flashraw`), a library with ratings, and saving for Instagram.
- **Film looks for a clip:** the same filters and film effects on one video, with speed parts, freeze frames, trim, text, music, and Reel, Story or WhatsApp Status shapes. It can also turn edited photos into a short video. Pick several videos there and they open in Video to be joined.

## Links

`#home`, `#photo` (also `#easy`), `#video` (also `#studio`), `#pro-photo` and `#film-looks` open that part of the app. A shared photo recipe link opens Pro photo.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The app shell (Home, the top bar, the theme) and the Pro photo editor |
| `quick.html` | Photo: the easy photo editor |
| `studio.html` | Video: the video editor |
| `video.js` | Pro: film looks for a clip |
| `music.js` | The built-in music maker |
| `samples/` | Sample photos |
| `lib/flashraw/` | RAW decoder (MIT licence) |
| `sw.js`, `manifest.json` | Offline use and install |

Serve the folder over HTTPS (for example GitHub Pages) and choose **Add to Home screen** on a phone.
