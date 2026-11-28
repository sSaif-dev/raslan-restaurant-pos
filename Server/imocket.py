import argparse
import datetime as dt
import http.server
import json
from pathlib import Path
import socketserver
import struct
import threading
import urllib.parse
import webbrowser
import zlib


DEFAULT_HOST = "0.0.0.0"
DEFAULT_PRINTER_PORT = 9100
DEFAULT_GALLERY_HOST = "127.0.0.1"
DEFAULT_GALLERY_PORT = 9101
DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parent / "fake_printer_output"
RASTER_COMMAND = b"\x1d\x76\x30"
CUT_COMMAND = b"\x1d\x56"
SAVE_LOCK = threading.Lock()


class EscPosDecodeError(ValueError):
    pass


def _png_chunk(chunk_type, payload):
    checksum = zlib.crc32(chunk_type)
    checksum = zlib.crc32(payload, checksum) & 0xFFFFFFFF
    return struct.pack(">I", len(payload)) + chunk_type + payload + struct.pack(">I", checksum)


def write_grayscale_png(path, rows):
    if not rows:
        raise EscPosDecodeError("The receipt does not contain any raster rows.")

    width = len(rows[0])
    if width <= 0 or any(len(row) != width for row in rows):
        raise EscPosDecodeError("The decoded receipt has inconsistent row widths.")

    raw_pixels = b"".join(b"\x00" + bytes(row) for row in rows)
    png = bytearray(b"\x89PNG\r\n\x1a\n")
    png.extend(_png_chunk(b"IHDR", struct.pack(">IIBBBBB", width, len(rows), 8, 0, 0, 0, 0)))
    png.extend(_png_chunk(b"IDAT", zlib.compress(raw_pixels, level=9)))
    png.extend(_png_chunk(b"IEND", b""))
    path.write_bytes(png)


def _decode_raster_bands(bands):
    if not bands:
        return []

    canvas_width = max(width_bytes * 8 for width_bytes, _, _ in bands)
    rows = []

    for width_bytes, height, raster in bands:
        band_width = width_bytes * 8
        left_padding = (canvas_width - band_width) // 2
        right_padding = canvas_width - band_width - left_padding

        for row_index in range(height):
            source_start = row_index * width_bytes
            source = raster[source_start : source_start + width_bytes]
            row = bytearray([255]) * left_padding

            for value in source:
                row.extend(0 if value & (0x80 >> bit) else 255 for bit in range(8))

            row.extend([255] * right_padding)
            rows.append(row)

    return rows


def decode_escpos_receipts(data):
    """Return one raster image per ESC/POS paper-cut command."""
    receipts = []
    current_bands = []
    index = 0

    while index < len(data):
        if data[index : index + 3] == RASTER_COMMAND:
            if index + 8 > len(data):
                raise EscPosDecodeError("The ESC/POS raster header is incomplete.")

            width_bytes = data[index + 4] | (data[index + 5] << 8)
            height = data[index + 6] | (data[index + 7] << 8)
            raster_length = width_bytes * height
            raster_start = index + 8
            raster_end = raster_start + raster_length

            if width_bytes <= 0 or height <= 0:
                raise EscPosDecodeError("The ESC/POS raster has invalid dimensions.")
            if raster_end > len(data):
                raise EscPosDecodeError("The ESC/POS raster data is incomplete.")

            current_bands.append((width_bytes, height, data[raster_start:raster_end]))
            index = raster_end
            continue

        if data[index : index + 2] == CUT_COMMAND:
            if current_bands:
                receipts.append(_decode_raster_bands(current_bands))
                current_bands = []

            # GS V 65/66 includes one additional feed byte; GS V 0/1 does not.
            index += 4 if index + 3 < len(data) and data[index + 2] in (65, 66) else 3
            continue

        index += 1

    if current_bands:
        receipts.append(_decode_raster_bands(current_bands))

    if not receipts:
        raise EscPosDecodeError(
            "No ESC/POS raster receipt was found. Confirm that the current Agent is sending "
            "ThermalReceiptRenderer output to this mock printer."
        )

    return receipts


