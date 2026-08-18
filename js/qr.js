// Thin wrapper around the vendored qrcode-generator library (vendor/qrcode.js).
(function () {
  function renderQrToCanvas(canvas, text, opts) {
    opts = opts || {};
    var cellSize = opts.cellSize || 6;
    var margin = opts.margin === undefined ? 4 : opts.margin;

    var qr = qrcode(0, 'M'); // typeNumber 0 = auto size, 'M' = medium error correction
    qr.addData(text);
    qr.make();

    var moduleCount = qr.getModuleCount();
    var size = (moduleCount + margin * 2) * cellSize;
    canvas.width = size;
    canvas.height = size;

    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(margin * cellSize, margin * cellSize);
    qr.renderTo2dContext(ctx, cellSize);
    ctx.restore();
  }

  window.shilohConnect = window.shilohConnect || {};
  window.shilohConnect.renderQrToCanvas = renderQrToCanvas;
})();
