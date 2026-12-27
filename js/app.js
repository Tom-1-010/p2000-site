(function () {
  const sim = window.MKA_SIM.createSim();
  const state = sim.state;
  const startScreen = document.getElementById("start-screen");
  const app = document.getElementById("app");
  const layers = { verkeer: true, posten: true, ziekenhuizen: true };
  let last = performance.now();
  let mobilePanel = "meldingen";
  let laatsteDispatch = "";
  let laatsteLijsten = "";
  let laatsteKaart = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function toonPanel(naam) {
    mobilePanel = naam;
    document.querySelectorAll(".mobile-tabs button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.panel === naam);
    });
    document.querySelectorAll("[data-panel]").forEach((el) => {
      if (el.classList.contains("panel") || el.classList.contains("units-panel")) {
        el.classList.toggle("show", el.dataset.panel === naam);
      }
    });
    const desk = document.querySelector(".desk");
    if (desk) desk.hidden = window.innerWidth <= 980 && naam === "eenheden";
  }

  function geselecteerd() {
    return state.incidenten.find((item) => item.id === state.geselecteerd) || null;
  }

  function bewaarFormulier() {
    const root = $("dispatch-root");
    const incidentId = root.dataset.incidentId;
    if (!incidentId) return;
    const ids = [...root.querySelectorAll("input[name=eenheid]:checked")].map((el) => el.value);
    const zh = $("zh-select");
    sim.bewaarConcept(incidentId, ids, zh ? zh.value : null);
    const incident = state.incidenten.find((item) => item.id === incidentId);
    const klad = $("kladblok");
    if (incident && klad) incident.notitie = klad.value;
  }

  function renderStats() {
    const vrij = state.eenheden.filter((unit) => unit.status === "vrij" || unit.status === "post").length;
    const lopend = state.incidenten.filter((item) => item.fase !== "afgesloten").length;
    $("top-stats").innerHTML = `
      <div class="stat"><b>${state.oproepen.length}</b><span>Wachtrij</span></div>
      <div class="stat"><b>${lopend}</b><span>Incidenten</span></div>
      <div class="stat"><b>${vrij}</b><span>Vrij</span></div>
      <div class="stat"><b>${Math.max(0, Math.round(state.score))}</b><span>Score</span></div>
    `;
    $("queue-count").textContent = `${state.oproepen.length} wachtend`;
    $("clock").textContent = sim.formatTijd(state.tijd);
    $("log-line").textContent = state.log[0] || "";
    $("pause-btn").textContent = state.pauze ? "Hervat" : "Pauze";
  }

  function renderCalls() {
    const root = $("call-list");
    if (!state.oproepen.length) {
      root.innerHTML = `<p class="muted" style="padding:8px 10px;">Geen wachtende oproepen.</p>`;
      return;
    }
    root.innerHTML = state.oproepen
      .map(
        (oproep) => `<button type="button" class="call-item ringing" data-call="${oproep.id}">
          <strong>112 · ${oproep.plaats}</strong>
          <div>${oproep.klacht}</div>
          <div class="muted">Wacht ${Math.round(oproep.wacht)}s · ${oproep.adres}</div>
        </button>`
      )
      .join("");
  }

  function renderIncidenten() {
    const root = $("incident-list");
    const rijen = state.incidenten.filter((item) => item.fase !== "afgesloten");
    if (!rijen.length) {
      root.innerHTML = `<p class="muted" style="padding:8px 10px;">Nog geen lopende incidenten.</p>`;
      return;
    }
    root.innerHTML = rijen
      .map((incident) => {
        const prio = incident.urgentie || "none";
        const active = incident.id === state.geselecteerd ? "active" : "";
        return `<button type="button" class="incident-row ${active}" data-incident="${incident.id}">
          <span class="prio ${prio}">${incident.urgentie || "—"}</span>
          <span>
            <strong>${incident.nummer} · ${incident.plaats}</strong>
            <div class="muted">${incident.klasse} · ${incident.fase}</div>
          </span>
          <span class="muted">${incident.gekozenEenheden.join(" ") || "geen eenheid"}</span>
        </button>`;
      })
      .join("");
  }

  function renderDispatch() {
    bewaarFormulier();
    const incident = geselecteerd();
    const root = $("dispatch-root");
    if (!incident) {
      $("selected-label").textContent = "Geen melding gekozen";
      root.dataset.incidentId = "";
      root.innerHTML = `<p class="hint">Neem een 112-melding aan of kies een lopend incident. Daarna stel je de urgentie vast en geef je eenheden uit.</p>`;
      return;
    }
    root.dataset.incidentId = incident.id;
    $("selected-label").textContent = `Incident ${incident.nummer}`;
    const vragen = incident.vragen
      .map((vraag, index) => {
        if (vraag.gesteld) {
          return `<div class="question"><strong>${vraag.vraag}</strong><div>${vraag.antwoord}</div></div>`;
        }
        return `<div class="question"><strong>${vraag.vraag}</strong><div><button type="button" class="btn" data-vraag="${index}">Uitvragen</button></div></div>`;
      })
      .join("");

    const voorstel = sim.voorstel(incident);
    const adviesIds = voorstel.advies.map((item) => item.unit.id);
    if (!Array.isArray(incident.conceptEenheden)) {
      incident.conceptEenheden = adviesIds.slice();
    }
    const gekozenIds = incident.conceptEenheden;
    const kanUitgeven = incident.fase === "intake" || incident.fase === "uitgifte";
    const picks = voorstel.lijst
      .slice(0, 10)
      .map((item) => {
        const checked = gekozenIds.includes(item.unit.id) ? "checked" : "";
        const typeLabel = item.unit.type === "micu" ? "MICU" : item.unit.type === "rapid" ? "Rapid responder" : "Ambulance";
        const advies = adviesIds.includes(item.unit.id) ? " · advies" : "";
        return `<label>
          <input type="checkbox" name="eenheid" value="${item.unit.id}" ${checked} ${kanUitgeven ? "" : "disabled"} />
          <span>${item.unit.id} · ${typeLabel} · ${Math.round(item.km)} km · ca. ${item.eta}s${advies}</span>
        </label>`;
      })
      .join("");

    const ziekenhuisOpties = window.MKA_DATA.ziekenhuizen
      .map((zh) => `<option value="${zh.id}" ${zh.id === incident.ziekenhuisId ? "selected" : ""}>${zh.naam}</option>`)
      .join("");

    root.innerHTML = `
      <div class="field-grid">
        <label class="field">Melder<input value="${incident.melder}" readonly /></label>
        <label class="field">Plaats<input value="${incident.plaats}" readonly /></label>
        <label class="field">Adres<input value="${incident.adres}" readonly /></label>
        <label class="field">Classificatie<input value="${incident.klasse}" readonly /></label>
      </div>
      <label class="field">Kladblok
        <textarea class="quick-entry" id="kladblok" rows="2" placeholder="Snelle notitie, bijvoorbeeld: reanimatie, 2 eenheden">${incident.notitie || ""}</textarea>
      </label>
      <div class="hint"><strong>Klacht:</strong> ${incident.klacht}</div>
      ${vragen}
      <div class="field">
        <span>Urgentie</span>
        <div class="actions">
          ${["A0", "A1", "A2", "B"]
            .map(
              (code) =>
                `<button type="button" class="btn ${incident.urgentie === code ? "primary" : ""}" data-urgentie="${code}" ${incident.fase === "afgesloten" ? "disabled" : ""}>${code}</button>`
            )
            .join("")}
        </div>
      </div>
      <div class="proposal">
        <strong>Inzetvoorstel</strong>
        <div>${incident.nodig} eenheid/eenheden, voorkeur ${incident.voorkeur === "micu" ? "MICU" : "ambulance"}.</div>
        <div class="muted">Dichtstbijzijnde vrije eenheden staan bovenaan. Dekking blijft jouw verantwoordelijkheid.</div>
      </div>
      <div class="unit-pick">
        <strong>Beschikbare eenheden</strong>
        ${picks || "<p class='muted'>Geen vrije ambulances. Wacht tot een eenheid vrijmeldt.</p>"}
      </div>
      <label class="field">Bestemming ziekenhuis
        <select id="zh-select">${ziekenhuisOpties}</select>
      </label>
      <div class="actions">
        <button type="button" class="btn primary" id="uitgifte-btn" ${kanUitgeven ? "" : "disabled"}>Uitgeven</button>
        <button type="button" class="btn" id="sluit-btn" ${incident.fase === "gereed" ? "" : "disabled"}>Incident sluiten</button>
      </div>
      <p class="muted">Fase: ${incident.fase}. Eenheden rijden zelf na uitgifte; jij volgt status en dekking.</p>
    `;
  }

  function renderEenheden() {
    const volgorde = { aanvang: 0, onderweg: 1, plaatse: 2, vervoer: 3, bestemming: 4, vrij: 5, post: 6 };
    $("unit-board").innerHTML = state.eenheden
      .slice()
      .sort((a, b) => (volgorde[a.status] ?? 9) - (volgorde[b.status] ?? 9) || a.id.localeCompare(b.id))
      .map((unit) => {
        const typeLabel = unit.type === "micu" ? "MICU" : unit.type === "rapid" ? "Rapid" : "Ambulance";
        return `<button type="button" class="unit-chip" data-unit="${unit.id}">
          <strong>${unit.id}</strong>
          <div>${typeLabel}</div>
          <div class="status st-${unit.status}">${sim.STATUS_LABEL[unit.status]}</div>
        </button>`;
      })
      .join("");
  }

  function renderLegend() {
    $("map-legend").innerHTML = `
      <span><i class="dot" style="background:#1f7a4d"></i>Vrij / post</span>
      <span><i class="dot" style="background:#d97706"></i>Aanvang / onderweg</span>
      <span><i class="dot" style="background:#9f1239"></i>Ter plaatse</span>
      <span><i class="dot" style="background:#1d4ed8"></i>Vervoer</span>
      <span>■ Post</span>
      <span>✚ Ziekenhuis</span>
    `;
  }

  function render() {
    renderStats();
    renderCalls();
    renderIncidenten();
    renderDispatch();
    renderEenheden();
    window.MKA_MAP.draw($("map-root"), state, layers);
    const incident = geselecteerd();
    laatsteDispatch = incident
      ? `${incident.id}|${incident.fase}|${incident.urgentie}|${incident.vragen.map((v) => v.gesteld).join("")}|${state.eenheden
          .filter((unit) => unit.status === "vrij" || unit.status === "post")
          .map((unit) => unit.id)
          .join(",")}`
      : "none";
  }

  function loop(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    sim.tick(dt);
    if (state.gestart) {
      renderStats();
      const lijstSig = [
        state.oproepen.map((item) => `${item.id}:${Math.round(item.wacht)}`).join(","),
        state.incidenten.map((item) => `${item.id}:${item.fase}:${item.urgentie}:${item.gekozenEenheden.join("+")}`).join(","),
        state.eenheden.map((unit) => `${unit.id}:${unit.status}`).join(","),
        state.geselecteerd,
      ].join("|");
      if (lijstSig !== laatsteLijsten) {
        laatsteLijsten = lijstSig;
        renderCalls();
        renderIncidenten();
        renderEenheden();
      }
      if (now - laatsteKaart > 180) {
        laatsteKaart = now;
        window.MKA_MAP.draw($("map-root"), state, layers);
      }
      const incident = geselecteerd();
      const signature = incident
        ? `${incident.id}|${incident.fase}|${incident.urgentie}|${incident.vragen.map((v) => v.gesteld).join("")}|${state.eenheden
            .filter((unit) => unit.status === "vrij" || unit.status === "post")
            .map((unit) => unit.id)
            .join(",")}`
        : "none";
      if (signature !== laatsteDispatch) {
        laatsteDispatch = signature;
        renderDispatch();
      }
    }
    requestAnimationFrame(loop);
  }

  $("start-dienst").addEventListener("click", () => {
    startScreen.hidden = true;
    app.hidden = false;
    sim.start();
    toonPanel("meldingen");
    renderLegend();
    render();
  });

  $("pause-btn").addEventListener("click", () => {
    state.pauze = !state.pauze;
  });
  $("speed-select").addEventListener("change", (event) => {
    state.tempo = Number(event.target.value);
  });
  $("layer-verkeer").addEventListener("change", (event) => {
    layers.verkeer = event.target.checked;
  });
  $("layer-posten").addEventListener("change", (event) => {
    layers.posten = event.target.checked;
  });
  $("layer-ziekenhuizen").addEventListener("change", (event) => {
    layers.ziekenhuizen = event.target.checked;
  });

  document.querySelector(".mobile-tabs").addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (btn) toonPanel(btn.dataset.panel);
  });

  function kiesOproep(event) {
    const btn = event.target.closest("[data-call]");
    if (!btn) return;
    bewaarFormulier();
    sim.neemAan(btn.dataset.call);
    toonPanel("uitgifte");
    render();
  }

  function kiesIncident(event) {
    const btn = event.target.closest("[data-incident]");
    if (!btn) return;
    bewaarFormulier();
    state.geselecteerd = btn.dataset.incident;
    toonPanel("uitgifte");
    render();
  }

  $("call-list").addEventListener("pointerdown", kiesOproep);
  $("incident-list").addEventListener("pointerdown", kiesIncident);

  $("dispatch-root").addEventListener("click", (event) => {
    const incident = geselecteerd();
    if (!incident) return;
    const vraagBtn = event.target.closest("[data-vraag]");
    if (vraagBtn) {
      sim.stelVraag(incident.id, Number(vraagBtn.dataset.vraag));
      render();
      return;
    }
    const urgentieBtn = event.target.closest("[data-urgentie]");
    if (urgentieBtn) {
      sim.zetUrgentie(incident.id, urgentieBtn.dataset.urgentie);
      render();
      return;
    }
    if (event.target.id === "uitgifte-btn") {
      bewaarFormulier();
      const ids = Array.isArray(incident.conceptEenheden)
        ? incident.conceptEenheden
        : [...document.querySelectorAll("input[name=eenheid]:checked")].map((el) => el.value);
      const zh = incident.ziekenhuisId || ($("zh-select") ? $("zh-select").value : incident.ziekenhuisId);
      const result = sim.geefUit(incident.id, ids, zh);
      if (!result.ok) alert(result.reden);
      toonPanel("kaart");
      render();
      return;
    }
    if (event.target.id === "sluit-btn") {
      const result = sim.sluitIncident(incident.id);
      if (result && !result.ok) alert(result.reden);
      render();
    }
  });

  $("dispatch-root").addEventListener("input", (event) => {
    if (event.target.id === "kladblok") {
      const incident = geselecteerd();
      if (incident) incident.notitie = event.target.value;
    }
  });

  $("dispatch-root").addEventListener("change", (event) => {
    if (event.target.name === "eenheid" || event.target.id === "zh-select") {
      bewaarFormulier();
    }
  });

  $("map-root").addEventListener("pointerdown", (event) => {
    const incidentEl = event.target.closest("[data-incident]");
    if (incidentEl) {
      bewaarFormulier();
      state.geselecteerd = incidentEl.getAttribute("data-incident");
      toonPanel("uitgifte");
      render();
    }
  });

  window.addEventListener("resize", () => {
    toonPanel(mobilePanel);
    if (state.gestart) window.MKA_MAP.draw($("map-root"), state, layers);
  });

  toonPanel(mobilePanel);
  requestAnimationFrame(loop);
})();