def save_print_job(data, client_address, output_dir):
    output_dir.mkdir(parents=True, exist_ok=True)
    timestamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S_%f")

    with SAVE_LOCK:
        raw_path = output_dir / f"job_{timestamp}.bin"
        raw_path.write_bytes(data)
        receipts = decode_escpos_receipts(data)
        preview_paths = []

        for number, rows in enumerate(receipts, start=1):
            suffix = f"_{number:02d}" if len(receipts) > 1 else ""
            preview_path = output_dir / f"receipt_{timestamp}{suffix}.png"
            write_grayscale_png(preview_path, rows)
            preview_paths.append(preview_path)

    source = f"{client_address[0]}:{client_address[1]}"
    names = ", ".join(path.name for path in preview_paths)
    print(f"[OK] {source} -> {len(data):,} bytes -> {names}", flush=True)
    return preview_paths


class MockPrinterServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, server_address, output_dir):
        self.output_dir = output_dir
        super().__init__(server_address, MockPrinterHandler)


class MockPrinterHandler(socketserver.BaseRequestHandler):
    def handle(self):
        chunks = []
        while True:
            chunk = self.request.recv(64 * 1024)
            if not chunk:
                break
            chunks.append(chunk)

        data = b"".join(chunks)
        if not data:
            print(f"[WARN] Empty connection from {self.client_address[0]}", flush=True)
            return

        try:
            save_print_job(data, self.client_address, self.server.output_dir)
        except Exception as exc:
            print(f"[ERROR] Could not render job from {self.client_address[0]}: {exc}", flush=True)


def _receipt_entries(output_dir):
    entries = []
    for path in output_dir.glob("receipt_*.png"):
        stat = path.stat()
        entries.append(
            {
                "name": path.name,
                "url": "/receipts/" + urllib.parse.quote(path.name),
                "created": dt.datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %I:%M:%S %p"),
                "size": stat.st_size,
            }
        )
    return sorted(entries, key=lambda item: item["name"], reverse=True)


