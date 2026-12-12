/* Webcam, hand tracking, gesture reading and face censoring.
   Everything runs in this browser tab. No picture is stored or sent anywhere.

   Privacy rule: the raw camera frame is never shown. Each frame is censored
   first with a black box, and whenever no face can be located the whole picture
   turns black. Hands are cut out separately (see cutHands). */
(() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODELS = 'https://storage.googleapis.com/mediapipe-models';
  const HAND_MODEL = MODELS + '/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  const FACE_MODEL = MODELS + '/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

  const HOLD_FACE_MS = 450;   // keep covering a face this long after losing it
  const LOST_FACE_MS = 2500;  // then cover the whole picture for this long
  const HOLD_HAND_MS = 280;   // fast punches blur: keep the hand alive briefly

  const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const HOLD_BEHIND_HAND_MS = 1800; // longer when a hand in front of the face explains the loss
  const SHOW_W = 960;         // width of the picture you see
  const SEEK_W = 512;         // smaller copy used for finding hands and faces
  const raw = makeCanvas(SHOW_W, 540);      // uncensored, never attached to the page
  const view = makeCanvas(SHOW_W, 540);     // censored and mirrored, safe to show
  const handView = makeCanvas(SHOW_W, 540); // only the hands, on a clear background
  const mask = makeCanvas(SHOW_W, 540);
  const stencil = makeCanvas(8, 8);         // hand outline from the worker
  const tiny = makeCanvas(9, 9);
  const rawCtx = raw.getContext('2d');
  const viewCtx = view.getContext('2d');
  const handCtx = handView.getContext('2d');
  const maskCtx = mask.getContext('2d');
  const stencilCtx = stencil.getContext('2d');
  const tinyCtx = tiny.getContext('2d');

  let video, stream, vision, busy = false, session = 0, lastVideoTime = -1, lastStamp = 0, lastUpdate = 0, place = { x: 0, y: 0, w: 1600, h: 900 };
  let faces = [], lastFace = 0, fullUntil = 0, expectedFaces = 0, nextId = 1;

  const T = window.Tracker = {
    running: false,
    hasFrame: false,
    hands: [],
    view, handView,
    censorAll: false,      // true: black out the whole picture, not only faces
    coveringAll: true,     // what the last frame actually did
    faceCount: 0,
    frames: 0,             // camera frames processed, for checking speed
    inWorker: false,
    start, stop, update,
  };

  async function start(onStatus) {
    if (T.running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('This browser gives no camera access here. Open the game in Chrome or Edge.');
    }
    onStatus('Waiting for you to allow the camera');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        // Widescreen uses the whole camera sensor on most laptops, so it shows more of the room.
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 }, frameRate: { ideal: 30 }, facingMode: 'user' },
      });
    } catch (e) {
      const why = {
        NotAllowedError: `The camera is blocked. Playing inside the Claude app? It does not allow cameras, so open ${location.href} in Chrome or Edge. Already there? Click the camera icon in the address bar and allow it.`,
        NotFoundError: 'No camera found. Plug one in and try again, or play with a mouse.',
        NotReadableError: 'Another app is using the camera. Close it and try again.',
      };
      throw new Error(why[e.name] || 'The camera did not start (' + e.name + ').');
    }
    try {
      video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
      onStatus('Loading hand tracking (about 20 MB the first time)');
      if (!vision) vision = await loadVision();
    } catch (e) {
      stop();
      console.error(e);
      throw new Error('Hand tracking did not load. Check your internet connection and try again.');
    }
    busy = false;
    T.running = true;
  }

  /* Finds faces and hands in a picture. This function is also sent to the worker
     as text, so it must not use anything from outside itself. */
  function makeVision() {
    let one = null, two = null, face = null, pad = null, turn = 0, both = 0;

    /* Finds the true edge of a hand. Pixels well inside the finger bones always count.
       Pixels near the edge count when their colour matches the nearest finger. */
    function outline(picture, marks) {
      const W = picture.width, H = picture.height, m = marks.map(p => ({ x: p.x * W, y: p.y * H }));
      const far = (a, b) => Math.hypot(m[a].x - m[b].x, m[a].y - m[b].y);
      const span = Math.max(far(0, 9), far(5, 17) * 1.25), edge = span * 0.38;
      const xs = m.map(p => p.x), ys = m.map(p => p.y);
      const x0 = Math.max(0, Math.floor(Math.min(...xs) - edge)), y0 = Math.max(0, Math.floor(Math.min(...ys) - edge));
      const x1 = Math.min(W, Math.ceil(Math.max(...xs) + edge)), y1 = Math.min(H, Math.ceil(Math.max(...ys) + edge));
      if (x1 - x0 < 8 || y1 - y0 < 8) return null;
      const k = Math.min(1, 170 / Math.max(x1 - x0, y1 - y0)), w = Math.ceil((x1 - x0) * k), h = Math.ceil((y1 - y0) * k);
      pad = pad || new OffscreenCanvas(170, 170).getContext('2d', { willReadFrequently: true });
      pad.drawImage(picture, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
      const px = pad.getImageData(0, 0, w, h).data, S = span * k;
      const at = p => [(p.x - x0) * k, (p.y - y0) * k];
      const bones = [];
      const bone = (a, b, r) => bones.push({ ax: a[0], ay: a[1], dx: b[0] - a[0], dy: b[1] - a[1], r: r * S });
      const q = m.map(at), past = (a, b, t) => [b[0] + (b[0] - a[0]) * t, b[1] + (b[1] - a[1]) * t];
      for (const f of [1, 5, 9, 13, 17]) for (let i = 0; i < 3; i++) {
        bone(q[f + i], i === 2 ? past(q[f + 1], q[f + 3], 0.1) : q[f + i + 1], (f === 1 ? 0.14 : f === 17 ? 0.1 : 0.12) * (1 - i * 0.1));
      }
      for (const [i, j] of [[0, 5], [0, 9], [0, 13], [0, 17], [5, 9], [9, 13], [13, 17], [1, 5], [0, 1]]) bone(q[i], q[j], 0.15);
      bone(q[0], past(q[9], q[0], 0.2), 0.24);
      for (const b of bones) { // average colour along the bone
        let R = 0, G = 0, B = 0, n = 0;
        for (let t = 0.15; t < 1; t += 0.175) {
          const x = Math.round(b.ax + b.dx * t), y = Math.round(b.ay + b.dy * t);
          if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
          const i = (y * w + x) * 4; R += px[i]; G += px[i + 1]; B += px[i + 2]; n++;
        }
        n = n || 1; R /= n; G /= n; B /= n;
        b.Y = 0.3 * R + 0.59 * G + 0.11 * B; b.U = B - b.Y; b.V = R - b.Y; b.len = b.dx * b.dx + b.dy * b.dy || 1;
      }
      const first = new Float32Array(w * h), reach = S * 0.13, core = -S * 0.035;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        let best = 1e9, near = null;
        for (const b of bones) {
          const ex = x - b.ax, ey = y - b.ay, t = Math.max(0, Math.min(1, (ex * b.dx + ey * b.dy) / b.len));
          const cx = ex - b.dx * t, cy = ey - b.dy * t, d = Math.sqrt(cx * cx + cy * cy) - b.r;
          if (d < best) { best = d; near = b; }
        }
        if (best < core) { first[i] = 1; continue; }
        if (best > reach) continue;
        const R = px[i * 4], G = px[i * 4 + 1], B = px[i * 4 + 2], Y = 0.3 * R + 0.59 * G + 0.11 * B;
        const colour = Math.hypot(B - Y - near.U, R - Y - near.V) / 21 + Math.abs(Y - near.Y) / 80;
        first[i] = Math.max(0, Math.min(1, (1.4 - colour - Math.max(0, best) / reach * 0.9) / 0.5));
      }
      const alpha = new Uint8ClampedArray(w * h * 4);
      const ax = (q[0][0] - q[9][0]) / S, ay = (q[0][1] - q[9][1]) / S; // direction of the arm
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // smooth out speckles
        let sum = 0, n = 0;
        for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { sum += first[j * w + i]; n++; }
        const v = sum / n, arm = ((x - q[0][0]) * ax + (y - q[0][1]) * ay) / S;
        const fade = Math.max(0, Math.min(1, (0.34 - arm) / 0.24)); // the wrist fades out instead of ending in a straight cut
        alpha[(y * w + x) * 4 + 3] = 255 * fade * Math.max(0, Math.min(1, (v - 0.3) / 0.5));
      }
      return { alpha, w, h, x: x0 / W, y: y0 / H, wide: (x1 - x0) / W, high: (y1 - y0) / H };
    }

    // A tracker that skipped frames starts from an old hand position and bends the first result.
    // So the tracker about to take over runs once unused, and its next result counts.
    function findHands(picture, stamp) {
      if (both > 0) {
        const r = two.detectForVideo(picture, stamp);
        both = r.landmarks.length > 1 ? 4 : both - 1;
        if (!both) one.detectForVideo(picture, stamp);
        return r;
      }
      const r = one.detectForVideo(picture, stamp);
      if (++turn % 10 === 0 && two.detectForVideo(picture, stamp).landmarks.length > 1) both = 4;
      return r;
    }

    return {
      async load({ lib, handModel, faceModel }) {
        const { FilesetResolver, HandLandmarker, FaceDetector } = await import(lib + '/vision_bundle.mjs');
        const files = await FilesetResolver.forVisionTasks(lib + '/wasm');
        const onGpuOrCpu = async make => {
          try { return await make('GPU'); } catch (e) { console.warn('GPU not available, using CPU', e); return make('CPU'); }
        };
        // A tracker told to follow two hands searches the whole picture again on every frame
        // while it sees only one, which takes almost twice as long. So a one-hand tracker does
        // the work, and the two-hand tracker looks for a second hand now and then.
        const tracker = numHands => onGpuOrCpu(delegate => HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: handModel, delegate },
          runningMode: 'VIDEO', numHands,
          minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.4,
        }));
        one = await tracker(1);
        two = await tracker(2);
        try {
          face = await onGpuOrCpu(delegate => FaceDetector.createFromOptions(files, {
            baseOptions: { modelAssetPath: faceModel, delegate },
            runningMode: 'VIDEO', minDetectionConfidence: 0.3,
          }));
        } catch (e) { console.warn('Face detector did not load. The whole picture stays covered.', e); }
      },
      // faces is null when the check could not run. The page then covers everything.
      detect(picture, stamp) {
        let faces = null, hands = null;
        try { if (face) faces = face.detectForVideo(picture, stamp).detections.map(d => d.boundingBox); } catch (e) { console.warn(e); }
        try { const r = findHands(picture, stamp); hands = { landmarks: r.landmarks, worldLandmarks: r.worldLandmarks, outlines: r.landmarks.map(m => outline(picture, m)) }; } catch (e) { console.warn(e); }
        return { faces, hands };
      },
    };
  }

  // Runs in a worker so slow tracking never slows the game. Falls back to this page.
  async function loadVision() {
    const config = { lib: LIB, handModel: HAND_MODEL, faceModel: FACE_MODEL };
    try {
      const code = `const vision = (${makeVision})();
        onmessage = async ({ data }) => {
          if (data.config) {
            try { await vision.load(data.config); postMessage({ ready: true }); } catch (e) { postMessage({ error: String(e) }); }
          } else {
            const found = vision.detect(data.picture, data.stamp);
            postMessage({ found, picture: data.picture }, [data.picture]);
          }
        };`;
      const worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const ask = (message, transfer) => new Promise((ok, fail) => {
        worker.onmessage = ({ data }) => data.error ? fail(new Error(data.error)) : ok(data);
        worker.onerror = e => fail(new Error(e.message || 'worker failed'));
        worker.postMessage(message, transfer || []);
      });
      await ask({ config });
      T.inWorker = true;
      return { detect: (picture, stamp) => ask({ picture, stamp }, [picture]) };
    } catch (e) {
      console.warn('Tracking runs on the page because the worker failed.', e);
      const local = makeVision();
      await local.load(config);
      T.inWorker = false;
      return { detect: async (picture, stamp) => ({ found: local.detect(picture, stamp), picture }) };
    }
  }

  function stop() {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    session++;
    T.running = false;
    T.hasFrame = false;
    T.hands.forEach(h => { h.gone = true; });
    T.hands = [];
    faces = [];
    fullUntil = 0;
    lastFace = 0;
    expectedFaces = 0;
    lastVideoTime = -1;
  }

  /* Call once per game frame. where is the rectangle the picture fills on the stage. */
  function update(where) {
    place = where;
    if (!T.running) return;
    const now = performance.now(), dt = Math.min(0.05, (now - lastUpdate) / 1000);
    lastUpdate = now;
    nextFrame();
    T.hands = T.hands.filter(h => {
      if (now - h.seen > HOLD_HAND_MS) h.gone = true;
      return !h.gone;
    });
    for (const h of T.hands) glide(h, now, dt);
  }

  function nextFrame() {
    if (busy || !T.running || video.readyState < 2 || video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    busy = true;
    readFrame(session, performance.now()).catch(e => console.warn(e)).finally(() => { busy = false; nextFrame(); });
  }

  async function readFrame(mySession, taken) {
    const h = Math.round(SHOW_W * video.videoHeight / video.videoWidth);
    if (raw.height !== h) raw.height = h;
    rawCtx.drawImage(video, 0, 0, SHOW_W, h); // stays hidden until this same frame is checked
    const frame = await createImageBitmap(raw, { resizeWidth: SEEK_W, resizeHeight: Math.round(SEEK_W * h / SHOW_W) });
    const stamp = lastStamp = Math.max(taken, lastStamp + 1);
    const { found, picture } = await vision.detect(frame, stamp);
    picture.close();
    if (mySession !== session || !T.running) return;
    if (view.height !== h) for (const cv of [view, handView, mask]) cv.height = h;
    const now = performance.now();
    if (found.hands) readHands(found.hands, taken, now);
    censor(found.faces, now);
    cutHands(now);
    T.frames++;
  }

  // Tracking gives about 20 to 30 readings a second. Move smoothly between them,
  // and look slightly ahead so the game does not trail the real hand.
  function glide(h, now, dt) {
    const ahead = Math.min(0.045, (now - h.seen) / 1000), k = 1 - Math.exp(-dt * 34);
    h.px = h.x;
    h.py = h.y;
    const dx = h.vx * ahead, dy = h.vy * ahead;
    h.x += (h.tx + dx - h.x) * k;
    h.y += (h.ty + dy - h.y) * k;
    h.lm = h.lm.map((p, i) => ({ x: p.x + (h.target[i].x + dx - p.x) * k, y: p.y + (h.target[i].y + dy - p.y) * k }));
  }

  /* ---------- face censoring ---------- */

  function censor(found, now) {
    const w = raw.width, h = raw.height;
    const k = SHOW_W / SEEK_W;
    const boxes = mergeBoxes((found || []).map(b => {
      // The detector boxes eyebrows to chin. Grow it to hair, ears and neck.
      const box = { x: (b.originX - b.width * 0.25) * k, y: (b.originY - b.height * 0.5) * k, w: b.width * 1.5 * k, h: b.height * 1.75 * k, seen: now };
      const core = { x: (b.originX - b.width * 0.1) * k, y: (b.originY - b.height * 0.15) * k, w: b.width * 1.2 * k, h: b.height * 1.2 * k };
      return Object.assign(box, { home: { x: box.x, y: box.y, w: box.w, h: box.h }, cores: [core] });
    }));
    // Each found face accounts for one remembered face, so a second person standing close by
    // is not forgotten. A remembered face that lies fully under a new box needs no box of its own.
    const matched = new Set();
    for (const b of boxes) {
      let best = null, least = 1e9;
      for (const old of faces) {
        const dx = Math.abs(b.x + b.w / 2 - old.x - old.w / 2), dy = Math.abs(b.y + b.h / 2 - old.y - old.h / 2);
        if (!matched.has(old) && dx < (b.w + old.w) / 2.4 && dy < (b.h + old.h) / 2.4 && dx + dy < least) { best = old; least = dx + dy; }
      }
      if (best) matched.add(best);
    }
    const fresh = boxes.slice();
    const under = old => old.cores.every(c => fresh.some(b => c.x >= b.x && c.y >= b.y && c.x + c.w <= b.x + b.w && c.y + c.h <= b.y + b.h));
    for (const old of faces) {
      if (matched.has(old) || under(old)) continue;
      // A hand in front of a face hides it from the detector. Then keep the box longer
      // and let it grow, instead of blacking out the whole picture on every punch.
      const b = old.home, behind = T.hands.some(q => q.seen === now && q.marks.filter(p => inBox({ x: w - p.x, y: p.y }, old)).length >= 5);
      const lost = now - old.seen;
      if (lost < (behind ? HOLD_BEHIND_HAND_MS : HOLD_FACE_MS)) {
        const g = 0.05 + 0.25 * lost / HOLD_BEHIND_HAND_MS;
        boxes.push({ x: b.x - b.w * g, y: b.y - b.h * g, w: b.w * (1 + 2 * g), h: b.h * (1 + 2 * g), seen: old.seen, home: b, cores: old.cores });
      } else {
        fullUntil = now + LOST_FACE_MS;
      }
    }
    faces = boxes;
    const count = fresh.length;
    if (count >= expectedFaces && count > 0) { fullUntil = 0; expectedFaces = count; }
    if (now > fullUntil && fullUntil) { expectedFaces = count; fullUntil = 0; }
    T.faceCount = count;
    if (count || !lastFace) lastFace = now;
    T.coveringAll = T.censorAll || !faces.length || now < fullUntil;

    viewCtx.save();
    viewCtx.translate(w, 0);
    viewCtx.scale(-1, 1);
    viewCtx.fillStyle = '#000';
    if (T.coveringAll) viewCtx.fillRect(0, 0, w, h);
    else {
      viewCtx.drawImage(raw, 0, 0);
      for (const f of faces) viewCtx.fillRect(f.x, f.y, f.w, f.h);
    }
    viewCtx.restore();
    T.hasFrame = true;
  }

  // One face is sometimes found twice. Join boxes whose centres lie inside each other.
  function mergeBoxes(list) {
    const out = [];
    for (const b of list) {
      const o = out.find(q => Math.abs(b.x + b.w / 2 - q.x - q.w / 2) < Math.max(b.w, q.w) / 2 &&
                              Math.abs(b.y + b.h / 2 - q.y - q.h / 2) < Math.max(b.h, q.h) / 2);
      if (!o) { out.push(b); continue; }
      const x = Math.min(b.x, o.x), y = Math.min(b.y, o.y);
      o.w = Math.max(b.x + b.w, o.x + o.w) - x; o.h = Math.max(b.y + b.h, o.y + o.h) - y; o.x = x; o.y = y;
      o.home = { x: o.x, y: o.y, w: o.w, h: o.h };
      o.cores = o.cores.concat(b.cores);
    }
    return out;
  }

  /* ---------- cutting out the real hands ----------
     The hands are shown in front of the game, so they are copied from the raw
     frame. Tracking can mistake a face for a hand, which would show the face.
     So a hand is trusted only once it is seen away from every face, or moves
     across a visible face. A mistaken hand sticks to the face and never does.
     An untrusted hand is drawn from a 9 by 9 pixel blur. So is the part of any hand that
     lies on a face the detector sees in this very frame, because then the hand may be
     behind the face. A hand that really covers the face hides it from the detector. */

  const inBox = (p, f) => p.x > f.x && p.x < f.x + f.w && p.y > f.y && p.y < f.y + f.h;

  function checkTrust(hand, boxes, now) {
    const f = boxes.find(q => inBox(hand.spot, q));
    if (!f) {
      hand.anchor = null;
      if ((faces.length && now >= fullUntil) || (!faces.length && now - lastFace > 3000)) hand.trusted = true;
      return;
    }
    if (f.seen !== now) return; // judge only against a face that is visible right now
    const rx = (hand.spot.x - f.x) / f.w, ry = (hand.spot.y - f.y) / f.w, a = hand.anchor;
    if (!a) hand.anchor = { rx, ry, t: now };
    else if (Math.hypot(rx - a.rx, ry - a.ry) > 0.35) { hand.trusted = true; hand.anchor = { rx, ry, t: now }; }
    else if (now - a.t > 5000) hand.trusted = false;
  }

  function cutHands(now) {
    const w = raw.width, h = raw.height;
    const boxes = faces.map(f => ({ x: w - f.x - f.w, y: f.y, w: f.w, h: f.h, seen: f.seen })); // mirrored like the hands
    handCtx.clearRect(0, 0, w, h);
    for (const hand of T.hands) {
      if (hand.seen !== now) continue;
      checkTrust(hand, boxes, now);
      const o = hand.outline, g = maskCtx;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, h);
      if (hand.trusted && o) {
        if (stencil.width !== o.w || stencil.height !== o.h) { stencil.width = o.w; stencil.height = o.h; }
        stencilCtx.putImageData(new ImageData(o.alpha, o.w, o.h), 0, 0);
        g.save();
        g.translate(w, 0); g.scale(-1, 1);
        g.imageSmoothingQuality = 'high';
        g.drawImage(stencil, o.x * w, o.y * h, o.wide * w, o.high * h);
        g.restore();
        for (const f of boxes) { // colours can not tell a hand from a face, so hug the bones there
          g.save();
          g.beginPath(); g.rect(f.x, f.y, f.w, f.h); g.clip();
          g.clearRect(f.x, f.y, f.w, f.h);
          handShape(hand.marks, hand.span, 0.8);
          g.restore();
        }
      } else handShape(hand.marks, hand.span, 0.85);
      g.globalCompositeOperation = 'source-in';
      g.save();
      g.translate(w, 0); g.scale(-1, 1);
      const m = hand.span * 2, x = Math.max(0, w - hand.spot.x - m), y = Math.max(0, hand.spot.y - m); // a square around the whole hand
      const sw = Math.max(1, Math.min(w, w - hand.spot.x + m) - x), sh = Math.max(1, Math.min(h, hand.spot.y + m) - y);
      const blurred = () => {
        tinyCtx.drawImage(raw, x, y, sw, sh, 0, 0, 9, 9);
        g.imageSmoothingEnabled = true;
        g.drawImage(tiny, x, y, sw, sh);
      };
      if (!hand.trusted) blurred();
      else {
        g.drawImage(raw, 0, 0);
        const cores = faces.filter(f => f.seen === now).flatMap(f => f.cores).filter(f => f.x < x + sw && f.x + f.w > x && f.y < y + sh && f.y + f.h > y);
        if (cores.length) {
          g.globalCompositeOperation = 'source-atop';
          g.beginPath();
          for (const f of cores) g.rect(f.x, f.y, f.w, f.h);
          g.clip();
          blurred();
        }
      }
      g.restore();
      handCtx.drawImage(mask, 0, 0);
    }
  }

  // Fills the outline of a hand: palm, five tapering fingers and a little wrist.
  function handShape(m, span, fat) {
    const g = maskCtx;
    g.fillStyle = g.strokeStyle = '#000';
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    [0, 1, 5, 9, 13, 17].forEach((k, i) => i ? g.lineTo(m[k].x, m[k].y) : g.moveTo(m[k].x, m[k].y));
    g.closePath();
    g.lineWidth = span * 0.27 * fat;
    g.fill(); g.stroke();
    for (const base of [1, 5, 9, 13, 17]) {
      for (let k = base; k < base + 3; k++) {
        g.lineWidth = span * (base === 1 ? 0.29 : base === 17 ? 0.21 : 0.25) * (1 - (k - base) * 0.09) * fat;
        g.beginPath(); g.moveTo(m[k].x, m[k].y); g.lineTo(m[k + 1].x, m[k + 1].y); g.stroke();
      }
    }
    const dx = m[0].x - m[9].x, dy = m[0].y - m[9].y;
    g.lineWidth = span * 0.5 * fat;
    g.beginPath(); g.moveTo(m[0].x - dx * 0.2, m[0].y - dy * 0.2); g.lineTo(m[0].x + dx * 0.22, m[0].y + dy * 0.22); g.stroke();
  }

  /* ---------- hands and gestures ---------- */

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // How far a fingertip reaches from the wrist compared with its middle knuckle.
  // Measured on sample photos: folded fingers give 0.7 to 1.05, straight ones about 1.35.
  const FOLDED = 1.12, STRAIGHT = 1.2;

  // p holds the 3D points, flat the same points as seen in the picture, span the palm size there.
  function readPose(p, before, flat, span) {
    const reach = [5, 9, 13, 17].map(k => dist(p[k + 3], p[0]) / (dist(p[k + 1], p[0]) || 1));
    const folded = reach.map(r => r < FOLDED), straight = reach.map(r => r > STRAIGHT);
    const size = dist(p[0], p[9]) || 1;
    // In a pinch the finger curves to meet the thumb. A flat hand with the thumb resting beside
    // a straight finger is not one, unless the tips nearly touch. 1 means a perfectly straight finger.
    const line = k => dist(p[k], p[k + 3]) / (dist(p[k], p[k + 1]) + dist(p[k + 1], p[k + 2]) + dist(p[k + 2], p[k + 3]) || 1);
    const was = before === 'pinch';
    const meets = k => {
      const gap = dist(p[4], p[k + 3]) / size, curved = line(k) < (was ? 0.91 : 0.89);
      // The 3D guess is sometimes far off for touching tips, so a curved finger may also meet the thumb in the picture.
      return gap < (curved ? (was ? 0.5 : 0.38) : (was ? 0.3 : 0.23)) || (curved && dist2(flat[4], flat[k + 3]) / span < (was ? 0.32 : 0.22));
    };
    if (folded.every(Boolean)) return 'fist';
    if (meets(5)) return 'pinch';
    if (meets(9) && (straight[2] || straight[3])) return 'pinch';
    if (straight[0] && folded[1] && folded[2] && folded[3]) return 'gun';
    if (straight.filter(Boolean).length >= 3) return 'open';
    return 'loose';
  }

  // Remembers where a hand is inside the camera frame, for cutting it out.
  function settle(hand, marks, span, outline) {
    const spot = { x: 0, y: 0 };
    for (const k of [0, 5, 9, 13, 17]) { spot.x += marks[k].x / 5; spot.y += marks[k].y / 5; }
    Object.assign(hand, { marks, span, spot, outline });
  }

  function readHands(result, taken, now) {
    const s = place.w / raw.width;
    const unused = new Set(T.hands);
    result.landmarks.forEach((marks, i) => {
      const inFrame = marks.map(m => ({ x: (1 - m.x) * raw.width, y: m.y * raw.height }));
      const lm = marks.map(m => ({ x: place.x + (1 - m.x) * place.w, y: place.y + m.y * place.h }));
      const palm = { x: 0, y: 0 };
      for (const k of [0, 5, 9, 13, 17]) { palm.x += lm[k].x / 5; palm.y += lm[k].y / 5; }
      const size = Math.max(dist2(lm[0], lm[9]), dist2(lm[5], lm[17]) * 1.25);
      let hand = null, best = place.w * 0.38;
      for (const h of unused) {
        const d = Math.hypot(h.tx - palm.x, h.ty - palm.y);
        if (d < best) { best = d; hand = h; }
      }
      const world = result.worldLandmarks[i];
      if (!hand) {
        hand = { id: nextId++, x: palm.x, y: palm.y, px: palm.x, py: palm.y, tx: palm.x, ty: palm.y, vx: 0, vy: 0, jab: 0,
                 size, lm, target: lm, taken, pose: readPose(world, '', inFrame, size / s), poseNext: '', poseCount: 0, seen: now, trigger: true, armed: true };
        settle(hand, inFrame, size / s, result.outlines[i]);
        T.hands.push(hand);
        return;
      }
      unused.delete(hand);
      const dt = Math.max(0.008, (taken - hand.taken) / 1000);
      const nvx = (palm.x - hand.tx) / dt, nvy = (palm.y - hand.ty) / dt;
      const speed = Math.hypot(nvx, nvy);
      const a = Math.min(0.95, 0.4 + speed / 1500);   // steady when slow, direct when fast
      hand.target = lm.map((q, k) => ({ x: hand.target[k].x + (q.x - hand.target[k].x) * a, y: hand.target[k].y + (q.y - hand.target[k].y) * a }));
      hand.tx += (palm.x - hand.tx) * a;
      hand.ty += (palm.y - hand.ty) * a;
      hand.vx += (nvx - hand.vx) * 0.65;
      hand.vy += (nvy - hand.vy) * 0.65;
      const newSize = hand.size + (size - hand.size) * 0.5;
      hand.jab += ((newSize - hand.size) / hand.size / dt - hand.jab) * 0.6;
      hand.size = newSize;
      hand.seen = now;
      hand.taken = taken;
      settle(hand, inFrame, size / s, result.outlines[i]);
      const pose = readPose(world, hand.pose, inFrame, size / s);
      if (pose === hand.pose) hand.poseCount = 0;
      else {
        hand.poseCount = pose === hand.poseNext ? hand.poseCount + 1 : 1;
        hand.poseNext = pose;
        // ask for two matching readings, unless readings come slowly
        if (hand.poseCount >= 2 || dt > 0.055) { hand.pose = pose; hand.poseCount = 0; }
      }
    });
  }
})();
