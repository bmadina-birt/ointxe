"""Importación privada en memoria. Nunca registrar excepciones con URL o datos del acta."""
import hashlib
import logging
import json
import os
import re
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone

import httpx

from .importers.acta import ActaError, ScannedSheet, MAX_PDF_BYTES, comparable_name, parse
from .importers.gisaski import Gisaski, Group
from .importers import basque, boxscore
from . import vault

SERVICE = "https://br-purple-firefly-bhtr1war-club.compute.c-10.eu-central-1.aws.neon.tech/sheets/"
SOURCE = re.compile(r"https://www\.afedegi\.com/baloncesto/uploads/actas/baloncesto/[\w./%-]+\.(pdf|jpg|jpeg|png)", re.I | re.ASCII)
VERSION = 3
HAND_VERSION = 6

# Solo en estos encuentros cotejados con el calendario. Los nombres alternativos
# corresponden al rival, no cambian la identidad de un equipo de Ointxe.
RIVAL_NAMES = {
    "gisaski-3293228": ("ARESKO BERDEA 2015", "ALEVÍN BERDEA LIGA"),
    "gisaski-3294021": ("BOST MACHINE TOOLS TAKE", "VISUAL-T TAKE"),
    "gisaski-3294018": ("EASO BASKET ECHEVERRIA & DEL VALLE (ORO)", "EASO BASKET TXURRUMURRU (ORO)"),
    "gisaski-3294436": ("ORDIZIA HAUNDI", "Ordizi Haundi"),
    "gisaski-3294502": ("LATZ TABERNA ISB", "LATZ TABERNA"),
    "gisaski-3290138": ("Cárnicas San Marcial Hondarribia", "MOYUA HONDARRIBIA"),
    "gisaski-3289939": ("ZASTBI BASKET", "ZAST BALLERS"),
    "gisaski-3293822": ("NATURKLIMA ASKATUAK GIPUZKOA", "ASKATUAK GIPUZKOA"),
}


# Variantes del propio club, contrastadas por partido, fecha y marcador.
TEAM_NAMES = {
    "gisaski-3293227": ("MONDRAGON LINGUA LIGA", "Mondragon Lingual Liga"),
    "gisaski-3294512": ("ARITU OINTXE (txiki)", "Ointxe Aritu"),
    "gisaski-3294502": ("ARITU OINTXE (txiki)", "Aritu Ointxe"),
    "gisaski-3294500": ("ARITU OINTXE (txiki)", "Aritu Ointxe"),
}


class SourcePaused(httpx.RequestError):
    """El servidor no responde. Se volverá a consultar en la próxima ejecución."""


class Reader(httpx.Client):
    """Limita los errores consecutivos por servidor solo durante esta ejecución."""
    def __init__(self, **options):
        super().__init__(timeout=httpx.Timeout(22, connect=7),
                         headers={"User-Agent": "OintxeAgenda/0.1"}, **options)
        self.failures = Counter()
        self.refused = set()

    def send(self, request, **options):
        host = request.url.host
        if self.failures[host] >= 4:
            raise SourcePaused("Servidor en pausa", request=request)
        try:
            response = super().send(request, **options)
        except httpx.TransportError:
            self.failures[host] += 1
            raise
        if response.status_code in (401, 403, 429):
            self.failures[host] = 4
            self.refused.add(host)
        elif response.status_code >= 500 or response.status_code == 408:
            self.failures[host] += 1
        else:
            self.failures[host] = 0
        return response


def publish(client, endpoint, items=None):
    """El permiso dura pocos minutos y no sale del trabajo de main."""
    for attempt in range(3):
        try:
            token = client.get(
                httpx.URL(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]).copy_set_param("audience", "ointxe-sheets"),
                headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]},
            ).raise_for_status().json()["value"]
            response = client.post(SERVICE + endpoint, json=items or {}, headers={
                "Authorization": "Bearer " + token, "X-Club-Season": "2026/27", "X-Club-ID": "ointxe",
            })
            return response.raise_for_status().json()
        except httpx.HTTPError as error:
            if attempt == 2 or (isinstance(error, httpx.HTTPStatusError) and error.response.status_code in (400, 401, 403, 422, 429)):
                raise
            time.sleep(3 * (attempt + 1))


def base(game, source="", status="unavailable"):
    return {k: game[k] for k in ("id", "team", "stamp")} | dict(source=source, status=status, version=VERSION)


