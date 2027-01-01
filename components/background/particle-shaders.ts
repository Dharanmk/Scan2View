/** Areas with text directly on the background: heading, intro, and footer. */
export const MAX_TEXT_AREAS = 4;

/**
 * Each point has a fixed place (position.xy) on a surface, and this bends the
 * surface into three forms. Everything moves here, on the graphics chip.
 */
export const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uForms;
  uniform float uPointSize;
  attribute vec3 scatter;
  varying float vOpacity;

  const float TAU = 6.2831853;

  vec3 foldedSheet(vec2 place) {
    vec2 p = place * 2.0 - 1.0;
    float height = 0.34 * sin(p.x * 2.6 + uTime * 0.31)
      + 0.24 * sin(p.y * 3.3 - uTime * 0.23 + p.x * 1.4);
    return vec3(p.x * 2.1, height, p.y * 1.2);
  }

  vec3 roundedMass(vec2 place) {
    float angle = place.x * TAU;
    float y = place.y * 2.0 - 1.0;
    float radius = sqrt(max(0.0, 1.0 - y * y));
    vec3 direction = vec3(radius * cos(angle), y, radius * sin(angle));
    float swell = 1.0
      + 0.20 * sin(direction.x * 3.0 + uTime * 0.37)
      + 0.16 * sin(direction.y * 4.0 - uTime * 0.29 + direction.z * 2.0);
    return direction * swell * vec3(1.6, 0.85, 1.1);
  }

  vec3 looseRing(vec2 place) {
    float around = place.x * TAU;
    float across = place.y * TAU;
    float thickness = 0.36 + 0.14 * sin(around * 3.0 + uTime * 0.27);
    float radius = 1.35 + thickness * cos(across);
    return vec3(
      radius * cos(around) * 1.25,
      thickness * sin(across) + 0.22 * sin(around * 2.0 + uTime * 0.21),
      radius * sin(around) * 0.8
    );
  }

  void main() {
    vec3 place = uForms.x * foldedSheet(position.xy)
      + uForms.y * roundedMass(position.xy)
      + uForms.z * looseRing(position.xy);
    place += scatter * (0.10 + 0.05 * sin(uTime * 0.4 + position.z * TAU));

    vec4 view = modelViewMatrix * vec4(place, 1.0);
    gl_Position = projectionMatrix * view;
    // 1 for the nearest points, 0 for the farthest.
    float nearness = smoothstep(-8.0, -4.0, view.z);
    gl_PointSize = uPointSize * mix(0.7, 2.0, nearness) * (0.7 + 0.6 * position.z);
    vOpacity = mix(0.18, 0.9, nearness);
  }
`;

export const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPointColor;
  uniform vec3 uLimitColor;
  /** Left, bottom, right, and top in drawn pixels. */
  uniform vec4 uTextAreas[${MAX_TEXT_AREAS}];
  uniform float uFeather;
  varying float vOpacity;

  /** 1 inside the area, falling to 0 outside it. */
  float coverage(vec4 area) {
    vec2 outside = max(area.xy - gl_FragCoord.xy, gl_FragCoord.xy - area.zw);
    return 1.0 - smoothstep(0.0, uFeather, max(outside.x, outside.y) - uFeather * 0.25);
  }

  void main() {
    float fromCenter = length(gl_PointCoord - 0.5) * 2.0;
    float glow = 1.0 - smoothstep(0.15, 1.0, fromCenter);
    float text = 0.0;
    for (int i = 0; i < ${MAX_TEXT_AREAS}; i++) text = max(text, coverage(uTextAreas[i]));
    // With normal blending, overlapping points can approach this color but never
    // pass it. That is what keeps text readable, so do not use additive blending.
    gl_FragColor = vec4(mix(uPointColor, uLimitColor, text), glow * vOpacity);
  }
`;
