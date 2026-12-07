// What a project's hero plays when it has no video file: the gallery pictures as a slow slideshow.
const SLIDE_SECONDS = 3.4;
const FADE_SECONDS = 0.8;

const WIDTH = 1280,
  HEIGHT = 720;

export function createReel(sources) {
  const width = WIDTH,
    height = HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const duration = sources.length * SLIDE_SECONDS;
  let elapsed = 0;
  const images = sources.map((source) => {
    const image = new Image();
    image.addEventListener('load', draw);
    image.src = source;
    return image;
  });

  function cover(image, zoom, alpha) {
    if (!image?.complete || !image.naturalWidth) return;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * zoom;
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    context.globalAlpha = alpha;
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    context.globalAlpha = 1;
  }

  function draw() {
    const at = elapsed % duration;
    const index = Math.floor(at / SLIDE_SECONDS);
    const local = at - index * SLIDE_SECONDS;
    context.fillStyle = '#05060c';
    context.fillRect(0, 0, width, height);
    cover(images[index], 1 + 0.05 * (local / SLIDE_SECONDS), 1);
    const fade = (local - (SLIDE_SECONDS - FADE_SECONDS)) / FADE_SECONDS;
    if (fade > 0) cover(images[(index + 1) % images.length], 1, fade);
  }

  draw();
  return {
    canvas,
    step(seconds) {
      elapsed += Math.max(0, seconds);
      draw();
    },
  };
}