def _gallery_html():
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Raslan Mock Printer</title>
  <style>
    :root { color-scheme: light; font-family: Inter, "Segoe UI", Arial, sans-serif; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    body { margin: 0; background: #f2f0ec; color: #201f1d; }
    header { position: sticky; top: 0; z-index: 2; background: #fff; border-bottom: 1px solid #dedbd4; }
    .bar { max-width: 1440px; margin: 0 auto; min-height: 72px; padding: 14px 24px; display: flex; align-items: center; justify-content: space-between; gap: 20px; }
    h1 { margin: 0; font-size: 22px; letter-spacing: 0; }
    .subtitle { margin-top: 4px; color: #6b6862; font-size: 13px; }
    .status { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #166534; }
    .status::before { content: ""; width: 9px; height: 9px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 4px #dcfce7; }
    main { max-width: 1440px; margin: 0 auto; padding: 24px; }
    #empty { min-height: 55vh; display: grid; place-items: center; text-align: center; color: #77736c; }
    #empty strong { display: block; color: #2b2926; font-size: 18px; margin-bottom: 8px; }
    #receipts { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 20px; align-items: start; }
    article { background: #fff; border: 1px solid #d8d4cc; border-radius: 8px; overflow: hidden; box-shadow: 0 3px 12px rgba(35, 31, 25, .07); }
    article header { position: static; padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid #e7e3dc; }
    article h2 { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; letter-spacing: 0; }
    time { flex: none; color: #76716a; font-size: 11px; }
    .paper-wrap { padding: 18px; overflow: auto; background: #e9e6e0; text-align: center; }
    .paper { display: block; width: 100%; max-width: 576px; height: auto; margin: 0 auto; background: #fff; box-shadow: 0 2px 8px rgba(0, 0, 0, .15); image-rendering: auto; }
    @media (max-width: 640px) {
      .bar, main { padding-left: 14px; padding-right: 14px; }
      #receipts { grid-template-columns: minmax(0, 1fr); }
      .subtitle { display: none; }
    }
  </style>
</head>
<body>
  <header>
    <div class="bar">
      <div><h1>Raslan Mock Printer</h1><div class="subtitle">Actual ESC/POS output from the printing Agent</div></div>
      <div class="status">Listening</div>
    </div>
  </header>
  <main>
    <div id="empty"><div><strong>No receipts yet</strong>Create a print job in Raslan and it will appear here.</div></div>
    <section id="receipts" aria-live="polite"></section>
  </main>
  <script>
    const list = document.querySelector('#receipts');
    const empty = document.querySelector('#empty');
    let signature = '';

    function escapeHtml(value) {
      const node = document.createElement('span');
      node.textContent = value;
      return node.innerHTML;
    }

    async function refresh() {
      try {
        const response = await fetch('/api/receipts', { cache: 'no-store' });
        const receipts = await response.json();
        const nextSignature = receipts.map(item => item.name).join('|');
        if (nextSignature !== signature) {
          signature = nextSignature;
          empty.hidden = receipts.length > 0;
          list.innerHTML = receipts.map(item => `
            <article>
              <header><h2 title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</h2><time>${escapeHtml(item.created)}</time></header>
              <div class="paper-wrap"><a href="${item.url}" target="_blank" rel="noreferrer"><img class="paper" src="${item.url}" alt="Receipt preview" loading="lazy"></a></div>
            </article>`).join('');
        }
      } catch (error) {
        console.error('Gallery refresh failed', error);
      }
    }

    refresh();
    setInterval(refresh, 1500);
  </script>
</body>
</html>"""


class GalleryHandler(http.server.BaseHTTPRequestHandler):
    output_dir = DEFAULT_OUTPUT_DIR

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/":
            self._send_bytes(_gallery_html().encode("utf-8"), "text/html; charset=utf-8")
            return

        if parsed.path == "/api/receipts":
            payload = json.dumps(_receipt_entries(self.output_dir)).encode("utf-8")
            self._send_bytes(payload, "application/json; charset=utf-8", cache_control="no-store")
            return

        if parsed.path.startswith("/receipts/"):
            file_name = Path(urllib.parse.unquote(parsed.path[len("/receipts/") :])).name
            path = self.output_dir / file_name
            if path.is_file() and path.suffix.lower() == ".png":
                self._send_bytes(path.read_bytes(), "image/png", cache_control="no-store")
                return

        self.send_error(404)

    def _send_bytes(self, payload, content_type, cache_control="no-cache"):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", cache_control)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, _format, *_args):
        return


class GalleryServer(http.server.ThreadingHTTPServer):
    daemon_threads = True


def start_gallery(host, preferred_port, output_dir):
    GalleryHandler.output_dir = output_dir
    last_error = None

    for port in range(preferred_port, preferred_port + 10):
        try:
            server = GalleryServer((host, port), GalleryHandler)
            thread = threading.Thread(target=server.serve_forever, name="receipt-gallery", daemon=True)
            thread.start()
            return server, port
        except OSError as exc:
            last_error = exc

    raise OSError(f"Could not start the receipt gallery: {last_error}")


def parse_args():
    parser = argparse.ArgumentParser(
        description="Raslan TCP mock printer with ESC/POS receipt previews."
    )
    parser.add_argument("--host", default=DEFAULT_HOST, help="Printer listener host (default: 0.0.0.0).")
    parser.add_argument("--port", type=int, default=DEFAULT_PRINTER_PORT, help="Printer TCP port (default: 9100).")
    parser.add_argument("--gallery-host", default=DEFAULT_GALLERY_HOST, help="Gallery host (default: 127.0.0.1).")
    parser.add_argument("--gallery-port", type=int, default=DEFAULT_GALLERY_PORT, help="Gallery port (default: 9101).")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR, help="Directory for PNG and raw output.")
    parser.add_argument("--no-browser", action="store_true", help="Do not open the receipt gallery automatically.")
    parser.add_argument("--decode", type=Path, help="Decode an existing .bin job and exit.")
    return parser.parse_args()


def main():
    args = parse_args()
    output_dir = args.output_dir.resolve()

    if args.decode:
        source = args.decode.resolve()
        previews = save_print_job(source.read_bytes(), ("offline", 0), output_dir)
        print("Decoded: " + ", ".join(str(path) for path in previews))
        return

    output_dir.mkdir(parents=True, exist_ok=True)
    gallery_server, gallery_port = start_gallery(args.gallery_host, args.gallery_port, output_dir)
    gallery_url = f"http://localhost:{gallery_port}"
    printer_server = MockPrinterServer((args.host, args.port), output_dir)

    print(f"Raslan mock printer listening on {args.host}:{args.port}")
    print(f"Receipt gallery: {gallery_url}")
    print(f"Output directory: {output_dir}")
    print("Press Ctrl+C to stop.")

    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(gallery_url)).start()

    try:
        printer_server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping mock printer...")
    finally:
        printer_server.shutdown()
        printer_server.server_close()
        gallery_server.shutdown()
        gallery_server.server_close()


if __name__ == "__main__":
    main()
