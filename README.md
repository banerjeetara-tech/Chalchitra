# Chalchitra · Photo and video editor

A free photo and video editor that runs in the browser on a computer or a phone. You can install it as an app. All editing happens on your device; nothing is uploaded.

Chalchitra has three sections, switched at the top left:

## Photo

A full photo editor, built on the Vignette editor, with a GPU develop pipeline.

- **Looks:** film looks in seven families (Classic, Warm, Cool, Faded, Cinematic, Night, Mono), with strength and mood.
- **Light and colour:** exposure, contrast, highlights, shadows, whites, blacks, temperature, tint, vibrance, saturation, texture, clarity and dehaze.
- **Colour grading:** point and parametric tone curves, a colour mixer and three-way grading wheels.
- **Masks:** brush, linear, radial, luminance, colour, sky and subject.
- **Film effects:** grain, halation, bloom, diffuse glow, vignette, dust, scratches, light leaks, tilt-shift and motion blur.
- **Raw photos:** opened through the bundled FlashRaw decoder in `lib/flashraw`.
- **Library:** ratings, flags and collections, saved on this device.
- **Export:** JPEG, PNG or WebP, sized for Instagram posts and stories, or full size.

## Video

- **Grade video clips:** the same looks, light, colour and film effects as Photo, with a live preview. Grain, dust and light leaks move like film. **Use the photo's grade** copies the full grade from the photo open in Photo.
- **Speed and freeze frames:**
  - Split a clip into parts, each with its own speed from ¼× to 4×, and leave parts out.
  - Freeze a frame (still, flash or push in) so the video goes motion, stop, motion.
  - One-tap moments: Motion · Stop · Motion, Slow-mo moment, Speed ramp and Fast forward.
  - Fade from and to black.
- **Trim:** drag the in and out handles on the filmstrip, or set them at the playhead.
- **Photos to video:** turn edited photos into a reel.
  - Transitions: cut, fade, dip, slide, zoom and wipe.
  - A duration for each photo, and a slow zoom.
  - Built-in music (six styles) or your own song, with fade in and out.
- **Reels and Stories:**
  - 9:16, 4:5, 1:1 and 16:9, with a blurred fill, crop or bars.
  - A safe-area guide for Instagram's buttons.
  - Text overlays with font, colour, style, position (drag on the video), timing and animation.
- **Export:** Reel, Story, WhatsApp Status or as framed, at 1080p or 720p.
  - MP4 (H.264) where the browser can record it (Chrome, Edge, Safari), otherwise WebM.
  - On a phone, **Share** sends the video straight to Instagram or WhatsApp.

Keys: Space play, ←/→ step, I/O trim, F freeze, S split, T text, E export, Ctrl+Z undo.

## Studio

The Chalchitra timeline editor, with one simple tool strip at the bottom like InShot: scroll it sideways, tap a tool, tap ✓ when done.

- **Add · Merge:** join many videos and photos into one video; reorder, duplicate, delete.
- **Canvas:** 9:16, 1:1, 4:5, 3:4, 16:9, 4:3, with a blurred or colour background.
- **Trim · Cut:** keep the middle, remove the middle, delete before or after the playhead. **Split**, freeze frame, **Speed** and slow-mo, **Reverse** (picture and sound).
- **Volume** (mute one or all clips), **Music** (songs, voiceover, sound effects, music maker, vocals-only or no-vocals split, fades).
- **Text**, **Stickers** and animated characters; **Filter**, **Adjust** (brightness, contrast, saturation, warmth, tint, hue, fade, vignette, grain, sharpen, blur), **Effects**, **Animate**, **Transition**, **Crop · Rotate**.
- **PIP · Overlay:** a video or photo on top, with shape, border, rotation, opacity and green-screen removal.
- **AI Background:** blur, colour or photo behind a person; remove the background of an overlay (MediaPipe, on the phone).
- **Keyframes:** animate zoom, position, size, rotation and opacity.
- **Auto Captions:** speech to timed captions with the Whisper AI, on the phone (Auto, English, Hindi, Bengali).
- **Layers:** a multi-track timeline with video, overlays, text and audio on their own tracks; drag to move, drag the ends to trim.
- **Photo · Collage**, **Memes · AI**, 3D, **MP3** (project to MP3, any video file to MP3), and **Export** at 480p, 720p or 1080p.
- Undo and redo; the project saves itself on the device.

The AI tools and the MP3 maker download their engine the first time they are used; after that the work happens on the device.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The app: the Photo editor and the section switcher |
| `video.js` | The Video section |
| `music.js` | The built-in music maker, shared with Video |
| `studio.html` | The Studio |
| `samples/` | Sample photos |
| `lib/flashraw/` | Raw decoder (MIT licence) |
| `sw.js`, `manifest.json` | Offline use and install |

Serve the folder over HTTPS (for example GitHub Pages) and choose **Add to Home screen** on a phone.
