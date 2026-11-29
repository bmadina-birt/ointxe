const form = document.querySelector("#filtros-agenda");
const team = form.elements.namedItem("equipo");
const side = form.elements.namedItem("lado");
const days = document.querySelectorAll("[data-dia]");
const weekLinks = document.querySelectorAll(".period-nav a");
const emptyState = document.querySelector("#sin-coincidencias");

function filterQuery(url) {
  for (const select of [team, side]) {
    if (select.value) {
      url.searchParams.set(select.name, select.value);
    } else {
      url.searchParams.delete(select.name);
    }
  }
  return url;
}

function applyFilters() {
  let total = 0;
  let completed = 0;
  for (const day of days) {
    let visible = 0;
    for (const match of day.querySelectorAll("[data-estado]")) {
      const home = match.dataset.local;
      const away = match.dataset.visitante;
      const matchesTeam = !team.value || home === team.value || away === team.value;
      const matchSide = match.dataset[side.value];
      const matchesSide = !side.value || (Boolean(matchSide) && (!team.value || matchSide === team.value));
      match.hidden = !(matchesTeam && matchesSide);
      if (!match.hidden) {
        visible += 1;
        completed += Number(match.dataset.estado === "final");
      }
    }
    day.hidden = visible === 0;
    total += visible;
  }
  document.querySelector("#partidos-totales").textContent = total;
  document.querySelector("#partidos-finalizados").textContent = completed;
  if (emptyState) emptyState.hidden = total > 0;
  for (const link of weekLinks) link.href = filterQuery(new URL(link.href));
}

const currentUrl = new URL(window.location.href);
for (const select of [team, side]) {
  const value = currentUrl.searchParams.get(select.name) || "";
  if (Array.from(select.options).some((option) => option.value === value)) select.value = value;
}
form.addEventListener("submit", (event) => {
  event.preventDefault();
  applyFilters();
  history.replaceState(null, "", filterQuery(new URL(window.location.href)));
});
applyFilters();
form.hidden = false;
