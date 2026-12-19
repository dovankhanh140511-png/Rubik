// Pure-JS Offline Kociemba Two-Phase 3x3 Rubik Solver
// Derives exact move semantics directly from the host app's applyBaseMove3x3
// Zero external dependencies, zero network calls, ~4 MB compact typed tables.
(function (global) {
  "use strict";

  const FACES = ["U", "R", "F", "D", "L", "B"]; // 0..5 (opposite pairs: 0-3, 1-4, 2-5)
  const MOVE_NAMES = [
    "U", "U2", "U'",
    "R", "R2", "R'",
    "F", "F2", "F'",
    "D", "D2", "D'",
    "L", "L2", "L'",
    "B", "B2", "B'"
  ];
  // Phase 2 allowed moves: U, U2, U', R2, F2, D, D2, D', L2, B2
  const P2_MOVE_IDS = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
  const P2_MOVE_COUNT = P2_MOVE_IDS.length; // 10

  // Corner & Edge facelet definitions matching www/index.html exactly
  const CORNER_FACELETS = [
    ["U", 8, "R", 0, "F", 2], // 0: URF
    ["U", 6, "F", 0, "L", 2], // 1: UFL
    ["U", 0, "L", 0, "B", 2], // 2: ULB
    ["U", 2, "B", 0, "R", 2], // 3: UBR
    ["D", 2, "F", 8, "R", 6], // 4: DFR
    ["D", 0, "L", 8, "F", 6], // 5: DLF
    ["D", 6, "B", 8, "L", 6], // 6: DBL
    ["D", 8, "R", 8, "B", 6]  // 7: DRB
  ];
  const CORNER_NAMES = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];
  const CORNER_COLORS = [
    ["U", "R", "F"], ["U", "F", "L"], ["U", "L", "B"], ["U", "B", "R"],
    ["D", "F", "R"], ["D", "L", "F"], ["D", "B", "L"], ["D", "R", "B"]
  ];

  const EDGE_FACELETS = [
    ["U", 5, "R", 1], // 0: UR
    ["U", 7, "F", 1], // 1: UF
    ["U", 3, "L", 1], // 2: UL
    ["U", 1, "B", 1], // 3: UB
    ["D", 5, "R", 7], // 4: DR
    ["D", 1, "F", 7], // 5: DF
    ["D", 3, "L", 7], // 6: DL
    ["D", 7, "B", 7], // 7: DB
    ["F", 5, "R", 3], // 8: FR
    ["F", 3, "L", 5], // 9: FL
    ["B", 5, "L", 3], // 10: BL
    ["B", 3, "R", 5]  // 11: BR
  ];
  const EDGE_COLORS = [
    ["U", "R"], ["U", "F"], ["U", "L"], ["U", "B"],
    ["D", "R"], ["D", "F"], ["D", "L"], ["D", "B"],
    ["F", "R"], ["F", "L"], ["B", "L"], ["B", "R"]
  ];

  const N_TWIST = 2187;      // 3^7
  const N_FLIP = 2048;       // 2^11
  const N_SLICE = 495;       // C(12, 4)
  const N_SLICE_PERM = 24;   // 4!
  const N_FRTOBR = N_SLICE * N_SLICE_PERM; // 11880
  const N_CPERM = 40320;     // 8!
  const N_UDEPERM = 40320;   // 8!

  // Precomputed binomial coefficients C(n, k)
  const C_NK = [];
  for (let n = 0; n <= 12; n++) {
    C_NK[n] = new Int32Array(5);
    C_NK[n][0] = 1;
    for (let k = 1; k <= 4 && k <= n; k++) {
      C_NK[n][k] = C_NK[n - 1][k - 1] + C_NK[n - 1][k];
    }
  }

  function permParity(arr, n) {
    let inv = 0;
    for (let i = n - 1; i > 0; i--) {
      const vi = arr[i];
      for (let j = i - 1; j >= 0; j--) {
        if (arr[j] > vi) inv++;
      }
    }
    return inv & 1;
  }

  function rotateLeft(arr, l, r) {
    const tmp = arr[l];
    for (let i = l; i < r; i++) arr[i] = arr[i + 1];
    arr[r] = tmp;
  }

  function rotateRight(arr, l, r) {
    const tmp = arr[r];
    for (let i = r; i > l; i--) arr[i] = arr[i - 1];
    arr[l] = tmp;
  }

  // Exact facelet -> cubie conversion (and deep validation!)
  function faceletsToCubie(s) {
    const cp = new Int8Array(8);
    const co = new Int8Array(8);
    const ep = new Int8Array(12);
    const eo = new Int8Array(12);

    const seenCorners = new Uint8Array(8);
    let twistSum = 0;
    const twistedCandidates = [];

    for (let i = 0; i < 8; i++) {
      const [f0, i0, f1, i1, f2, i2] = CORNER_FACELETS[i];
      const c0 = s[f0][i0], c1 = s[f1][i1], c2 = s[f2][i2];
      // Find orientation: index of U/D sticker in [c0, c1, c2]
      let ori = -1;
      if (c0 === "U" || c0 === "D") ori = 0;
      else if (c1 === "U" || c1 === "D") ori = 1;
      else if (c2 === "U" || c2 === "D") ori = 2;

      if (ori === -1) {
        return { error: "Phát hiện viên góc sai màu (thiếu mặt Trắng/Vàng). Vui lòng kiểm tra lại lưới 2D hoặc 3D." };
      }
      const cols = [c0, c1, c2];
      const colA = cols[ori];
      const colB = cols[(ori + 1) % 3];
      const colC = cols[(ori + 2) % 3];

      let matched = -1;
      for (let j = 0; j < 8; j++) {
        const ref = CORNER_COLORS[j];
        if (colA === ref[0] && colB === ref[1] && colC === ref[2]) {
          matched = j;
          break;
        }
      }
      if (matched === -1 || seenCorners[matched]) {
        return {
          error: `Phát hiện viên góc <b>${CORNER_NAMES[i]}</b> sai màu hoặc bị trùng lặp. Vui lòng kiểm tra lại màu trên khối.`
        };
      }
      seenCorners[matched] = 1;
      cp[i] = matched;
      co[i] = ori;
      twistSum += ori;
      if (ori !== 0) twistedCandidates.push({ index: i, name: CORNER_NAMES[i], ori });
    }

    const seenEdges = new Uint8Array(12);
    let flipSum = 0;
    for (let i = 0; i < 12; i++) {
      const [f0, i0, f1, i1] = EDGE_FACELETS[i];
      const c0 = s[f0][i0], c1 = s[f1][i1];
      let matched = -1;
      let ori = 0;
      for (let j = 0; j < 12; j++) {
        const ref = EDGE_COLORS[j];
        if (c0 === ref[0] && c1 === ref[1]) {
          matched = j; ori = 0; break;
        }
        if (c0 === ref[1] && c1 === ref[0]) {
          matched = j; ori = 1; break;
        }
      }
      if (matched === -1 || seenEdges[matched]) {
        return {
          error: "Phát hiện viên cạnh sai màu hoặc bị trùng lặp. Vui lòng kiểm tra lại màu trên lưới 2D hoặc 3D."
        };
      }
      seenEdges[matched] = 1;
      ep[i] = matched;
      eo[i] = ori;
      flipSum += ori;
    }

    const twistMod = twistSum % 3;
    if (twistMod !== 0) {
      // Choose exact single misoriented corner if only 1 corner has ori != 0; otherwise anchor on DFR (index 4)
      let targetIdx = 4;
      let exactSingle = false;
      if (twistedCandidates.length === 1) {
        targetIdx = twistedCandidates[0].index;
        exactSingle = true;
      }
      const [f0, i0, f1, i1, f2, i2] = CORNER_FACELETS[targetIdx];
      return {
        cornerTwist: true,
        twistMod,
        exactSingle,
        cornerIndex: targetIdx,
        cornerName: CORNER_NAMES[targetIdx],
        stickers: [
          { face: f0, idx: i0 },
          { face: f1, idx: i1 },
          { face: f2, idx: i2 }
        ]
      };
    }

    if ((flipSum & 1) !== 0) {
      return {
        edgeFlip: true,
        error: "⚠️ <b>Phát hiện lỗi LẬT CẠNH vật lý!</b> Tổng số cạnh bị lật lẻ — hãy tháo và lật lại 1 viên cạnh trên khối Rubik thật rồi quét/tô lại."
      };
    }

    const cPar = permParity(cp, 8);
    const ePar = permParity(ep, 12);
    if (cPar !== ePar) {
      return {
        parity: true,
        error: "⚠️ <b>Phát hiện lỗi HOÁN VỊ (Parity)!</b> Có 2 viên góc hoặc 2 viên cạnh bị đổi chỗ vật lý — không thể xoay về trạng thái hoàn chỉnh nếu chưa kiểm tra lại màu hoặc lắp đúng viên."
      };
    }

    return { cp, co, ep, eo };
  }

  function multCorner(aCp, aCo, bCp, bCo, outCp, outCo) {
    for (let i = 0; i < 8; i++) {
      const bi = bCp[i];
      outCp[i] = aCp[bi];
      outCo[i] = (aCo[bi] + bCo[i]) % 3;
    }
  }

  function multEdge(aEp, aEo, bEp, bEo, outEp, outEo) {
    for (let i = 0; i < 12; i++) {
      const bi = bEp[i];
      outEp[i] = aEp[bi];
      outEo[i] = (aEo[bi] + bEo[i]) & 1;
    }
  }

  // Coordinate encoders / decoders
  function getTwist(co) {
    let ret = 0;
    for (let i = 0; i < 7; i++) ret = ret * 3 + co[i];
    return ret;
  }

  function setTwist(co, twist) {
    let parity = 0;
    for (let i = 6; i >= 0; i--) {
      const v = twist % 3;
      co[i] = v;
      parity += v;
      twist = (twist / 3) | 0;
    }
    co[7] = (3 - (parity % 3)) % 3;
  }

  function getFlip(eo) {
    let ret = 0;
    for (let i = 0; i < 11; i++) ret = (ret << 1) | eo[i];
    return ret;
  }

  function setFlip(eo, flip) {
    let parity = 0;
    for (let i = 10; i >= 0; i--) {
      const v = flip & 1;
      eo[i] = v;
      parity ^= v;
      flip >>= 1;
    }
    eo[11] = parity;
  }

  // FRtoBR coordinate: encodes both slice position (0..494) and slice permutation (0..23)
  // Solved slice edges (8,9,10,11 in slots 8,9,10,11) => FRtoBR === 0!
  function getFRtoBR(ep) {
    let a = 0, x = 0;
    const edge4 = new Int8Array(4);
    for (let j = 11; j >= 0; j--) {
      if (ep[j] >= 8 && ep[j] <= 11) {
        a += C_NK[11 - j][x + 1];
        edge4[3 - x] = ep[j];
        x++;
      }
    }
    let b = 0;
    for (let j = 3; j > 0; j--) {
      let k = 0;
      while (edge4[j] !== j + 8) {
        rotateLeft(edge4, 0, j);
        k++;
      }
      b = (j + 1) * b + k;
    }
    return 24 * a + b;
  }

  function setFRtoBR(ep, idx) {
    let b = idx % 24;
    let a = (idx / 24) | 0;
    const sliceEdge = [8, 9, 10, 11];
    const otherEdge = [0, 1, 2, 3, 4, 5, 6, 7];
    ep.fill(-1);
    for (let j = 1; j < 4; j++) {
      let k = b % (j + 1);
      b = (b / (j + 1)) | 0;
      while (k-- > 0) rotateRight(sliceEdge, 0, j);
    }
    let x = 3;
    for (let j = 0; j < 12; j++) {
      if (a - C_NK[11 - j][x + 1] >= 0) {
        ep[j] = sliceEdge[3 - x];
        a -= C_NK[11 - j][x + 1];
        x--;
      }
    }
    x = 0;
    for (let j = 0; j < 12; j++) {
      if (ep[j] === -1) ep[j] = otherEdge[x++];
    }
  }

  function getPermCoord(arr, n) {
    const tmp = new Int8Array(n);
    for (let i = 0; i < n; i++) tmp[i] = arr[i];
    let x = 0;
    for (let j = n - 1; j > 0; j--) {
      let k = 0;
      while (tmp[j] !== j) {
        rotateLeft(tmp, 0, j);
        k++;
      }
      x = (j + 1) * x + k;
    }
    return x;
  }

  function setPermCoord(arr, n, idx) {
    for (let i = 0; i < n; i++) arr[i] = i;
    for (let j = 1; j < n; j++) {
      let k = idx % (j + 1);
      idx = (idx / (j + 1)) | 0;
      while (k-- > 0) rotateRight(arr, 0, j);
    }
  }

  // Cached solver tables (built lazily once)
  let initialized = false;
  let baseMoves = null; // 6 base cubie moves
  let allMoves = null;  // 18 cubie moves
  let twistMove = null;
  let flipMove = null;
  let sliceMove = null;      // 495 x 18 (slice only)
  let slicePermMove = null;  // 24 x 10 (phase 2 slice perm only)
  let frtobrMove = null;     // 11880 x 18 (used to compute slice & slicePerm on transition)
  let cpMove = null;         // 40320 x 10 (phase 2)
  let udEpMove = null;       // 40320 x 10 (phase 2)
  let sliceFlipPrun = null;  // 495 * 2048
  let sliceTwistPrun = null; // 495 * 2187
  let sliceCpPrun = null;    // 24 * 40320
  let sliceUdEpPrun = null;  // 24 * 40320
  let initMs = 0;

  function buildSolvedFacelet() {
    return {
      U: Array(9).fill("U"),
      R: Array(9).fill("R"),
      F: Array(9).fill("F"),
      D: Array(9).fill("D"),
      L: Array(9).fill("L"),
      B: Array(9).fill("B")
    };
  }

  function ensureInit(applyBaseMove3x3) {
    if (initialized) return;
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();

    // 1) Derive exact 6 base cubie moves from the host app's applyBaseMove3x3
    baseMoves = [];
    for (let f = 0; f < 6; f++) {
      const fState = applyBaseMove3x3(buildSolvedFacelet(), FACES[f]);
      const cubie = faceletsToCubie(fState);
      if (cubie.error || cubie.cornerTwist) {
        throw new Error("Kociemba init failed deriving base move " + FACES[f]);
      }
      baseMoves.push(cubie);
    }

    // 2) Build all 18 moves (1x, 2x, 3x of each face)
    allMoves = [];
    for (let f = 0; f < 6; f++) {
      let curCp = new Int8Array([0, 1, 2, 3, 4, 5, 6, 7]);
      let curCo = new Int8Array(8);
      let curEp = new Int8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      let curEo = new Int8Array(12);
      const bm = baseMoves[f];
      for (let p = 1; p <= 3; p++) {
        const nCp = new Int8Array(8), nCo = new Int8Array(8);
        const nEp = new Int8Array(12), nEo = new Int8Array(12);
        multCorner(curCp, curCo, bm.cp, bm.co, nCp, nCo);
        multEdge(curEp, curEo, bm.ep, bm.eo, nEp, nEo);
        allMoves.push({ cp: nCp, co: nCo, ep: nEp, eo: nEo });
        curCp = nCp; curCo = nCo; curEp = nEp; curEo = nEo;
      }
    }

    // Scratch arrays
    const tmpCo = new Int8Array(8), tmpCo2 = new Int8Array(8);
    const tmpCp = new Int8Array(8), tmpCp2 = new Int8Array(8);
    const tmpEo = new Int8Array(12), tmpEo2 = new Int8Array(12);
    const tmpEp = new Int8Array(12), tmpEp2 = new Int8Array(12);
    const idCp = new Int8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    const idEp = new Int8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

    // 3) Phase 1 move tables
    twistMove = new Uint16Array(N_TWIST * 18);
    for (let i = 0; i < N_TWIST; i++) {
      setTwist(tmpCo, i);
      for (let m = 0; m < 18; m++) {
        multCorner(idCp, tmpCo, allMoves[m].cp, allMoves[m].co, tmpCp2, tmpCo2);
        twistMove[i * 18 + m] = getTwist(tmpCo2);
      }
    }

    flipMove = new Uint16Array(N_FLIP * 18);
    for (let i = 0; i < N_FLIP; i++) {
      setFlip(tmpEo, i);
      for (let m = 0; m < 18; m++) {
        multEdge(idEp, tmpEo, allMoves[m].ep, allMoves[m].eo, tmpEp2, tmpEo2);
        flipMove[i * 18 + m] = getFlip(tmpEo2);
      }
    }

    frtobrMove = new Uint16Array(N_FRTOBR * 18);
    const tmpEoZero = new Int8Array(12);
    for (let i = 0; i < N_FRTOBR; i++) {
      setFRtoBR(tmpEp, i);
      for (let m = 0; m < 18; m++) {
        multEdge(tmpEp, tmpEoZero, allMoves[m].ep, allMoves[m].eo, tmpEp2, tmpEo2);
        frtobrMove[i * 18 + m] = getFRtoBR(tmpEp2);
      }
    }

    // Derive compact sliceMove (495 x 18) and slicePermMove (24 x 10) from frtobrMove
    sliceMove = new Uint16Array(N_SLICE * 18);
    for (let sl = 0; sl < N_SLICE; sl++) {
      const base = sl * 24 * 18;
      for (let m = 0; m < 18; m++) {
        sliceMove[sl * 18 + m] = (frtobrMove[base + m] / 24) | 0;
      }
    }
    slicePermMove = new Uint8Array(N_SLICE_PERM * P2_MOVE_COUNT);
    for (let sp = 0; sp < N_SLICE_PERM; sp++) {
      const base = sp * 18;
      for (let j = 0; j < P2_MOVE_COUNT; j++) {
        slicePermMove[sp * P2_MOVE_COUNT + j] = frtobrMove[base + P2_MOVE_IDS[j]] % 24;
      }
    }

    // 4) Phase 2 move tables (only 10 moves -> ultra compact & fast)
    cpMove = new Uint16Array(N_CPERM * P2_MOVE_COUNT);
    const tmpCoZero = new Int8Array(8);
    for (let i = 0; i < N_CPERM; i++) {
      setPermCoord(tmpCp, 8, i);
      for (let j = 0; j < P2_MOVE_COUNT; j++) {
        const mv = allMoves[P2_MOVE_IDS[j]];
        multCorner(tmpCp, tmpCoZero, mv.cp, mv.co, tmpCp2, tmpCo2);
        cpMove[i * P2_MOVE_COUNT + j] = getPermCoord(tmpCp2, 8);
      }
    }

    udEpMove = new Uint16Array(N_UDEPERM * P2_MOVE_COUNT);
    for (let i = 0; i < N_UDEPERM; i++) {
      setPermCoord(tmpEp, 8, i);
      tmpEp[8] = 8; tmpEp[9] = 9; tmpEp[10] = 10; tmpEp[11] = 11;
      for (let j = 0; j < P2_MOVE_COUNT; j++) {
        const mv = allMoves[P2_MOVE_IDS[j]];
        multEdge(tmpEp, tmpEoZero, mv.ep, mv.eo, tmpEp2, tmpEo2);
        udEpMove[i * P2_MOVE_COUNT + j] = getPermCoord(tmpEp2, 8);
      }
    }

    // 5) Fast BFS Pruning Tables (Int8Array, -1 = unvisited)
    function buildPrun(sizeA, sizeB, moveA, moveB, stride) {
      const total = sizeA * sizeB;
      const tbl = new Int8Array(total);
      tbl.fill(-1);
      tbl[0] = 0;
      const queue = new Int32Array(total);
      let head = 0, tail = 0;
      queue[tail++] = 0;
      while (head < tail) {
        const idx = queue[head++];
        const d = tbl[idx] + 1;
        const a = (idx / sizeB) | 0;
        const b = idx - a * sizeB;
        const offA = a * stride;
        const offB = b * stride;
        for (let m = 0; m < stride; m++) {
          const na = moveA[offA + m];
          const nb = moveB[offB + m];
          const nIdx = na * sizeB + nb;
          if (tbl[nIdx] === -1) {
            tbl[nIdx] = d;
            queue[tail++] = nIdx;
          }
        }
      }
      return tbl;
    }

    sliceFlipPrun = buildPrun(N_SLICE, N_FLIP, sliceMove, flipMove, 18);
    sliceTwistPrun = buildPrun(N_SLICE, N_TWIST, sliceMove, twistMove, 18);
    sliceCpPrun = buildPrun(N_SLICE_PERM, N_CPERM, slicePermMove, cpMove, P2_MOVE_COUNT);
    sliceUdEpPrun = buildPrun(N_SLICE_PERM, N_UDEPERM, slicePermMove, udEpMove, P2_MOVE_COUNT);

    initialized = true;
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    initMs = Math.round(t1 - t0);
  }

  // Solve Phase 2 inside G1 using IDA* with depth limit maxDepth
  function solvePhase2(cp0, udEp0, sp0, maxDepth, lastP1Face, outBuf) {
    if (cp0 === 0 && udEp0 === 0 && sp0 === 0) return 0;
    const h0 = Math.max(sliceCpPrun[sp0 * N_CPERM + cp0], sliceUdEpPrun[sp0 * N_UDEPERM + udEp0]);
    if (h0 > maxDepth) return -1;

    function dfs(cp, udEp, sp, depth, prevFace, pos) {
      if (depth === 0) {
        return cp === 0 && udEp === 0 && sp === 0 ? pos : -1;
      }
      const offCp = cp * P2_MOVE_COUNT;
      const offUd = udEp * P2_MOVE_COUNT;
      const offSp = sp * P2_MOVE_COUNT;
      for (let j = 0; j < P2_MOVE_COUNT; j++) {
        const mvId = P2_MOVE_IDS[j];
        const face = (mvId / 3) | 0;
        if (face === prevFace || prevFace - 3 === face) continue;
        const nSp = slicePermMove[offSp + j];
        const nCp = cpMove[offCp + j];
        const d1 = sliceCpPrun[nSp * N_CPERM + nCp];
        if (d1 >= depth) continue;
        const nUd = udEpMove[offUd + j];
        const d2 = sliceUdEpPrun[nSp * N_UDEPERM + nUd];
        if (d2 >= depth) continue;
        outBuf[pos] = mvId;
        const res = dfs(nCp, nUd, nSp, depth - 1, face, pos + 1);
        if (res !== -1) return res;
      }
      return -1;
    }

    for (let d = h0; d <= maxDepth; d++) {
      const len = dfs(cp0, udEp0, sp0, d, lastP1Face, 0);
      if (len !== -1) return len;
    }
    return -1;
  }

  function solve(state, applyBaseMove3x3, opts) {
    const startClock = typeof performance !== "undefined" ? performance.now() : Date.now();
    const targetLen = (opts && opts.targetLen) || 21; // return immediately once <= 21 moves!
    const hardStopLen = (opts && opts.hardStopLen) || 22;
    const maxTimeMs = (opts && opts.maxTimeMs) || 2600;

    // 1) Convert & validate cubie invariants BEFORE initializing heavy tables
    const cubie = faceletsToCubie(state);
    if (cubie.error || cubie.cornerTwist) {
      return cubie;
    }

    // 2) Lazy-init tables once per session
    ensureInit(applyBaseMove3x3);

    const twist0 = getTwist(cubie.co);
    const flip0 = getFlip(cubie.eo);
    const frtobr0 = getFRtoBR(cubie.ep);
    const slice0 = (frtobr0 / 24) | 0;

    if (twist0 === 0 && flip0 === 0 && slice0 === 0) {
      const cp0 = getPermCoord(cubie.cp, 8);
      const udEp0 = getPermCoord(cubie.ep, 8);
      const sp0 = frtobr0 % 24;
      if (cp0 === 0 && udEp0 === 0 && sp0 === 0) {
        return { moves: [], solveMs: 0, initMs };
      }
    }

    const p1Buf = new Int8Array(16);
    const p2Buf = new Int8Array(24);
    let bestMoves = null;
    let bestLen = 99;
    let timedOut = false;
    let nodes = 0;

    const scratchCp = new Int8Array(8);
    const scratchCp2 = new Int8Array(8);
    const scratchEp = new Int8Array(12);
    const scratchEp2 = new Int8Array(12);
    const dummyCo = new Int8Array(8);
    const dummyEo = new Int8Array(12);

    function applyP1AndRunP2(p1Len, lastFace) {
      // Compute exact cp, udEp, slicePerm after p1Buf[0..p1Len-1]
      for (let i = 0; i < 8; i++) scratchCp[i] = cubie.cp[i];
      for (let i = 0; i < 12; i++) scratchEp[i] = cubie.ep[i];
      let cA = scratchCp, cB = scratchCp2;
      let eA = scratchEp, eB = scratchEp2;
      for (let k = 0; k < p1Len; k++) {
        const mv = allMoves[p1Buf[k]];
        const mCp = mv.cp, mEp = mv.ep;
        for (let i = 0; i < 8; i++) cB[i] = cA[mCp[i]];
        for (let i = 0; i < 12; i++) eB[i] = eA[mEp[i]];
        const tc = cA; cA = cB; cB = tc;
        const te = eA; eA = eB; eB = te;
      }
      const cp0 = getPermCoord(cA, 8);
      const udEp0 = getPermCoord(eA, 8);
      const sp0 = getFRtoBR(eA) % 24;

      const maxP2 = Math.min(18, bestLen - 1 - p1Len);
      if (maxP2 < 0) return false;
      // Exact lower bound check
      const h2 = Math.max(sliceCpPrun[sp0 * N_CPERM + cp0], sliceUdEpPrun[sp0 * N_UDEPERM + udEp0]);
      if (h2 > maxP2) return false;

      const p2Len = solvePhase2(cp0, udEp0, sp0, maxP2, lastFace, p2Buf);
      if (p2Len === -1) return false;

      const totalLen = p1Len + p2Len;
      if (totalLen < bestLen) {
        bestLen = totalLen;
        bestMoves = [];
        for (let k = 0; k < p1Len; k++) bestMoves.push(MOVE_NAMES[p1Buf[k]]);
        for (let k = 0; k < p2Len; k++) bestMoves.push(MOVE_NAMES[p2Buf[k]]);
        if (bestLen <= targetLen) return true; // hit fast target!
      }
      return false;
    }

    function dfsP1(twist, flip, slice, depth, prevFace, pos) {
      if (bestLen <= targetLen || timedOut) return true;
      if ((++nodes & 16383) === 0) {
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (now - startClock >= maxTimeMs) {
          timedOut = true;
          return true;
        }
        // If we already have a <=22 move solution and spent >450ms, return it immediately!
        if (bestMoves && bestLen <= hardStopLen && now - startClock >= 450) {
          return true;
        }
      }

      if (depth === 0) {
        if (twist === 0 && flip === 0 && slice === 0) {
          return applyP1AndRunP2(pos, prevFace);
        }
        return false;
      }

      const offSlice = slice * 18;
      const offFlip = flip * 18;
      const offTwist = twist * 18;

      for (let m = 0; m < 18; m++) {
        const face = (m / 3) | 0;
        if (face === prevFace || prevFace - 3 === face) continue;
        const nSlice = sliceMove[offSlice + m];
        const nFlip = flipMove[offFlip + m];
        const d1 = sliceFlipPrun[nSlice * N_FLIP + nFlip];
        if (d1 >= depth) continue;
        const nTwist = twistMove[offTwist + m];
        const d2 = sliceTwistPrun[nSlice * N_TWIST + nTwist];
        if (d2 >= depth) continue;

        p1Buf[pos] = m;
        if (dfsP1(nTwist, nFlip, nSlice, depth - 1, face, pos + 1)) return true;
      }
      return false;
    }

    const h1 = Math.max(sliceFlipPrun[slice0 * N_FLIP + flip0], sliceTwistPrun[slice0 * N_TWIST + twist0]);
    for (let d = h1; d <= 12; d++) {
      if (bestLen <= targetLen || timedOut) break;
      // Also stop once we already have a solution <= hardStopLen and next depth can't improve much
      if (bestMoves && bestLen <= hardStopLen && d >= bestLen) break;
      dfsP1(twist0, flip0, slice0, d, -1, 0);
      if (bestMoves && bestLen <= hardStopLen) break;
    }

    const endClock = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (!bestMoves) {
      return { error: "Không tìm thấy lời giải Kociemba trong thời gian giới hạn. Vui lòng thử lại." };
    }
    return {
      moves: bestMoves,
      solveMs: Math.round(endClock - startClock),
      initMs
    };
  }

  global.RubikKociemba = {
    isInitialized: () => initialized,
    ensureInit,
    validate: faceletsToCubie,
    solve
  };
})(typeof window !== "undefined" ? window : globalThis);
