"""Importación privada en memoria. Nunca registrar excepciones con URL o datos del acta."""
import hashlib
import logging
import os
import re
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone

import httpx

from .importers.acta import ActaError, ScannedSheet, MAX_PDF_BYTES, comparable_name, parse
from .importers.gisaski import Gisaski, Group

SERVICE = "https://br-purple-firefly-bhtr1war-club.compute.c-10.eu-central-1.aws.neon.tech/sheets/"
SOURCE = re.compile(r"https://www\.afedegi\.com/baloncesto/uploads/actas/baloncesto/[\w./%-]+\.(pdf|jpg|jpeg|png)", re.I | re.ASCII)
VERSION = 2

# Solo en estos encuentros cotejados con el calendario. Los nombres alternativos
# corresponden al rival, no cambian la identidad de un equipo de Ointxe.
RIVAL_NAMES = {
    "gisaski-3290138": ("Cárnicas San Marcial Hondarribia", "MOYUA HONDARRIBIA"),
    "gisaski-3289939": ("ZASTBI BASKET", "ZAST BALLERS"),
    "gisaski-3293822": ("NATURKLIMA ASKATUAK GIPUZKOA", "ASKATUAK GIPUZKOA"),
}


def publish(client, endpoint, items=None):
    """El permiso dura pocos minutos y no sale del trabajo de main."""
    for attempt in range(3):
        try:
            token = client.get(
                httpx.URL(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]).copy_set_param("audience", "ointxe-sheets"),
                headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]},
            ).raise_for_status().json()["value"]
            response = client.post(SERVICE + endpoint, json=items or {}, headers={"Authorization": "Bearer " + token})
            return response.raise_for_status().json()
        except httpx.HTTPError as error:
            if attempt == 2 or (isinstance(error, httpx.HTTPStatusError) and error.response.status in (400, 401, 403, 422)):
                raise
            time.sleep(3 * (attempt + 1))


def base(game, source="", status="unavailable"):
    return {k: game[k] for k in ("id", "team", "stamp")} | dict(source=source, status=status, version=VERSION)


def interpret(game, result):
    for side, actual in (("home", result.home_name), ("away", result.away_name)):
        pair = comparable_name(game[side]), comparable_name(actual)
        if pair[0] == pair[1]:
            continue
        alternate = RIVAL_NAMES.get(game["id"])
        if side == game["side"] or not alternate or pair != tuple(map(comparable_name, alternate)):
            return {"status": "teams"}
    if result.date.isoformat() != game["day"]:
        return {"status": "date"}
    if list(result.score) != game["score"]:
        return {"status": "score"}
    players = [{k: v for k, v in p.items() if k != "side"} for p in result.players if p["side"] == game["side"]]
    return {"status": "pdf", "players": players, "periods": result.period_scores}


def inspect(client, game, url):
    last = game["last"]
    if not url:
        return None if last and last["status"] == "missing" else base(game, status="missing")
    if not SOURCE.fullmatch(url) or ".." in url or re.search("%2[ef]", url, re.I):
        return base(game)
    # La v2 solo modifica la lectura de casos pendientes. Reutiliza PDF ya aceptados.
    compatible = last and (last["version"] == VERSION or
                           (VERSION == 2 and last["version"] == 1 and last["status"] in ("pdf","photo")))
    same = compatible and last["link"] == hashlib.sha256(url.encode()).hexdigest()
    if not url.lower().endswith(".pdf"):
        return None if same and last["status"] == "photo" else base(game, url, "photo")
    headers = {}
    if same and last["hash"] and last["status"] != "unavailable":
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(last["checked"])).total_seconds()
        # Últimas jornadas: más frecuentes. Revisar también rectificaciones tardías a igual URL.
        days = (datetime.now(timezone.utc).date() - datetime.fromisoformat(game["day"]).date()).days
        if age < (16 * 3600 if days <= 10 else 7 * 86400):
            return None
        if last["etag"]:
            headers["If-None-Match"] = last["etag"]
        elif last["modified"]:
            headers["If-Modified-Since"] = last["modified"]
    doc = base(game, url)
    try:
        time.sleep(0.35)
        with client.stream("GET", url, headers=headers, follow_redirects=False) as response:
            if response.status_code == 304 and headers:
                return doc | {k: last[k] for k in ("hash", "etag", "modified", "status")} | {"unchanged": True}
            response.raise_for_status()
            raw = bytearray()
            for chunk in response.iter_bytes():
                if len(raw) + len(chunk) > MAX_PDF_BYTES:
                    return doc | {"status": "format"}
                raw.extend(chunk)
            doc.update(etag=response.headers.get("etag", ""), modified=response.headers.get("last-modified", ""))
        if not raw.startswith(b"%PDF"):
            return doc
        doc["hash"] = hashlib.sha256(raw).hexdigest()
        if same and last["hash"] == doc["hash"] and last["status"] != "unavailable":
            return doc | {"status": last["status"], "unchanged": True}
        return doc | interpret(game, parse(bytes(raw), allow_unknown_starters=True, team_side=game['side']))
    except ScannedSheet:
        return doc | {"status": "scan"}
    except ActaError:
        return doc | {"status": "format"}
    except Exception:
        return doc


def collect(client, games):
    groups = defaultdict(list)
    for game in games:
        groups[game["stage"]].append(game)
    for stage, group_games in groups.items():
        group = Group(*stage.split("-")[1:], "", "")
        for attempt in range(2):
            try:
                rows = Gisaski(client).matches(group, refresh_existing=True)
                links = {"gisaski-" + row["external_id"]: row["acta_url"] for row in rows}
                break
            except Exception:
                links = {}
                if not attempt:
                    time.sleep(2)
        for game in group_games:
            if game["id"] not in links:
                yield base(game)
            else:
                yield inspect(client, game, links[game["id"]])


def run():
    totals = Counter()
    with httpx.Client(timeout=30, follow_redirects=False, trust_env=False) as api, httpx.Client(timeout=20) as reader:
        games = publish(api, "plan")
        batch = []
        for record in collect(reader, games):
            if record is None:
                totals["unchanged"] += 1
                continue
            if record["status"] == "unavailable":
                totals["unavailable"] += 1
            batch.append(record)
            if len(batch) == 8:
                totals.update(publish(api, "batch", batch))
                batch.clear()
        if batch:
            totals.update(publish(api, "batch", batch))
    print("Partidos: %d. Guardadas: %d. Conservadas: %d. Sin cambios: %d. Pendientes: %d. Sin acceso: %d." %
          (len(games), *(totals[k] for k in ("saved", "kept", "unchanged", "pending", "unavailable"))))
    return 1 if totals["unavailable"] else 0


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    try:
        sys.exit(run())
    except Exception:
        print("Carga interrumpida. Se conservan las fichas anteriores. Reintentar el trabajo de actas.")
        sys.exit(1)
