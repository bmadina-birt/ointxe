"""Custodia independiente de la importación deportiva. Sin ficheros ni datos personales en los logs."""

import os
import re
import time
from collections import Counter, defaultdict
from contextlib import contextmanager
from contextvars import ContextVar

import httpx

from .importers import basque
from .importers.acta import MAX_PDF_BYTES
from .importers.gisaski import Gisaski, Group

PORTAL = "https://ointxe.pages.dev/api/"
AFED = "https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/"
# Grupos del widget contrastados con fecha, posición del club y resultado.
REGIONAL = {
    "gis-27-561-152-1": ("2140",), "gis-27-561-152-4": ("2357",),
    "gis-27-561-153-4": ("2361",), "gis-27-561-154-1": ("2141",),
    "gis-27-561-154-4": ("2359",), "gis-27-561-20-2": ("2186",),
    "gis-27-561-21-1": ("2188",), "gis-27-561-21-2": ("2191",),
    "gis-27-561-23-1": ("2138",), "gis-27-561-23-2": ("2183",),
    "gis-28-592-152-4": ("2698",), "gis-28-592-153-1": ("2518",),
    "gis-28-592-153-3": ("2701",), "gis-28-592-153-5": ("2786",),
    "gis-28-592-25-1": ("2512",), "gis-28-592-25-2": ("2528", "2681"),
    "basketbasko-2025-2532": ("2532",), "basketbasko-2025-2767": ("2767",),
    **{k: (v[2],) for k, v in basque.GROUPS.items()},
}
_capture = ContextVar("originals", default=None)


