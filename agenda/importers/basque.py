"""Widget público de Basketbasko. No persistir la configuración ni las URL temporales."""

import base64
import json
import re
import time
from urllib.parse import urlparse
from .acta import comparable_name

SITE = "https://basketbasko.com/es/competicion-esf/"
# Categoría, identificador del equipo de la temporada y grupo de Basketbasko.
GROUPS = {
    "gis-29-620-23-1": ("641", "15998", "2876"),
    "gis-29-620-23-2": ("641", "15998", "2892"),
    "gis-29-620-24-2": ("646", "15999", "2882"),
    "gis-29-620-24-3": ("646", "15999", "2895"),
    "gis-29-620-154-1": ("644", "16000", "2879"),
    "gis-29-620-181-2": ("665", "16454", "2897"),
}


def link(match):
    uuid = match["matchCallUuid"]
    if not re.fullmatch(r"[a-fA-F0-9-]{36}", uuid):
        raise ValueError("identificador de partido")
    return "https://basketbasko.com/es/match/?matchcalluuid=" + uuid


def match_for(game, candidates):
    cat, team, group = GROUPS[game["stage"]]
    matches = [
        m
        for m in candidates
        if m.get("idGroup") == group
        and str(m.get("idCategorySigned")) == cat
        and str(m.get("season")) == "2026"
        and m.get("idLocalTeam" if game["side"] == "home" else "idVisitorTeam") == team
        and (m.get("matchDay") or "")[:10] == game["day"]
        and comparable_name(m.get("nameLocalTeam") or "")
        == comparable_name(game["home"])
        and comparable_name(m.get("nameVisitorTeam") or "")
        == comparable_name(game["away"])
    ]
    if len(matches) != 1:
        return None
    return matches[0]


def visible(match):
    return (
        all(
            str(match.get(k)) == "1"
            for k in (
                "categoryRecordVisibility",
                "competitionRecordVisibility",
                "dmrVisiblePublicPlayerStats",
            )
        )
        and match.get("resultsVisibles") is True
    )


class Basketbasko:
    def __init__(self, client):
        self.client = client
        self.headers = {"User-Agent": "OintxeAgenda/0.1"}
        html = client.get(SITE, headers=self.headers).raise_for_status().text
        settings = json.loads(re.search(r"var owbasket\s*=\s*(.+?);\s*\n", html)[1])
        endpoint = settings["owbasket-apis"][0]["esb"]["url"]
        if not re.fullmatch(
            r"https://esb\.optimalwayconsulting\.com/esf/1/[a-zA-Z0-9_-]+", endpoint
        ):
            raise ValueError("configuración del widget")
        self.url = endpoint

    def get(self, path):
        time.sleep(0.45)
        raw = (
            self.client.get(
                self.url + "/" + path, headers=self.headers, follow_redirects=False
            )
            .raise_for_status()
            .text.strip()
        )
        message = json.loads(raw if raw.startswith("{") else base64.b64decode(raw))
        if message.get("result") != "OK":
            raise ValueError("respuesta del widget")
        return message.get("messageData")

    def group(self, stage):
        group = GROUPS[stage][2]
        data = self.get("FCBQWeb/getAllGamesByGrupWithMatchRecords/" + group)
        return [
            row for rnd in data["rounds"].values() for row in rnd["matches"].values()
        ]

    def image(self, match):
        ident = str(match["idMatchCall"])
        if not visible(match) or not ident.isdecimal():
            return None
        url = self.get("MatchRecord/getFileURLByIdMatchCallVisible/" + ident)
        if not url:
            return None
        location = urlparse(url)
        if (
            location.scheme != "https"
            or location.netloc != "ow-produccio-esf.s3.eu-west-1.amazonaws.com"
        ):
            raise ValueError("origen de acta")
        return url
