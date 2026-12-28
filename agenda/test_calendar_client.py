from unittest import TestCase
from unittest.mock import Mock

import httpx
from .importers.calendar_client import CalendarClient


class CalendarTests(TestCase):
    def test_isolated_failures_are_recovered_for_read_only_forms(self):
        requests = []
        def read(request):
            requests.append(request.content)
            if len(requests) == 1:
                raise httpx.ConnectTimeout("temporary", request=request)
            return httpx.Response(200, text="ok")
        pause = Mock()
        with CalendarClient(transport=httpx.MockTransport(read), pause=pause) as client:
            response = client.post("https://fixture.invalid/list", data={"group": "3"})
        self.assertEqual(response.text, "ok")
        self.assertEqual(requests, [b"group=3", b"group=3"])
        self.assertEqual(client.recovered, 1)
        pause.assert_called_once_with(3)

    def test_refusal_stops_that_source_and_transient_errors_have_a_budget(self):
        pause = Mock()
        def read(request):
            return httpx.Response(429 if request.url.host == "a.invalid" else 503)
        with CalendarClient(transport=httpx.MockTransport(read), pause=pause) as client:
            self.assertEqual(client.get("https://a.invalid").status_code, 429)
            with self.assertRaises(httpx.RequestError):
                client.get("https://a.invalid/two")
            pause.assert_not_called()
            for _ in range(7):
                self.assertEqual(client.get("https://b.invalid").status_code, 503)
            self.assertEqual(pause.call_count, 4)
            self.assertEqual(client.recovered, 0)
