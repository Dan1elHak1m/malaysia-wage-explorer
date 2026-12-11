/* Charts for the wage explorer. Plain D3 + SVG, no external requests. */
(function () {
  "use strict";
  var D = window.__DATA__;
  var COLORS = { none: "#C3CAD5", spm: "#8D99AE", stpm: "#E9A23B", diploma: "#2A9D8F", degree: "#1B2F4B" };
  var NAVY = "#1B2F4B", RED = "#D62F2F";
  var rm = function (v) { return "RM " + d3.format(",")(Math.round(v)); };
  var tip = d3.select("#tip");

  function showTip(html, ev) {
    tip.html(html).style("opacity", 1);
    var r = tip.node().getBoundingClientRect(), x = ev.clientX + 16, y = ev.clientY + 16;
    if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - 16;
    if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - 16;
    tip.style("left", x + "px").style("top", Math.max(8, y) + "px");
  }
  function hideTip() { tip.style("opacity", 0); }
  function mkSvg(sel, w, h, label) {
    return d3.select(sel).append("svg").attr("viewBox", "0 0 " + w + " " + h).attr("role", "img").attr("aria-label", label);
  }

  /* ---------- line chart with hover crosshair ---------- */
  function lineChart(sel, series, o) {
    var W = 900, H = o.height || 400, m = { t: 16, r: 150, b: 36, l: 64 };
    var svg = mkSvg(sel, W, H, o.label), g = svg.append("g").attr("transform", "translate(" + m.l + "," + m.t + ")");
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var all = series.reduce(function (a, s) { return a.concat(s.values); }, []);
    var x = d3.scaleLinear().domain(d3.extent(all, function (d) { return d[0]; })).range([0, iw]);
    var lo = o.zero ? Math.min(0, d3.min(all, function (d) { return d[1]; })) : d3.min(all, function (d) { return d[1]; }) * 0.9;
    var y = d3.scaleLinear().domain([lo, d3.max(all, function (d) { return d[1]; }) * 1.06]).nice().range([ih, 0]);
    g.append("g").attr("class", "grid").call(d3.axisLeft(y).ticks(6).tickSize(-iw).tickFormat(""));
    g.append("g").attr("class", "axis").attr("transform", "translate(0," + ih + ")").call(d3.axisBottom(x).ticks(Math.min(10, x.domain()[1] - x.domain()[0])).tickFormat(d3.format("d")));
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6).tickFormat(o.yFmt));
    var line = d3.line().x(function (d) { return x(d[0]); }).y(function (d) { return y(d[1]); }).curve(d3.curveMonotoneX);
    series.forEach(function (s) {
      var c = s.color, strong = s.key === "degree" || s.key === "diploma";
      g.append("path").datum(s.values).attr("fill", "none").attr("stroke", c).attr("stroke-width", strong ? 3 : 2).attr("d", line);
    });
    // end labels, nudged so they never overlap
    var ends = series.map(function (s) { var l = s.values[s.values.length - 1]; return { s: s, y: y(l[1]) }; }).sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    ends.forEach(function (e) {
      g.append("text").attr("x", iw + 8).attr("y", e.y + 4).attr("fill", e.s.color).attr("class", "lbl-strong").style("fill", e.s.color).text(e.s.label);
    });
    // hover
    var cross = g.append("line").attr("y1", 0).attr("y2", ih).attr("stroke", "#9aa5b5").attr("stroke-dasharray", "3 3").style("opacity", 0);
    var dots = series.map(function (s) { return g.append("circle").attr("r", 4.5).attr("fill", s.color).attr("stroke", "#fff").attr("stroke-width", 1.5).style("opacity", 0); });
    var years = Array.from(new Set(all.map(function (d) { return d[0]; }))).sort(d3.ascending);
    g.append("rect").attr("width", iw).attr("height", ih).attr("fill", "transparent")
      .on("mousemove touchmove", function (ev) {
        var p = d3.pointer(ev, this), yr = years.reduce(function (a, b) { return Math.abs(x(b) - p[0]) < Math.abs(x(a) - p[0]) ? b : a; });
        cross.attr("x1", x(yr)).attr("x2", x(yr)).style("opacity", 1);
        var rows = [];
        series.forEach(function (s, i) {
          var pt = s.values.find(function (d) { return d[0] === yr; });
          if (pt) { dots[i].attr("cx", x(yr)).attr("cy", y(pt[1])).style("opacity", 1); rows.push([s, pt[1]]); } else dots[i].style("opacity", 0);
        });
        rows.sort(function (a, b) { return b[1] - a[1]; });
        showTip("<b>" + yr + "</b>" + rows.map(function (r) { return '<div class="tip-row"><span><i class="dot" style="background:' + r[0].color + '"></i>' + r[0].label + "</span><span>" + o.tipFmt(r[1]) + "</span></div>"; }).join(""), ev);
      })
      .on("mouseleave touchend", function () { cross.style("opacity", 0); dots.forEach(function (d) { d.style("opacity", 0); }); hideTip(); });
  }

  /* ---------- 1. pay by education ---------- */
  var certSeries = D.cert_series.map(function (s) { return Object.assign({}, s, { color: COLORS[s.key] }); });
  lineChart("#chart-trend", certSeries, { label: "Median monthly pay by highest certificate, by year", yFmt: function (v) { return "RM " + d3.format(",")(v); }, tipFmt: rm });

  /* ---------- 2. premium ---------- */
  var premSeries = D.premium_series.map(function (s) { return Object.assign({}, s, { color: COLORS[s.key] }); });
  if (premSeries.length) lineChart("#chart-premium", premSeries, { height: 340, zero: true, label: "Pay premium over SPM level, by year", yFmt: function (v) { return v + "%"; }, tipFmt: function (v) { return "+" + v.toFixed(0) + "%"; } });

  /* ---------- 3. gender grouped bars ---------- */
  (function () {
    var rows = D.gender; if (!rows.length) return;
    var W = 900, H = 400, m = { t: 30, r: 16, b: 74, l: 64 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    var svg = mkSvg("#chart-gender", W, H, "Median pay of men and women by certificate"), g = svg.append("g").attr("transform", "translate(" + m.l + "," + m.t + ")");
    var x0 = d3.scaleBand().domain(rows.map(function (r) { return r.cert; })).range([0, iw]).paddingInner(0.28);
    var x1 = d3.scaleBand().domain(["male", "female"]).range([0, x0.bandwidth()]).padding(0.1);
    var y = d3.scaleLinear().domain([0, d3.max(rows, function (r) { return Math.max(r.male, r.female); }) * 1.12]).nice().range([ih, 0]);
    g.append("g").attr("class", "grid").call(d3.axisLeft(y).ticks(6).tickSize(-iw).tickFormat(""));
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6).tickFormat(function (v) { return "RM " + d3.format(",")(v); }));
    g.append("g").attr("class", "axis").attr("transform", "translate(0," + ih + ")").call(d3.axisBottom(x0).tickSize(0)).selectAll("text").attr("dy", "1.2em");
    var col = { male: NAVY, female: RED };
    rows.forEach(function (r) {
      ["male", "female"].forEach(function (k) {
        var bx = x0(r.cert) + x1(k), bh = ih - y(r[k]);
        g.append("rect").attr("x", bx).attr("width", x1.bandwidth()).attr("y", ih).attr("height", 0).attr("rx", 4).attr("fill", col[k])
          .on("mousemove", function (ev) { showTip("<b>" + r.cert + "</b><br>" + (k === "male" ? "Men" : "Women") + ": " + rm(r[k]), ev); }).on("mouseleave", hideTip)
          .transition().duration(700).attr("y", y(r[k])).attr("height", bh);
        g.append("text").attr("x", bx + x1.bandwidth() / 2).attr("y", y(r[k]) - 6).attr("text-anchor", "middle").style("font-size", "11px").text(d3.format(",")(Math.round(r[k])));
      });
      g.append("text").attr("x", x0(r.cert) + x0.bandwidth() / 2).attr("y", ih + 46).attr("text-anchor", "middle").attr("class", "lbl-strong").style("fill", RED).text("Women: " + r.ratio.toFixed(0) + "% of men");
    });
  })();

  /* ---------- 4. industry ranking over time ---------- */
  (function () {
    var ind = D.industry, items = ind.items; if (!items.length) return;
    var years = ind.years, W = 900, rowH = 28, m = { t: 10, r: 110, b: 24, l: 230 }, H = m.t + m.b + rowH * items.length, iw = W - m.l - m.r;
    var svg = mkSvg("#chart-industry", W, H, "Median pay by industry, animated by year"), g = svg.append("g").attr("transform", "translate(" + m.l + "," + m.t + ")");
    var maxV = d3.max(items, function (it) { return d3.max(Object.values(it.values)); });
    var x = d3.scaleLinear().domain([0, maxV * 1.05]).range([0, iw]);
    var y = d3.scaleBand().range([0, rowH * items.length]).padding(0.22);
    g.append("g").attr("class", "grid").call(d3.axisBottom(x).ticks(6).tickSize(rowH * items.length).tickFormat("")).attr("transform", "translate(0,0)");
    g.append("g").attr("class", "axis").attr("transform", "translate(0," + rowH * items.length + ")").call(d3.axisBottom(x).ticks(6).tickFormat(function (v) { return "RM " + d3.format(",")(v); }));
    var range = d3.select("#year-range").attr("min", years[0]).attr("max", years[years.length - 1]).attr("step", 1).property("value", years[years.length - 1]);
    var label = d3.select("#year-label");
    function draw(year, dur) {
      label.text(year);
      var rows = items.map(function (it) { return { code: it.code, name: it.name, v: it.values[year] }; }).filter(function (r) { return r.v != null; }).sort(function (a, b) { return b.v - a.v; });
      y.domain(rows.map(function (r) { return r.code; }));
      var bars = g.selectAll("g.row").data(rows, function (r) { return r.code; });
      var enter = bars.enter().append("g").attr("class", "row").attr("transform", function (r) { return "translate(0," + y(r.code) + ")"; });
      enter.append("rect").attr("height", y.bandwidth()).attr("rx", 4).attr("width", 0);
      enter.append("text").attr("class", "name").attr("x", -10).attr("text-anchor", "end").attr("y", y.bandwidth() / 2 + 4);
      enter.append("text").attr("class", "val").attr("y", y.bandwidth() / 2 + 4);
      var all = enter.merge(bars);
      all.transition().duration(dur).ease(d3.easeCubicOut).attr("transform", function (r) { return "translate(0," + y(r.code) + ")"; });
      all.select("rect").attr("fill", function (r) { return r.code === "J" ? RED : NAVY; }).transition().duration(dur).attr("width", function (r) { return x(r.v); });
      all.select("text.name").text(function (r) { return r.name; }).style("font-weight", function (r) { return r.code === "J" ? 700 : 400; }).style("fill", function (r) { return r.code === "J" ? RED : "#3b4656"; });
      all.select("text.val").text(function (r) { return d3.format(",")(Math.round(r.v)); }).transition().duration(dur).attr("x", function (r) { return x(r.v) + 8; });
      bars.exit().remove();
      all.on("mousemove", function (ev, r) { showTip("<b>" + r.name + "</b><br>" + year + ": " + rm(r.v), ev); }).on("mouseleave", hideTip);
    }
    var timer = null, btn = d3.select("#play");
    function stop() { if (timer) { timer.stop(); timer = null; } btn.html("&#9654; Play"); }
    function play() {
      var yr = +range.property("value"); if (yr >= years[years.length - 1]) yr = years[0] - 1;
      btn.html("&#10074;&#10074; Pause");
      timer = d3.interval(function () {
        yr += 1; if (yr > years[years.length - 1]) { stop(); return; }
        if (years.indexOf(yr) === -1) return;
        range.property("value", yr); draw(yr, 650);
      }, 850);
    }
    btn.on("click", function () { timer ? stop() : play(); });
    range.on("input", function () { stop(); draw(+this.value, 350); });
    draw(years[years.length - 1], 0);
  })();

  /* ---------- 5. occupations ---------- */
  (function () {
    var rows = D.occupations; if (!rows.length) return;
    var W = 900, H = 430, m = { t: 20, r: 40, b: 52, l: 70 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    var svg = mkSvg("#chart-occupation", W, H, "Occupation groups: employees against median pay"), g = svg.append("g").attr("transform", "translate(" + m.l + "," + m.t + ")");
    var x = d3.scaleLinear().domain([0, d3.max(rows, function (r) { return r.workers; }) * 1.12]).nice().range([0, iw]);
    var y = d3.scaleLinear().domain([0, d3.max(rows, function (r) { return r.median; }) * 1.12]).nice().range([ih, 0]);
    g.append("g").attr("class", "grid").call(d3.axisLeft(y).ticks(6).tickSize(-iw).tickFormat(""));
    g.append("g").attr("class", "axis").attr("transform", "translate(0," + ih + ")").call(d3.axisBottom(x).ticks(7).tickFormat(function (v) { return d3.format(",")(v) + "k"; }));
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6).tickFormat(function (v) { return "RM " + d3.format(",")(v); }));
    g.append("text").attr("x", iw / 2).attr("y", ih + 44).attr("text-anchor", "middle").text("Employees (thousands)");
    var pro = rows.filter(function (r) { return r.key === "professionals"; })[0];
    g.selectAll("circle").data(rows).enter().append("circle").attr("cx", function (r) { return x(r.workers); }).attr("cy", function (r) { return y(r.median); })
      .attr("r", 0).attr("fill", function (r) { return r === pro ? RED : NAVY; }).attr("fill-opacity", .85).attr("stroke", "#fff").attr("stroke-width", 2)
      .on("mousemove", function (ev, r) { showTip("<b>" + r.name + "</b><br>" + rm(r.median) + " median<br>" + d3.format(",")(Math.round(r.workers)) + "k employees", ev); }).on("mouseleave", hideTip)
      .transition().duration(700).attr("r", 10);
    g.selectAll("text.occ").data(rows).enter().append("text").attr("class", "occ")
      .attr("x", function (r) { return x(r.workers) + (x(r.workers) > iw * 0.8 ? -15 : 15); }).attr("text-anchor", function (r) { return x(r.workers) > iw * 0.8 ? "end" : "start"; })
      .attr("y", function (r) { return y(r.median) + 4; }).text(function (r) { return r.name; });
  })();

  /* ---------- 6. states ---------- */
  (function () {
    var st = D.states.items; if (!st.length) return;
    var rowH = 28, W = 900, m = { t: 10, r: 90, b: 34, l: 130 }, H = m.t + m.b + rowH * st.length, iw = W - m.l - m.r;
    var svg = mkSvg("#chart-state", W, H, "Median pay by state"), g = svg.append("g").attr("transform", "translate(" + m.l + "," + m.t + ")");
    var x = d3.scaleLinear().domain([0, d3.max(st, function (r) { return r.median; }) * 1.08]).nice().range([0, iw]);
    var y = d3.scaleBand().domain(st.map(function (r) { return r.state; })).range([0, rowH * st.length]).padding(0.22);
    g.append("g").attr("class", "grid").call(d3.axisBottom(x).ticks(6).tickSize(rowH * st.length).tickFormat(""));
    g.append("g").attr("class", "axis").attr("transform", "translate(0," + rowH * st.length + ")").call(d3.axisBottom(x).ticks(6).tickFormat(function (v) { return "RM " + d3.format(",")(v); }));
    var nat = D.states.national;
    g.selectAll("rect").data(st).enter().append("rect").attr("x", 0).attr("y", function (r) { return y(r.state); }).attr("height", y.bandwidth()).attr("rx", 4).attr("width", 0)
      .attr("fill", function (r) { return nat && r.median >= nat ? NAVY : "#7C93B3"; })
      .on("mousemove", function (ev, r) { showTip("<b>" + r.state + "</b><br>" + rm(r.median) + (nat ? " (" + (r.median >= nat ? "+" : "") + ((r.median / nat - 1) * 100).toFixed(0) + "% vs national)" : ""), ev); }).on("mouseleave", hideTip)
      .transition().duration(800).attr("width", function (r) { return x(r.median); });
    g.selectAll("text.name").data(st).enter().append("text").attr("x", -10).attr("text-anchor", "end").attr("y", function (r) { return y(r.state) + y.bandwidth() / 2 + 4; }).text(function (r) { return r.state; });
    g.selectAll("text.val").data(st).enter().append("text").attr("x", function (r) { return x(r.median) + 8; }).attr("y", function (r) { return y(r.state) + y.bandwidth() / 2 + 4; }).text(function (r) { return d3.format(",")(Math.round(r.median)); });
    if (nat) {
      g.append("line").attr("x1", x(nat)).attr("x2", x(nat)).attr("y1", -4).attr("y2", rowH * st.length).attr("stroke", RED).attr("stroke-width", 2).attr("stroke-dasharray", "5 4");
      g.append("text").attr("x", x(nat) + 6).attr("y", rowH * st.length - 8).style("fill", RED).attr("class", "lbl-strong").text("Malaysia " + rm(nat));
    }
  })();
})();