def signature(raw):
    return len(raw) >= 32 and raw.startswith((b"%PDF-", b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n"))


@contextmanager
def capture():
    """Reutilizar los bytes que ya ha comprobado el lector. Memoria acotada al trabajo."""
    observed = {}
    token = _capture.set(observed)
    try:
        yield observed
    finally:
        _capture.reset(token)


def observe(game, raw, url):
    seen = _capture.get()
    if seen is not None and signature(raw) and sum(len(x[1]) for x in seen.values()) + len(raw) <= 48 * 1024**2:
        seen[game["id"]] = (url, bytes(raw))


class Vault:
    """El JWT de este servicio nunca se envía al cliente que consulta las federaciones."""

    def __init__(self, api):
        self.api = api
        self.expires = 0

    def send(self, slug, key="", **kwargs):
        if time.monotonic() >= self.expires:
            url = httpx.URL(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]).copy_set_param("audience", "ointxe-vault")
            auth = "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]
            self.token = self.api.get(url, headers={"Authorization": auth}).raise_for_status().json()["value"]
            self.expires = time.monotonic() + 210
        headers = {"Authorization": "Bearer " + self.token}
        if key:
            headers["Content-Type"] = "application/octet-stream"
        target = PORTAL + "custodia/" + slug + ("/" + key if key else "")
        for i in range(3):
            r = self.api.request("PUT" if kwargs else "POST", target, headers=headers,
                                 follow_redirects=False, **kwargs)
            if r.status_code not in (423, 429, 503) or i == 2:
                return r
            time.sleep(i + 1)


def candidates(games, plan, stamp, observed):
    """No volver a sondear los 298 originales retirados en 2024/25."""
    due = []
    for g in games:
        key, stage = g["id"], g["stage"]
        local = re.fullmatch(r"gis-(\d+)-\d+-\d+-\d+", stage)
        if (not g["score"] or g.get("archived") or not re.fullmatch(r"(gisaski|bb)-\d{2,10}", key)
                or stage not in REGIONAL and (not local or int(local[1]) < 28)):
            continue
        row = plan["checks"].get(key, {})
        checked = row.get("at", 0)
        age = stamp - checked
        have = plan["files"].get(key, {}).get("ready")
        recent = key in observed and not have
        # Un enlace pendiente de archivar se revisa antes que los originales ya guardados.
        delay = 0 if row.get("ref") and not have else (7 if row.get("ref") else 14) * 86400000
        if recent or age >= delay:
            due.append((recent, checked, g))
    due.sort(key=lambda x: x[2]["day"], reverse=True)
    due.sort(key=lambda x: (not x[0], x[1]))
    return [g for _, _, g in due]


def find_match(game, rows, year):
    matches = [
        m for m in rows if str(m["season"]) == str(year)
        and str(m["idLocalClub" if game["homeId"] else "idVisitorClub"]) == "401"
        and m["matchDay"][:10] == game["day"]
        and [str(m["localScore"]), str(m["visitorScore"])] == list(map(str, game["score"]))
        and (not game["id"].startswith("bb-") or game["id"] == "bb-" + str(m["idMatch"]))
    ]
    return matches[0] if len(matches) == 1 else None


def download(client, url, probe):
    # No seguir redirecciones ni aceptar páginas de error con HTTP 200.
    time.sleep(0.35)
    with client.stream("GET", url, follow_redirects=False,
                       headers={"Range": "bytes=0-63"} if probe else {}) as response:
        if response.status_code in (403, 404, 410, 401):
            return b""
        response.raise_for_status()
        if response.status_code != 200 and not (probe and response.status_code == 206):
            return b""
        raw = bytearray()
        for block in response.iter_bytes(chunk_size=64 if probe else 65536):
            if len(raw) + len(block) > MAX_PDF_BYTES:
                return b""
            raw.extend(block)
            if probe:
                break
        return bytes(raw) if signature(raw) else b""


def locate(client, widget, g, year, rows, have, observed):
    key = g["id"]
    old_url, raw = observed.get(key, ("", None))
    if g["stage"] in REGIONAL:
        match = find_match(g, rows, year)
        if not match or not basque.visible(match) or not match.get("matchRecord"):
            return "", None
        ref = basque.link(match).split("=")[-1]
        if have:
            return ref, None
        if not raw or old_url != basque.link(match):
            url = widget.image(match)
            raw = download(client, url, False) if url else None
    else:
        if key not in rows:
            return "", None
        url = rows[key]
        ref = url.removeprefix(AFED)
        if not url.startswith(AFED) or not re.fullmatch(r"[LC]" + key[8:] + r"\.(?:pdf|jpe?g|png)", ref, re.I):
            return "", None
        # Verificar la publicación actual aunque se haya conservado una copia.
        if not raw or old_url != url:
            raw = download(client, url, have)
    return (ref, None if have else raw) if raw else ("", None)


def groups(client, stage, widget):
    if stage in REGIONAL:
        rows = []
        for group in REGIONAL[stage]:
            doc = widget.get("FCBQWeb/getAllGamesByGrupWithMatchRecords/" + group)
            rows.extend(m for rnd in doc["rounds"].values() for m in rnd["matches"].values()
                        if str(m["idGroup"]) == group)
        return rows
    group = Group(*stage.split("-")[1:], "", "")
    return {"gisaski-" + r["external_id"]: r["acta_url"]
            for r in Gisaski(client).matches(group, refresh_existing=True)}


def run(api, client, observed, deadline):
    totals = Counter()
    vault = Vault(api)
    active = api.get(PORTAL + "agenda").raise_for_status().json()
    current = int(active["season"][:4])
    widget = None
    limited = False
    for year in range(current, 2023, -1):
        if time.monotonic() >= deadline:
            break
        slug = f"{year}-{str(year+1)[-2:]}"
        book = active if year == current else api.get(PORTAL + "agenda/" + slug).raise_for_status().json()
        if book["season"].replace("/", "-") != slug:
            raise ValueError("Temporada")
        plan = vault.send(slug).raise_for_status().json()
        pending = candidates(book["games"], plan, time.time() * 1000, observed)
        stages = defaultdict(list)
        # Reservar parte de cada turno para la campaña anterior, antes de que caduque.
        cap = 22 if year == current else 26 if year == current - 1 else 12
        if not pending:
            continue
        if any(plan.get("usage", {}).get(k, 0) >= v for k, v in plan.get("limits", {}).items()):
            limited = True
        for g in pending[:cap+32]:
            stages[g["stage"]].append(g)
        updates = []
        count = 0
        for stage, batch in stages.items():
            if time.monotonic() >= deadline:
                break
            try:
                if stage in REGIONAL and not widget:
                    widget = basque.Basketbasko(client)
                rows = groups(client, stage, widget)
                if not rows:
                    continue
            except Exception:
                totals["retry"] += 1
                continue
            for g in batch:
                if time.monotonic() >= deadline:
                    break
                key = g["id"]
                have = plan["files"].get(key, {}).get("ready")
                if not have and not limited and count >= cap and key in plan["checks"]:
                    continue
                try:
                    ref, raw = locate(client, widget, g, year, rows, have or limited or count >= cap, observed)
                except Exception:
                    totals["retry"] += 1
                    continue
                updates.append({"id": key, "ref": ref})
                totals["visible"] += bool(ref)
                if not raw:
                    continue
                count += 1
                try:
                    result = vault.send(slug, key, content=raw)
                    if result.status_code == 507:
                        limited = True
                    elif result.status_code == 409:
                        totals["conflict"] += 1
                    else:
                        result.raise_for_status()
                        totals["saved"] += result.status_code == 201
                except httpx.HTTPError:
                    totals["retry"] += 1
        if updates:
            vault.send(slug, json=updates).raise_for_status()
    print("Custodia. Enlaces comprobados: %d. Originales nuevos: %d. Conflictos: %d. Reintentos: %d." %
          tuple(totals[k] for k in ("visible", "saved", "conflict", "retry")))
    if limited:
        print("Custodia en pausa por el límite de almacenamiento. Se conservan las estadísticas.")
    return totals