def interpret(game, result):
    for side, actual in (("home", result.home_name), ("away", result.away_name)):
        pair = comparable_name(game[side]), comparable_name(actual)
        if pair[0] == pair[1]:
            continue
        alternate = (TEAM_NAMES if side==game["side"] else RIVAL_NAMES).get(game["id"])
        if not alternate or pair != tuple(map(comparable_name, alternate)):
            return {"status": "teams"}
    if result.date.isoformat() != game["day"]:
        return {"status": "date"}
    if list(result.score) != game["score"]:
        return {"status": "score"}
    players = [{k: v for k, v in p.items() if k != "side"} for p in result.players if p["side"] == game["side"]]
    if game.get("youth"):
        # Dos iniciales idénticas en la misma hoja no deben acumularse como una persona.
        counts = Counter(comparable_name(p["name"]) for p in players)
        for p in players:
            if counts[comparable_name(p['name'])]>1:
                p["name"] += " · #" + p["number"]
    return {"status": "pdf", "players": players, "periods": result.period_scores}


def manuscript(doc, game, raw, status):
    # La API conserva el borrador de la v6 separado de cualquier ficha.
    result = doc | {"status": status, "version": HAND_VERSION}
    try:
        from .importers.hand import extract
        guide = extract(bytes(raw), game)
        if guide:
            result["guide"] = guide
    except Exception:
        # Una foto ilegible o un formato desconocido permite la transcripción manual.
        pass
    return result


