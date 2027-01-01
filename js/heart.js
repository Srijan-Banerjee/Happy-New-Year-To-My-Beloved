/* ═══════════════════════════════════════════════════════════════
   heart.js — a hand-built, pearlescent 3D heart in raw WebGL.
   No libraries. Procedural mesh, custom normals, glassy shading.
   Falls back to the inline CSS/SVG heart when WebGL is unavailable.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const NY = (window.NYMonali = window.NYMonali || {});
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ───────────── Minimal column-major mat4 helpers ───────────── */
  const mat4Mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  };
  const mat4Perspective = (fov, aspect, near, far) => {
    const f = 1 / Math.tan(fov / 2);
    const o = new Float32Array(16);
    o[0] = f / aspect;
    o[5] = f;
    o[10] = (far + near) / (near - far);
    o[11] = -1;
    o[14] = (2 * far * near) / (near - far);
    return o;
  };
  const mat4Translate = (x, y, z) =>
    new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const mat4RotY = a => {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  };
  const mat4RotX = a => {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  };

  /* ───────────── Procedural puffed-heart mesh ───────────── */
  // The heart silhouette comes from the classic heart curve. A puffed
  // surface is then inflated over it: the dome is built from a few concentric
  // rings, morphing from a soft, low-passed "pillow" base near the centre to
  // the full heart outline at the rim. This keeps the front face smooth and
  // sculpted (no crease running down the middle), with soft, plump lobes.
  function buildHeartMesh() {
    const SEG = 88;             // radial segments around the outline
    const RINGS = 28;           // concentric rings from centre to rim
    const SCALE = 0.047;        // overall size in world units
    const STRETCH_X = 1.14;     // a touch wider, for a plumper silhouette
    const THICKNESS = 0.30;     // how far the heart puffs toward the camera
    const SMOOTH_KERNEL = 5;    // outline smoothing window (in segments)
    const SMOOTH_PASSES = 10;   // rounds the cleft & tip just a little
    const FOURIER_K = 4;        // harmonics kept for the pillow base shape
    const R_IN = 0.18;          // where the outline starts blooming outward
    const R_OUT = 0.96;         // full heart outline reached at the rim

    const rawHeart = t => {
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 6;
      return [x, y];
    };

    // Find the vertical bounds so the heart is optically centred.
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < 720; i++) {
      const y = rawHeart((i / 720) * Math.PI * 2)[1];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const midY = (minY + maxY) / 2;

    // Heart outline points, computed from polar coordinates around the origin.
    const outline = [];
    for (let j = 0; j < SEG; j++) {
      const t = (j / SEG) * Math.PI * 2;
      const [x, y] = rawHeart(t);
      outline.push([x * SCALE * STRETCH_X, (y - midY) * SCALE]);
    }

    // Smoothed version of the outline: the shape the dome actually lands on.
    // Rounding the sharp cleft and bottom tip a little keeps the rim supple.
    let target = [];
    for (let j = 0; j < SEG; j++) {
      let sx = 0, sy = 0, sw = 0;
      for (let k = -SMOOTH_KERNEL; k <= SMOOTH_KERNEL; k++) {
        const w = 1 - Math.abs(k) / (SMOOTH_KERNEL + 1);
        const o = outline[(j + k + SEG * 4) % SEG];
        sx += o[0] * w;
        sy += o[1] * w;
        sw += w;
      }
      target.push([sx / sw, sy / sw]);
    }
    for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
      const next = [];
      for (let j = 0; j < SEG; j++) {
        const a = target[(j - 1 + SEG) % SEG];
        const b = target[j];
        const c = target[(j + 1) % SEG];
        next.push([(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]);
      }
      target = next;
    }

    // Pillow base: the outline radius as a function of angle, low-passed to
    // FOURIER_K harmonics (least-squares fit). Near the centre of the heart
    // this gives a smooth, convex-ish balloon that the real outline inflates
    // out of as the rings approach the rim.
    const angles = outline.map(o => Math.atan2(o[1], o[0]));
    const radii = outline.map(o => Math.hypot(o[0], o[1]));
    const M = FOURIER_K * 2 + 1;
    const A = [];
    const b = new Array(M).fill(0);
    for (let i = 0; i < M; i++) A.push(new Array(M).fill(0));
    for (let j = 0; j < SEG; j++) {
      const row = [1];
      for (let k = 1; k <= FOURIER_K; k++) row.push(Math.cos(k * angles[j]), Math.sin(k * angles[j]));
      for (let i = 0; i < M; i++) {
        b[i] += row[i] * radii[j];
        for (let l = 0; l < M; l++) A[i][l] += row[i] * row[l];
      }
    }
    for (let i = 0; i < M; i++) {
      let piv = i;
      for (let r = i + 1; r < M; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
      [A[i], A[piv]] = [A[piv], A[i]];
      [b[i], b[piv]] = [b[piv], b[i]];
      for (let r = i + 1; r < M; r++) {
        const f = A[r][i] / A[i][i];
        for (let c = i; c < M; c++) A[r][c] -= f * A[i][c];
        b[r] -= f * b[i];
      }
    }
    const coef = new Array(M).fill(0);
    for (let i = M - 1; i >= 0; i--) {
      let sum = b[i];
      for (let l = i + 1; l < M; l++) sum -= A[i][l] * coef[l];
      coef[i] = sum / A[i][i];
    }
    const base = [];
    for (let j = 0; j < SEG; j++) {
      const a = angles[j];
      let rr = coef[0];
      for (let k = 1; k <= FOURIER_K; k++) rr += coef[2 * k - 1] * Math.cos(k * a) + coef[2 * k] * Math.sin(k * a);
      base.push([rr * Math.cos(a), rr * Math.sin(a)]);
    }

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    // Surface point on one side of the heart.
    const P = (side, ring, j) => {
      const r = ring / RINGS;
      const idx = ((j % SEG) + SEG) % SEG;
      const w = smoothstep(R_IN, R_OUT, r);
      const ox = base[idx][0] + (target[idx][0] - base[idx][0]) * w;
      const oy = base[idx][1] + (target[idx][1] - base[idx][1]) * w;
      return [ox * r, oy * r, side * THICKNESS * Math.sqrt(Math.max(0, 1 - r * r))];
    };

    const positions = [];
    const indices = [];

    for (const side of [1, -1]) {
      const indexGrid = [];
      const centerIndex = positions.push(0, 0, side * THICKNESS) / 3 - 1;

      for (let ring = 1; ring <= RINGS; ring++) {
        const row = [];
        for (let j = 0; j < SEG; j++) {
          const p = P(side, ring, j);
          row.push(positions.push(p[0], p[1], p[2]) / 3 - 1);
        }
        indexGrid.push(row);
      }

      // Centre fan.
      for (let j = 0; j < SEG; j++) {
        indices.push(centerIndex, indexGrid[0][j], indexGrid[0][(j + 1) % SEG]);
      }
      // Ring quads.
      for (let ring = 0; ring < RINGS - 1; ring++) {
        const a = indexGrid[ring];
        const b = indexGrid[ring + 1];
        for (let j = 0; j < SEG; j++) {
          const j2 = (j + 1) % SEG;
          indices.push(a[j], b[j], b[j2]);
          indices.push(a[j], b[j2], a[j2]);
        }
      }
    }

    // Smooth vertex normals: area-weighted accumulation of the face normals,
    // oriented toward the side of the heart they belong to. Then a couple of
    // gentle passes around each ring so shading melts across the lobes.
    const vertexCount = positions.length / 3;
    const normals = new Float32Array(positions.length);
    const face = (i0, i1, i2) => {
      const ax = positions[i1 * 3] - positions[i0 * 3];
      const ay = positions[i1 * 3 + 1] - positions[i0 * 3 + 1];
      const az = positions[i1 * 3 + 2] - positions[i0 * 3 + 2];
      const bx = positions[i2 * 3] - positions[i0 * 3];
      const by = positions[i2 * 3 + 1] - positions[i0 * 3 + 1];
      const bz = positions[i2 * 3 + 2] - positions[i0 * 3 + 2];
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const cenZ = positions[i0 * 3 + 2] + positions[i1 * 3 + 2] + positions[i2 * 3 + 2];
      if (nz * cenZ < 0) { nx = -nx; ny = -ny; nz = -nz; }
      return [nx, ny, nz];
    };
    for (let t = 0; t < indices.length; t += 3) {
      const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
      const n = face(i0, i1, i2);
      for (const i of [i0, i1, i2]) {
        normals[i * 3] += n[0];
        normals[i * 3 + 1] += n[1];
        normals[i * 3 + 2] += n[2];
      }
    }
    const normalizeVertex = i => {
      const x = normals[i * 3], y = normals[i * 3 + 1], z = normals[i * 3 + 2];
      const l = Math.hypot(x, y, z) || 1;
      normals[i * 3] = x / l;
      normals[i * 3 + 1] = y / l;
      normals[i * 3 + 2] = z / l;
    };
    for (let i = 0; i < vertexCount; i++) normalizeVertex(i);

    // A couple of diffuse passes around the ring direction (not touching the
    // centre vertex or the outer rim), smoothing the crease the cleft and the
    // tip would otherwise leave on the front face.
    const halfCount = 1 + RINGS * SEG;
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const baseIndex = 1 + sideIdx * halfCount;
      for (let pass = 0; pass < 2; pass++) {
        const snap = new Float32Array((RINGS - 1) * SEG * 3);
        for (let ring = 1; ring < RINGS; ring++) {
          for (let j = 0; j < SEG; j++) {
            const vi = baseIndex + (ring - 1) * SEG + j;
            const o = ((ring - 1) * SEG + j) * 3;
            snap[o] = normals[vi * 3];
            snap[o + 1] = normals[vi * 3 + 1];
            snap[o + 2] = normals[vi * 3 + 2];
          }
        }
        for (let ring = 1; ring < RINGS; ring++) {
          for (let j = 0; j < SEG; j++) {
            const vi = baseIndex + (ring - 1) * SEG + j;
            const rowBase = (ring - 1) * SEG;
            const oc = (rowBase + j) * 3;
            const ol = (rowBase + (j - 1 + SEG) % SEG) * 3;
            const or = (rowBase + (j + 1) % SEG) * 3;
            const x = 0.5 * snap[oc] + 0.25 * (snap[ol] + snap[or]);
            const y = 0.5 * snap[oc + 1] + 0.25 * (snap[ol + 1] + snap[or + 1]);
            const z = 0.5 * snap[oc + 2] + 0.25 * (snap[ol + 2] + snap[or + 2]);
            const l = Math.hypot(x, y, z) || 1;
            normals[vi * 3] = x / l;
            normals[vi * 3 + 1] = y / l;
            normals[vi * 3 + 2] = z / l;
          }
        }
      }
    }

    return {
      positions: new Float32Array(positions),
      normals: normals,
      indices: new Uint16Array(indices),
      count: indices.length
    };
  }

  /* ───────────── Shaders ───────────── */
  const VERT_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    uniform mat4 uMVP;
    uniform mat4 uModel;
    varying vec3 vN;
    varying vec3 vWorld;
    varying vec3 vLocal;
    void main() {
      vec4 world = uModel * vec4(aPos, 1.0);
      vWorld = world.xyz;
      vLocal = aPos;
      vN = mat3(uModel) * aNormal;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision highp float;
    varying vec3 vN;
    varying vec3 vWorld;
    varying vec3 vLocal;
    uniform vec3 uCam;
    uniform float uTime;

    const vec3 WINE  = vec3(0.24, 0.028, 0.105);
    const vec3 ROSE  = vec3(0.94, 0.40, 0.53);
    const vec3 BLUSH = vec3(1.00, 0.76, 0.78);
    const vec3 CREAM = vec3(1.00, 0.91, 0.77);

    void main() {
      vec3 N = normalize(vN);
      vec3 V = normalize(uCam - vWorld);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fres = pow(1.0 - ndv, 2.4);

      // Iridescent pearl body: wine in the shadows, rose in the light.
      float lightBand = clamp(vLocal.y * 0.62 + N.y * 0.26 + 0.52, 0.0, 1.0);
      float ripple = 0.5 + 0.5 * sin(vLocal.x * 5.2 + vLocal.y * 4.4 + N.y * 2.6 + uTime * 0.12);
      vec3 base = mix(WINE, ROSE, smoothstep(0.05, 0.90, lightBand));
      base = mix(base, BLUSH, 0.20 + 0.18 * ripple);
      base *= 0.88 + 0.24 * smoothstep(-0.2, 0.9, N.z);

      // Three-point studio lighting.
      vec3 L1 = normalize(vec3(-0.48, 0.78, 0.88)); // warm key, upper-left
      vec3 L2 = normalize(vec3(0.88, 0.10, 0.52));  // rose fill, right
      vec3 L3 = normalize(vec3(0.08, -0.82, 0.42)); // soft bounce, below

      float d1 = max(dot(N, L1), 0.0);
      float d2 = max(dot(N, L2), 0.0);
      float d3 = max(dot(N, L3), 0.0);

      vec3 col = base * (0.30 + 0.78 * d1 + 0.26 * d2 * vec3(1.0, 0.58, 0.66) + 0.13 * d3 * vec3(0.62, 0.42, 0.92));

      // Specular highlights.
      vec3 H1 = normalize(L1 + V);
      vec3 H2 = normalize(L2 + V);
      float s1 = pow(max(dot(N, H1), 0.0), 72.0);
      float s2 = pow(max(dot(N, H2), 0.0), 20.0);
      col += CREAM * s1 * 1.05;
      col += vec3(1.0, 0.58, 0.66) * s2 * 0.40;

      // Faux environment: a soft horizon reflected across the surface.
      vec3 R = reflect(-V, N);
      float env = smoothstep(-0.45, 0.95, R.y);
      vec3 envCol = mix(vec3(0.34, 0.07, 0.21), vec3(1.0, 0.80, 0.72), env);
      float band = 0.5 + 0.5 * sin(R.y * 8.5 + R.x * 3.4 + 0.6);
      col += envCol * (0.16 + 0.48 * fres) * (0.62 + 0.38 * band);

      // Pearlescent rim light — rose on one side, champagne on the other.
      vec3 rimCol = mix(vec3(1.0, 0.48, 0.62), vec3(1.0, 0.86, 0.68), clamp(N.x * 0.5 + 0.5, 0.0, 1.0));
      col += rimCol * fres * 0.72;

      // Inner warm glow, as if a little candle were lit inside.
      col += vec3(1.0, 0.30, 0.42) * pow(ndv, 3.0) * 0.14;

      // Filmic-ish guard so highlights stay creamy, not clipped.
      col = col / (1.0 + col * 0.22);
      col = pow(max(col, 0.0), vec3(0.94));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  NY.initHeart = function initHeart() {
    const stage = document.getElementById('heartStage');
    const canvas = document.getElementById('heartCanvas');
    const root = document.documentElement;
    if (!stage || !canvas) return;

    let gl = null;
    try {
      const attrs = {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        depth: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      };
      gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    } catch (err) {
      gl = null;
    }

    if (!gl) {
      root.dataset.webgl = 'fallback';
      return;
    }

    // Software rasterisers (SwiftShader, llvmpipe, MS Basic Render…) can run
    // a live WebGL scene far too slowly — and some drop the context as soon
    // as the hero becomes visible. In that case the CSS/SVG heart is the more
    // beautiful, reliable answer; real GPUs get the full 3D centrepiece.
    let softwareGL = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(
        dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
      );
      softwareGL = /swiftshader|llvmpipe|softpipe|swangle|software|basic render/i.test(renderer);
    } catch (err) {
      softwareGL = false;
    }
    if (softwareGL) {
      try {
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      } catch (err) { /* nothing to release */ }
      stage.classList.remove('has-webgl');
      root.dataset.webgl = 'fallback';
      return;
    }

    let program = null, loc = null, mesh = null, buffers = null;
    let running = false, rafId = 0, contextLost = false;
    let yaw = -0.24, pitch = 0.06;
    let pointerX = 0, pointerY = 0;
    let startTime = performance.now();
    let needsStaticDraw = true;

    const CAM_Z = 4.22;
    const FOV = (30 * Math.PI) / 180;

    function compileShader(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader) || 'shader compile failed';
        gl.deleteShader(shader);
        throw new Error(message);
      }
      return shader;
    }

    function setupGL() {
      const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'program link failed');
      }

      loc = {
        aPos: gl.getAttribLocation(program, 'aPos'),
        aNormal: gl.getAttribLocation(program, 'aNormal'),
        uMVP: gl.getUniformLocation(program, 'uMVP'),
        uModel: gl.getUniformLocation(program, 'uModel'),
        uCam: gl.getUniformLocation(program, 'uCam'),
        uTime: gl.getUniformLocation(program, 'uTime')
      };

      mesh = buildHeartMesh();
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

      buffers = { posBuf, normBuf, idxBuf };

      gl.useProgram(program);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(0, 0, 0, 0);
      gl.uniform3f(loc.uCam, 0, 0, CAM_Z);
    }

    function sizeCanvas() {
      if (!gl) return;
      const rect = stage.getBoundingClientRect();
      const cssSize = Math.min(rect.width, rect.height);
      if (cssSize < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = Math.max(2, Math.round(cssSize * dpr));
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      needsStaticDraw = true;
    }

    function draw(timeSeconds) {
      if (!gl || !program || !buffers) return;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);

      const translate = mat4Translate(0, Math.sin(timeSeconds * 1.05) * 0.032, 0);
      const rotY = mat4RotY(yaw);
      const rotX = mat4RotX(pitch);
      const model = mat4Mul(translate, mat4Mul(rotY, rotX));

      const aspect = canvas.width / canvas.height || 1;
      const proj = mat4Perspective(FOV, aspect, 0.1, 30);
      const view = mat4Translate(0, 0, -CAM_Z);
      const mvp = mat4Mul(proj, mat4Mul(view, model));

      gl.uniformMatrix4fv(loc.uMVP, false, mvp);
      gl.uniformMatrix4fv(loc.uModel, false, model);
      gl.uniform1f(loc.uTime, timeSeconds);

      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.posBuf);
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.normBuf);
      gl.enableVertexAttribArray(loc.aNormal);
      gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.idxBuf);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }

    function frame(now) {
      if (!running) return;
      rafId = requestAnimationFrame(frame);
      if (document.hidden || contextLost) return;

      const t = (now - startTime) / 1000;
      const still = reduceQuery.matches;
      if (still) {
        if (needsStaticDraw) {
          yaw = -0.26;
          pitch = 0.06;
          draw(0);
          needsStaticDraw = false;
        }
        return;
      }

      const targetYaw = Math.sin(t * 0.34) * 0.46 + pointerX * 0.40;
      const targetPitch = 0.07 + pointerY * 0.17 + Math.sin(t * 0.27) * 0.045;
      yaw += (targetYaw - yaw) * 0.055;
      pitch += (targetPitch - pitch) * 0.055;
      draw(t);
    }

    function start() {
      if (running) return;
      running = true;
      startTime = performance.now();
      rafId = requestAnimationFrame(frame);
    }

    try {
      setupGL();
      sizeCanvas();
      // First static-safe frame before revealing the canvas.
      draw(0);
      stage.classList.add('has-webgl');
      root.dataset.webgl = 'ready';
      start();
    } catch (err) {
      stage.classList.remove('has-webgl');
      root.dataset.webgl = 'fallback';
      return;
    }

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        sizeCanvas();
      });
      ro.observe(stage);
    }
    window.addEventListener('resize', sizeCanvas, { passive: true });

    window.addEventListener(
      'pointermove',
      e => {
        pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      },
      { passive: true }
    );

    const onMotionChange = () => {
      needsStaticDraw = true;
      startTime = performance.now();
    };
    if (typeof reduceQuery.addEventListener === 'function') {
      reduceQuery.addEventListener('change', onMotionChange);
    } else if (typeof reduceQuery.addListener === 'function') {
      reduceQuery.addListener(onMotionChange);
    }

    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      contextLost = true;
      stage.classList.remove('has-webgl');
      root.dataset.webgl = 'lost';
    });
    canvas.addEventListener('webglcontextrestored', () => {
      try {
        setupGL();
        sizeCanvas();
        contextLost = false;
        stage.classList.add('has-webgl');
        root.dataset.webgl = 'ready';
        needsStaticDraw = true;
      } catch (err) {
        root.dataset.webgl = 'fallback';
      }
    });
  };
})();
