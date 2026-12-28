(() => {
  const stage = document.querySelector('.stage');
  if (!stage) return;
  const rig = stage.querySelector('.rig');
  const canvas = stage.querySelector('canvas');
  const titleEl = stage.querySelector('.scene-title');
  const rockLeftEl = stage.querySelector('.rock.left');
  const rockRightEl = stage.querySelector('.rock.right');
  const links = [...stage.querySelectorAll('.anchors a')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  const hero = stage.closest('.hero');
  const header = document.querySelector('.site-header');
  const showcase = stage.querySelector('.lens-showcase');
  const sample = showcase.querySelector('img');
  const anchors = stage.querySelector('.anchors');
  const pin = stage.closest('.hero-pin');
  const narrow = matchMedia('(max-width: 760px), (max-aspect-ratio: 4/5)');
  let progress = 0, storyFrame = 0, storyVisible = true;
  const clamp01 = value => Math.max(0, Math.min(1, value));

  // Exact, reversible exposure windows. No accumulated scroll deltas or timers.
  function exposure(p, from, to) {
    const t = clamp01((p - from) / (to - from));
    return t * t * (3 - 2 * t);
  }

  function expose() {
    storyFrame = 0;
    if (motion.matches || document.hidden || showcase.hidden) return;
    const travel = hero.offsetHeight - pin.offsetHeight;
    const p = clamp01((header.offsetHeight - hero.getBoundingClientRect().top) / Math.max(1, travel));
    progress = p;
    const split = exposure(p, .05, .44);
    const zoom = exposure(p, .2, .66);
    const iris = exposure(p, .43, .76);
    const settle = exposure(p, .48, .84);
    const copy = exposure(p, .65, .82);
    const mobileLayout = narrow.matches;
    const set = (key, value, unit = '') => stage.style.setProperty('--' + key, value.toFixed(4) + unit);
    set('pass', p);
    set('surface-alpha', 1 - exposure(p, .59, .76));
    set('type-scale', 1 - .22 * split);
    set('type-alpha', 1 - exposure(p, .14, .46));
    set('left-drift', -120 * split, '%');
    set('right-drift', 125 * split, '%');
    set('poster', 1 - .87 * exposure(p, .25, .56));
    set('nav-alpha', 1 - exposure(p, .04, .22));
    set('turn', -16 + 78 * split, 'deg');
    set('dial-alpha', (.25 + .42 * split) * (1 - zoom));
    set('magnify', 1 + zoom * 2.25);
    set('opening', 84 * iris, '%');
    set('slide', mobileLayout ? 0 : -25 * (1 - settle), 'cqw');
    set('lift', mobileLayout ? 17 * (1 - settle) : 0, 'cqh');
    set('yaw', -34 + settle * 23, 'deg');
    set('roll', -14 + settle * 18, 'deg');
    set('dolly', 1 + (1 - settle) * 2.7);
    set('rear-depth', 34 * (1 - settle), '%');
    set('front-depth', -46 * (1 - settle), '%');
    set('shine', 104 - settle * 113, '%');
    set('glint', 4 * settle * (1 - settle));
    set('caption', copy);
    set('rise', (1 - copy) * 38, 'px');
    anchors.inert = p >= .2;
    showcase.inert = copy < .1;
  }

  function queueExposure() {
    if (!storyFrame && storyVisible && !motion.matches && !document.hidden) {
      storyFrame = requestAnimationFrame(expose);
    }
  }

  function measure() {
    const enabled = !motion.matches && CSS.supports('width', '1cqw') && innerHeight > 410;
    hero.classList.toggle('is-story', enabled);
    hero.style.setProperty('--pin-top', header.offsetHeight + 'px');
    showcase.hidden = !enabled;
    progress = 0;
    if (enabled) expose();
    else {
      showcase.inert = true;
      anchors.inert = false;
    }
  }

  measure();
  // A media override may update CSS without firing change on an existing MediaQueryList.
  const preference = document.createElement('span');
  preference.className = 'motion-probe';
  preference.setAttribute('aria-hidden', 'true');
  hero.append(preference);
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  observer.observe(preference);
  motion.addEventListener('change', measure);
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  window.addEventListener('scroll', queueExposure, { passive: true });
  document.addEventListener('visibilitychange', queueExposure);
  new IntersectionObserver(([entry]) => {
    storyVisible = entry.isIntersecting;
    if (storyVisible) queueExposure();
  }).observe(hero);

  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });
  if (!gl) return;

  const vertexSrc = `
    attribute vec2 param;
    uniform vec2 center;
    uniform vec2 radiusClip;
    varying vec2 localPos;
    void main() {
      localPos = param * 1.72;
      vec2 clip = center + localPos * radiusClip;
      gl_Position = vec4(clip, 0.0, 1.0);
    }
  `;

  const fragmentSrc = `
    precision highp float;
    uniform sampler2D plate;
    uniform sampler2D preview;
    uniform float exposureLevel;
    uniform vec2 center;
    uniform vec2 radiusClip;
    uniform vec2 lightOffset;
    uniform float focus, tilt, roll, yaw, dimOthers, shardId, enter;
    uniform vec3 uPlanes[6];
    uniform vec3 uChips2D[3];
    uniform vec3 uScoopC[3];
    uniform vec3 uScoopR[3];
    uniform vec4 uCrack;
    varying vec2 localPos;

    mat3 rotX(float a) {
      float c = cos(a), s = sin(a);
      return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
    }

    mat3 rotY(float a) {
      float c = cos(a), s = sin(a);
      return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
    }

    mat3 rotZ(float a) {
      float c = cos(a), s = sin(a);
      return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0);
    }

    vec3 mulT(mat3 m, vec3 v) {
      return vec3(dot(m[0], v), dot(m[1], v), dot(m[2], v));
    }

    float smax(float a, float b, float k) {
      float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
      return mix(b, a, h) + k * h * (1.0 - h);
    }

    // Branchless fractured plate-glass 2D silhouette with conchoidal edge bites ("сколы")
    float sdShard2D(vec2 p) {
      const float k = 0.004;
      const float kc = 0.006;
      float d = dot(p, uPlanes[0].xy) - uPlanes[0].z;
      d = smax(d, dot(p, uPlanes[1].xy) - uPlanes[1].z, k);
      d = smax(d, dot(p, uPlanes[2].xy) - uPlanes[2].z, k);
      d = smax(d, dot(p, uPlanes[3].xy) - uPlanes[3].z, k);
      d = smax(d, dot(p, uPlanes[4].xy) - uPlanes[4].z, k);
      d = smax(d, dot(p, uPlanes[5].xy) - uPlanes[5].z, k);
      d = smax(d, -(length(p - uChips2D[0].xy) - uChips2D[0].z), kc);
      d = smax(d, -(length(p - uChips2D[1].xy) - uChips2D[1].z), kc);
      d = smax(d, -(length(p - uChips2D[2].xy) - uChips2D[2].z), kc);
      return d;
    }

    float sdSegment2D(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
      return length(pa - ba * h);
    }

    float crackDist2D(vec2 p) {
      return sdSegment2D(p, uCrack.xy, uCrack.zw);
    }

    float sdEllipsoidScoop(vec3 p, vec3 c, vec3 r) {
      vec3 pr = (p - c) / r;
      float k0 = length(pr);
      float k1 = length(pr / r);
      return (k0 * (k0 - 1.0)) / max(k1, 1e-4);
    }

    // Sculpted 3D conchoidal rim bevels ("сколы"): carves angled crescent scoops strictly along fractured outer edges
    vec2 evalChipBevels(vec3 p) {
      float c1 = sdEllipsoidScoop(p, uScoopC[0], uScoopR[0]);
      float c2 = sdEllipsoidScoop(p, uScoopC[1], uScoopR[1]);
      float c3 = sdEllipsoidScoop(p, uScoopC[2], uScoopR[2]);
      float scoop = min(c1, min(c2, c3));
      float edgeWave = min(
        length(p.xy - uScoopC[0].xy),
        min(length(p.xy - uScoopC[1].xy), length(p.xy - uScoopC[2].xy))
      );
      return vec2(scoop, edgeWave);
    }

    // 3D thick plate glass slab sculpted with conchoidal rim chips & subtle Wallner ripples along edges
    float sdShard(vec3 p) {
      float poly = sdShard2D(p.xy);
      const float halfThick = 0.094;
      const float B = 0.014;
      vec2 q = vec2(poly + B, abs(p.z) - (halfThick - B));
      float d = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - B;

      vec2 sc = evalChipBevels(p);
      d = smax(d, -sc.x, 0.004);

      // Subtle Wallner fracture ripples strictly near broken edges & conchoidal scoops
      float rimZone = max(smoothstep(0.040, 0.0, abs(sc.x)), smoothstep(-0.028, 0.006, poly));
      float wallner = 0.0012 * sin(sc.y * 54.0 + p.x * 12.0 - p.y * 10.0) * rimZone;
      // Subtle refractive step crease (non-glowing natural glass cleave)
      float cd = crackDist2D(p.xy);
      float crackStep = -0.0012 * exp(-pow(cd / 0.009, 2.0)) * smoothstep(0.03, 0.08, abs(p.z));
      // Keep the glint, but flatten the groove under the illuminated print.
      if (shardId == 1.0) crackStep *= 1.0 - smoothstep(0.0, 0.75, exposureLevel);
      return d + wallner + crackStep;
    }

    vec3 calcNormal(vec3 p) {
      const float e = 0.0014;
      vec2 k = vec2(1.0, -1.0);
      return normalize(
        k.xyy * sdShard(p + k.xyy * e) +
        k.yyx * sdShard(p + k.yyx * e) +
        k.yxy * sdShard(p + k.yxy * e) +
        k.xxx * sdShard(p + k.xxx * e)
      );
    }

    // Thin-film interference petrol iridescence (cobalt -> cyan -> violet -> amber)
    vec3 thinFilm(float opd) {
      vec3 irid = 0.5 + 0.5 * cos(6.28318 * (opd * vec3(1.0, 1.19, 1.44) + vec3(0.05, 0.22, 0.43)));
      return pow(clamp(irid, 0.0, 1.0), vec3(1.22));
    }

    vec3 studioEnv(vec3 dir, vec3 petrol, vec2 lOff) {
      vec3 d = normalize(vec3(dir.xy + lOff * 0.42, dir.z));
      // High-contrast studio key softboxes + pinpoint razor edge glints steered by pointer light
      float stripTop = exp(-pow((d.y + 0.36 * d.x - 0.60) / 0.036, 2.0)) * smoothstep(-0.45, 0.75, d.x);
      float stripSide = exp(-pow((d.x - 0.42 * d.y - 0.66) / 0.032, 2.0)) * smoothstep(-0.35, 0.80, d.y);
      float stripRim = exp(-pow((d.y - 0.44 * d.x + 0.70) / 0.040, 2.0)) * smoothstep(0.45, -0.68, d.x);
      float razorPin = exp(-pow((d.y + 0.25 * d.x - 0.74) / 0.016, 2.0)) * smoothstep(-0.2, 0.85, d.x);
      float edgeKick = pow(max(0.0, 1.0 - abs(d.z)), 7.0) * smoothstep(-0.05, 0.95, d.y + 0.45 * d.x);
      vec3 c = vec3(0.98, 0.99, 1.0) * (stripTop * 1.75 + stripSide * 1.15 + razorPin * 1.40 + edgeKick * 0.95);
      c += mix(vec3(0.90, 0.97, 1.0), petrol, 0.74) * (stripRim * 1.35 + edgeKick * 0.42);
      return c;
    }

    vec3 sampleBackdrop(vec3 pExitWorld, vec3 dirWorld, vec3 petrol, vec2 lOff) {
      const float planeZ = -0.72;
      if (dirWorld.z >= -0.04) {
        return studioEnv(dirWorld, petrol, lOff) * 0.55;
      }
      float tPlane = (planeZ - pExitWorld.z) / dirWorld.z;
      vec2 hitXY = pExitWorld.xy + dirWorld.xy * tPlane;
      vec2 hitLocal = hitXY * (2.65 / (0.92 * (3.35 - planeZ)));
      vec2 uv = (center + hitLocal * radiusClip) * 0.5 + 0.5;
      vec3 background = texture2D(plate, clamp(uv, 0.002, 0.998)).rgb;
      if (exposureLevel > 0.0 && shardId == 1.0) {
        vec2 printUV = vec2(0.5, 0.58) + hitLocal * vec2(0.61, 0.305);
        vec3 screen = texture2D(preview, clamp(printUV, 0.002, 0.998)).rgb;
        return mix(background, screen, exposureLevel);
      }
      return background;
    }

    vec3 sampleSpectral(vec3 p1, vec3 rdL, vec3 n1, vec3 n2, float tIn, float ior, mat3 rotM, vec3 petrol, vec2 lOff) {
      vec3 rdIn = refract(rdL, n1, 1.0 / ior);
      vec3 pExit = p1 + rdIn * (0.010 + tIn);
      vec3 rdOut = refract(rdIn, -n2, ior);
      float tir = 0.0;
      if (dot(rdOut, rdOut) < 0.001) {
        rdOut = reflect(rdIn, -n2);
        tir = 1.0;
      }
      vec3 pW = mulT(rotM, pExit);
      vec3 dirW = normalize(mulT(rotM, rdOut));
      vec3 c = sampleBackdrop(pW, dirW, petrol, lOff);
      if (tir > 0.5) {
        c = mix(c, studioEnv(dirW, petrol, lOff) + vec3(0.76, 0.90, 0.98) * 0.24, 0.62);
      }
      return c;
    }

    void main() {
      vec3 ro = vec3(0.0, 0.0, 3.35);
      vec3 rd = normalize(vec3(localPos * 0.92, -2.65));

      mat3 rotM = rotZ(roll) * rotY(yaw) * rotX(tilt);
      vec3 roL = rotM * ro;
      vec3 rdL = normalize(rotM * rd);

      float b = dot(roL, rdL);
      float cSph = dot(roL, roL) - 1.56 * 1.56;
      float discr = b * b - cSph;

      float tHit = 0.0;
      bool hit = false;
      if (discr >= 0.0) {
        float tStart = max(0.0, -b - sqrt(discr));
        float tEnd = -b + sqrt(discr);
        float invZ = 1.0 / (abs(rdL.z) < 0.0001 ? -0.0001 : rdL.z);
        float tz1 = (0.14 - roL.z) * invZ;
        float tz2 = (-0.14 - roL.z) * invZ;
        tStart = max(tStart, min(tz1, tz2));
        tEnd = min(tEnd, max(tz1, tz2));
        if (tStart <= tEnd) {
          tHit = tStart;
          for (int i = 0; i < 20; i++) {
            vec3 p = roL + rdL * tHit;
            float d = sdShard(p);
            if (d < 0.0012) {
              hit = true;
              break;
            }
            tHit += max(d * 0.65, 0.0015);
            if (tHit > tEnd) break;
          }
        }
      }

      if (!hit) {
        float tPlane0 = -roL.z / rdL.z;
        vec2 p0 = roL.xy + rdL.xy * tPlane0;
        float edgeDist = sdShard2D(p0);
        if (edgeDist > -0.015 && edgeDist < 0.11) {
          float sh = exp(-pow(max(0.0, edgeDist) / 0.044, 2.0)) * 0.48 * enter;
          gl_FragColor = vec4(0.01, 0.01, 0.015, sh);
          return;
        }
        discard;
      }

      vec3 p1 = roL + rdL * tHit;
      vec3 n1 = calcNormal(p1);
      float poly1 = sdShard2D(p1.xy);
      vec2 sc1 = evalChipBevels(p1);
      float isChip = smoothstep(0.032, 0.0, abs(sc1.x));
      float isRimBevel = smoothstep(-0.045, 0.0, poly1);
      float isSide = 1.0 - smoothstep(0.016, 0.074, abs(p1.z));
      float isFracture = max(isChip, max(isRimBevel, isSide));
      float cosV = max(0.0, dot(-rdL, n1));

      // Flowing thin-film petrol OPD across conchoidal chips, rim slope & live light angle
      float opd = 1.05 * (1.0 - cosV) + 0.42 * isChip + 0.34 * p1.x + 0.22 * p1.y + 0.42 * yaw + 0.32 * tilt + 0.24 * shardId + 0.24 * lightOffset.x - 0.18 * lightOffset.y;
      vec3 petrol = thinFilm(opd);

      // Clear optical refraction in center, vivid spectral split on chipped bevels & edges
      float dispMix = max(isFracture, smoothstep(-0.06, 0.0, poly1));
      float iR = mix(1.48, 1.34, dispMix);
      float iY = mix(1.50, 1.44, dispMix);
      float iC = mix(1.54, 1.62, dispMix);
      float iB = mix(1.57, 1.74, dispMix);

      vec3 rdInG = refract(rdL, n1, 1.0 / 1.52);
      vec3 p2 = p1 + rdInG * 0.010;
      float tIn = 0.0;
      for (int i = 0; i < 10; i++) {
        float d = -sdShard(p2);
        if (d < 0.0014 || tIn > 1.8) break;
        tIn += max(d * 0.72, 0.0022);
        p2 = p1 + rdInG * (0.010 + tIn);
      }
      vec3 n2 = calcNormal(p2);
      vec3 rdOutG = refract(rdInG, -n2, 1.52);
      float tirG = 0.0;
      if (dot(rdOutG, rdOutG) < 0.001) {
        rdOutG = reflect(rdInG, -n2);
        tirG = 1.0;
      }
      vec3 p2W = mulT(rotM, p2);
      vec3 dirGW = normalize(mulT(rotM, rdOutG));

      vec3 sG = sampleBackdrop(p2W, dirGW, petrol, lightOffset);
      if (tirG > 0.5) sG = mix(sG, studioEnv(dirGW, petrol, lightOffset) + vec3(0.76, 0.90, 0.98) * 0.22, 0.58);
      vec3 sR = sampleSpectral(p1, rdL, n1, n2, tIn, iR, rotM, petrol, lightOffset);
      vec3 sY = sampleSpectral(p1, rdL, n1, n2, tIn, iY, rotM, petrol, lightOffset);
      vec3 sC = sampleSpectral(p1, rdL, n1, n2, tIn, iC, rotM, petrol, lightOffset);
      vec3 sB = sampleSpectral(p1, rdL, n1, n2, tIn, iB, rotM, petrol, lightOffset);

      vec3 refracted = vec3(
        sR.r * 0.70 + sY.r * 0.30,
        sY.g * 0.16 + sG.g * 0.68 + sC.g * 0.16,
        sC.b * 0.30 + sB.b * 0.70
      );

      // Keep typography registered on the flat face. Retain dispersion at the cuts.
      if (shardId == 1.0 && exposureLevel > 0.0) {
        refracted = mix(refracted, sG, exposureLevel * (1.0 - dispMix));
      }

      // Dual front + back Fresnel + smoked obsidian-crystal ND tint near label core
      float f1 = 0.04 + 0.96 * pow(clamp(1.0 - cosV, 0.0, 1.0), 4.0);
      float f2 = 0.04 + 0.96 * pow(clamp(1.0 - max(0.0, dot(-rdInG, -n2)), 0.0, 1.0), 3.2);

      vec3 reflFrontW = normalize(mulT(rotM, reflect(rdL, n1)));
      vec3 reflBackW = normalize(mulT(rotM, reflect(rdInG, -n2)));

      float coreSmoked = exp(-dot(p1.xy, p1.xy) * 2.1) * 0.36;
      vec3 glassBodyTint = mix(vec3(0.99, 1.0, 1.0), vec3(0.84, 0.95, 0.99), isSide * 0.45);
      vec3 col = mix(refracted * glassBodyTint, vec3(0.025, 0.028, 0.036), coreSmoked);

      // Crisp specular reflections on flat face, intensely sharp along chipped bevels & sidewalls
      vec3 envF = studioEnv(reflFrontW, petrol, lightOffset);
      vec3 envB = studioEnv(reflBackW, petrol, lightOffset);
      col += envF * (f1 * (0.68 + 1.55 * isFracture));
      col += envB * (f2 * (0.36 + 1.05 * isFracture));

      // Concentrated luminous rim & petrol oil-slick interference along cut perimeter & conchoidal chips
      float shoulderRim = smoothstep(-0.034, 0.002, poly1) * 0.78 + isChip * 0.88;
      vec3 rimPetrol = mix(vec3(0.92, 0.98, 1.0), petrol, 0.80 + 0.14 * focus);
      float directionalCatch = 0.42 + 0.78 * max(0.0, n1.y * (0.72 - lightOffset.y * 0.5) + n1.x * (0.52 + lightOffset.x * 0.6) + 0.34);
      col += shoulderRim * rimPetrol * directionalCatch * (0.42 + 0.56 * isSide);

      // Subtle natural silver/cobalt internal cleave glint
      float cd = crackDist2D(p1.xy);
      float crackGlow = exp(-pow(cd / 0.0045, 2.0)) * smoothstep(-0.03, 0.015, -poly1);
      col += crackGlow * mix(vec3(0.96, 0.98, 1.0), petrol, 0.35) * 0.26;

      // Flowing dichroic thin-film petrol sheen across smoked glass face (vivid yet transparent over white letters)
      float flatMask = smoothstep(-0.01, -0.09, poly1) * (1.0 - isChip * 0.65);
      float sheenWave = smoothstep(-0.22, 0.95, reflFrontW.y + 0.46 * reflFrontW.x + 0.32);
      float oilSheen = flatMask * (0.080 + 0.115 * focus) * sheenWave;
      col += oilSheen * mix(vec3(0.66, 0.84, 1.0), petrol, 0.88);

      col += isFracture * focus * 0.26 * rimPetrol;
      col *= mix(1.0, 0.88, dimOthers * (1.0 - focus));

      // Gentle highlight rolloff so razor-bright studio glints stay crisp white
      col = col / (1.0 + col * 0.22);

      // Smooth subpixel anti-aliased edge boundary (no exterior alpha step)
      float edgeAA = smoothstep(0.010, -0.014, poly1 - abs(p1.z) * 0.08);
      gl_FragColor = vec4(col, edgeAA * enter);
    }
  `;

  const SHARDS = [
    {
      planes: new Float32Array([
        -0.3387, -0.9409, 0.6872,
         0.3872, -0.9220, 0.5727,
         0.9948, -0.1015, 0.8820,
        -0.0702,  0.9975, 0.6508,
        -0.8102,  0.5861, 0.7361,
         0.0,     0.0,    9.0,
      ]),
      chips2D: new Float32Array([-0.18, 0.86, 0.36, 0.64, -0.66, 0.38, -0.94, 0.24, 0.26]),
      scoopC: new Float32Array([-0.18, 0.82, 0.145, 0.64, -0.62, -0.145, -0.92, 0.24, 0.148]),
      scoopR: new Float32Array([0.36, 0.22, 0.128, 0.38, 0.24, 0.128, 0.24, 0.28, 0.126]),
      crack: new Float32Array([0.24, 0.36, 0.82, 0.62]),
    },
    {
      planes: new Float32Array([
        -0.6585, -0.7526, 0.8466,
         0.0854, -0.9963, 0.8529,
         0.9573, -0.2890, 0.6391,
         0.8538,  0.5206, 0.7568,
        -0.5704,  0.8214, 0.7338,
        -0.9643,  0.2647, 0.6111,
      ]),
      chips2D: new Float32Array([-0.86, 0.14, 0.38, 0.76, 0.68, 0.36, 0.72, -0.56, 0.30]),
      scoopC: new Float32Array([-0.82, 0.14, 0.145, 0.74, 0.64, -0.145, 0.70, -0.54, 0.148]),
      scoopR: new Float32Array([0.24, 0.36, 0.128, 0.34, 0.30, 0.128, 0.28, 0.26, 0.126]),
      crack: new Float32Array([-0.18, 0.42, 0.26, 0.94]),
    },
    {
      planes: new Float32Array([
        -0.5039, -0.8638, 0.7342,
         0.1266, -0.9919, 0.5893,
         0.8758, -0.4826, 0.7589,
         0.0767,  0.9971, 0.5445,
        -0.7809,  0.6247, 0.7059,
         0.0,     0.0,    9.0,
      ]),
      chips2D: new Float32Array([0.14, 0.78, 0.36, -0.54, -0.72, 0.34, 0.84, -0.44, 0.36]),
      scoopC: new Float32Array([0.14, 0.74, 0.145, -0.54, -0.68, -0.145, 0.82, -0.42, 0.148]),
      scoopR: new Float32Array([0.36, 0.22, 0.128, 0.34, 0.24, 0.128, 0.34, 0.24, 0.126]),
      crack: new Float32Array([-0.62, 0.24, -0.16, 0.52]),
    },
  ];

  function createShader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  }

  const parallelExt = gl.getExtension('KHR_parallel_shader_compile');
  const program = gl.createProgram();
  gl.attachShader(program, createShader(gl.VERTEX_SHADER, vertexSrc));
  gl.attachShader(program, createShader(gl.FRAGMENT_SHADER, fragmentSrc));
  gl.linkProgram(program);

  const verts = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const idx = new Uint16Array([0, 1, 2, 2, 1, 3]);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  let u = null;
  let programReady = false;
  let programFailed = false;

  function ensureProgram() {
    if (programReady) return true;
    if (programFailed) return false;
    if (parallelExt && !gl.getProgramParameter(program, parallelExt.COMPLETION_STATUS_KHR)) {
      return false;
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      programFailed = true;
      return false;
    }
    gl.useProgram(program);
    u = Object.fromEntries(
      ['preview', 'exposureLevel', 'center', 'radiusClip', 'lightOffset', 'tilt', 'roll', 'yaw', 'focus', 'dimOthers', 'shardId', 'enter',
       'uPlanes', 'uChips2D', 'uScoopC', 'uScoopR', 'uCrack']
        .map(k => [k, gl.getUniformLocation(program, k)])
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const paramLoc = gl.getAttribLocation(program, 'param');
    gl.enableVertexAttribArray(paramLoc);
    gl.vertexAttribPointer(paramLoc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.uniform1i(u.preview, 1);
    programReady = true;
    return true;
  }

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const plateCanvas = document.createElement('canvas');
  const pCtx = plateCanvas.getContext('2d');
  // A second optical plane, uploaded once. Never re-upload the backdrop on scroll.
  const preview = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, preview);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.activeTexture(gl.TEXTURE0);
  let previewReady = false;
  sample.decode().then(() => {
    gl.activeTexture(gl.TEXTURE1);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sample);
      // Only the FitBro print is power-of-two. Filter its oblique edges in motion.
      if (sample.naturalWidth === 1024 && sample.naturalHeight === 2048) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const ext = gl.getExtension('EXT_texture_filter_anisotropic');
        if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(2, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      }
      previewReady = true;
    } finally {
      gl.activeTexture(gl.TEXTURE0);
    }
    request();
  }).catch(() => { /* File previews can forbid texture upload; the DOM screen stays available. */ });
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  let plateDirty = true;
  const rockUris = ["data:image/webp;base64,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", "data:image/webp;base64,UklGRoCTAABXRUJQVlA4WAoAAAAQAAAAMwEALwIAQUxQSOYdAAANr8KgkSRFOUYn71/Z0ePMs4aIyImY3b5qs69+21KHWQR4SIJfCPAHAoQ4BAgBPrtiyYDAJuVssMsj9IjDNpLCSMtu4PYV+i+Y4y76CiL6PwG47yjeuD4gqQ7PFRGAJCU+qCAQLQB4SB474/G7uOQvxsX/wgaDxMMigJ1s1wCTcGuMgae15kC0EAH3HNEz6U+it4IxqonN2fI3JO0/4CHVXp5SlOwLC5uptCr2JbRWZuaS5tzJy4oUB4vZCpYTbXFWKAratpES/rDv9hOIiAkgaWMLHcQZUoT+SZteQ+gl5/RxDS3WWwDLtFGyhTarbOHfQ4oWIyQ0S4v+bLAOpj3Ltt1GkrVta+0NkO4eIisz62h9ms/9381jT+uVJTNDuTsJYK9GVWUEBaweaRYRE+Dbtu24bbZtm3MtAKTkOPH91PXznP9h1WWSy5UkEsCaT70XAK09OxExAf+C/7lUJADZv68YVPzE8u8rl6fz3ejvv/pB6+T5R7x/F9Hm+/efV0n83/LbrxPZLu3h6z/7Gon/ffvnY2NEi8v0dL/nBSL7X7d/NLapwTVXXdKLFodI/L+bv8gfGkGYabYbLLg0qPbN3V/JT04C0EBc4vFUsTRfzjH+zvDJ8LNEZmnB2rku6nfXr0/3gc+OXyRoZGwV63L2wRF4qvolEIjeLyEuCkccDqrXaxO+lKHW20vHkpRlC09ljsBr1cM9gguC+NiuzQXh1SQsoZxYkHEYp1ocb0kkY/dTXA+8vTTPfBMQQHjqWI3U8HTGIeONyO5WHsshDno6N7M3AgQzb8vB/tCuM8k3gztTbVwK1H25tkS8OdmhxI6lGHz3MEfCggJo1pYCcVef4+hcgIC7nUsh/ObzjIxFhdDelwLuy7kefBm0s6en4DrQUB6vMi4i9dvZ/mLHMpR/XWqMxKJkO8/+sV1XAeVtjtGxcESTl+LnIlBBoyUuBQRScT/vSyAujQiz5UQas+8/G+fPnucUCAjLU6SXp/5KTZ743lpRw1plT8W/C3NP3KdmTbEWAdT+6Jy7ONpzC8N6VW/n/gdt7ojfPVybrymOz7r9oWHqYxzPJZFrOo8z5Rdw5jj+QD9gzQq1krxexVmjiiYdB64JADOsbMSkC0OZZ5JYG5BLw8EpI96dyjwHsUEvjQ9MeYy8qFJYv6CEVDtnjO9Kg2OT6iHuHfNN5XaN01biIX2tEybgWUy2DVbVGFLjr64AWyRyGyLkOhb8qhYxzZkChG0SgTbj0PhrSQSBCYkGElslUKfpdIdfxzK0ElUHV23CltVafR5ufw3JcP6/P1zx8Y93B6vCpmlge7o9iL92iHi4ZreUckrAtsg0eIvnQ8OmRTBMY6PrdLq/OQ4xvVyJrdOyuUqociMiBQqgINO4TJ/qu2M+5RzTuWpzIFIOhM/YKAXVrth+t9/uwqjqsXx1O6TWilSbsIM0AW1A4/pE6nxz84Sc0pcn/vY+KHxpB0/eqoTdJCnwULB20aJ825+fstERZ5Sn39W3MTm0bFFmYV8p4nBdmQy6nOfj02bOAM7zwa28/O7riHw7FubStD/R4tS4Ihni8dmP98csVTZI50ORLs+niYOhS8wCJOwspVrn2wNWK0M8PI63p3FM9eiCAES01vJVeMVg2v6qSNhjtml6OX5YiQzt6WG8v0kpaa4S/kcxeuuh4jdqKJ7PI7LvERGIOLcbcTkZ9Omq97eD50uNwP9VwL2SX38LjgPJOloy2yMEpMEdD4vJEA/fvHt3c2S6lhBeq3a0dr4Q4yhr1yTHbqeUffTzMjLE56vd3xwTphLC64VHrZV7HwZyvCbL5E7JQEa6/XEJGeLhabi/PTqnEsKbRjhZXzCMspGmht0mVIrf5MK3kqF9/j59dTomTCWEtw5z6J7qIJD5yVLCjitazcP7HHwTGaYfHj6+vx2zv7QQ3l5m7LVEcAiA4YrkewZEVToeKt5Qhvb9493d7XDgVJuwKCmoXSqGUANUoZ1rzXK9a3yNDPrxcnd3yCmmEsLCpAW09eAAkONM5p0TWtN1OOCVRHz+4e7u7jjUawlhjYSpVAygzAqTsPe11LjSxS8Q9fjN6f5mcJS5CWskgTi3PgBEvgqGvRcihPa+4RdFuz7cv78ZiTmwXovH0V746wPzRUi7B0keBaj2E9Hq/8fhZnC/ltB6GKo6++/yL0/JG1zcPUAO1bFCACy+/7d6d5vzSwlh3Yw4zq8Uf2nkGBFJ6CCBVq4jAcTT///823+YzRHCumk5od/wTfjFj8XDuiBynh4eKtBKvf3bn9+1Glg/LSfgzir+ymReGx2d1LXM5wIbvvrtx7EUaRNmjtrSiV84kRBBdMOGNBiYhjw/XYSNegrVXWK/gMLovwzVCvMEY6oKbJQ0x+VJfyjqWe4B8VcBgSBAQNgsjWmeHg7vZvaL9pCVXwUAEQBEbJnJPFq5q+i2LD6SE2PNfDBMV3SbyGdEHizShsFb7Re4vYMJo+35gNn6JS/WJQ4W6c6zd4vIiY3CYFsarY7oeO4AOFj0xHh2WbfoH5YLxppOQxlo6LWs3VFsrGg+xDQbuk1u3yXHYKchx8sg6xaQIcdYE0yKREO3td+RqLESAjwbOm76SJ4w2KqtGjrOfMteYrRCxdBxEQK6Rgtg65mV6ikJI85+iefp7Firdn46N6xV8TVosVisvzFca0X83BMCQy7rFvH2zTeOGeDdaro2ashCHKJPYi1uGHKWwJHqEtFT6RwwEoQSo0vAucNGDDQ3IsJ6RCDJMeQpJRUSfXYpOGLEMICGThtG3RMK2SuOGmkoJuvUqCvEoRL/zqoGq2CvOmgjJhqc6PbJZBwwyBJN7JKsH0h5zHwoRJeJdJxMwoAHPc3oNC+10THgAcEN7BO8oXPAiECGoc/KXmkjBgQpiD0iUnQ5BlxBpYnoMzeiYsiDNgTYJ2SGyCGTw9Br7xBGTAwHxU7hwZwxYqIF0Wf525F3o8YLYK7otOEHcgE4XAKTB9gj0h+eUmDI6W7osgwPjzZmdG8UO0TsxTsDI67GdCG6zIulhiGjwEMGu4Ri6oYRl4KV6pIsDs9jRska0WPC309Po5a8oM9MPyMVjDkxtj4pmUBoyAiYgR0i05GYhBEn6CJ6LH9Uz4FBQ24QO2SlUcSYh9Mr0V/Cahgx5jR5qmB/wP10zzFm4U5L6LCsNbPAmLuQGzpMbmdYxqg7LSB2R8aD6KMmWZ6J7pLlZsoYdDpaMrA7wNbMfdTkHo3qj/K7smnULMCZ6C7JZpYw6jS0ALsDvKYthwaNUmuG/tqrkgVGXUYGuyPbDos+bgQjIPaFyNtFCg0c0Iju7s2SC+PuikBv5ectuXPYCCEGsC9kfjPbhXEnFKbOyGrQA+MuIxt6a3q7JNPAGRS9IXnfchZGzr052BXwLRVrMXCEWTj6ytfzUhAYOTImil05+S17GzoQpcLQ06wsbxh50oqOUEeUgs4zNHIy2mxiP8j82NxDGHkDFKD6AfusWxIGn60JHRXxnjxh+CwM7AbpcaH1wSPR4FA3YHGYtRg8gJwp9uPylpQw/BYSqH5cCxQaPYKqIHqpbDAMP0HFAPWCyOhyjp7MrTr6yXJIjtGnNwTEbsAPwMYPqQSoXijZCef4MWAg3lAAuDtEegQSRp8EWoJeJZLEHvN66xw/kFEgvoZAe3yc736T9kZIEDh8JKKCeo3O3z0rHQ/HPx/2Jme2GD+jNIB4ZX14vrm5/3BTPn+6P+wK5abQ8DEkOfSK1nQ4pGFol8s0HWbuCGA1smH0ZUDBaznfHXNCm2qpwHTBrqZ7g9voGdEC4pcN9AHTHCVk3spcuB/y/lZK0uhBxgrqS3SmkYIAkVF5aNhNavyevGD8TS2B+EImC/wiFSXwvu6HbPBcOHwkoAx9CcLwhVQLMzbuBbxckkKjBzPOEL/EAl8quOSnCXtZ5khRhcEnjCqgfkEIANAvERHQoYq7UOrJhSqMfjhQM4ifZzUDQHwhKdG9Yg+flWlWheEnTC1BP6dTC7xaBNvtdWsiUE+UkcL4GxRB/HzMFQBfQwqOpm0RuLIe2Cb8SqQKRADiN6qB1xOI8MPETenx8/yD55KjzwFNKokAYJ9aEfU6AEHcNWz68dt1Q3JAU0A42hA/0775WzXD2zYmVG7IlQrPe2AWkxj2E9mP97eR8JaEyBgnbFZPT9XIW8c0CqxOAFZ+/KsPfBOQQc91O+np3tCjxzyAdRAA8YffjEpvBDBkQ+E2qJezoxBTKQ8YZPP5t5ThbYkI2N2MbcrbB81no6WhwOK7jydc+EYQJQ0tuAXa89vNimEqNWt+77Me+ecaM96agrzdFGzTbvdinIsW13i59XLzu9mf7M1AhTzNW5B/etRmxFxGTC3VPJ6G9KNhSTPkWrg+1+ezOyZTFhzaEB75ieDbkWkY4lKxdoLl8DCbDSpl5GbAhSAW9HTIU43Vgelx1JWzAcKSSSGBWJA2DmrO1YkFozLmk6QAYmHmZFfa6mh+taH4hKw05VyfSaw/XUfunDS3wa+RtjDnZMScSzRvpvXJpgMNs64wbyRWT7SUGmcNoBwbpM6nRMy5AmYF4urEi9+gTdpPE0isnphGy2XWwr2aNlEPjJg1c59IbHJs1JwJNGZsUsdQsSmjZCwQt2CnMlfXjIFuRhIbFO/PM23KRBuu1CaIeggSEx5BOElshGbGCUNRkmGzMmLCFbWwQNwKfp0hajUR/84qNce/v0rV7d9dohUfthPknLVpuvxu2IYYQeOMRZRyffi7b4FgrZbTjMEReLz8QVwfmH5GSpwxw3GIy3fjqA1gv1U4ptzTIXP6bhRXJ0/eBU4ZLQ/Gy4VaG5Ezq4Q5J5OrVWzQHQhOGgiyYYuUjJh2MrBJe4QVmzUzQ9sC7VV546SROaGBq5PrgUTNmucUI7Q2cjvZHZNOG9kuENcGXFoHZw1GliNMq6PcJU1aSt6ekoi1K7khMOnGhDnMtDaSRoGTxux6StgiCZPmjEx5uuRNgMS0e47isk3MPBsKiH93VSM2SojT1hwbNYIdnLMQc4gAuC4i5ejBOYsW568OBb8oci2QbdEAcMqmc8ynG8h88AABEVxH30XAMOOtvVQvBZJZGv3WUsNaGwgnZ0xsTO6tAZrn0mJk8kOqaxDCQWLGKfeUYHRFaw2tXGvlu6+vZTESBAXOGAjPiWawgExRFQCG+09lKQC7IbqmDCThNMrMjAE4VXk8fhfL3R44Xas0Y18qwnwYkrdpvhY1LkTZB0zXgvmn0ZIbA3W8YmnWY5orGNMHkAQzFSxaCng6OCxJ8weAJiOSzVwsLrXlLCzDcMsFi7OqIIvLQK6haDEgJkvEIiQYMm9cAWTLAOJs+TRjhQKxDC2i8dhWQaxDCVJm4WJVblwGJPNodcbiE5PbMgDzkOOyGONlyIaFMA65QFxGnKabgeuAOSVd3bCs4Xv/MJZ1YH7gxZzLiE9Pv7nnvA58zO2RxKKkf0fKWIvZsRDYDa3GOojqPlFLPcmZupaBCHmQWJbZQ8JCFC0cCytnqi8EAUxniIsQHs3c1gEaLCUSC+ebzLkOBKpQC8nOD0+uZSBaGgqJZa1/3/YL1qEEMmFZ0n4DPBYCxXSFuIhs33TU0DJQo2WQWJIo29aiYxlSMIRpGaC4mbQOhLB8JhZmOpWcCyESUgYXAm/yvBDQIge1kBLvMmIVEnLyQmJRIociYSUwZQkLcz8ZWIfyNI4vWF6n58xFQBbkG8fy/q9IBcvAqmzE4rL30wqxCmXAIHEpJhUytAZI0rxQWLpEKJqwBClmpyAudkk5PLAIjcYBxNLi1hjEGjRka2rQYkTt7qsApOsCcQXvwaI1QDNvUwKxfKknjUuAgosJq2ylNyxBMTtqIVcgMhRcAga3uJjWQLQwroEWNGYYVvEsS7YGWngltQb4D+0F808D5rkaVik/DiRbAGZDxvkF4grI9JHMNX/EeDqmcBIrVIJCwvQTZp49G9ZIXsGWYvoEN5XJDSu97Dw7pt/MrF4oroQpsAQ9oRKGtdZ7KYmaPSW1Rmgt6R97KSTnjlGRimGtYmotZ0x/Ky25uBJy+1BH1/TVaQ5ivU+ykDD9rSmwWiWYOVagYKshyxEsayAi82fEpUS+uhlXQKsvw4kAnFiYzE19kxYA6/nTdyJot398vxAQn1+fdY8FMON8TZEgIv3GXxYRb/FybRXzLy9tyCMJai6HuS1BHP7kNRYAZEPKCbQ21TocXrjIbbt60wogLCUQDNVot1csKezW6hIASRAQUSMNDC5gW0btWImk1JCPBW8vfvGjSSsBQCDy7bwAsSuayLWASh0RXKB4DSxGKhqGQ8GCtkdrBFcCoOo8TQuoX9V60JYCoUhU45sZ3KvgXAqiwIwZb6+2n7K0FggISkuYrMOCsRIA0lIrCwD+rN76WqAlY6laQP1rnA+EVoJ5chm4gKHxwkwsRInuE7GoSpt8IBcCEHkQuAhRZhuJhSiQcCxN/Duj5D5DXGgwqcc6EOCpEcsS4wHTGVoGUJi5bBmAt9NVWgaSkK+EFlIcp0JwGRDuDcTCRL0icxkgmD1hcUKCQYtAAjhDXApIAyKa1gAC7pXE4vJ7tlOxBoTmKWGFjNtZAtdA0FggrgCqOUNrANW8EKuMYfMesQKE4ABwDcLN1qNDK0AGEqsk3m/s6FwAlOeZ4hqgA1M2x/xbOG0msU5+enZbAMg5I2O1Fcm1AGjuF4hrCVA2fUS4Y4BhrQ1MWgBGNVIrIQ64cfIIJG9XE7HWyUBMvyXIHIbVlsSA5o7wZJgJrQcF7cT0u10dax5LtFOaOopUEteUdzZ2zhwltUKsWZacvWPqPaG4bE2gEt36xJFOgtSq8KAFbd4oJjubiDUTpxmheQOseYJh7XLv0LRZSunKhpVLhWLHtIcNA2BrQ6hEw6ST4Tw0rJ+QwUKaMtEtZrb1ARUZEKcMZnSQWzhoboYJJxGGC2ITOpAcc06PSCA22QHjhJE0R1DYpkDMubteTNxIh3HK6MAAw0bvZs7pImCwSmoj31l203SBkC4uYpu3j+ueOmbbxJTkJLZZ//blkh+aLjFRF2Kbsv/79JJuZ8yWzDyQxU3I67/+UeYjMNlEg7lIbJFg2ty7MF1O1GdqG+B+oydhuoVkyDBsUjybJ+OEJcdMahNk+Y2WMd2k2FoSsUm5gh7TJTCBgGGT5PaeAvPFMPMXk7Yh390wXzQQHODYJFkCSsJkE3DGTGobwEXqwmybm3N2EVvdS9TgZJFHBwyGzdoFXTFZGA/0s0Hb6Xtm7Zor8xM9i9is2iWz1pisnHQltks+/PfQemiq4OYBbgd43L7tCkw26dg04517IThXAG1TQO2eHJOtkHNbAkDOFTWXNIpbAkhMtuF64QdsW5gtprGenz+kTVFh5FR5Gq0811Hc0gFzmyrmYbRpxpaZHt0Nc+3JrNXYErx388mCpWQzuB25N9Fmy8dEw3YJOyJhtoKn/ExxM6C/adsw1YR55kBis/LPR7gmigRg5iK2S14eJk4U4SNLBQwbloclxyyRNDdnzNg0aW8lZ8yxwTxTrbbJt4XUGlOfIsKG5Bbz5XzCtsXHP/3B39jrqQlC8mGwmK/NIW4KfD3//Pm4d8wvA0NCueAAGbb+ef2WjqYZqjOtDgkyaHuXS6rCDF1mZggGYevU53VDm6L2PFshIOxg9C+p1SnCZT5U7KP8ktujTxEjcmgfwN/n49GkCYKDgX0k/kj3WoX5JdOA3VTJx/mABM2OeGwQ9wF4Rg1vEZjcGDTOFHYzgcD8ePGbC7gfaBcDCGhmCBsOEvb0cb/QHUIENClGjg3inuC8eknFe+09OCNGWM0XCvsa2Le98Pg4gpoOEsnro0O2M9CcrwW1CtNJWhoHqILU3iB+vJan4qkAfSpITzlpvrphl99+nL//fE21SRPhlnPSdH1JxD6T9cw7zt7NOQvk4TjEdLZBewWRUj8iX90mQebZMV+cMOy3cPabtq1wEiBYXCzJqB0DZK2mbFBIE9BKqwEZhX0nf6/CgLNXafiCZY4LKey+tpdOsh6PExo8oqiZoY+5eyLaebTRA6II7ASO3/T05AwBHDwp0M/zx8/r855I0+CB6CjZH3xKLoFjZ0b1AyLsOVmEa/BSCoi9+O9xkRTGkaOPqRJdfRSDCHDgxJQD7AruX2CAoFGTxJGIzvRcsrXWhi0q/XQmOqv6rZjOGmNGqOBwlHpj/fPLxugKxHgRIxF+RYfP37583S6obcA8mbkHuly/X3/35Oc9bLSIw2lwR6f7W79GhJtxsNyG0xFin9Dei8d2zcRg08oRIHrd3+lPLnC0anMGuk2lHa1BgyWgoeOEfWtHhWmsAKHr6k/HCXcMNqGuGY5HyyWPFQ3sG9BazXmsCM91BruGENyGSu7BJvQ9AYqhMsGF3hf1jrEm1Ton21uTxUiRm1eIPSPMD2KokHIJovNCwDDQAhNd1jUCEseqwe6EugZAJIYKSgnEv68S1oh/b/Xsd4h9kwnGcSJl2RKJvhPqyThQJelG/eqAHsVilCyyOQqJ/pt1GySiUCGMoKfGrkEyWDxMHILafYyInHRLJH75BK1LGGAaHb0XjKGzA6HhoTxZaxTHgCeW2snxCTo7hSEU7jHPljG0NINJDIyiYbAGBwANCy1tFk3COKq+t9QhRJfGhGTJjNMxkBZ+myJ5vx9NHBEilQS2hLGc8i2Tt8/PnmxIzFyRMJrxoOvFjs++7T4iAeI0iIMBffrXf0yGy/OVwfEgEHeAGE/d31L+do0Tw8km9Z4wpCSerrn+rEb7v/ELxE6JXazUkEDAH/Xf3pUS/y80OEUgFBS7RETADOPKdu9pcwL6b4TRxkwEpFKbgxC7AyLbSXFYIPTiJoVAEO55TJQa0ebWQEAQO0OUZI3EwG57CGaCQNpgGbXWRsgtDIwS1Qj2RLKUe9LQYDNPxROdoIF1fr4YgHw6nsw92jQLBnaEvVsmibHtx37d95wMUC0vygkAoh4/3qqlBrVmBnZD0VoENTqohSmMAc00ZtpPgJfHdDMM963NpQ7sSK+9PCgMr8qlaBbABJL4eYtrjXr7x1bOwgD2AqG4PMDxIYDaABDEFxuA5+s/rzNlhk4K3PcEYYyJt7bp8psCqhu9qTzfII7RgnbVieho7eWbiPFvbtaNaEI6EBw/gOil0JWeglip7C3yfkNwAsIA9oAw9GbPImZwtgFt90iYOVvgjuD4sV2P2WLnSJhZoddWQYy/+Jxv0LDrBD2H1GuXA5oAYjoYm3aMRDI1FT0++xfMISNOLRXumHnGPNe5HvuGaQzzVIjdJpkx13I+nSBwEmTXPKJhx9w4n8twX5tRmETiMd/mGrulTvR2OGQQppHxcjpZ0V4JtcINMggzeY37NM/YrVa7OUBhJsXJbrzFXinElITZNEzD6E07JbTK7cY+G4AdvNbdaoF0ATkb4m1uc4udQmPOFcJsEre5XWdwj6SA9g5xQlK+Nhr2+UDaQUyoYmxB2B6JjnQIM0oNQUi7BNrBSUG+N81ziLtiP7GUMK3lqxHXWqEdMVj21oKYV10GN1NIO0GCKZnNc8fMzmcfrIm7kd3cQsUwtTbNd2GesYeEazxgmubrCbM7a8IwODdHGZLT9PjtCdNLNLkbAG6KNFpGP87bV0CcHYj3HpNoWyItpxLR+/0KyDC/ppuhTdXNtpTKhaj3TwIyaIKAkmoJJnIzQipJ9TgzZBDmuOrYgsm2IihgfOAKGYRZ5uQxm22n1q5OB0BhnglvrcoIbgJRuxpECnPdbmqtAkxcG0V1iAAhzLX03mopzYIExFXwvxlIOOCiMN2G659qlJiRJBAEBcQSRjpJS1KEs0OY8do+mqoBpiCJQCsK6Y0IjPvmgDnuj6MaZv16fn9vZqmCIsEo83Wu0NvAU94vrjNC5+dpmPf6EF/f5JKcCQSkVi/ThDckQE9mrqiPxyM9Y+7nz8IwpOQSmMYhoUwSX4WcEG1+72TKu0OcO2Ca5knWICDd/f6rZIThtSZLrJdmACDAMP0GoFWAAMp8HFLOLr4CyXrUDW4AiHVo+FnNZq4w6gsoI9AbQGJNEmO+zCVkX+IhtQJAWJYcWIKJ4E8Ik6s1Ym0KQ1MFDAQEJEcEsTw1XhvMDQCBTnRqfZB5juwQaF09Gsj1Abkhm6cc9bydDmGNevacx2Nvx91BrNI4D8djup/MgJYJyrePamWDiIVKnj89CIa1KlKUFgsg/P9GVlA4IHR1AADwZQGdASo0ATACPmEokEWkIqGXC91IQAYEtLd1BMPasVkOd/LMXBNmdVR/deSwTVsjjAQ/7n6BPGf9p4J+RP4H+8f6H27PvfEv6r/Mftb6mfzD8Rfz/8R7Rf6zvp+fWoL+c/2nzk/xu0d3b/kegL7o/gv+/4mf/P6J/q/+l9gH+a/27/s+q//I8Lz8R/0/YC/pP+R/8f+r/M76Yf8//8f7v84vbX9d//b/bfAT/Ov8H/2/8x2rv3o////k+Fv9vP+wih7pl+idqbGeBdfLQMy+4MjdF4zoGjez9LCu6Zfn+OuGYpObExsb/O4Az3qYnCAreBd67pl+isC7F8GMH41MM3k7OGlBmTeLQ6sjuQfQdGarYhTY9zdMv0VfDVDgc3n+60nag5npxixYCMVnfrJai79g+kVRTPRGbiq1Ehc+w91ZiB2kI0xWRkSlWBd67lJsJAMIC5ryx6XNCI4UO3dRsiiFv4W2xFKaMQ0HBdCDGS8INX+pqSz9kPlX6uSBnTFOEzXb2NCh2+snEbuTMWjRohCGRzYHYaOUU7Irlav8tedTHyWkxk6xys4fcbPnj+tHGxH0Uy/JLhots6r4hasDx6MFyhIOcbF+Za4sG5pfW2nqYIUDrcl9AMs4fJGVDdgPfa1lGFgy5kAkV/sPWygjgOuN8v6zPcs//IXaa8jsdJPiuicCXBqE3WF0pKWrBX/rkyCp06wpQz/vAISfXBwl/LCeZbOLTFneeUZuu4r945U0yNWLo7q4p2HyCZ/33m22pEDi4R2L1wqXIs79bjY2kLZLs11jjdJD2CoUYOq+SXmGQfNZyGcjZJ3Y0k6b7hZPrHsU1XsxAOrGGOx0/46Mk5CDGpcgrAmsOC+xhgGT4yymPMsHhVoyY+gD+/065c7Y+FdpOwrroI3x3PhdZ93v9duJqu3+T4LiJiKNeP0QhLdUXvU8qcwiR2D1ETCBb2zvjKIacHt8gq+Cv41vRHj3puh22pN3e4CA5YLTboCGfkSEggi4xy8aFhGVCrQqEu4uZHFtRV5dEmXkSC3ckpADHlIT+kxEq/7W/HIuH1Fo5TBIjU9BRFOyFNy+hOGd2vyjRXcQsUTnl1+Jn5TnoWYZSUCZ+vIszdWTFTBPMF43aDGtdpzVVO1RPQG2rvheC0u+I/lFl2dJ5mPAkUjxjbi20ipj2YpqMvczFJKLc08H2ToQNWoGvDyXbOAG9buxBNeH6vf9Ddwbx9PazsUzF86qLtm8eLugOF34EPWpGXJZX1wh+Jkm8wSGuFMVGzQ32KZA+fDm2yrp6UbBKw2DfibPnjGZpDZdeLPgMoq/z8TMEJ/2qmu4LOEhp+QJJFGWKnJg4U7PwXBB51kKMgPT243fWKS+Qu0+wRUhJfAlw/Bk7xCyK5A8FfXhXLmtIr5WVRGiTfVdFdPOps6Yhj1fKe7G8yMSW/Nq2aHA8PRmaTRL4KysFGuX4xlOV5HuYyftx6raxVuENMccwG7WUYKwSR4jJ6qIf784cBqonrtRjwfYnDMAzPL6/jIBRiR/VTnQIAB3Q7qK3lYpXcW5P8acsQZlfskOkRWuSJBj6vF8HTcr1DMl2Zg3COXJEspG6x9EMMVLhqsmIsyI5+qyZw02XFBgjL/V+AoM9LIY3GlsobpGt9OjD11JttWECMD9PdcInrWjPeLo6fNcDZHTiLf61hzzVlWHXlBqRmTofnx4KCutLu5DlP+0mwTu/4E8xADWW+0eVgMm45m+rFySNTCMstnmNERkQk74XwkmFGPraKgSaYo+3MgjVm/9p+aK+nD1NzW+so1xhFn8uZQiOYOMFRrywDEUMtRGTRJKNlKDTycLD7fwAr5FdR9RhzD9t0S3etQv7Z0nuz421RDh9LsUeMGL1BeHMZIG3QLVm5SyC+82E+WF/A5J3Hvp18lAEP22JSiqu/PNvE1+qnmLj7MhRhmCE1X9LzhTLvzb31t+l6b7cSH67TQTc/AfWoTUAi6bo6GYL4Ie/mSLl9HRF42dv9XvaNcEi5mZo85ilN4ibc4E8Q+KTKiC5Cuc4QlrTvdPdzk/5WpgHa7A+Y087xlq8MENCl7QyHbG6zYdWw2DJaSDyWv7fdZWSj9OwHXJ69Rp1lmsSnk7KghaOuJvPKc/PAWdxNG3ZK515mtA3QjVMhdYR/VLsCWis/cJ4fK1xxxlmKFvkVlgEvn4Q6KA2xXtna/KJCVFE+LFqTSULenhUd+UoWP1Nc7mbAsy6f8ut1/XbIS7uk/WVxCSkmjhZQf/2pjexcslSp1JdUm727UC80W6mOzYbGc4D9rm29Vp/goLaPgGVruVJmEcH0X/8pkSL+GfFbi5ASqLquX2hZ04fLn6qOPwUObGe0Po7g12txxwev7PY4KhTVQ6dbEYG4FcKUHbK7cypnrwX1GfyM02++ZjBkOGA8on/pgGsFDD57oCdeJ6kMRL47btvm9dotFuSZ6eSQJ2GqSbOpagYJhiBk6479oEEAWdZ1h7CwgUBMQbM3XM+xXwr9ll19L7wWZZyHbmLkbBpWNzE+vGJuZ2Keccvni5UylxKLyj8Fed1xLOyRvm13UqghfR9glLUDQHtpDibGA+bfnD29umTlriE5zXm/VR2we0/IjlMDlzrgt/9UjehSkj89tpGgNItSnXMJi66YzXM3d56+9X3dDTpUbluPkl+1OgxB4tLiRns0WbyG0qaV5aO5SK8D9jWHQsBfpWFjmCOI7NcxY945ADKe1VmeRHmgG0xL2iMOvS9hmlLw96czi+TFkrYgEjcQgGdX9YkyzZkDPL6fFAukVLsR/s4Xe4Zvlxv6dM9UTxfY1uf7Ck54aFXS+lhkKqClsujWz2HHw/r96gwN0Em3cJFGAZPIRBVQVAIxNrlJMKKnFs/vi1b2/GuedliiYgBgJ6Euco2sXt1i6AALN6JlbdPgUdcdhHQ7E4kzuIFY0EneIVpTDh56I4MXiANsZXM6FscFl0fYwlb9IcLVv2dxsg99QhxyNXUlQohQXwYN+x1caJIcaSA0nJpOaQkT/qnbS8uWuh/rxBPqsMmv1OMg84bnaGxtMYsidBScsfIgvJ4e1HFra9luvrRSihYC2FHBWqpBW2ue/oZw6+uPhNKgWk0tCBdNGX039NUNQGuHm10L3Jl7/zvUQuaNRH2C23XXc8w4k3HKZmzHVZuoKiNtKW60TQZEqqq3fqAb9pgILdPRdjG75vIAGghA/BnX2ct+Wib2nDQsUp65KFUwqDeUvZOnyfa5FM1h+6ZZbn7QzOBkf8gOleC4JQ+qD0yHvHFTOlZyOWszJ09AsH+HNkJ5tj53zTrsoThoqRBI/a9jFRTWHUQLE7XTlaK+PPwkayyIcw5zNRkjksK1CbKDwjsGLgSSJqZ2a3FqjEWmuajIsGN1KeyF9AQukTGim2F0b+71UqP8mQqNNM7DP7rd2lijkC6a111vVGHVB3SFi9NpBHTrWAH7SnZFhPyfgR4bAgzqjlKRSuJXrfrgauYhmPjQYdHSsTvpDwWwytFBb8nLcLmZK90Jxq3t6AMhJi5T4B3FcwhYeDUJsdTQqwg5PgBcifbAxx9NrwfdWW+cKCslgUUz+f30RM38mIO9YMT8e7Gthq9DMWa5RmRlvpZmcgRoWZTNFb13TL9FYKdnKDj9ODlyOm+E0VoCvsYu+/CJVcZMYvyOZ1Y4ZTqO55nvQFBkl8mP9CCP1Md8yL2NvAu9d0y/QUiaZKSt5UzIWC+xOv2XsrEb9zGX+wQfUNfzmFBHxYE+6ZforAvAG7DEbge1M9Iz40Tz+cx0pSfMtuCEuSozqFXgLvXdMv0VgXgGFarjLVpqObsYinZFhXdJwAAP74cyAzFojen5tG29fdxW3LP08Y4iV+rhySmzG70FABZk/NPCjt1ixZTMDM7ILqiRYU7pALf4IHzgfCxE7sfNciXz3/T4x0fgu6bs0kUbqxrZ32f9P7iGyPthH31Ngjr9xoqY4pDUtr9HbgKUAI87p3r9tDc+MLnG/4uOxfJFIzunaAQUAEdoCA7OAfr/47/+/zspDYjP5AsPm7jLk9hwzs+vmrDU+qFh1CMRcJrKvWM348k+TOXw7ASCtyAOWXBvmOp+JxbqxsJc3KwAAxG0JmyC/KZT+UaZIrVP6fm0VAkF8s/fdn3Elk86wyS6yoRjtmthNdEqZrdIXSjDq1z7bi+Vq2a/1LsTmcD27ZBfx2wLoeEIl7hNswkPJhqgQ+Zbd2Vonsoonl/0UKGy/vBbQRtZ7z8WWLwr1C+x0rHti90TP73NVxi5WYN4sTOLjl2ynR5FdP4ZI6pcfuz3XzyZu8N3tP/HbSA9gMYQdO1gI4YxRgUwQI/PIklJTDl0p7ywT8kkAFkjrp93xMlEHS9huJLBohu+XngjdSi9hpsTdNmxc+IWI7ibAJ/KD3kQjYuzWYVr+hx6Ocp3AlsJGi1XfEHnVS6MnqVEICBfrO4nwQi8UH9P2a1DHfytevlXmW0N30UHf/e0oGyaq/xAcBcLQHfOAKJE/fHDT6u5DKuKQiA4uGjKyWesnxM5UfTWRAODDhqI3n80j8s3rFi3hiVF2jY7nvRO2xbY62hvZN3969QnTJvYq90Bm3qg8vX9J1sfpoH1TYjCIJrVmXK/5f9e/2kVnTZ07xWgt6qo09Z4DIOIxfWNxaWZ715ryjzdvFPtsh1HJvzpW3jLGWtfjjZd5/HKwkNLfnsXkIz8a9wWQ0N7bjzwTdlwR6pFY47FrU4IleScmvnWegAAR2QJ/KqvGBX68kyfY5/FjHaxtgADKAgaYwNkMF4xwght4sg7yX54eVOREq6mUreTvuo9v4wkEEnZVbUE4exCnRxdpTrIYsJn0m0g9lZKbV1mN5Vrc6AZZghXQ0OgtmXIPazyJYG/cl3GEjyotEBhM6vjcm3PpfL+4OJnv2HfYKcaKS6pFFGjU4ARbzm/aM6zJCm2iKVLcM0X9tD+gckvqLZtZEb16bcJab07yJdaPJHDRogm1lMYDvd4nXJUFjYnSg3S/OsUMZa3Xzcoc9u2iX1nN/9rY1ocTDQS8Zzvk0TTIb3aeCUSNSnjQQ7vSjRQ9wOXKONOz/SIvVP5KelsnWJmibDK+QcvqWSy4hZwTbw/fjd/aGXRF5fse5uRKCY8212E/7MdcKT0V5xKH0JmoN9OAaw0K89e18wab+Lzv74M+YbQ9VnmRKBRL6aboEuGutosaNwvjb8ya/utbQBfOM5MbpBJvB4wZhKuQq3VnSpmZQtavpFLW6VBrfizsn5bVllasErXykml1h6ffbz6dulxKWWPi0Us3fwrdMwGMWZyjcm4PCzSGfQjOGsnNSnl7LHBfUezlAJPtWSydA/eaEoTgmVbWQP/HuL9aEo0IH1P1EoY/XG93Tv7+nSnQcf3iT3DQWy5FVkmnkTU5vKqL+DC4KnX2E3l0lIBDrELFlSA5ASlUY35nUG+VvAxwXiPem1smhBm43fMq+qd/Ewn8k8vRplLNm8N5wV+VXYQ108qVzK1QT19xryJeVHvMyrDW0AWHWRRe/uMBB7s4CUKIe+IS9aRko0q8lKhSGPOQUtT6i5jd+qwNria1salt/0ah0oK5v7/NeUEISCd3kaS6lAocEVgQAK+n2AylvCEYElvkVIiBNxSg5Xe7/Nbw311VtDYQVXfh7yWo/HgGIciQF2Ju5qaf8Hmx3/ad/QFIxZdoN5vzVRoHtnSF9kVjC4zC1510p74Fih4MJhesVwmde3hT6/lmwj0ljtSFeFSbwHduFzpmbc8AAbDjqoECeAj/kXMeddXvP/aH7719ui7dJKuOfIwTqcVBMBF9ztG9JXPF4771XV33iLQru7e57C7c30w5CxwUV1ewWlILBBLDxBLHpdgHUwDFqren38AI0ZnSMSFTjjf1pWYXmLDAso7nm15tVy5nCgM3JCLL3r4CxTREaGT8WjatkRtJtdNmd95b4u97jqIZ/I3Md0k54jw1HHRM+RGzmEbz4lbRYUYHL96N+8+/pQmY/WtfwHWK9O+rYSCjEJTFokctyE+h8NTiw47EwbgugtFFWKjjCJ2o2lOcGdcm6HbFzgRj2EGXK5TB9iXdyO8DDl9KLllsWl36cnD+1MPmbyZbSoJ4bL9iY6RbKu7S8v/TKGoM4A+NMXZgyN08XfddQWi4UcXjArSy238CiuD6Q8fqlWp2lOPLFMQ/pl1n/GxKXaIHwJBgfsoPJ+ApVyBxE37iJG4bxfrDc7EzgLhyWO4/eoDf8SpgL+B3Csax2WwZ44x5+/8xp1q9+wsGLfX3bAvrGUmUw23919lr/Mqf/4ZvnvBvY5FKHmZ3CC07l0Qv/8QSlNZ/Z4tf+JGFrigorIw5PlYAtFJ2zhryp40ki+7kFPd8fiv5k6mwjvU5AXgc7LX2fFvs66NdAdpsNpEZIGvfUixXAVc7+7YLnMSOVscgEk9zq3NwNmAWJspnbOiy8jBZgIOMjlj0OGrj9LfTTiHawIxwNc+SjAKtmPhdN0ug5tqEE8MMm2w/jhGoKIRdLz0CTkPYQnN12QIUaXMESiCJg/Fxj+bArAygmiJHTeVzch464+Ui7S+7ye3zg7jZ4VcULrJ6+EkQF5POOzFxDggbxn9iYCODcYt4GFCSZmfr183iGewEqcWBSof/RQq8sNFjOhTQmE48SvhfNDm2Yh7JN8QXWN48q1f65yAt2LpDQwfGbvIm4J37UXugdMnRMvULwnrM9u8RdSSHdnIr2zQt/85cyu+bRO5sFd9PFSzGIj//oXnDK64D67vECQPn6eXSlHHBVn0vyuct27Qmp+hXa8zdybmQCVvw2cuMTxesjM+85uwReo26t2AS7IOy3hl6Pl34MCr+QujwpDry2SujhpE+QiwnlPpZNLOWys/Ppnv3A3iuHnD9jzUF20dBvsMKoZkAr25rW1ylczMyVPOqP5s2y5FpZb2A9XJUU+V4dtdT6UHdS/iWpGEDOSiYdp2A0znX6UmquMyhu+nMSyfikdYsN1xaO5Ohwp2wcNuBgQfi7ui/vMTrbp0P5vEHdFJKv0wK/x4DZSFqelclg08pWl6Vm/UdAIhXAX7Pm3BkC27jvoinr8F8bkycH7leG7cnG8Ra5uRnbIDZ3YbAIPUUKbPFYTiokSZg5ChNxWu4/jSBvuNhEI52uVjKrjcSR0ymMnNBAdVcvHaEBMZhahd1oBb3n4m72mPeJldb89zNNY2w08kXyNeIY3S0RZULlUPa3aisUVl2LUvqMltkPshDwEdfV9zdDRcUVtf2wQ3gG2ujTxuEl5sJr1Nd02J9EJQREAqcdolDVWja33K8kMiJ3jqHmFa23KoZYxDvKZgPLwtqUpTEcdR9cmswS23mmxbLSl6UtYbik0yRWrZC+E+ZOgLOOzvOiuPpjy3yCzWHwGWUoViyXuhCDnZzEcalW7uw1tk2F88rc7zpEiaWelhSom4NHwa9r+sXAoH0eBgWCoDY7paX1JJwMZdMGI9v7jzgTXZ68/RyE1tFo+e7qATAtz2K28lmiCi7I4xwUto3aE+s0twjuzSJpWUG4wjfZH6Dc6AN88wZlRoqzWrDcL8epVm9fRt2wViqkJZUQmu2HzlRyL0NMoQmtfi1DCOJBc159ld1uw1NNIgk1fmZG+ITl/wSgk0xV8Yonm3XsrBHnJvjeU06EFDh59NqJ5vOTUpArzHzt/SghnahaQELp4VujO8plBpPxHvpGUOTMImRxsP2IET1iI/uaHVhGV74ukPNNfE+f+KrPBslx5Bh8Pp56i2T6kxU3tsH8dusLSU0Z51rzWh2teQT+rR4srkUrCTLdtjbXXePeP8CAW4gLf4bVLJU+oMYf2yA43qwp9kn0lmLbwzY7cdZOz1ZKZTSIRIhhxlTVZfrWY4Os2UF2k76OM6fv6sWq1cpfBNie1TjEjxRXDhKrNoOV6xvG4z9w/bIDD7Ky0qFNERGIMU1XQ+568T7x7z9q+CyEcx/LbjtD6WRHPfQhdWtmbPGvi5iZ/wZG3VZlmpXVBnZ65AJ4UK39Y5QF8+C1NBP/k/yFcyVUwbAfkBpsrgv78Cmb23TNTak9JoRRcb8RLwDhcy9eSxLjtvebMVfj+LpB+F5Dy0YX7w7EupfPBxdjjLN2kud0lniOroqe6oYSMRpqbDI+WmEcqU+vxfdUtiXXU5Rfes7uz6hv6rGjW64j+Zv1mTW4lIpSm3zwJIbnW1+wxUpGwAXSlX2H3ErfrcmmKuXM3sxBsV1ow43tiasZV51bdIvJONkvCfJp+NFmWN6svnQF40otQvAbqtnFgLhG8uL6oxAmn7Ctkvat1JMHLdT5zrz5BTxLjAOtzFPjm81MZu5x4dDJKqDw9/xT5G4eHzbJ9rkHBST7LPab+O2Lxxmf0NLVKZlldQnHtO3XYAyLM3gLnH5UL2enFNr4Jc1UwkTSz8cm1quR9YWZkupR6Ivwy6lfWAAcCe57MJJwiGse2VWBiFhMc85V6teGdB2VmS/iY2bqabESNEEBpyk0HDLX2y/4ylAywOXHppLjReq3ixQRkGXvD0C5tcQiPzMJoKwp5Ef2UfIOf2a0eKO25XwtYdlmBtsNIIbRcgGIyYUPwCqFwCCoi72WsFAC2g54VolewGpBJFBvv4y8t5V2fr2mzeKfsP14i0g7bG6aUW6z8eaifiZ/gict/MGQvevyfGMyPMep3SupdAVS8ewE+dB21/CQq8h6kueWak9JKfq3FUjEqQtGqVNJe8mqdArK+7RoMiCZUQuYQ7hfOmsZqqu68q3DeUHOzdpgxsveUyxSmFA4jurmjU0M7zJ5DP1qkFiybZuzAfAS/CQOy8gbltnbsvlWzrcYLRdZrOeczWcAYFLSjbKngPeqfUaUsNbVvAqjjdXCOYQR/bw94eE1iwRMkdDx8XjxIdwp52n9/p5Jumm3/9+xOsUgSCPH7lJv40j8Qohr6niC7199rfI9fyFfQVcfGqQ0K26nu1DYJQEeouTNyRooFytEN8JfQgncn8ZUjceSp2unHU4lgIOCYnyQWasbSNKzlOLx2YaNHyvDQDsi4qB22eWE0/GzygMC4Pc7r/PzrJDjW1SrDcrFdv8CuUveZnZjVyeXh1lcVlsj+rsQ8n6di5q6l2FBoVvrZRStTWKYxi+aMtj2WDrplJR94OZXrc2XVOlllMHg7I8YY0ElV+vtKAgUPXcqD7pz10VmC0cZoRHnVaNQltDFOKoX5Z2bVJ1VXsfA5GDKwmeHOXS1eGQ6+vkWlVyXLIh38Tjlq3Ki7DYguvRdAkgNQoIYNamh/XukKE84M6eXTPHQtWPTMdbcG94cjgrF5WVQ54rrSc2dF3W98uhJEyCo5Wy7R0uO4sJkeZ7T0jBcxMN5H8NGrGBe4NsCLB2boz5+YUOfzItpCs8DddEFXMkDaFdLGUo9LCA6TrI6sUFT+kuymB8Dti6Lzhw+nYZHo+pdWsIX+hd2rj+d9edDLDYfaDsSYF2w1x54hnkL2rjRJ+Q23EM62ghc1hp/HiVOiF7izfQBJYJyYNVWfbLXebt3a20zAPZ6K98A7hvvTdayVs6RM+Dy+WuHDbKrCqI3hcuvobY/ctnX7L2bFlvTUoh4NWg9QJjmhN+F/LZjcP8qcaDb4gpa8PIqiqsVS5oolFYHA6ImsYldIQtFZWF4uoGG4+uuzgG3SNYOpX6K5a7Ztqz7SilyPDOm0cpDmd+XXriFUPXdRTGCb3iDe5WAG74dFC1yGOHh+dGCakm7+2ITMndbyOMApjbKwxB8Q/dYJ51iCPEzNR4cR0HsJrYlg1n0aH7koSDKEW/wK4Pd3cpK6X0SqPeR7JxJygWGPHfDkR/69+EqvRdOf9l0dkibtqle+v+SelxFGy5eDs0HdfO5XEME1Ph2hvZZeUZlo3No4dOM27t3q8dcDVh0eCE97p7lDVSr5jGtXWQouM9wImhdVyuiW7d6URlEx83M3BWO6/n6I6BkfKG6eYjtZDeN2Nf194lNr/t1eWhWopnxQo46Y7c+V9tTUKe14lnHNEcKMutczfyHYyJ+D+aAx1yczxtmZtacNipZD46W39LDl/64c8GMDMzkd/tdAM3XFNr1vzvW7VYXpGfgLBU63GqMszPum87/chhjlw2/iFrE+oWeAIqgYZxihzBbEcC0UdFrucpl+3FqCgXXgWnKCZl0qilS8dLTs6T0u5dW92gMXObYCkS1BHe2h4Ag+zNcK4R2v9qAErrMojxsmrKtXFBmTQiUcrbDJG5tm8CcVXhawpwIIfZUHI53WH5iNBJwTXgNS1prFUWlv2hSS4YRMveyr2LazW7JMQ8ETkp1R0awPp8BVD5fDd6ek+AQFbUlSWwfG6jUnAWyT9B2oxFx4rYinkxzGA+4RyZ6lUXIoCku+vKeOkeJ+A07sl1WCvP9HSMQm1orqrooywFt+w1eu9KVMPZET8PrC+0BywPx7A6q4VLUB18lL9oUbJML4VDGKWeTxCSlWRENiwYZw7GxB48UHgXdZHDQGplF7x7krubU/dnWN3rDGy+LGC9z7sP43wIoymzLoMs84bqdjy8N23RCuzumyhqjTtw1AyGP/Ac0uFJXsVYgISDclcV7v1anwZ7c6VykyaJVGvDCwyekoVnCDgWJT3HXJNhZYst4H3xjY1ChRBzgjruZq0uwwFNRMPBOZ3SRVmzpVpwBqHcqpK9rZyl8f6qUubqxM87v8u3aD6N+AlYuPKiat6ECZ0Vh4zx3ec003mnRF/6Ydh3cuVIpxO4zzjFS/i6vgh3iffEP364VEsYa8YY6kv/llWf5Ss2osomOqcYqJfEhAK6EGTbZYYStIPpxW/KZemiiTV/EKyot+hCB35j2ZHSUv1oZazR2WdzVhK74JOs68wRi6v6TkCsGN11BeXhdArtgxKBfMPsEurTHo5hEL8fsbPeRRQlKrROfsTmbZ6HOVnKFenjj+bCyCXcRa7nMDmEOtT5fQNPsLl4ZYpcYvbt3MaTXJX5soImtP/+zR3nBuDo8QxeI43dQdKBCxAUcGBNGTSpxmNTURhso2yE1kHudE66zdyWVIddu6cCHNDrau0K/1FhcM9iEoalaY4vQK/TGdIwFtxNmOE/D/5vzecYLBqokD4G9wTbXtpMNQMBJYZ+7TYX3/jFkgu303LwzbjhTMbqU4QVA25OtRPSw//iGBQvWeMVzCtUI0clyDfQ/nvVAAGc0qovnEcKP0EM6xhglzUTNMA46GS8R9deHxgybRHuICKsFDCIBp73UM3tBFBkGXETNOtsVZ7VB95m3WCn/CL/FqeSNYvoDQX/Voy8hV/CI6jWjwY0qpGc4jvTQDz7gNJoUtTc2q15eYOnUVjGHrdXSm9UbBn+KdAw8tr5E85Lsw1I1YZxFRVK458JRQCTl8I8kNXorhah7d/MEPP8hhfNchNjAVJxhauSR7VyMziT51iqHoK9QkRedfTdrIWtiqr2Cqx8TDjbDL/c4iF27SDn0ACtdsEi0cKNZsUW3I3tN8fSb81QqU7PTCmqDbZWTq1QcJ6abfd5MUE3XQSIADVPwjYbV5u+hOARCQuWzfRROd14kYPQMnn7hBT5KbLaqGFeqiqh8yNQ3pSojUH5NF8Lde9MK1wDsNf4Hvqc9Zo8vGhkrAQRqBMzaUcKcZ0TTWiW0pZh0IpXc98BCnijra5iek7T0vhICLSj3pRIXykODTZDyr+BLDdAcIP3uEK/K9h0kbfLdijWfcHZ3c3ecShNApzGrweLUZBhgH/gGkkc4J2G7k0rlW5CfsApPQuwCMSBUO/X+rhkIjiHIkL9fNqoCmE50iwuI/At6f+4Y1vHCvpAb+ruLdZXZ21TjSJ7sNUvZRa4CZXXTmY7EYaDwVXZtP6HbQgbFU+MQSZQBjM0zHRNGsY/1c3gcvYDSULKpzmIJAk2AaN2HL1lv1La4A6Kh1tz5XcYL3SKp1MQfnGxTZkVRKlhfOtvSgA1rzdpJjm10g3UygXDyUgD4WnqinxlgvpHHpPeuQKc23TrtJYLWMiWUZabOOL8THDDbvSGklOD6r1Ek7Mb4RdF27yoB3n2fOMvJe5+pQYCd/p1mCB8jXxXiaZyASPun4Ko+0zk7cq2GN2rXkhJsSqCoYRL/+q5QLue1SzbwOBoNG/DihgV8MjONTZXdYAP6yUrdmpo5Otrg3cDPpJROEVHATy2MTdVYBYV0qfhS0CzJDb28eTUIQk1/V0WEIUZRMM3MFIK93azf7NqhDN7zHTTPsWFibY/eAOMnExwfyIaFtTXOenUqmrxqrFjk70OXH+ebSh0xPV3kHMAeWkpXHZcFaahHc5Ug+1pOPztAhRi4pMFaTUaBjs/Epmqpe4h01zr0sI5KjwFYwf4Kcz4/dClw7CA7XFTh7TF+asXXqoR6PggEEpI08/F5M8r5u9kxImZeNU6BTNOlzJGbPFosmMMa9Rj0ABFuJ0+/oabB6D8pjWV5pGYw0geB7xLqu+ldz4LVdAvyIfiyq+c5R4Rl4zR+1kDI6o6Z+Nb37RXG61YAxGKuGTCyG/QynxqVeghx86nCoVSFAkSzWx7voDX5t+E59RcFMPjOxndsiXfDC9I90dnyNGVPMbgu13WFckZPtOpVUhd93TOovvtm2JCBtDInzTf7qlcvb2FJTt+Rf1iZp1q6Lg7UouTOEQGNt8aiJS8r48s5eDB7tSs/4IqAIN4ChXylJAzExbKIuznh/a9iNQ0vMwpZhT8cvej5F24mYo1b60Mu3BUP9v90GiageroRhMzyNUHfX6KnIN8xkL/ESMh/wiwj/zx18F52cA3ZQEb1Cy2jc1oWiA/haGReME9gQHm12wVLgZNdnUuRxkJiUTjnArkpG2aInRmWKY3FEgav+1krmO9kFcLhRGHtg93S/XeHXIuTAagf/gdCLdasw1zOmjSNSqpPCcLCqwTPS+02UqVZTJBpjUtnI9LSWiWOO6kJ4SEzeb5HsCZl1/3r0B0Qv54lOqSENqbMwVaBckIIfjpvXuMl0JkiDYcgnga5BoLDUxePtmEdC+GwaWaWeBNVuMaS2xxY8ps1uEZ6ZQ1C0KxwoESllqIKXPgxqqSiZZvgkzfaJFeOlk1619Di0cpa1olcLKe5Yo4byCX3DT1cmOUZ8vy2e4X15GbL3WbgW8QEwKzQNIgcEHBEUWw+IFqPPQDPAj7fRdEODp5FsZ2rFrTnscSvW9dXm2TZV68bmyS3Qd0TsBAgxZ7MgBA7WD+N8wQDOCAdijoRXiyFADiVtFyZUCz+XKx3Mn7Sa55CT467PejwpuLmCSQa+QnY9IVfO/a4fvzX1XGwhODVfYpxbaBSFjSs80PdYK59OyRJ8B+g1N1kS7Rs3q6G0ShQlQm8T6EW6/m/fm/v1yMJTfdM6hLlKHMRWEb0IJyjEMTPznx1Hqq9DRMUlWVV6QBgjYO51h+gYqzUQG/f358epo9XukG/qcFxHj2mR4yXEPlh7EAYgb8RAzvydRyWA8Zup4iqiepG0r1is2UvOh3NRHLmi8+pLy6wgh7pB3W68doNniMXI6lr9QRZXRhX7WIyYgLlYjLxdOleM79Jj63kQjQMtUmxFmu2MNY98xYMP44cZxchEonRJz1rRg1tMf1FE6fUurxF5ZCDPG9yLxqeK0n0QZmtEyB1HjyCVSgNJcHlpAmBBlqNqeBXNGVkgP02wPgl/jrfK/Qc+/YkIdpQxtilpzAcvMWN3JIZ1tDXDSM66nAt6HkGu4YbO+Xe4M5ra58Hyu+NsOmZJwqUskmYsgo73XngpFdMjAVbjnlVtZADT85H18zlEeWGzbHz921/U0fHw53Py0/bQHH8z94z+7t2bdmUgoZr0K/55nMwizJl1PFosBfJuOVZ0uczfIaEMoNsO2r34YgrWdARLB9nxGxNcjI+Qn8XwTPKOZ5pXLE2ZG4LcvYl5oAOiLCrKK+H5EvxXwM/GF6hyubhkh3KZCnGBFWev4UR0Nl2Z59+P0aNPrZK6lYO2Yx7+iMG8I9jgBD6sCL7wxX1BK389yQkRtbNu7oEbYvOv9qX5RipvPslIiWYXEwAf0gnyc7v3xNqDCyCA8NQvFaJ/sV0L08e6zED1+v/qcCfOOWBjbzBwYcRB+/oI05KU2MseBtcufX1lxv4EzKGU1PpYfQGN5FuuMHJr8Nj5KYyDrTeCrCPbUAv1snwo41Z6a6beuUAZ3axoKL8WzaNZ/ENll51Ba1+LEnRYaPcOw+OEpRxw+B+PnZkaxKFi2hD5R+8P+RN41sHVysgFyN901eYDERZdeDvBVV2+f5qvE1fsmawTNa4iQwqh8KSiJ7Q4CCRPNdnV3xyl5jz/4oJ5WePHBZu7Eu7PXQztoP+Ond8tiOqa3hF1TYIt3yeh9fgfLr9WagMB5tIjQKqrMBBvaYnrp7MlIauPFmm+7RVC2lGBjgyD8CVbZ7jZOdhzqJoeIWDJagdouRnkEhHCbQ9BtPSamanp4P0VHVhDDggVEThaLsVx8hyq4Y96fBvVhSIskv9w3kWPeZozAx/FpDeK2mldU8z1LoXWTmFVN27U9lickjyPmr09YuCXmdvu4OJs0a5fAZNsITj9yVgYxAuhDQlXI+yFyo57bjiD+1z2G2rxhicwkBb/TzVpELqdMYDOv6qYatiUYvBNEBY1sB5txtnebwYYz7coeRv6BbE+hBXKy7AqcADMtJkoo+d9k9w/PrHMkZPz0WZEOCzyx94sgXbJ90Duso2MWM3YpvhTMKpBfNKc0JBjEbRzjcF8HsnoVw6lp5+ifHm8iRgEEFhCWO8iv05t4BVVLNv5qKFlMWJ60O8iIyoDSNfqaXUovHP2u6MdIqDLIkoDjtth+wmSU/yS+JszqeVHdjc+LNdyOT3NT/bxaVU7mMY1Y2xw2dGRENtVWFmwRcA1VFagYuL2K5YBOqcqP82N6dOElT01B6HgvSItvZ6wsw/x21dUnP5wREwn/ziwgLBCgsH357WSYqwS4CQIfRikdls2edJcDDI7Vx+/R39Up6Ry+xsELPzTqP4ONIu5L6dRp4y8vqtAlhae+g8BNcIvPa5AqCabLC6NwOLdV+X2qwJGIJuJ5eoUrl4r5vt35GsWHP8LpOp5SqbEGTQN9c8prpHJLOj+76Y3mhpAZVqIK0W/23REkNRYR2HXJp7nf+MOmZnjepHbgENxgz94rNkS16Itr5c7ruR5mdktCt9f/czm4pxDSx14PaIEJ4+YGmDNZQ7gqpP5T2RsvZI2Ws1sGKODeMryPH3Fh5zMqMqQR+1OLRz3muc8vvmkfelBN1ZiljTQcn65D11NyDObHyIwYT0GBtoYie+yr76GxXjoDD4JznAwej2N5V1GyEZRYLNC8J7Jl13AH7e2NRxku9ySGJKHRiIq0gkX7tA92KpwSS3xvuM/8KJIH8ocH/E43NC94OXp3ufjTn+z3FNVDW5VtGQKEY+NUfIiYTI2y48kq1GmSzRyMjh07xZLlgHsaHr0kCJSDQ+dmDRaLaFwiISkp64dP6nZPdpBdmzpvE2LGLErxp0GYlGmnxNaC6L4x8LVGEzIgCHz1MIDaPZ13xFbEPKUAqoZzTXQ54yREze0eZfiIO20PuHxReDEIB1pYE4S/KnF2LDVZcdXG6f/xeJCQzoaJo8yUcT1Grr3U+9ak87NIjmpZm1xeVkTqoZ2IHZNs9kqrrEyyQi50gVhdrna6ZgIagXwUIEeGqyHi1C7LuZijH3VtpLbLocro+xo7iBDS7kgsjoR3FDrXqdZzHvh2aSIPUGvKM2TuMD7MMVn52h1tarwhuLn9hlWtJtnNSBTDMBPm2QbEDcvFC4FlJX64+CxImNYAo9GgYVxji/5+SibtLXeMPET/lptF1uBnlunFQ+1cmkRe8LWVH4i7Honag98P96UwsmS0e2rSCUYCgLJftRYUh+dW8QssQZEQgx/dX7A4jjxvMfXAASMhARAx7Fv5NvMzdyv1yQeyXq/z7JyG88HHQ2qIKVyNiNdsWmrOj7Fks+Pq6KhgTd1OWI11qZb99k92obW40yIIDDl9u1yMuSp/68ULj6uibH5IhywnczjvAtwHmlNcCnyx73ot0K4EKns1Hjthaz8YjTnF2CHDV9Phmdmdt+2YdTAfAtqLLhbae4RUxuqbzmOh/GuP+yWykPYF3bPMjIJuIzC/OtgzTfzuncA42HPL/WPyUFw1dD6GzZVJCYFLfhsJDu5v3WyVv/glFSb7pkI4Bynvio4Ib4F9qwNEyO4iU8Vu2XiqwKfqy98+pNDYfd8T/oRjXLoyqZ/kpe8M8gj4J+XrKexMPDFq8c8tD5ZZYaOzzWZPVR6yX0uHMOH7LkqZksM3ZVsNSyAkR7GcyvkYKR2RuA8UDTrSQkun0RMYNV8ndoaLdmPJeEi6fAKnfB8EuPP2SUo1cebaI976W7DbsvibyH18cma898EY0suP6UWmKYeBafL8/tBiC9sQ//+FSxL8cJhbIlRHCYxVdzhY3sxp98W0i+hHXdzdXE/fMWQqzVCHkL/8VeKPu+viZSMmJDcHA7trhBX7j7rIK3+Rk8nSQ3RhtiaWLLv99bizFDAnhBIP0/cxLXt2vr7AUhYBiAvdlpuAmm+yqdN/OeWDsB5rc8iojx6yJWdGsackbNR7Pqt0jKizPp0ja2V+CNBWxn1UbpN0LdsVD2/Y2u1/kBng+SD+NFtRF3yPfCxJ9nnVWLA4eedg7KYNGNc0/srolB6/AcQja4BOhfkARgOWGnL9O+H57IpOM0vxtHuEeEyA/HVbpryGoTgjSSkGy8EptjfFQC8dVjlykaDXAkw6pqeIJ/2+KFZJTmxC5fRIvintIi6P7IRoUGxecBmGO8z5p4mOVGKjWRexvETFBaTfi0Xgumi+EO24Wb8fXMt6vb9F2njHbv0PZxQ7LKUGpcX2OTWQkgQ377E2yoCcFzZ3752qOdrxFuaUozx93AQpzH7jdgcb2f1/UA4nN5M9Pr0dtThy64zYwiFjSE81L/ZNmCdLQXelixL6ayAauk7n/zu+hdsod3l3akDcIf4aUt/rTWNuSD0Wng9eWlQmUBNhrnWaBHI5o46RatnbsyPKfWSDhuYcWemuPuPzZks49MAa1ijNfwc7Qgut+VWh38wkOSvN31ErMDeqo/som9ilfeEhmHur1SwJCgrmdlAIfXtaAap/Xh5DyTJCa/82VKTYHij55W2rylwLK7XsNlvg/ARCwWU//HxmNsJHo4DSBesPig8qX+HYppbL9TR6K1r432ubN0OGhdO0eWD7jBa2xGz/3zfo367hn7s15bz1TnuUSVI9ZfNbQpkSw0QEdaHmNaIHpkUKebXgITexKE+98y2ErGFkg8OWLZGlgF+fpr11Gya+KrLBD3BuKfdXNxpQO53M6T7y4C4jycdGRKaRUQuVuOYQ9HAW1UkjP0Ln+tUUKW4f0z8GAEv45uVvFKU1Hhlo9HkDLULHVdo6GMc0O/HfsUlAbvNZzc34s0VfgshPkjLCSicHPhBrUjqp6iwKtPhmmJd7whQscW+DJumBRKIrTscWDsOr+Tm4mitiDY24BMP18FT78VM7wXMkZtCR2hd9C3avq3QNpSK+2d5TKnZGcPhxWl+VDo+y/BQIDN1rdhXO912pO+CiYlrnLmQ5pEp7rlS8OkYh/QmuqBR/qZyhqEOGglAgJ7nvW7zYicFCiKFep4qolakSBC+co+Ng+vxSze9cP/HBmmsSdi1CNx5+q68h25CqEzxEloSC7oMahGZr7rabNXK2C9cSq4jMmL3vx/rutMuUDR6Vs3kA8sHPs/dkvV29T0kJrVGhnXNU8meoTfR/3ZlxX4/6HUFiX033cLFUnl/NYMq/S+kFBaBGlLOTeKO/i/J4W9ZlY3r5hfP8N0vd9hy42rDMVIbgQosGwvXVPO6VOjoeZ5uRwVZ6BNudglsGHqDYzfw/j0LjkkKnAnGQeVVNFr066eRlhqEQV03/dDHu2ksUcu51XsDEMtbHidbHhkGF6szpBs/XiSCJeMECXkPG/hENjNO/CoeKW4CeSNPfzsw2pwfROkvS673leJpMtEapMBnZUrJ1FyGSzCmzjqhI6YnzTTvOKZmDZRXeYccTJJzyyeDpNE5P2rsNj0a6kZRDQpZ7GgH3Bi19uhVe3+UyIhcV8vwu9AJR/xYdy+/OfpqCGb+qtEmmwuw3MVzjYWZgKTHH1ymDEZyRFqYVV85b6wuLJ7xki2FHkivUde3/IaOIs6PQVj3FtKFDbttzP+JiMnxND0JQ3WUX1+jky6BA3r6+MGwIz0GECQpSrJYezpWDFQ6wvxm+OlVEKaZ80SRUTwdiabBuJp5ccqC97Fhv9jOXoJn7dZD7FJEbLHQ4um3w4p6eHfQtvmPj2zTM2lKWHBdHjKN9C9BrIKngiS0/x+n3KF2Tcx3wwb0jyt3nionstM/j+UPTBM9TPWm6AXMPiiKDA8aqocmcl3CSnzfUOyFs91UL/6WM/Ffksy+1wV8tEyILiz2OggmJu+urPUI/mtGo3TvUVqAnSxCMr/8k7c5xCh1YoeExzgJeNPeeqvnocLdyT07srNjnvDRA+S/LNsXHydaoE+kdpesh7+vYJGy622nbPwFIRWVRSWL28DtbWmiqeWoqI2jI2/C5pPAZeD6hoN4NRxa9BhkakHkyjQlRR6Z4DGKJDk6CJ3H2RSR7rlpxGla/QJ4RYQdkGsuxKfhqkrr5SWm54sL4y5HVE11wMzI0Or0nJ0l4gSz+HAJNrslqjveg0cxSTO7va12xHr8irGDtWr+x7WnJ//eeuMRgmV8+g31+I1ZnRKUdXPLmCtLWmDosBufgn8PXR2DjNHTStb2ZlKFW0WeFRvcQEuOm5qwp/qJaONd/dDXrkyvIu5WZsQOY2U7HAHDOVhP9Qm9NBItVVAX4wZFCa52C0bcBSYHcGaV8/u2+Yx6T8fGsY7S7KA0yQiQDV4HQMsnJw7/Ln2QqqvsNFXy4GH+kxw0sIH2phmDwoSDokgn0GFqnNABauklKC1//G2z+VKTWkjBMFBQUCqe7xS6NC6DoMBAk9qRYUOYBMW1A5s7n9FHY7Z1nvralPzlFVgQI0LJ2JqD/FeIq/DqlClkk86SVeN0rmFvKDZNPklhqJyuFDsK01XltXfi1yubD2gfI+mZ1TodBGdjrzkVXr8rd93fthLR54pJFMyGIUjXvliQeRSEahLiWmkPKCuUdpkyZEPQjhp/qMQmUZG2fYGYe6pMjKEPO63RxzL13MMVVjHQdm7qmKOyjsZvwY9hKcoFTqhDKIKOZLC38iNqzjFcGaZNvfVmpYLuyzpFvfBJkpZKrJTGvfziEBcXnIO83JTNDOEn1jzg8QV4FPblNhxSRUZ6PC3lctiuiYCsEujSax7MeR8p4CgLlEOQERGpk/rhluiYRZkk+otNX0vM6zG1IPVmja1xvgsc2SG1twwUH9JWNa2pQWe+idwaRLrfbSXX12VT4ptjgZN5EzZbhenCAe42vdW/mjN2WGnhuT+z5q6civ1outWboPXBB+UMgwKxwJ9X2hLY1cEYhgKyDEFV4cT84XHeqRGRZn5LaB0Y/d7p3jyLjQpp3UIN5IVxiHoQRaid72BLf65h23m9FTrbtp8DP+af7jWqeFDnOgkVae/hLOGpYnU/ptJfGlGBLM5iM1irlzVajoup3FKz5HG+Wt+7+XCTlWLBAevKo/dIM14zHMHF73jGRixSWj6SxOOcvbhRe/H31GG3cL7GZCzI68Oj5CCiqvyKYKNXHyYFjjp7RON4+/A0SC2O4pMCDfy4bX0Wxi3jQW5Nk49PiQ7TAXOnU8AeYqozgNwUbLXKmiX5KlK6cYFcUBTvJAPuEbhaT99yAaiCQWzZIPtNiB4Q8iTO1cr/ErGlNQ34FCpM5ZJ/cP0dVQglaryYnlKEL/MPfGWxHAVV0ZZSoSVDfrbZ9TNT3FCxRcTdOaVTCghylBek2LGN9K3Cod9j2C8y+6X0vjqzIKlwlHByrLUh0+o9JXAkl8tbiDOa9BNo1b0kdhqYpUk4HxNCAEjGUYBw+guBrFqa47eqqwRXfhrMmyyPpE63NM0VJ75mkdUrnUgoZEdMwPf1oiyfcNkGi8NaaaAiea8nW0gwb8KAPbjtt5GRyHiGBV9Yqwe0M6AJJ5W0QlXWIzf8iEj58OGF8bFeNeQ8sKrPcpUd46AIloDYp6JNFo7wRI74KBfvylXHh2WmxD6NLNsVLpI2bxKhqLG/ILVsmxSdUSorlFgIFB8VIuUCWFxvFhYGrxuiYqsaJVfbCsnJrIKF7uSRK5n4m6ToBdGmghKYE0BmhZ54tIZ2GmWE0AezrM34EcbaVt0eQqgluatHmTrnszLNvkTY4K18kx0c0X+VXmgehoupiA0XTxs3F14Tq8Lk5l/dzUqasCOi4+A5JNd4wWl04pMh6/xM8LkpTZteU5cJl6ImxJLZYdGFFnS4Yd7kWjpiLN/igsahMJBul22u+c/NiPAvfaMu9uSRYAWiUluRiRqHqg/OpxkAC3YAIyiU1hu3tfX9yhaRnPaW7SW3H1OZOoeVSN4Ovfs164VGCRgsIZyncVkY027XccMGOtNcJ94vkb8+Z6fNyQTCzslhkjzdtRFBo5dNjqkogylP+easH+G5zWosgXSPJUDw2fzWjtV0lYn03TCQPzomMYYArlvRaEmVoRAqLtaEyhTca6mOvoleIVRV2QjugbvRzXkeARWzEWO0zXFDgwANm5niI+wDfslsHlUupXblW9E1TIJqPT2IcyKpIs7pGEh+0sV3dZoxIRF7XSRWDUD/KE1mM0KT8lA4oAUM/B7Doam8+qBAws8hBNEqKm/m3EA+UpqcLULTMawKEo1aYiU+H1GPE3ag1zYNDxZGXZcSqMbTVQ8HOLmWF1ONtt9OGxsW05cOARJsTQ18s30KJ2ooypW3FNSZ29OuHWbRnSivTsVoEtO+kr02BsgfeOi/a6mIy0xhi17Qykj2F3rBvUGTNuU33i7lj+wJNEXERYTcHSKxuaiE7D1+Eu6wYYC2gY1V01z1ZOQcFyCkxvsrmcQSBtPeRg6h5NanZWjBMwaUxFqwBJp9RV9lwg1gfQ02CbsstK13Ved8etjvOqhniI/hjGKQ0KzV8xK8RTBl+vz7andKiI/i1bylfbEDTi4ngp07cjNQPYqiI+4f6WunBncIkOE/g8fH0drngC6/LdHtgnQrLJ3gc02LJnB5A4l4HVAwM3TVVibDkgdwgk4EflF1vvxniIET3CX9ykXWT2UVVZ26GEMd1rztvHQId12YGfhd79WtxI+m97ZUnJ60p3HfhRffPnGXM4b8PQyeO4J9wyitBEVmOr7MQVgxXsVWTju0oMo6HxG50NiPwvl6X5visrHM6TqbTTj1j1KosD+nD3V0sa2qFT2AHCjx0dDrW6khTtE3kX1aYcBZq4KDh3tO3qEruHpy1t9yOvaRVPLnNeoUJKgI/POYp4sX0HWsLhIepif5z4zKTBmE4W60k9clqYqm3GnqMko1AMfIgzViNOGa83lGRGaLYZd2WXd4rtu+zFIAAbrz0MSW5YVGQ+e86yKz10+mL8JRPKEB4Ea3a/0xSs5rgjH2t5ntpVzW7M6InBtDDpjXW412dCCgCrH2cmBNz55dfkuSVVMb2W1U5a1IF/zAmzXpcexTQhywAQqIb6JO3ND6PlqDYhAiKaH8wK6fp/lOMr3gjML/0lA4Ffi4DRWgor5y2ZI//D1/3xhnGoPcCT/7UV+De9cnKmvT8P8UCHDq2Mb4ZBS8xpVES6CCcqhka0r03G1bGSOmnZrKkDsiEImeZUHOQJmvwkiz9GiUTUuxAxw10VsROzqIPsCjKL79dK/TnksAxg4yLmM9xapfMVXAUDdvkkU9xrWc4WI4BL8K/jYb2q61TdDoe9z6bbBnoqn+zYIxRATkChW7VumQtpZOMDsI0rmDNDGipzLbi4Y9QFBqwufGajCkT1Iq4Pxjsa+5unFnnxRsUL0lAeoPWKmhtGgy1fffvfRnDaUWi9zTo6WYD2C4MdU03cyzkB/tD/Qb02X2ZLiFQAdM6aKUYyI0Dm+TUH3S1xTUK1YCkDZEKM/NN0PccjIpqTjygjCFuqa7VBdMPTv9i5ZYXK0BFZmWJBSQWcZmljQSYAh9RQsXvyJZBbsS1/Edn1uVVNg40pPWBFCo/yqtV0EY3qrrDXSqhVbyXs52WUyc3QTsD1DI7Qk2q2xXv/dJdYCLWm+T7PFpCOprTLX2U+GNHSUreRF5zLcQNZzkct5KCbnNegP9zQHNw6Hm2oXQMBQa6GoBEMA/0lfJfO/MSvC5IU2o1X5oWGFEOJq6F14u2EQTfGdVRtcyFq/4yTyPhxzvcYU74vyfvu5AwZ8aWUOMI5qixmj8tcgPrmGmzBzjuFcVkuSzkoDNElZU5aHbS/SJ2koSeW9oWWb8V1dv1JBk9Y7Q3zeJGjvj4no5Z/OoVefONom47Bg5/FpJqcsUUEwjnugr6gUwQt1fFVINHpwlyGOHdlmQ/659E/C2gL2/+GwqmsmW//F3iNpDINkVRW1P0syYEGEY6/IN1ZWx+XrWsvh6o/x2dFiCVZdTbNCRAR834pMtHEYK+M96GWYbdpO8iSvPhiRJzZnTTv81BopV72kB1aI/t10uXQTqmSYLi+Bry5az/mpDRbbnprRb7cucwcjtIVcWYSckb0yLQKas9J2uqd9N5hiLDqEqnHdWCux7UQQegA4yBWXV3e9Uu3YQUWkJF6rQNbcUedcIzvV45WyPr7GnbUAiGTA6g81D8pI3aYBi299uBKOoBXDclQQPRi/dXLr6DmPMLstkPY6np03LAB3BAslusGsMufp6w2lgUYf2pjLw+mrL0inSpw8GX0jU7CVTGPFh7x8mYbDVrV7EtdYjLz4tZeWuO9cWpadBgO5Y+lFW88r4W2239rCntJTtS7wlH+Gljf8lSKgx2Ax/ePaoJx29dJSSxQcYfNZpthdLvD0uruUJFsgJTgfHgKqcn00TnYnGu4Y5Xa+qI7sHw1NgKHdbieRwBhJn+AGbwQcZm9/er+Vr3DakyAN9A2NzJczPT/EHInNNxkSI8Yb1R4NmdFu4Kd9IsjwFk5Qiqh8LWzwd8gQutbm2C6aN/KC1f2+1WprH/QdRjvkOI6EYkSdOcXwEKmyjSw/xXS6ouNtuX4ZEPvQXYwMxJdt0ylSwZzMvuxnxixy25iMuZRJR0/wrvjVazaYqWkx7a40ILJAx68hxhnUTZpQv4u5cSknPoWev355kaV6MqNwkOV7LHNBduppR2MsdpkB9b1BAd6CL+Kb1REEA5VfQR5pJPnKCXeDwgWC12DoAH4BB5fO9+fegsE+XlqQ6jFQnP/deNK6pY2zyLYijunE3CjfCHtHAirNvBlc5z2ktQcp52LRNLlbg5JfJNspeQSD0to5AE3gidED50ryIjnO7xYgR9kMRjhtnR/uubLaIxQ0KyWXicexmEO1WJIK1j3usehyXlOdNLWKYRU+MYLUiJJ1ztwIs/VxmBohYz42ZUhsP1orV5OlhoasqdeCjhODe3FwxEfLRUM7mk5bO3nAd4Wx1TN08MsGgxqkPHcFv/F6IUDW9lZP7bTr9GivuIlOBTCgNastTvb76J+bD2fzPWYqe7m/Vl7etA3oikJeluFpGULG8H2/HAh2Hge3hoWxTTD0gUdECp43kIgHE7byumoyWujhyAPXXWUy1WxBN4K1c6yNnWgQ2G0VhgCjv4eon1zdx7ynqJlmI/ctVvX9ObS52T7DqpzK0wnkYZdeyCw5QQltfvfheF9DjZNUIwuRsbvv7iAUU81spyc6MnhkLNNKzOa5pSqEBtY8yxPBRkjn4Zc8NRs4YUn5PPZSMaEzc/2uSPMPdqVkb6eEECQUykuM6x+bC0eNstDPHpcih05sMYd7u74di2s3QkI+2xTIQmjx1l9KPZz8XRJYYu9LI2wpEQhSYD6qQur/w9QjLhGO4R2Owl6gPs6487+uxARoKzcau1Cp+6yS0wk+/BSG0YruiLmQ6PQS1aVyF7ugmaYII8fQjGCt57My4Wf1YtmPBEDqlJDf1zL2EPi5gIst3Qu1YgBeSM7PN3DKBIxtFMrNuMnVSc78JjJXKH4O8TpVwNv84ETYgEGI4O2jQpBqk85gSS7RpYkoo2F8U0oq8wfIZwF6XthRufrIawPw04qTk0AvJ1zGd+zX0RyMBk4o+YIGF0678q0aNYZmhlVuIl92xjgWxidr6ZznN0sb9JsvrMSdwcSPREuWSvEpi1qQCpraq5qI3yP89g/auLxpGJz94nTgPpjbObTLkJ6qzQVbPkPqT/gQ2p34wcXcx1UghAAGDU9CsVTN+JK89WGWvgi9EuTOBAsGykWyPJMuanLiLRON7Df4ZZXYDY68ciuU69+vb7ejqLq4xnhIhM9o8qaS5JgMu3OEZX7h1dusKFLHcMgmODQ+ovvBUhNZ7kR2zzXCtyM8tcIEUDNe3Z0QZpxd53oIgFwSPER2VBxWEFmODC6w8a07ZMAUTjAlfJ7dqVsXGTzj+NcL33/XYr4sP7cI8fn1n4635dsCfuWK8ueY6rN1m+4r1RBuw+J5kdS+cpkmyFUfZu49EH5I04NbbtS6Jngh6WpEiU4euRbSkg9oE8h5qVkvDmXmpfolbHz2dV0vuBfeLu/y5gXihYy0JhgXEy8FRZJFnxYMdhWFSBoE4y8EYemba1Quy3V5wtdfLCoOK+CKhAuH+O641H4MIM930UGPqf3O0bYl/gFBthDGlbta9tclrkXuit/QbKvq2057JPP4wv3nGqSCRpq3WOksiQDhdrvUUuQ2wpKS7bgh5dCgm0CMdzzeDPfyEXFJtnvaaDGDuv3+BEla5/ZOMy9HjhQ0+oeParwmFeHGIoIAZfPDKP/iT6/Up3bFfB3qNPAbw2GaM1Rjw+uDxCj0uC+SB/LeK3FoPici4s9Jo/zR0aJKgBP4k9goy++weRLz6rzgT6xK3lidIBgsHDUoWQsuLuHgmqCmpYObxcxLwK3vfGDYzc9XKNrdAaP7Sql1x4dMo1NhpN9rczb558TbKSCAfia5+lFXmTi+FKscPb2SBvPMHb0O2apWiuIjWEBbBbQVW8ZsQFCIMSck3JUF+VR8OnTvZM7p7pD+Leqg8Zzqyf+k/HrlDNQw5vHflm5gceiQX7c1NshJntrXRkgzUof/gGFQBpaT/Jf/wxnPzQJvQZrXT5YkwTbz8zxTuNOscMbskw0VSc0xDsjZaDCW8jk60SYhO2brOYFClRBty9evtO++dt/bQHgmggGVRgTnM5Xr/fB9s3LdDTGlVhedaE0l2ymjCLUBQnzQff2sc38ot9U4XO0vZGBCapuNst4NuiAvJa1QVN+m2w4Fq3tGlCfyqBHj5csspFDiKx+UtedHzBCYroXE29ULApVjSk/VV4BlJ6XV12ls3Gfj8eKJoGSsyLbt3a7ktK9P2USPRXwTaUiAt6YXe5Y984sRqroFP6jZVhTSs51Il16+yVD8dv/Ro8oePL0X46Juxxpq5B06e0eLo3NVea+viy62tQsnsRKwZeabdZy7fkEVJPQJ5f2cT6QIGr1fb016WLB1uFxT4PsF6mewvNjmRqdpLhRnpUaC2J4RrTW21l/HWuO1IsgctyAfNonwSDdUfbG3gFKlnpVjTVJsNxwdnfy4CBEbf5chwwhf9yD/P1rXceXTLJ8JBFzMRP/zrpRuYyU8Uhi01lbrQk2H0S8JI/oLam5+4NC1vf14S27QmwUC7j4VhzYj3krsHGjIzPx4Tuuy/LT7i5s1RZ0RDFeC4KoAgY3HlI378s8M9bd49KFPmrr5PonI7KfPnYrgCB0lHXiMn5YYnVsmXGTAawQKwVA6xiOUXsisHwX/NkUZUXIh11YM4MHMgC6/cO498Mj8d+HedxdUoA2R/Qj/EOkzXQKDzNVCwyVbDOP4Zedp1fWsLku4ElHJUVtVz1l75NWBVH0/24QD4Y0IwRyin2/WOec8r6flwRzfvx/fYe8rtuMJKQG/AzLSe5hzNNX7PUzydpjyCQZUqQ2MsgjOkWnU4Xh5OPLV5Ipi3p3vJSZnwlTy+E0WpEh5SW46F9x3EPyJlf+EUWxX1YxhvaAgK1nvrIuIRbo2JhcGvGA9hx4Qhq85zeG7oGRx3NVMcirXyPPEJl/ES66T5TUt1WvZFyFBffl6dkvtjnpn28z2nsdzTscHRA14bcy31l9ZNQdjLDcDoxfUIIi/PHTCn7LbBa6xYE8Tn7by+1QimkK/A9a2ufa/Dd/SqAROXJf83+k9FA91gIVp+VeUVjFmSJcs9UFmZ1+3JOKD0LC29tGB/Q/jX8KapsGsWY9L8MCgOalP+6gdDa1PqyqejkLFrnbZgD2oe+7TqHNXAfNQ3o8Ul9t69hMmHVS7IKJ2hHMpQcUd3BThkr56LJ+dp6wsC91EEKm8rjvoFtqkJ8ObWZgSLtd3Q10nTdHQxUEUAOJgPRYlgY8D13KdSzBvZ5Gm/Wieo5s8lY5uGELdNVOr18y7gM8WoEuS9Vzm+rUkPVXc/p51O1KG4xoNcfuteHM99uw595t1u3TFr3EgQwjZVDHqZiKq/C+dwQFnxeIcmhZZTM3xakGp141Cpzi8VpTOwWdlZyhcgUC/CiBt7YJ1KdL9Sl2dueX9xSxlzbRwY8Dyh49Io1QOV2Bcf/eEU1zSvxqPw46/Alxj8gW8FYBSOV4seRUPTB5G6ZYPHDQLO0sFa+dtTtx/fp5Mmi/ilVtJnwTxUS2y9xMRvXVN8t3P/ZwCqiAFKWWur/F3/a6hdyAC82HgT1N6Pbh0lAMRpem29FMN8QIs38Jk2few7tyBq4quCH9HONbeah+aT+R4hAOFzyTniO5Jt3mGGwpPBnYMOTwHtAfEFd/wLsjSl0xs4C3hWqY1Pi13QkFVmcLn6RkFNe0jj3AH6v0Z7CHUhRxw/vZ/Sjt/UryTQ+JxpNgiYcRJ/s8VwcfkvDUa6uBvfOltH0fcMdvQZlN4huSSYq9SQfhP3ahXM0aTclI0SRAIXEa63URxYTCCWwvL3OdfV6/1IgA3zB7BzJApeVmJ8+U8UBxVlUXEv2Yb4oC7hxZD4c+rOkZ+r0uyRdHxqZrAizA5IqpuT2xqrV4JKKMPhjTv/Qi9X92LfTTuiv5v9RknaUXBR+I7GZcBlacYOG1szVBXdCNRU/7ficnrmv65tb9XcKHRW6vE6H6FBgdF06T9mJmfeOyMDx1nfgUqyHPMDlFtm9Yq9wEEHJCiNnZd9rjJGiTdxuDN3m55GRh/jLpKj3fdALyhmeJMVHFJQKRqhlKTixUO2QuzV4ukES3Si9JQYP190FjzZmxaAoVbIYNOy4y6DkrtTa0WIcxZLZUYZ9Ei0FfIe8L9YoMS/iT3hbLRt5GkrrUkfPvWmPRdZCUWKEiO7yE0KSZm0C9A2D8VfGJDiHTkx5V5ehBp6wDXdiQrk4iicJ3QpKmyz07YQm0zr3U1uNw3WBODoNVYBZJdgf6TVqoz5hSYwh+zdTXXvXCIvwM+AtOOrjfc4AfWOBbFh85E3q6dFyL6t+uUB4BC0Alu7YyhRSNJZcl1JJixmjifuuUiVDENimeAxKLA0gp2PRfG9eiiXot8kHDgaFoM4dRbCnKR6z9Neg6bUyUCDoTAlfZHR8b25NXiRqUHvp2PUwRXZ/S+/a4a24iTgvpQ5t+kCbAzPYbXaVLj67bpoz3itv+h38KYye39QfyihgBoQXXxLEmDPmjc4hTbDc6oUTrqK/dPP8GdCemA4mAfFa91V/nFrl9D46UiQUrdwBtmm/QyfOFNXYOdspVHmeIS4SCvYhyI07oDW/IcvTrzIDxv9Tn8YtAOIDScUag8JkIztk8q8eP5Jpm5aXWgzO7ksRKcq+qVpX5/atYrNauh9GmdHNOnuDcdHJjUaS+fVIjmc3qCmRasHc9S6SPXFNCV4PwrMdYKonb9p+mA0vbQT5MwCDqyFnJP9uvtYeGFHNeMvF33VAx22w068VyyW2kNyP9JXWZFENQ9l0e00ZAZm0c0jb6qWxPRLXORmYBqYDeqgLgK5u7aUrozyWEXulDm0VTH7/SaadtosrZFyHrFq97rIjIzoJltCv4hYrcMIjpSo4lInNwZbEkk5gxMuXrMUs/u+3jefth0ImP1ZKpZty7YfisnDveQaKXP+Mq8R3nrRU5uhPsmzTxXtb/8uu5TgqSOj2FaRfO8ihkUIdFoJ4rYgOD4J9aTyn3o820bZ0/MFY9n+TfLr2naN50HZnYZ6eM39viOVNml2UtkyDJ0BmKXh5ptelhO/JTGPbsaHE+pdkJvr12VynqEM+fIeOcPXPrAhZ9bHY2vo90gEowNN2y3lxGZKqsDEigyd6fNZD3fDD3tcH1iUCt2qLiDjYsIg+ke05Gc/pzg8bgTlY8RKO+j1EqzSJUunFqFuf82W09N46PUg4c/i6Ldzp2i0G3k7QFrXciD9BauActozmX4Pu+D2axrCPD2xnN1HKbTW1DPPKgf03R42kiF+qM+VJXmxyoo1R8ZZOtUl5yrfwmrj8FAx5ySstW2sJ8gPydFZLgiQi2tWK2RA3Rt7wklbMDPu1OBJfwmgT8mV+auoO79Djw1/hJGkZwPs8t962wMyZj0t81ccIYIsY8JjSpYq7GveQlQ5Rld3RS7cexFGl+jf2U4ld8OP4l8BPsbt1m/70mBpyyv87PTcihNBteK4AFEG4Vv5/VrB5ywUYamJgckuzDITj9O9JKnisaC5ST2uXpO/7qgzGQ7KRXoutXlL7X2tnFmHuTCoMnwYO0cv2cvgRmYDeEL0QvMh0LAnrpNqzIEJaVF/VfC+fpvub1O/sjlbKNnOZRiCY4hfD4SiZsJ9XzozouUCY1vAsiMX0yObg5XOTdj5D51DwT2acZXMFVvNJhFiMtYCWldMql73kozfb/ojNDfHc3JDM9aX0NKvDbbVy7iy+CxWRF4PDVx6c3JukVRP7shGPrGi4VFkS7waT0/eBoMdtsEIpqEWsPZ11xpk/ehFPKUPym1AkZ2mUijpZJtW30ABoUUjPx72Wvq9bA6cKWxDxQ+EDYV4n7UjAEogTxKkcJjKxvzVG4MG02H8o/MpnkqWvkWAwzluJ/9F3X88LNQ7ehsFskXOIaF8UuUEz5yNLHOfPjQ8IrCWpBDNAp9GDkXlB8lL/DzHQIY/w5yXiMsiEOMY+azhIQzgonAXrhMFGG4wFuMby+Qf9rl9dbK2Pg5HGXwgWD44HsN3IOrm6x4+6W75DfCbzSzskf588nBqI38vl6TdbKCjTdTkSHpm/EuzTIc+kncawsV55wZWlW6xmLHf8S7v7DC2bIVwThvugjADQ48Ax4B4OvG2lXckvobi8YSVnaNUsS+Di60M4tnn0XKpMENBoNHmqyyPGfsR1lVjOQXmbeGTOWBeGIuA3inHyrSBmSy4Xs7WuWR6QrZ6BlRGDiab1OFrBTyDfTUfZ+1ioxRNR0imh2HSNmwSL6PUVUIgX6jsg9zmKkZjlwF6KSXdJVQRwCZBzALYRbhjdmHmSR1jQG9yNO8s3CLZIxQvcFwrFVoUz4zSAld6W8EUnanTteKoB3S6u31peocnCOICEfBFnXirRyOJnjbSN9wVSOCuxdwe3atx75RXPiiaChdbr6ktpM7m9IRrprUwEuv9/zBWjV+ausl6TE6fSL5QOLMmBPAlFb11MwtbKtjbCl6po4E6M5uTkkql8bT49ajT9ERHPnPteYYzEMkxy1x3g1UPFVLbdzzHvFCgsvBUNmlgbYEF1NgDEO8aPixl7M7YHN+4XwXINyW5HBygleX/omkhJyvMWivh+lTasqLDvczT3S9OJFZgyMna2RcLlUp4jD4TYUitlYWjRUJ/3aQSPXeJJqmVKE01tSDhFpJdRsxoYR5LynSB1ta28B1R0NnMOFULaHtXA2zKXuJNnJsHLuc5o13eON+RmJv3xSaQDzDRQQRO8AjJV/VyXpGc1VjgUsl30CKXgz67E6kl5VpCpR2NatSTVdkzQyEY9x/adl695OXvs703fdACNqmgT/TAqS6oLpkyM52eugcmn2eJrvzfaGfepuzsz5asfy/8kEuAdYFcn8/UcGM3ZEgcvoM1kTzxV3diV5FyGunslI2QQDM40zXvXZVG65xuIzxm1X3P5b2c1Vdf2S8xVw1wJ9sH53lPkWSEQsPXgWgYIwiEpM2P0zC6kmnWCTLGX7QIuGWLHYbk2WMx7yWTHgBuiMnQe9zVydTAZWP41WHa0YgdFXqg9SeLB88+zbaN37azYfVwPTaYNnmec3BC1/CuXRa7Amfpb7OKFqYbFG74UWW1sjk4P6afaO3PQrxGwMbzGW2RZ6gtM+UKZ6TByS3JxvhY7CSNdvMiE/96+SOME4CfngfViWJSrNLGWfg8ecGYoyp9DfItXIj7ytNija+2ovz8RL0KkzX1BjfvsQzrzydwPIAjAOgGQ3sRTqYGK10k5csjj0Mpx/M6aNJm3rrZsYZQYGkB29PG6G5YulkrmqwzHRq5Q0Y2YGSfLfdqhD2xjPqlUk+Joxbee0YOVg+FWcGn0SN3vYKIdAJ76tfNkexWDjov4l8+RC2Ka8I54lPcEm+aJkeAeAiMwtcjtSQg2FGAVzGXSQyUay+QpP+TSkLLM7M7DslYKkUo2uQHyXUm/K8Wgi4iBoMueGvaDrxqSgqgM8K90DVP0g27KtZOaAqI9jt3YsHok5qKyT6IoaNHsD+kzCjZQM5lpiO+7sVX0tGZ50jjNUBbwq+V6setm7y1ESbOT+VykwZmbGHJl/1KvtHBgWeAGwWeO2ZQuos+zecYDPptpkPStVwPNU0i5YI5Y4r6g1+I7ClD7SgOsMre4i8ID8wBGeFjg2CrA/E8CYwQPzK3ktE9bkXP2lVcG9pBCWoVgIJ4sJmA1Aptkqa20vanhTj+7DO1c+f7fjz6A0Fo2Wz4wk2M/dTQSIFQ0Q1yzHRKuYIiOHTzxc/PkgF/l6/2d4jOJ2D++KPhSWOBdlLBFDAumjC0/Q0j8d3S9azRzvAeBEFTgCS8ANvgX8CLsNn+IaXNRheS6YOaAeoAfj7CwFgq7aPOwUlo4bXS5km39+3V+4V5wKERoDL2xawS9cR7zkLDZVe7IDQ0f9hxY9Dz1NBF0Dzs9RTLz2euXrNhc5WGoAsByfIgNqjADHEDZZ8ZJDsAD50GTl0WeA9doJNNVqUy5SVfOZUgdy9beUrG9IcEwSQpU8NJRNcTUtnNdf8ASaDHs6RaqZnS7cAQ7i4SZdrF9noW5QQaEiAzmNhhKV+nuYo5IGoU8IMt05LpZ7BkywJzJglqW2WeuKtMdXByqB8TAXYodjjuNoa6G7LpqGjyjm0v8me0mxEv8NorpwHQ4m++cjeQDx+XAayC+Jtmm6oC/s40gTQJJbDmzU6MK+BAH0XCEu+I+dxGTq8DZ3AdFxrM1Ayj48vzA3iVdByx6TZy4PR5QOL+sHQk82oblCUVH2S68ncBup+2ODwkSeNHhS7tFTZrJJqz7wiM7gBVAPzpJAfUT/wJO+NYIPHxHCmuFGbbREYeNShdzVC9DNsBoVx5fYBf8dHUfr8IHu02JH//UA/JQnByijjpNHgcWq3X3EXGkVMkG3zy1z/GJR6ZCdgbL0H8RcUHRLdjCYFwYagffWbVA8GKHw+PQpbXHDx0XfW/3DkaOri9wRUXAgPstg8UHxe7m1SomfwqPMGNJGXjBItK8APgMAivim4Nfe+KITBSUYdDBAXW+mbxekSisc38DmCGTQbBsabgIYDC78emEA6pv3x17GUstVnvi7/FUEcxCJ/d2BTUdgNkIVTfXgFqcvOTFh8bU4jLL+klHx0XemWOga7HeLrtpaCfDDVgJfOHsVSYQ7jSj3ayDBA2evHxinARuPKbif3rIXGkEzp54Ki/c407I9e+t/AMhipZeZTy55AEG7ITJ3faHj1PVjArXdf0XBGXDsHDpgY8Qzh4Jn6LBaEmMs0KBpAGmbWhC0qlAC87wDakNHdwPKDW8ZzXwdwsfCNNGs0OGVir4bo8bpnT7X1jPZxV0VYLFSkzZo9xliIb3iLCeMiADh9QJryjotvV57Z55VizF+Ww2pFtyxEQQ/BJ+aIFN+AwSgVKLqNZ/M4Ubsz+tXYVEGhm2sjzetW46r8cyZgeJqgAcbapLrSZgfF1E9fsHrxZlpxPDYcOgt2eo6AJx88vDihfMHkvJjB0PusaGEG/MqWSwtF4R1WK6xgNInsPvn/4GM1AUlhlcNjcmeCkoqQAjizKPeHlGHLBWnHaf+6qdvML8wN16aGc3SLYD6L6C5pUNvcXZJP6Y+e5H2Sc2wF6+OH8K1orUB9Cwkrjf/gb1xloS8l+WKgmBYgAQ3ca+LYXj3Urs5+4WEikKycuGdVx2fT/4hm7ETu/cjQkbQDzQ1c3AAM5ek2EclXfdDl6E/SOYjvFdJ4PgXQ/x0z08HUqmpOCjMD9rzShTcVA/zysbWXNzNW4plcEKEi6354wi6gwqzpQE0dwM+U/Ty5kQABv9esD0n0mDu0IWUNjGcG249JeZDpNEhsTfSxXpfUMGwKOml2J1QaOVduw+aahQgpWj+A6E2BzYOh06mCTVy0AEna87gBa/OjkwxYH7Kbr3+zNx36NmPFMa41zuznsPFdeTJWu4Poes4/W8VwKKQscNzfCaOLWT4hTLI0+phtZsuECldK9JFRcz+wSi2g1sBbNlry1BU7eVeTXRXpbD/aRDPQrikKxjC1N3TIa3MSKU3Wukhfo8mcoXnVdRkYYP1+Q5H+Y0USrGmD1Yepo7dQ/1d3fnxrfWpfrw2uIKtZuWV39EARlsTYbqO7J64etdbeRQLWxrOkagWGr7xaO/B39Tin4vfsjO7k5n3/dJhPgBQG1IFEpl+DDRt+7IBI/SUWnTSRkEkiEUINQU9qoW5vSDDF3StVAW5EnutphaBiI5hQVIugl5YpoHTkN+HFp7QE9nduA+NkMM5T8hVJzTJraQaIzgV4KgTQn6JD/R1Ng3XdEaRADHIce3qVcuWl4jRsKvRq1pIJouULJ1s5Ryze+BBFufgRgVo4Kj+Y5rWGFvOJNXYdwKviYI7OU3CKlxd/1MGflr1DZ2SQavjtKFfMGYw8S5rc29IXYi98AN1llJqQm+cYHbc0nhZNvBGY0/62i7AesUtIXppmZ3XFRHTxkkH7XxlnQxYKYUOTQLI5CC4HihxzTxi6nT17a8wesTI8A+X/ZiN0D0mgzLLxOBlaFbhD31LDvyqydMPW+oYxFD8q1DC0OUUfOqsGz3D9ndSdgrJT7KDWE3To5v/iLKExsmYWnm9fspZBlPQcGDsYPYo8930Ozbl5uDqan3fo1P7SCCi3kDPiAAguCsGlsIcOxgT1FsPH6ZKooizlzarkHfBcI9AVgM6rCnm/2TztyPZV6x5NN3eOeOc8XX7dxXROG6zKcGOu4n/IVT9x0QCg021hoDEaSkiWyQCYdRm7FkhhLmz7ZX52gw5zB9Ve16X0J3rvXXVhIXwfc635bGUlxxny53jLv67xnTA6DlQqFu+2ccyEOSCoD4p+io5x/+EunWRPrksFJNcXaYRpna7mlvwIbtoEgqrDOs1k3Rk9pm1WyaeJ8aRq16kuQLWqzoHR8dD/pygdKhWRI/lW77fUnw7MLhz7shri57xW8nAlBX3kS1HjmgWkQBN8ziyeWxNmLnspJOx9ZzNJgWzcA0zp4Ma4gagrDrpKBkbsYsHrC554GDsg9+XhCsTFj/wpcVNmz0qbVlH5+LpaRNAiA3axNuYaBSPbphv7xH/KvxBWk/iJKLxRMUp8zkXgTlc9Imi40hxhTg0Bhqr4VXQuIpTyqeRi39ILaBr0gpH+HERCHfuFG6XknYHQ9fUHpj/QdX+Z8S3HluTy35Dt/rj6MX0av5iyuRNV7pK8+zhvcaPWmmb+m1ZaR/qahPajmx2h8b6MvDWnXxoSGBe5i7zzql1PBozkzEYTMHGjz3DFVOz6ybHRkuAXN1+/wHsG5qgJvHVsFPQlc1U73bqLXGV+O3zkR2EQAJHBrmLzkDAQpe9lei8w6eFvsTxSPDICGs4cDoXTGDjMVcvnxKHNIin1oV4XPPRpAgMwYrrYMzRhzgzMXouYfps9PCvQviMJN5UGO9zTukVFWX+LgoloMmRO0eKaSFTc1RKjIaJdpxEAq3JbjBRcOaWSPxrSIpPdut52f7kflRqIc5FX4lhH0msLQ1C+jsCteLB0sePmHaXhLAjgbCZAWfJQkt5z4zlrtuf5qeHZ4+5w0l+IUclvqzwkAF23MoCAt80gLmJQHmKpgdlBbjep8q4qMce46VNkJ06urpgESstgCWmH7GI+ZkdUAYJZ8KfAeuhZawAEg65GJ6XKvw77HMgsN9QPZHCuQMkqth1s3m3iOhnuo2gFHuB4VYjWUyMyUk4G0qYbCjP45nYSKTa0cuWWBCUgPxPeWc0dI4+mrBYmvJhsgzB1ZKY2hEMPDWO9uADCkCk0ODLXqYiUu8lx3NdVAL+A97ef2OpFvXM+OZ4fogLRGJGktDSCsPqcCVoxjavs3y4ISWlH5G8+PqeXWh+r+I9d0l1Vs8Suj/TEPlMgCciagjJ4ttszW8GfDUrF11Kqt6ixYqsbDPikSF+2MojhlSLgdxDWlNpdV3jihIIiWeltuhsvQ6WXxen1Nhz2hEMHZgnuYI/Nxtgcst+mnjNDKpnoyae4juLMHog1ywOSrEfkcG2alBkOxwidMBOBogtmi+s2yEZYWOyLvWcvwBJ6VFcLWoxKn5y9wsHH5RpIUvn0Fd3+07VBf/FEtkaI5l5nipyygfbUQFFWEtC5JkWXgSDvjgBYEmYo55TC4EFsbMJl4FHWt6/ePGWfNp3cNIfTrW0qFrQgpXFYDaP6/wlqBwjdRTx58X3Bzg8evp6L5K4mom9UZkA03173N/pe4wrL/zCHysr0YrNAKTRzvFX66nc7d0J1zGhjqH4GCttAlesP53OyY8kPg+fF5N6uMvhL3nfHw8tgOb1dMJG2QfFPQW+iIqJc6w0ONC5cHXnxlh/hp/gz7YuFvUEdnUxnLLfvNtLRDIZE5lyedECBkkv0oOjCA+og12vACKRpqaDu7sw63wCbr9F+8nLhNu0fCehyhGQmHb2HpThR6NbGJ0gQc6OHi01y20n2dAl2GHJdvWHydhbXflx/RmwlCB6KNl/dv4jyV+xl4pVdcaZhZs+RXFQ4YaM9lagr49uhzq0bJgc66+JeGOTu1P0XkzJOPnzrBVx9jqmywsFDSdFXjz6Ky9/xhfwdEyQvdkHZNyS7npAflETk4qU+/Rj3Aiy/iQlpJ6RAYL9I4XnaRHWYffdkK23IORx29rB3Qqn4v/L3RNr+1QuvgcKSEZGjgMmve+5CLzsk6wqtAChgPSWEV7+FfcxnVzu1DmRTa7Zo9V9VeGaWuHKZPQhRaQl8FqCzJFxCu0T7w8RUWlqfEGex5wOsmeWjLejgGy3LiYDVOpM7mQ8uQCkVSETmqBvW4SC+iVCFWxs+HKOeoRiDTkBJNVowP/0AM2CbAN0CZkZUJZDJYfyApQzrF2SIs0lqvOHH4mmuTVSedKq/w7XzpDcGvX757OF7fzGv3xy0Gf4KdTm5keWJ6yxPbMvjPBNdjIGEr1S88d/fTRiLF2kqJc9Ddkb8mJmWYZ76+xRbMNdmFIV5xpjG8XGbv+/KjjFmPQN4ch2C3kwFkcH8YQT4PtfZbJpbWkcvFW77K2iDmvy7wOyPECMPZSdfQxC/7j4ZC3lsrKbW89ihQqtgPqztd5wkBWG8jQsQGOtcKO11TJXHeSkyANLyMuYiR84bmZVsH+QiJaqGFHOA7dZuZlsFyGI0A5ifpx7gaisv2gVSDkkbQB+T9v2Ffzg3SOZAPmZKuOOAmeVgM0tBsZnk96BWF/kQStO2ZwFGVONgLKAEkDJbpnJUHqfWsxiIoXdqZI5gqK62RaGdGzJEpm85osMCCt7/8IYZ7q+l6xYFpWXUMKAjtwZUmnNlRQTHM02UoteLWbUHsJ9cn1/e/WuPFIbuyGIYrxvvPYb21KMtcAhQxL36soMZIC9hpr+ajAuNn7ObyyNTqyhMqopXlGgOwBHa2ITyDwe8WdgI+2lCRD9LrTO/dBP/HZy70+zjCRBSTT8PIowd5Ra3oJy5mb9fo15HU+wkdHe7fTlj/EwXccx48reZy2zjtTuK+RENlO+tpcUsraPl9dv//xq3/4yj//xc6+BARKfEbFKSP7JCDEbpkNvREA60HT3HBY9Fkf9gBwvIV2gFwwNQvNA8dyep+uTQb18Lgx2tAreLTzoMlQ/UQMrCVdmXuJQwgqMubHyAi+/UNVZdvlAlz96iQVkeV1mcAF679FKBvO/108XrXliCSAFm8SiZ5TatWCkJ1s0//rfbz4+4VH7Bk6fx0zkloIe6b9UdBhrFgu6ULksErfkRbr22h5Sx+25Ym9S7A5hlt5ojtbcqERG1OoUbSVvk9brckYYh0Fi6GH6Fhk1a+cl/PHsMOr6Mgphuqjq1DlyQoR/ba4h1eIILpNzp+W7yFJ8OCJvPVmjlw/YYfh2orz2a7gtf6HqLArZRHW0QC/rOqAI3N3NG0tOnMy1paQZfunne8KTD7KiCsLOTYFwkZkW4aCfjvRVHDhJkud0P4EczZNCcDoXRuaiXEmBDNZiiTLxuiAX1yC6xg/kMiodX3Ql7z0qeRIgUwaBz2uCilrwJq9TQJIwuRV3n3RQ1DKbRpLy3T+q+itqCV4/O4TfkBI0eBu69T2VyYWZWQyL24kTP6CCJSEgmSBQQyE/Uf+XUBocbMZH2PY81ryr1b4cmIKfkXaccTNFxMDKWFRe0Sx7wFuCjuPWVBegqhIinX0LoZZ4QYeugxyjqG6u8tGfY1Jj25EuovjEj4gO1foWYThk2Eki96jW7LW+aGCqRxClnOZ80oIZBFQ5vseBESzlIy5aaBm/IO5uRczMA5PkKDojWxkbnw3/7AJnWMuzIBzk6JpE96QZoTvj+m6uSZgoeoUK02R81/YG+QUagB3t9MRtg4+jR1WNBUxlosYNxzJruY4NWEJXQMQg/ybdasau2Ya4m5r23CuQiZk+3tMk4+mTDoKviTPFdS0Kag/ARhTRlEXUkpkknGoTGJmENjoIc3J+qXKcxYCAOtenejFrjQ24j3YA+iVwzBcnzLxSOKzzeqcKGnK2UxHRG4w8JaNhEo3qYtWeGczb0xdyqnLax7wlGgKvx3QRMjz3/MmzhNBlIkoCrhLbCv7sD+FwWkW2Nm9Pt2KG1bMyptIMXyEtJOttt4mM+6r8HAX4P/Do25kKO86Zk6PKg9ckI1MvWlDYOf31vSxkZLrkwS6QRTH9aFtZYXFpJTG0yyQYtuI/zOmidLUgBkapxPiRfFW8UWHGg8TI3tdg88z3rntmBz9LxiYhqkuoVvYBIENd+i0Zx7qi6vXJ1FkHIT+eGz03s6xtTZLWu+zAjJXzhRdi/Y4XOx4TDKPIXFSiKcELpTWYSy6bawyb6Z2Jn8hAa/aRDcpPh/evEJTVzx0c1DC7MBMCNdWczOZyyZvX2gWQ0ho7OLI5EcRKf0y63604mGemQrLpKoVXK3RDTfubRqgQcyKkGnA8iO3gNLznw63hNYbdTtEff60OZggB9SI3/fQriLRs8wx9IuNazsyuS4l+Hu4RCMbx2Zne2A7oCmD2kgHhk+NN6vUz/SStjKxjHRPnoPqlrMQk2nl+NoUN2z9WVoDBdl6YWHEMLbSZkORStU7LWlIRbAMs2dC3kqD2ql5RD3KuwLbB01CCvRmsIWpSAoHCLEWP+0Qu9kkRJWuzsHGmyVc9zjq7wT6+r6g/eYk8oTFPvKNxC23H8gQ3blV/vxbuAwkpgf8AHS7i7Md+fxiOY+OvMXsBFBdtgHY1DeN5rfWba5ptb8EjZ/uh7iVa1auu7RjRquMVoeAT3DKXx3oaSM5JR+mDXm4v7GfxmzE0pzDg6jccOHna+mPcBAGn22MT0YT5971s3KmEa9StWtObNlmHjiZpwQB+G1GazbvB59DmY+scBVzBa8uyWVgvB/TIdAdEeOAsWBF8j9lxXuf0nKU8fYkoiDx3oNcJyAYAr/9NRqnEdy4dnY+zEffnlhNoedyPs92cYnrmQtR4TeLCmpYPbS+Bqnp/NKsc+5pj6isDE770My5HFnsQP2R4DCkwGiLUL24ef9wnbn/fLmAZ82ibpWMzgrybsxJdyONU9o8GnAvm86a6/rRrzAf6TiWhQbThBTiIP6550OGaF/7VlGX6eKmv1QSFQRd+ciT4XIYiNhRl5ORWAFxBLTrtGUPe7bOIl+/Teo4eftp2g2+JW1hg5Yf7osJqBQGZ6SXoS+/m9mNM5EKFMsjVk//lDQuMu2Pjm1tJs+dO7C+G2EhySrC97DdSdWA+HLCDek/FdZXHmwFvuhmQK3Kh8OxMgQ13Y0LWt0s+6WN+pvRhYb2WymLH3SbbdQ87Za3IYjJ/stZDh5DRydJhpY+hu2eZAi6MbvaOHUNMd6q1iZPaRUJEkcHqcHwieMA9klNBH/kE4yt7InpPSAsLNJ5HlbPQ8nfELi+JgBvlzbH9qzHaKv0oST4tc+pXVR2qElNmi3ddkDCnMIElUWfXnxPB1L4sxwWEz7QG0MIim82E3JNDupQWkSJKNta5iExIDO5nlyxoiKKMJ/BEDZZL+gYnxVn7npBRAxwFf8CM1wmwurmDYqqhH9+XzLCegOFljyoHQzAGhKVDCVIWEm1dYAm1JubM0KPw0P+R7NtW9Pw3EEO0UsFCE8fyBAAFfTQutjtT1XMmKAHcXic6itDd90qCkopMxoeXgPyi/OU2tYug6uigWr+Tfq30Wrwzn0hgIiif4N8zkcC2sMWAuIa5sMs0JKcuo+qwzit1wj7doIIuYhzgUYvN9ETrt6uhDV7vlDfXIm6gBNBWgvDxl2Gx+43ie4DjaubDL3Rd0yTRuY4S8SrYBHAWuEBrcguGPgAjnY5741OCVhglicxTw5h9aHNunrAXbWjR8stCL6+5Rrn1hC4tefAVyWDo6+ynmKlwawlGgjz27LmqpRW7UIziqrS6vebbh9IRYUxucBsnK265DjnIhZlMnfA2bilKs5tzPIajzk43Lxt1QyBErXZUiL5CaHyoo9/QduQFNBWJmRSPEMpYVicpHo/vEDSuvNDeHFydCSE6Oh8DgjIozSZMlvxTbRYQbMdM8l/oXcLDjHZGH2lOweNVm83xscJrqMeit6UrWpKUDtzQOqu5vwa7PBRdFsuyeLlT77nQyjfKy3Nb+hDTeinF6dVJShJAnt/H6+zHlamhS7AWXAlX+KDccaDxuxsB6pKeAHK5L5ammfbH7tCbX94aNKrVN/nxZv8yR8eA1CIluR49JCHZAn2SAP8IKq1+cA3cxwczY6MrtINQLKpBqHjbbKIcC0y+bxPrg6r2b+CXagCiiPOQ2exwzIyoS3nDWCRhneizE3W3aME82wedzq9bCJ6l9e24RKctaFNe1kE2lJ423AwoHfYsYC0DSoeXg4wq07ND4YD5eV/qba+Ni/PuN4aywdQa3hpj9eHMDJrJe5j0C9hMC7l5Jgf6rqc/aElDTczGQlxdDM4mn0K8ia3x72eTgLzYDPH+qZYTqeavGc3v1pYRdNmOjPVS2s+YQJkpmGI9jSFVSauQGJhQJ8FK1rlJAox4yDtLGKdwVKK8rWOw8EX7pm+LeXD/IeGVRBC6jiOLRJvL7MKYpVJO0uZWnnh3bezomC1B0QhMTgjjt9nDXbsh7lg8tse7u/cYs8R0rSpii9QQX4G/duNAYd0XWf0yQimlzSwRkAroQIN8Wegjzolc3PMlmJ1Q97x1x9+EE2efluEXNg+B0LiEo5VTb+zKIFwrHSr4v/By5mCTSO5mDo+Ro8DsOKKiDWPE1zX08/Vfe1y29nmC1iQ+DK40YSV6Yyw0RcGwvSMg0408x1s/6n7XWw7QCOqEzx562Oe5mB8CKsO24j+evRGjx3RzN7xjspzAGaOkEj4hjHBsap0DbNo2uK/g0NdVOx9w/+A0WXGU+jperVqbMpqcmrG8OBotkMyBxDxm1SBI4yYqMVzx19F+TY1Jj0XmFlqudg7MMHOLZAAAawEacjhtIBz0lzYuFOYsAXTgognistpd6CEb4kIeo/RrPmDEPUsLrk3hyioclkAAAAA=="];
  const rockImgs = rockUris.map(src => {
    const img = new Image();
    img.onload = () => { plateDirty = true; request(); };
    img.src = src;
    return img;
  });

  function updatePlate(w, h) {
    if (!w || !h) return;
    const scale = Math.min(2, 2400 / Math.max(1, w));
    plateCanvas.width = Math.round(w * scale);
    plateCanvas.height = Math.round(h * scale);
    pCtx.setTransform(scale, 0, 0, scale, 0, 0);
    pCtx.fillStyle = '#050506';
    pCtx.fillRect(0, 0, w, h);

    if (titleEl) {
      const st = getComputedStyle(titleEl);
      const cx = titleEl.offsetLeft;
      const cy = titleEl.offsetTop;
      const fs = parseFloat(st.fontSize);
      const lh = parseFloat(st.lineHeight) || fs * 0.85;
      const lines = [...titleEl.querySelectorAll('span')];
      pCtx.save();
      pCtx.font = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily;
      if ('letterSpacing' in pCtx) pCtx.letterSpacing = st.letterSpacing;
      pCtx.fillStyle = '#ffffff';
      pCtx.textAlign = 'center';
      pCtx.textBaseline = 'middle';
      if (lines.length) {
        const startY = cy - ((lines.length - 1) * lh) * 0.5 + fs * 0.03;
        lines.forEach((span, idx) => {
          pCtx.fillText(span.textContent.trim(), cx, startY + idx * lh);
        });
      } else {
        pCtx.fillText(titleEl.textContent.trim(), cx, cy + fs * 0.03);
      }
      pCtx.restore();
    }

    [rockLeftEl, rockRightEl].forEach((el, i) => {
      const im = rockImgs[i];
      if (!el || !im.naturalWidth) return;
      const boxW = el.offsetWidth;
      const boxH = el.offsetHeight;
      const s = Math.min(boxW / im.naturalWidth, boxH / im.naturalHeight);
      const iw = im.naturalWidth * s;
      const ih = im.naturalHeight * s;
      const cx = el.offsetLeft;
      const cy = el.offsetTop;
      const deg = i === 0 ? -8 : 8;
      pCtx.save();
      pCtx.translate(cx, cy);
      pCtx.rotate(deg * Math.PI / 180);
      pCtx.drawImage(im, -iw * 0.5, -ih * 0.5, iw, ih);
      pCtx.restore();
    });

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plateCanvas);
    plateDirty = false;
  }

  let active = -1;
  let px = 0, py = 0, dx = 0, dy = 0;
  let frame = 0, visible = true, clock = 0, last = 0, startTime = 0;
  const mobile = matchMedia('(max-width: 760px), (hover: none) and (pointer: coarse)');
  let fullSpeedUntil = 0;
  const emph = [0, 0, 0];
  let anyHover = 0;

  links.forEach((link, i) => {
    ['pointerenter', 'focus'].forEach(ev => link.addEventListener(ev, () => {
      active = i;
      request();
    }));
    ['pointerleave', 'blur'].forEach(ev => link.addEventListener(ev, () => {
      if (active === i) active = -1;
      request();
    }));
  });

  stage.addEventListener('pointermove', e => {
    if (motion.matches || e.pointerType !== 'mouse') return;
    const box = stage.getBoundingClientRect();
    px = (e.clientX - box.left) / Math.max(1, box.width) - 0.5;
    py = (e.clientY - box.top) / Math.max(1, box.height) - 0.5;
    request();
  });

  stage.addEventListener('pointerleave', () => {
    px = 0;
    py = 0;
    request();
  });

  function draw(now) {
    frame = 0;
    if (!visible || document.hidden) return;
    // После вступления ограничиваем только фоновый дрейф, не ввод и не сборку шейдеров.
    if (mobile.matches && !motion.matches && startTime && now - startTime > 800 &&
        now > fullSpeedUntil && last && now - last < 49) {
      schedule();
      return;
    }
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    clock += motion.matches ? 0 : dt;

    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h || progress >= .76) return;

    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    const targetW = Math.round(w * ratio);
    const targetH = Math.round(h * ratio);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      gl.viewport(0, 0, canvas.width, canvas.height);
      plateDirty = true;
    }

    if (plateDirty) updatePlate(w, h);
    if (!ensureProgram()) {
      if (!programFailed) request();
      return;
    }
    if (!startTime) startTime = now;

    const disp = exposure(progress, .05, .44);
    const zoom = exposure(progress, .2, .66);
    const ambient = 1 - exposure(progress, 0, .08);
    gl.uniform1f(u.exposureLevel, previewReady ? exposure(progress, .19, .46) : 0);
    const follow = motion.matches ? 1 : 1 - Math.exp(-dt * 7.5);
    dx += (px - dx) * follow;
    dy += (py - dy) * follow;

    dx *= ambient;
    dy *= ambient;
    rig.style.setProperty('--dx', (dx * 10).toFixed(2) + 'px');
    rig.style.setProperty('--dy', (dy * 7 - progress * 18).toFixed(2) + 'px');
    rig.style.setProperty('--rx', (dx * -14).toFixed(2) + 'px');
    rig.style.setProperty('--ry', (dy * -9 - progress * 24).toFixed(2) + 'px');
    rig.style.setProperty('--qx', (dx * 16).toFixed(2) + 'px');
    rig.style.setProperty('--qy', (dy * 11 - progress * 12).toFixed(2) + 'px');
    rig.style.setProperty('--angle', (progress * 1.6).toFixed(2) + 'deg');
    rig.style.setProperty('--zoom', (1 + progress * 0.05).toFixed(4));

    const targetHover = active >= 0 ? 1 : 0;
    anyHover += (targetHover - anyHover) * follow;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const aspect = w / h;
    const isPortrait = aspect < 0.88;
    const baseRadiusPx = isPortrait
      ? Math.max(58, Math.min(w * 0.182, h * 0.148))
      : Math.max(92, Math.min(w * 0.130, h * 0.250));

    const coords = isPortrait
      ? [
          { x: 0.23, y: 0.485, rScale: 0.94, baseTilt: 0.28, baseRoll: -0.16, baseYaw: -0.14 },
          { x: 0.50, y: 0.445, rScale: 1.02, baseTilt: 0.30, baseRoll: 0.04, baseYaw: -0.05 },
          { x: 0.77, y: 0.405, rScale: 0.94, baseTilt: 0.32, baseRoll: 0.14, baseYaw: 0.12 }
        ]
      : [
          { x: 0.285, y: 0.515, rScale: 0.96, baseTilt: 0.28, baseRoll: -0.16, baseYaw: -0.16 },
          { x: 0.500, y: 0.475, rScale: 1.03, baseTilt: 0.30, baseRoll: 0.04, baseYaw: -0.06 },
          { x: 0.715, y: 0.445, rScale: 0.96, baseTilt: 0.32, baseRoll: 0.14, baseYaw: 0.14 }
        ];

    const disperse = [
      { dx: -0.145, dy: 0.055, dTilt: 0.44, dRoll: -0.34, dYaw: -0.52 },
      { dx: 0.025, dy: -0.115, dTilt: 0.52, dRoll: 0.22, dYaw: 0.46 },
      { dx: 0.150, dy: 0.035, dTilt: 0.42, dRoll: 0.36, dYaw: 0.56 }
    ];

    const elapsedMs = progress > .03 ? 1000 : now - startTime;
    gl.uniform2f(u.lightOffset, motion.matches ? 0 : dx * 1.4 + disp * .64, motion.matches ? 0 : dy * 1.4 - zoom * .48);

    links.forEach((link, i) => {
      const center = i === 1;
      if (!center && disp === 1) return;
      const spec = coords[i];
      const vec = disperse[i];
      emph[i] += ((active === i ? 1 : 0) - emph[i]) * follow;
      const enterRaw = motion.matches ? 1 : Math.max(0, Math.min(1, (elapsedMs - i * 75) / 500));
      const enterEase = 1 - Math.pow(1 - enterRaw, 3);
      emph[i] *= ambient;
      const breath = motion.matches ? 0 : ambient * Math.sin(clock * 0.42 + i * 1.15);

      const cx = spec.x + (center ? 0 : vec.dx * 3.6) * disp + (motion.matches ? 0 : dx * (0.011 + i * 0.003));
      const cy = spec.y + (center ? .48 - spec.y : vec.dy * 2) * disp + breath * 0.0055 + (motion.matches ? 0 : dy * (0.009 + i * 0.002)) + (1 - enterEase) * 0.025;

      const rPx = baseRadiusPx * spec.rScale * (0.93 + 0.07 * enterEase) * (1 + emph[i] * 0.055) * (center ? 1 + 3.6 * zoom : 1 - disp * .22);
      const rxClip = (2 * rPx) / w;
      const ryClip = (2 * rPx) / h;

      const tilt = spec.baseTilt + (center ? -.22 : vec.dTilt) * disp + breath * 0.05 + (motion.matches ? 0 : dy * 0.20 - emph[i] * 0.14) + (1 - enterEase) * 0.14;
      const roll = spec.baseRoll + vec.dRoll * disp + (motion.matches ? 0 : dx * 0.08) + (1 - enterEase) * -0.08;
      const yaw = spec.baseYaw + (center ? -.12 : vec.dYaw) * disp + (motion.matches ? 0 : dx * 0.24);

      const sh = SHARDS[i];
      gl.uniform3fv(u.uPlanes, sh.planes);
      gl.uniform3fv(u.uChips2D, sh.chips2D);
      gl.uniform3fv(u.uScoopC, sh.scoopC);
      gl.uniform3fv(u.uScoopR, sh.scoopR);
      gl.uniform4fv(u.uCrack, sh.crack);
      gl.uniform2f(u.center, 2 * cx - 1, 1 - 2 * cy);
      gl.uniform2f(u.radiusClip, rxClip, ryClip);
      gl.uniform1f(u.tilt, tilt);
      gl.uniform1f(u.roll, roll);
      gl.uniform1f(u.yaw, yaw);
      gl.uniform1f(u.focus, emph[i]);
      gl.uniform1f(u.dimOthers, anyHover * ambient);
      gl.uniform1f(u.shardId, i);
      gl.uniform1f(u.enter, enterEase * (center ? 1 : 1 - disp));

      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    });

    stage.classList.add('ready');
    if (!motion.matches) schedule();
  }

  function request() {
    fullSpeedUntil = performance.now() + 750;
    schedule();
  }

  function schedule() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  document.fonts.ready.then(() => {
    plateDirty = true;
    request();
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    if (visible) request();
  }).observe(stage);

  new ResizeObserver(() => {
    plateDirty = true;
    request();
  }).observe(stage);

  motion.addEventListener('change', () => {
    px = py = dx = dy = 0;
    plateDirty = true;
    request();
  });

  document.addEventListener('visibilitychange', () => {
    last = 0;
    if (!document.hidden) request();
  });

  stage.addEventListener('pointerdown', request, { passive: true });
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);

  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    visible = false;
    stage.classList.remove('ready');
  });

  request();
})();
