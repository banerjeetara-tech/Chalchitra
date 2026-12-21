# Chalchitra · Photo and video editor

A free photo and video editor that runs in the browser on a phone or a computer. Nothing to install, no account, and nothing is uploaded: all editing happens on your device.

It is made for people who have never used a photo or video editor. You pick what you want to make, and Chalchitra opens the right tools.

**Open it here: https://banerjeetara-tech.github.io/Chalchitra/**

## Put it on your phone

- **Android:** open the link in Chrome, then tap **Add Chalchitra to your phone** at the bottom of the Home screen (or Chrome's menu ⋮ → **Add to Home screen**).
- **iPhone:** open the link in Safari, tap **Share** (the square with an arrow), then **Add to Home Screen**.

After that it opens like an app from your Home screen, and works offline.

## How to use it

1. **Pick a task** on the Home screen, for example "Edit a photo" or "Join videos".
2. **Tap the tools at the bottom** of the screen. Each tool starts with one short line that says what it does.
3. **Tap Save.** On a phone this opens the share menu, so you can keep it in your gallery or send it on WhatsApp. On a computer it goes to Downloads.

The bar at the top always has **Home**, **Photo**, **Video** and **Pro**. The app is light by default; turn on **Dark mode** at the bottom of Home (or with the moon button on a computer).

## Home

The first screen. It asks "What do you want to make today?" and shows big cards:

- **Photos:** Edit a photo · Add text or stickers · Remove background · Colour pop and outfit colour (in the Photo editor: tap one person to keep them in colour, the rest black & white; change the colour of their clothes. For videos: **Person** in the studio) · Smooth skin and fix spots · Make a collage (2 to 6 photos) · Pro colour grading
- **Videos:** Make a video · Record a video · Join videos · Cut or trim a video · Photos to slideshow · Add music · Auto captions · Slow motion or speed up · Film looks for one clip
- **Sing and sound:** Sing karaoke · Duet · Auto-tune a video · Echo and voice effects · Get MP3 from a video

Tap a card, choose your photos or videos, and the editor opens with that tool ready. If you were working on a video or a photo, a **Continue** card at the top takes you back to it. At the bottom, **Need help?** answers the common questions.

## Photo

The easy photo editor (`quick.html`): filters, crop, light and colour, text, stickers, drawing, smoothing skin, blur, removing the background, frames, collages and resizing. No photo handy? **Try a sample** opens a demo photo. **Save** has one button; the file type and size are under **More options** if you ever need them. **Use in video** sends a photo to Video.

## Video

The video editor (`studio.html`), with one simple tool strip at the bottom: scroll it sideways, tap a tool, tap ✓ when done. New clips show the whole picture on a blurred background; pick "Fill the screen" in Crop to fill the frame instead.

- Join many videos and photos into one video; trim, cut, split, speed up or slow down, reverse.
- **Song** (in the bottom bar): sing over the original song in a few taps. Add the video of you singing, tap **Song**, then pick the song (an MP3, or a video that has the song in it). The app finds where in the song you are singing by following the tune, so drums do not confuse it. It also finds out whether you sing higher or lower than the song, and moves the music to your key. It then takes the singer out once, by making a music-only copy of the part under your video, and plays the result. Your video's sound plays as its own track next to the song, which is more reliable on phones. One screen has two sliders, **My voice** and **Music**; three buttons for the singer in the song (take out quickly, take out with AI, or keep); **Music sooner** and **Music later** to fix the timing; and the key. For a mono song, where the quick way cannot work, it offers the AI vocal remover by itself.
- **Song longer than the photos?** When you add a song to photos, the app offers to keep the photos on screen for the whole song. For a song longer than a minute it offers 60 seconds, the WhatsApp Status limit. **Music → Make video as long as the song** and the Save screen do the same. The Save screen also warns when a video is longer than 60 seconds and makes it fit with one tap.
- **Fill the screen** (in the row under a clip): the photo or video fills the whole 9:16 screen instead of showing a blurred background above and below. Tap again for the whole picture.
- **Sing over this video** (Song screen): the video plays and you sing. Its sound becomes the music, and your voice is recorded on top, with **My voice** and **Video sound** sliders and the same singer buttons. There is a 3-2-1 count-in. The microphone is used without echo cancelling: on Android, echo cancelling switches the phone to call mode, which makes the video very quiet. The delay of the speaker and microphone is corrected, and **My voice sooner / later** fine-tunes it.
- **Record your voice** (Music): afterwards the app asks what to do with the video's own sound: turn it off, keep it quieter, or keep it.
- **Volume** (in the bottom bar): one slider for each sound: your video and every song or recording.
- **Tap a clip** in the timeline and a row of buttons appears under it: **Delete**, **Use as background music** (for a video: its sound plays from the start under all the photos; you choose to hide the video or keep showing it, and the app can spread the photos over the length of the music), **Copy**, **Move** and **Split**. Undo (↶ at the top) brings back anything deleted.
- **Freeze** (on the bottom bar): the video plays, stops still on the moment you pick, then plays on. Choose how long it stops (1, 2, 3 or 5 seconds, or any length up to 10 s) and a style: Still, Flash or Push in.
- **Sing over the original song:** add your video, then add the song in Music, from an MP3 or straight from a video of it. Under the song:
  - **Mute the singer** (Music only) or **mute the music** (Singer only). This works on stereo songs, where the singer is in the middle; the bass is kept.
  - **🤖 AI: Music only / AI: Singer only:** an AI vocal remover that also works on mono songs, and does a cleaner job on stereo ones. It downloads once (about 67 MB), then works offline on the phone. It does only the part of the song you use (set "Track from" and "Track to", or tap "Sync to my video" first) and keeps the result, so switching between the parts later is instant. It is slow on phones without a fast graphics chip: about 2 to 10 seconds for each second of song.
  - **Match my voice:** finds the key you sing in and the key of the song, and moves the song to your key without changing its speed. − and + move it by one step at a time.
  - **Sync to my video:** finds the part of the song you sang and lines it up under your clip. The song then stays with the clip when it is moved or trimmed.
- **Karaoke:** pick a song from your phone (MP3, M4A or a video), paste the lyrics if you like, and sing while the camera records. The lyrics scroll on screen: tap them to go to the next line, and they are added to the video at those moments. A 3-2-1 countdown comes first. Afterwards you get a singing score (how much of the time you were on a note of the song's key). Wear headphones so the song is not recorded twice.
- **Duet:** sing beside another video (one of your clips, or any video on the phone). It plays on the top half while you are filmed on the bottom half.
- **Auto-tune** (in Voice FX, in the recorder, and on voice tracks in Music): moves each sung note to the nearest note of the key. Key: Auto (found from your singing) or any key; scale: Major, Minor or Chromatic; strength: Light, Strong or Robot (the hard-tune sound). It runs on the phone. The tuned voice becomes a track that stays with its clip.
- **Looks while recording:** Natural, Beauty (soft skin), Warm, Cool, B&W, Vintage, Vivid. In karaoke and duet, the song or the other video's sound is saved as its own track, so you can change the volume of your voice and of the music separately.
- **Record a video** (Add, or Home): film with the front or back camera right in the app. Pick a voice effect before you start, or change it after.
- **Voice FX** (on the bottom bar): effects for the sound of any video, uploaded or recorded: Echo, Studio, KTV, Concert, Hall, Dreamy, Stadium, Cave, Warm, Clear, Deep bass, Deep voice, Chipmunk, Radio, Phone, Megaphone, Underwater and Robot. Deep voice and Chipmunk change the voice without changing the speed, so the sound stays in time with the picture. The effect is kept in the saved video and the MP3. Songs and voiceovers have the same effects in Music.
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

## Help

**Where do my saved photos and videos go?** On a phone, Save opens the share menu: pick your gallery, Files or WhatsApp. On a computer they go to Downloads.

**Is anything uploaded?** No. Your photos and videos are edited on your device. A few tools (auto captions, background removal, MP3) download a helper the first time you use them.

**Auto captions are slow the first time.** The speech helper downloads once (about 65 MB). Use Wi-Fi the first time; after that it works offline.

**I lost my work.** Tap **Home**: a **Continue** card at the top takes you back to your last photo or video. Work is kept on that phone or computer only, and clearing the browser's data removes it.

**Something looks stuck.** Close the app fully and open it again; your work is kept. Very long or 4K videos can be too big for some phones: save at 720p.

**Pro photo says it runs in a simpler mode.** That phone or browser can't run the full Pro engine, so masks and some effects are missing there. Photo and Video work as usual.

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

## For the owner: publishing changes

The app is published with GitHub Pages from the `main` branch. Whenever a change is merged into `main`, the site at the link above updates by itself, usually within a couple of minutes. People who already use it get the new version the next time they open it.

There is nothing to build or install: the folder is the app. To try it on a computer, open a terminal in this folder, run `python3 -m http.server 8000`, and visit `http://localhost:8000`. (Opening `index.html` straight from the file system does not work properly, because browsers block parts of it there.)

When you change any file, also raise the number in `const C = 'chalchitra-v…'` at the top of `sw.js`, so phones throw away the old offline copy.

## Credits

- AI vocal remover: the **Kim Vocal 2** MDX-Net model by **KimberleyJensen**, distributed with **Ultimate Vocal Remover** (UVR) by **Anjok07** and **aufr33**; MDX-Net architecture by **kuielab** (Woosung Choi, Minseok Kim et al.). The model's author allows free use, including commercial use. It runs with ONNX Runtime Web.

## Look

Mint colours: a teal accent on soft mint backgrounds, with coral for delete and record. The app icon is a cream clapperboard on plum, in the same flat style as its sister apps. It comes as `icon.svg`, plus `icon-192.png` and `icon-512.png` for phones.

## Saved videos and WhatsApp

The phone's recorder writes videos in pieces, and the start of the file says the length is 0. Galleries play these files, but WhatsApp Status reads that length and cuts the video. After saving, Chalchitra rewrites the file as a normal MP4 with its real length. It uses H.264 and AAC when the phone can make them. This uses [Mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0), which is loaded from jsDelivr only when a video is saved.
