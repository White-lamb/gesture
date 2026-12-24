export const pandaColors = {
  ink: '#512b2b', fur: '#fffdfa', gray: '#595959', patch: '#969899', berry: '#e93b64',
};

export function drawPandaDetails(ctx: CanvasRenderingContext2D, blinkLeft = 0, blinkRight = 0, smile = .45, mouthOpen = .25) {
  const { ink, fur, patch, berry } = pandaColors;
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (const [side, blink] of [[-1, blinkRight], [1, blinkLeft]]) {
    oval(side * .49, -.09, .215, .265, patch);
    oval(side * .41, -.24, .058 + .018 * blink, .025 + .106 * (1 - blink), ink);
  }
  ctx.beginPath();
  ctx.moveTo(0, -.08);
  ctx.bezierCurveTo(-.08, -.15, -.155, -.045, .018, .022);
  ctx.bezierCurveTo(.13, -.15, .04, -.15, 0, -.08);
  ctx.fillStyle = ink;
  ctx.fill();

  const width = .49 + .09 * smile;
  const bottom = .47 + .22 * mouthOpen;
  const mouth = new Path2D();
  mouth.moveTo(-width, .09);
  mouth.quadraticCurveTo(0, .32, width, .09);
  mouth.bezierCurveTo(width + .23, .51, .29, bottom, 0, bottom);
  mouth.bezierCurveTo(-.29, bottom, -width - .23, .51, -width, .09);
  ctx.save();
  ctx.clip(mouth);
  ctx.fillStyle = berry;
  ctx.fill(mouth);
  oval(.1, bottom, .28, .18, '#ff718c');
  for (let index = -3; index <= 3; index++) {
    const x = index * width / 3.25;
    oval(x, .182 - .11 * (x / width) ** 2, .058, .092, ink);
    oval(x, .163 - .11 * (x / width) ** 2, .037, .077, fur);
  }
  for (let index = -2; index <= 2; index++) {
    const x = index * .155;
    oval(x, bottom - .12 * (x / width) ** 2, .084, .091, ink);
    oval(x, bottom + .015 - .12 * (x / width) ** 2, .046, .075, fur);
  }
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = .065;
  ctx.stroke(mouth);
}

export function drawPandaMask(ctx: CanvasRenderingContext2D, blinkLeft: number, blinkRight: number, smile: number, mouthOpen: number) {
  const { ink, gray, fur } = pandaColors;
  ctx.strokeStyle = ink;
  ctx.lineWidth = .078;
  for (const x of [-.65, .65]) {
    ctx.beginPath();
    ctx.ellipse(x, -.81, .2, .23, x * .32, 0, Math.PI * 2);
    ctx.fillStyle = gray;
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, -.96);
  ctx.quadraticCurveTo(-.28, -1.14, -.16, -1.44);
  ctx.moveTo(0, -.96);
  ctx.quadraticCurveTo(-.035, -1.26, .025, -1.33);
  ctx.moveTo(0, -.96);
  ctx.quadraticCurveTo(.16, -1.1, .12, -1.24);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 1, 1, 0, 0, Math.PI * 2);
  ctx.fillStyle = fur;
  ctx.fill();
  ctx.stroke();
  drawPandaDetails(ctx, blinkLeft, blinkRight, smile, mouthOpen);
}
