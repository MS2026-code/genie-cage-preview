/* ==========================================================================
   GENIE CAGE (by GENIE LABS) — UFC Model v1
   Proprietary Public Analytics Application · Zero External Dependencies
   ========================================================================== */
(function () {
  'use strict';

  const DATA = window.GENIE_CAGE_DATA;
  if (!DATA || !Array.isArray(DATA.bouts)) {
    console.error('GENIE CAGE: Missing window.GENIE_CAGE_DATA');
    return;
  }

  const EVENTS =
    Array.isArray(DATA.events) && DATA.events.length > 0
      ? DATA.events
      : [
          {
            id: DATA.bouts[0]?.eventId || 'ufc-335-600061401',
            name: 'UFC 335: Oliveira vs. Lopes',
            shortTitle: 'UFC 335',
            dateRange: 'Dec 12, 2026 · T-Mobile Arena, Las Vegas, NV',
            venue: 'T-Mobile Arena, Las Vegas, NV',
            status: 'upcoming',
          },
        ];

  const defaultEvent = EVENTS.find((ev) => ev.status !== 'completed') || EVENTS[0];

  const state = {
    view: 'fight-night',
    eventId: defaultEvent.id,
    filter: 'all',
    sort: 'card',
    search: '',
    theme: 'dark',
    modalBoutId: null,
    modalTab: 'overview',
  };

  // =========================================================================
  // FORMATTING & MATH HELPERS (Strict zero NaN / undefined guards)
  // =========================================================================
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function fmtPct(v, decimals = 1) {
    if (!isNum(v)) return 'n/a';
    return `${v.toFixed(decimals)}%`;
  }

  function fmtCents(v, decimals = 1) {
    if (!isNum(v)) return 'n/a';
    return `${v.toFixed(decimals)}¢`;
  }

  function fmtSignedEdge(v, decimals = 1) {
    if (!isNum(v)) return 'n/a';
    const sign = v > 0 ? '+' : '';
    return `${sign}${v.toFixed(decimals)}¢`;
  }

  function fmtNum(v, decimals = 2) {
    if (!isNum(v)) return 'n/a';
    return v.toFixed(decimals);
  }

  function fmtUsd(v) {
    if (!isNum(v)) return 'n/a';
    if (v >= 1000) return `$${Math.round(v).toLocaleString('en-US')}`;
    return `$${v.toFixed(v < 100 ? 2 : 0)}`;
  }

  function fmtSignedUsd(v) {
    if (!isNum(v)) return '—';
    if (v > 0) return `+$${v.toFixed(0)}`;
    if (v < 0) return `-$${Math.abs(v).toFixed(0)}`;
    return '$0';
  }

  function probToAmericanOdds(p) {
    if (!isNum(p) || p <= 0 || p >= 100) return 'n/a';
    if (p >= 50) {
      return `-${Math.round((p / (100 - p)) * 100)}`;
    }
    return `+${Math.round(((100 - p) / p) * 100)}`;
  }

  function fmtStatOrZeroAtt(val, attCount, suffix = '%') {
    if (val === null || val === undefined || !isNum(val)) {
      const att = isNum(attCount) ? attCount : 0;
      return `n/a (${att} att)`;
    }
    return `${val.toFixed(1)}${suffix}`;
  }

  function estimateTakerFeeCents(venue, askCents, feesEnabled = true, feeType = null) {
    if (!isNum(askCents) || askCents <= 0 || askCents >= 100) return 0;
    const p = askCents / 100;
    if (venue === 'Kalshi') {
      return +(7 * p * (1 - p)).toFixed(2);
    }
    if (venue === 'Polymarket') {
      if (!feesEnabled) return 0;
      const mult = feeType === 'sports_fees_v2' ? 3 : 5;
      return +(mult * p * (1 - p)).toFixed(2);
    }
    return 0;
  }

  function computeNetSimPnl(won, effectiveAsk) {
    if (typeof won !== 'boolean' || !isNum(effectiveAsk) || effectiveAsk <= 0 || effectiveAsk >= 100) {
      return null;
    }
    return won ? +(100 * ((100 - effectiveAsk) / effectiveAsk)).toFixed(2) : -100;
  }

  function computeExecutionForSide(bout, side) {
    const m = bout.market || {};
    const poly = m.polymarket || null;
    const kal = m.kalshi || null;
    const isA = side === 'A';

    const fairProb = isA ? bout.probA : bout.probB;
    const liveMid = isA ? (m.liveMidA ?? bout.marketProbA) : (m.liveMidB ?? bout.marketProbB);
    const polyAsk = poly ? (isA ? poly.askA : poly.askB) : null;
    const kalAsk = kal ? (isA ? kal.askA : kal.askB) : null;
    const polyTopUsd = poly ? (isA ? poly.topAskUsdA : poly.topAskUsdB) : null;
    const kalTopUsd = kal ? (isA ? kal.topAskUsdA : kal.topAskUsdB) : null;

    const candidates = [];
    if (isNum(kalAsk)) {
      const fee = estimateTakerFeeCents('Kalshi', kalAsk, true);
      candidates.push({
        venue: 'Kalshi',
        ask: kalAsk,
        fee,
        effectiveAsk: +(kalAsk + fee).toFixed(1),
        topAskUsd: kalTopUsd,
      });
    }
    if (isNum(polyAsk)) {
      const fee = estimateTakerFeeCents(
        'Polymarket',
        polyAsk,
        poly.feesEnabled !== false,
        poly.feeType || null
      );
      candidates.push({
        venue: 'Polymarket',
        ask: polyAsk,
        fee,
        effectiveAsk: +(polyAsk + fee).toFixed(1),
        topAskUsd: polyTopUsd,
      });
    }

    candidates.sort((x, y) => x.effectiveAsk - y.effectiveAsk);
    const best = candidates[0] || {
      venue: m.bestVenue || 'n/a',
      ask: null,
      fee: null,
      effectiveAsk: null,
      topAskUsd: null,
    };

    const netAskEdge =
      isNum(fairProb) && isNum(best.effectiveAsk) ? +(fairProb - best.effectiveAsk).toFixed(1) : null;
    const midEdge = isNum(fairProb) && isNum(liveMid) ? +(fairProb - liveMid).toFixed(1) : null;

    return {
      side,
      fighter: isA ? bout.fighterA : bout.fighterB,
      fairProb,
      liveMid,
      midEdge,
      venue: best.venue,
      bestAsk: best.ask,
      feeCents: best.fee,
      effectiveAsk: best.effectiveAsk,
      topAskUsd: best.topAskUsd,
      netAskEdge,
    };
  }

  // =========================================================================
  // PUBLIC BOUT ENRICHMENT (Proprietary UFC Model v1 Signal & Outcome Layer)
  // =========================================================================
  function enrichBout(bout, index) {
    const m = bout.market || {};
    const sig = bout.signal || null;
    const isAwaiting = bout.status === 'awaiting' || !isNum(bout.probA) || !isNum(bout.probB);
    const methods = bout.methods || { ko: 0, sub: 0, dec: 0 };
    const finishProb = isNum(bout.finishProb) ? bout.finishProb : 100 - (methods.dec || 0);

    const midA = isNum(m.liveMidA) ? m.liveMidA : isNum(bout.marketProbA) ? bout.marketProbA : null;
    const midB = isNum(m.liveMidB) ? m.liveMidB : isNum(bout.marketProbB) ? bout.marketProbB : null;
    const hasMarket = isNum(midA) && isNum(midB);

    const midEdgeA = isNum(sig?.midEdgeA)
      ? sig.midEdgeA
      : !isAwaiting && isNum(midA)
      ? +(bout.probA - midA).toFixed(1)
      : null;
    const midEdgeB = isNum(sig?.midEdgeB)
      ? sig.midEdgeB
      : !isAwaiting && isNum(midB)
      ? +(bout.probB - midB).toFixed(1)
      : null;

    const pickSide = sig?.pickSide || (!isAwaiting && bout.probB > bout.probA ? 'B' : 'A');
    const pickFighter = pickSide === 'A' ? bout.fighterA : bout.fighterB;
    const pickProb = isNum(sig?.pickProb)
      ? sig.pickProb
      : !isAwaiting
      ? pickSide === 'A'
        ? bout.probA
        : bout.probB
      : null;
    const pickMid = isNum(sig?.pickMid) ? sig.pickMid : pickSide === 'A' ? midA : midB;
    const pickMidEdge = isNum(sig?.pickMidEdge)
      ? sig.pickMidEdge
      : isNum(pickProb) && isNum(pickMid)
      ? +(pickProb - pickMid).toFixed(1)
      : null;

    const bestSide =
      sig?.valueSide ||
      (isNum(midEdgeA) && isNum(midEdgeB) ? (midEdgeA >= midEdgeB ? 'A' : 'B') : pickSide);
    const bestEdge = isNum(sig?.valueMidEdge)
      ? sig.valueMidEdge
      : bestSide === 'A'
      ? midEdgeA
      : midEdgeB;
    const bestFair = isNum(sig?.valueFair)
      ? sig.valueFair
      : !isAwaiting
      ? bestSide === 'A'
        ? bout.probA
        : bout.probB
      : null;
    const bestMid = isNum(sig?.valueMid) ? sig.valueMid : bestSide === 'A' ? midA : midB;
    const bestFighter = bestSide === 'A' ? bout.fighterA : bout.fighterB;
    const bestOpp = bestSide === 'A' ? bout.fighterB : bout.fighterA;
    const bestIsDog =
      sig?.valueIsUnderdog != null
        ? Boolean(sig.valueIsUnderdog)
        : isNum(bestMid)
        ? bestMid < 50
        : isNum(bestFair)
        ? bestFair < 50
        : false;

    const valueSignalConfirmed =
      sig?.valueSignalConfirmed != null
        ? Boolean(sig.valueSignalConfirmed)
        : isNum(bestEdge) && bestEdge >= 7.0;
    const isValuePlay =
      !isAwaiting &&
      (sig?.isValuePlay != null
        ? Boolean(sig.isValuePlay)
        : isNum(bestEdge) && bestEdge >= 7.0 && valueSignalConfirmed);
    const valueTag = isValuePlay ? (bestIsDog ? '✦ VALUE DOG' : '✦ VALUE FAV') : null;

    const convictionPass =
      sig?.convictionPass != null ? Boolean(sig.convictionPass) : isNum(pickProb) && pickProb >= 65;
    const stabilityPass = sig?.stabilityPass != null ? Boolean(sig.stabilityPass) : true;
    const unanimousDirection = sig?.unanimousDirection != null ? Boolean(sig.unanimousDirection) : true;
    const midEdgePass =
      sig?.midEdgePass != null
        ? Boolean(sig.midEdgePass)
        : isNum(pickMidEdge) && pickMidEdge >= 2.0;

    const isGenieLock =
      !isAwaiting &&
      (sig?.isGenieLock != null
        ? Boolean(sig.isGenieLock)
        : convictionPass && stabilityPass && unanimousDirection && midEdgePass);
    const isTaxedFav =
      !isAwaiting &&
      (sig?.isTaxedFav != null
        ? Boolean(sig.isTaxedFav)
        : convictionPass && stabilityPass && unanimousDirection && hasMarket && !midEdgePass);

    const stabilityLabel = sig?.stabilityLabel || 'Strong';
    const convictionLabel =
      sig?.convictionLabel ||
      (isNum(pickProb) && pickProb >= 72
        ? 'High Conviction'
        : isNum(pickProb) && pickProb >= 60
        ? 'Strong Lean'
        : 'Measured Lean');
    const confidenceScore = isNum(sig?.confidenceScore) ? sig.confidenceScore : 82;

    const minsA = bout.fighterA?.telemetryMeta?.trackedFightMinutes ?? 0;
    const minsB = bout.fighterB?.telemetryMeta?.trackedFightMinutes ?? 0;
    const lowSampleA = minsA < 15 || bout.fighterA?.ufcBouts === 0;
    const lowSampleB = minsB < 15 || bout.fighterB?.ufcBouts === 0;
    const isLowSample =
      sig?.isLowSample != null ? Boolean(sig.isLowSample) : Boolean(lowSampleA || lowSampleB);

    const lowSampleReasons = [];
    if (lowSampleA) lowSampleReasons.push(`${bout.fighterA.code}: ${minsA}m · ${bout.fighterA.ufcBouts} UFC`);
    if (lowSampleB) lowSampleReasons.push(`${bout.fighterB.code}: ${minsB}m · ${bout.fighterB.ufcBouts} UFC`);

    const scoutingNote =
      bout.scoutingNote ||
      (isAwaiting
        ? bout.awaitingReason || 'Awaiting verified pre-fight UFC/DWCS telemetry.'
        : `UFC Model v1 projects ${pickFighter.name} at ${fmtPct(pickProb)} (${probToAmericanOdds(pickProb)}) with ${finishProb}% finish probability across ${fmtNum(bout.expectedRounds, 1)} expected rounds.`);

    let sectionKey = 'early';
    const slotLower = String(bout.cardSlot || '').toLowerCase();
    if (slotLower.includes('main')) sectionKey = 'main';
    else if (slotLower.includes('early')) sectionKey = 'early';
    else if (slotLower.includes('prelim')) sectionKey = 'prelim';

    const execBest = computeExecutionForSide(bout, bestSide);
    const execPick = computeExecutionForSide(bout, pickSide);

    // Post-fight outcome & fee-inclusive grading support
    const winnerCode = bout.final?.winnerCode || null;
    const isDecisiveFinal =
      bout.status === 'final' &&
      Boolean(winnerCode) &&
      (winnerCode === bout.fighterA?.code || winnerCode === bout.fighterB?.code);
    const isNonDecisiveFinal = bout.status === 'final' && !isDecisiveFinal;
    const g = bout.grading || null;

    let pickWon = null;
    let valueWon = null;
    let marketWon = null;
    let brier = null;
    let marketBrier = null;
    let simPnlPick = null;
    let simPnlValue = null;
    let pickClv = isNum(m.clv) ? m.clv : isNum(g?.ufcModel?.clv) ? g.ufcModel.clv : null;
    let valueClv = isNum(m.valueClv) ? m.valueClv : isNum(g?.valuePlay?.clv) ? g.valuePlay.clv : null;

    if (isDecisiveFinal && !isAwaiting) {
      pickWon = g?.ufcModel?.correct != null ? Boolean(g.ufcModel.correct) : pickFighter.code === winnerCode;
      valueWon = g?.valuePlay?.correct != null ? Boolean(g.valuePlay.correct) : bestFighter.code === winnerCode;
      const yA = winnerCode === bout.fighterA.code ? 1 : 0;
      brier = isNum(g?.ufcModel?.brier) ? g.ufcModel.brier : +((bout.probA / 100 - yA) ** 2).toFixed(4);

      if (hasMarket) {
        const mktPickCode = midB > midA ? bout.fighterB.code : bout.fighterA.code;
        marketWon = g?.market?.correct != null ? Boolean(g.market.correct) : mktPickCode === winnerCode;
        marketBrier = isNum(g?.market?.brier) ? g.market.brier : +((midA / 100 - yA) ** 2).toFixed(4);
      }

      simPnlPick = isNum(g?.ufcModel?.simPnl)
        ? g.ufcModel.simPnl
        : computeNetSimPnl(pickWon, execPick.effectiveAsk);
      simPnlValue = isValuePlay
        ? isNum(g?.valuePlay?.simPnl)
          ? g.valuePlay.simPnl
          : computeNetSimPnl(valueWon, execBest.effectiveAsk)
        : null;
    }

    const ncLabel =
      bout.final?.status === 'draw'
        ? 'DRAW'
        : bout.final?.status === 'no-contest'
        ? 'NO CONTEST'
        : (bout.final?.status || 'NO CONTEST').toUpperCase().replace(/-/g, ' ');
    const resultSummary = isDecisiveFinal
      ? `${winnerCode}${bout.final?.method ? ` · ${bout.final.method}` : ''}${bout.final?.round ? ` R${bout.final.round}` : ''}`
      : isNonDecisiveFinal
      ? `${ncLabel}${bout.final?.round ? ` · R${bout.final.round}` : ''}`
      : null;

    return {
      ...bout,
      methods,
      finishProb,
      scoutingNote,
      cardIndex: index,
      sectionKey,
      calc: {
        isAwaiting,
        hasMarket,
        midA,
        midB,
        midEdgeA,
        midEdgeB,
        bestSide,
        bestEdge,
        bestFair,
        bestMid,
        bestFighter,
        bestOpp,
        bestIsDog,
        valueSignalConfirmed,
        isValuePlay,
        valueTag,
        pickSide,
        pickFighter,
        pickProb,
        pickMid,
        pickMidEdge,
        gates: {
          direction: unanimousDirection,
          conviction: convictionPass,
          stability: stabilityPass,
          midEdge: midEdgePass,
        },
        isGenieLock,
        isTaxedFav,
        stabilityLabel,
        convictionLabel,
        confidenceScore,
        lowSampleA,
        lowSampleB,
        isLowSample,
        lowSampleReasons,
        execBest,
        execPick,
        isFinal: isDecisiveFinal,
        isNonDecisiveFinal,
        winnerCode,
        resultSummary,
        pickWon,
        valueWon,
        marketWon,
        brier,
        marketBrier,
        pickClv,
        valueClv,
        simPnlPick,
        simPnlValue,
      },
    };
  }

  const ALL_BOUTS = DATA.bouts.map(enrichBout);

  function getActiveEvent() {
    return EVENTS.find((ev) => ev.id === state.eventId) || EVENTS[0];
  }

  function getEventBouts() {
    const ev = getActiveEvent();
    const filtered = ALL_BOUTS.filter((b) => !b.eventId || b.eventId === ev.id);
    return filtered.length > 0 ? filtered : ALL_BOUTS;
  }

  // =========================================================================
  // RENDER: EVENT RIBBON & FOOTER
  // =========================================================================
  function renderChrome() {
    const ev = getActiveEvent();
    const evBouts = getEventBouts();
    const valuePlays = evBouts.filter((b) => b.calc.isValuePlay);
    const allDogs = valuePlays.length > 0 && valuePlays.every((b) => b.calc.bestIsDog);
    const lockCount = evBouts.filter((b) => b.calc.isGenieLock).length;
    const taxedCount = evBouts.filter((b) => b.calc.isTaxedFav).length;

    const isCompleted =
      ev.status === 'completed' ||
      (evBouts.length > 0 &&
        evBouts.every((b) => b.calc.isFinal || b.calc.isNonDecisiveFinal || b.calc.isAwaiting));
    const isNumberedPpv = /^UFC\s+\d+\b/i.test(ev.name || ev.shortTitle || '');

    const tagLabel = isCompleted
      ? 'FINAL · GRADED'
      : isNumberedPpv
      ? 'SATURDAY PPV'
      : 'FIGHT NIGHT';
    const tagClass = isCompleted
      ? 'ribbon-ppv-tag ribbon-ppv-tag--final'
      : isNumberedPpv
      ? 'ribbon-ppv-tag'
      : 'ribbon-ppv-tag ribbon-ppv-tag--fn';

    const eventTitleControl =
      EVENTS.length > 1
        ? `<select id="event-switcher" class="event-select" aria-label="Select UFC Event">
            ${EVENTS.map(
              (item) =>
                `<option value="${esc(item.id)}" ${item.id === ev.id ? 'selected' : ''}>${esc(item.name || item.shortTitle)}${item.status === 'completed' ? ' (Final)' : ''}</option>`
            ).join('')}
          </select>`
        : `<span class="ribbon-event-name">${esc(ev.name)}</span>`;

    const ribbonEl = document.getElementById('event-ribbon');
    ribbonEl.innerHTML = `
      <div class="ribbon-left">
        <span class="${tagClass}">${tagLabel}</span>
        ${eventTitleControl}
        <span class="ribbon-meta">${esc(ev.dateRange)}</span>
      </div>
      <div class="ribbon-right">
        <span class="ribbon-stat">SLATE <strong>${evBouts.length} BOUTS</strong></span>
        <span class="ribbon-stat ribbon-stat--teal">${allDogs || valuePlays.length === 0 ? 'VALUE DOGS' : 'VALUE PLAYS'} <strong>${valuePlays.length}</strong></span>
        <span class="ribbon-stat">LOCKS <strong>${lockCount}</strong></span>
        <span class="ribbon-stat ribbon-stat--amber">TAXED FAVS <strong>${taxedCount}</strong></span>
        <span class="ribbon-stat">STAGE <strong>ALPHA</strong></span>
      </div>
    `;

    const footerMeta = document.getElementById('footer-meta');
    footerMeta.textContent = 'UFC Model · Alpha Preview · Informational & Research Purposes Only';
  }

  // =========================================================================
  // RENDER: ASYMMETRIC PPV SPOTLIGHT HERO
  // =========================================================================
  function renderHero() {
    const evBouts = getEventBouts();
    const mainBout = evBouts[0];
    const heroMainEl = document.getElementById('hero-main-event');
    const wishlistEl = document.getElementById('hero-wishlist');

    if (!mainBout) {
      heroMainEl.innerHTML = '<div class="empty-state">No bouts available for this event.</div>';
      wishlistEl.innerHTML = '';
      return;
    }

    const c = mainBout.calc;
    const a = mainBout.fighterA;
    const b = mainBout.fighterB;
    const mkt = mainBout.market || {};
    const poly = mkt.polymarket || null;
    const kal = mkt.kalshi || null;

    heroMainEl.innerHTML = `
      <div class="hero-top-row">
        <div class="hero-eyebrow">
          <span class="hero-eyebrow-bar" aria-hidden="true"></span>
          <span>${esc(mainBout.eventShort)} MAIN EVENT · ${esc((mainBout.weightClass || '').toUpperCase())}</span>
          ${c.isFinal ? `<span class="badge ${c.pickWon ? 'badge--hit' : 'badge--miss'}">${c.pickWon ? '✓ HIT' : '✗ MISS'} · ${esc(c.resultSummary)}</span>` : c.isNonDecisiveFinal ? `<span class="badge badge--muted">VOID · ${esc(c.resultSummary)}</span>` : ''}
        </div>
        <div class="hero-bout-meta">${mainBout.rounds} ROUNDS · ${esc(mainBout.dateLabel || '')}</div>
      </div>

      <div class="hero-matchup">
        <div class="hero-corner hero-corner--red">
          <span class="corner-label"><span class="corner-dot corner-dot--red"></span> RED CORNER · ${esc(a.code)}</span>
          <div class="hero-fighter-name">${esc(a.name)}</div>
          <div class="hero-fighter-sub">${esc(a.record)} · ${esc(a.country || '—')}${a.nickname ? ` · "${esc(a.nickname)}"` : ''}</div>
          <div class="hero-prob-num ${!c.isAwaiting && mainBout.probA >= mainBout.probB ? 'hero-prob-num--winner' : 'hero-prob-num--red'}">${fmtPct(mainBout.probA)}</div>
        </div>

        <div class="hero-vs-badge" aria-hidden="true">
          <div class="vs-pill">VS</div>
          <div class="vs-rounds">${mainBout.rounds}×5M</div>
        </div>

        <div class="hero-corner hero-corner--blue">
          <span class="corner-label">${esc(b.code)} · BLUE CORNER <span class="corner-dot corner-dot--blue"></span></span>
          <div class="hero-fighter-name">${esc(b.name)}</div>
          <div class="hero-fighter-sub">${esc(b.record)} · ${esc(b.country || '—')}${b.nickname ? ` · "${esc(b.nickname)}"` : ''}</div>
          <div class="hero-prob-num ${!c.isAwaiting && mainBout.probB > mainBout.probA ? 'hero-prob-num--winner' : 'hero-prob-num--blue'}">${fmtPct(mainBout.probB)}</div>
        </div>
      </div>

      <div class="power-bar-block">
        <div class="power-bar-track" role="img" aria-label="${esc(a.name)} ${fmtPct(mainBout.probA)} versus ${esc(b.name)} ${fmtPct(mainBout.probB)}">
          <div class="power-bar-red" style="width:${isNum(mainBout.probA) ? mainBout.probA : 50}%"></div>
          <div class="power-bar-blue" style="width:${isNum(mainBout.probB) ? mainBout.probB : 50}%"></div>
          ${c.hasMarket ? `<div class="power-bar-mid-tick" style="left:${c.midA}%" title="Live Market Mid: ${esc(a.code)} ${fmtCents(c.midA)}"></div>` : ''}
        </div>
        <div class="power-bar-legend">
          <span>${esc(a.code)} Fair ${fmtPct(mainBout.probA)} (${probToAmericanOdds(mainBout.probA)})</span>
          <span class="text-amber">${c.hasMarket ? `◆ Market Mid ${esc(a.code)} ${fmtCents(c.midA)} / ${esc(b.code)} ${fmtCents(c.midB)}` : '◆ Live Market Lines Pending'}</span>
          <span>${esc(b.code)} Fair ${fmtPct(mainBout.probB)} (${probToAmericanOdds(mainBout.probB)})</span>
        </div>
      </div>

      <div class="hero-telemetry">
        <div class="hero-tile">
          <span class="hero-tile-label">UFC Model v1 · Signal</span>
          <div class="model-pills-row">
            <span class="m-pill">${esc(c.pickFighter.code)} ${fmtPct(c.pickProb)}</span>
            <span class="m-pill">${esc(c.convictionLabel)}</span>
          </div>
          <span class="hero-tile-sub">Signal Stability: <strong>${esc(c.stabilityLabel)}</strong> · Confidence ${c.confidenceScore}/100</span>
        </div>

        <div class="hero-tile">
          <span class="hero-tile-label">Live Poly / Kalshi Mid</span>
          <div class="model-pills-row">
            <span class="m-pill">POLY ${poly ? fmtCents(poly.probA) : 'n/a'}</span>
            <span class="m-pill">KAL ${kal ? fmtCents(kal.probA) : 'n/a'}</span>
          </div>
          <span class="hero-tile-sub">${c.hasMarket ? `Best Edge: <strong>${esc(c.bestFighter.code)} ${fmtSignedEdge(c.bestEdge)}</strong> · ${Math.abs(c.bestEdge) < 2 ? 'Priced Tight' : 'Active Line'}` : 'Exchange orderbooks pending'}</span>
        </div>

        <div class="hero-tile">
          <span class="hero-tile-label">Outcome Path · ${fmtNum(mainBout.expectedRounds, 1)} Exp Rds</span>
          <div class="model-pills-row">
            <span class="m-pill">KO ${mainBout.methods.ko}%</span>
            <span class="m-pill">SUB ${mainBout.methods.sub}%</span>
            <span class="m-pill">DEC ${mainBout.methods.dec}%</span>
          </div>
          <span class="hero-tile-sub">Finish Probability ${mainBout.finishProb}%</span>
        </div>
      </div>

      <div class="hero-actions">
        <p class="hero-rationale-snippet">${esc(mainBout.scoutingNote)}</p>
        <button type="button" class="btn-primary" data-open-bout="${esc(mainBout.id)}">
          <span>Inspect Main Event Tape</span>
          <span aria-hidden="true">↗</span>
        </button>
      </div>
    `;

    // Right Wishlist: Top Value Plays (>= +7¢ mid edge & signal confirmed)
    const valuePlays = evBouts
      .filter((x) => x.calc.isValuePlay)
      .sort((x, y) => (y.calc.bestEdge ?? -999) - (x.calc.bestEdge ?? -999));
    const allDogs = valuePlays.length > 0 && valuePlays.every((x) => x.calc.bestIsDog);
    const wlNoun = allDogs || valuePlays.length === 0 ? 'VALUE DOGS' : 'VALUE PLAYS';

    wishlistEl.innerHTML = `
      <div>
        <div class="wishlist-head">
          <div>
            <h2 class="wishlist-title">GENIE'S WISHLIST · ${valuePlays.length > 0 ? `TOP ${valuePlays.length} ${wlNoun}` : wlNoun}</h2>
            <p class="wishlist-sub">≥+7.0¢ MID EDGE · HIGH-CONFIDENCE DISLOCATION</p>
          </div>
          <span class="wishlist-count">${valuePlays.length} ACTIVE</span>
        </div>
        <div class="wishlist-rows" style="margin-top:10px;">
          ${valuePlays.length > 0 ? valuePlays.map((bout, idx) => {
            const bc = bout.calc;
            const isModelPick = bc.bestSide === bc.pickSide;
            return `
              <button type="button" class="wishlist-row" data-open-bout="${esc(bout.id)}">
                <span class="wl-rank">#${idx + 1}</span>
                <span class="wl-info">
                  <span class="wl-name-line">
                    <span class="wl-name">${esc(bc.bestFighter.name)}</span>
                    <span class="badge badge--dog">${bc.bestIsDog ? 'DOG' : 'FAV'}${isModelPick ? ' · PICK' : ''}</span>
                    ${bc.isLowSample ? '<span class="badge badge--sample">Low sample</span>' : ''}
                    ${bc.isFinal ? `<span class="badge ${bc.valueWon ? 'badge--hit' : 'badge--miss'}">${bc.valueWon ? '✓ WON' : '✗ LOST'}</span>` : bc.isNonDecisiveFinal ? '<span class="badge badge--muted">VOID</span>' : ''}
                  </span>
                  <span class="wl-opp">vs ${esc(bc.bestOpp.name)} · ${esc(bout.weightShort)} · ${esc(bout.cardSlot)}</span>
                </span>
                <span class="wl-right">
                  <span class="wl-edge">${fmtSignedEdge(bc.bestEdge)}</span>
                  <span class="wl-prices">${fmtPct(bc.bestFair)} vs ${fmtCents(bc.bestMid)}</span>
                </span>
              </button>
            `;
          }).join('') : '<div class="empty-state" style="padding:18px;">No bouts on this card cleared the ≥+7.0¢ mid-edge threshold.</div>'}
        </div>
      </div>

      <button type="button" class="btn-teal" id="sort-by-edge-btn">
        <span>Sort Slate by Biggest Edge</span>
        <span aria-hidden="true">→</span>
      </button>
    `;
  }

  // =========================================================================
  // RENDER: CONTROL STRIP & HORIZONTAL FIGHT MATCHUP STRIPS
  // =========================================================================
  function renderFilterPills() {
    const evBouts = getEventBouts();
    const valuePlays = evBouts.filter((b) => b.calc.isValuePlay);
    const allDogs = valuePlays.length > 0 && valuePlays.every((b) => b.calc.bestIsDog);
    const counts = {
      all: evBouts.length,
      value: valuePlays.length,
      lock: evBouts.filter((b) => b.calc.isGenieLock).length,
      taxed: evBouts.filter((b) => b.calc.isTaxedFav).length,
    };

    const defs = [
      { id: 'all', label: 'All Bouts', count: counts.all },
      { id: 'value', label: allDogs || counts.value === 0 ? 'Value Dogs ≥+7¢' : 'Value Plays ≥+7¢', count: counts.value },
      { id: 'lock', label: 'Genie Locks', count: counts.lock },
      { id: 'taxed', label: 'Taxed Favs', count: counts.taxed },
    ];

    const el = document.getElementById('filter-pills');
    el.innerHTML = defs.map((d) => `
      <button type="button"
        class="filter-pill ${state.filter === d.id ? 'is-active' : ''}"
        data-filter="${d.id}"
        role="tab"
        aria-selected="${state.filter === d.id ? 'true' : 'false'}">
        <span>${esc(d.label)}</span>
        <span class="pill-count">(${d.count})</span>
      </button>
    `).join('');
  }

  function getFilteredAndSortedBouts() {
    const evBouts = getEventBouts();
    const q = state.search.trim().toLowerCase();
    let list = evBouts.filter((b) => {
      if (state.filter === 'value' && !b.calc.isValuePlay) return false;
      if (state.filter === 'lock' && !b.calc.isGenieLock) return false;
      if (state.filter === 'taxed' && !b.calc.isTaxedFav) return false;
      if (q) {
        const hay = [
          b.fighterA.name, b.fighterA.code, b.fighterA.camp || '', b.fighterA.nickname || '',
          b.fighterB.name, b.fighterB.code, b.fighterB.camp || '', b.fighterB.nickname || '',
          b.weightClass, b.weightShort, b.cardSlot,
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sort === 'edge') {
      list = [...list].sort((x, y) => (y.calc.bestEdge ?? -999) - (x.calc.bestEdge ?? -999));
    } else if (state.sort === 'conviction') {
      list = [...list].sort((x, y) => (y.calc.pickProb ?? -1) - (x.calc.pickProb ?? -1));
    } else if (state.sort === 'confidence') {
      list = [...list].sort((x, y) => (y.calc.confidenceScore ?? -1) - (x.calc.confidenceScore ?? -1));
    } else {
      list = [...list].sort((x, y) => x.cardIndex - y.cardIndex);
    }

    return list;
  }

  function renderBoutStrip(bout, rankNum = null) {
    const c = bout.calc;
    const a = bout.fighterA;
    const b = bout.fighterB;
    const mkt = bout.market || {};

    const aIsValue = c.isValuePlay && c.bestSide === 'A';
    const bIsValue = c.isValuePlay && c.bestSide === 'B';

    const stripClass = c.isGenieLock
      ? 'is-genie-lock'
      : c.isValuePlay
      ? 'is-value-play'
      : c.isTaxedFav
      ? 'is-taxed-fav'
      : '';

    const mktSide = c.bestSide;
    const mktCode = c.bestFighter.code;
    const mktFair = c.bestFair;
    const mktMid = c.bestMid;
    const mktEdge = c.bestEdge;
    const polyMid = mkt.polymarket
      ? (mktSide === 'A' ? mkt.polymarket.probA : mkt.polymarket.probB)
      : null;
    const kalMidClean = mkt.kalshi
      ? (mktSide === 'A' ? mkt.kalshi.probA : mkt.kalshi.probB)
      : null;

    const edgePillClass = c.isValuePlay
      ? 'edge-pill--teal'
      : isNum(mktEdge) && mktEdge >= 2.0
      ? 'edge-pill--soft'
      : 'edge-pill--neutral';

    const signals = [];
    if (c.isFinal) {
      const outcomeHit = c.isValuePlay ? c.valueWon : c.pickWon;
      signals.push(
        `<span class="badge ${outcomeHit ? 'badge--hit' : 'badge--miss'}">${outcomeHit ? '✓ HIT' : '✗ MISS'} · ${esc(c.winnerCode)}</span>`
      );
    } else if (c.isNonDecisiveFinal) {
      signals.push(`<span class="badge badge--muted">VOID · ${esc(c.resultSummary)}</span>`);
    }
    if (c.isGenieLock) signals.push('<span class="badge badge--lock">✦ GENIE LOCK</span>');
    if (c.isValuePlay) signals.push(`<span class="badge badge--value">${esc(c.valueTag)}</span>`);
    if (c.isTaxedFav) signals.push('<span class="badge badge--taxed">TAXED FAV</span>');
    if (c.isLowSample) signals.push('<span class="badge badge--sample">Low sample</span>');
    if (c.isAwaiting) signals.push('<span class="badge badge--muted">AWAITING DATA</span>');
    if (!signals.length) signals.push('<span class="badge badge--muted">NO SIGNAL</span>');

    return `
      <article class="bout-strip ${stripClass}" data-open-bout="${esc(bout.id)}" tabindex="0" role="button" aria-label="Open Fight Tape for ${esc(a.name)} versus ${esc(b.name)}">
        <!-- Red Corner -->
        <div class="strip-fighter strip-fighter--red">
          <div class="strip-fighter-meta">
            <div class="strip-slot-row">
              ${rankNum !== null ? `<span class="strip-rank-tag">#${rankNum}</span>` : ''}
              <span class="strip-slot-label">${esc(bout.cardSlot)} · ${esc(bout.weightShort)} · ${bout.rounds}R</span>
            </div>
            <div class="strip-name-row">
              <span class="strip-fighter-name">${esc(a.name)}</span>
              ${aIsValue ? '<span class="badge badge--value-soft">VALUE</span>' : ''}
            </div>
            <div class="strip-fighter-record">${esc(a.code)} · ${esc(a.record || '—')} · ${esc(a.stance || 'MMA')}</div>
          </div>
          <div class="strip-prob ${!c.isAwaiting && bout.probA >= bout.probB ? 'strip-prob--fav' : 'strip-prob--dog'}">${fmtPct(bout.probA)}</div>
        </div>

        <!-- Center Battle & Market Engine -->
        <div class="strip-center">
          <div class="strip-bar-track" aria-hidden="true">
            <div class="strip-bar-red" style="width:${isNum(bout.probA) ? bout.probA : 50}%"></div>
            <div class="strip-bar-blue" style="width:${isNum(bout.probB) ? bout.probB : 50}%"></div>
            ${c.hasMarket ? `<div class="strip-bar-tick" style="left:${c.midA}%" title="Live Mid: ${esc(a.code)} ${fmtCents(c.midA)}"></div>` : ''}
          </div>

          <div class="strip-models-row">
            <div class="model-pills-row">
              ${c.isAwaiting
                ? '<span class="m-pill">TELEMETRY PENDING</span>'
                : `<span class="m-pill">PICK ${esc(c.pickFighter.code)} ${fmtPct(c.pickProb)}</span><span class="m-pill">${esc(c.convictionLabel)}</span>`}
            </div>
            <span class="strip-agreement">${c.isAwaiting ? 'Pre-Debut' : `Stability: ${esc(c.stabilityLabel)} · ${c.confidenceScore}/100`}</span>
          </div>

          <div class="strip-market-bar">
            <span class="strip-market-text">
              ${c.hasMarket
                ? `Fair <strong>${fmtPct(mktFair)}</strong> vs Mid <strong>${fmtCents(mktMid)}</strong> <span class="text-muted">(${polyMid !== null ? `P ${fmtCents(polyMid, 0)}` : 'P —'} · ${kalMidClean !== null ? `K ${fmtCents(kalMidClean, 0)}` : 'K —'})</span>`
                : '<span class="text-muted">Live Polymarket / Kalshi lines pending</span>'}
            </span>
            <span class="edge-pill ${edgePillClass}">${c.hasMarket && isNum(mktEdge) ? `${esc(mktCode)} ${fmtSignedEdge(mktEdge)}` : 'PENDING'}</span>
          </div>

          <div class="strip-outcome-line">
            <span>${c.isFinal || c.isNonDecisiveFinal ? `Official: ${esc(c.resultSummary)}` : `Exp ${fmtNum(bout.expectedRounds, 1)} Rds · ${bout.finishProb}% Finish`}</span>
            <span>KO ${bout.methods.ko}% · SUB ${bout.methods.sub}% · DEC ${bout.methods.dec}%</span>
          </div>
        </div>

        <!-- Blue Corner -->
        <div class="strip-fighter strip-fighter--blue">
          <div class="strip-fighter-meta">
            <div class="strip-slot-row">
              <span class="strip-slot-label">BLUE CORNER · ${esc(b.country || '—')}</span>
            </div>
            <div class="strip-name-row">
              ${bIsValue ? '<span class="badge badge--value-soft">VALUE</span>' : ''}
              <span class="strip-fighter-name">${esc(b.name)}</span>
            </div>
            <div class="strip-fighter-record">${esc(b.stance || 'MMA')} · ${esc(b.record || '—')} · ${esc(b.code)}</div>
          </div>
          <div class="strip-prob ${!c.isAwaiting && bout.probB > bout.probA ? 'strip-prob--fav' : 'strip-prob--dog'}">${fmtPct(bout.probB)}</div>
        </div>

        <!-- Signal & Action -->
        <div class="strip-action">
          <div class="strip-signals">${signals.join('')}</div>
          <button type="button" class="btn-ghost" data-open-bout="${esc(bout.id)}">Tape ↗</button>
        </div>
      </article>
    `;
  }

  function renderSlate() {
    renderFilterPills();

    const evBouts = getEventBouts();
    const list = getFilteredAndSortedBouts();
    const slateEl = document.getElementById('fight-slate');

    if (!list.length) {
      slateEl.innerHTML = `
        <div class="empty-state">
          <p style="margin:0 0 10px;font-weight:700;color:var(--text);">No bouts match the active filter.</p>
          <button type="button" class="btn-ghost" id="clear-filters-btn">Show All ${evBouts.length} Bouts</button>
        </div>
      `;
      return;
    }

    if (state.sort === 'card') {
      const sections = [
        { key: 'main', title: 'MAIN CARD', barClass: '', meta: 'Main Broadcast' },
        { key: 'prelim', title: 'PRELIMS', barClass: 'section-bar--prelim', meta: 'Featured Prelims' },
        { key: 'early', title: 'EARLY PRELIMS', barClass: 'section-bar--early', meta: 'Opening Card' },
      ];

      slateEl.innerHTML = sections
        .map((sec) => {
          const items = list.filter((b) => b.sectionKey === sec.key);
          if (!items.length) return '';
          return `
            <div class="card-section">
              <div class="section-divider">
                <div class="section-divider-left">
                  <span class="section-bar ${sec.barClass}" aria-hidden="true"></span>
                  <h2 class="section-title">${sec.title}</h2>
                </div>
                <span class="section-meta">${items.length} ${items.length === 1 ? 'BOUT' : 'BOUTS'} · ${sec.meta}</span>
              </div>
              <div class="bout-list">
                ${items.map((b) => renderBoutStrip(b, null)).join('')}
              </div>
            </div>
          `;
        })
        .join('');
    } else {
      const sortLabels = {
        edge: 'RANKED BY BIGGEST MID-PRICE EDGE (+¢)',
        conviction: 'RANKED BY HIGHEST MODEL CONVICTION (%)',
        confidence: 'RANKED BY SIGNAL CONFIDENCE SCORE',
      };
      slateEl.innerHTML = `
        <div class="card-section">
          <div class="section-divider">
            <div class="section-divider-left">
              <span class="section-bar section-bar--prelim" aria-hidden="true"></span>
              <h2 class="section-title">${sortLabels[state.sort]}</h2>
            </div>
            <span class="section-meta">${list.length} BOUTS RANKED #1–#${list.length}</span>
          </div>
          <div class="bout-list">
            ${list.map((b, i) => renderBoutStrip(b, i + 1)).join('')}
          </div>
        </div>
      `;
    }
  }

  // =========================================================================
  // RENDER: TABBED FULL-VIEWPORT FIGHT TAPE MODAL
  // =========================================================================
  function openModal(boutId, tab = 'overview') {
    const bout = ALL_BOUTS.find((b) => b.id === boutId);
    if (!bout) return;
    state.modalBoutId = boutId;
    state.modalTab = tab;

    renderModalHeader(bout);
    renderModalTabs();
    renderModalBody(bout);

    const dialog = document.getElementById('tape-modal');
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  function closeModal() {
    const dialog = document.getElementById('tape-modal');
    if (dialog.open) dialog.close();
    state.modalBoutId = null;
  }

  function renderModalHeader(bout) {
    const c = bout.calc;
    const a = bout.fighterA;
    const b = bout.fighterB;

    const badges = [];
    if (c.isFinal) {
      badges.push(
        `<span class="badge ${c.pickWon ? 'badge--hit' : 'badge--miss'}">FINAL: ${esc(c.resultSummary)}</span>`
      );
    } else if (c.isNonDecisiveFinal) {
      badges.push(`<span class="badge badge--muted">FINAL: ${esc(c.resultSummary)}</span>`);
    }
    if (c.isGenieLock) badges.push('<span class="badge badge--lock">✦ GENIE LOCK</span>');
    if (c.isValuePlay) badges.push(`<span class="badge badge--value">${esc(c.valueTag)} · ${esc(c.bestFighter.code)} ${fmtSignedEdge(c.bestEdge)}</span>`);
    if (c.isTaxedFav) badges.push('<span class="badge badge--taxed">TAXED FAV</span>');
    if (c.isLowSample) badges.push(`<span class="badge badge--sample">Low sample (${esc(c.lowSampleReasons.join(' / '))})</span>`);

    const headerEl = document.getElementById('modal-header');
    headerEl.innerHTML = `
      <div class="modal-top-bar">
        <div class="modal-meta-line">
          <span>${esc(bout.eventShort)} · ${esc((bout.cardSlot || 'Bout').toUpperCase())}</span>
          <span>·</span>
          <span>${esc((bout.weightClass || 'MMA').toUpperCase())} (${bout.rounds} RDS)</span>
          ${badges.join('')}
        </div>
        <button type="button" class="modal-close" id="modal-close-btn" aria-label="Close Fight Tape">×</button>
      </div>
      <div class="modal-matchup-row">
        <div class="modal-fighter">
          <span class="corner-label"><span class="corner-dot corner-dot--red"></span> RED CORNER · ${esc(a.code)}</span>
          <h2 class="modal-fighter-name" id="modal-bout-title">${esc(a.name)}</h2>
          <div class="modal-fighter-sub">${esc(a.record || '—')} · ${esc(a.height || '—')} · ${esc(a.reach || '—')} reach · ${esc(a.stance || 'MMA')}</div>
        </div>
        <div class="modal-center-prob">
          <span style="color:var(--red)">${fmtPct(bout.probA)}</span>
          <span class="modal-prob-sep">VS</span>
          <span style="color:var(--blue)">${fmtPct(bout.probB)}</span>
        </div>
        <div class="modal-fighter modal-fighter--blue">
          <span class="corner-label">${esc(b.code)} · BLUE CORNER <span class="corner-dot corner-dot--blue"></span></span>
          <div class="modal-fighter-name">${esc(b.name)}</div>
          <div class="modal-fighter-sub">${esc(b.record || '—')} · ${esc(b.height || '—')} · ${esc(b.reach || '—')} reach · ${esc(b.stance || 'MMA')}</div>
        </div>
      </div>
    `;
  }

  function renderModalTabs() {
    document.querySelectorAll('#modal-tabs .modal-tab').forEach((btn) => {
      const active = btn.dataset.tab === state.modalTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function renderModalBody(bout) {
    const bodyEl = document.getElementById('modal-body');
    if (state.modalTab === 'overview') {
      bodyEl.innerHTML = renderTabOverview(bout);
    } else if (state.modalTab === 'markets') {
      bodyEl.innerHTML = renderTabMarkets(bout);
    } else if (state.modalTab === 'tape') {
      bodyEl.innerHTML = renderTabTaleOfTape(bout);
    } else {
      bodyEl.innerHTML = renderTabRecentForm(bout);
    }
    bodyEl.scrollTop = 0;
  }

  function renderTabOverview(bout) {
    const c = bout.calc;
    const g = c.gates;
    const a = bout.fighterA;
    const b = bout.fighterB;

    const gateStatusLabel = c.isGenieLock
      ? '<span class="badge badge--lock">✦ GENIE LOCK QUALIFIED</span>'
      : c.isTaxedFav
      ? '<span class="badge badge--taxed">TAXED FAV (FAILS PRICE GATE)</span>'
      : c.isValuePlay
      ? `<span class="badge badge--value">${esc(c.valueTag)} PLAY</span>`
      : '<span class="badge badge--muted">NO LOCK · PASS</span>';

    return `
      <div class="modal-section">
        <div class="modal-grid-2">
          <div class="modal-card">
            <h3 class="modal-section-title">
              <span>Outcome Path &amp; Pace</span>
              <span class="mono" style="font-size:0.74rem;color:var(--amber);">Exp ${fmtNum(bout.expectedRounds, 1)} Rds · ${bout.finishProb}% Finish</span>
            </h3>
            <div class="method-row">
              <span>KO / TKO</span>
              <div class="method-track"><div class="method-fill method-fill--ko" style="width:${bout.methods.ko}%"></div></div>
              <span class="text-right">${bout.methods.ko}%</span>
            </div>
            <div class="method-row">
              <span>Submission</span>
              <div class="method-track"><div class="method-fill method-fill--sub" style="width:${bout.methods.sub}%"></div></div>
              <span class="text-right">${bout.methods.sub}%</span>
            </div>
            <div class="method-row">
              <span>Decision</span>
              <div class="method-track"><div class="method-fill method-fill--dec" style="width:${bout.methods.dec}%"></div></div>
              <span class="text-right">${bout.methods.dec}%</span>
            </div>

            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
              <div class="hero-tile-label" style="margin-bottom:8px;">UFC Model v1 Fair Line vs. Live Mid (${esc(a.code)} vs ${esc(b.code)})</div>
              <div style="margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:0.74rem;margin-bottom:4px;">
                  <span>${esc(a.code)} <strong>${fmtPct(bout.probA)}</strong> (${probToAmericanOdds(bout.probA)})</span>
                  <span style="color:var(--amber);">${c.hasMarket ? `Live Mid ${fmtCents(c.midA)}` : 'Mid Pending'}</span>
                  <span>${esc(b.code)} <strong>${fmtPct(bout.probB)}</strong> (${probToAmericanOdds(bout.probB)})</span>
                </div>
                <div class="strip-bar-track" style="height:8px;">
                  <div class="strip-bar-red" style="width:${isNum(bout.probA) ? bout.probA : 50}%"></div>
                  <div class="strip-bar-blue" style="width:${isNum(bout.probB) ? bout.probB : 50}%"></div>
                  ${c.hasMarket ? `<div class="strip-bar-tick" style="left:${c.midA}%"></div>` : ''}
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:0.73rem;color:var(--text-muted);">
                <span>Signal Confidence: <strong style="color:var(--text);">${c.confidenceScore}/100</strong></span>
                <span>Stability: <strong style="color:var(--text);">${esc(c.stabilityLabel)}</strong></span>
                <span>Profile: <strong style="color:var(--text);">${esc(c.convictionLabel)}</strong></span>
              </div>
            </div>
          </div>

          <div class="modal-card">
            <h3 class="modal-section-title">
              <span>✦ Genie Lock Criteria</span>
              ${gateStatusLabel}
            </h3>
            <div class="gate-list">
              <div class="gate-item">
                <span><strong>Direction:</strong> Unified Directional Signal (${esc(c.pickFighter.code)})</span>
                <span class="gate-status ${g.direction ? 'gate-status--pass' : 'gate-status--fail'}">${g.direction ? 'PASS' : 'FAIL'}</span>
              </div>
              <div class="gate-item">
                <span><strong>Conviction:</strong> High-Conviction Fair Probability (≥65%)</span>
                <span class="gate-status ${g.conviction ? 'gate-status--pass' : 'gate-status--fail'}">${g.conviction ? 'PASS' : 'FAIL'} · ${fmtPct(c.pickProb)}</span>
              </div>
              <div class="gate-item">
                <span><strong>Stability:</strong> Low Pre-Fight Dispersion</span>
                <span class="gate-status ${g.stability ? 'gate-status--pass' : 'gate-status--fail'}">${g.stability ? 'PASS' : 'FAIL'} · ${esc(c.stabilityLabel)}</span>
              </div>
              <div class="gate-item">
                <span><strong>Price Gate:</strong> Mid Edge ≥+2.0¢ (${esc(c.pickFighter.code)} vs Mid)</span>
                <span class="gate-status ${g.midEdge ? 'gate-status--pass' : 'gate-status--fail'}">${g.midEdge ? 'PASS' : 'FAIL'} · ${fmtSignedEdge(c.pickMidEdge)}</span>
              </div>
            </div>
            <p style="margin:11px 0 0;font-size:0.76rem;color:var(--text-muted);">
              ${c.isTaxedFav
                ? `UFC Model v1 carries strong conviction on ${esc(c.pickFighter.name)}, but live market mid (${fmtCents(c.pickMid)}) already taxes the price (${fmtSignedEdge(c.pickMidEdge)}).`
                : c.isValuePlay
                ? `Both-sides pricing scanner flags ${esc(c.bestFighter.name)} at ${fmtSignedEdge(c.bestEdge)} vs live mid (${fmtCents(c.bestMid)}) with confirmed signal alignment.`
                : `Model pick: ${esc(c.pickFighter.name)} (${fmtPct(c.pickProb)}) vs live mid ${fmtCents(c.pickMid)} (${fmtSignedEdge(c.pickMidEdge)}).`}
            </p>
          </div>
        </div>
      </div>

      <div class="modal-section">
        <h3 class="modal-section-title">
          <span>Genie Cage Research Note</span>
          <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">UFC Model · Alpha</span>
        </h3>
        <article class="oracle-card">
          <div class="oracle-head">
            <span class="oracle-name">GENIE LABS · MATCHUP SYNTHESIS</span>
            <span class="oracle-prob">${esc(c.pickFighter.code)} ${fmtPct(c.pickProb)} (${probToAmericanOdds(c.pickProb)})</span>
          </div>
          <div class="oracle-meta">KO ${bout.methods.ko}% · SUB ${bout.methods.sub}% · DEC ${bout.methods.dec}% · Exp ${fmtNum(bout.expectedRounds, 1)} Rds · Confidence ${c.confidenceScore}/100</div>
          <p class="oracle-text">${esc(bout.scoutingNote)}</p>
        </article>
      </div>
    `;
  }

  function renderTabMarkets(bout) {
    const c = bout.calc;
    const a = bout.fighterA;
    const b = bout.fighterB;
    const mkt = bout.market || {};
    const poly = mkt.polymarket || null;
    const kal = mkt.kalshi || null;

    const execSnapshots = [c.execBest];
    if (c.execPick.side !== c.execBest.side) {
      execSnapshots.push(c.execPick);
    }

    return `
      ${c.isValuePlay ? `
        <div class="value-callout">
          <div>
            <h3 class="value-callout-title">${esc(c.valueTag)} · ${esc(c.bestFighter.name)} (${esc(c.bestFighter.code)})</h3>
            <p class="value-callout-desc">
              Genie Fair <strong>${fmtPct(c.bestFair)}</strong> (${probToAmericanOdds(c.bestFair)}) vs Live Mid <strong>${fmtCents(c.bestMid)}</strong> ·
              High-confidence market dislocation confirmed by UFC Model (Confidence ${c.confidenceScore}/100).
              ${c.isLowSample ? `<strong style="color:var(--danger);"> Caution: Low sample (${esc(c.lowSampleReasons.join(' / '))}).</strong>` : ''}
            </p>
          </div>
          <div class="value-callout-edge">${fmtSignedEdge(c.bestEdge)}</div>
        </div>
      ` : ''}

      <div class="modal-section">
        <h3 class="modal-section-title">
          <span>Fair Line vs. Live Markets (Both Sides)</span>
          <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">Mid-Price Edge = Genie Fair % − Live Mid</span>
        </h3>
        <div class="panel" style="margin-bottom:0;">
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Corner / Fighter</th>
                  <th class="text-right">Genie Fair</th>
                  <th class="text-right">Fair Odds</th>
                  <th class="text-right">Polymarket Mid</th>
                  <th class="text-right">Kalshi Mid</th>
                  <th class="text-right">Live Mid</th>
                  <th class="text-right">Mid-Price Edge</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <span class="corner-dot corner-dot--red" style="margin-right:6px;"></span>
                    <strong>${esc(a.name)}</strong> <span class="text-muted">(${esc(a.code)})</span>
                    ${c.isValuePlay && c.bestSide === 'A' ? '<span class="badge badge--value-soft" style="margin-left:6px;">VALUE</span>' : ''}
                  </td>
                  <td class="text-right"><strong>${fmtPct(bout.probA)}</strong></td>
                  <td class="text-right mono">${probToAmericanOdds(bout.probA)}</td>
                  <td class="text-right mono">${poly ? `${fmtCents(poly.probA)} <span class="text-muted">(${poly.bidA ?? '—'}/${poly.askA ?? '—'})</span>` : 'n/a'}</td>
                  <td class="text-right mono">${kal ? `${fmtCents(kal.probA)} <span class="text-muted">(${kal.bidA ?? '—'}/${kal.askA ?? '—'})</span>` : 'n/a'}</td>
                  <td class="text-right mono"><strong>${fmtCents(c.midA)}</strong></td>
                  <td class="text-right mono ${c.isValuePlay && c.bestSide === 'A' ? 'text-teal' : ''}">${fmtSignedEdge(c.midEdgeA)}</td>
                </tr>
                <tr>
                  <td>
                    <span class="corner-dot corner-dot--blue" style="margin-right:6px;"></span>
                    <strong>${esc(b.name)}</strong> <span class="text-muted">(${esc(b.code)})</span>
                    ${c.isValuePlay && c.bestSide === 'B' ? '<span class="badge badge--value-soft" style="margin-left:6px;">VALUE</span>' : ''}
                  </td>
                  <td class="text-right"><strong>${fmtPct(bout.probB)}</strong></td>
                  <td class="text-right mono">${probToAmericanOdds(bout.probB)}</td>
                  <td class="text-right mono">${poly ? `${fmtCents(poly.probB)} <span class="text-muted">(${poly.bidB ?? '—'}/${poly.askB ?? '—'})</span>` : 'n/a'}</td>
                  <td class="text-right mono">${kal ? `${fmtCents(kal.probB)} <span class="text-muted">(${kal.bidB ?? '—'}/${kal.askB ?? '—'})</span>` : 'n/a'}</td>
                  <td class="text-right mono"><strong>${fmtCents(c.midB)}</strong></td>
                  <td class="text-right mono ${c.isValuePlay && c.bestSide === 'B' ? 'text-teal' : ''}">${fmtSignedEdge(c.midEdgeB)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-family:var(--font-mono);font-size:0.72rem;color:var(--text-muted);">
          <span>Polymarket Vol: <strong>${poly ? fmtUsd(poly.volumeUsd) : 'n/a'}</strong></span>
          <span>Kalshi Vol: <strong>${kal ? fmtUsd(kal.volumeUsd) : 'n/a'}</strong></span>
          ${kal && kal.eventTicker ? `<span>Kalshi Ticker: <strong>${esc(kal.eventTicker)}</strong></span>` : ''}
        </div>
      </div>

      <div class="modal-section">
        <h3 class="modal-section-title">
          <span>Execution Snapshot (Secondary)</span>
          <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">Best Ask · Venue · Est. Taker Fee</span>
        </h3>
        <div class="exec-grid">
          ${execSnapshots.map((ex, idx) => `
            <div class="exec-box">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <strong>${esc(ex.fighter.name)} (${esc(ex.fighter.code)})</strong>
                <span class="badge ${idx === 0 && c.isValuePlay ? 'badge--value-soft' : 'badge--muted'}">
                  ${ex.side === c.bestSide && c.isValuePlay ? 'VALUE SIDE' : ex.side === c.pickSide ? 'MODEL PICK' : 'BEST EDGE SIDE'}
                </span>
              </div>
              <div class="exec-kv"><span class="text-muted">Best Venue</span><strong class="mono">${esc(ex.venue)}</strong></div>
              <div class="exec-kv"><span class="text-muted">Best Executable Ask</span><strong class="mono">${fmtCents(ex.bestAsk, 0)}</strong></div>
              <div class="exec-kv"><span class="text-muted">Est. Taker Fee</span><strong class="mono">${isNum(ex.feeCents) ? `${ex.feeCents.toFixed(2)}¢` : 'n/a'}</strong></div>
              <div class="exec-kv"><span class="text-muted">Effective Ask (Ask + Fee)</span><strong class="mono">${fmtCents(ex.effectiveAsk)}</strong></div>
              <div class="exec-kv"><span class="text-muted">Top-of-Book Liquidity</span><strong class="mono">${fmtUsd(ex.topAskUsd)}</strong></div>
              <div class="exec-kv">
                <span class="text-muted">Net Edge vs Effective Ask</span>
                <strong class="mono ${isNum(ex.netAskEdge) && ex.netAskEdge > 0 ? 'text-teal' : ''}">${fmtSignedEdge(ex.netAskEdge)}</strong>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderTapeRows(rows) {
    return rows.map((r) => {
      const aNum = isNum(r.aRaw);
      const bNum = isNum(r.bRaw);
      const maxVal = Math.max(aNum ? r.aRaw : 0, bNum ? r.bRaw : 0, r.floor || 1);
      const aPct = aNum ? Math.min(100, Math.max(0, (r.aRaw / maxVal) * 100)) : 0;
      const bPct = bNum ? Math.min(100, Math.max(0, (r.bRaw / maxVal) * 100)) : 0;

      let aWin = false;
      let bWin = false;
      if (aNum && bNum && r.aRaw !== r.bRaw && r.prefer !== 'none') {
        if (r.prefer === 'low') {
          aWin = r.aRaw < r.bRaw;
          bWin = r.bRaw < r.aRaw;
        } else {
          aWin = r.aRaw > r.bRaw;
          bWin = r.bRaw > r.aRaw;
        }
      }

      return `
        <div class="tape-row">
          <div class="tape-val-a ${aWin ? 'tape-val-win' : ''}">${esc(r.aText)}</div>
          <div class="tape-bar-wrap tape-bar-wrap--left"><div class="tape-fill-a" style="width:${aPct}%"></div></div>
          <div class="tape-metric">${esc(r.label)}</div>
          <div class="tape-bar-wrap"><div class="tape-fill-b" style="width:${bPct}%"></div></div>
          <div class="tape-val-b ${bWin ? 'tape-val-win' : ''}">${esc(r.bText)}</div>
        </div>
      `;
    }).join('');
  }

  function renderTabTaleOfTape(bout) {
    const a = bout.fighterA;
    const b = bout.fighterB;
    const r3a = a.recent3 || {};
    const r3b = b.recent3 || {};

    const strikingRows = [
      { label: 'SLpM (Landed)', aRaw: a.slpm, bRaw: b.slpm, aText: fmtNum(a.slpm, 2), bText: fmtNum(b.slpm, 2), prefer: 'high' },
      { label: 'SApM (Absorbed)', aRaw: a.sapm, bRaw: b.sapm, aText: fmtNum(a.sapm, 2), bText: fmtNum(b.sapm, 2), prefer: 'low' },
      { label: 'Strike Acc', aRaw: a.strAcc, bRaw: b.strAcc, aText: fmtPct(a.strAcc), bText: fmtPct(b.strAcc), prefer: 'high', floor: 100 },
      { label: 'Strike Def', aRaw: a.strDef, bRaw: b.strDef, aText: fmtPct(a.strDef), bText: fmtPct(b.strDef), prefer: 'high', floor: 100 },
      { label: 'KD / 15 min', aRaw: a.kd15, bRaw: b.kd15, aText: fmtNum(a.kd15, 2), bText: fmtNum(b.kd15, 2), prefer: 'high' },
      { label: 'KD Abs / 15m', aRaw: a.kdAbs15, bRaw: b.kdAbs15, aText: fmtNum(a.kdAbs15, 2), bText: fmtNum(b.kdAbs15, 2), prefer: 'low' },
      { label: 'Distance %', aRaw: a.distShare, bRaw: b.distShare, aText: fmtPct(a.distShare), bText: fmtPct(b.distShare), prefer: 'none', floor: 100 },
      { label: 'Head Target %', aRaw: a.headShare, bRaw: b.headShare, aText: fmtPct(a.headShare), bText: fmtPct(b.headShare), prefer: 'none', floor: 100 },
    ];

    const grapplingRows = [
      { label: 'TD / 15 min', aRaw: a.td15, bRaw: b.td15, aText: fmtNum(a.td15, 2), bText: fmtNum(b.td15, 2), prefer: 'high' },
      {
        label: 'TD Accuracy',
        aRaw: a.tdAcc,
        bRaw: b.tdAcc,
        aText: fmtStatOrZeroAtt(a.tdAcc, a.telemetryMeta?.tdAttempts),
        bText: fmtStatOrZeroAtt(b.tdAcc, b.telemetryMeta?.tdAttempts),
        prefer: 'high',
        floor: 100,
      },
      {
        label: 'TD Defense',
        aRaw: a.tdDef,
        bRaw: b.tdDef,
        aText: fmtStatOrZeroAtt(a.tdDef, a.telemetryMeta?.oppTdAttemptsFaced),
        bText: fmtStatOrZeroAtt(b.tdDef, b.telemetryMeta?.oppTdAttemptsFaced),
        prefer: 'high',
        floor: 100,
      },
      { label: 'Control %', aRaw: a.ctrlPct, bRaw: b.ctrlPct, aText: fmtPct(a.ctrlPct), bText: fmtPct(b.ctrlPct), prefer: 'high', floor: 100 },
      { label: 'Ctrl Abs %', aRaw: a.ctrlAbsPct, bRaw: b.ctrlAbsPct, aText: fmtPct(a.ctrlAbsPct), bText: fmtPct(b.ctrlAbsPct), prefer: 'low', floor: 100 },
      { label: 'Sub Att / 15m', aRaw: a.sub15, bRaw: b.sub15, aText: fmtNum(a.sub15, 2), bText: fmtNum(b.sub15, 2), prefer: 'high' },
      { label: 'Ground Str %', aRaw: a.groundShare, bRaw: b.groundShare, aText: fmtPct(a.groundShare), bText: fmtPct(b.groundShare), prefer: 'none', floor: 100 },
    ];

    const rollingRows = [
      { label: 'L3 SLpM', aRaw: r3a.slpm, bRaw: r3b.slpm, aText: fmtNum(r3a.slpm, 2), bText: fmtNum(r3b.slpm, 2), prefer: 'high' },
      { label: 'L3 SApM', aRaw: r3a.sapm, bRaw: r3b.sapm, aText: fmtNum(r3a.sapm, 2), bText: fmtNum(r3b.sapm, 2), prefer: 'low' },
      { label: 'L3 Control %', aRaw: r3a.ctrlPct, bRaw: r3b.ctrlPct, aText: fmtPct(r3a.ctrlPct), bText: fmtPct(r3b.ctrlPct), prefer: 'high', floor: 100 },
      { label: 'L3 TD / 15m', aRaw: r3a.td15, bRaw: r3b.td15, aText: fmtNum(r3a.td15, 2), bText: fmtNum(r3b.td15, 2), prefer: 'high' },
    ];

    return `
      <div class="modal-section">
        <div class="modal-card">
          <h3 class="modal-section-title">
            <span>Career Striking</span>
            <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">${esc(a.code)} (Red) vs ${esc(b.code)} (Blue)</span>
          </h3>
          ${renderTapeRows(strikingRows)}
        </div>
      </div>

      <div class="modal-section">
        <div class="modal-card">
          <h3 class="modal-section-title">
            <span>Grappling &amp; Octagon Control</span>
            <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">Div Avg SLpM ${fmtNum(bout.divAvgSlpm, 2)} · Dist ${bout.divAvgDistance}%</span>
          </h3>
          ${renderTapeRows(grapplingRows)}
        </div>
      </div>

      <div class="modal-section">
        <div class="modal-card">
          <h3 class="modal-section-title">
            <span>Rolling Last-3 Form Telemetry</span>
            <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">${esc(a.code)} (${r3a.bouts ?? 0}b / ${fmtNum(r3a.mins, 1)}m) vs ${esc(b.code)} (${r3b.bouts ?? 0}b / ${fmtNum(r3b.mins, 1)}m)</span>
          </h3>
          ${renderTapeRows(rollingRows)}
        </div>
      </div>
    `;
  }

  function renderLast5Row(fighter, cornerClass, isLowSample) {
    const slotLabels = ['F-5', 'F-4', 'F-3', 'F-2', 'LAST'];
    const raw = Array.isArray(fighter.recentForm) ? fighter.recentForm.slice(-5) : [];
    const padCount = Math.max(0, 5 - raw.length);
    const aligned = new Array(padCount).fill(null).concat(raw);

    const mins = fighter.telemetryMeta?.trackedFightMinutes ?? 0;

    return `
      <div class="form-fighter-block">
        <div class="form-fighter-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="corner-dot ${cornerClass}"></span>
            <strong>${esc(fighter.name)}</strong>
            <span class="mono text-muted" style="font-size:0.74rem;">(${esc(fighter.record)} · ${fighter.ufcBouts} UFC · ${mins}m tracked)</span>
            ${isLowSample ? '<span class="badge badge--sample">Low sample</span>' : ''}
          </div>
          <span class="mono text-muted" style="font-size:0.71rem;">Showing ${raw.length} tracked bout${raw.length === 1 ? '' : 's'} (right-aligned to LAST)</span>
        </div>
        <div class="form-grid-5">
          ${aligned.map((item, idx) => {
            if (!item) {
              return `
                <div class="form-slot is-empty">
                  <div class="form-slot-col"><span>${slotLabels[idx]}</span><span>—</span></div>
                  <div class="mono text-muted" style="font-size:1.1rem;text-align:center;">—</div>
                  <div class="form-detail">No prior UFC/DWCS log</div>
                </div>
              `;
            }
            const isWin = item.outcome === 'W';
            const strDiffStr = isNum(item.strDiff) ? `${item.strDiff >= 0 ? '+' : ''}${item.strDiff.toFixed(1)} str/m` : 'n/a';
            const ctrlStr = isNum(item.ctrl) ? `${item.ctrl >= 0 ? '+' : ''}${item.ctrl}% ctrl` : 'n/a';
            return `
              <div class="form-slot ${isWin ? 'is-win' : 'is-loss'}">
                <div class="form-slot-col">
                  <span>${slotLabels[idx]}</span>
                  <span>R${item.round} ${esc(item.time)}</span>
                </div>
                <div class="form-res ${isWin ? 'form-res--w' : 'form-res--l'}">${esc(item.res)}</div>
                <div class="form-opp" title="${esc(item.oppName)}">vs ${esc(item.oppName)}</div>
                <div class="form-detail">${esc(item.event || (item.isDwcs ? 'DWCS' : 'UFC'))} · ${esc((item.date || '').slice(0, 7))}</div>
                <div class="form-detail">${strDiffStr} · ${ctrlStr}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderFighterVitalsCard(f, cornerClass, label, isLowSample) {
    const tm = f.telemetryMeta || {};
    return `
      <div class="exec-box">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
          <span style="display:inline-flex;align-items:center;gap:7px;">
            <span class="corner-dot ${cornerClass}"></span>
            <strong>${esc(f.name)}</strong>
          </span>
          <span class="mono text-muted" style="font-size:0.7rem;">${label}</span>
        </div>
        <div class="exec-kv"><span class="text-muted">Age / Country</span><strong class="mono">${f.age ?? 'n/a'} · ${esc(f.country || '—')}</strong></div>
        <div class="exec-kv"><span class="text-muted">Height / Reach</span><strong class="mono">${esc(f.height || '—')} / ${esc(f.reach || '—')}</strong></div>
        <div class="exec-kv"><span class="text-muted">Fight Weight / Stance</span><strong class="mono">${esc(f.displayWeight || '—')} · ${esc(f.stance || '—')}</strong></div>
        <div class="exec-kv"><span class="text-muted">Style / Camp</span><strong>${esc(f.fightingStyle || 'MMA')} · ${esc(f.camp || '—')}</strong></div>
        <div class="exec-kv"><span class="text-muted">UFC / DWCS Bouts</span><strong class="mono">${f.ufcBouts ?? 0} UFC · ${f.dwcsBouts ?? 0} DWCS</strong></div>
        <div class="exec-kv">
          <span class="text-muted">Tracked Octagon Mins</span>
          <strong class="mono" style="${isLowSample ? 'color:var(--danger);' : ''}">${isNum(tm.trackedFightMinutes) ? `${tm.trackedFightMinutes} min` : 'n/a'}${isLowSample ? ' (Low sample)' : ''}</strong>
        </div>
        <div class="exec-kv">
          <span class="text-muted">Career Losses (KO/SUB/DEC)</span>
          <strong class="mono">${tm.koLosses ?? 0} / ${tm.subLosses ?? 0} / ${tm.decLosses ?? 0}</strong>
        </div>
      </div>
    `;
  }

  function renderTabRecentForm(bout) {
    const a = bout.fighterA;
    const b = bout.fighterB;
    return `
      <div class="modal-section">
        <h3 class="modal-section-title">
          <span>Last-5 Fight Log Matrix</span>
          <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">Chronological · Right-Aligned to Most Recent</span>
        </h3>
        ${renderLast5Row(a, 'corner-dot--red', bout.calc.lowSampleA)}
        ${renderLast5Row(b, 'corner-dot--blue', bout.calc.lowSampleB)}
      </div>

      <div class="modal-section">
        <h3 class="modal-section-title">
          <span>Fight-Week Vitals &amp; Career Durability</span>
          <span class="mono" style="font-size:0.72rem;color:var(--text-muted);">${esc(bout.venue)}</span>
        </h3>
        <div class="vitals-grid">
          ${renderFighterVitalsCard(a, 'corner-dot--red', 'RED CORNER', bout.calc.lowSampleA)}
          ${renderFighterVitalsCard(b, 'corner-dot--blue', 'BLUE CORNER', bout.calc.lowSampleB)}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // RENDER: VIEW 2 — STRATEGY LEDGER (Dynamic Multi-Card Graded & Queued)
  // =========================================================================
  function summarizeTrack(bouts, { wonFn, pnlFn, clvFn, brierFn }) {
    let wins = 0;
    let losses = 0;
    let pnlSum = 0;
    let pnlCount = 0;
    let clvSum = 0;
    let clvCount = 0;
    let brierSum = 0;
    let brierCount = 0;

    for (const b of bouts) {
      const won = wonFn(b);
      if (typeof won !== 'boolean') continue;
      if (won) wins += 1;
      else losses += 1;

      const pnl = pnlFn ? pnlFn(b) : null;
      if (isNum(pnl)) {
        pnlSum += pnl;
        pnlCount += 1;
      }
      const clv = clvFn ? clvFn(b) : null;
      if (isNum(clv)) {
        clvSum += clv;
        clvCount += 1;
      }
      const brier = brierFn ? brierFn(b) : null;
      if (isNum(brier)) {
        brierSum += brier;
        brierCount += 1;
      }
    }

    const total = wins + losses;
    const winPct = total > 0 ? +((wins / total) * 100).toFixed(1) : null;
    const roiPct = pnlCount > 0 ? +((pnlSum / (pnlCount * 100)) * 100).toFixed(1) : null;
    const avgClv = clvCount > 0 ? +(clvSum / clvCount).toFixed(1) : null;
    const avgBrier = brierCount > 0 ? +(brierSum / brierCount).toFixed(4) : null;

    return {
      wins,
      losses,
      total,
      recordStr: `${wins}–${losses}`,
      winPct,
      pnlSum: pnlCount > 0 ? +pnlSum.toFixed(2) : null,
      roiPct,
      avgClv,
      avgBrier,
    };
  }

  function fmtRoiBadge(stats, fallback = 'Pending') {
    if (stats.total === 0 || !isNum(stats.roiPct)) return fallback;
    const sign = stats.roiPct > 0 ? '+' : '';
    return `${sign}${stats.roiPct.toFixed(1)}% ROI`;
  }

  function renderLedger() {
    const ev = getActiveEvent();
    const scoredAll = ALL_BOUTS.filter((b) => !b.calc.isAwaiting);
    const gradedBouts = scoredAll.filter((b) => b.calc.isFinal);
    const completedBouts = scoredAll.filter((b) => b.calc.isFinal || b.calc.isNonDecisiveFinal);
    const queuedBouts = scoredAll.filter((b) => !b.calc.isFinal && !b.calc.isNonDecisiveFinal);

    const queuedValuePlays = queuedBouts.filter((b) => b.calc.isValuePlay);
    const queuedAllDogs = queuedValuePlays.length > 0 && queuedValuePlays.every((b) => b.calc.bestIsDog);
    const queuedGenieLocks = queuedBouts.filter((b) => b.calc.isGenieLock);
    const allTaxedFavs = scoredAll.filter((b) => b.calc.isTaxedFav);

    const gradedValuePlays = gradedBouts.filter((b) => b.calc.isValuePlay);
    const gradedGenieLocks = gradedBouts.filter((b) => b.calc.isGenieLock);
    const gradedMarketBouts = gradedBouts.filter((b) => typeof b.calc.marketWon === 'boolean');

    const valStats = summarizeTrack(gradedValuePlays, {
      wonFn: (b) => b.calc.valueWon,
      pnlFn: (b) => b.calc.simPnlValue,
      clvFn: (b) => b.calc.valueClv,
    });
    const lockStats = summarizeTrack(gradedGenieLocks, {
      wonFn: (b) => b.calc.pickWon,
      pnlFn: (b) => b.calc.simPnlPick,
      clvFn: (b) => b.calc.pickClv,
    });
    const modelStats = summarizeTrack(gradedBouts, {
      wonFn: (b) => b.calc.pickWon,
      pnlFn: (b) => b.calc.simPnlPick,
      clvFn: (b) => b.calc.pickClv,
      brierFn: (b) => b.calc.brier,
    });
    const mktStats = summarizeTrack(gradedMarketBouts, {
      wonFn: (b) => b.calc.marketWon,
      brierFn: (b) => b.calc.marketBrier,
    });

    const activeValuePool = queuedValuePlays.length > 0 ? queuedValuePlays : scoredAll.filter((b) => b.calc.isValuePlay);
    const avgValueEdge = activeValuePool.length
      ? activeValuePool.reduce((acc, b) => acc + (b.calc.bestEdge || 0), 0) / activeValuePool.length
      : 0;
    const avgPickConf = scoredAll.length
      ? scoredAll.reduce((acc, b) => acc + (b.calc.pickProb || 50), 0) / scoredAll.length
      : 0;

    const valDiagParts = [];
    if (activeValuePool.length > 0) valDiagParts.push(`Avg Edge +${avgValueEdge.toFixed(1)}¢`);
    if (isNum(valStats.avgClv)) valDiagParts.push(`CLV ${fmtSignedEdge(valStats.avgClv)}`);
    if (isNum(valStats.pnlSum)) valDiagParts.push(`Net ${fmtSignedUsd(valStats.pnlSum)}`);

    const modelDiagParts = [];
    if (isNum(modelStats.avgBrier)) modelDiagParts.push(`Brier ${modelStats.avgBrier.toFixed(4)}`);
    else modelDiagParts.push(`Avg Fair Pick ${avgPickConf.toFixed(1)}%`);
    if (isNum(modelStats.avgClv)) modelDiagParts.push(`CLV ${fmtSignedEdge(modelStats.avgClv)}`);

    const mktDiag = isNum(mktStats.avgBrier)
      ? `Brier ${mktStats.avgBrier.toFixed(4)} · Vig-Free Mid`
      : 'Closing Line Benchmark';

    const leaderboard = [
      {
        name: queuedAllDogs || queuedValuePlays.length === 0 ? '✦ Value Dogs (≥+7¢ mid)' : '✦ Value Plays (≥+7¢ mid)',
        tag: 'Confirmed Dislocations · Both Sides',
        record: valStats.recordStr,
        queued: queuedValuePlays.length,
        avgMetric: valDiagParts.join(' · ') || '≥+7.0¢ Mid-Price Edge',
        roi: fmtRoiBadge(valStats, 'Pending'),
        roiPositive: isNum(valStats.roiPct) && valStats.roiPct > 0,
        highlight: true,
      },
      {
        name: '✦ Genie Locks',
        tag: 'Highest-Conviction +EV Tier',
        record: lockStats.recordStr,
        queued: queuedGenieLocks.length,
        avgMetric: isNum(lockStats.avgClv)
          ? `CLV ${fmtSignedEdge(lockStats.avgClv)} · Net ${fmtSignedUsd(lockStats.pnlSum)}`
          : 'Strict Multi-Gate +EV Filter',
        roi: fmtRoiBadge(lockStats, 'Pending'),
        roiPositive: isNum(lockStats.roiPct) && lockStats.roiPct > 0,
      },
      {
        name: 'GENIE CAGE · UFC Model v1',
        tag: 'Full Pre-Fight Slate (Proprietary)',
        record: modelStats.recordStr,
        queued: queuedBouts.length,
        avgMetric: modelDiagParts.join(' · '),
        roi: fmtRoiBadge(modelStats, 'Pending'),
        roiPositive: isNum(modelStats.roiPct) && modelStats.roiPct > 0,
      },
      {
        name: 'Market Benchmark (Vig-Free)',
        tag: 'Polymarket + Kalshi Live Mid',
        record: mktStats.recordStr,
        queued: queuedBouts.length,
        avgMetric: mktDiag,
        roi: mktStats.total > 0 && isNum(mktStats.winPct) ? `${mktStats.winPct.toFixed(1)}% Acc` : 'Benchmark',
        roiPositive: false,
      },
    ];

    const root = document.getElementById('ledger-root');
    root.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-eyebrow">GENIE LABS · ALPHA TRACKING LEDGER</div>
          <h1 class="view-title">STRATEGY LEDGER</h1>
          <p class="view-desc">Early-stage calibration &amp; paper-tracking ledger starting with UFC 335. Simulated returns account for exchange taker fees on a standardized $100 notional per signal while workflows mature.</p>
        </div>
        <span class="badge badge--value-soft">ALPHA PREVIEW</span>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">UFC Model Record</span>
          <span class="kpi-value">${esc(modelStats.recordStr)}</span>
          <span class="kpi-sub">${modelStats.total > 0 ? `${fmtPct(modelStats.winPct)} win · ${queuedBouts.length} queued` : `${queuedBouts.length} ${esc(ev.shortTitle)} bouts queued`}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">✦ Genie Lock Record</span>
          <span class="kpi-value kpi-value--amber">${esc(lockStats.recordStr)}</span>
          <span class="kpi-sub">${lockStats.total > 0 ? `${fmtRoiBadge(lockStats)} · ${queuedGenieLocks.length} queued` : `${queuedGenieLocks.length} qualified on ${esc(ev.shortTitle)}`}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">${valStats.total > 0 ? '✦ Value Plays Record' : 'Upcoming Value Dogs'}</span>
          <span class="kpi-value kpi-value--teal">${valStats.total > 0 ? esc(valStats.recordStr) : queuedValuePlays.length}</span>
          <span class="kpi-sub">${valStats.total > 0 ? `${fmtRoiBadge(valStats)} · ${queuedValuePlays.length} queued` : `≥+7.0¢ mid edge · avg +${avgValueEdge.toFixed(1)}¢`}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Taxed Favorites Flagged</span>
          <span class="kpi-value kpi-value--taxed">${allTaxedFavs.length}</span>
          <span class="kpi-sub">High conviction, negative mid edge</span>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Strategy Performance Leaderboard</h2>
          <span class="panel-sub">4 TRACKS · ${gradedBouts.length > 0 ? `${gradedBouts.length} GRADED BOUTS (FEE-INCLUSIVE)` : 'ALPHA BASELINE'}</span>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Strategy Track</th>
                <th>Scope</th>
                <th class="text-right">Graded Record</th>
                <th class="text-right">Queued</th>
                <th>Diagnostic</th>
                <th class="text-right">Status / Net ROI</th>
              </tr>
            </thead>
            <tbody>
              ${leaderboard.map((row) => `
                <tr>
                  <td><strong class="${row.highlight ? 'text-teal' : ''}">${esc(row.name)}</strong></td>
                  <td class="mono text-muted" style="font-size:0.75rem;">${esc(row.tag)}</td>
                  <td class="text-right mono"><strong>${esc(row.record)}</strong></td>
                  <td class="text-right mono">${row.queued}</td>
                  <td class="mono" style="font-size:0.76rem;">${esc(row.avgMetric)}</td>
                  <td class="text-right"><span class="badge ${row.roiPositive || row.highlight ? 'badge--value-soft' : 'badge--muted'}">${esc(row.roi)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${completedBouts.length > 0 ? `
        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Official Results &amp; Graded Ledger (${completedBouts.length} Completed Bouts)</h2>
            <span class="panel-sub">FEE-ADJUSTED $100 STAKE · CLICK ANY ROW FOR TAPE</span>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Bout</th>
                  <th>Official Result</th>
                  <th>Model Pick</th>
                  <th>Value Side</th>
                  <th class="text-right">Net P&amp;L</th>
                  <th>Outcome</th>
                  <th class="text-right">Tape</th>
                </tr>
              </thead>
              <tbody>
                ${completedBouts.map((b) => {
                  const c = b.calc;
                  if (c.isNonDecisiveFinal) {
                    return `
                      <tr class="is-clickable" data-open-bout="${esc(b.id)}">
                        <td class="mono text-muted">${esc(b.eventShort)}</td>
                        <td>
                          <strong>${esc(b.fighterA.name)}</strong> vs <strong>${esc(b.fighterB.name)}</strong>
                          <div class="mono text-muted" style="font-size:0.71rem;">${esc(b.cardSlot)} · ${esc(b.weightShort)}</div>
                        </td>
                        <td class="mono"><strong>${esc(c.resultSummary)}</strong></td>
                        <td class="mono">${esc(c.pickFighter.code)} (${fmtPct(c.pickProb)})</td>
                        <td class="mono">${c.isValuePlay ? `<strong class="text-teal">${esc(c.bestFighter.code)} ${fmtSignedEdge(c.bestEdge)}</strong>` : '<span class="text-muted">—</span>'}</td>
                        <td class="text-right mono text-muted">—</td>
                        <td><span class="badge badge--muted">VOID</span></td>
                        <td class="text-right"><button type="button" class="btn-ghost" data-open-bout="${esc(b.id)}">Tape ↗</button></td>
                      </tr>
                    `;
                  }
                  const trackedPnl = c.isValuePlay ? c.simPnlValue : c.simPnlPick;
                  const trackedHit = c.isValuePlay ? c.valueWon : c.pickWon;
                  return `
                    <tr class="is-clickable" data-open-bout="${esc(b.id)}">
                      <td class="mono text-muted">${esc(b.eventShort)}</td>
                      <td>
                        <strong>${esc(b.fighterA.name)}</strong> vs <strong>${esc(b.fighterB.name)}</strong>
                        <div class="mono text-muted" style="font-size:0.71rem;">${esc(b.cardSlot)} · ${esc(b.weightShort)}</div>
                      </td>
                      <td class="mono"><strong>${esc(c.resultSummary)}</strong></td>
                      <td class="mono">${esc(c.pickFighter.code)} (${fmtPct(c.pickProb)})</td>
                      <td class="mono">${c.isValuePlay ? `<strong class="text-teal">${esc(c.bestFighter.code)} ${fmtSignedEdge(c.bestEdge)}</strong>` : '<span class="text-muted">—</span>'}</td>
                      <td class="text-right mono ${isNum(trackedPnl) && trackedPnl > 0 ? 'text-teal' : ''}">${fmtSignedUsd(trackedPnl)}</td>
                      <td><span class="badge ${trackedHit ? 'badge--hit' : 'badge--miss'}">${trackedHit ? '✓ HIT' : '✗ MISS'}</span></td>
                      <td class="text-right"><button type="button" class="btn-ghost" data-open-bout="${esc(b.id)}">Tape ↗</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      ${queuedBouts.length > 0 ? `
        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">${EVENTS.length > 1 ? 'Upcoming Queued Bout Ledger' : `${esc(ev.shortTitle)} Upcoming Bout Ledger`} (${queuedBouts.length} Bouts)</h2>
            <span class="panel-sub">CLICK ANY ROW TO INSPECT FIGHT TAPE</span>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Bout &amp; Slot</th>
                  <th>Model Pick</th>
                  <th class="text-right">Genie Fair</th>
                  <th class="text-right">Pick Mid</th>
                  <th>Best Edge Side</th>
                  <th class="text-right">Mid Edge</th>
                  <th>Signal</th>
                  <th class="text-right">Tape</th>
                </tr>
              </thead>
              <tbody>
                ${queuedBouts.map((b, i) => {
                  const c = b.calc;
                  const sigs = [];
                  if (c.isGenieLock) sigs.push('<span class="badge badge--lock">✦ GENIE LOCK</span>');
                  if (c.isValuePlay) sigs.push(`<span class="badge badge--value">${esc(c.valueTag)}</span>`);
                  if (c.isTaxedFav) sigs.push('<span class="badge badge--taxed">TAXED FAV</span>');
                  if (c.isLowSample) sigs.push('<span class="badge badge--sample">Low sample</span>');
                  if (!sigs.length) sigs.push('<span class="badge badge--muted">NO SIGNAL</span>');

                  return `
                    <tr class="is-clickable" data-open-bout="${esc(b.id)}">
                      <td class="mono text-muted">${i + 1}</td>
                      <td>
                        <strong>${esc(b.fighterA.name)}</strong> vs <strong>${esc(b.fighterB.name)}</strong>
                        <div class="mono text-muted" style="font-size:0.71rem;">${EVENTS.length > 1 ? `${esc(b.eventShort)} · ` : ''}${esc(b.cardSlot)} · ${esc(b.weightShort)} · ${b.rounds}R</div>
                      </td>
                      <td class="mono"><strong>${esc(c.pickFighter.code)}</strong></td>
                      <td class="text-right mono">${fmtPct(c.pickProb)}</td>
                      <td class="text-right mono">${fmtCents(c.pickMid)}</td>
                      <td class="mono">
                        <strong>${esc(c.bestFighter.code)}</strong>
                        <span class="text-muted">(${fmtPct(c.bestFair)} vs ${fmtCents(c.bestMid)})</span>
                      </td>
                      <td class="text-right mono ${c.isValuePlay ? 'text-teal' : ''}">${fmtSignedEdge(c.bestEdge)}</td>
                      <td><div style="display:flex;gap:4px;flex-wrap:wrap;">${sigs.join('')}</div></td>
                      <td class="text-right"><button type="button" class="btn-ghost" data-open-bout="${esc(b.id)}">Tape ↗</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    `;
  }

  // =========================================================================
  // RENDER: VIEW 3 — MODEL SPEC (Overview · Proprietary Engine · Alpha)
  // =========================================================================
  function renderSpec() {
    const root = document.getElementById('spec-root');
    root.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-eyebrow">GENIE LABS · PROPRIETARY QUANT ENGINE</div>
          <h1 class="view-title">GENIE CAGE MODEL SPEC</h1>
          <p class="view-desc">Methodology overview for <strong>Genie Cage</strong> — our proprietary Pro MMA fair-value pricing engine currently in active Alpha development.</p>
        </div>
        <span class="badge badge--value-soft">ALPHA PREVIEW</span>
      </div>

      <div class="spec-grid">
        <article class="spec-card">
          <span class="spec-step">01 · PROPRIETARY ENGINE</span>
          <h3>GENIE LABS → GENIE CAGE → UFC Model</h3>
          <p><strong>UFC Model</strong> is a proprietary quantitative MMA pricing engine developed by <strong>Genie Labs</strong>. Built specifically for UFC bout dynamics, 3- and 5-round pacing, and division-adjusted striking and grappling profiles, it outputs win probabilities, finish paths, and expected fight duration.</p>
          <div class="spec-formula">Engine: Genie Labs Proprietary Quantitative MMA Pricing (Alpha)</div>
        </article>

        <article class="spec-card">
          <span class="spec-step">02 · MARKET-BLIND TELEMETRY</span>
          <h3>Independent Fair-Value Generation</h3>
          <p>Every projection is generated strictly from pre-fight fighter telemetry — career and rolling recent striking differentials, takedown efficiency, cage control, durability, weight-class transitions, layoffs, and official bout history — <strong>completely blind to sportsbook odds and exchange lines</strong>.</p>
          <div class="spec-formula">Fair Probabilities = f(Pre-Fight Telemetry) · Zero Odds Leakage</div>
        </article>

        <article class="spec-card">
          <span class="spec-step">03 · BOTH-SIDES VALUE SCANNER</span>
          <h3>Symmetric Mid-Price Edge</h3>
          <p>Market dislocations frequently appear on the underdog side even when the favorite is more likely to win straight up. Genie Cage evaluates <code>Genie Fair % − Live Market Mid</code> on <strong>both corners</strong> against live Polymarket and Kalshi orderbooks, flagging <strong>✦ VALUE DOG</strong> and <strong>✦ VALUE FAV</strong> plays whenever a side clears <strong>≥+7.0¢</strong> with confirmed signal alignment.</p>
          <div class="spec-formula">Mid Edge = Genie Fair % − Blended Live Mid (Polymarket &amp; Kalshi)</div>
        </article>

        <article class="spec-card">
          <span class="spec-step">04 · RISK DISCIPLINE &amp; GUARDRAILS</span>
          <h3>✦ GENIE LOCK, TAXED FAV &amp; Low Sample</h3>
          <p><strong>✦ GENIE LOCK</strong> is reserved for our highest-conviction, low-dispersion favorites that also clear a positive mid-price edge (<strong>≥+2.0¢</strong>). High-conviction favorites whose market price is already expensive are flagged <strong>TAXED FAV</strong> so users never overpay. Any bout involving a fighter with &lt;15 tracked cage minutes or a UFC debut carries a <strong>Low sample</strong> caution cue.</p>
          <div class="spec-formula">Signals: ✦ GENIE LOCK · ✦ VALUE DOG (≥+7¢) · TAXED FAV · Low sample</div>
        </article>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Release Stage · Alpha Preview</h2>
          <span class="panel-sub">WORKFLOW &amp; CALIBRATION PHASE</span>
        </div>
        <div style="padding:18px;">
          <p style="margin:0;font-size:0.86rem;color:var(--text-secondary);line-height:1.6;">
            <strong>Genie Cage</strong> is currently in an early <strong>Alpha</strong> research phase as Genie Labs refines weekly fight-card ingestion, live exchange orderbook comparisons, and post-fight grading workflows. All projections, edge estimates, and simulated ledger figures are experimental and published strictly for informational and research purposes — not financial or wagering advice.
          </p>
        </div>
      </div>
    `;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  // =========================================================================
  // VIEW SWITCHING & EVENTS
  // =========================================================================
  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    ['fight-night', 'ledger', 'spec'].forEach((v) => {
      const sec = document.getElementById(`view-${v}`);
      const active = v === viewName;
      sec.hidden = !active;
      sec.classList.toggle('is-active', active);
    });

    if (viewName === 'ledger') renderLedger();
    if (viewName === 'spec') renderSpec();
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('genie_cage_theme', theme);
    } catch (_) {
      // Ignore storage restrictions in sandboxed viewers
    }
  }

  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('brand-home').addEventListener('click', (e) => {
      e.preventDefault();
      switchView('fight-night');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    document.getElementById('theme-toggle').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    document.getElementById('sort-select').addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderSlate();
    });

    document.getElementById('fighter-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderSlate();
    });

    document.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'event-switcher') {
        state.eventId = e.target.value;
        state.filter = 'all';
        renderChrome();
        renderHero();
        renderSlate();
        if (state.view === 'ledger') renderLedger();
        if (state.view === 'spec') renderSpec();
      }
    });

    document.addEventListener('click', (e) => {
      const filterBtn = e.target.closest('[data-filter]');
      if (filterBtn) {
        state.filter = filterBtn.dataset.filter;
        renderSlate();
        return;
      }

      if (e.target.closest('#sort-by-edge-btn')) {
        state.filter = 'all';
        state.sort = 'edge';
        document.getElementById('sort-select').value = 'edge';
        renderSlate();
        document.getElementById('slate-controls').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      if (e.target.closest('#clear-filters-btn')) {
        state.filter = 'all';
        state.search = '';
        document.getElementById('fighter-search').value = '';
        renderSlate();
        return;
      }

      if (e.target.closest('#modal-close-btn')) {
        closeModal();
        return;
      }

      const tabBtn = e.target.closest('#modal-tabs .modal-tab');
      if (tabBtn && state.modalBoutId) {
        state.modalTab = tabBtn.dataset.tab;
        const bout = ALL_BOUTS.find((b) => b.id === state.modalBoutId);
        if (bout) {
          renderModalTabs();
          renderModalBody(bout);
        }
        return;
      }

      const openTrigger = e.target.closest('[data-open-bout]');
      if (openTrigger) {
        openModal(openTrigger.dataset.openBout, 'overview');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const strip = e.target.closest('.bout-strip[data-open-bout]');
        if (strip && e.target === strip) {
          e.preventDefault();
          openModal(strip.dataset.openBout, 'overview');
        }
      }
    });

    const dialog = document.getElementById('tape-modal');
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        closeModal();
      }
    });
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================
  function init() {
    try {
      const saved = localStorage.getItem('genie_cage_theme');
      if (saved === 'light' || saved === 'dark') {
        applyTheme(saved);
      }
    } catch (_) {
      // Ignore storage access restrictions
    }

    renderChrome();
    renderHero();
    renderSlate();
    bindEvents();
  }

  init();
})();
