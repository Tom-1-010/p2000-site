(function (global) {
  const data = global.MKA_DATA;
  const BOUNDS = { minLon: 3.2, maxLon: 7.3, minLat: 50.7, maxLat: 53.6 };

  function project(lat, lon, width, height) {
    const x = ((lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon)) * (width - 24) + 12;
    const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * (height - 24) + 12;
    return { x, y };
  }

  function plaatsById(id) {
    return data.plaatsen.find((p) => p.id === id);
  }

  function statusColor(status) {
    if (status === "vrij" || status === "post") return "#1f7a4d";
    if (status === "aanvang" || status === "onderweg") return "#d97706";
    if (status === "plaatse") return "#9f1239";
    if (status === "vervoer" || status === "bestemming") return "#1d4ed8";
    return "#64748b";
  }

  function draw(root, state, layers) {
    const width = Math.max(root.clientWidth || 640, 320);
    const height = Math.max(root.clientHeight || 360, 280);
    const outline = data.outline
      .map(([lat, lon]) => {
        const p = project(lat, lon, width, height);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");

    const roads = data.wegen
      .map(([a, b]) => {
        const pa = plaatsById(a);
        const pb = plaatsById(b);
        if (!pa || !pb) return "";
        const A = project(pa.lat, pa.lon, width, height);
        const B = project(pb.lat, pb.lon, width, height);
        return `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="#8aa08c" stroke-width="1.4" />`;
      })
      .join("");

    const places = data.plaatsen
      .map((plaats) => {
        const p = project(plaats.lat, plaats.lon, width, height);
        const size = plaats.soort === "stad" ? 10 : 8;
        const label = plaats.soort === "stad" || width > 520
          ? `<text x="${p.x + 4}" y="${p.y - 4}" font-size="${size}" fill="#1e293b">${plaats.naam}</text>`
          : "";
        return `<g>
          <circle cx="${p.x}" cy="${p.y}" r="2.2" fill="#334155" />
          ${label}
        </g>`;
      })
      .join("");

    const posts = layers.posten
      ? data.posten
          .map((post) => {
            const p = project(post.lat, post.lon, width, height);
            return `<rect x="${p.x - 4}" y="${p.y - 4}" width="8" height="8" fill="#0f6e8c" stroke="#083344" />`;
          })
          .join("")
      : "";

    const hospitals = layers.ziekenhuizen
      ? data.ziekenhuizen
          .map((zh) => {
            const p = project(zh.lat, zh.lon, width, height);
            return `<g>
              <rect x="${p.x - 5}" y="${p.y - 5}" width="10" height="10" fill="#fff" stroke="#9f1239" />
              <path d="M${p.x - 3} ${p.y} H${p.x + 3} M${p.x} ${p.y - 3} V${p.y + 3}" stroke="#9f1239" stroke-width="1.4" />
            </g>`;
          })
          .join("")
      : "";

    const traffic = layers.verkeer
      ? state.verkeer
          .map((item) => {
            const p = project(item.lat, item.lon, width, height);
            return `<g>
              <circle cx="${p.x}" cy="${p.y}" r="9" fill="#f59e0b" fill-opacity="0.35" stroke="#b45309" />
              <text x="${p.x + 10}" y="${p.y + 12}" font-size="10" fill="#92400e">${item.naam}</text>
            </g>`;
          })
          .join("")
      : "";

    const routes = state.eenheden
      .filter((unit) => unit.route && unit.route.length > 1 && unit.status !== "vrij" && unit.status !== "post")
      .map((unit) => {
        const pts = unit.route
          .map((pt) => {
            const p = project(pt.lat, pt.lon, width, height);
            return `${p.x},${p.y}`;
          })
          .join(" ");
        return `<polyline points="${pts}" fill="none" stroke="#0f6e8c" stroke-width="1.6" stroke-dasharray="4 3" />`;
      })
      .join("");

    const incidents = state.incidenten
      .filter((inc) => inc.fase !== "afgesloten")
      .map((inc) => {
        const p = project(inc.lat, inc.lon, width, height);
        const color = inc.urgentie === "A0" || inc.urgentie === "A1" ? "#c62828" : inc.urgentie === "A2" ? "#d97706" : "#2563eb";
        return `<g class="map-incident" data-incident="${inc.id}">
          <circle cx="${p.x}" cy="${p.y}" r="8" fill="${color}" fill-opacity="0.9" />
          <text x="${p.x}" y="${p.y + 3}" text-anchor="middle" font-size="9" fill="#fff">${inc.nummer}</text>
        </g>`;
      })
      .join("");

    const helpers = state.hulpdiensten
      .map((hulp) => {
        const p = project(hulp.lat, hulp.lon, width, height);
        const fill = hulp.type === "brandweer" ? "#b91c1c" : "#1e3a8a";
        return `<g>
          <rect x="${p.x - 5}" y="${p.y - 5}" width="10" height="10" fill="${fill}" />
          <text x="${p.x + 7}" y="${p.y + 3}" font-size="9" fill="#111">${hulp.label}</text>
        </g>`;
      })
      .join("");

    const units = state.eenheden
      .map((unit) => {
        const p = project(unit.lat, unit.lon, width, height);
        return `<g class="map-unit" data-unit="${unit.id}">
          <circle cx="${p.x}" cy="${p.y}" r="6.5" fill="${statusColor(unit.status)}" stroke="#fff" stroke-width="1.2" />
          ${unit.status === "post" || unit.status === "vrij" ? "" : `<text x="${p.x + 8}" y="${p.y + 3}" font-size="10" fill="#0f172a">${unit.id}</text>`}
        </g>`;
      })
      .join("");

    root.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Kaart van Nederland">
      <rect width="${width}" height="${height}" fill="#9ec0d4" />
      <polygon points="${outline}" fill="#d7e3c8" stroke="#4d6b4f" stroke-width="2" />
      ${roads}
      ${traffic}
      ${posts}
      ${hospitals}
      ${places}
      ${routes}
      ${helpers}
      ${incidents}
      ${units}
    </svg>`;
  }

  global.MKA_MAP = { draw, project };
})(window);
