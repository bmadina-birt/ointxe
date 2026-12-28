"""Solo para lecturas públicas de calendarios, incluidas las consultas de grupo por POST."""
from collections import Counter
import threading
import time

import httpx


class CalendarClient(httpx.Client):
    """Una repetición por consulta transitoria, con un tope por servidor y ejecución."""

    def __init__(self, *, pause=time.sleep, **kwargs):
        super().__init__(**kwargs)
        self.pause = pause
        self.lock = threading.Lock()
        self.retries = Counter()
        self.recovered = 0
        self.blocked = set()

    def send(self, request, **kwargs):
        host = request.url.host
        for attempt in range(2):
            with self.lock:
                if host in self.blocked:
                    raise httpx.RequestError("Consulta federativa en pausa", request=request)
            try:
                response = super().send(request, **kwargs)
            except httpx.TransportError:
                if attempt or not self.reserve(host):
                    raise
            else:
                if response.status_code in (401, 403, 429):
                    with self.lock:
                        self.blocked.add(host)
                    return response
                if attempt or response.status_code not in (408, 500, 502, 503, 504) or not self.reserve(host):
                    if attempt and response.is_success:
                        with self.lock:
                            self.recovered += 1
                    return response
                response.close()
            self.pause(3)

    def reserve(self, host):
        with self.lock:
            if self.retries[host] >= 4 or host in self.blocked:
                return False
            self.retries[host] += 1
            return True
