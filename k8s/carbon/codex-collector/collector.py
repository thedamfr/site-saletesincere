from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

CPU_STAT = Path('/host-system-slice/penthouse-codex-recovery.service/cpu.stat')
METRIC = 'penthouse_codex_cpu_seconds_total'
METADATA = (
    f'# HELP {METRIC} CPU time of managed Codex and descendants in its cgroup.\n'
    f'# TYPE {METRIC} counter\n'
)


def render_metrics(cpu_stat=CPU_STAT):
    try:
        lines = cpu_stat.read_text(encoding='ascii').splitlines()
    except (OSError, UnicodeError):
        return METADATA

    records = [fields for fields in map(str.split, lines) if fields[:1] == ['usage_usec']]
    if len(records) != 1 or len(records[0]) != 2 or not records[0][1].isdigit():
        return METADATA
    seconds, microseconds = divmod(int(records[0][1]), 1_000_000)
    return f'{METADATA}{METRIC} {seconds}.{microseconds:06d}\n'


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/healthz':
            self.respond('ok\n', 'text/plain; charset=utf-8')
        elif self.path == '/metrics':
            self.respond(render_metrics(), 'text/plain; version=0.0.4; charset=utf-8')
        else:
            self.send_error(404)

    def respond(self, content, content_type):
        body = content.encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_args):
        pass


if __name__ == '__main__':
    with HTTPServer(('0.0.0.0', 9103), Handler) as server:
        server.serve_forever()