def inspect(client, game, url):
    last = game["last"]
    if not url:
        return None if last and last["status"] == "missing" and fresh(game) else base(game, status="missing")
    if not SOURCE.fullmatch(url) or ".." in url or re.search("%2[ef]", url, re.I):
        return base(game)
    # La v3 conserva las lecturas anteriores de las categorías de cuatro cuartos.
    photo = not url.lower().endswith(".pdf")
    if last and last["status"] in ("photo", "scan"):
        compatible = last["version"] == HAND_VERSION
    else:
        compatible = last and (last["version"] == VERSION or
                               (VERSION == 3 and last["version"] in (1, 2) and not game.get("youth")))
    same = compatible and last["link"] == hashlib.sha256(url.encode()).hexdigest()
    headers = {}
    if same and last["hash"] and last["status"] != "unavailable":
        if fresh(game):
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
                return doc | {k: last[k] for k in ("hash", "etag", "modified", "status", "version")} | {"unchanged": True}
            response.raise_for_status()
            raw = bytearray()
            for chunk in response.iter_bytes():
                if len(raw) + len(chunk) > MAX_PDF_BYTES:
                    return doc | {"status": "format"}
                raw.extend(chunk)
            doc.update(etag=response.headers.get("etag", ""), modified=response.headers.get("last-modified", ""))
        if not (raw.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")) if photo else raw.startswith(b"%PDF")):
            return doc
        vault.observe(game, raw, url)
        doc["hash"] = hashlib.sha256(raw).hexdigest()
        if same and last["hash"] == doc["hash"] and last["status"] != "unavailable":
            return doc | {"status": last["status"], "version": last["version"], "unchanged": True}
        if photo:
            return manuscript(doc, game, raw, "photo")
        return doc | interpret(game, parse(bytes(raw), allow_unknown_starters=True, team_side=game['side'],
                                           youth_periods=game.get("youth")))
    except ScannedSheet:
        return manuscript(doc, game, raw, "scan")
    except ActaError:
        return doc | {"status": "format"}
    except Exception:
        return doc


def fresh(game):
    """El plan ya descarta la marca si cambia fecha, grupo, equipos o tanteo."""
    last = game.get("last")
    if not last:
        return False
    stage = game.get("stage", "")
    # La ausencia confirmada de enlace y los rechazos con documento válido
    # caducan pronto. Un fallo de transporte nunca acredita una comprobación.
    pending = last["status"] in ("missing", "format", "invalid")
    if pending:
        if not stage.startswith("gis-") or stage.startswith("gis-29-620-") or last.get("version") != VERSION:
            return False
        if last["status"] != "missing" and not re.fullmatch(r"[a-f0-9]{64}", last.get("hash") or ""):
            return False
        if not last.get("checked"):
            return False
    elif last["status"] not in ("pdf", "photo", "scan", "fvb", "feb"):
        return False
    expected = 4 if stage.startswith("gis-29-620-") else VERSION
    if expected != 4 and last["status"] in ("photo", "scan"):
        expected = HAND_VERSION
    compatible = expected == 3 and last["version"] in (1, 2) and not game.get("youth")
    if not compatible and last["version"] != expected:
        return False
    now = datetime.now(timezone.utc)
    age = (now - datetime.fromisoformat(last["checked"])).total_seconds()
    days = (now.date() - datetime.fromisoformat(game["day"]).date()).days
    return 0 <= age < (16 * 3600 if pending or days <= 10 else 7 * 86400)


def recent(game, url, version=VERSION):
    last = game.get("last")
    return (fresh(game) and last["version"] == version
            and last["link"] == hashlib.sha256(url.encode()).hexdigest())


def fingerprint(result):
    return hashlib.sha256(json.dumps(result, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def feb_sheet(client,game):
    if not re.fullmatch("feb-[0-9]+",game["id"]):
        return base(game)
    url="https://baloncestoenvivo.feb.es/partido/"+game["id"][4:]
    if recent(game,url):
        return None
    time.sleep(.45)
    try:
        page=client.get(url,follow_redirects=True).raise_for_status()
        if page.url.host!="baloncestoenvivo.feb.es":
            return base(game)
        result=boxscore.extract(game,page.text)
        return base(game,url)|result|{"hash":fingerprint(result)}
    except httpx.HTTPError:
        return base(game,url)
    except ValueError as e:
        if str(e) in ("tabla","minutos","parciales","tiros","fila"):
            print("FEB. Comprobar formato de "+str(e)+".")
        return base(game,url,"format")
    except Exception:
        return base(game,url,"format")


def basque_sheet(widget,game,candidates):
    match=basque.match_for(game,candidates)
    if not match:
        return base(game,status="teams")
    url=basque.link(match)
    if not basque.visible(match):
        return base(game,url,"missing")
    if [int(match[k]) for k in ("localScore","visitorScore")]!=game["score"]:
        return base(game,url,"score")
    if recent(game,url,4):
        return None
    doc=base(game,url,"photo") | {"version":4}
    if not match.get("matchRecord"):
        return doc | {"status":"missing"}
    try:
        private_url=widget.image(match)
        if not private_url:
            return doc | {"status":"missing"}
        raw=bytearray()
        with widget.client.stream("GET", private_url, follow_redirects=False) as response:
            response.raise_for_status()
            for chunk in response.iter_bytes():
                if len(raw)+len(chunk)>MAX_PDF_BYTES:
                    return doc
                raw.extend(chunk)
        vault.observe(game, raw, url)
        doc["hash"]=hashlib.sha256(raw).hexdigest()
        previous=game.get("last")
        if previous and previous["version"]==4 and previous["status"] in ("fvb","photo") and previous["hash"]==doc["hash"]:
            return doc | {"status":previous["status"],"unchanged":True}
        from .importers.printed import extract
        return doc|extract(bytes(raw),game)
    except httpx.HTTPError:
        return doc | {"status":"unavailable"}
    except (ValueError, OSError):
        return doc


def collect(client, games):
    groups = defaultdict(list)
    for game in games:
        groups[game["stage"]].append(game)
    widget=None
    # Los servidores son independientes. No volver a abrir un grupo completo vigente.
    def priority(stage):
        return 0 if stage == "2026-feb-lf2-b" else 1 if stage.startswith("gis-29-620-") else 2

    for stage in sorted(groups, key=priority):
        group_games = groups[stage]
        if all(fresh(game) for game in group_games):
            yield from (None for _ in group_games)
            continue
        if stage=="2026-feb-lf2-b":
            for game in group_games:
                yield feb_sheet(client,game)
            continue
        if stage.startswith("gis-29-620-"):
            if stage not in basque.GROUPS:
                for game in group_games:
                    yield base(game,status="missing")
                continue
            candidates=None
            for attempt in range(2):
                try:
                    widget=widget or basque.Basketbasko(client)
                    candidates=widget.group(stage)
                    break
                except SourcePaused:
                    break
                except Exception as error:
                    code=error.response.status_code if isinstance(error,httpx.HTTPStatusError) else type(error).__name__
                    print("Basketbasko. Lectura de", "grupo" if widget else "competición",code)
                    if code in (401,403,429) or attempt:
                        break
                    time.sleep(3)
            if candidates is None:
                for game in group_games:
                    yield None if fresh(game) else base(game)
                continue
            for game in group_games:
                try:
                    yield basque_sheet(widget,game,candidates)
                except Exception:
                    yield base(game)
            continue
        group = Group(*stage.split("-")[1:], "", "")
        links = {}
        wanted = {game["id"] for game in group_games}
        for attempt in range(3):
            try:
                rows = Gisaski(client).matches(group, refresh_existing=True)
                links.update({"gisaski-" + row["external_id"]: row["acta_url"] for row in rows})
                if wanted.issubset(links):
                    break
                reason = "incompleto"
            except SourcePaused:
                break
            except Exception as error:
                reason = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else type(error).__name__
                if reason in (401, 403, 429):
                    print("Gisaski. Consulta no disponible", reason)
                    break
            if attempt < 2:
                time.sleep(2 * (attempt + 1))
            else:
                print("Gisaski. Calendario de grupo", reason)
        for game in group_games:
            if game["id"] not in links:
                yield None if fresh(game) else base(game)
            else:
                yield inspect(client, game, links[game["id"]])


def federation(game):
    stage = game.get("stage", "")
    return "feb" if stage.startswith("2026-feb-") else "basketbasko" if stage.startswith("gis-29-620-") else "gisaski"


def synchronize(api, games, tracked, pause=time.sleep):
    """Un segundo pase acotado solo para las consultas que fallaron por transporte."""
    started = time.monotonic()
    totals, batch = Counter(), []
    sources = {key: dict(total=0, unavailable=0, retried=0, recovered=0)
               for key in ("gisaski", "basketbasko", "feb")}
    def key(game):
        return game["id"], game["team"]

    by_id = {key(g): g for g in games}
    for game in games:
        sources[federation(game)]["total"] += 1

    def flush():
        if batch:
            totals.update(publish(api, "batch", list(batch)))
            batch.clear()

    def save(record):
        if record is None:
            totals["unchanged"] += 1
            return
        if record["status"] == "unavailable":
            game = by_id[key(record)]
            sources[federation(game)]["unavailable"] += 1
            totals["unavailable"] += 1
            if game.get("last") and game["last"]["status"] != "unavailable":
                totals["kept"] += 1
                return
        batch.append(record)
        if len(batch) == 8:
            flush()

    pending = {}
    with Reader() as reader:
        for record in collect(reader, games):
            if record and record["status"] == "unavailable":
                pending[key(record)] = record
            else:
                save(record)
        flush()
        # Mantener las negativas explícitas incluso durante la segunda pasada.
        blocked = reader.refused
        denied = set()
        for host in blocked:
            if host in ("www.gisaski.eus", "www.afedegi.com"):
                denied.add("gisaski")
            elif host == "baloncestoenvivo.feb.es":
                denied.add("feb")
            else:
                denied.add("basketbasko")
        again = [by_id[k] for k in pending if federation(by_id[k]) not in denied]
    if tracked and again and time.monotonic()-started < 660:
        pause(65)
        with Reader() as reader:
            reader.failures.update({host: 4 for host in blocked})
            again = sorted(again, key=lambda g: g["day"], reverse=True)
            again = [g | {"last": None} if fresh(g) or (g.get("last") or {}).get("status") == "missing"
                     else g for g in again]
            for record in collect(reader, again):
                if record:
                    old = pending.pop(key(record))
                    counts = sources[federation(by_id[key(old)])]
                    counts["retried"] += 1
                    if record["status"] != "unavailable":
                        counts["recovered"] += 1
                    save(record)
                if time.monotonic()-started > 880:
                    break
    for record in pending.values():
        save(record)
    flush()
    if tracked:
        publish(api, "status", {"phase": "done", "sources": sources, "saved": totals["saved"]})
    return totals


def backup(api):
    """El flujo solo envía su identidad. Cloudflare recibe una copia ya cifrada desde Neon."""
    for delay in (0, 6, 18):
        try:
            if delay:
                time.sleep(delay)
            url = httpx.URL(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]).copy_set_param("audience", "ointxe-backup")
            token = api.get(url, headers={
                "Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"],
            }).raise_for_status().json()["value"]
            answer = api.post("https://ointxe.pages.dev/api/respaldo",
                              headers={"Authorization": "Bearer " + token})
            if answer.status_code in (401, 403, 429):
                break
            if answer.status_code == 200 and answer.json().get("ok") is True:
                print("Copia cifrada comprobada en R2.")
                return True
        except (httpx.HTTPError, KeyError, ValueError):
            continue
    print("No se pudo confirmar la copia de recuperación.")
    return False


def run(tracked=False):
    with httpx.Client(timeout=30, follow_redirects=False, trust_env=False) as api:
        if tracked:
            publish(api, "status", {"phase": "start"})
        try:
            games = publish(api, "plan")
            start = time.monotonic()
            with vault.capture() as seen:
                totals = synchronize(api, games, tracked)
        except Exception:
            if tracked:
                publish(api, "status", {"phase": "error"})
            raise
        finally:
            backed_up = backup(api) if tracked else True
        if tracked and time.monotonic() - start < 750:
            try:
                with Reader() as client:
                    vault.run(api, client, seen, min(start + 850, time.monotonic() + 260))
            except Exception:
                print("Custodia aplazada. La próxima sincronización volverá a intentarlo.")
    print("Partidos: %d. Guardadas: %d. Conservadas: %d. Sin cambios: %d. Pendientes: %d. Sin acceso: %d." %
          (len(games), *(totals[k] for k in ("saved", "kept", "unchanged", "pending", "unavailable"))))
    return 1 if totals["unavailable"] or not backed_up else 0


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    try:
        sys.exit(run(tracked=True))
    except Exception:
        print("Carga interrumpida. Se conservan las fichas anteriores. Reintentar el trabajo de actas.")
        sys.exit(1)
