"""Control colectivo de calendario. No almacena el widget ni interviene en la lectura de actas."""

from datetime import datetime
import re

import httpx

from .acta import comparable_name
from .basque import Basketbasko, GROUPS


def difference(game, rows, report=None):
    """Buscar por participantes y grupo, sin exigir que coincida el día que se comprueba."""
    category, team, group = GROUPS[game["stage"]]
    home = bool(game["homeId"])
    candidates = [
        row for row in rows
        if str(row.get("season")) == "2026"
        and str(row.get("idGroup")) == group
        and str(row.get("idCategorySigned")) == category
        and str(row.get("idLocalTeam" if home else "idVisitorTeam")) == team
        and comparable_name(row.get("nameLocalTeam") or "") == comparable_name(game["home"])
        and comparable_name(row.get("nameVisitorTeam") or "") == comparable_name(game["away"])
    ]
    if len(candidates) != 1:
        return "sin coincidencia única"
    other = candidates[0]
    try:
        stamp = datetime.strptime(other["matchDay"][:16], "%Y-%m-%d %H:%M")
    except (ValueError, KeyError, TypeError):
        return "fecha sin confirmar en Basketbasko"
    diff = []
    day, hour = stamp.strftime("%Y-%m-%d"), stamp.strftime("%H:%M")
    if report is not None:
        report["times"][game["id"]] = [day, hour]
    if day != game["day"] or hour != game["hour"]:
        diff.append(f"Gisaski {game['day']} {game['hour']} / Basketbasko {day} {hour}")
    if game.get("score") and other.get("resultsVisibles") is not True:
        if report is not None:
            report.setdefault("unverified", []).append(game["id"])
    elif game.get("score"):
        try:
            score = [int(other[key]) for key in ("localScore", "visitorScore")]
        except (ValueError, KeyError, TypeError):
            diff.append("marcador sin confirmar en Basketbasko")
            if report is not None:
                report.setdefault("unverified", []).append(game["id"])
        else:
            if game["score"] != score:
                diff.append("diferencia de marcador")
                if report is not None:
                    report["scores"].append(game["id"])
    return " · ".join(diff)


def audit(games, log, factory=Basketbasko):
    groups = {}
    for g in games:
        if g["stage"].startswith("gis-29-620-") and g["status"] not in ("suspended", "cancelled", "postponed"):
            groups.setdefault(g["stage"], []).append(g)
    total = sum(len(matches) for matches in groups.values())
    report = {"total": total, "times": {}, "scores": [], "unmapped": []}
    if not groups:
        return report
    checked = warnings = 0
    with httpx.Client(timeout=8, follow_redirects=False) as client:
        widget = factory(client)
        for stage, matches in groups.items():
            if stage not in GROUPS:
                report["unmapped"].append(stage)
                log("::warning::Nueva fase autonómica sin equivalencia en Basketbasko.")
                continue
            try:
                rows = widget.group(stage)
            except Exception as exc:
                log(f"::warning::No se ha podido contrastar el grupo {stage}.")
                if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code in (401, 403, 429):
                    break
                continue
            for game in matches:
                try:
                    message = difference(game, rows, report)
                except (KeyError, TypeError, ValueError, AttributeError):
                    message = "dato federativo no interpretable"
                checked += 1
                if message:
                    warnings += 1
                    code = re.sub(r"[^a-zA-Z0-9-]", "", game["id"])
                    # Una anotación de Actions contiene solo el identificador y datos colectivos.
                    msg = message.replace("%", "%25").replace("\n", " ").replace("\r", " ")
                    log(f"::warning::Gisaski / Basketbasko · {code} · {msg}")
    log(f"Contraste de calendario autonómico. {checked} de {total} revisados, {warnings} avisos.")
    return report
