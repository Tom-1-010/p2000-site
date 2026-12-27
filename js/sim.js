(function (global) {
  const data = global.MKA_DATA;

  function plaats(id) {
    return data.plaatsen.find((item) => item.id === id);
  }
  function post(id) {
    return data.posten.find((item) => item.id === id);
  }
  function ziekenhuis(id) {
    return data.ziekenhuizen.find((item) => item.id === id);
  }
  function afstand(a, b) {
    const dLat = (a.lat - b.lat) * 111;
    const dLon = (a.lon - b.lon) * 70;
    return Math.sqrt(dLat * dLat + dLon * dLon);
  }
  function kies(lijst) {
    return lijst[Math.floor(Math.random() * lijst.length)];
  }
  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function maakEenheden() {
    return data.eenheden.map((item) => {
      const thuis = post(item.postId);
      return {
        id: item.id,
        type: item.type,
        postId: item.postId,
        lat: thuis.lat,
        lon: thuis.lon,
        status: "post",
        incidentId: null,
        route: [],
        routeIndex: 0,
        voortgang: 0,
        doel: null,
        faseDoel: null,
        timer: 0,
      };
    });
  }

  function dichtstbijzijndeZiekenhuis(punt) {
    return data.ziekenhuizen
      .slice()
      .sort((a, b) => afstand(punt, a) - afstand(punt, b))[0];
  }

  function verkeersfactor(punt, verkeer) {
    let factor = 1;
    verkeer.forEach((item) => {
      if (afstand(punt, item) < 28) factor = Math.max(factor, item.sterkte);
    });
    return factor;
  }

  function bouwRoute(van, naar) {
    return [
      { lat: van.lat, lon: van.lon },
      { lat: (van.lat + naar.lat) / 2 + 0.03, lon: (van.lon + naar.lon) / 2 },
      { lat: naar.lat, lon: naar.lon },
    ];
  }

  const STATUS_LABEL = {
    post: "Op post",
    vrij: "Vrij",
    aanvang: "Aanvang rit",
    onderweg: "Onderweg",
    plaatse: "Ter plaatse",
    vervoer: "Vervoer",
    bestemming: "Bestemming",
  };

  function createSim() {
    const state = {
      gestart: false,
      pauze: false,
      tempo: 2,
      tijd: 14 * 3600 + 5 * 60,
      score: 100,
      volgendeMelding: 22,
      meldingTeller: 1,
      oproepen: [],
      incidenten: [],
      eenheden: maakEenheden(),
      hulpdiensten: [],
      verkeer: data.verkeer.slice(0, 3),
      log: ["Meldtafel gereed. Wacht op eerste 112-melding."],
      geselecteerd: null,
    };

    function log(tekst) {
      const stamp = formatTijd(state.tijd);
      state.log.unshift(`${stamp}  ${tekst}`);
      state.log = state.log.slice(0, 40);
    }

    function formatTijd(sec) {
      const h = Math.floor(sec / 3600) % 24;
      const m = Math.floor((sec % 3600) / 60);
      const s = Math.floor(sec % 60);
      return `${pad(h)}:${pad(m)}:${pad(s)}`;
    }

    function spawnMelding() {
      const template = kies(data.templates);
      const locatie = kies(data.plaatsen);
      const straat = kies(data.straten);
      const nummer = 10 + Math.floor(Math.random() * 80);
      const oproep = {
        id: `c${state.meldingTeller}`,
        nummer: state.meldingTeller,
        templateKey: template.key,
        klasse: template.klasse,
        klacht: template.klacht,
        waarheid: template.waarheid,
        nodig: template.nodig,
        voorkeur: template.voorkeur,
        vervoer: template.vervoer,
        politie: template.politie,
        brandweer: template.brandweer,
        vragen: template.vragen.map((vraag) => ({ ...vraag, gesteld: false })),
        plaatsId: locatie.id,
        plaats: locatie.naam,
        adres: `${straat} ${nummer}`,
        lat: locatie.lat + (Math.random() - 0.5) * 0.04,
        lon: locatie.lon + (Math.random() - 0.5) * 0.05,
        melder: kies(data.melders),
        wacht: 0,
        fase: "rinkelt",
      };
      state.meldingTeller += 1;
      state.oproepen.push(oproep);
      log(`112-melding ${oproep.nummer}: ${oproep.klasse} in ${oproep.plaats}.`);
    }

    function neemAan(oproepId) {
      const oproep = state.oproepen.find((item) => item.id === oproepId);
      if (!oproep || oproep.fase !== "rinkelt") return;
      oproep.fase = "intake";
      const incident = {
        ...oproep,
        fase: "intake",
        urgentie: null,
        gekozenEenheden: [],
        conceptEenheden: null,
        ziekenhuisId: dichtstbijzijndeZiekenhuis(oproep).id,
        notitie: "",
        aangenomenOp: state.tijd,
        uitgegevenOp: null,
      };
      state.incidenten.unshift(incident);
      state.oproepen = state.oproepen.filter((item) => item.id !== oproepId);
      state.geselecteerd = incident.id;
      if (oproep.wacht > 25) {
        state.score -= 4;
        log(`Melding ${incident.nummer} laat aangenomen.`);
      } else {
        state.score += 2;
      }
      log(`Melding ${incident.nummer} aangenomen. Start intake.`);
    }

    function stelVraag(incidentId, index) {
      const incident = state.incidenten.find((item) => item.id === incidentId);
      if (!incident || !incident.vragen[index]) return;
      incident.vragen[index].gesteld = true;
    }

    function zetUrgentie(incidentId, urgentie) {
      const incident = state.incidenten.find((item) => item.id === incidentId);
      if (!incident || incident.fase === "afgesloten") return;
      incident.urgentie = urgentie;
      if (incident.fase === "intake" || incident.fase === "uitgifte") {
        incident.fase = "uitgifte";
      }
      log(`Incident ${incident.nummer} krijgt urgentie ${urgentie}.`);
    }

    function bewaarConcept(incidentId, eenheidIds, ziekenhuisId) {
      const incident = state.incidenten.find((item) => item.id === incidentId);
      if (!incident || incident.fase === "afgesloten") return;
      if (Array.isArray(eenheidIds)) incident.conceptEenheden = eenheidIds.slice();
      if (ziekenhuisId) incident.ziekenhuisId = ziekenhuisId;
    }

    function voorstel(incident) {
      const vrij = state.eenheden
        .filter((unit) => unit.status === "post" || unit.status === "vrij")
        .map((unit) => ({
          unit,
          km: afstand(unit, incident),
          eta: Math.max(1, Math.round((afstand(unit, incident) / 0.42) * verkeersfactor(incident, state.verkeer))),
        }))
        .sort((a, b) => a.km - b.km);
      const gekozen = [];
      if (incident.voorkeur === "micu") {
        const micu = vrij.find((item) => item.unit.type === "micu");
        if (micu) gekozen.push(micu);
      }
      vrij.forEach((item) => {
        if (gekozen.length >= incident.nodig) return;
        if (!gekozen.includes(item)) gekozen.push(item);
      });
      const adviesIds = new Set(gekozen.map((item) => item.unit.id));
      const lijst = [
        ...gekozen,
        ...vrij.filter((item) => !adviesIds.has(item.unit.id)),
      ];
      return { lijst, advies: gekozen };
    }

    function geefUit(incidentId, eenheidIds, ziekenhuisId) {
      const incident = state.incidenten.find((item) => item.id === incidentId);
      if (!incident || incident.fase === "afgesloten") return { ok: false, reden: "Dit incident is gesloten." };
      if (incident.fase !== "intake" && incident.fase !== "uitgifte") {
        return { ok: false, reden: "Dit incident is al uitgegeven." };
      }
      if (!incident.urgentie) return { ok: false, reden: "Stel eerst de urgentie vast." };
      if (!eenheidIds.length) return { ok: false, reden: "Kies minstens één ambulance." };
      const units = eenheidIds
        .map((id) => state.eenheden.find((unit) => unit.id === id))
        .filter((unit) => unit && (unit.status === "post" || unit.status === "vrij"));
      if (!units.length) return { ok: false, reden: "Geen van de gekozen eenheden is beschikbaar." };

      incident.gekozenEenheden = units.map((unit) => unit.id);
      incident.conceptEenheden = incident.gekozenEenheden.slice();
      incident.ziekenhuisId = ziekenhuisId || incident.ziekenhuisId;
      incident.fase = "onderweg";
      incident.uitgegevenOp = state.tijd;

      if (incident.urgentie === incident.waarheid) state.score += 8;
      else {
        state.score -= 6;
        log(`Urgentie van incident ${incident.nummer} wijkt af van het beeld na intake.`);
      }
      if (units.length < incident.nodig) {
        state.score -= 5;
        log(`Incident ${incident.nummer} heeft minder eenheden dan het voorstel.`);
      } else {
        state.score += 3;
      }

      units.forEach((unit) => {
        unit.status = "aanvang";
        unit.incidentId = incident.id;
        unit.doel = { lat: incident.lat, lon: incident.lon };
        unit.faseDoel = "incident";
        unit.route = bouwRoute(unit, incident);
        unit.routeIndex = 0;
        unit.voortgang = 0;
        unit.timer = 0;
      });

      if (incident.politie) {
        state.hulpdiensten.push({
          id: `pol-${incident.id}`,
          type: "politie",
          label: "Politie",
          lat: incident.lat + 0.01,
          lon: incident.lon - 0.01,
          incidentId: incident.id,
        });
      }
      if (incident.brandweer) {
        state.hulpdiensten.push({
          id: `brw-${incident.id}`,
          type: "brandweer",
          label: "Brandweer",
          lat: incident.lat - 0.01,
          lon: incident.lon + 0.01,
          incidentId: incident.id,
        });
      }

      log(`Uitgifte incident ${incident.nummer}: ${units.map((unit) => unit.id).join(", ")}.`);
      return { ok: true };
    }

    function eenhedenOpIncident(incidentId) {
      return state.eenheden.filter((unit) => unit.incidentId === incidentId);
    }

    function sluitIncident(incidentId) {
      const incident = state.incidenten.find((item) => item.id === incidentId);
      if (!incident || incident.fase === "afgesloten") return { ok: false, reden: "Dit incident is al gesloten." };
      const nogBezig = eenhedenOpIncident(incidentId).some(
        (unit) => unit.status !== "vrij" && unit.status !== "post"
      );
      if (nogBezig) return { ok: false, reden: "Er zijn nog eenheden aan dit incident gekoppeld." };
      incident.fase = "afgesloten";
      state.hulpdiensten = state.hulpdiensten.filter((item) => item.incidentId !== incidentId);
      state.score += 5;
      log(`Incident ${incident.nummer} afgesloten.`);
      return { ok: true };
    }

    function beweegEenheid(unit, dt) {
      if (!unit.route.length || unit.routeIndex >= unit.route.length - 1) return true;
      const van = unit.route[unit.routeIndex];
      const naar = unit.route[unit.routeIndex + 1];
      const lengte = Math.max(afstand(van, naar), 0.2);
      const snelheid = (unit.status === "vervoer" ? 0.34 : 0.42) / verkeersfactor(unit, state.verkeer);
      unit.voortgang += (snelheid * dt) / lengte;
      if (unit.voortgang >= 1) {
        unit.routeIndex += 1;
        unit.voortgang = 0;
        unit.lat = naar.lat;
        unit.lon = naar.lon;
        return unit.routeIndex >= unit.route.length - 1;
      }
      unit.lat = van.lat + (naar.lat - van.lat) * unit.voortgang;
      unit.lon = van.lon + (naar.lon - van.lon) * unit.voortgang;
      return false;
    }

    function tickEenheid(unit, dt) {
      const incident = state.incidenten.find((item) => item.id === unit.incidentId);
      if (unit.status === "aanvang") {
        unit.timer += dt;
        if (unit.timer > 2) {
          unit.status = "onderweg";
          unit.timer = 0;
        }
        return;
      }
      if (unit.status === "onderweg") {
        if (beweegEenheid(unit, dt)) {
          unit.status = "plaatse";
          unit.timer = 0;
          if (incident) incident.fase = "ter plaatse";
          log(`${unit.id} ter plaatse bij incident ${incident ? incident.nummer : "?"}.`);
        }
        return;
      }
      if (unit.status === "plaatse") {
        unit.timer += dt;
        if (unit.timer > 8) {
          if (incident && incident.vervoer) {
            const zh = ziekenhuis(incident.ziekenhuisId) || dichtstbijzijndeZiekenhuis(incident);
            unit.status = "vervoer";
            unit.faseDoel = "ziekenhuis";
            unit.route = bouwRoute(unit, zh);
            unit.routeIndex = 0;
            unit.voortgang = 0;
            unit.timer = 0;
            incident.fase = "vervoer";
            log(`${unit.id} vertrekt met patiënt naar ${zh.naam}.`);
          } else {
            unit.status = "vrij";
            unit.incidentId = null;
            unit.route = [];
            log(`${unit.id} is vrij na inzet ter plaatse.`);
          }
        }
        return;
      }
      if (unit.status === "vervoer") {
        if (beweegEenheid(unit, dt)) {
          unit.status = "bestemming";
          unit.timer = 0;
          log(`${unit.id} aangekomen bij de bestemming.`);
        }
        return;
      }
      if (unit.status === "bestemming") {
        unit.timer += dt;
        if (unit.timer > 5) {
          const thuis = post(unit.postId);
          unit.status = "vrij";
          unit.incidentId = null;
          unit.route = bouwRoute(unit, thuis);
          unit.routeIndex = 0;
          unit.voortgang = 0;
          unit.faseDoel = "post";
          log(`${unit.id} is vrijgemeld.`);
        }
        return;
      }
      if (unit.status === "vrij" && unit.faseDoel === "post") {
        if (beweegEenheid(unit, dt * 0.8)) {
          unit.status = "post";
          unit.faseDoel = null;
          unit.route = [];
        }
      }
    }

    function tick(dtReal) {
      if (!state.gestart || state.pauze) return;
      const dt = dtReal * state.tempo;
      state.tijd += dt;
      state.oproepen.forEach((oproep) => {
        oproep.wacht += dt;
        if (oproep.wacht > 40 && !oproep.teLaat) {
          oproep.teLaat = true;
          state.score -= 3;
        }
      });
      state.volgendeMelding -= dt;
      const open = state.oproepen.length + state.incidenten.filter((item) => item.fase !== "afgesloten").length;
      if (state.volgendeMelding <= 0 && open < 6) {
        spawnMelding();
        state.volgendeMelding = 18 + Math.random() * 16;
      }
      state.eenheden.forEach((unit) => tickEenheid(unit, dt));
      state.incidenten.forEach((incident) => {
        if (incident.fase === "afgesloten" || incident.fase === "intake" || incident.fase === "uitgifte") return;
        if (!incident.uitgegevenOp) return;
        const nogBezig = eenhedenOpIncident(incident.id).some(
          (unit) => unit.status !== "vrij" && unit.status !== "post"
        );
        if (!nogBezig) incident.fase = "gereed";
      });
    }

    function start() {
      state.gestart = true;
      spawnMelding();
      log("Dienst gestart. Eerste melding komt binnen.");
    }

    return {
      state,
      start,
      tick,
      neemAan,
      stelVraag,
      zetUrgentie,
      bewaarConcept,
      voorstel,
      geefUit,
      sluitIncident,
      formatTijd,
      STATUS_LABEL,
      plaats,
      ziekenhuis,
    };
  }

  global.MKA_SIM = { createSim };
})(window);
