(function () {
  const bed = document.querySelector(".bed");
  const clipPoly = document.getElementById("print-clip-poly");
  const activeSlice = document.getElementById("active-slice");
  const gantry = document.getElementById("x-gantry");
  const printhead = document.getElementById("printhead");
  const nozzleGlow = document.getElementById("nozzle-glow");
  const bowden = document.getElementById("bowden-tube");
  const statusWrap = document.getElementById("status");
  const toggleBtn = document.getElementById("print-toggle");

  if (!bed || !clipPoly || !activeSlice || !gantry || !printhead || !statusWrap) return;

  const counter = statusWrap.querySelector("b");
  const TARGET_LAYERS = 412;
  const TARGET_Z = 124; // stops mid-crown so top dome & crest stay as blueprint preview
  const BED_CENTER_X = 220;
  const BED_CENTER_Y = 306;
  const DURATION_MS = 4600;

  // Piecewise profile s(z) matching the isometric helmet geometry in home.njk
  const PROFILE = [
    [0, 44],
    [14, 40],
    [14.01, 26],
    [30, 30],
    [30.01, 36],
    [64, 39],
    [96, 35],
    [122, 22],
    [140, 8],
    [144, 0],
  ];

  function halfSizeAt(z) {
    if (z <= PROFILE[0][0]) return PROFILE[0][1];
    for (let i = 1; i < PROFILE.length; i += 1) {
      const [z1, s1] = PROFILE[i];
      if (z <= z1) {
        const [z0, s0] = PROFILE[i - 1];
        const t = (z - z0) / (z1 - z0);
        return s0 + (s1 - s0) * t;
      }
    }
    return 0;
  }

  function renderFrame(progress, sweepPhase) {
    const z = progress * TARGET_Z;
    const s = Math.max(4, halfSizeAt(z));
    const rx = s * 1.732;
    const ry = s;
    const yC = BED_CENTER_Y - z;

    // 1. Clip solid body cleanly behind the active isometric top slice
    clipPoly.setAttribute(
      "points",
      `0,${yC.toFixed(1)} ${BED_CENTER_X},${(yC - ry).toFixed(1)} 440,${yC.toFixed(1)} 440,420 0,420`,
    );

    // 2. Position active infill diamond at exact slice size
    activeSlice.setAttribute(
      "points",
      `${(BED_CENTER_X - rx).toFixed(1)},${yC.toFixed(1)} ` +
        `${BED_CENTER_X},${(yC - ry).toFixed(1)} ` +
        `${(BED_CENTER_X + rx).toFixed(1)},${yC.toFixed(1)} ` +
        `${BED_CENTER_X},${(yC + ry).toFixed(1)}`,
    );

    // 3. Sweep nozzle across the diamond as layers build (monotonically rising Z gantry)
    const isBuilding = progress > 0 && progress < 1;
    const sweepAmp = rx * 0.72;
    const dx = isBuilding ? Math.sin(sweepPhase) * sweepAmp : 6;
    const nozzleX = BED_CENTER_X + dx;
    const nozzleY = yC;

    // 4. Move X-gantry rail vertically and slide printhead carriage along it
    gantry.setAttribute("transform", `translate(0, ${(nozzleY - 44).toFixed(1)})`);
    printhead.setAttribute("transform", `translate(${nozzleX.toFixed(1)}, ${nozzleY.toFixed(1)})`);

    if (nozzleGlow) {
      nozzleGlow.setAttribute("opacity", isBuilding ? "1" : "0.35");
    }

    // 5. Flex Bowden filament tube from top spool to moving printhead coupler
    if (bowden) {
      const headTopX = nozzleX;
      const headTopY = nozzleY - 52;
      bowden.setAttribute(
        "d",
        `M 116 44 C 154 44, ${(headTopX - 24).toFixed(1)} ${(headTopY - 54).toFixed(1)}, ${headTopX.toFixed(1)} ${headTopY.toFixed(1)}`,
      );
    }

    if (counter) {
      counter.textContent = String(Math.round(progress * TARGET_LAYERS));
    }
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let runId = 0;
  let elapsedBeforePause = 0;
  let runStart = null;
  let state = "idle"; // "running" | "paused" | "done"

  function setButtonLabel(text) {
    if (toggleBtn) toggleBtn.textContent = text;
  }

  function finishPrint() {
    state = "done";
    bed.classList.remove("is-paused");
    bed.classList.add("is-done");
    renderFrame(1, 0);
    setButtonLabel("Replay");
  }

  function startAnimation(fromElapsed) {
    runId += 1;
    const activeRun = runId;
    elapsedBeforePause = fromElapsed;
    runStart = null;
    state = "running";
    bed.classList.remove("is-paused", "is-done");
    setButtonLabel("Pause");

    function step(timestamp) {
      if (activeRun !== runId || state !== "running") return;
      if (runStart === null) runStart = timestamp;
      const elapsed = elapsedBeforePause + (timestamp - runStart);
      const raw = Math.min(elapsed / DURATION_MS, 1);
      // Smooth ease-out while keeping steady mid-print speed
      const eased = 1 - Math.pow(1 - raw, 1.75);
      const sweepPhase = (elapsed / 1000) * 14;
      renderFrame(eased, sweepPhase);

      if (raw < 1) {
        requestAnimationFrame(step);
      } else {
        finishPrint();
      }
    }

    requestAnimationFrame(step);
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      if (state === "running") {
        if (runStart !== null) {
          elapsedBeforePause += window.performance.now() - runStart;
        }
        state = "paused";
        runId += 1;
        bed.classList.add("is-paused");
        setButtonLabel("Resume");
      } else if (state === "paused") {
        startAnimation(elapsedBeforePause);
      } else {
        startAnimation(0);
      }
    });
  }

  if (reduceMotion) {
    finishPrint();
    if (toggleBtn) {
      toggleBtn.hidden = true;
    }
    return;
  }

  startAnimation(0);
})();
